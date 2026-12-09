import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Text, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useReducedMotion } from '@/components/agent-avatar';
import { interfaceText } from '@/djazzi-i18n/mobile/runtime';
import { useColors } from '@/theme/colors';
import { imageProgress } from './progress';

// DJAZZI(09/12/2026): the image draft on the phone, as on the Mac
// (image-draft.tsx): a grid of dots at the image's shape that a band of light
// crosses, the stage under way above it, and the share done. The band moves
// and its brighter dots move back by as much, so the dots stay put.

const STEP = 14;

// Drawn once per size and colour: the share ticks every 250 ms and must not
// redraw thousands of dots with it (09/12/2026, review).
const Dots = memo(function Dots({ width, height, color, radius }: { width: number; height: number; color: string; radius: number }) {
  const cols = Math.floor(width / STEP);
  const rows = Math.floor(height / STEP);
  const x0 = (width - (cols - 1) * STEP) / 2;
  const y0 = (height - (rows - 1) * STEP) / 2;
  const dots = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    dots.push(<Circle key={`${r}-${c}`} cx={x0 + c * STEP} cy={y0 + r * STEP} r={radius} fill={color} />);
  }
  return <Svg width={width} height={height}>{dots}</Svg>;
});

// When each image call began, kept across the screen's comings and goings:
// back on the chat, the draft resumes where it was instead of at 0 %.
const STARTED = new Map<string, number>();
function startOf(id: string): number {
  let at = STARTED.get(id);
  if (at === undefined) {
    at = Date.now();
    STARTED.set(id, at);
    if (STARTED.size > 50) STARTED.delete(STARTED.keys().next().value as string);
  }
  return at;
}

export function ImageDraft({ id, aspect }: { id: string; aspect: number }) {
  const colors = useColors();
  const still = useReducedMotion();
  const screen = useWindowDimensions();
  const started = useMemo(() => startOf(id), [id]);
  const [now, setNow] = useState(started);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const sweep = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (still || !size) return;
    const loop = Animated.loop(Animated.timing(sweep, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [still, size, sweep]);

  const { percent, label } = imageProgress(now - started);
  const share = String(percent) + '\u202f%';
  const band = size ? size.width * 0.3 : 0;
  const x = useMemo(() => sweep.interpolate({ inputRange: [0, 1], outputRange: size ? [-band, size.width] : [0, 0] }), [sweep, size, band]);
  const back = useMemo(() => Animated.multiply(x, -1), [x]);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!size || size.width !== width || size.height !== height) setSize({ width, height });
  };

  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={interfaceText(label)} accessibilityValue={{ min: 0, max: 100, now: percent }} style={{ gap: 8, width: '100%', maxWidth: 420 }}>
      <Text style={{ fontSize: 14, color: colors.tertiaryLabel }}>{interfaceText(label)}</Text>
      <View onLayout={onLayout} style={{ width: '100%', maxWidth: Math.round(screen.height * 0.6 * aspect), aspectRatio: aspect, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.secondaryBackground, borderWidth: 1, borderColor: colors.separator }}>
        {size && <Dots width={size.width} height={size.height} color={colors.tertiaryLabel} radius={1.2} />}
        {size && !still && (
          <Animated.View style={{ position: 'absolute', top: 0, bottom: 0, width: band, overflow: 'hidden', transform: [{ translateX: x }] }}>
            <Animated.View style={{ transform: [{ translateX: back }] }}>
              <Dots width={size.width} height={size.height} color={colors.label} radius={1.5} />
            </Animated.View>
          </Animated.View>
        )}
        <View style={{ position: 'absolute', left: 12, bottom: 12, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: colors.background }}>
          <Text style={{ fontSize: 12, color: colors.secondaryLabel, fontVariant: ['tabular-nums'] }}>{share}</Text>
        </View>
      </View>
    </View>
  );
}
