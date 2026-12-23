import process from 'node:process';
import { createCryptoTools } from './crypto-mcp.js';
import { createMcpHandler, serveStdio } from './media-mcp.js';

// Entry point rowboat-server spawns for the `djazzi-crypto` MCP server
// (seed.ts registers it, 22/12/2026). It holds no key of any kind.

serveStdio(
  createMcpHandler(
    createCryptoTools({
      workDir: process.env.ROWBOAT_WORKDIR ?? '/data',
      fetch: globalThis.fetch,
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      now: Date.now,
    }),
    { name: 'djazzi-crypto', version: '0.0.1' },
  ),
);
