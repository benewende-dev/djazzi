import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEventsClient, type EventsClient } from '@x/client';

// DJAZZI(22/12/2026): the sockets are scripted because the runtimes disagree:
// Electron's Node ends a refused handshake with `error` alone, the Node that
// runs these tests adds `close`. A real server would only show the second.
class ScriptedSocket {
  static OPEN = 1;
  static all: ScriptedSocket[] = [];
  readyState = 0;
  onopen?: () => void;
  onmessage?: (e: { data: string }) => void;
  onclose?: (e: { code?: number }) => void;
  onerror?: () => void;
  constructor() {
    ScriptedSocket.all.push(this);
  }
  send() {}
  close() {}
  welcome() {
    this.readyState = 1;
    this.onopen?.();
    this.onmessage?.({ data: JSON.stringify({ seq: 1, type: 'welcome' }) });
  }
}

describe('events client when the server refuses or drops the connection', () => {
  const sockets = ScriptedSocket.all;
  let client: EventsClient;
  let unauthorized: number;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('WebSocket', ScriptedSocket);
    sockets.length = 0;
    unauthorized = 0;
    client = createEventsClient({
      baseUrl: 'http://127.0.0.1:1',
      token: 'k',
      clientName: 'test',
      onUnauthorized: () => (unauthorized += 1),
    });
  });

  afterEach(() => {
    client.close();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('keeps trying after refusals that only say error, then resyncs', () => {
    let resyncs = 0;
    client.onResync(() => (resyncs += 1));
    sockets[0].welcome();
    sockets[0].onclose?.({ code: 1006 }); // the instance stops
    vi.advanceTimersByTime(1000);
    sockets[1].onerror?.(); // 503 while it changes version
    expect(client.status()).toBe('disconnected');
    vi.advanceTimersByTime(2000);
    sockets[2].onerror?.();
    vi.advanceTimersByTime(4000);
    sockets[3].welcome();
    expect(client.status()).toBe('connected');
    expect(resyncs).toBe(1);
  });

  it('retries once when close follows error', () => {
    sockets[0].onerror?.();
    sockets[0].onclose?.({ code: 1006 });
    vi.advanceTimersByTime(1000);
    expect(sockets).toHaveLength(2);
    vi.advanceTimersByTime(60_000);
    expect(sockets).toHaveLength(2);
  });

  it('ignores the late end of a socket reconnectNow replaced', () => {
    client.reconnectNow();
    sockets[1].welcome();
    sockets[0].onerror?.();
    sockets[0].onclose?.({ code: 1006 });
    vi.advanceTimersByTime(60_000);
    expect(client.status()).toBe('connected');
    expect(sockets).toHaveLength(2);
  });

  it('stops for good on a rotated key, and once closed', () => {
    sockets[0].onerror?.();
    sockets[0].onclose?.({ code: 4401 });
    vi.advanceTimersByTime(60_000);
    expect(unauthorized).toBe(1);
    expect(sockets).toHaveLength(1);

    const other = createEventsClient({ baseUrl: 'http://127.0.0.1:1', token: 'k', clientName: 'other' });
    other.close();
    sockets[1].onerror?.();
    vi.advanceTimersByTime(60_000);
    expect(sockets).toHaveLength(2);
  });
});
