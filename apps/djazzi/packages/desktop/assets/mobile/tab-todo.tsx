import { router, useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, RefreshControl, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { backgroundTask, todo } from '@x/shared';

import { useConnection } from '@/lib/connection';
import { parseRoutine } from '@/lib/routine-quick-add';
import { scheduleWords } from '@/lib/schedule-words';
import { localDay, whenLabel } from '@/lib/todo-meta';
import { isOverdue, viewOf } from '@/lib/todo-views';
import { useWorkAccess } from '@/lib/work-access-provider';
import { Empty, Segmented } from '@/components/djazzi-ui';
import { MenuButton } from '@/components/djazzi-side-menu';
import { ScreenTop, WHITE_THUMB, tap, useSoft } from '@/components/djazzi-soft';
import { WebOr, WebTasks } from '@/components/djazzi-web-pages';
import { useColors } from '@/theme/colors';
import { __djazziT as translate, interfaceText } from '@/djazzi-i18n/mobile/runtime';

// DJAZZI(24/12/2026): the tasks and the routines on one page (mockup
// « Téléphone simplifié », claude.ai/artifact/7KLR9ZRXNCnyzYPVXZVr9M, as the
// desktop's of the same day): what is for today, what repeats, what comes
// later, and one field. « every Monday… » typed there makes a routine. A tap
// on a line opens what can be done with it.

type Item = todo.TodoItem;
type Routine = backgroundTask.BackgroundTaskSummary;
type Tab = 'open' | 'done';

export default function TasksTab() { return <WebOr web={WebTasks} phone={PhoneTasks} />; }

function PhoneTasks() {
  const colors = useColors();
  const soft = useSoft();
  const { rpc, events, status } = useConnection();
  const { access, verify } = useWorkAccess();
  const [items, setItems] = useState<Item[] | null>(null);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [running, setRunning] = useState<string[]>([]);
  const [filtering, setFiltering] = useState(false);
  const [tab, setTab] = useState<Tab>('open');
  const [opened, setOpened] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!rpc) return;
    const [list, tasks] = await Promise.allSettled([rpc.call('todo:get', null), rpc.call('bg-task:list', { sort: 'name:asc' })]);
    if (list.status === 'fulfilled') {
      setItems(list.value.list.blocks.flatMap(b => (b.kind === 'item' ? [b.item] : [])));
      setRunning(list.value.running);
    } else setItems(was => was ?? []);
    if (tasks.status === 'fulfilled') setRoutines(tasks.value.items);
  }, [rpc]);
  // Read again on every visit: a routine may have been made in a chat meanwhile.
  useFocusEffect(useCallback(() => { if (status === 'connected') void load(); }, [load, status]));
  useEffect(() => (events ? events.on('todo:events', () => void load()) : undefined), [events, load]);

  const failed = () => setError('Could not update this task. Please check your connection and try again.');
  /** Paid on every plan but the free one: checked again before the work starts. */
  const paid = async () => {
    if (access === 'free') { router.push('/plans'); return false; }
    if (await verify()) return true;
    failed();
    return false;
  };

  const toggle = async (it: Item) => {
    if (!rpc) return;
    if (process.env.EXPO_OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const checked = !it.checked;
    setError(null);
    setItems(all => all?.map(x => (x.key === it.key ? { ...x, checked } : x)) ?? all);
    try {
      const res = await rpc.call('todo:toggle', { key: it.key, checked });
      if (!res.success) { failed(); void load(); }
    } catch { failed(); void load(); }
  };

  const delegate = async (key: string) => {
    if (!rpc || !await paid()) return;
    setError(null); setOpened(null);
    setRunning(r => [...r, key]);
    await rpc.call('todo:runItem', { key }).catch(failed);
    void load();
  };

  const setActive = async (r: Routine, active: boolean) => {
    if (!rpc) return;
    setError(null);
    setRoutines(all => all.map(x => (x.slug === r.slug ? { ...x, active } : x)));
    await rpc.call('bg-task:patch', { slug: r.slug, partial: { active } }).catch(() => { failed(); void load(); });
  };

  const runNow = async (r: Routine) => {
    if (!rpc || !await paid()) return;
    setError(null); setOpened(null);
    setRunning(all => [...all, r.slug]);
    await rpc.call('bg-task:run', { slug: r.slug }).catch(failed);
    void load();
  };

  // What the field has read, shown before it is sent: a wrong read is seen.
  const routine = useMemo(() => parseRoutine(draft), [draft]);
  const add = async () => {
    const text = draft.trim();
    if (!text || !rpc) return;
    if (routine && !await paid()) return;
    setError(null); setDraft('');
    try {
      if (routine) {
        const res = await rpc.call('bg-task:create', routine);
        if (!res.success) { setDraft(text); setError('Could not create the routine'); return; }
      } else {
        // No day of its own: for today, where it was typed.
        await rpc.call('todo:addItem', { text: /(^|\s)due:\S+/.test(text) ? text : `${text} due:${localDay(new Date())}`, run: false });
      }
    } catch {
      setDraft(text);
      if (routine) setError('Could not create the routine'); else failed();
    } finally {
      void load();
    }
  };

  const now = new Date();
  const of = (view: ReturnType<typeof viewOf>) => (items ?? []).filter(it => viewOf(it, now) === view);
  const day = (it: Item) => it.snoozeUntil && viewOf(it, now) === 'upcoming' ? it.snoozeUntil : it.due ?? '';
  const byDay = (a: Item, b: Item) => day(a).localeCompare(day(b));
  const today = of('today').sort(byDay);
  const upcoming = of('upcoming').sort(byDay);
  const someday = of('someday');
  const done = of('done');

  const noteOf = (it: Item): string => {
    if (running.includes(it.key)) return translate('Djazzi is on it…');
    const who = translate(it.delegated ? 'Handed to Djazzi' : 'For me');
    if (it.checked) return who;
    const when = day(it);
    if (isOverdue(it, now) && !it.snoozeUntil) return `${translate('Overdue')} · ${who}`;
    return when && viewOf(it, now) === 'upcoming' ? `${interfaceText(whenLabel(when, now))} · ${who}` : who;
  };

  const itemRow = (it: Item) => {
    const busy = running.includes(it.key);
    const can = !it.checked && !it.delegated && !busy;
    return <View key={it.key}>
      <View style={{ minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 10 }}>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: it.checked }} accessibilityLabel={it.text} hitSlop={12} onPress={() => void toggle(it)}
          style={{ width: 21, height: 21, borderRadius: 7, borderWidth: it.checked ? 0 : 2, borderColor: colors.tertiaryLabel, backgroundColor: it.checked ? soft.on : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {it.checked ? <Image source="sf:checkmark" style={{ width: 12, height: 12 }} tintColor="#fff" /> : null}
        </Pressable>
        <Line title={it.text} note={noteOf(it)} faded={it.checked} onPress={can ? () => setOpened(o => (o === it.key ? null : it.key)) : undefined} expanded={opened === it.key} />
        {busy ? <ActivityIndicator /> : null}
      </View>
      {opened === it.key && can ? <Actions><Action label="Hand to Djazzi" onPress={() => void delegate(it.key)} /></Actions> : null}
    </View>;
  };

  const routineRow = (r: Routine) => {
    const words = scheduleWords(r.triggers).map(interfaceText).join(' · ');
    const busy = running.includes(r.slug);
    const report = r.lastRunError || r.lastRunSummary;
    return <View key={r.slug}>
      <View style={{ minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 10 }}>
        <Image source="sf:repeat" style={{ width: 21, height: 21 }} tintColor={r.active ? soft.icon : colors.tertiaryLabel} />
        <Line title={r.name} note={busy ? translate('Djazzi is on it…') : r.active ? words : `${translate('Paused')} · ${words}`} alert={r.lastRunError ? translate('Last run failed') : undefined}
          onPress={() => setOpened(o => (o === r.slug ? null : r.slug))} expanded={opened === r.slug} />
        <Switch value={r.active} onValueChange={v => void setActive(r, v)} accessibilityLabel={r.name} trackColor={{ true: soft.on, false: soft.raised }} {...WHITE_THUMB} />
      </View>
      {opened === r.slug ? <Actions>
        {report ? <Text numberOfLines={6} style={{ fontSize: 14, lineHeight: 20, color: r.lastRunError ? colors.destructive : colors.secondaryLabel }}>{report}</Text> : null}
        <Action label="Run now" onPress={() => void runNow(r)} disabled={busy} />
      </Actions> : null}
    </View>;
  };

  const free = access === 'free';
  const nothing = tab === 'done' ? done.length === 0 : !today.length && !upcoming.length && !someday.length && !routines.length;
  return <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
    <ScreenTop left={<MenuButton />} title="To-do" right={<Pressable accessibilityRole="button" accessibilityState={{ expanded: filtering }} onPress={() => { tap(); if (filtering) setTab('open'); setFiltering(on => !on); }}
      style={({ pressed }) => ({ height: 46, borderRadius: 23, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: colors.secondaryBackground, opacity: pressed ? 0.6 : 1 })}>
      <Text style={{ fontSize: 15, fontWeight: '500', color: colors.label }}>{translate('Show')}</Text>
    </Pressable>} />
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined}>
      {filtering ? <Segmented<Tab> items={[{ value: 'open', label: translate('To do') }, { value: 'done', label: translate('Done') }]} value={tab} onChange={setTab} /> : null}
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ padding: 16, paddingTop: 6, gap: 20 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        {items === null ? <ActivityIndicator style={{ marginTop: 32 }} /> : tab === 'done' ? (done.length ? <Section title="Done">{done.map(itemRow)}</Section> : null) : <>
          {today.length ? <Section title="Today">{today.map(itemRow)}</Section> : null}
          {routines.length && !free ? <Section title="Repeats">{routines.map(routineRow)}</Section>
            : free ? <Section title="Repeats"><Pressable accessibilityRole="button" onPress={() => router.push('/plans')} style={({ pressed }) => ({ minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, opacity: pressed ? 0.6 : 1 })}>
              <Image source="sf:lock" style={{ width: 19, height: 19 }} tintColor={colors.tertiaryLabel} />
              <Text style={{ flex: 1, fontSize: 16, color: colors.label }}>{translate('Routines come with a paid plan')}</Text>
            </Pressable></Section> : null}
          {upcoming.length ? <Section title="Upcoming">{upcoming.map(itemRow)}</Section> : null}
          {someday.length ? <Section title="Someday">{someday.map(itemRow)}</Section> : null}
        </>}
        {items !== null && nothing && !(free && tab === 'open') ? <Empty title={tab === 'done' ? 'Nothing done yet' : 'Nothing left to do'} /> : null}
      </ScrollView>
      <View style={{ paddingHorizontal: 16, paddingVertical: 8, gap: 6 }}>
        {error ? <Text accessibilityRole="alert" style={{ paddingHorizontal: 18, fontSize: 15, lineHeight: 21, color: colors.destructive }}>{translate(error)}</Text> : null}
        {routine ? <Text style={{ paddingHorizontal: 18, fontSize: 13.5, color: colors.secondaryLabel }}>{`${translate('Repeats')} · ${scheduleWords(routine.triggers).map(w => translate(w)).join(' · ')}`}</Text> : null}
        <View style={{ minHeight: 52, borderRadius: 26, flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 6, backgroundColor: colors.secondaryBackground }}>
          <TextInput value={draft} onChangeText={setDraft} onSubmitEditing={() => void add()} returnKeyType="done" blurOnSubmit={false}
            placeholder={translate('Add a to-do, or “every Monday…”')} accessibilityLabel={translate('Add a to-do, or “every Monday…”')} placeholderTextColor={colors.tertiaryLabel}
            style={{ flex: 1, minWidth: 0, height: 52, fontSize: 16, color: colors.label, ...({ outlineStyle: 'none' } as object) }} />
          <Pressable accessibilityRole="button" accessibilityLabel={translate('Add')} accessibilityState={{ disabled: !draft.trim() }} disabled={!draft.trim()} onPress={() => void add()}
            style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: draft.trim() ? colors.accent : 'transparent' }}>
            <Image source={draft.trim() ? 'sf:arrow.up' : 'sf:plus'} style={{ width: 18, height: 18 }} tintColor={draft.trim() ? colors.onAccent : colors.tertiaryLabel} />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const colors = useColors();
  return <View style={{ gap: 8 }}>
    <Text accessibilityRole="header" style={{ paddingHorizontal: 6, fontSize: 14, fontWeight: '500', color: colors.tertiaryLabel }}>{translate(title)}</Text>
    <View style={{ borderRadius: 22, paddingVertical: 2, backgroundColor: colors.secondaryBackground }}>{children}</View>
  </View>;
}

