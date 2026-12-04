import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

// Djazzi plays a web game before showing it (mockup « Créer un jeu »,
// 30/11/2026): the game's folder is served on loopback, the image's Chromium
// opens it headless through the DevTools protocol (Node 22's WebSocket, no
// dependency), presses the keys of a short scenario and takes pictures. The
// agent gets the errors, the pictures and whether they show anything.

export interface PlayStep { at: number; key?: string; hold?: number; tap?: [number, number] }
export interface PlayReport {
  ok: boolean;
  errors: string[];
  missing: string[];
  shots: Array<{ file: string; at: number; colors: number; blank: boolean }>;
  canvas: boolean;
  title: string;
  /** What the game itself says through `window.__game` (state, fps, frames…), when the templates' convention is followed. */
  game: Record<string, unknown> | null;
  /** What `window.__game.drill()` did at mid-play (hits every enemy, kills one), or null when the game has none. */
  drill: Record<string, unknown> | null;
  /** Seconds after which the playtest was stopped because its time budget ran out; what was seen until then is kept. */
  cut?: number;
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
  '.wasm': 'application/wasm', '.pck': 'application/octet-stream', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.txt': 'text/plain',
};

/** Serves one folder on 127.0.0.1, nothing above it; Godot's web export needs the two isolation headers. */
export async function serveFolder(root: string): Promise<{ url: string; close: () => Promise<void> }> {
  const base = await fs.realpath(root);
  const server = http.createServer(async (req, res) => {
    try {
      const rel = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
      let file = path.join(base, rel);
      if ((await fs.stat(file).catch(() => null))?.isDirectory()) file = path.join(file, 'index.html');
      const real = await fs.realpath(file);
      if (real !== base && !real.startsWith(base + path.sep)) throw new Error('outside');
      res.writeHead(200, {
        'content-type': TYPES[path.extname(real).toLowerCase()] ?? 'application/octet-stream',
        'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp', 'cache-control': 'no-store',
      });
      res.end(await fs.readFile(real));
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const { port } = server.address() as { port: number };
  return { url: `http://127.0.0.1:${port}/`, close: () => new Promise((ok) => server.close(() => ok())) };
}

type Cdp = { send: (method: string, params?: Record<string, unknown>, sessionId?: string) => Promise<any>; on: (fn: (m: { method: string; params: any }) => void) => void; close: () => void };

async function connect(wsUrl: string): Promise<Cdp> {
  const ws = new WebSocket(wsUrl);
  await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = () => ko(new Error('DevTools connection failed')); });
  let id = 0;
  const pending = new Map<number, { ok: (v: unknown) => void; ko: (e: Error) => void }>();
  const listeners: Array<(m: { method: string; params: any }) => void> = [];
  ws.onmessage = (event) => {
    const msg = JSON.parse(String(event.data));
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id)!; pending.delete(msg.id);
      msg.error ? p.ko(new Error(msg.error.message)) : p.ok(msg.result);
    } else if (msg.method) listeners.forEach((fn) => fn(msg));
  };
  return {
    // A flattened session's commands carry `sessionId` beside `params`, not inside them.
    send: (method, params = {}, sessionId) => new Promise((ok, ko) => { const n = ++id; pending.set(n, { ok, ko }); ws.send(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) })); }),
    on: (fn) => listeners.push(fn),
    close: () => ws.close(),
  };
}

const KEYS: Record<string, { key: string; code: string; keyCode: number }> = {
  ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 }, ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 },
  ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 }, ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
  Space: { key: ' ', code: 'Space', keyCode: 32 }, Enter: { key: 'Enter', code: 'Enter', keyCode: 13 }, Escape: { key: 'Escape', code: 'Escape', keyCode: 27 },
  Shift: { key: 'Shift', code: 'ShiftLeft', keyCode: 16 },
};
export function keyOf(name: string): { key: string; code: string; keyCode: number } | null {
  if (KEYS[name]) return KEYS[name];
  if (/^[a-zA-Z0-9]$/.test(name)) return { key: name.toLowerCase(), code: /\d/.test(name) ? `Digit${name}` : `Key${name.toUpperCase()}`, keyCode: name.toUpperCase().charCodeAt(0) };
  return null;
}

