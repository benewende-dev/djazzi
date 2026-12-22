import { createHash } from 'node:crypto';

// Which network an address belongs to, checksum included (crypto tracking and
// anti-scam check, 22/12/2026). A wrong character must stop here: a transfer
// to a mistyped address is lost. The instance ships without dependencies
// (qr.ts), hence these small decoders.

export type Chain = 'tron' | 'solana' | 'base' | 'ethereum' | 'celo' | 'stellar' | 'bitcoin';
export const EVM_CHAINS: Chain[] = ['base', 'ethereum', 'celo'];

export type Recognized =
  | { kind: 'address'; address: string; chains: Chain[] }
  /** Something that must never be typed here, or could be one. It is never echoed nor stored. */
  | { kind: 'secret'; reason: string }
  | { kind: 'invalid'; reason: string };

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

export function base58Decode(s: string): Uint8Array | null {
  let n = 0n;
  for (const c of s) {
    const i = B58.indexOf(c);
    if (i < 0) return null;
    n = n * 58n + BigInt(i);
  }
  const out: number[] = [];
  while (n > 0n) {
    out.unshift(Number(n & 0xffn));
    n >>= 8n;
  }
  for (const c of s) {
    if (c !== '1') break;
    out.unshift(0);
  }
  return Uint8Array.from(out);
}

const sha256 = (b: Uint8Array) => createHash('sha256').update(b).digest();

/** Version byte + 20 bytes, checksum verified; null otherwise. */
export function base58Check(s: string): Uint8Array | null {
  const raw = base58Decode(s);
  if (!raw || raw.length !== 25) return null;
  const sum = sha256(sha256(raw.subarray(0, 21)));
  return raw.subarray(21).every((b, i) => b === sum[i]) ? raw.subarray(0, 21) : null;
}

