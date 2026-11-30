import type { OrbSize, OrbState } from './types';

// DJAZZI(30/11/2026): the orbs drawn for Djazzi, in place of thinking-orbs'
// engine (the founder's choice in the soft-style mockup,
// claude.ai/artifact/2xeKbLgiwoHEKwbsLMRHUK). « Thinking » is R1, the D in a
// light dotted line whose eyes look round then blink (the old sphere looked
// like Grok's); « Working » is A3, the solid D whose eyes read three lines.
// The six others (searching, writing, connecting, planning, creating,
// listening) are drawn without the D, which stays the agent's own sign.
//
// Pure geometry, no canvas and no React: a frame is a list of shapes in the
// mockup's coordinates, around the D's centre (CX, CY), which the desktop
// paints on a canvas (thinking-orb.tsx) and the phone in SVG
// (thinking-orb.native.tsx). One cycle lasts CYCLE seconds.

/** The centre of the drawing, in the mockup's coordinates. */
export const CX = 505;
export const CY = 376;
/** The side of the square shown around the centre: the D's 252 take 80 % of it. */
export const VIEW = 252 / 0.8;
/** Seconds per cycle. */
export const CYCLE = 3.2;
/** The time shown when the device asks for less motion: one still image. */
export const STILL = CYCLE * 0.5;

/** The logo's D (control/src/d-mark.ts), and its two eyes. */
export const BODY = 'M432 250 H520 C590 250 626 304 626 376 C626 448 590 502 520 502 H432 C405 502 384 481 384 454 V298 C384 271 405 250 432 250 Z';
const EYES: Array<[number, number]> = [[500, 324], [554, 324]];

/** A shape, filled with the ink unless it has a stroke width. `a` is its opacity. */
export type OrbShape =
  | { kind: 'dot'; x: number; y: number; r: number; a: number }
  | { kind: 'ellipse'; x: number; y: number; rx: number; ry: number; a: number }
  | { kind: 'rect'; x: number; y: number; w: number; h: number; a: number }
  | { kind: 'path'; d: string; a: number; stroke?: number; evenOdd?: boolean };

const TAU = Math.PI * 2;
type Point = [number, number];

// The D's outline as lines and cubic curves, to sample it at equal lengths
// without a DOM (the mockup used SVGPathElement.getPointAtLength).
const OUTLINE: Array<Point[]> = [
  [[432, 250], [520, 250]],
  [[520, 250], [590, 250], [626, 304], [626, 376]],
  [[626, 376], [626, 448], [590, 502], [520, 502]],
  [[520, 502], [432, 502]],
  [[432, 502], [405, 502], [384, 481], [384, 454]],
  [[384, 454], [384, 298]],
  [[384, 298], [384, 271], [405, 250], [432, 250]],
];

function cubic([a, b, c, d]: Point[], t: number): Point {
  const u = 1 - t;
  return [
    u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0],
    u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1],
  ];
}

/** The outline as a fine polyline, from the D's top left corner. */
const POLYLINE: Point[] = (() => {
  const out: Point[] = [OUTLINE[0][0]];
  for (const seg of OUTLINE) {
    if (seg.length === 2) { out.push(seg[1]); continue; }
    for (let i = 1; i <= 64; i++) out.push(cubic(seg, i / 64));
  }
  return out;
})();

/** `n` points spread at equal lengths along the D's outline. */
export function ring(n: number): Point[] {
  const lengths = [0];
  for (let i = 1; i < POLYLINE.length; i++) {
    const [ax, ay] = POLYLINE[i - 1];
    const [bx, by] = POLYLINE[i];
    lengths.push(lengths[i - 1] + Math.hypot(bx - ax, by - ay));
  }
  const total = lengths[lengths.length - 1];
  const out: Point[] = [];
  let j = 1;
  for (let k = 0; k < n; k++) {
    const at = (k / n) * total;
    while (j < lengths.length - 1 && lengths[j] < at) j++;
    const span = lengths[j] - lengths[j - 1] || 1;
    const f = (at - lengths[j - 1]) / span;
    const [ax, ay] = POLYLINE[j - 1];
    const [bx, by] = POLYLINE[j];
    out.push([ax + (bx - ax) * f, ay + (by - ay) * f]);
  }
  return out;
}

const RING: Record<OrbSize, Point[]> = { 64: ring(30), 20: ring(14) };

const ease = (u: number) => { const t = Math.max(0, Math.min(1, u)); return t * t * (3 - 2 * t); };
const blink = (p: number) => 1 - 0.9 * Math.max(0, 1 - Math.abs(p - 0.85) / 0.025);
const big = (s: OrbSize) => s >= 40;

/** An ellipse as a closed SVG path, to cut the eyes out of the D. */
const ellipsePath = (x: number, y: number, rx: number, ry: number) =>
  `M${x - rx} ${y} A${rx} ${ry} 0 1 0 ${x + rx} ${y} A${rx} ${ry} 0 1 0 ${x - rx} ${y} Z`;

