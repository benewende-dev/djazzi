import { describe, expect, it, vi } from 'vitest';
import { connectInPage, type ConnectDeps } from './composio-connect.js';

// DJAZZI(29/11/2026): connecting an account from the phone.

const timing = { pollMs: 1000, graceMs: 3000, timeoutMs: 10_000 };
const link = 'https://connect.composio.dev/link/lk_1';

function fakeDeps(opts: { connectedAfter?: number; closeAfter?: number; initiate?: ConnectDeps['initiate'] }) {
  let clock = 0;
  let closePage: () => void = () => {};
  const deps = {
    initiate: opts.initiate ?? vi.fn(async () => ({ success: true, redirectUrl: link })),
    isConnected: vi.fn(async () => opts.connectedAfter !== undefined && clock >= opts.connectedAfter),
    openPage: vi.fn(() => new Promise<void>((resolve) => { closePage = resolve; })),
    closePage: vi.fn(),
    sleep: vi.fn(async (ms: number) => {
      clock += ms;
      if (opts.closeAfter !== undefined && clock >= opts.closeAfter) closePage();
      await Promise.resolve();
    }),
    now: () => clock,
  };
  return deps;
}

describe('connectInPage', () => {
  it('opens the page, follows the connection, and closes the page once connected', async () => {
    const deps = fakeDeps({ connectedAfter: 4000 });
    expect(await connectInPage('gmail', deps, timing)).toEqual({ outcome: 'connected' });
    expect(deps.openPage).toHaveBeenCalledWith(link);
    expect(deps.closePage).toHaveBeenCalledTimes(1);
  });

  it('still sees a connection finished just after the page was closed', async () => {
    const deps = fakeDeps({ closeAfter: 2000, connectedAfter: 4000 });
    expect(await connectInPage('gmail', deps, timing)).toEqual({ outcome: 'connected' });
    expect(deps.closePage).not.toHaveBeenCalled();
  });

  it('gives up a little after the page is closed without a connection', async () => {
    const deps = fakeDeps({ closeAfter: 2000 });
    expect(await connectInPage('gmail', deps, timing)).toEqual({ outcome: 'cancelled' });
    expect(deps.isConnected.mock.calls.length).toBeLessThanOrEqual(6);
  });

  it('closes the page when the server has forgotten the flow', async () => {
    const deps = fakeDeps({});
    expect(await connectInPage('gmail', deps, timing)).toEqual({ outcome: 'cancelled' });
    expect(deps.closePage).toHaveBeenCalledTimes(1);
  });

  it('reports the server refusing, and opens nothing', async () => {
    const deps = fakeDeps({ initiate: async () => ({ success: false, error: 'Composio unavailable' }) });
    expect(await connectInPage('gmail', deps, timing)).toEqual({ outcome: 'failed', error: 'Composio unavailable' });
    expect(deps.openPage).not.toHaveBeenCalled();
  });

  it('is done at once for an account already connected', async () => {
    const deps = fakeDeps({ initiate: async () => ({ success: true }) });
    expect(await connectInPage('gmail', deps, timing)).toEqual({ outcome: 'connected' });
    expect(deps.openPage).not.toHaveBeenCalled();
  });
});
