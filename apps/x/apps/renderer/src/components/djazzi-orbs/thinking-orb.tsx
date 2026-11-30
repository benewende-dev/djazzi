import { useEffect, useRef } from 'react';
import { CX, CY, ORB_LABELS, STILL, VIEW, orbFrame, orbInk, type OrbShape } from './drawings';
import { useReducedMotion, useResolvedDark } from './theme';
import type { OrbSize, OrbState, OrbTheme } from './types';

// DJAZZI(24/11/2026): the orb on a canvas, for the desktop and the browser.
// Adapted from thinking-orbs' src/ThinkingOrb.tsx (MIT, see ./README.md):
// one shared clock keeps every orb in phase, each pauses offscreen and on a
// hidden page, and Reduce Motion gets one still frame.
// DJAZZI(30/11/2026): it paints Djazzi's own drawings (./drawings.ts, the
// soft-style mockup), no longer thinking-orbs' engine.

/** Paints one frame's shapes, in the drawings' coordinates. */
function paint(ctx: CanvasRenderingContext2D, shapes: OrbShape[], ink: string) {
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;
  for (const s of shapes) {
    ctx.globalAlpha = Math.max(0, Math.min(1, s.a));
    if (s.kind === 'dot') { ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill(); }
    else if (s.kind === 'ellipse') { ctx.beginPath(); ctx.ellipse(s.x, s.y, s.rx, s.ry, 0, 0, Math.PI * 2); ctx.fill(); }
    else if (s.kind === 'rect') ctx.fillRect(s.x, s.y, s.w, s.h);
    else {
      const path = new Path2D(s.d);
      if (s.stroke) { ctx.lineWidth = s.stroke; ctx.stroke(path); }
      else ctx.fill(path, s.evenOdd ? 'evenodd' : 'nonzero');
    }
  }
  ctx.globalAlpha = 1;
}

export function ThinkingOrb({ state = 'working', size = 20, diameter, theme = 'auto', className }: {
  state?: OrbState;
  /** The tuned design: 64 for an avatar, 20 next to text. */
  size?: OrbSize;
  /** Draw the design at another size, in CSS pixels. */
  diameter?: number;
  theme?: OrbTheme;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const dark = useResolvedDark(theme, ref);
  const reduced = useReducedMotion();
  const px = diameter ?? size;

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, (typeof devicePixelRatio !== 'undefined' && devicePixelRatio) || 1);
    canvas.width = Math.round(px * dpr);
    canvas.height = Math.round(px * dpr);

    const k = px / VIEW;
    const ink = orbInk(dark);
    const frame = (t: number) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * (px / 2 - CX * k), dpr * (px / 2 - CY * k));
      paint(ctx, orbFrame(state, size, t), ink);
    };
    const now = () => performance.now() / 1000;

    if (reduced) {
      frame(STILL);
      return;
    }

    let raf = 0;
    let running = false;
    const loop = () => {
      frame(now());
      if (running) raf = requestAnimationFrame(loop);
    };
    const start = () => {
      if (running) return;
      running = true;
      raf = requestAnimationFrame(loop);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };

    frame(now());
    let visible = true;
    const io = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible && document.visibilityState !== 'hidden') start();
        else stop();
      })
      : null;
    io?.observe(canvas);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') stop();
      else if (visible) start();
    };
    document.addEventListener('visibilitychange', onVisibility);
    if (!io) start();

    return () => {
      stop();
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [state, size, px, dark, reduced]);

  return <canvas ref={ref} role="img" aria-label={ORB_LABELS[state]} className={className} style={{ width: px, height: px, display: 'block', flexShrink: 0 }} />;
}
