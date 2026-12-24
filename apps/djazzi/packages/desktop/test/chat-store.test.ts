import { describe, expect, it, vi } from 'vitest';
import { createChatStore } from '../assets/mobile/chat-store.js';

const later = () => { let done!: (list: string[]) => void; const promise = new Promise<string[]>(r => { done = r; }); return { promise, done }; };

describe('the chats shared by the phone\'s screens', () => {
  it('merges the refreshes asked while one runs into a single one after it', async () => {
    const first = later();
    const load = vi.fn<() => Promise<string[]>>().mockReturnValueOnce(first.promise).mockResolvedValue(['b']);
    const store = createChatStore(load);
    const all = [store.refresh(), store.refresh(), store.refresh()];
    expect(load).toHaveBeenCalledTimes(1);
    first.done(['a']);
    await Promise.all(all);
    expect(load).toHaveBeenCalledTimes(2);
    expect(store.get()).toEqual(['b']);
  });
  it('tells its listeners, and only those still there', async () => {
    const store = createChatStore(async () => ['a']);
    const here = vi.fn(), gone = vi.fn();
    store.subscribe(here); store.subscribe(gone)();
    await store.refresh();
    expect(here).toHaveBeenCalledTimes(1);
    expect(gone).not.toHaveBeenCalled();
  });
  it('keeps the last list when a request fails, and works again after', async () => {
    const load = vi.fn<() => Promise<string[]>>().mockResolvedValueOnce(['a']).mockRejectedValueOnce(new Error('offline')).mockResolvedValue(['b']);
    const store = createChatStore(load);
    await store.refresh(); await store.refresh();
    expect(store.get()).toEqual(['a']);
    await store.refresh();
    expect(store.get()).toEqual(['b']);
  });
});
