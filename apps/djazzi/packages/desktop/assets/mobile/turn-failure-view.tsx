import { router } from 'expo-router';
import { Pressable, Text, View, type StyleProp, type TextStyle } from 'react-native';
import { quotaFailure, turnFailure } from '@/lib/djazzi-turn-failure';
import { useColors } from '@/theme/colors';

// DJAZZI(29/11/2026): a failed turn on the phone. The plan's limit says which
// window, when it comes back, and opens the plans, as on the desktop
// (quota-reached-notice.tsx); payment is not open yet and the plans page says
// so. Any other failure stays one plain line.
export function TurnFailure({ error, style }: { error: unknown; style: StyleProp<TextStyle> }) {
  const colors = useColors();
  const quota = quotaFailure(error);
  if (!quota) return <Text style={style}>{turnFailure(error)}</Text>;
  return (
    <View style={{ gap: 4, padding: 14, borderRadius: 14, backgroundColor: colors.card }}>
      <Text style={{ fontSize: 15, fontWeight: '600', color: colors.label }}>{quota.title}</Text>
      {quota.when && <Text style={{ fontSize: 14, color: colors.secondaryLabel }}>{quota.when}</Text>}
      <Pressable accessibilityRole="button" onPress={() => router.push('/plans')} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
        <Text style={{ fontSize: 15, fontWeight: '600', color: colors.accent }}>View plans</Text>
      </Pressable>
    </View>
  );
}
