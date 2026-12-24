import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { Image } from 'expo-image';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { baarasseurs as team } from '@x/shared';

import { AnnouncementBanner } from '@/components/announcement-banner';
import { DjazziMark } from '@/components/djazzi-mark';
import { LivingShape, adaptive, useLook } from '@/components/agent-shape';
import { ChatComposer } from '@/components/chat-composer';
import { MenuButton } from '@/components/djazzi-side-menu';
import { RoundButton, ScreenTop, tap } from '@/components/djazzi-soft';
import { BaarasseurAvatar, useBaarasseurs } from '@/lib/baarasseurs';
import { useChats } from '@/lib/chats';
import { FIRST_NAME_KEY } from '@/components/djazzi-welcome';
import { useConnection } from '@/lib/connection';
import { connectInstance, SignInError, type SignInProblem } from '@/lib/djazzi-sign-in';
import { useComposerAttachments, stageAttachments } from '@/lib/composer-attachments';
import { useSpacesAccount } from '@/lib/spaces/account';
import { NOTIFY_INTRO_KEY } from '@/lib/push';
import { useVoiceInput } from '@/lib/voice';
import { useColors } from '@/theme/colors';
import { __djazziT as translate } from '@/djazzi-i18n/mobile/runtime';

/** Why a device could not be linked, in words (translated on screen). */
const LINK_PROBLEM: Partial<Record<SignInProblem, string>> & { other: string } = {
  too_many_devices: 'Too many devices on this account (10 at most). Remove old ones in the computer app’s settings, then try again.',
  instances_full: 'Early access is full for now: your chats will open as soon as a place frees up.',
  no_instance: 'Your Djazzi can’t be reached right now. Try again in a moment.',
  network: 'No connection. Check your internet, then try again.',
  other: 'This device could not be linked. Try again in a moment.',
};

