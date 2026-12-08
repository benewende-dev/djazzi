import { describe, expect, it } from 'vitest';
import { chatLink, chatReadyWatcher } from '../src/chat-ready.js';

const entry = (status: string, turn = 't1', extra: Record<string, unknown> = {}) =>
  ({ sessionId: 's1', title: 'Trip budget', latestTurnId: turn, latestTurnStatus: status, ...extra });

describe('chat ready', () => {
  it('announces a turn seen running that completes', () => {
    const watch = chatReadyWatcher();
    expect(watch(entry('idle'))).toBeNull();
    expect(watch(entry('completed'))).toEqual({ sessionId: 's1', title: 'Trip budget' });
    // Once only.
    expect(watch(entry('completed'))).toBeNull();
  });

  it('stays quiet for a turn already finished, failed or cancelled', () => {
    const watch = chatReadyWatcher();
    expect(watch(entry('completed'))).toBeNull();
    watch(entry('idle', 't2'));
    expect(watch(entry('failed', 't2'))).toBeNull();
    watch(entry('idle', 't3'));
    expect(watch(entry('cancelled', 't3'))).toBeNull();
  });

  it('leaves chats owned by something else, and forgets deleted ones', () => {
    const watch = chatReadyWatcher();
    watch(entry('idle', 't1', { origin: { kind: 'space' } }));
    expect(watch(entry('completed', 't1', { origin: { kind: 'space' } }))).toBeNull();
    watch(entry('idle'));
    watch(null, 's1');
    expect(watch(entry('completed'))).toBeNull();
  });

  it('opens the chat', () => {
    expect(chatLink('a b')).toBe('rowboat://open?type=chat&runId=a%20b');
  });
});
