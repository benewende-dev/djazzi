import process from 'node:process';
import { createMcpHandler, serveStdio } from './media-mcp.js';
import { createGameTools } from './game-mcp.js';

// Entry point rowboat-server spawns for the `djazzi-game` MCP server
// (seed.ts registers it, 30/11/2026). The engines' paths come from the
// instance image (Dockerfile) through main.ts: MCP stdio keeps a limited
// environment, so each one is passed explicitly. stdout is the protocol.

const env = process.env;
const gameRoot = env.DJAZZI_GAME_ROOT ?? '/opt/djazzi-game';
serveStdio(
  createMcpHandler(
    createGameTools({
      workDir: env.ROWBOAT_WORKDIR ?? '/data',
      engines: {
        chromium: env.DJAZZI_CHROMIUM ?? '/usr/bin/chromium',
        godot: env.DJAZZI_GODOT ?? `${gameRoot}/godot/godot`,
        butler: env.DJAZZI_BUTLER ?? `${gameRoot}/butler/butler`,
        earshot: env.DJAZZI_EARSHOT ?? `${gameRoot}/earshot/bin/earshot`,
      },
      godotData: `${gameRoot}/godot-data`,
      templatesDir: `${gameRoot}/templates`,
      vendorDir: `${gameRoot}/vendor`,
    }),
    { name: 'djazzi-game', version: '0.1.0' },
  ),
);