// Bech32 (segwit v0) and bech32m (v1 and later): BIP 173 and BIP 350.
const BECH = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
function isSegwit(address: string): boolean {
  if (address !== address.toLowerCase() && address !== address.toUpperCase()) return false;
  const a = address.toLowerCase();
  if (!a.startsWith('bc1') || a.length < 14 || a.length > 90) return false;
  const data = [...a.slice(3)].map((c) => BECH.indexOf(c));
  if (data.includes(-1)) return false;
  let chk = 1;
  for (const v of [3, 3, 0, 2, 3, ...data]) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3].forEach((g, i) => {
      if ((top >>> i) & 1) chk ^= g;
    });
  }
  const version = data[0];
  if (version > 16 || (chk >>> 0) !== (version === 0 ? 1 : 0x2bc830a3)) return false;
  const bits = (data.length - 7) * 5;
  const bytes = Math.floor(bits / 8);
  return bits % 8 < 5 && (version === 0 ? bytes === 20 || bytes === 32 : bytes >= 2 && bytes <= 40);
}

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function isStellar(address: string): boolean {
  if (!/^G[A-Z2-7]{55}$/.test(address)) return false;
  let n = 0n;
  for (const c of address) n = (n << 5n) | BigInt(B32.indexOf(c));
  const b = Uint8Array.from({ length: 35 }, (_, i) => Number((n >> BigInt(8 * (34 - i))) & 0xffn));
  let crc = 0;
  for (const byte of b.subarray(0, 33)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return b[33] === (crc & 0xff) && b[34] === crc >> 8;
}

// Keccak-256, which node:crypto does not have (its sha3-256 pads differently).
const M64 = (1n << 64n) - 1n;
const rotl = (x: bigint, n: number) => (n === 0 ? x : ((x << BigInt(n)) | (x >> BigInt(64 - n))) & M64);
export function keccak256(input: Uint8Array): Uint8Array {
  const rate = 136;
  const padded = new Uint8Array(Math.ceil((input.length + 1) / rate) * rate);
  padded.set(input);
  padded[input.length] ^= 0x01;
  padded[padded.length - 1] ^= 0x80;
  const s = new Array<bigint>(25).fill(0n);
  for (let off = 0; off < padded.length; off += rate) {
    for (let i = 0; i < rate / 8; i++) {
      let lane = 0n;
      for (let j = 7; j >= 0; j--) lane = (lane << 8n) | BigInt(padded[off + i * 8 + j]);
      s[i] ^= lane;
    }
    let lfsr = 1;
    for (let round = 0; round < 24; round++) {
      const c = [0, 1, 2, 3, 4].map((x) => s[x] ^ s[x + 5] ^ s[x + 10] ^ s[x + 15] ^ s[x + 20]);
      for (let x = 0; x < 5; x++) {
        const d = c[(x + 4) % 5] ^ rotl(c[(x + 1) % 5], 1);
        for (let y = 0; y < 25; y += 5) s[x + y] ^= d;
      }
      let x = 1;
      let y = 0;
      let cur = s[1];
      for (let t = 0; t < 24; t++) {
        [x, y] = [y, (2 * x + 3 * y) % 5];
        const next = s[x + 5 * y];
        s[x + 5 * y] = rotl(cur, (((t + 1) * (t + 2)) / 2) % 64);
        cur = next;
      }
      for (let r = 0; r < 25; r += 5) {
        const row = s.slice(r, r + 5);
        for (let i = 0; i < 5; i++) s[r + i] = row[i] ^ (~row[(i + 1) % 5] & M64 & row[(i + 2) % 5]);
      }
      for (let j = 0; j < 7; j++) {
        if (lfsr & 1) s[0] ^= 1n << BigInt((1 << j) - 1);
        lfsr = lfsr & 0x80 ? ((lfsr << 1) ^ 0x171) & 0xff : lfsr << 1;
      }
    }
  }
  return Uint8Array.from({ length: 32 }, (_, i) => Number((s[i >> 3] >> BigInt(8 * (i % 8))) & 0xffn));
}

/** The EIP-55 spelling of an EVM address: its capitals are the checksum. */
export function evmChecksum(address: string): string {
  const hex = address.slice(2).toLowerCase();
  const hash = Buffer.from(keccak256(Buffer.from(hex, 'ascii'))).toString('hex');
  return '0x' + [...hex].map((c, i) => (parseInt(hash[i], 16) >= 8 ? c.toUpperCase() : c)).join('');
}

const SEED_LENGTHS = [12, 15, 18, 21, 24];

export function recognize(input: string): Recognized {
  const s = input.trim();
  const words = s.split(/\s+/);
  if (SEED_LENGTHS.includes(words.length) && words.every((w) => /^\p{L}{2,}$/u.test(w))) {
    return { kind: 'secret', reason: 'This looks like a wallet recovery phrase.' };
  }
  // A transaction id has the same shape as a private key: say both.
  const secretOrTx = { kind: 'secret', reason: 'This is a private key or a transaction id, not an address.' } as const;
  if (/^(0x)?[0-9a-fA-F]{64}$/.test(s)) return secretOrTx;
  if (/^S[A-Z2-7]{55}$/.test(s)) return { kind: 'secret', reason: 'This looks like a Stellar secret key.' };
  if (/^[5KL][1-9A-HJ-NP-Za-km-z]{50,51}$/.test(s)) return { kind: 'secret', reason: 'This looks like a Bitcoin private key.' };
  if (/^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(s) && base58Decode(s)?.length === 64) return secretOrTx;

  if (/^0x[0-9a-fA-F]{40}$/i.test(s)) {
    const hex = s.slice(2);
    const address = evmChecksum(s);
    // All one case carries no checksum; mixed case that differs is a typo.
    if (hex !== hex.toLowerCase() && hex !== hex.toUpperCase() && address.slice(2) !== hex) {
      return { kind: 'invalid', reason: 'The capital letters do not match: at least one character of this address is wrong.' };
    }
    return { kind: 'address', address, chains: [...EVM_CHAINS] };
  }
  const versioned = base58Check(s);
  if (versioned?.[0] === 0x41) return { kind: 'address', address: s, chains: ['tron'] };
  if (versioned && (versioned[0] === 0 || versioned[0] === 5)) return { kind: 'address', address: s, chains: ['bitcoin'] };
  if (isSegwit(s)) return { kind: 'address', address: s.toLowerCase(), chains: ['bitcoin'] };
  if (isStellar(s)) return { kind: 'address', address: s, chains: ['stellar'] };
  // Solana has no checksum: 32 bytes is all that can be verified.
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s) && base58Decode(s)?.length === 32) return { kind: 'address', address: s, chains: ['solana'] };
  return { kind: 'invalid', reason: 'This is not a complete address of a supported network: a character is wrong or missing.' };
}
