import { describe, expect, it } from 'vitest';

// DJAZZI(24/11/2026): the orbs' tests live beside the renderer's tracked copy;
// renderer-copies.test.ts keeps it equal to assets/orbs.
// 30/11/2026: the drawings made for Djazzi (drawings.ts), in place of thinking-orbs' engine.
import { BODY, CX, CY, STILL, VIEW, orbFrame, phase, ring } from './drawings';
import { orbFor, orbForStep, orbForTool } from './orb-for';
import type { OrbSize, OrbState } from './types';

const STATES: OrbState[] = ['working', 'searching', 'solving', 'listening', 'connecting', 'weaving', 'composing', 'breathing', 'shaping'];
const SIZES: OrbSize[] = [64, 20];

describe('the orbs drawn for Djazzi', () => {
  it('draws every state at both sizes, inside its square, all through the cycle', () => {
    const lo = { x: CX - VIEW / 2, y: CY - VIEW / 2 };
    const hi = { x: CX + VIEW / 2, y: CY + VIEW / 2 };
    for (const state of STATES) {
      for (const size of SIZES) {
        for (const t of [0, 0.3, 0.9, 1.6, 2.2, 2.75, 3.1, 12.4]) {
          const shapes = orbFrame(state, size, t);
          expect(shapes.length, `${state} ${size} ${t}`).toBeGreaterThan(0);
          for (const s of shapes) {
            expect(Number.isFinite(s.a)).toBe(true);
            if (s.kind === 'path') { expect(s.d).not.toMatch(/NaN|Infinity/); continue; }
            const [x, y, r] = s.kind === 'dot' ? [s.x, s.y, s.r] : s.kind === 'ellipse' ? [s.x, s.y, Math.max(s.rx, s.ry)] : [s.x + s.w / 2, s.y + s.h / 2, Math.max(s.w, s.h) / 2];
            expect(Number.isFinite(x) && Number.isFinite(y) && r > 0, `${state} ${size} ${t}`).toBe(true);
            expect(x - r).toBeGreaterThanOrEqual(lo.x);
            expect(x + r).toBeLessThanOrEqual(hi.x);
            expect(y - r).toBeGreaterThanOrEqual(lo.y);
            expect(y + r).toBeLessThanOrEqual(hi.y);
          }
        }
      }
    }
  });

  it('thinks with R1, the dotted D and its eyes, and works with A3, the solid D', () => {
    const r1 = orbFrame('solving', 64, 0);
    expect(r1.filter((s) => s.kind === 'dot')).toHaveLength(30);
    expect(r1.filter((s) => s.kind === 'ellipse')).toHaveLength(2);
    expect(orbFrame('breathing', 20, 1)).toEqual(orbFrame('solving', 20, 1));
    const [a3] = orbFrame('working', 64, 0);
    expect(a3.kind === 'path' && a3.evenOdd && a3.d.startsWith(BODY)).toBe(true);
  });

  it('spreads the dotted D along its outline, from its top left corner', () => {
    const points = ring(30);
    expect(points).toHaveLength(30);
    expect(points[0]).toEqual([432, 250]);
    for (const [x, y] of points) {
      expect(x).toBeGreaterThanOrEqual(384 - 0.01);
      expect(x).toBeLessThanOrEqual(626 + 0.01);
      expect(y).toBeGreaterThanOrEqual(250 - 0.01);
      expect(y).toBeLessThanOrEqual(502 + 0.01);
    }
  });

  it('loops every 3.2 seconds, and stands still halfway for less motion', () => {
    expect(phase(0)).toBe(0);
    expect(phase(STILL)).toBeCloseTo(0.5);
    expect(orbFrame('searching', 64, 1)).toEqual(orbFrame('searching', 64, 1 + 3.2 * 5));
  });
});

describe('which orb for what the agent does', () => {
  it('reads the tool the agent calls', () => {
    expect(orbForTool('web-search')).toBe('searching');
    expect(orbForTool('file-grep')).toBe('searching');
    expect(orbForTool('file-writeText')).toBe('composing');
    expect(orbForTool('executeCommand')).toBe('solving');
    expect(orbForTool('executeMcpTool')).toBe('connecting');
    expect(orbForTool('composio-execute-tool')).toBe('connecting');
    expect(orbForTool('generate-image')).toBe('shaping');
    expect(orbForTool('loadSkill')).toBe('weaving');
    expect(orbForTool('something-new')).toBe('working');
  });

  it('writes while the agent speaks, and thinks while it reasons', () => {
    expect(orbFor({ kind: 'said' })).toBe('composing');
    expect(orbFor({ kind: 'thinking' })).toBe('solving');
    expect(orbForStep({ tools: [] })).toBe('composing');
    expect(orbForStep({ tools: [{ toolName: 'file-readText' }, { toolName: 'web-search' }] })).toBe('searching');
  });
});
