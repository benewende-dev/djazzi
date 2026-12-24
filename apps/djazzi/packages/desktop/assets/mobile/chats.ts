import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { sessions as sessionsShared } from '@x/shared';

import { useConnection } from '@/lib/connection';
import { createChatStore, type ChatStore } from '@/lib/chat-store';

// DJAZZI(24/12/2026): the list of chats, read once for the home, the bar at
// the foot and the menu, which all say what waits for the person.

export type ChatEntry = sessionsShared.SessionIndexEntry;

const EMPTY: ChatEntry[] = [];
const stores = new WeakMap<object, ChatStore<ChatEntry>>();

export function useChats(): { entries: ChatEntry[]; refresh: () => Promise<void> } {
  const { sessions, events } = useConnection();
  let store = sessions ? stores.get(sessions) : undefined;
  if (sessions && !store) {
    store = createChatStore<ChatEntry>(async () => (await sessions.list()).sessions
      .filter(sessionsShared.isChatListSession)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
    stores.set(sessions, store);
  }
  const subscribe = useCallback((listener: () => void) => store?.subscribe(listener) ?? (() => {}), [store]);
  const entries = useSyncExternalStore(subscribe, () => store?.get() ?? EMPTY, () => EMPTY);
  useEffect(() => { void store?.refresh(); }, [store]);
  useEffect(() => {
    if (!events || !store) return;
    // Several screens listen: the store merges their calls into one request.
    const again = () => void store.refresh();
    const offEvents = events.on('sessions:events', again);
    const offResync = events.onResync(again);
    return () => { offEvents(); offResync(); };
  }, [events, store]);
  const refresh = useCallback(async () => { await store?.refresh(); }, [store]);
  return { entries, refresh };
}
