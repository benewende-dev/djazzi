import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { evmChecksum, keccak256, recognize } from '../src/crypto-address.js';
import { TOKENS, abiText, units } from '../src/crypto-chains.js';
import { createCryptoTools } from '../src/crypto-mcp.js';
import { CRYPTO_SKILL } from '../src/crypto-skill.js';

// Real public addresses: the checksums are the point of these tests.
const TRON = 'TJRabPrwbZy45sbavfcjinPJC18kjpRTv8';
const EVM = '0x742d35Cc6634C0532925a3b844Bc454e4438f44e';
const SOLANA = '5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9';
const USDT_TRON = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
const SEED = 'legal winner thank year wave sausage worth useful legal winner thank yellow';

describe('recognizing an address', () => {
  it('finds the network and verifies the checksum', () => {
    const chains = (a: string) => {
      const r = recognize(a);
      return r.kind === 'address' ? r.chains : r.kind;
    };
    expect(chains(TRON)).toEqual(['tron']);
    expect(chains(SOLANA)).toEqual(['solana']);
    expect(chains(EVM)).toEqual(['base', 'ethereum', 'celo']);
    expect(chains('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa')).toEqual(['bitcoin']);
    // BIP 173 (v0) and BIP 350 (v1, bech32m) vectors.
    expect(chains('BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4')).toEqual(['bitcoin']);
    expect(chains('bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0')).toEqual(['bitcoin']);
    for (const t of TOKENS.filter((x) => x.contract)) expect(chains(t.contract as string)).toContain(t.chain);
  });

  it('refuses one wrong character', () => {
    for (const a of [TRON, EVM, '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa', 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4', TOKENS.find((t) => t.chain === 'stellar' && t.contract)?.contract as string]) {
      const i = a.length - 6;
      const typo = a.slice(0, i) + (a[i] === '2' ? '3' : '2') + a.slice(i + 1);
      expect(recognize(typo).kind, typo).toBe('invalid');
    }
    expect(recognize(TRON.slice(0, -1)).kind).toBe('invalid');
  });

  it('spots secrets', () => {
    for (const s of [SEED, 'a'.repeat(64), '0x' + '1f'.repeat(32), 'S' + 'A'.repeat(55), '5HueCGU8rMjxEXxiPuD5BDku4MkFqeZyd4dZ1jvhTVqvbTLvyTJ']) expect(recognize(s).kind).toBe('secret');
  });

  it('computes keccak-256 and EIP-55', () => {
    expect(Buffer.from(keccak256(new Uint8Array())).toString('hex')).toBe('c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470');
    expect(evmChecksum('0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed')).toBe('0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed');
    // The selectors crypto-chains.ts calls, from the names they stand for.
    const selector = (s: string) => Buffer.from(keccak256(Buffer.from(s))).toString('hex').slice(0, 8);
    expect(['isBlacklisted(address)', 'isBlackListed(address)', 'isBlocked(address)', 'balanceOf(address)', 'symbol()'].map(selector)).toEqual(['fe575a87', 'e47d6060', 'fbac3951', '70a08231', '95d89b41']);
  });
});

it('writes amounts exactly', () => {
  expect([units(1_500_000n, 6), units(0n, 6), units(100_000_000n, 6), units(1n, 18)]).toEqual(['1.5', '0', '100', '0.000000000000000001']);
  expect(abiText('0x' + '20'.padStart(64, '0') + '4'.padStart(64, '0') + '55534443'.padEnd(64, '0'))).toBe('USDC');
  expect(abiText('0x')).toBeUndefined();
});

const NOW = Date.parse('2026-12-22T12:00:00Z');
const hex = (n: number | bigint) => n.toString(16).padStart(64, '0');

/** A small world: what each network answers; a network set to `down` answers 500. */
async function world(over: { usdt?: number; frozen?: boolean; created?: number; symbol?: string; down?: string; unknown?: boolean; solana?: string[] } = {}) {
  const state = { usdt: 50_000_000, frozen: false, created: NOW - 400 * 86_400_000, ...over };
  const calls: string[] = [];
  const answer = (url: string, body: Record<string, unknown>): unknown => {
    if (url.includes('coingecko')) return Object.fromEntries(TOKENS.map((t) => [t.price, { eur: 1, last_updated_at: NOW / 1000 - 240 }]));
    if (url.endsWith('/getaccount')) return state.unknown ? {} : { address: TRON, balance: 2_000_000, create_time: state.created };
    if (url.endsWith('/getcontract')) return state.symbol ? { bytecode: '60' } : {};
    if (url.endsWith('/triggerconstantcontract')) {
      const f = String(body.function_selector);
      if (f === 'symbol()') return { constant_result: [hex(32) + hex(Buffer.byteLength(state.symbol ?? '')) + Buffer.from(state.symbol ?? '').toString('hex').padEnd(64, '0')] };
      return { constant_result: [hex(f.startsWith('balanceOf') ? state.usdt : state.frozen ? 1 : 0)] };
    }
    if (body.method === 'getBalance') return { result: { value: 0 } };
    if (body.method === 'getAccountInfo') return { result: { value: { executable: false, owner: '11111111111111111111111111111111' } } };
    if (body.method === 'getTokenAccountsByOwner') return { result: { value: (state.solana ?? []).map((s) => ({ account: { data: { parsed: { info: { state: s, tokenAmount: { amount: '1000000' } } } } } })) } };
    if (body.method === 'eth_getCode') return { result: '0x' };
    return { result: '0x0' };
  };
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'crypto-'));
  const tools = createCryptoTools({
    workDir,
    now: () => NOW,
    sleep: async () => undefined,
    fetch: (async (url: string, init?: RequestInit) => {
      calls.push(url);
      if (state.down && url.includes(state.down)) return new Response('no', { status: 500 });
      return Response.json(answer(url, init?.body ? JSON.parse(String(init.body)) : {}));
    }) as unknown as typeof fetch,
  });
  const run = async (name: string, args: Record<string, unknown> = {}) => {
    const r = await tools.run(name, args);
    return { error: r.isError === true, text: r.content[0].text, data: r.structuredContent as Record<string, any> };
  };
  return { state, calls, run, file: path.join(workDir, 'config', 'crypto-wallets.json') };
}