// 02/12/2026: an 8 s playtest kept Chromium's software GL (SwiftShader) on
// ~3 cores for 38 s (measured on a Mac, notes in the PR). An instance has one
// shared vCPU: rowboat-server starved for the whole playtest (`[Apps] main
// event-loop stalled` up to ~10 s), and the desktop's « Autoriser » went
// unanswered. Chromium and every process it starts run at the lowest
// priority, so the server keeps the CPU whenever it needs it; the game only
// plays slower. `nice` execs Chromium, so the pid stays Chromium's.
export function browserCommand(chromium: string, args: string[], platform: NodeJS.Platform = process.platform): [string, string[]] {
  return platform === 'linux' ? ['nice', ['-n', '19', chromium, ...args]] : [chromium, args];
}

const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

// 02/12/2026: on the founder's instance (image v38), two playtests out of
// five ended in « MCP error -32001: Request timed out ». The agent's MCP
// client gives up after 60 s (the SDK's DEFAULT_REQUEST_TIMEOUT_MSEC), and a
// playtest had no limit of its own: in software rendering, starting Chromium,
// loading the page and each screenshot take far longer than the scenario
// (8 s played took 38 s on a Mac). The agent got no report at all, and
// Chromium went on playing after the client had left. A playtest now stops
// at this budget and returns what it saw; the rest of the 60 s is for
// stopping Chromium (up to 5 s) and removing its profile.
export const PLAY_BUDGET_MS = 45_000;

/** The time budget ran out. */
class OutOfTime extends Error {}

