import type { BottomTabBarProps } from 'expo-router/tabs';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { baarasseurs as team } from '@x/shared';

import { BaarasseurAvatar, useBaarasseurs } from '@/lib/baarasseurs';
import { useChats } from '@/lib/chats';
import { useConnection } from '@/lib/connection';
import { useSpacesAccount } from '@/lib/spaces/account';
import { useWebWide } from '@/components/djazzi-web-frame';
import { DjazziBotsGlyph } from '@/components/djazzi-bots-glyph';
import { tap, useSoft } from '@/components/djazzi-soft';
import { useColors } from '@/theme/colors';
import { __djazziT as translate } from '@/djazzi-i18n/mobile/runtime';

// DJAZZI(24/12/2026): the bar at the foot, three icons and no words (mockup
// « Téléphone simplifié », claude.ai/artifact/7KLR9ZRXNCnyzYPVXZVr9M): the
// home, Djazzi Bots with the face of the last bot spoken to, « More » for all
// the rest. It replaces the four labelled places of 30/11/2026. An orange dot
// on Djazzi Bots says that one of them waits for an answer. Djazzi Bots is a
// screen of its own over the tabs: it shows this same bar (BottomBar).

export type Place = 'home' | 'bots' | 'more';

/** To one of the three places. Off the tabs, what was opened over them is closed. */
export function goPlace(place: Place, onTabs: boolean): void {
  if (place === 'bots') { if (onTabs) router.push('/baarasseurs'); else router.dismissTo('/baarasseurs'); return; }
  const path = place === 'home' ? '/(tabs)/home' : '/(tabs)/more';
  if (onTabs) router.navigate(path); else router.dismissTo(path);
}

/** The last bot spoken to (else the first of the team), and whether one of them waits for an answer. */
export function useLastBot() {
  const { team: bots } = useBaarasseurs();
  const { entries } = useChats();
  const botOf = (agentId: string | undefined) => bots?.find(b => b.id === team.baarasseurIdOf(agentId));
  const last = entries.map(e => botOf(e.lastAgentId)).find(Boolean) ?? bots?.[0] ?? null;
  const waiting = entries.some(e => e.latestTurnStatus === 'suspended' && botOf(e.lastAgentId));
  return { bot: last, waiting };
}

/** `here`: the place's own first screen is shown, so its icon leads nowhere; `onTabs`: the bar belongs to the tabs. */
export function BottomBar({ current, onTabs = false, here = false }: { current: Place; onTabs?: boolean; here?: boolean }) {
  const colors = useColors();
  const soft = useSoft();
  const insets = useSafeAreaInsets();
  const { pairing } = useConnection();
  const account = useSpacesAccount();
  const webWide = useWebWide();
  const { bot, waiting } = useLastBot();
  // Nobody signed in yet (onboarding, the sign-in screen): nothing to switch to.
  if (webWide || !(pairing || account.status === 'signedIn')) return null;

  const places: Array<{ id: Place; label: string }> = [{ id: 'home', label: 'Home' }, { id: 'bots', label: 'Djazzi Bots' }, { id: 'more', label: 'More' }];
  return <View accessibilityRole="tablist" style={{ flexDirection: 'row', justifyContent: 'space-around', paddingTop: 6, paddingHorizontal: 40, paddingBottom: Math.max(insets.bottom - 8, 10), backgroundColor: colors.background }}>
    {places.map(({ id, label }) => {
      const selected = current === id;
      const name = translate(label);
      return <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected }} accessibilityLabel={id === 'bots' && waiting ? `${name}, ${translate('Waiting for your approval')}` : name}
        onPress={() => { tap(); if (!selected || !here) goPlace(id, onTabs); }}
        style={({ pressed }) => ({ width: 68, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? soft.raised : 'transparent', opacity: pressed ? 0.6 : 1 })}>
        {id === 'bots' ? (bot ? <BaarasseurAvatar b={bot} size={26} /> : <DjazziBotsGlyph size={24} color={colors.label} />)
          : <Image source={id === 'home' ? 'sf:house' : 'sf:square.grid.2x2'} style={{ width: 23, height: 23 }} tintColor={colors.label} />}
        {id === 'bots' && waiting ? <View style={{ position: 'absolute', top: 6, right: 16, width: 9, height: 9, borderRadius: 5, backgroundColor: soft.orange }} /> : null}
      </Pressable>;
    })}
  </View>;
}

/** The tabs that show the bar, and the place each belongs to; the others keep their own foot. */
const SHOWN_ON: Record<string, Place> = { home: 'home', more: 'more', todo: 'more', email: 'more' };

export function PillTabBar({ state }: BottomTabBarProps) {
  const focused = state.routes[state.index];
  // Deeper than a tab's first screen (an email): no bar.
  const nested = (focused.state?.index ?? 0) > 0;
  const current = SHOWN_ON[focused.name];
  if (!current || nested) return null;
  return <BottomBar current={current} onTabs here={focused.name === current} />;
}