describe('following addresses', () => {
  it('adds, renames, lists and removes', async () => {
    const w = await world();
    await w.run('wallets', { action: 'add', address: ` ${TRON} `, label: 'Boutique' });
    await w.run('wallets', { action: 'add', address: TRON, label: 'Magasin' });
    expect((await w.run('wallets', { action: 'list' })).data.wallets).toEqual([{ address: TRON, label: 'Magasin', networks: ['tron'] }]);
    await w.run('wallets', { action: 'remove', address: TRON });
    expect((await w.run('wallets', { action: 'list' })).data.wallets).toEqual([]);
    expect((await w.run('balances')).error).toBe(true);
  });

  it('keeps every address when several are added at once', async () => {
    const w = await world();
    await Promise.all([TRON, EVM, SOLANA].map((address) => w.run('wallets', { action: 'add', address })));
    expect((await w.run('wallets', { action: 'list' })).data.wallets).toHaveLength(3);
  });

  it('never stores, repeats nor sends out a secret', async () => {
    const w = await world();
    for (const [tool, args] of [['wallets', { action: 'add', address: SEED }], ['balances', { address: SEED }], ['check_address', { address: SEED }]] as const) {
      const r = await w.run(tool, args);
      expect(r.error).toBe(true);
      expect(r.text).not.toContain('sausage');
    }
    expect(w.calls).toEqual([]);
    await expect(fs.access(w.file)).rejects.toThrow();
  });

  it('does not overwrite a damaged list', async () => {
    const w = await world();
    await fs.mkdir(path.dirname(w.file), { recursive: true });
    await fs.writeFile(w.file, '{"wallets": [');
    await expect(w.run('wallets', { action: 'add', address: TRON })).rejects.toThrow();
    expect(await fs.readFile(w.file, 'utf8')).toBe('{"wallets": [');
  });

  it('gives F CFA values with their source, then what changed', async () => {
    const w = await world();
    await w.run('wallets', { action: 'add', address: TRON });
    const first = (await w.run('balances')).data;
    // 2 TRX + 50 USDT, each at 1 € in this world.
    expect(first).toMatchObject({ total_xof: Math.round(52 * 655.957), complete: true, prices: { source: 'CoinGecko', at: '2026-12-22T11:56:00.000Z' } });
    expect(first.wallets[0].changed).toBeUndefined();
    w.state.usdt = 75_500_000;
    expect((await w.run('balances')).data.wallets[0].changed).toEqual([{ network: 'tron', symbol: 'USDT', by: '25.5' }]);
    w.state.usdt = 500_000;
    expect((await w.run('balances')).data.wallets[0].changed).toEqual([{ network: 'tron', symbol: 'USDT', by: '-75' }]);
  });

  it('says a silent network is missing, and does not call its return a gain', async () => {
    const w = await world();
    await w.run('wallets', { action: 'add', address: TRON });
    await w.run('balances');
    w.state.down = 'tron';
    const down = (await w.run('balances')).data;
    expect(down).toMatchObject({ complete: false, wallets: [{ holdings: [], unavailable: ['tron'] }] });
    w.state.down = undefined;
    expect((await w.run('balances')).data.wallets[0].changed).toBeUndefined();
  });

  it('gives amounts without a value when prices are missing', async () => {
    const w = await world({ down: 'coingecko' });
    const r = (await w.run('balances', { address: TRON })).data;
    expect(r).toMatchObject({ total_xof: null, complete: false, prices: 'unavailable' });
    expect(r.wallets[0].holdings[1]).toEqual({ network: 'tron', symbol: 'USDT', amount: '50', xof: null });
  });

  it('falls back to the second Tron node', async () => {
    const w = await world({ down: 'publicnode' });
    expect((await w.run('balances', { address: TRON })).data.complete).toBe(true);
  });
});

