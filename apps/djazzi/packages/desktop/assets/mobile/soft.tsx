import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { useColors } from '@/theme/colors';
import { __djazziT as translate } from '@/djazzi-i18n/mobile/runtime';

// DJAZZI(24/12/2026): what the simplified phone's screens share (mockup
// « Téléphone simplifié », claude.ai/artifact/7KLR9ZRXNCnyzYPVXZVr9M, the
// founder's yes on 24/12/2026): Djazzi's orange, the round buttons and the
// line at the top of a screen. The orange stays rare: one's own messages,
// « New », the icons of « More », what waits for an answer.

const NIGHT = { orange: '#F4925A', onOrange: '#1B120C', icon: '#F4925A', on: '#D9692E', raised: '#34312C' };
// By day the icons and the switches darken, to stay readable on paper white.
const DAY: typeof NIGHT = { orange: '#F4925A', onOrange: '#1B120C', icon: '#B8501C', on: '#D9692E', raised: '#e4e0d8' };

export function useSoft(): typeof NIGHT {
  return useColors().isDark ? NIGHT : DAY;
}

/** A browser's switch is teal unless told otherwise; the phone draws its own white one. */
export const WHITE_THUMB = Platform.OS === 'web' ? ({ thumbColor: '#ffffff', activeThumbColor: '#ffffff' } as object) : {};

export const tap = () => { if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync(); };

export function RoundButton({ icon, label, onPress, plain = false, disabled = false }: { icon: string; label: string; onPress: () => void; plain?: boolean; disabled?: boolean }) {
  const colors = useColors();
  return <Pressable accessibilityRole="button" accessibilityLabel={translate(label)} accessibilityState={{ disabled }} disabled={disabled} onPress={() => { tap(); onPress(); }}
    style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: plain ? 'transparent' : colors.secondaryBackground, opacity: disabled ? 0.4 : pressed ? 0.6 : 1 })}>
    <Image source={icon} style={{ width: 19, height: 19 }} tintColor={colors.label} />
  </Pressable>;
}

/** The line at the top of a screen: a button, the screen's name, a button. */
export function ScreenTop({ left, title, right }: { left: ReactNode; title?: string; right?: ReactNode }) {
  const colors = useColors();
  return <View style={{ height: 60, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
    {left}
    <View style={{ flex: 1, alignItems: 'center' }}>
      {title ? <Text accessibilityRole="header" numberOfLines={1} style={{ fontSize: 17, fontWeight: '600', color: colors.label }}>{translate(title)}</Text> : null}
    </View>
    {right ?? <View style={{ width: 46 }} />}
  </View>;
}
