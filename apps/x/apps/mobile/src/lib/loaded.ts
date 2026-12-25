// DJAZZI(25/12/2026): what a screen's list knows of itself. A read that failed
// used to become an empty list, so Email said « Nothing here » to someone whose
// Mac had not answered. A failure is now its own state, and keeps the list
// already on screen.

export interface Loaded<T> {
  /** null: never read yet. */
  items: T[] | null;
  failed: boolean;
}

export const NOT_LOADED: Loaded<never> = { items: null, failed: false };

/** The state after a read, from the state before it: meant for a setState. */
export async function readList<T>(read: () => Promise<T[]>): Promise<(before: Loaded<T>) => Loaded<T>> {
  try {
    const items = await read();
    return () => ({ items, failed: false });
  } catch {
    return (before) => ({ items: before.items, failed: true });
  }
}

/** The Mac creates some folders with their first file: one that is not there yet is empty, not a failure. */
export async function emptyIfMissing<T>(read: Promise<T[]>): Promise<T[]> {
  try {
    return await read;
  } catch (err) {
    // Only the message crosses the wire (apps/server router.ts), not the errno.
    if (err instanceof Error && err.message.includes('ENOENT')) return [];
    throw err;
  }
}
