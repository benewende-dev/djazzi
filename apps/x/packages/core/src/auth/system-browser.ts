// DJAZZI(28/11/2026): the browser the system ships with, for pages an ad
// blocker in the default browser breaks (Composio's consent page calls its
// backend cross-site; Comet's blocker cuts it, Safari lets it through).
// Safari is on every Mac and Edge on every Windows; elsewhere, the default.

export type SystemBrowserLaunch =
  | { kind: 'exec'; file: string; args: string[] }
  | { kind: 'url'; url: string }
  | { kind: 'default' };

export function systemBrowserLaunch(platform: NodeJS.Platform, url: string): SystemBrowserLaunch {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { kind: 'default' };
  }
  if (parsed.protocol !== 'https:') return { kind: 'default' };
  if (platform === 'darwin') return { kind: 'exec', file: '/usr/bin/open', args: ['-b', 'com.apple.Safari', parsed.href] };
  if (platform === 'win32') return { kind: 'url', url: `microsoft-edge:${parsed.href}` };
  return { kind: 'default' };
}
