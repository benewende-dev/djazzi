import { base58Check, type Chain } from './crypto-address.js';

// Reads public blockchains (22/12/2026): balances, and what the anti-scam
// check needs. Read only: nothing here can sign or send. Public endpoints
// without a key; only the public address leaves the instance.

export interface Token {
  chain: Chain;
  symbol: string;
  decimals: number;
  /** Contract, mint or issuer; absent for the network's own coin. */
  contract?: string;
  /** CoinGecko id. */
  price: string;
  issuer?: 'Tether' | 'Circle';
}

// Copied on 22/12/2026 from the issuers' own lists: tether.to/en/supported-protocols
// and developers.circle.com/stablecoins/usdc-contract-addresses.
export const TOKENS: Token[] = [
  { chain: 'tron', symbol: 'TRX', decimals: 6, price: 'tron' },
  { chain: 'tron', symbol: 'USDT', decimals: 6, price: 'tether', issuer: 'Tether', contract: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t' },
  { chain: 'solana', symbol: 'SOL', decimals: 9, price: 'solana' },
  { chain: 'solana', symbol: 'USDC', decimals: 6, price: 'usd-coin', issuer: 'Circle', contract: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' },
  { chain: 'solana', symbol: 'USDT', decimals: 6, price: 'tether', issuer: 'Tether', contract: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB' },
  { chain: 'base', symbol: 'ETH', decimals: 18, price: 'ethereum' },
  { chain: 'base', symbol: 'USDC', decimals: 6, price: 'usd-coin', issuer: 'Circle', contract: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' },
  { chain: 'ethereum', symbol: 'ETH', decimals: 18, price: 'ethereum' },
  { chain: 'ethereum', symbol: 'USDC', decimals: 6, price: 'usd-coin', issuer: 'Circle', contract: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48' },
  { chain: 'ethereum', symbol: 'USDT', decimals: 6, price: 'tether', issuer: 'Tether', contract: '0xdAC17F958D2ee523a2206206994597C13D831ec7' },
  { chain: 'celo', symbol: 'CELO', decimals: 18, price: 'celo' },
  { chain: 'celo', symbol: 'USDC', decimals: 6, price: 'usd-coin', issuer: 'Circle', contract: '0xcebA9300f2b948710d2653dD7B07f33A8B32118C' },
  { chain: 'celo', symbol: 'USDT', decimals: 6, price: 'tether', issuer: 'Tether', contract: '0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e' },
  { chain: 'stellar', symbol: 'XLM', decimals: 7, price: 'stellar' },
  { chain: 'stellar', symbol: 'USDC', decimals: 7, price: 'usd-coin', issuer: 'Circle', contract: 'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN' },
  { chain: 'bitcoin', symbol: 'BTC', decimals: 8, price: 'bitcoin' },
];

const RPC: Partial<Record<Chain, string>> = {
  base: 'https://mainnet.base.org',
  ethereum: 'https://ethereum-rpc.publicnode.com',
  celo: 'https://forno.celo.org',
  solana: 'https://api.mainnet-beta.solana.com',
};
/** Same node API on both. TronGrid suspends a keyless caller for 5 s after a small burst: second choice. */
const TRON = ['https://tron-rpc.publicnode.com', 'https://api.trongrid.io'];
/** Tron wants a caller for a read; the zero address is nobody's. */
const TRON_NOBODY = 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb';

export interface Net {
  fetch: typeof fetch;
  sleep: (ms: number) => Promise<void>;
  /** The whole tool call's deadline: core's MCP client gives up after 60 s. */
  signal?: AbortSignal;
}

export interface Holding {
  chain: Chain;
  symbol: string;
  /** Exact, in the token's unit, as a decimal string. */
  amount: string;
  price: string;
}

export interface AccountFacts {
  /** The address has already been used on this network. */
  used: boolean;
  createdAt?: Date;
  isContract?: boolean;
  /** What the contract calls itself, when it is a token. */
  contractSymbol?: string;
  /** Issuers that froze this address. */
  frozenBy: string[];
  /** Solana: issuers that froze some, not all, of this address's token accounts. */
  partlyFrozenBy?: string[];
}

const TIMEOUT_MS = 12_000;

async function json(net: Net, url: string, body?: unknown, ok404 = false): Promise<Record<string, unknown> | null> {
  for (let attempt = 0; ; attempt++) {
    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    const res = await net.fetch(url, {
      ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
      signal: net.signal ? AbortSignal.any([timeout, net.signal]) : timeout,
    });
    if (res.status === 404 && ok404) return null;
    // Public endpoints ask to slow down: once or twice, then say it is unavailable.
    if ((res.status === 429 || res.status === 403 || res.status >= 500) && attempt < 2) {
      await net.sleep(1_500 * (attempt + 1));
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as Record<string, unknown>;
  }
}

async function rpc(net: Net, chain: Chain, method: string, params: unknown[]): Promise<unknown> {
  const data = await json(net, RPC[chain] as string, { jsonrpc: '2.0', id: 1, method, params });
  if (!data || data.error || !('result' in data)) throw new Error('unexpected answer');
  return data.result;
}

/** Base units to an exact decimal string: 1500000 with 6 decimals is 1.5. */
export function units(raw: bigint, decimals: number): string {
  const s = raw.toString().padStart(decimals + 1, '0');
  return `${s.slice(0, -decimals)}.${s.slice(-decimals)}`.replace(/\.?0+$/, '');
}

const word = (hex: string) => hex.replace(/^0x/, '').toLowerCase().padStart(64, '0');
const evmCall = async (net: Net, chain: Chain, to: string, data: string) => String(await rpc(net, chain, 'eth_call', [{ to, data }, 'latest']));
function uint(hex: unknown): bigint {
  // An empty answer is not a zero: a balance is never guessed.
  if (typeof hex !== 'string' || !/^(0x)?[0-9a-fA-F]+$/.test(hex)) throw new Error('unexpected answer');
  return BigInt(hex.startsWith('0x') ? hex : `0x${hex}`);
}

async function tron(net: Net, route: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  let failure: unknown;
  for (const host of TRON) {
    try {
      const data = await json(net, `${host}/wallet/${route}`, { ...body, visible: true });
      // A refusal comes back as a normal answer; an unknown account is `{}`.
      if (data && !('Error' in data)) return data;
      failure = new Error('refused');
    } catch (err) {
      failure = err;
    }
  }
  throw failure;
}

async function tronCall(net: Net, contract: string, selector: string, address?: string): Promise<string> {
  const hex = address ? Buffer.from((base58Check(address) as Uint8Array).subarray(1)).toString('hex') : '';
  const data = await tron(net, 'triggerconstantcontract', {
    owner_address: TRON_NOBODY,
    contract_address: contract,
    function_selector: selector,
    parameter: hex ? word(hex) : '',
  });
  const out = data.constant_result;
  if (!Array.isArray(out) || typeof out[0] !== 'string') throw new Error('unexpected answer');
  return out[0];
}

interface SolanaTokenAccount {
  account: { data: { parsed: { info: { state: string; tokenAmount: { amount: string } } } } };
}
async function solanaTokens(net: Net, address: string, mint: string): Promise<SolanaTokenAccount[]> {
  const res = (await rpc(net, 'solana', 'getTokenAccountsByOwner', [address, { mint }, { encoding: 'jsonParsed' }])) as { value: SolanaTokenAccount[] };
  return res.value;
}

const tokensOf = (chain: Chain) => TOKENS.filter((t) => t.chain === chain && t.contract);
const native = (chain: Chain) => TOKENS.find((t) => t.chain === chain && !t.contract) as Token;
const holding = (t: Token, amount: string): Holding => ({ chain: t.chain, symbol: t.symbol, amount, price: t.price });

/** Everything we know how to count on one network, zeros included. Throws rather than return a partial answer. */
export async function readBalances(net: Net, chain: Chain, address: string): Promise<Holding[]> {
  const coin = native(chain);
  if (chain === 'bitcoin') {
    const data = await json(net, `https://mempool.space/api/address/${address}`);
    const s = data?.chain_stats as { funded_txo_sum: number; spent_txo_sum: number };
    return [holding(coin, units(BigInt(s.funded_txo_sum) - BigInt(s.spent_txo_sum), 8))];
  }
  if (chain === 'stellar') {
    const data = await json(net, `https://horizon.stellar.org/accounts/${address}`, undefined, true);
    const lines = (data?.balances ?? []) as Array<{ asset_type: string; asset_code?: string; asset_issuer?: string; balance: string }>;
    return TOKENS.filter((t) => t.chain === chain).map((t) => {
      const line = lines.find((l) => (t.contract ? l.asset_code === t.symbol && l.asset_issuer === t.contract : l.asset_type === 'native'));
      return holding(t, (line?.balance ?? '0').replace(/\.?0+$/, '') || '0');
    });
  }
  if (chain === 'solana') {
    const sol = (await rpc(net, chain, 'getBalance', [address])) as { value: number };
    const out = [holding(coin, units(BigInt(sol.value), 9))];
    for (const t of tokensOf(chain)) {
      const accounts = await solanaTokens(net, address, t.contract as string);
      out.push(holding(t, units(accounts.reduce((n, a) => n + BigInt(a.account.data.parsed.info.tokenAmount.amount), 0n), t.decimals)));
    }
    return out;
  }
  if (chain === 'tron') {
    // USDT is read from its contract: an address that only ever received USDT
    // has no account of its own on Tron.
    const account = await tron(net, 'getaccount', { address });
    const out = [holding(coin, units(BigInt(Number(account.balance ?? 0)), 6))];
    for (const t of tokensOf(chain)) out.push(holding(t, units(uint(await tronCall(net, t.contract as string, 'balanceOf(address)', address)), t.decimals)));
    return out;
  }
  const out = [holding(coin, units(uint(await rpc(net, chain, 'eth_getBalance', [address, 'latest'])), 18))];
  for (const t of tokensOf(chain)) out.push(holding(t, units(uint(await evmCall(net, chain, t.contract as string, `0x70a08231${word(address)}`)), t.decimals)));
  return out;
}

/** A contract's symbol(): an ABI string, or the older bytes32. */
export function abiText(hex: string): string | undefined {
  const b = Buffer.from(hex.replace(/^0x/, ''), 'hex');
  if (b.length < 32) return undefined;
  const raw = b.length >= 96 ? b.subarray(64, 64 + Math.min(Number(b.readBigUInt64BE(56)), b.length - 64)) : b.subarray(0, 32);
  return raw.toString('utf8').replace(/\0/g, '').trim() || undefined;
}

export async function readFacts(net: Net, chain: Chain, address: string): Promise<AccountFacts> {
  if (chain === 'bitcoin') {
    const data = await json(net, `https://mempool.space/api/address/${address}`);
    return { used: Number((data?.chain_stats as { tx_count: number }).tx_count) > 0, frozenBy: [] };
  }
  if (chain === 'stellar') {
    const data = await json(net, `https://horizon.stellar.org/accounts/${address}`, undefined, true);
    return { used: data !== null, frozenBy: [] };
  }
  if (chain === 'solana') {
    const info = (await rpc(net, chain, 'getAccountInfo', [address, { encoding: 'jsonParsed' }])) as { value: { executable: boolean; owner: string } | null };
    const frozenBy: string[] = [];
    const partlyFrozenBy: string[] = [];
    let tokens = 0;
    for (const t of tokensOf(chain)) {
      const accounts = await solanaTokens(net, address, t.contract as string);
      tokens += accounts.length;
      // One address holds many accounts of a token, an exchange dozens: one
      // frozen account does not make the whole address frozen.
      const frozen = accounts.filter((a) => a.account.data.parsed.info.state === 'frozen').length;
      if (frozen) (frozen === accounts.length ? frozenBy : partlyFrozenBy).push(t.issuer as string);
    }
    // A person's wallet belongs to the system program; anything else is a program, a token or its account.
    const isContract = info.value !== null && info.value.owner !== '11111111111111111111111111111111';
    return { used: info.value !== null || tokens > 0, isContract, frozenBy, partlyFrozenBy };
  }
  if (chain === 'tron') {
    const account = await tron(net, 'getaccount', { address });
    const usdt = tokensOf(chain)[0];
    const frozen = uint(await tronCall(net, usdt.contract as string, 'isBlackListed(address)', address)) !== 0n;
    const balance = uint(await tronCall(net, usdt.contract as string, 'balanceOf(address)', address));
    const contract = await tron(net, 'getcontract', { value: address });
    const code = typeof contract.bytecode === 'string';
    const contractSymbol = code ? abiText(await tronCall(net, address, 'symbol()').catch(() => '')) : undefined;
    return {
      used: account.address !== undefined || balance > 0n,
      ...(typeof account.create_time === 'number' ? { createdAt: new Date(account.create_time) } : {}),
      isContract: code,
      ...(contractSymbol ? { contractSymbol } : {}),
      frozenBy: frozen ? ['Tether'] : [],
    };
  }
  const code = String(await rpc(net, chain, 'eth_getCode', [address, 'latest']));
  // 0xef0100…: an ordinary wallet that delegates to code (EIP-7702), still a person's.
  const isContract = code.length > 2 && !code.startsWith('0xef0100');
  const frozenBy: string[] = [];
  let used = isContract || uint(await rpc(net, chain, 'eth_getTransactionCount', [address, 'latest'])) > 0n;
  if (!used) used = uint(await rpc(net, chain, 'eth_getBalance', [address, 'latest'])) > 0n;
  for (const t of tokensOf(chain)) {
    const to = t.contract as string;
    // isBlacklisted at Circle; at Tether isBlackListed, and isBlocked on its newer Celo contract.
    const selector = t.issuer === 'Circle' ? '0xfe575a87' : chain === 'celo' ? '0xfbac3951' : '0xe47d6060';
    if (uint(await evmCall(net, chain, to, selector + word(address))) !== 0n) frozenBy.push(t.issuer as string);
    if (!used) used = uint(await evmCall(net, chain, to, `0x70a08231${word(address)}`)) > 0n;
  }
  const contractSymbol = isContract ? abiText(await evmCall(net, chain, address, '0x95d89b41').catch(() => '')) : undefined;
  return { used, isContract, ...(contractSymbol ? { contractSymbol } : {}), frozenBy };
}

/** The CFA franc's fixed rate: 1 € = 655.957 F CFA. */
export const XOF_PER_EUR = 655.957;

/** F CFA per unit, by CoinGecko id, with the oldest quote's time. */
export async function readPrices(net: Net, ids: string[]): Promise<{ xof: Record<string, number>; at: Date }> {
  const data = (await json(net, `https://api.coingecko.com/api/v3/simple/price?ids=${[...new Set(ids)].join(',')}&vs_currencies=eur&include_last_updated_at=true`)) as Record<
    string,
    { eur?: number; last_updated_at?: number }
  >;
  const xof: Record<string, number> = {};
  let oldest = Infinity;
  for (const [id, p] of Object.entries(data)) {
    if (typeof p.eur !== 'number') continue;
    xof[id] = p.eur * XOF_PER_EUR;
    if (p.last_updated_at) oldest = Math.min(oldest, p.last_updated_at);
  }
  if (!Object.keys(xof).length || oldest === Infinity) throw new Error('no price');
  return { xof, at: new Date(oldest * 1000) };
}