type Draw = (out: OrbShape[], s: OrbSize, p: number) => void;

const dot = (out: OrbShape[], x: number, y: number, r: number, a: number) => { out.push({ kind: 'dot', x, y, r, a }); };
const eye = (out: OrbShape[], x: number, y: number, r: number, lid: number) => { out.push({ kind: 'ellipse', x, y, rx: r, ry: Math.max(1, r * lid), a: 1 }); };

/** R1, « the eyes that search »: a light dotted D, the eyes look round, then blink. */
const thinking: Draw = (out, s, p) => {
  const r = big(s) ? 7 : 14;
  for (const [x, y] of RING[s]) dot(out, x, y, r, 0.25);
  const turn = TAU * ease((p - 0.1) / 0.6);
  const k = p > 0.1 && p < 0.7 ? 18 : 18 * Math.max(0, 1 - Math.abs(p < 0.1 ? p - 0.1 : p - 0.7) * 10);
  for (const [x, y] of EYES) eye(out, x - Math.sin(turn) * k, y - Math.cos(turn) * k, big(s) ? 15 : 22, blink(p));
};

/** A3, « the eyes that read »: the solid D, its eyes run along three lines. */
const working: Draw = (out, s, p) => {
  const line = Math.min(2, Math.floor(p / 0.28));
  const u = (p - line * 0.28) / 0.28;
  const dx = p < 0.84 ? -34 + 50 * ease(u) : 16 - 50 * ease((p - 0.84) / 0.16);
  const dy = -12 + 12 * line;
  const r = big(s) ? 15 : 20;
  const lid = blink(p);
  const holes = EYES.map(([x, y]) => ellipsePath(x + dx, y + dy, r, Math.max(1, r * lid))).join(' ');
  out.push({ kind: 'path', d: `${BODY} ${holes}`, a: 1, evenOdd: true });
};

/** A radar of dots: a sweep lights the rings. */
const searching: Draw = (out, s, p) => {
  const rings: Array<[number, number]> = big(s) ? [[34, 6], [70, 12], [106, 18]] : [[50, 6], [108, 10]];
  const r = big(s) ? 7 : 15;
  const a = TAU * p;
  dot(out, CX, CY, r * 1.3, 1);
  rings.forEach(([R, n], k) => {
    for (let i = 0; i < n; i++) {
      const th = (TAU * i) / n + k * 0.3;
      const d = (((a - th) % TAU) + TAU) % TAU;
      dot(out, CX + R * Math.cos(th), CY + R * Math.sin(th), r, 0.14 + 0.86 * Math.max(0, 1 - d / 1.4));
    }
  });
};

/** Three lines of dots write themselves, a cursor blinks at the end. */
const composing: Draw = (out, s, p) => {
  const lines: Array<[number, number]> = big(s) ? [[-44, 9], [0, 9], [44, 6]] : [[-40, 5], [40, 3]];
  const step = big(s) ? 24 : 46;
  const r = big(s) ? 8 : 16;
  const total = lines.reduce((t, [, n]) => t + n, 0);
  const shown = Math.min(total, ease(p / 0.75) * total);
  const fade = p > 0.88 ? 1 - ease((p - 0.88) / 0.1) : 1;
  let k = 0;
  let cur: Point | null = null;
  for (const [y, n] of lines) {
    for (let i = 0; i < n; i++, k++) {
      const x = CX - (big(s) ? 96 : 92) + i * step;
      const a = Math.max(0, Math.min(1, shown - k));
      dot(out, x, CY + y, r, 0.12 + 0.88 * a * fade);
      if (a < 1 && !cur) cur = [x, CY + y];
    }
  }
  if (cur && Math.floor(p * 8) % 2 === 0) out.push({ kind: 'rect', x: cur[0] + r * 1.6, y: cur[1] - r * 1.6, w: r * 0.7, h: r * 3.2, a: fade });
};

/** Two linked points: small dots travel from one to the other. */
const connecting: Draw = (out, s, p) => {
  const r = big(s) ? 7 : 14;
  const X = big(s) ? 84 : 90;
  const node = big(s) ? 20 : 30;
  [-X, X].forEach((x, k) => dot(out, CX + x, CY, node * (1 + 0.18 * Math.max(0, Math.cos(TAU * (p - k * 0.5)))), 1));
  const n = big(s) ? 5 : 3;
  for (let i = 0; i < n; i++) {
    const u = (p * 2 + i / n) % 1;
    const dir = i % 2 ? 1 : -1;
    dot(out, CX + dir * (-X + 2 * X * u), CY - Math.sin(Math.PI * u) * (big(s) ? 46 : 60) * dir, r, Math.sin(Math.PI * u));
  }
};

