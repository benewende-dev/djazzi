import { StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/theme/colors';
import type { WorkPlan } from '@/lib/work-plan';

// DJAZZI(30/11/2026): Djazzi's plan on the phone (mockup « Djazzi par
// étapes », artboard T1): a checklist above the work that ticks as it goes,
// the step under way in bold, « Your approval » on a step that sends or pays.

export function WorkPlanCard({ plan, live }: { plan: WorkPlan; live: boolean }) {
  const colors = useColors();
  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.separator }]}>
      <View style={styles.head}>
        <Text style={[styles.title, { color: colors.label }]}>The plan</Text>
        <Text style={[styles.count, { color: colors.tertiaryLabel }]}>{`${plan.done} of ${plan.total}`}</Text>
      </View>
      {plan.steps.map((step, i) => {
        const done = step.status === 'done';
        const now = live && i === plan.current && !done;
        return (
          <View key={`${i}-${step.text}`} style={styles.row}>
            <View
              style={[
                styles.dot,
                { borderColor: done || now ? colors.label : colors.tertiaryLabel },
                done && { backgroundColor: colors.label },
              ]}
            >
              {done ? <Text style={[styles.tick, { color: colors.background }]}>✓</Text> : now ? <View style={[styles.inner, { backgroundColor: colors.label }]} /> : null}
            </View>
            <Text
              style={[
                styles.text,
                { color: done ? colors.tertiaryLabel : colors.label },
                done && styles.struck,
                now && styles.now,
              ]}
            >
              {step.text}
            </Text>
            {step.approval && !done ? (
              <Text style={[styles.approval, { color: colors.secondaryLabel, borderColor: colors.separator }]}>Your approval</Text>
            ) : null}
          </View>
        );
      })}
      <View style={styles.bar}>
        {plan.steps.map((step, i) => (
          <View
            key={i}
            style={[styles.seg, { backgroundColor: step.status === 'done' ? colors.label : colors.separator }]}
          />
        ))}
      </View>
    </View>
  );
}

/** A section's name, above the steps it groups. */
export function SectionLabel({ title }: { title: string }) {
  const colors = useColors();
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionText, { color: colors.tertiaryLabel }]}>{title.toUpperCase()}</Text>
      <View style={[styles.rule, { backgroundColor: colors.separator }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingVertical: 12, gap: 2 },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 4 },
  title: { fontSize: 14, fontWeight: '600' },
  count: { fontSize: 12, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 30 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 1.2, alignItems: 'center', justifyContent: 'center' },
  inner: { width: 6, height: 6, borderRadius: 3 },
  tick: { fontSize: 10, fontWeight: '700', lineHeight: 12 },
  text: { flex: 1, fontSize: 14 },
  struck: { textDecorationLine: 'line-through' },
  now: { fontWeight: '600' },
  approval: { fontSize: 11, borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  bar: { flexDirection: 'row', gap: 4, marginTop: 8 },
  seg: { flex: 1, height: 3, borderRadius: 2 },
  section: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, marginBottom: 2 },
  sectionText: { fontSize: 11, fontWeight: '600', letterSpacing: 0.6 },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
});
