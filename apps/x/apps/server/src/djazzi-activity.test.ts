import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { activityFile, watchActivity } from './djazzi-activity.js';

function watched() {
  let listener: (e: { turnId: string; event?: { type: string } }) => void = () => {};
  const written: Array<number | null> = [];
  let clock = 1_000;
  watchActivity({ subscribeAll: (l) => ((listener = l), () => {}), write: (at) => void written.push(at), now: () => clock });
  return { written, say: (type: string, turnId = 'turn_1') => listener({ turnId, event: { type } }), later: (ms: number) => void (clock += ms) };
}

describe('turns at work (DJAZZI)', () => {
  it('says when work starts and ends, and again now and then in between', () => {
    const { written, say, later } = watched();
    say('turn_created');
    say('text_delta');
    expect(written).toEqual([1_000]);
    later(30_000);
    say('text_delta');
    expect(written).toEqual([1_000, 31_000]);
    say('turn_completed');
    expect(written).toEqual([1_000, 31_000, null]);
  });

  it('is at work again once the person said yes', () => {
    const { written, say, later } = watched();
    say('turn_created');
    say('turn_suspended');
    expect(written).toEqual([1_000, null]);
    later(3 * 3_600_000);
    say('tool_permission_resolved');
    expect(written).toEqual([1_000, null, 10_801_000]);
  });

  it('is over only when every turn is', () => {
    const { written, say } = watched();
    say('turn_created', 'a');
    say('turn_created', 'b');
    say('turn_failed', 'a');
    expect(written).toEqual([1_000]);
    say('turn_cancelled', 'b');
    expect(written).toEqual([1_000, null]);
    // Cancelled while it waited: nothing ran, nothing to say.
    say('turn_cancelled', 'c');
    expect(written).toHaveLength(2);
  });

  it('writes the file whole, and never throws', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'activity-')), 'a.json');
    activityFile(path)(42);
    expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual({ activeAt: 42 });
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => activityFile('/nowhere/at/all.json')(1)).not.toThrow();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});
