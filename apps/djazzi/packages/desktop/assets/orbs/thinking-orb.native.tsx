import { useCallback, useEffect, useState } from 'react';
import { AppState, useColorScheme, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { useReducedMotion } from '@/components/agent-avatar';
import { interfaceText } from '@/djazzi-i18n/mobile/runtime';
import { CX, CY, ORB_LABELS, STILL, VIEW, orbFrame, orbInk, type OrbShape } from './drawings';
import type { OrbSize, OrbState } from './types';

// DJAZZI(24/11/2026): the orb on the phone, drawn with react-native-svg (already
// in the app). It runs while the screen shows and the app is in front, at 30
// images a second (plenty for shapes this small); Reduce Motion gets one still
// frame.
// DJAZZI(30/11/2026): the same drawings as the desktop (./drawings.ts, the
// soft-style mockup), no longer thinking-orbs' engine.

const FRAME_MS = 1000 / 30;
/** The drawings' square, around the D's centre. */
const VIEW_BOX = `${CX - VIEW / 2} ${CY - VIEW / 2} ${VIEW} ${VIEW}`;

const now = () => Date.now() / 1000;

function Shape({ s, ink }: { s: OrbShape; ink: string }) {
  const a = Math.max(0, Math.min(1, s.a));
  switch (s.kind) {
    case 'dot': return <Circle cx={s.x} cy={s.y} r={s.r} fill={ink} fillOpacity={a} />;
    case 'ellipse': return <Ellipse cx={s.x} cy={s.y} rx={s.rx} ry={s.ry} fill={ink} fillOpacity={a} />;
    case 'rect': return <Rect x={s.x} y={s.y} width={s.w} height={s.h} fill={ink} fillOpacity={a} />;
    case 'path': return s.stroke
      ? <Path d={s.d} fill="none" stroke={ink} strokeOpacity={a} strokeWidth={s.stroke} />
      : <Path d={s.d} fill={ink} fillOpacity={a} fillRule={s.evenOdd ? 'evenodd' : 'nonzero'} />;
  }
}

export function ThinkingOrb({ state = 'working', size = 20, diameter }: {
  state?: OrbState;
  /** The tuned design: 64 for an avatar, 20 next to text. */
  size?: OrbSize;
  /** Draw the design at another size, in points. */
  diameter?: number;
}) {
  const dark = useColorScheme() === 'dark';
  const reduced = useReducedMotion();
  const [focused, setFocused] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => setForeground(next === 'active'));
    return () => subscription.remove();
  }, []);

  const [shapes, setShapes] = useState<OrbShape[]>(() => orbFrame(state, size, reduced ? STILL : now()));

  useEffect(() => {
    if (reduced) {
      setShapes(orbFrame(state, size, STILL));
      return;
    }
    setShapes(orbFrame(state, size, now()));
    if (!focused || !foreground) return;
    let raf = 0;
    let last = 0;
    const loop = (at: number) => {
      if (at - last >= FRAME_MS) {
        last = at;
        setShapes(orbFrame(state, size, now()));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [state, size, reduced, focused, foreground]);

  const px = diameter ?? size;
  const ink = orbInk(dark);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={interfaceText(ORB_LABELS[state])} style={{ width: px, height: px }}>
      <Svg width={px} height={px} viewBox={VIEW_BOX}>
        {shapes.map((s, i) => <Shape key={i} s={s} ink={ink} />)}
      </Svg>
    </View>
  );
}
