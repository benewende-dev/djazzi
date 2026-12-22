import fs from 'node:fs/promises';
import path from 'node:path';
import { recognize, type Chain } from './crypto-address.js';
import { TOKENS, readBalances, readFacts, readPrices, type AccountFacts, type Holding, type Net } from './crypto-chains.js';
import type { ToolDef, ToolResult } from './media-mcp.js';

// The agent's crypto tools (22/12/2026, the founder's go on the « Djazzi
// Crypto » mockup): follow public addresses and check one before sending.
// Read only by design: no tool takes a key, signs or sends, and Djazzi never
// holds funds. An answer never says an address is safe, and a network that
// did not answer is said to be missing, never counted as zero.

export interface CryptoToolsDeps extends Net {
  workDir: string;
  now: () => number;
}

/** Under the 60 s after which core's MCP client gives up. */
const DEADLINE_MS = 45_000;
const MAX_WALLETS = 20;
const NEW_ACCOUNT_DAYS = 30;

const CHAINS = ['tron', 'solana', 'base', 'ethereum', 'celo', 'stellar', 'bitcoin'];

export const CRYPTO_TOOLS: ToolDef[] = [
  {
    name: 'wallets',
    description: 'The public addresses the user follows: list them, add one (the network is recognized from the address) or remove one. Never pass a recovery phrase or a private key.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['list', 'add', 'remove'] },
        address: { type: 'string', description: 'For add and remove: the public address.' },
        label: { type: 'string', description: 'For add: a short name the user gave, e.g. "Boutique".' },
      },
      required: ['action'],
    },
  },
  {
    name: 'balances',
    description:
      'What the followed addresses hold now, in tokens and in F CFA, with the source and time of the prices, and what changed since the last look. Pass an address to read only that one, followed or not. Counts the network coin, USDT and USDC.',
    inputSchema: { type: 'object', properties: { address: { type: 'string' } } },
  },
  {
    name: 'check_address',
    description:
      'Look for warning signs on an address before the user sends to it: typo, look-alike of a followed address, address frozen by Tether or Circle, never used, recent, token contract, fake token. Never proves an address is safe.',
    inputSchema: {
      type: 'object',
      properties: {
        address: { type: 'string' },
        network: { type: 'string', enum: CHAINS, description: 'The network the user will send on, when known.' },
      },
      required: ['address'],
    },
  },
];

interface Wallet {
  address: string;
  label?: string;
  chains: Chain[];
  addedAt: string;
}
interface Book {
  wallets: Wallet[];
  /** Last amounts read, by address then `chain:symbol`: what `changed` compares with. */
  last: Record<string, { at: string; amounts: Record<string, string> }>;
}

const text = (t: string, isError = false): ToolResult => ({ content: [{ type: 'text', text: t }], ...(isError ? { isError } : {}) });
const data = (value: Record<string, unknown>): ToolResult => ({ ...text(JSON.stringify(value)), structuredContent: value });

/** Decimal strings compared exactly, by scaling both to 18 places. */
function minus(a: string, b: string): string {
  const scale = (s: string) => {
    const [int, frac = ''] = s.split('.');
    return BigInt(int + frac.padEnd(18, '0'));
  };
  const d = scale(a) - scale(b);
  const abs = (d < 0n ? -d : d).toString().padStart(19, '0');
  return (d < 0n ? '-' : '') + `${abs.slice(0, -18)}.${abs.slice(-18)}`.replace(/\.?0+$/, '');
}

// Two addresses an eye takes for one another: same start and end. Scammers
// grind such an address and send a dust amount, hoping it is copied later.
function looksLike(a: string, b: string): boolean {
  const core = (s: string) => s.replace(/^(0x|bc1[qp]|T|G)/, '').toLowerCase();
  const [x, y] = [core(a), core(b)];
  return x !== y && x.slice(0, 3) === y.slice(0, 3) && x.slice(-4) === y.slice(-4);
}

