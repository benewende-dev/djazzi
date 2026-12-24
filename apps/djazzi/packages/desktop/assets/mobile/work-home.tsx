import { router, useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { baarasseurs as team, type todo } from '@x/shared';

import { BaarasseurAvatar, useBaarasseurs } from '@/lib/baarasseurs';
import { useChats } from '@/lib/chats';
import { useConnection } from '@/lib/connection';
import { PAID_FROM } from '@/lib/paid-pages';
import { isWorkRoute } from '@/lib/work-access';
import { useWorkAccess } from '@/lib/work-access-provider';
import { searchKey } from '@/lib/team-directory';
import { viewOf } from '@/lib/todo-views';
import { MenuButton } from '@/components/djazzi-side-menu';
import { RoundButton, ScreenTop, tap, useSoft } from '@/components/djazzi-soft';
import { useColors } from '@/theme/colors';
import { __djazziT as translate } from '@/djazzi-i18n/mobile/runtime';

// DJAZZI(24/12/2026): « More », all the rest on one page (mockup « Téléphone
// simplifié », claude.ai/artifact/7KLR9ZRXNCnyzYPVXZVr9M): eight cards and one
// search. The page is free; a card behind the plan wears a padlock and leads
// to its own gate, which names it (work-gate.tsx).

type Path = Parameters<typeof router.push>[0];
type Card = { label: string; icon: string; path: string };

const CARDS: Card[] = [
  { label: 'To-do', icon: 'sf:checkmark.square', path: '/(tabs)/todo' },
  { label: 'Email', icon: 'sf:envelope', path: '/(tabs)/email' },
  { label: 'Groups', icon: 'sf:person.2', path: '/(tabs)/spaces' },
  { label: 'Code', icon: 'sf:chevron.left.forwardslash.chevron.right', path: '/projects' },
  { label: 'Meetings', icon: 'sf:calendar', path: '/(tabs)/meetings' },
  { label: 'Studio', icon: 'sf:play.rectangle', path: '/studio' },
  { label: 'Library', icon: 'sf:books.vertical', path: '/notes' },
  { label: 'Apps', icon: 'sf:square.grid.2x2', path: '/apps' },
];
/** Reachable by the search only: their button is elsewhere. */
const HIDDEN: Card[] = [
  { label: 'Settings', icon: 'sf:gearshape', path: '/settings' },
  { label: 'Connected apps', icon: 'sf:link', path: '/connect' },
];
/** Results shown under each kind. */
const PER_KIND = 6;

type Hit = { key: string; title: string; icon: ReactNode; open: () => void };
type Entry = { path: string; name: string; kind: 'file' | 'dir' };

export default function More() {
  const colors = useColors();
  const soft = useSoft();
  const { rpc, status } = useConnection();
  const { access } = useWorkAccess();
  const { entries: chats } = useChats();
  const { team: bots } = useBaarasseurs();
  const [items, setItems] = useState<todo.TodoItem[]>([]);
  const [notes, setNotes] = useState<Entry[] | null>(null);
  const [query, setQuery] = useState('');
  const needle = searchKey(query);

  useFocusEffect(useCallback(() => {
    if (!rpc || status !== 'connected') return;
    rpc.call('todo:get', null).then(res => setItems(res.list.blocks.flatMap(b => b.kind === 'item' ? [b.item] : [])), () => {});
  }, [rpc, status]));
  // The names of the notes are read at the first search, not to draw the cards.
  const searching = needle !== '';
  useEffect(() => {
    if (!searching || notes || !rpc || status !== 'connected') return;
    rpc.call('workspace:readdir', { path: 'knowledge', opts: { recursive: true } }).then(all => setNotes(all as Entry[]), () => setNotes([]));
  }, [searching, notes, rpc, status]);

  const today = items.filter(it => viewOf(it) === 'today').length;
  const go = (path: string) => { tap(); router.push(path as Path); };
  const small = (name: string) => <Image source={name} style={{ width: 20, height: 20 }} tintColor={soft.icon} />;

  const groups = useMemo(() => {
    if (!needle) return [];
    const has = (text: string | undefined) => searchKey(text ?? '').includes(needle);
    const byId = new Map((bots ?? []).map(b => [b.id, b]));
    const kinds: Array<{ label: string; hits: Hit[] }> = [
      { label: 'Pages', hits: [...CARDS, ...HIDDEN].filter(c => has(translate(c.label))).map(c => ({ key: c.path, title: translate(c.label), icon: small(c.icon), open: () => go(c.path) })) },
      { label: 'Djazzi Bots', hits: (bots ?? []).filter(b => has(`${b.name} ${b.role ?? ''}`)).map(b => ({ key: b.id, title: b.name, icon: <BaarasseurAvatar b={b} size={24} />, open: () => {
        // As its row on Djazzi Bots: the last conversation, else a new one.
        const agent = team.baarasseurAgentId(b.id);
        tap(); router.push({ pathname: '/chat', params: { id: chats.find(c => c.lastAgentId === agent)?.sessionId ?? '', agent } });
      } })) },
      { label: 'Chats', hits: chats.filter(c => has(c.title)).map(c => ({ key: c.sessionId, title: c.title ?? '', icon: small('sf:bubble.left'), open: () => {
        const b = byId.get(team.baarasseurIdOf(c.lastAgentId) ?? '');
        tap(); router.push({ pathname: '/chat', params: { id: c.sessionId, ...(b ? { agent: team.baarasseurAgentId(b.id) } : {}) } });
      } })) },
      { label: 'To-do', hits: items.filter(it => has(it.text)).map(it => ({ key: it.key, title: it.text, icon: small('sf:checkmark.square'), open: () => go('/(tabs)/todo') })) },
      { label: 'Library', hits: (notes ?? []).filter(n => n.kind === 'file' && has(n.name)).map(n => ({ key: n.path, title: n.name.replace(/\.md$/, ''), icon: small('sf:doc.text'), open: () => { tap(); router.push({ pathname: '/notes/view', params: { path: n.path } }); } })) },
    ];
    return kinds.filter(k => k.hits.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needle, bots, chats, items, notes, soft]);

  return <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
    <ScreenTop left={<MenuButton />} title="More" right={<RoundButton icon="sf:gearshape" label="Settings" onPress={() => router.push('/settings')} />} />
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ padding: 16, gap: 20 }}>
        {!needle ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {CARDS.map(card => {
            const locked = access === 'free' && isWorkRoute(card.path);
            const count = card.path === '/(tabs)/todo' ? today : 0;
            return <Pressable key={card.path} accessibilityRole="button" accessibilityLabel={count ? `${translate(card.label)}, ${count}` : translate(card.label)}
              accessibilityHint={locked ? translate(PAID_FROM) : undefined} onPress={() => go(card.path)}
              style={({ pressed }) => ({ flexGrow: 1, flexBasis: '46%', height: 104, borderRadius: 24, padding: 16, justifyContent: 'space-between', backgroundColor: colors.secondaryBackground, opacity: pressed ? 0.7 : 1 })}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text numberOfLines={1} style={{ flex: 1, fontSize: 17, fontWeight: '500', color: colors.label }}>{translate(card.label)}</Text>
                {locked ? <Image source="sf:lock" style={{ width: 14, height: 14 }} tintColor={colors.tertiaryLabel} />
                  : count ? <View style={{ minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: soft.raised }}><Text style={{ fontSize: 13, fontWeight: '600', color: colors.label }}>{count}</Text></View> : null}
              </View>
              <Image source={card.icon} style={{ width: 24, height: 24 }} tintColor={soft.icon} />
            </Pressable>;
          })}
        </View> : groups.length ? groups.map(group => <View key={group.label} style={{ gap: 6 }}>
          <Text accessibilityRole="header" style={{ paddingHorizontal: 6, fontSize: 14, fontWeight: '500', color: colors.tertiaryLabel }}>{translate(group.label)}</Text>
          <View style={{ borderRadius: 22, paddingVertical: 4, backgroundColor: colors.secondaryBackground }}>
            {group.hits.slice(0, PER_KIND).map(hit => <Pressable key={hit.key} accessibilityRole="button" onPress={hit.open}
              style={({ pressed }) => ({ minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, opacity: pressed ? 0.6 : 1 })}>
              <View style={{ width: 24, alignItems: 'center' }}>{hit.icon}</View>
              <Text numberOfLines={1} style={{ flex: 1, fontSize: 16, color: colors.label }}>{hit.title}</Text>
            </Pressable>)}
          </View>
        </View>) : <Text style={{ paddingTop: 24, textAlign: 'center', fontSize: 16, color: colors.secondaryLabel }}>No results</Text>}
      </ScrollView>
      <View style={{ marginHorizontal: 16, marginVertical: 8, height: 50, borderRadius: 25, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, backgroundColor: colors.secondaryBackground }}>
        <Image source="sf:magnifyingglass" style={{ width: 18, height: 18 }} tintColor={colors.secondaryLabel} />
        <TextInput value={query} onChangeText={setQuery} placeholder={translate('Search everywhere')} accessibilityLabel={translate('Search everywhere')} placeholderTextColor={colors.tertiaryLabel}
          returnKeyType="search" style={{ flex: 1, height: 50, fontSize: 16, color: colors.label }} />
        {query ? <Pressable accessibilityRole="button" accessibilityLabel={translate('Clear the search')} hitSlop={10} onPress={() => setQuery('')}>
          <Image source="sf:xmark.circle.fill" style={{ width: 18, height: 18 }} tintColor={colors.tertiaryLabel} />
        </Pressable> : null}
      </View>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
