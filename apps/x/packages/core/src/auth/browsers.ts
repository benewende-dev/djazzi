import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// DJAZZI(29/11/2026): sign-in pages (Composio's consent page) open in the
// browser the person picks, never in a default one: an ad blocker in the
// default browser may cut the page. The renderer lists the browsers installed
// on this machine and asks Electron main (the machine whose browser opens the
// page, never a remote server) to open the page in one of them.

export interface InstalledBrowser {
  /** Stable id, sent back to open a page. */
  id: string;
  name: string;
}

interface Candidate extends InstalledBrowser {
  /** macOS: the .app bundle name; Windows: the executable, relative to each base folder. */
  file: string;
}

const MAC_BROWSERS: Candidate[] = [
  { id: "safari", name: "Safari", file: "Safari.app" },
  { id: "chrome", name: "Google Chrome", file: "Google Chrome.app" },
  { id: "firefox", name: "Firefox", file: "Firefox.app" },
  { id: "edge", name: "Microsoft Edge", file: "Microsoft Edge.app" },
  { id: "brave", name: "Brave", file: "Brave Browser.app" },
  { id: "arc", name: "Arc", file: "Arc.app" },
  { id: "comet", name: "Comet", file: "Comet.app" },
  { id: "opera", name: "Opera", file: "Opera.app" },
  { id: "vivaldi", name: "Vivaldi", file: "Vivaldi.app" },
  { id: "zen", name: "Zen", file: "Zen.app" },
  { id: "orion", name: "Orion", file: "Orion.app" },
  { id: "chromium", name: "Chromium", file: "Chromium.app" },
];

const WINDOWS_BROWSERS: Candidate[] = [
  { id: "edge", name: "Microsoft Edge", file: "Microsoft\\Edge\\Application\\msedge.exe" },
  { id: "chrome", name: "Google Chrome", file: "Google\\Chrome\\Application\\chrome.exe" },
  { id: "firefox", name: "Firefox", file: "Mozilla Firefox\\firefox.exe" },
  { id: "brave", name: "Brave", file: "BraveSoftware\\Brave-Browser\\Application\\brave.exe" },
  { id: "opera", name: "Opera", file: "Programs\\Opera\\opera.exe" },
  { id: "vivaldi", name: "Vivaldi", file: "Vivaldi\\Application\\vivaldi.exe" },
];

function baseFolders(platform: NodeJS.Platform, env: NodeJS.ProcessEnv, home: string): string[] {
  if (platform === "darwin") return ["/Applications", path.join(home, "Applications")];
  if (platform === "win32") {
    return [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA].filter((p): p is string => !!p);
  }
  return [];
}

/** Where each installed browser lives, in the order above. */
export function findBrowsers(
  platform: NodeJS.Platform = process.platform,
  exists: (p: string) => boolean = fs.existsSync,
  env: NodeJS.ProcessEnv = process.env,
  home: string = os.homedir(),
): Array<InstalledBrowser & { location: string }> {
  const candidates = platform === "darwin" ? MAC_BROWSERS : platform === "win32" ? WINDOWS_BROWSERS : [];
  const join = platform === "win32" ? path.win32.join : path.posix.join;
  const found: Array<InstalledBrowser & { location: string }> = [];
  for (const browser of candidates) {
    for (const base of baseFolders(platform, env, home)) {
      const location = join(base, browser.file);
      if (exists(location)) {
        found.push({ id: browser.id, name: browser.name, location });
        break;
      }
    }
  }
  return found;
}

export function listBrowsers(): InstalledBrowser[] {
  return findBrowsers().map(({ id, name }) => ({ id, name }));
}

/** The command that opens `url` in `location`, or null for anything but an https link. */
export function browserCommand(
  platform: NodeJS.Platform,
  location: string,
  url: string,
): { file: string; args: string[] } | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (platform === "darwin") return { file: "/usr/bin/open", args: ["-a", location, parsed.href] };
  if (platform === "win32") return { file: location, args: [parsed.href] };
  return null;
}

export async function openInBrowser(id: string, url: string): Promise<{ ok: boolean; error?: string }> {
  const browser = findBrowsers().find((b) => b.id === id);
  if (!browser) return { ok: false, error: "browser not found" };
  const command = browserCommand(process.platform, browser.location, url);
  if (!command) return { ok: false, error: "only https links open in a browser" };
  try {
    await new Promise<void>((resolve, reject) => {
      execFile(command.file, command.args, (error) => (error ? reject(error) : resolve()));
    });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
