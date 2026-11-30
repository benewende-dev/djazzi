import type { BottomTabBarProps } from 'expo-router/tabs';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useConnection } from '@/lib/connection';
import { useSpacesAccount } from '@/lib/spaces/account';
import { useWebWide } from '@/components/djazzi-web-frame';
import { useColors } from '@/theme/colors';
import { DjazziBotsGlyph } from '@/components/djazzi-bots-glyph';
import { __djazziT as translate } from '@/djazzi-i18n/mobile/runtime';

// DJAZZI(23/11/2026): the bar at the foot, a pill as in the new Claude app
// (the founder's call, mockup artboards Tel-Accueil and Tel-Groupes at
// claude.ai/artifact/MMrtTpNSjyPBNFvscbxm6F): the four everyday places one
// touch away; the rest is in the menu on the left (side-menu.tsx). Shown on a
// tab's first screen only, and not in Groups once signed in: Spaces has its
// own bar there (spaces/(tabs)/_layout.tsx), two would stack.
// DJAZZI(30/11/2026): Djazzi, Email, Code and Djazzi Bots, in place of
// Djazzi, Groups, Tasks and Studio (the founder's choice N4 in the soft-style
// mockup, claude.ai/artifact/2xeKbLgiwoHEKwbsLMRHUK); Groups, Meetings, Tasks
// and Studio move to the menu on the left. Email is a tab; Code (the projects)
// and Djazzi Bots are screens of their own, opened over the tabs as Studio
// was. All three are paid pages: their routes carry the padlock (work-gate.tsx).

type Place = { name: string; label: string; icon: string; active: string; opens?: '/projects' | '/baarasseurs' };

const PLACES: Place[] = [
  { name: 'home', label: 'Djazzi', icon: 'sf:bubble.left', active: 'sf:bubble.left.fill' },
  { name: 'email', label: 'Email', icon: 'sf:envelope', active: 'sf:envelope.fill' },
  { name: 'code', label: 'Code', icon: 'sf:chevron.left.forwardslash.chevron.right', active: 'sf:chevron.left.forwardslash.chevron.right', opens: '/projects' },
  { name: 'bots', label: 'Djazzi Bots', icon: 'djazzi-d', active: 'djazzi-d', opens: '/baarasseurs' },
];
const SHOWN_ON = new Set(['home', 'email']);

export function PillTabBar({ state, navigation }: BottomTabBarProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { pairing } = useConnection();
  const account = useSpacesAccount();
  const webWide = useWebWide();

  const focused = state.routes[state.index];
  // Deeper than a tab's first screen (a group's chat, an email): no bar.
  const nested = (focused.state?.index ?? 0) > 0;
  // Nobody signed in yet (onboarding, the sign-in screen): nothing to switch to.
  const someone = Boolean(pairing) || account.status === 'signedIn';
  const ownBar = focused.name === 'spaces' && account.status === 'signedIn';
  if (webWide || !SHOWN_ON.has(focused.name) || nested || !someone || ownBar) return null;

  return <View style={{ paddingHorizontal: 14, paddingTop: 4, paddingBottom: Math.max(insets.bottom, 10), backgroundColor: colors.background }}>
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', padding: 5, borderRadius: 34, backgroundColor: colors.secondaryBackground, borderWidth: 0.5, borderColor: colors.separator }}>
      {PLACES.map((place) => {
        const route = state.routes.find((r) => r.name === place.name);
        if (!place.opens && !route) return null;
        const selected = route ? state.routes[state.index]?.key === route.key : false;
        const tint = selected ? colors.label : colors.secondaryLabel;
        const onPress = () => {
          if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
          // Code and Djazzi Bots are paid pages: the free plan sees their padlock (work-gate.tsx).
          if (place.opens) { router.push(place.opens); return; }
          if (!route) return;
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (event.defaultPrevented) return;
          navigation.navigate(route.name);
        };
        return <Pressable key={place.name} onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected }} accessibilityLabel={translate(place.label)}
          style={{ flex: 1, minHeight: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', gap: 3, backgroundColor: selected ? colors.separator : 'transparent' }}>
          {place.icon === 'djazzi-d' ? <DjazziBotsGlyph size={22} color={tint} /> : <Image source={selected ? place.active : place.icon} style={{ width: 22, height: 22 }} tintColor={tint} />}
          <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: selected ? '600' : '500', color: tint }}>{translate(place.label)}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
}
