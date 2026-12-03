import { describe, expect, it } from 'vitest';
import { browserCommand, findBrowsers } from './browsers.js';

// DJAZZI(29/11/2026): the person picks the browser a sign-in page opens in.

const link = 'https://connect.composio.dev/link/lk_1';

describe('findBrowsers', () => {
  it('lists the browsers installed on a Mac, in a fixed order', () => {
    const installed = new Set(['/Applications/Comet.app', '/Applications/Safari.app', '/Users/me/Applications/Firefox.app']);
    expect(findBrowsers('darwin', (p) => installed.has(p), {}, '/Users/me')).toEqual([
      { id: 'safari', name: 'Safari', location: '/Applications/Safari.app' },
      { id: 'firefox', name: 'Firefox', location: '/Users/me/Applications/Firefox.app' },
      { id: 'comet', name: 'Comet', location: '/Applications/Comet.app' },
    ]);
  });

  it('looks in Program Files and the user folder on Windows', () => {
    const env = { ProgramFiles: 'C:\\Program Files', LOCALAPPDATA: 'C:\\Users\\me\\AppData\\Local' };
    const installed = new Set([
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Users\\me\\AppData\\Local\\Programs\\Opera\\opera.exe',
    ]);
    expect(findBrowsers('win32', (p) => installed.has(p), env, 'C:\\Users\\me').map((b) => b.id)).toEqual(['chrome', 'opera']);
  });

  it('lists nothing elsewhere', () => {
    expect(findBrowsers('linux', () => true, {}, '/home/me')).toEqual([]);
  });
});

describe('browserCommand', () => {
  it('opens the page in the chosen app on a Mac, and runs the browser on Windows', () => {
    expect(browserCommand('darwin', '/Applications/Safari.app', link)).toEqual({ file: '/usr/bin/open', args: ['-a', '/Applications/Safari.app', link] });
    expect(browserCommand('win32', 'C:\\chrome.exe', link)).toEqual({ file: 'C:\\chrome.exe', args: [link] });
  });

  it('opens nothing but an https link', () => {
    expect(browserCommand('darwin', '/Applications/Safari.app', 'http://example.test/')).toBeNull();
    expect(browserCommand('darwin', '/Applications/Safari.app', '-a Calculator')).toBeNull();
    expect(browserCommand('darwin', '/Applications/Safari.app', 'file:///etc/passwd')).toBeNull();
  });
});