/** USD₮, Cyrillic letters and spaces read as the symbol they imitate. */
const plainSymbol = (s: string) =>
  s.replace(/₮/g, 'T').replace(/[СсС]/g, 'C').replace(/[Тт]/g, 'T').replace(/[Ѕѕ]/g, 'S').normalize('NFKD').toUpperCase().replace(/[^A-Z0-9]/g, '');

type Sign = { level: 'stop' | 'caution' | 'info'; network?: Chain; text: string };

export function createCryptoTools(deps: CryptoToolsDeps) {
  const file = path.join(deps.workDir, 'config', 'crypto-wallets.json');

  async function load(): Promise<Book> {
    let raw: string;
    try {
      raw = await fs.readFile(file, 'utf8');
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return { wallets: [], last: {} };
      throw err;
    }
    // A damaged file fails here, before a save could erase the user's list.
    const book = JSON.parse(raw) as Partial<Book>;
    return { wallets: Array.isArray(book.wallets) ? book.wallets : [], last: book.last ?? {} };
  }
  async function save(book: Book): Promise<void> {
    await fs.mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(book, null, 2) + '\n', { mode: 0o600 });
    await fs.rename(tmp, file);
  }
  // One change at a time: a routine and a chat may both be writing.
  let queue: Promise<unknown> = Promise.resolve();
  function change<T>(fn: (book: Book) => T): Promise<T> {
    const next = queue.then(async () => {
      const book = await load();
      const out = fn(book);
      await save(book);
      return out;
    });
    queue = next.catch(() => undefined);
    return next;
  }

  /** The address, or the refusal to give back. A secret is never repeated. */
  function parse(input: unknown): { address: string; chains: Chain[] } | ToolResult {
    if (typeof input !== 'string' || !input.trim()) return text('An address is required.', true);
    const r = recognize(input);
    if (r.kind === 'address') return r;
    if (r.kind === 'invalid') return text(`${r.reason} Do not send anything to it; ask the user to copy it again.`, true);
    return text(
      `${r.reason} It was not stored. Tell the user never to share a recovery phrase or a private key with anyone, Djazzi included; if it was one, their funds are exposed and they should move them to a new wallet now. Do not repeat it.`,
      true,
    );
  }
  const isRefusal = (r: { address: string } | ToolResult): r is ToolResult => 'content' in r;

  async function wallets(args: Record<string, unknown>): Promise<ToolResult> {
    if (args.action === 'list') {
      return data({ wallets: (await load()).wallets.map(({ address, label, chains }) => ({ address, label, networks: chains })) });
    }
    if (args.action !== 'add' && args.action !== 'remove') return text('action must be list, add or remove.', true);
    const r = parse(args.address);
    if (isRefusal(r)) return r;
    if (args.action === 'remove') {
      const removed = await change((book) => {
        const before = book.wallets.length;
        book.wallets = book.wallets.filter((w) => w.address !== r.address);
        delete book.last[r.address];
        return book.wallets.length < before;
      });
      return removed ? text(`${r.address} is no longer followed.`) : text('This address is not followed.', true);
    }
    const label = typeof args.label === 'string' ? args.label.trim().slice(0, 60) : '';
    const done = await change((book) => {
      const known = book.wallets.find((w) => w.address === r.address);
      if (known) {
        if (label) known.label = label;
        return true;
      }
      if (book.wallets.length >= MAX_WALLETS) return false;
      book.wallets.push({ address: r.address, ...(label ? { label } : {}), chains: r.chains, addedAt: new Date(deps.now()).toISOString() });
      return true;
    });
    if (!done) return text(`At most ${MAX_WALLETS} addresses can be followed.`, true);
    return data({ followed: r.address, ...(label ? { label } : {}), networks: r.chains });
  }

  async function balances(args: Record<string, unknown>): Promise<ToolResult> {
    const book = await load();
    let targets: Array<{ address: string; label?: string; chains: Chain[] }> = book.wallets;
    if (args.address !== undefined) {
      const r = parse(args.address);
      if (isRefusal(r)) return r;
      targets = [book.wallets.find((w) => w.address === r.address) ?? r];
    }
    if (!targets.length) return text('No address is followed yet. Ask the user for a public address, then call wallets with action add.', true);

    const net: Net = { fetch: deps.fetch, sleep: deps.sleep, signal: AbortSignal.timeout(DEADLINE_MS) };
    // Networks side by side, but one address after another on each: the
    // public endpoints refuse bursts.
    const read = new Map<string, Holding[] | null>();
    const prices = readPrices(net, TOKENS.map((t) => t.price)).catch(() => null);
    await Promise.all(
      [...new Set(targets.flatMap((t) => t.chains))].map(async (chain) => {
        for (const t of targets.filter((x) => x.chains.includes(chain))) {
          read.set(`${chain}:${t.address}`, await readBalances(net, chain, t.address).catch(() => null));
        }
      }),
    );
    const quote = await prices;
    const at = new Date(deps.now()).toISOString();

    let total = 0;
    let complete = quote !== null;
    const seen: Book['last'] = {};
    const out = targets.map((t) => {
      const before = book.last[t.address];
      // A network that did not answer keeps its last known amounts, so its
      // silence is not reported later as money that arrived.
      const amounts = { ...before?.amounts };
      const changed: Array<Record<string, unknown>> = [];
      const holdings: Array<Record<string, unknown>> = [];
      const unavailable: Chain[] = [];
      for (const chain of t.chains) {
        const list = read.get(`${chain}:${t.address}`);
        if (!list) {
          unavailable.push(chain);
          complete = false;
          continue;
        }
        for (const h of list) {
          const key = `${chain}:${h.symbol}`;
          const previous = amounts[key];
          if (previous !== undefined && previous !== h.amount) changed.push({ network: chain, symbol: h.symbol, by: minus(h.amount, previous) });
          amounts[key] = h.amount;
          if (h.amount === '0') continue;
          const rate = quote?.xof[h.price];
          if (rate === undefined) complete = false;
          else total += Number(h.amount) * rate;
          holdings.push({ network: chain, symbol: h.symbol, amount: h.amount, xof: rate === undefined ? null : Math.round(Number(h.amount) * rate) });
        }
      }
      seen[t.address] = { at, amounts };
      return { address: t.address, ...(t.label ? { label: t.label } : {}), holdings, ...(changed.length ? { changed, since: before?.at } : {}), ...(unavailable.length ? { unavailable } : {}) };
    });
    await change((current) => {
      for (const w of current.wallets) if (seen[w.address]) current.last[w.address] = seen[w.address];
    });
    return data({
      total_xof: quote ? Math.round(total) : null,
      complete,
      wallets: out,
      prices: quote ? { source: 'CoinGecko', at: quote.at.toISOString(), eur_to_xof: 'fixed rate 655.957' } : 'unavailable',
      read_at: at,
      counted: 'Network coins, USDT and USDC only; other tokens are not counted.',
    });
  }

  async function check(args: Record<string, unknown>): Promise<ToolResult> {
    const r = parse(args.address);
    if (isRefusal(r)) return r;
    const { address } = r;
    let chains = r.chains;
    const signs: Sign[] = [];
    if (args.network !== undefined) {
      if (!chains.includes(args.network as Chain)) {
        return data({
          address,
          verdict: 'stop',
          signs: [{ level: 'stop', text: `This is not an address of the network ${String(args.network)}: it belongs to ${chains.join(', ')}. Sent on the wrong network, the money can be lost.` }],
          note: NOTE,
        });
      }
      chains = [args.network as Chain];
    }

    const own = (await load()).wallets.find((w) => w.address === address);
    if (own) signs.push({ level: 'info', text: `This is an address the user follows${own.label ? ` (${own.label})` : ''}.` });
    const others = [
      ...(await load()).wallets.map((w) => ({ address: w.address, name: w.label ?? 'an address the user follows' })),
      ...TOKENS.filter((t) => t.contract).map((t) => ({ address: t.contract as string, name: `the official ${t.symbol} contract` })),
    ];
    const twin = others.find((o) => looksLike(address, o.address));
    if (twin) {
      signs.push({ level: 'stop', text: `It starts and ends like ${twin.name} (${twin.address}) but is another address: a known trick to make people copy the wrong one.` });
    }
    const official = TOKENS.filter((t) => t.contract === address && chains.includes(t.chain));
    if (official.length) {
      signs.push({ level: 'stop', text: `This is the official ${official[0].symbol} contract itself, not a person's address: money sent to it is lost.` });
    }

    const net: Net = { fetch: deps.fetch, sleep: deps.sleep, signal: AbortSignal.timeout(DEADLINE_MS) };
    const facts = await Promise.all(chains.map(async (chain) => ({ chain, f: await readFacts(net, chain, address).catch(() => null) })));
    const unverified = facts.filter((x) => !x.f).map((x) => x.chain);
    const known = facts.filter((x): x is { chain: Chain; f: AccountFacts } => x.f !== null);
    for (const { chain, f } of known) {
      for (const issuer of f.frozenBy) {
        signs.push({ level: 'stop', network: chain, text: `${issuer} has frozen this address: it does so for thefts, scams and sanctions. Tokens sent there are stuck.` });
      }
      for (const issuer of f.partlyFrozenBy ?? []) {
        signs.push({ level: 'caution', network: chain, text: `${issuer} has frozen one of the token accounts of this address: ask its owner why before sending.` });
      }
      const isOfficial = official.some((t) => t.chain === chain);
      if (f.contractSymbol && !isOfficial) {
        const imitated = ['USDT', 'USDC'].find((s) => plainSymbol(f.contractSymbol as string) === s);
        signs.push(
          imitated
            ? { level: 'stop', network: chain, text: `This is a token that calls itself ${imitated} but is not the contract its issuer publishes: a counterfeit, or a copy the issuer does not back.` }
            : { level: 'caution', network: chain, text: 'This is a token contract, not a person\'s address. Do not send money to it.' },
        );
      } else if (f.isContract && !isOfficial) {
        signs.push({ level: 'caution', network: chain, text: 'This is a program, not a simple wallet: send only if the user knows which service it belongs to.' });
      }
      if (f.createdAt) {
        const days = Math.floor((deps.now() - f.createdAt.getTime()) / 86_400_000);
        signs.push(
          days < NEW_ACCOUNT_DAYS
            ? { level: 'caution', network: chain, text: `This address was opened only ${days} day(s) ago.` }
            : { level: 'info', network: chain, text: `This address was opened on ${f.createdAt.toISOString().slice(0, 10)}.` },
        );
      }
    }
    // An EVM address exists on every EVM network at once: only when none knows it is it unused.
    if (!unverified.length && known.every((x) => !x.f.used)) {
      signs.push({ level: 'caution', text: 'This address has never been used. Normal for a new wallet, suspicious for a shop or a company.' });
    }

    const verdict = signs.some((s) => s.level === 'stop') ? 'stop' : signs.some((s) => s.level === 'caution') ? 'caution' : unverified.length ? 'incomplete' : 'no_warning_sign';
    return data({ address, networks: chains, verdict, signs, ...(unverified.length ? { not_verified: unverified } : {}), note: NOTE });
  }

  async function run(name: string, args: Record<string, unknown>): Promise<ToolResult> {
    if (name === 'wallets') return wallets(args);
    if (name === 'balances') return balances(args);
    if (name === 'check_address') return check(args);
    return text(`Unknown tool ${name}.`, true);
  }

  return { tools: CRYPTO_TOOLS, run };
}

const NOTE = 'No warning sign does not mean safe: nobody can prove an address honest, and a crypto transfer cannot be taken back.';
