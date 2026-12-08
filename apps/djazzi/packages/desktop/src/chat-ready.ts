// DJAZZI(08/12/2026): « Réponse prête » for an ordinary chat. Upstream only
// notifies from its legacy engine, which current chats no longer use (they
// run on runtime/sessions), so a long answer finished in silence. This watches
// the session index the app already publishes: a turn seen running ("idle":
// not finished, nothing waiting) that becomes "completed" is a ready answer.
// Copied to the main process as djazzi-chat-ready-copy.ts; the glue
// djazzi-chat-ready.ts (scripts/brand.mjs) hears the events and notifies.

/** The fields of a session index entry this reads (@x/shared sessions.ts). */
export interface ChatEntry {
  sessionId: string;
  title?: string;
  origin?: unknown;
  latestTurnId?: string;
  latestTurnStatus: string;
}

export interface ChatReady {
  sessionId: string;
  title?: string;
}

/**
 * Feed it every index entry as it changes. It answers with the chat when its
 * running turn just completed. A turn found already finished (the scan at
 * startup) is never announced. Chats owned by something else (a space's
 * thread, an agent's run: `origin` set) are left to their owner.
 */
export function chatReadyWatcher(): (entry: ChatEntry | null, sessionId?: string) => ChatReady | null {
  const running = new Map<string, string>();
  return (entry, sessionId) => {
    if (!entry) {
      if (sessionId) running.delete(sessionId);
      return null;
    }
    if (entry.origin !== undefined || !entry.latestTurnId) return null;
    const seen = running.get(entry.sessionId);
    if (entry.latestTurnStatus === 'idle') {
      running.set(entry.sessionId, entry.latestTurnId);
      return null;
    }
    if (seen === undefined) return null;
    running.delete(entry.sessionId);
    if (entry.latestTurnStatus !== 'completed' || seen !== entry.latestTurnId) return null;
    return { sessionId: entry.sessionId, title: entry.title };
  };
}

/** Opens the chat (renderer App.tsx parseDeepLink: type=chat&runId=<sessionId>). */
export const chatLink = (sessionId: string) => `rowboat://open?type=chat&runId=${encodeURIComponent(sessionId)}`;