/** « benewende.yann@… » → BY, as the account shows who is signed in. */
export function initials(email: string | undefined): string {
  const local = (email ?? '').split('@')[0] ?? '';
  const parts = local.split(/[._\-+]+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : local.slice(0, 2);
  return letters.toUpperCase() || '·';
}

/** Good morning until noon, good afternoon until six, then good evening; with the first name when one was given. */
function greeting(name: string | null, hour: number): string {
  if (hour < 12) return name ? translate('Good morning, $1', [name]) : translate('Good morning');
  if (hour < 18) return name ? translate('Good afternoon, $1', [name]) : translate('Good afternoon');
  return name ? translate('Good evening, $1', [name]) : translate('Good evening');
}

// DJAZZI(24/12/2026): the home, simplified (mockup « Téléphone simplifié »,
// claude.ai/artifact/7KLR9ZRXNCnyzYPVXZVr9M, the founder's call after the
// ChatGPT app): the menu and the messages on top, Djazzi and its greeting in
// the middle, what waits for an answer when something does, then one line to
// write or dictate. No ideas and no model here any more: the model is chosen
// in the settings, or behind the conversation's « + ».
export default function HomeScreen() {
  const colors = useColors();
  const { pairing, rpc, pair } = useConnection();
  const account = useSpacesAccount();
  const { entries, refresh } = useChats();
  const { team: bots } = useBaarasseurs();
  const files = useComposerAttachments();
  const voice = useVoiceInput(rpc);
  const [linking, setLinking] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkTried, setLinkTried] = useState(false);
  // DJAZZI(07/11/2026): the face the person chose for their Djazzi (welcome.tsx).
  const look = useLook();
  const dark = useColorScheme() === 'dark';
  const [name, setName] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [dictating, setDictating] = useState(false);
  const [hour, setHour] = useState(() => new Date().getHours());

  useEffect(() => { void AsyncStorage.getItem(FIRST_NAME_KEY).then(setName, () => {}); }, []);
  useFocusEffect(useCallback(() => {
    setHour(new Date().getHours());
    void refresh();
  }, [refresh]));
  // Once linked, say why notifications matter before iPhone asks (notify-intro.tsx).
  useEffect(() => {
    if (!pairing) return;
    let alive = true;
    void (async () => {
      const asked = await AsyncStorage.getItem(NOTIFY_INTRO_KEY).catch(() => 'later');
      if (asked || !alive) return;
      const { granted, canAskAgain } = await Notifications.getPermissionsAsync();
      if (granted || !canAskAgain) { await AsyncStorage.setItem(NOTIFY_INTRO_KEY, granted ? 'yes' : 'later').catch(() => {}); return; }
      if (alive) router.push('/notify-intro');
    })();
    return () => { alive = false; };
  }, [pairing]);

  // The newest chat that stopped to ask the person: said on the home, one tap away.
  const waiting = useMemo(() => entries.find(entry => entry.latestTurnStatus === 'suspended'), [entries]);
  const asking = waiting ? bots?.find(b => b.id === team.baarasseurIdOf(waiting.lastAgentId)) ?? null : null;

  const send = () => {
    if (!draft.trim() && !files.files.length) return;
    tap(); Keyboard.dismiss();
    router.push({ pathname: '/chat', params: { id: '', draft: draft.trim(), submit: '1', attachments: stageAttachments(files.files) } });
    setDraft(''); files.clear();
  };
  const dictate = async () => {
    if (!rpc || dictating) return;
    setDictating(true);
    try {
      if (voice.state === 'recording') {
        const text = await voice.finish();
        if (text) setDraft(previous => `${previous.trim()}${previous.trim() ? ' ' : ''}${text}`);
      } else if (await voice.start() === 'denied') {
        Alert.alert('Microphone access', 'Allow microphone access in Settings to dictate a message.');
      }
    } catch {
      await voice.cancel();
      Alert.alert('Dictation', 'Your message could not be transcribed. Please try again.');
    } finally { setDictating(false); }
  };
  // DJAZZI(09/11/2026): signed in but not linked (the browser at chat.djazzi.com showed it):
  // the account's own session links this device here, and says why when it cannot.
  const accountSession = account.voiceSession();
  const link = async () => {
    if (!accountSession) {
      // In a browser there is no computer to scan: sign in again, with a code or a password.
      if (Platform.OS === 'web') { await account.signOut().catch(() => {}); router.replace('/spaces'); return; }
      router.push('/pairing');
      return;
    }
    setLinking(true);
    setLinkError(null);
    try {
      const server = await connectInstance(accountSession, Platform.OS === 'web' ? 'Navigateur' : 'iPhone');
      await pair({ url: server.url, token: server.key, name: 'Djazzi' });
    } catch (err) {
      setLinkError(err instanceof SignInError ? LINK_PROBLEM[err.reason] ?? LINK_PROBLEM.other : String(err));
    } finally {
      setLinking(false);
    }
  };
  // In a browser, signed out and unlinked: straight to the sign-in.
  useEffect(() => {
    if (Platform.OS === 'web' && !pairing && account.status === 'signedOut') router.replace('/spaces');
  }, [pairing, account.status]);
  // Once, on arriving signed in but unlinked: the reason shows without a tap.
  useEffect(() => {
    if (pairing || !accountSession || linkTried) return;
    setLinkTried(true);
    void link();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pairing, accountSession, linkTried]);
  if (!pairing) return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 32, backgroundColor: colors.background }}>
      <DjazziMark size={56} motion="loading" />
      <Text style={{ fontSize: 20, fontWeight: '600', color: colors.label }}>{accountSession ? 'Link this device' : Platform.OS === 'web' ? 'Sign in again' : 'Connect your computer'}</Text>
      <Text style={{ fontSize: 15, textAlign: 'center', lineHeight: 22, color: colors.secondaryLabel }}>
        {accountSession ? translate('Your chats and your agents show up here once this device is linked to your Djazzi.') : Platform.OS === 'web' ? translate('Sign in with a code or your password to find your chats and your agents here.') : translate('Your chats and your baarasseurs show up here once the phone is linked to your Djazzi.')}
      </Text>
      <Pressable accessibilityRole="button" disabled={linking} onPress={() => void link()}
        style={{ marginTop: 6, minHeight: 46, paddingHorizontal: 22, borderRadius: 23, justifyContent: 'center', backgroundColor: colors.label, opacity: linking ? 0.6 : 1 }}>
        <Text style={{ fontSize: 16, fontWeight: '600', color: colors.background }}>{linking ? translate('Linking…') : accountSession ? translate('Link') : Platform.OS === 'web' ? translate('Sign in') : translate('Connect')}</Text>
      </Pressable>
      {linkError && <Text accessibilityRole="alert" style={{ maxWidth: 420, fontSize: 14, textAlign: 'center', lineHeight: 20, color: colors.destructive }}>{translate(linkError)}</Text>}
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <ScreenTop left={<MenuButton />} right={<RoundButton icon="sf:bell" label="Messages from Djazzi" onPress={() => router.push('/inbox')} />} />

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 28, paddingVertical: 16, gap: 20 }}>
          <AnnouncementBanner />
          {look ? <LivingShape shape={look.shape} color={adaptive(look.color, dark)} size={68} /> : <DjazziMark size={68} motion="loading" />}
          <Text accessibilityRole="header" style={{ fontSize: 30, lineHeight: 38, fontWeight: '500', textAlign: 'center', color: colors.label }}>{greeting(name, hour)}</Text>
          {waiting && <Pressable accessibilityRole="button" onPress={() => { tap(); router.push({ pathname: '/chat', params: { id: waiting.sessionId, ...(asking ? { agent: team.baarasseurAgentId(asking.id) } : {}) } }); }}
            style={({ pressed }) => ({ maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingHorizontal: 18, borderRadius: 23, backgroundColor: colors.secondaryBackground, opacity: pressed ? 0.7 : 1 })}>
            {asking ? <BaarasseurAvatar b={asking} size={22} /> : <DjazziMark size={22} motion="static" />}
            <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 15, color: colors.label }}>{translate('$1 is waiting for your approval', [asking?.name ?? 'Djazzi'])}</Text>
            <Image source="sf:chevron.right" style={{ width: 11, height: 11 }} tintColor={colors.secondaryLabel} />
          </Pressable>}
        </ScrollView>
        <View style={{ marginHorizontal: 14, marginBottom: 6, borderRadius: 26, borderCurve: 'continuous', backgroundColor: colors.secondaryBackground }}>
          <ChatComposer pill draft={draft} onChange={setDraft} placeholder={translate('Ask Djazzi')}
            files={files.files} onRemove={files.remove} onAttach={() => void files.pick()} picking={files.picking} onSend={send}
            onVoice={rpc ? () => void dictate() : undefined} voiceActive={voice.state === 'recording'} busy={voice.state === 'transcribing'} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
