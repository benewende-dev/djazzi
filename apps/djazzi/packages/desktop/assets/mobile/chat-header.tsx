import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { useState } from 'react';
import { ActionSheetIOS, Alert, Modal, Platform, Pressable, Text, View, useColorScheme } from 'react-native';
import { baarasseurs as shared } from '@x/shared';

import { DjazziMark } from '@/components/djazzi-mark';
import { AgentShape, adaptive, useLook } from '@/components/agent-shape';
import { BaarasseurAvatar, type Baarasseur } from '@/lib/baarasseurs';
import { RoundButton } from '@/components/djazzi-soft';
import { useColors } from '@/theme/colors';
import { __djazziT as translate } from '@/djazzi-i18n/mobile/runtime';

// DJAZZI(24/12/2026): the conversation's header (mockup « Téléphone
// simplifié », claude.ai/artifact/7KLR9ZRXNCnyzYPVXZVr9M): whom you talk to in
// the middle, a tap opens the choices « … » used to hold; on the right, the
// button to talk instead of writing. The other chats are in the menu, on the
// left of the same line.

const profile = (b: Baarasseur | null) => b
  ? router.push({ pathname: '/baarasseurs/recruit', params: { id: b.id } })
  : router.push('/look');

export function ChatTitle({ baarasseur }: { baarasseur: Baarasseur | null }) {
  const colors = useColors();
  const look = useLook();
  const dark = useColorScheme() === 'dark';
  const name = baarasseur?.name ?? 'Djazzi';
  // The browser has no system sheet (React Native's Alert does nothing there): ours.
  const [listed, setListed] = useState(false);
  const choices = [
    { label: translate('View profile'), run: () => profile(baarasseur) },
    { label: translate('New conversation'), run: () => router.replace({ pathname: '/chat', params: { id: '', agent: baarasseur ? shared.baarasseurAgentId(baarasseur.id) : undefined } }) },
  ];
  const open = () => {
    if (Platform.OS === 'web') setListed(true);
    else if (process.env.EXPO_OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions({ options: [...choices.map(c => c.label), translate('Cancel')], cancelButtonIndex: choices.length },
        index => choices[index]?.run());
    } else {
      Alert.alert(name, undefined, [...choices.map(c => ({ text: c.label, onPress: c.run })), { text: translate('Cancel'), style: 'cancel' }]);
    }
  };
  return <><Pressable accessibilityRole="button" accessibilityLabel={name} accessibilityHint={translate('Open the choices of this conversation')} onPress={open}
    style={({ pressed }) => ({ height: 44, flexDirection: 'row', alignItems: 'center', gap: 8, opacity: pressed ? 0.6 : 1 })}>
    {baarasseur ? <BaarasseurAvatar b={baarasseur} size={28} /> : look ? <AgentShape shape={look.shape} color={adaptive(look.color, dark)} size={28} /> : <DjazziMark size={28} />}
    <Text numberOfLines={1} style={{ maxWidth: 170, fontSize: 17, fontWeight: '600', color: colors.label }}>{name}</Text>
    <Image source="sf:chevron.down" style={{ width: 14, height: 14 }} tintColor={colors.tertiaryLabel} />
  </Pressable>
  {listed && <Modal transparent visible animationType="none" onRequestClose={() => setListed(false)}>
    <Pressable accessibilityRole="button" accessibilityLabel={translate('Close the menu')} onPress={() => setListed(false)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
    <View accessibilityRole="menu" style={{ position: 'absolute', top: 60, alignSelf: 'center', minWidth: 240, padding: 6, borderRadius: 20, backgroundColor: colors.secondaryBackground, borderWidth: 1, borderColor: colors.separator }}>
      {choices.map(c => <Pressable key={c.label} accessibilityRole="menuitem" onPress={() => { setListed(false); c.run(); }}
        style={({ pressed }) => ({ minHeight: 46, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 14, backgroundColor: pressed ? colors.background : 'transparent' })}>
        <Text style={{ fontSize: 16, color: colors.label }}>{c.label}</Text>
      </Pressable>)}
    </View>
  </Modal>}</>;
}

/** « Talk to … »: the same conversation, aloud. */
export function ChatTalk({ baarasseur, onPress, disabled }: { baarasseur: Baarasseur | null; onPress: () => void; disabled?: boolean }) {
  return <RoundButton icon="sf:phone" label={translate('Talk to $1', [baarasseur?.name ?? 'Djazzi'])} onPress={onPress} disabled={disabled} />;
}

/** The empty conversation with Djazzi: its greeting the first time (home passes `first`), else a hint. */
export function DjazziGreeting() {
  const colors = useColors();
  const { first } = useLocalSearchParams<{ first?: string }>();
  if (first !== '1') return <Text style={{ fontSize: 15, color: colors.tertiaryLabel }}>Ask anything to get started</Text>;
  return <View style={{ alignSelf: 'stretch', marginTop: 18, marginHorizontal: 24, padding: 14, borderRadius: 18, backgroundColor: colors.secondaryBackground }}>
    <Text style={{ fontSize: 16, lineHeight: 22, color: colors.label }}>Hello, I'm Djazzi. Before we start, what should I call you?</Text>
  </View>;
}
