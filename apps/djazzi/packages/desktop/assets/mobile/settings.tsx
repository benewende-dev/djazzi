import { router, useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import Constants from 'expo-constants';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, AppState, Pressable, RefreshControl, ScrollView, Switch, Text, View, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import { billing } from '@x/shared';
import { useConnection } from '@/lib/connection';
import { phoneLang } from '@/lib/baarasseurs';
import { dayWords, type PartnerState } from '@/lib/partner-code';
import { useModels } from '@/lib/use-models';
import { useReadAloud } from '@/lib/voice';
import { useAppTheme } from '@/lib/app-theme';
import { usageMetrics } from '@/lib/usage-metrics';
import { UsagePanel } from '@/components/usage-panel';
import { ModelPill } from '@/components/model-picker';
import { DjazziMark } from '@/components/djazzi-mark';
import { AgentShape, adaptive, useLook } from '@/components/agent-shape';
import { RoundButton, ScreenTop, WHITE_THUMB, useSoft } from '@/components/djazzi-soft';
import { say } from '@/lib/say';
import { useColors } from '@/theme/colors';
import * as analytics from '@/lib/analytics';

const THEMES = [{ id: 'system', title: 'System' }, { id: 'light', title: 'Light' }, { id: 'dark', title: 'Dark' }] as const;
type Path = Parameters<typeof router.push>[0];

// DJAZZI(24/12/2026): the settings, settings only (mockup « Téléphone
// simplifié », claude.ai/artifact/7KLR9ZRXNCnyzYPVXZVr9M): the account and its
// use, one's own Djazzi and its apps, the phone. The pages that were listed
// here are on « More » (work-home.tsx); the messages are at the home's bell.
export default function SettingsScreen() {
  const colors = useColors();
  const look = useLook();
  const soft = useSoft();
  const dark = useColorScheme() === 'dark';
  const { rpc, pairing, unpair, status } = useConnection();
  const [info, setInfo] = useState<billing.BillingInfo | null>(null);
  const [media, setMedia] = useState<billing.MediaCredits | null>(null);
  const [partner, setPartner] = useState<PartnerState | null>(null);
  const [error, setError] = useState(false);
  const [mediaFailed, setMediaFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [usageOpen, setUsageOpen] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [loadedAt, setLoadedAt] = useState(Date.now());
  const models = useModels();
  const [readAloud, setReadAloud] = useReadAloud();
  const { theme, choose } = useAppTheme();
  const refreshRef = useRef<() => Promise<void>>(async () => {});
  useEffect(() => { setInfo(null); setMedia(null); setPartner(null); setRefreshing(false); }, [rpc]);
  useFocusEffect(useCallback(() => {
    let alive = true, busy = false;
    const refresh = async () => {
      if (!alive || busy || AppState.currentState !== 'active') return;
      if (!rpc) { setError(true); return; }
      busy = true; setRefreshing(true);
      const [quota, credits, recommendation] = await Promise.allSettled([
        rpc.call('billing:getInfo', null), rpc.call('billing:getMedia', null), rpc.call('billing:getPartnerCode', null),
      ]);
      busy = false;
      if (!alive) return;
      setRefreshing(false); setNow(Date.now());
      setError(quota.status === 'rejected' || !quota.value);
      if (quota.status === 'fulfilled' && quota.value) { setInfo(quota.value); setLoadedAt(Date.now()); }
      setMediaFailed(credits.status === 'rejected');
      if (credits.status === 'fulfilled') setMedia(credits.value);
      if (recommendation.status === 'fulfilled') setPartner(recommendation.value);
    };
    refreshRef.current = refresh;
    void refresh(); void models.refresh();
    const poll = setInterval(() => { void refresh(); }, 60000);
    const sub = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => { alive = false; clearInterval(poll); sub.remove(); refreshRef.current = async () => {}; };
    // The model catalog is refreshed on focus without creating a poll per render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rpc]));
  const plan = info ? billing.getBillingPlanData(info.catalog, info.subscriptionPlanId) : null;
  const metrics = info ? usageMetrics(info, now) : null;
  const running = partner?.running;
  const go = (path: Path) => router.push(path);
  const pickTheme = () => Alert.alert(say('Appearance'), undefined, [
    ...THEMES.map(item => ({ text: `${say(item.title)}${theme === item.id ? '  ✓' : ''}`, onPress: () => { void choose(item.id).catch(() => Alert.alert(say('Theme'), say('The appearance could not be saved. Please try again.'))); } })),
    // Android shows three buttons at most: there, a tap beside closes it.
    ...(process.env.EXPO_OS === 'android' ? [] : [{ text: say('Cancel'), style: 'cancel' as const }]),
  ], { cancelable: true });
  const disconnect = () => Alert.alert(say('Unpair this phone?'), say('Your conversations remain available on your computer. You can reconnect this phone later.'), [
    { text: say('Cancel'), style: 'cancel' },
    { text: say('Unpair'), style: 'destructive', onPress: () => { analytics.mobileUnpaired('user'); void unpair().then(() => router.replace('/')).catch(() => Alert.alert(say('Unable to unpair'), say('Please try again.'))); } },
  ]);
  const card = { borderRadius: 24, paddingVertical: 4, backgroundColor: colors.secondaryBackground, overflow: 'hidden' } as const;
  const version = Constants.expoConfig?.version ?? '';

  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
    <ScreenTop left={<RoundButton icon="sf:xmark" label="Close" onPress={() => router.back()} />} title="Settings" />
    <ScrollView style={{ flex: 1 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refreshRef.current()} tintColor={colors.label} />}
      contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 18 }}>
      {error && <Pressable accessibilityRole="button" onPress={() => void refreshRef.current()} style={[card, { padding: 18 }]}><Text style={{ fontSize: 15, color: colors.destructive }}>Your account could not be refreshed. Tap to retry.</Text></Pressable>}
      {!info && !error && <ActivityIndicator color={colors.label} />}

      {info && <View style={card}>
        <Row icon="sf:person" label="Account" value={plan?.displayName ?? say('No plan')} detail={info.userEmail ?? undefined} onPress={() => go('/plans')} />
        {metrics && <Row icon="sf:chart.bar" label="Usage" value={`${metrics.week} %`} onPress={() => setUsageOpen(open => !open)} open={usageOpen} />}
        {usageOpen && <View style={{ paddingHorizontal: 12, paddingBottom: 12 }}><UsagePanel info={info} media={media} mediaFailed={mediaFailed} now={now} loadedAt={loadedAt} /></View>}
        {running && <Row icon="sf:calendar" label={`${running.plan} · free until ${dayWords(running.endsAt)}`} />}
        {partner?.partner && <Row icon="sf:person.2" label="Recommended by" value={partner.partner} />}
        {partner?.canRedeem && !partner.partner && <Row icon="sf:number" label="Partner code" onPress={() => go('/partner-code')} />}
        {info.adminUrl?.startsWith('https://') && <Row icon="sf:globe" label="Admin console" external onPress={() => void WebBrowser.openBrowserAsync(info.adminUrl!)} />}
      </View>}

      <View style={card}>
        <Row icon="sf:paintpalette" label="Your Djazzi" onPress={() => go('/look')} />
        <Row icon="sf:link" label="Connected apps" onPress={() => go('/connect')} />
      </View>

      <View style={card}>
        <Row icon="sf:bell" label="Notifications" onPress={() => go('/notifications')} />
        <Row icon="sf:cpu" label="Default model" right={<ModelPill models={models} />} />
        <Row icon="sf:speaker.wave.2" label="Read replies aloud" right={<Switch value={readAloud} onValueChange={setReadAloud} accessibilityLabel={say('Read replies aloud')} trackColor={{ true: soft.on, false: soft.raised }} {...WHITE_THUMB} />} />
        <Row icon="sf:sun.max" label="Appearance" value={say(THEMES.find(item => item.id === theme)?.title ?? 'System')} onPress={pickTheme} />
        <Row icon="sf:globe" label="Language" value={phoneLang() === 'fr' ? 'Français' : 'English'} detail="The language follows your phone." />
        <Row icon="sf:desktopcomputer" label="Linked computer" value={pairing?.name ?? '—'} detail={status === 'connected' ? undefined : 'Reconnecting…'} />
      </View>

      {pairing && <View style={card}><Row label="Unpair this phone" danger onPress={disconnect} /></View>}

      <View style={{ alignItems: 'center', gap: 8, paddingTop: 24 }}>
        {look ? <AgentShape shape={look.shape} color={adaptive(look.color, dark)} size={64} /> : <DjazziMark size={64} />}
        <Text style={{ fontSize: 22, fontWeight: '600', color: colors.label }}>Djazzi</Text>
        {!!version && <Text style={{ fontSize: 15, color: colors.tertiaryLabel }}>{version}</Text>}
      </View>
    </ScrollView>
  </SafeAreaView>;
}

function Chevron({ external, open }: { external?: boolean; open?: boolean }) {
  const colors = useColors();
  return <Image source={external ? 'sf:arrow.up.right' : open ? 'sf:chevron.down' : 'sf:chevron.right'} style={{ width: 13, height: 13 }} tintColor={colors.tertiaryLabel} />;
}

function Row({ icon, label, value, detail, onPress, danger, external, open, right }: {
  icon?: string; label: string; value?: string; detail?: string; onPress?: () => void; danger?: boolean; external?: boolean; open?: boolean; right?: ReactNode;
}) {
  const colors = useColors();
  return <Pressable accessibilityRole={onPress ? 'button' : undefined} accessibilityState={open === undefined ? undefined : { expanded: open }} disabled={!onPress} onPress={onPress}
    style={({ pressed }) => ({ minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingVertical: 8, opacity: pressed ? 0.6 : 1 })}>
    {icon ? <Image source={icon} style={{ width: 21, height: 21 }} tintColor={colors.label} /> : null}
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={{ color: danger ? colors.destructive : colors.label, fontSize: 16.5 }}>{say(label)}</Text>
      {detail ? <Text numberOfLines={1} style={{ color: colors.tertiaryLabel, fontSize: 13.5 }}>{say(detail)}</Text> : null}
    </View>
    {value ? <Text numberOfLines={1} style={{ maxWidth: '50%', textAlign: 'right', color: colors.secondaryLabel, fontSize: 15.5 }}>{value}</Text> : null}
    {right}
    {onPress && !danger && <Chevron external={external} open={open} />}
  </Pressable>;
}
