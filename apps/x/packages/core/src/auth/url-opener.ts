// Opening a URL in the user's browser is a CLIENT capability — after the
// client/server split the server may be headless or remote, so core never
// touches Electron's shell directly. The host injects an opener (Electron
// main: shell.openExternal). This is RFC Q14's reverse-call seam in DI form;
// once the WS capability protocol lands, the standalone server's opener
// forwards to a connected client instead.

export interface IUrlOpener {
  open(url: string): Promise<void> | void;
  /** Bring the client's window back to front after a browser round-trip. */
  focusClient?(): void;
  /**
   * DJAZZI(28/11/2026): open in the browser the system ships with (Safari,
   * Edge), whatever the default one is. Composio's consent page calls its
   * backend cross-site, which ad blockers (Comet, Brave…) cut.
   */
  openInSystemBrowser?(url: string): Promise<void> | void;
}

let opener: IUrlOpener | null = null;

export function registerUrlOpener(next: IUrlOpener): void {
  opener = next;
}

export async function openExternalUrl(url: string): Promise<void> {
  if (!opener) {
    throw new Error(
      'no URL opener registered — interactive sign-in flows need a client that can open a browser',
    );
  }
  await opener.open(url);
}

/** DJAZZI(28/11/2026): the system's own browser when the host has one, else the default. */
export async function openInSystemBrowser(url: string): Promise<void> {
  if (opener?.openInSystemBrowser) {
    await opener.openInSystemBrowser(url);
    return;
  }
  await openExternalUrl(url);
}

export function focusClient(): void {
  opener?.focusClient?.();
}
