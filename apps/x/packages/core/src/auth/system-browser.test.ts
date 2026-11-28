import { describe, expect, it } from 'vitest';
import { systemBrowserLaunch } from './system-browser.js';

// DJAZZI(28/11/2026): connections open in Safari or Edge, whatever the default browser.

const link = 'https://connect.composio.dev/link/lk_1';

describe('systemBrowserLaunch', () => {
  it('opens Safari on a Mac', () => {
    expect(systemBrowserLaunch('darwin', link)).toEqual({ kind: 'exec', file: '/usr/bin/open', args: ['-b', 'com.apple.Safari', link] });
  });

  it('opens Edge on Windows', () => {
    expect(systemBrowserLaunch('win32', link)).toEqual({ kind: 'url', url: `microsoft-edge:${link}` });
  });

  it('keeps the default browser elsewhere, and for anything but https', () => {
    expect(systemBrowserLaunch('linux', link)).toEqual({ kind: 'default' });
    expect(systemBrowserLaunch('darwin', 'http://example.test/')).toEqual({ kind: 'default' });
    expect(systemBrowserLaunch('darwin', '-a Calculator')).toEqual({ kind: 'default' });
  });
});
