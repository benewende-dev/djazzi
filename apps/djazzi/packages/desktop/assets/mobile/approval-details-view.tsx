import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { approvalDetails, argumentLabel } from '@/lib/djazzi-approval-details';
import { say } from '@/lib/say';
import { shownArguments } from '@/lib/spaces/connections';
import { useColors } from '@/theme/colors';

// DJAZZI(25/12/2026): the middle of the approval card: the action in words and
// what it will run with, long values cut until asked for.
export function ApprovalDetailsView({ pending, input }: { pending: { toolName: string; request?: unknown }; input: unknown }) {
  const colors = useColors();
  const [all, setAll] = useState(false);
  const { action, args } = approvalDetails(pending, input);
  const { rows, more, cut } = shownArguments(args, all);
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontSize: 16, fontWeight: '600', color: colors.label }}>{say(action)}</Text>
      {rows.map(([name, value]) => (
        <View key={name}>
          <Text style={{ fontSize: 13, color: colors.secondaryLabel }}>{say(argumentLabel(name))}</Text>
          <Text selectable style={{ fontSize: 15, lineHeight: 21, color: colors.label }}>{value}</Text>
        </View>
      ))}
      {more > 0 || cut ? (
        <Pressable accessibilityRole="button" onPress={() => setAll((v) => !v)} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
          <Text style={{ fontSize: 15, fontWeight: '600', color: colors.label }}>{all ? 'Show less' : 'Show more'}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
