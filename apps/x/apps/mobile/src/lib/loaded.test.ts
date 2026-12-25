import { describe, expect, it } from 'vitest';

import { emptyIfMissing, NOT_LOADED, readList, type Loaded } from './loaded';

const fails = (message: string) => () => Promise.reject<string[]>(new Error(message));

describe('a list read from the Mac', () => {
  it('tells an empty list from one that could not be read', async () => {
    expect((await readList<string>(async () => []))(NOT_LOADED)).toEqual({ items: [], failed: false });
    expect((await readList(fails('network')))(NOT_LOADED)).toEqual({ items: null, failed: true });
  });

  it('keeps what is on screen when a refresh fails, and forgets the failure once read', async () => {
    const shown: Loaded<string> = { items: ['a'], failed: false };
    const after = (await readList(fails('network')))(shown);
    expect(after).toEqual({ items: ['a'], failed: true });
    expect((await readList(async () => ['b']))(after)).toEqual({ items: ['b'], failed: false });
  });

  it('takes a folder that does not exist yet as empty, and no other error', async () => {
    const missing = fails("ENOENT: no such file or directory, scandir '/x/knowledge/Meetings'");
    expect(await emptyIfMissing(missing())).toEqual([]);
    await expect(emptyIfMissing(fails('EACCES: permission denied')())).rejects.toThrow('EACCES');
  });
});