/** Plays `entry` of `root` for `seconds`, following `steps`; pictures go to `shotsDir`. Stops at `budgetMs`. */
export async function playtest(opts: {
  chromium: string; root: string; entry: string; seconds: number; steps: PlayStep[]; shotsAt: number[];
  shotsDir: string; width: number; height: number; mobile: boolean; budgetMs?: number;
}): Promise<PlayReport> {
  const began = Date.now();
  const deadline = began + (opts.budgetMs ?? PLAY_BUDGET_MS);
  /** `work`, or OutOfTime once the deadline has passed. */
  const within = <T>(work: Promise<T>): Promise<T> => {
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<never>((_, ko) => { timer = setTimeout(() => ko(new OutOfTime()), Math.max(0, deadline - Date.now())); });
    return Promise.race([work, late]).finally(() => clearTimeout(timer));
  };
  const site = await serveFolder(opts.root);
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'djazzi-play-'));
  const [command, args] = browserCommand(opts.chromium, [
    '--headless=new', '--no-sandbox', '--disable-gpu-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio',
    '--autoplay-policy=no-user-gesture-required', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`,
    '--remote-debugging-port=0', `--window-size=${opts.width},${opts.height}`, 'about:blank',
  ]);
  const proc = spawn(command, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  const errors: string[] = [];
  const missing: string[] = [];
  const shots: PlayReport['shots'] = [];
  let drill: Record<string, unknown> | null = null;
  let browser: Cdp | undefined;
  const unique = (list: string[]) => [...new Set(list)].slice(0, 20).map((e) => e.slice(0, 400));
  try {
    const wsUrl = await within(new Promise<string>((ok, ko) => {
      let buf = '';
      const timer = setTimeout(() => ko(new Error('Chromium did not start')), 20_000);
      proc.stderr!.on('data', (chunk) => { buf += chunk; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(timer); ok(m[1]); } });
      proc.on('error', (e) => { clearTimeout(timer); ko(e); });
      proc.on('exit', () => { clearTimeout(timer); ko(new Error('Chromium exited')); });
    }));
    const cdp = browser = await within(connect(wsUrl));
    const { targetId } = await within(cdp.send('Target.createTarget', { url: 'about:blank' }));
    const { sessionId } = await within(cdp.send('Target.attachToTarget', { targetId, flatten: true }));
    const page = (method: string, params: Record<string, unknown> = {}) => within(cdp.send(method, params, sessionId));
    // Flattened sessions carry their events on the browser socket.
    cdp.on((m) => {
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description ?? m.params.exceptionDetails?.text ?? 'exception');
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a: any) => a.value ?? a.description ?? '').join(' '));
      // The browser asks for /favicon.ico on its own; a game without one is not missing a file.
      if (m.method === 'Network.responseReceived' && m.params.response.status >= 400 && new URL(m.params.response.url).pathname !== '/favicon.ico') missing.push(new URL(m.params.response.url).pathname);
      if (m.method === 'Network.loadingFailed' && !m.params.canceled) missing.push(m.params.errorText);
    });
    await page('Runtime.enable'); await page('Network.enable'); await page('Page.enable');
    await page('Emulation.setDeviceMetricsOverride', { width: opts.width, height: opts.height, deviceScaleFactor: 1, mobile: opts.mobile });
    if (opts.mobile) await page('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    // Only the path is encoded; the query stays as written, plus `autoplay=1`, which Djazzi's templates read to start without a click.
    const [entryPath, query = ''] = opts.entry.split('?', 2);
    const search = new URLSearchParams(query); if (!search.has('autoplay')) search.set('autoplay', '1');
    await page('Page.navigate', { url: `${site.url}${entryPath.split('/').map(encodeURIComponent).join('/')}?${search}` });
    const start = Date.now();
    const events = [
      // 02/12/2026: a scenario of key presses never hits anyone, and a game
      // that crashed on its first hit passed. At mid-play the game's own
      // drill (window.__game.drill, three-action's combat.js) hits through the
      // same code as a bullet; the errors it causes land in the report.
      { at: opts.seconds / 2, run: async () => {
        const { result, exceptionDetails } = await page('Runtime.evaluate', { returnByValue: true, expression: `typeof window.__game?.drill === 'function' ? window.__game.drill() : null` });
        if (exceptionDetails) { errors.push(exceptionDetails.exception?.description ?? exceptionDetails.text ?? 'drill failed'); drill = { failed: true }; }
        else if (result?.value) drill = result.value;
      } },
      ...opts.steps.map((s) => ({ at: s.at, run: async () => {
        if (s.tap) {
          const [x, y] = s.tap;
          await page('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
          await page('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
        }
        const k = s.key ? keyOf(s.key) : null;
        if (k) {
          const key = { key: k.key, code: k.code, windowsVirtualKeyCode: k.keyCode, nativeVirtualKeyCode: k.keyCode, text: k.key.length === 1 ? k.key : undefined };
          await page('Input.dispatchKeyEvent', { type: 'keyDown', ...key });
          await within(sleep(Math.min(3000, Math.max(30, (s.hold ?? 0.1) * 1000))));
          await page('Input.dispatchKeyEvent', { type: 'keyUp', ...key, text: undefined });
        }
      } })),
      ...opts.shotsAt.map((at, i) => ({ at, run: async () => {
        const { data } = await page('Page.captureScreenshot', { format: 'png' });
        const file = path.join(opts.shotsDir, `shot-${i + 1}.png`);
        await fs.writeFile(file, Buffer.from(data, 'base64'));
        // Count the colours in the page itself: a black or empty screen has one or two.
        const { result } = await page('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `new Promise(r => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d'); g.drawImage(i, 0, 0, 64, 64); const d = g.getImageData(0, 0, 64, 64).data, s = new Set(); for (let k = 0; k < d.length; k += 4) s.add((d[k] >> 4) << 8 | (d[k + 1] >> 4) << 4 | d[k + 2] >> 4); r(s.size); }; i.onerror = () => r(0); i.src = 'data:image/png;base64,${data}'; })` });
        const colors = Number(result?.value ?? 0);
        shots.push({ file, at, colors, blank: colors < 4 });
      } })),
    ].sort((a, b) => a.at - b.at);
    for (const event of events) {
      const wait = start + event.at * 1000 - Date.now();
      if (wait > 0) await within(sleep(wait));
      await event.run();
    }
    const rest = start + opts.seconds * 1000 - Date.now();
    if (rest > 0) await within(sleep(rest));
    const { result } = await page('Runtime.evaluate', { returnByValue: true, expression: `({ canvas: !!document.querySelector('canvas'), title: document.title, game: window.__game ? JSON.parse(JSON.stringify(window.__game)) : null })` });
    cdp.close();
    const report = { errors: unique(errors), missing: unique(missing), shots, canvas: !!result?.value?.canvas, title: String(result?.value?.title ?? ''), game: result?.value?.game ?? null, drill };
    // A game that reports `state: 'error'` failed to boot even when nothing was thrown.
    const failed = report.game?.state === 'error';
    return { ok: !failed && !report.errors.length && !report.missing.length && shots.every((s) => !s.blank), ...report };
  } catch (error) {
    if (!(error instanceof OutOfTime)) throw error;
    // Out of time: the errors, missing files and pictures seen so far still
    // tell the agent something; `cut` says the play was not finished.
    browser?.close();
    return { ok: false, errors: unique(errors), missing: unique(missing), shots, canvas: false, title: '', game: null, drill, cut: Math.round((Date.now() - began) / 1000) };
  } finally {
    // Chromium keeps writing its profile until it has exited: wait for it before removing the folder.
    const exited = proc.exitCode !== null ? Promise.resolve() : new Promise<void>((ok) => { proc.once('exit', () => ok()); setTimeout(ok, 5000); });
    proc.kill('SIGKILL');
    await exited;
    await site.close();
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
