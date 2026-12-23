import { renameSync, writeFileSync } from 'node:fs';

// DJAZZI(23/12/2026): says that turns are at work, so the machine is not put
// to sleep under them (docs/djazzi/AGENT_TELEPHONE_SPEC.md §3 A). Fly suspends
// an instance nobody talks to, app closed, even in the middle of an answer.
// The instance's launcher, another process, tells the control plane to hold
// the machine (packages/instance schedule-publisher.ts); this is where it
// learns that something runs.
//
// Read off the process-wide turn bus rather than `sessions:list`: a turn
// resumed by a yes keeps its `suspended` status there until it ends, and a
// yes given from the phone is exactly when nobody keeps the app open.
// In memory, so a turn cut by a crash holds nothing after the restart.

/** Written again at most this often while turns run: a delta is an event too. */
const REWRITE_MS = 30_000;
/** After these a turn runs no more, or waits for the person. */
const OVER = new Set(['turn_completed', 'turn_failed', 'turn_cancelled', 'turn_suspended']);

export interface ActivityWatchDeps {
  subscribeAll: (listener: (event: { turnId: string; event?: { type: string } }) => void) => () => void;
  /** The latest sign of work, in ms; null: nothing runs. */
  write: (activeAt: number | null) => void;
  now?: () => number;
}

export function watchActivity({ subscribeAll, write, now = Date.now }: ActivityWatchDeps): () => void {
  const running = new Set<string>();
  let writtenAt: number | null = null;
  return subscribeAll(({ turnId, event }) => {
    if (!event) return;
    if (OVER.has(event.type)) {
      if (!running.delete(turnId) || running.size > 0) return;
      writtenAt = null;
      write(null);
      return;
    }
    running.add(turnId);
    const at = now();
    if (writtenAt !== null && at - writtenAt < REWRITE_MS) return;
    writtenAt = at;
    write(at);
  });
}

/** Whole or not at all: the launcher reads it at any moment. Failing to say it must never cost the turn. */
export function activityFile(path: string): (activeAt: number | null) => void {
  return (activeAt) => {
    try {
      writeFileSync(`${path}.tmp`, JSON.stringify({ activeAt }));
      renameSync(`${path}.tmp`, path);
    } catch (err) {
      console.error('[activity] not written', err);
    }
  };
}
