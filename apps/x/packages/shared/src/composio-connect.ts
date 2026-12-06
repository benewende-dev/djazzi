// DJAZZI(29/11/2026): connecting an account (Gmail, Outlook, Google Calendar)
// from the phone. Composio's consent page opens in a sheet over the app; the
// connection is asked for until it is done, then the sheet closes by itself.
// The server ends the flow on its own side as soon as Composio reports the
// account (core composio/flows.ts); this only follows it from the phone.

export type ConnectOutcome =
  | { outcome: 'connected' }
  | { outcome: 'cancelled' }
  | { outcome: 'failed'; error?: string };

export interface ConnectDeps {
  initiate(toolkitSlug: string): Promise<{ success: boolean; redirectUrl?: string; error?: string }>;
  isConnected(toolkitSlug: string): Promise<boolean>;
  /** Opens the page; resolves once the person has closed it (or come back to the app). */
  openPage(url: string): Promise<void>;
  closePage(): void;
  sleep(ms: number): Promise<void>;
  now(): number;
}

export interface ConnectTiming {
  /** How often the connection is asked for. */
  pollMs: number;
  /** After the page is closed, how long to keep asking (the server asks Composio every 3 s). */
  graceMs: number;
  /** The server forgets a flow after 5 minutes. */
  timeoutMs: number;
}

export const CONNECT_TIMING: ConnectTiming = { pollMs: 2500, graceMs: 9000, timeoutMs: 5 * 60_000 };

export async function connectInPage(
  toolkitSlug: string,
  deps: ConnectDeps,
  timing: ConnectTiming = CONNECT_TIMING,
): Promise<ConnectOutcome> {
  let started: { success: boolean; redirectUrl?: string; error?: string };
  try {
    started = await deps.initiate(toolkitSlug);
  } catch (error) {
    return { outcome: 'failed', error: error instanceof Error ? error.message : undefined };
  }
  if (!started.success) return { outcome: 'failed', error: started.error };
  // Already connected: the server sends no link.
  if (!started.redirectUrl) return { outcome: 'connected' };

  let closedAt: number | null = null;
  void deps.openPage(started.redirectUrl).then(
    () => { closedAt = deps.now(); },
    () => { closedAt = deps.now(); },
  );
  const start = deps.now();
  for (;;) {
    await deps.sleep(timing.pollMs);
    const connected = await deps.isConnected(toolkitSlug).catch(() => false);
    if (connected) {
      if (closedAt === null) deps.closePage();
      return { outcome: 'connected' };
    }
    const now = deps.now();
    if (closedAt !== null && now - closedAt >= timing.graceMs) return { outcome: 'cancelled' };
    if (now - start >= timing.timeoutMs) {
      if (closedAt === null) deps.closePage();
      return { outcome: 'cancelled' };
    }
  }
}
