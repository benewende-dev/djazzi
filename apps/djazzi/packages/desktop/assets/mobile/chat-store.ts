// DJAZZI(24/12/2026): one list for several screens. Calls made while a
// request runs are merged into a single one after it, so the last change is
// never missed and nothing is asked twice.

const NONE: never[] = [];

export type ChatStore<T> = { get: () => T[]; subscribe: (listener: () => void) => () => void; refresh: () => Promise<void> };

export function createChatStore<T>(load: () => Promise<T[]>): ChatStore<T> {
  let list: T[] = NONE;
  let running: Promise<void> | null = null;
  let again = false;
  const listeners = new Set<() => void>();
  const run = async () => {
    do {
      again = false;
      try {
        list = await load();
        listeners.forEach(listener => listener());
      } catch {
        // Keep the last list while the computer reconnects.
      }
    } while (again);
    running = null;
  };
  return {
    get: () => list,
    subscribe: listener => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    refresh: () => {
      if (running) { again = true; return running; }
      running = run();
      return running;
    },
  };
}