/** Three tasks: each fills, then its box is ticked. */
const weaving: Draw = (out, s, p) => {
  const rows = big(s) ? [-54, 0, 54] : [-50, 50];
  const r = big(s) ? 7 : 15;
  const n = big(s) ? 5 : 3;
  const step = big(s) ? 30 : 52;
  const box = big(s) ? 13 : 24;
  const width = big(s) ? 6 : 10;
  const bx = CX - 110;
  rows.forEach((y, k) => {
    const start = (k / rows.length) * 0.8;
    const u = ease((p - start) / (0.8 / rows.length));
    const fade = p > 0.9 ? 1 - ease((p - 0.9) / 0.08) : 1;
    const top = CY + y - box;
    const left = bx - box;
    const side = box * 2;
    const rr = box * 0.5;
    out.push({ kind: 'path', a: 1, stroke: width,
      d: `M${left + rr} ${top} H${left + side - rr} A${rr} ${rr} 0 0 1 ${left + side} ${top + rr} V${top + side - rr} A${rr} ${rr} 0 0 1 ${left + side - rr} ${top + side} H${left + rr} A${rr} ${rr} 0 0 1 ${left} ${top + side - rr} V${top + rr} A${rr} ${rr} 0 0 1 ${left + rr} ${top} Z` });
    if (u >= 1 && fade > 0) {
      out.push({ kind: 'path', a: fade, stroke: width,
        d: `M${bx - box * 0.5} ${CY + y} L${bx - box * 0.1} ${CY + y + box * 0.45} L${bx + box * 0.55} ${CY + y - box * 0.45}` });
    }
    for (let i = 0; i < n; i++) dot(out, CX - 56 + i * step, CY + y, r, 0.14 + 0.86 * Math.max(0, Math.min(1, u * n - i)) * fade);
  });
};

/** A circle of dots becomes a square, then a triangle. */
const shaping: Draw = (out, s, p) => {
  const N = big(s) ? 24 : 12;
  const R = 110;
  const r = big(s) ? 7 : 15;
  const circle = (u: number): Point => [Math.cos(TAU * u - Math.PI / 2) * R, Math.sin(TAU * u - Math.PI / 2) * R];
  const poly = (k: number, rot: number) => (u: number): Point => {
    const e = Math.floor(u * k);
    const f = u * k - e;
    const a0 = (TAU * e) / k + rot;
    const a1 = (TAU * (e + 1)) / k + rot;
    return [(Math.cos(a0) * (1 - f) + Math.cos(a1) * f) * R, (Math.sin(a0) * (1 - f) + Math.sin(a1) * f) * R];
  };
  const shapes = [circle, poly(4, -Math.PI / 4), poly(3, -Math.PI / 2)];
  const seg = Math.min(2, Math.floor(p * 3));
  const m = ease((p * 3 - seg - 0.55) / 0.45);
  const A = shapes[seg];
  const B = shapes[(seg + 1) % 3];
  for (let i = 0; i < N; i++) {
    const [ax, ay] = A(i / N);
    const [bx, by] = B(i / N);
    dot(out, CX + ax + (bx - ax) * m, CY + ay + (by - ay) * m, r, 1);
  }
};

/** Columns of dots rise and fall with the voice. */
const listening: Draw = (out, s, p) => {
  const cols = big(s) ? 7 : 4;
  const gap = big(s) ? 32 : 62;
  const r = big(s) ? 7 : 15;
  const step = big(s) ? 22 : 38;
  for (let i = 0; i < cols; i++) {
    const x = CX + (i - (cols - 1) / 2) * gap;
    const h = 0.25 + 0.75 * Math.abs(Math.sin(TAU * p * 2 + i * 0.9) * Math.sin(TAU * p + i * 0.4));
    const n = Math.max(1, Math.round(h * (big(s) ? 4 : 2)));
    for (let j = -n; j <= n; j++) dot(out, x, CY + j * step, r, 1 - Math.abs(j) / (n + 1.5));
  }
};

const DRAWINGS: Record<OrbState, Draw> = {
  working,
  solving: thinking,
  breathing: thinking,
  searching,
  composing,
  connecting,
  weaving,
  shaping,
  listening,
};

/** Where `t` seconds fall in the cycle, from 0 to 1. */
export function phase(t: number): number {
  return (((t / CYCLE) % 1) + 1) % 1;
}

/** The shapes of `state` at `t` seconds, for the tuned design `size`. */
export function orbFrame(state: OrbState, size: OrbSize, t: number): OrbShape[] {
  const out: OrbShape[] = [];
  DRAWINGS[state](out, size, phase(t));
  return out;
}

/** The ink on a light and on a dark page, as in the mockup. */
export function orbInk(dark: boolean): string {
  return dark ? '#F2F2F3' : '#151515';
}

/** What the orb says to a screen reader; the French is in fr.ts. */
export const ORB_LABELS: Record<OrbState, string> = {
  working: 'Working…',
  searching: 'Searching…',
  solving: 'Thinking…',
  listening: 'Listening…',
  connecting: 'Connecting…',
  weaving: 'Planning…',
  composing: 'Writing…',
  breathing: 'Thinking…',
  shaping: 'Creating…',
};