describe('checking an address', () => {
  const verdict = async (over: Parameters<typeof world>[0], address = TRON, network?: string) => (await (await world(over)).run('check_address', { address, network })).data;

  it('never says safe', async () => {
    const r = await verdict({});
    expect(r.verdict).toBe('no_warning_sign');
    expect(r.note).toContain('does not mean safe');
  });
  it('stops on an address its issuer froze', async () => expect((await verdict({ frozen: true })).verdict).toBe('stop'));
  it('warns about a recent or unused address', async () => {
    expect((await verdict({ created: NOW - 2 * 86_400_000 })).signs[0].text).toContain('2 day(s) ago');
    expect((await verdict({ unknown: true, usdt: 0 })).verdict).toBe('caution');
    // Tron knows no account, but it received USDT: it has been used.
    expect((await verdict({ unknown: true })).verdict).toBe('no_warning_sign');
  });
  it('spots counterfeit tokens, imitated letters included', async () => {
    for (const symbol of ['USDT', 'USD₮', 'USDТ', 'U S D T']) expect((await verdict({ symbol })).verdict, symbol).toBe('stop');
    expect((await verdict({ symbol: 'MAIL' })).verdict).toBe('caution');
  });
  it('stops on the token contract itself and on the wrong network', async () => {
    expect((await verdict({ symbol: 'USDT' }, USDT_TRON)).signs[0].text).toContain('official USDT contract');
    expect((await verdict({}, TRON, 'solana')).verdict).toBe('stop');
  });
  it('tells a wholly frozen Solana address from one frozen account', async () => {
    expect((await verdict({ solana: ['initialized', 'frozen'] }, SOLANA)).verdict).toBe('caution');
    expect((await verdict({ solana: ['frozen'] }, SOLANA)).verdict).toBe('stop');
  });
  it('spots a look-alike of a followed address', async () => {
    const w = await world();
    await w.run('wallets', { action: 'add', address: EVM.toLowerCase(), label: 'Fournisseur' });
    const twin = '0x742' + '0'.repeat(33) + 'f44e';
    const r = (await w.run('check_address', { address: twin })).data;
    expect(r.verdict).toBe('stop');
    expect(r.signs[0].text).toContain('Fournisseur');
    expect((await w.run('check_address', { address: EVM })).data.signs[0].level).toBe('info');
  });
  it('says what it could not verify', async () => {
    expect(await verdict({ down: 'tron' })).toMatchObject({ verdict: 'incomplete', not_verified: ['tron'] });
  });
});

it('tells the agent its limits', () => {
  expect(CRYPTO_SKILL).toMatch(/^---\nname: Crypto\ndescription: .+\ntools: \[listMcpTools, executeMcpTool\]\n---\n/);
  expect(CRYPTO_SKILL).toContain('Never ask for, accept or repeat a recovery phrase');
});