function Line({ title, note, alert, faded = false, onPress, expanded }: { title: string; note: string; alert?: string; faded?: boolean; onPress?: () => void; expanded?: boolean }) {
  const colors = useColors();
  return <Pressable accessibilityRole={onPress ? 'button' : undefined} accessibilityState={onPress ? { expanded } : undefined} disabled={!onPress} onPress={() => { tap(); onPress?.(); }} style={{ flex: 1, gap: 2 }}>
    <Text style={{ fontSize: 16, fontWeight: '500', color: faded ? colors.tertiaryLabel : colors.label, textDecorationLine: faded ? 'line-through' : 'none' }}>{title}</Text>
    <Text style={{ fontSize: 13.5, color: colors.secondaryLabel }}>{note}</Text>
    {alert ? <Text style={{ fontSize: 13.5, color: colors.destructive }}>{alert}</Text> : null}
  </Pressable>;
}

function Actions({ children }: { children: ReactNode }) {
  return <View style={{ paddingLeft: 51, paddingRight: 16, paddingBottom: 14, gap: 10, alignItems: 'flex-start' }}>{children}</View>;
}

function Action({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  const colors = useColors();
  const soft = useSoft();
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={() => { tap(); onPress(); }}
    style={({ pressed }) => ({ height: 40, borderRadius: 20, paddingHorizontal: 18, justifyContent: 'center', backgroundColor: soft.raised, opacity: disabled ? 0.4 : pressed ? 0.6 : 1 })}>
    <Text style={{ fontSize: 15, fontWeight: '500', color: colors.label }}>{translate(label)}</Text>
  </Pressable>;
}
