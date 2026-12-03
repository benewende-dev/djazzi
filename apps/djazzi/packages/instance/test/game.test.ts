import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createGameTools, godotPreset, type Exec } from '../src/game-mcp.js';
import { ANIME_ADDONS, bump, plain, THREE_ADDONS, TEMPLATES } from '../src/game-project.js';
import { pickFiles } from '../src/game-assets.js';
import { browserCommand, keyOf, playtest, type PlayReport } from '../src/game-playtest.js';
import { listFiles, zipFolder } from '../src/game-zip.js';

// The game tools (30/11/2026) with real git and the real templates; the
// engines are faked: the playtest itself is checked by hand against Chromium.

const templatesDir = fileURLToPath(new URL('../game-templates', import.meta.url));
let workDir: string;
let vendorDir: string;

beforeEach(async () => {
  workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'djazzi-game-'));
  vendorDir = path.join(workDir, '..', `${path.basename(workDir)}-vendor`);
  // A vendor folder shaped like the image's, with one-line files.
  for (const f of ['three/three.module.js', 'three/three.core.js', ...[...THREE_ADDONS, ...ANIME_ADDONS].map((a) => `three/addons/${a}`), 'postprocessing/index.js', 'rapier/rapier.mjs', 'phaser/phaser.min.js', 'characters/soldier.glb', 'textures/sand_01/diffuse.jpg']) {
    await fs.mkdir(path.dirname(path.join(vendorDir, f)), { recursive: true });
    await fs.writeFile(path.join(vendorDir, f), `// ${f}\n`);
  }
});
afterEach(async () => {
  await fs.rm(workDir, { recursive: true, force: true });
  await fs.rm(vendorDir, { recursive: true, force: true });
});

const tools = (extra: Partial<Parameters<typeof createGameTools>[0]> = {}) => createGameTools({
  workDir, templatesDir, vendorDir, engines: { chromium: 'chromium', godot: 'godot', butler: 'butler', earshot: 'earshot' }, ...extra,
});
const text = (r: { content: Array<{ text: string }> }) => r.content[0].text;

describe('game_new and versions', () => {
  it('makes a Djazzi app from a web template, with its engines and a first version', async () => {
    const t = tools();
    const r = await t.run('game_new', { template: 'three-action', slug: 'front-est', title: 'Front "Est"', tagline: 'Tenez la colline' });
    expect(r.isError).toBeUndefined();
    const root = path.join(workDir, 'apps', 'front-est');
    const manifest = JSON.parse(await fs.readFile(path.join(root, 'rowboat-app.json'), 'utf8'));
    expect(manifest).toMatchObject({ schemaVersion: 1, name: 'front-est', version: '0.1.0', capabilities: [] });
    const html = await fs.readFile(path.join(root, 'dist', 'index.html'), 'utf8');
    expect(html).toContain('<title>Front Est</title>'); // quotes cannot break out of the page or JSON
    expect(html).not.toContain('{{');
    expect(JSON.parse(await fs.readFile(path.join(root, 'dist', 'game.json'), 'utf8')).title).toBe('Front Est');
    await fs.access(path.join(root, 'dist', 'vendor', 'three', 'addons', 'objects', 'Sky.js'));
    await fs.access(path.join(root, 'dist', 'vendor', 'rapier', 'rapier.mjs'));
    await fs.access(path.join(root, 'dist', 'vendor', 'characters', 'soldier.glb'));
    await fs.access(path.join(root, 'dist', 'vendor', 'textures', 'sand_01', 'diffuse.jpg'));
    expect(await fs.readFile(path.join(root, 'CREDITS.md'), 'utf8')).toContain('Quaternius');
    expect(await fs.readFile(path.join(root, 'CHANGELOG.md'), 'utf8')).toContain('## 0.1.0');
    expect(text(await t.run('game_versions', { folder: 'apps/front-est' }))).toMatch(/^0\.1\.0 · \d{4}-\d\d-\d\d · Créé depuis le gabarit three-action$/);
  });

  it('gives an anime game every three.js add-on its code imports', async () => {
    const t = tools();
    expect((await t.run('game_new', { template: 'three-anime', slug: 'pluie', title: 'Pluie', tagline: 'Cinq chatons' })).isError).toBeUndefined();
    const dist = path.join(workDir, 'apps', 'pluie', 'dist');
    const src = path.join(dist, 'src');
    const wanted = new Set<string>();
    for (const f of await fs.readdir(src)) {
      if (!f.endsWith('.js')) continue;
      for (const m of (await fs.readFile(path.join(src, f), 'utf8')).matchAll(/from 'three\/addons\/([^']+)'/g)) wanted.add(m[1]);
    }
    expect(wanted.size).toBeGreaterThan(0);
    for (const a of wanted) await fs.access(path.join(dist, 'vendor', 'three', 'addons', a));
    expect(JSON.parse(await fs.readFile(path.join(dist, 'game.json'), 'utf8'))).toMatchObject({ title: 'Pluie', template: 'three-anime', rules: { kittens: 5 } });
  });

  it('refuses a taken name, a bad slug and an unknown template', async () => {
    const t = tools();
    await t.run('game_new', { template: 'phaser-adventure', slug: 'saut', title: 'Saut' });
    expect((await t.run('game_new', { template: 'phaser-adventure', slug: 'saut', title: 'Saut' })).structuredContent).toMatchObject({ refused: { code: 'game_exists' } });
    expect((await t.run('game_new', { template: 'phaser-adventure', slug: '../x', title: 'X' })).structuredContent).toMatchObject({ refused: { code: 'invalid_slug' } });
    expect((await t.run('game_new', { template: 'doom', slug: 'x', title: 'X' })).structuredContent).toMatchObject({ refused: { code: 'invalid_template' } });
  });

  it('versions each change and restores an old one without losing the later ones', async () => {
    const t = tools();
    await t.run('game_new', { template: 'phaser-adventure', slug: 'grotte', title: 'La grotte' });
    const dist = path.join(workDir, 'apps', 'grotte', 'dist');
    await fs.writeFile(path.join(dist, 'src', 'boss.js'), 'export const boss = 1;\n');
    const v2 = await t.run('game_version', { folder: 'apps/grotte', note: 'Ajout du boss' });
    expect(v2.structuredContent).toEqual({ version: '0.2.0' });
    await fs.writeFile(path.join(dist, 'src', 'levels.js'), 'export const LEVELS = [];\n');
    await t.run('game_version', { folder: 'apps/grotte', note: 'Niveaux vidés', level: 'patch' });
    // An edit not yet saved is kept before going back.
    await fs.writeFile(path.join(dist, 'src', 'rain.js'), 'export const rain = 1;\n');
    const back = await t.run('game_restore', { folder: 'apps/grotte', version: '0.1.0' });
    expect(back.isError).toBeUndefined();
    expect(back.structuredContent).toEqual({ version: '0.3.0', restored: '0.1.0' });
    await expect(fs.access(path.join(dist, 'src', 'boss.js'))).rejects.toThrow();
    await expect(fs.access(path.join(dist, 'src', 'rain.js'))).rejects.toThrow();
    expect(await fs.readFile(path.join(dist, 'src', 'levels.js'), 'utf8')).toContain('Les collines');
    expect(JSON.parse(await fs.readFile(path.join(dist, 'game.json'), 'utf8')).version).toBe('0.3.0');
    const log = await fs.readFile(path.join(workDir, 'apps', 'grotte', 'CHANGELOG.md'), 'utf8');
    expect(log.indexOf('## 0.3.0')).toBeLessThan(log.indexOf('## 0.2.1'));
    expect(log).toContain('Retour à la version 0.1.0');
    const versions = (await t.run('game_versions', { folder: 'apps/grotte' })).structuredContent as { versions: Array<{ version: string }> };
    expect(versions.versions.map((v) => v.version)).toEqual(['0.3.0', '0.2.2', '0.2.1', '0.2.0', '0.1.0']);
    // And forward again: the boss is still in the history.
    await t.run('game_restore', { folder: 'apps/grotte', version: '0.2.0' });
    await fs.access(path.join(dist, 'src', 'boss.js'));
  });

  it('only versions folders made by game_new', async () => {
    const t = tools();
    await fs.mkdir(path.join(workDir, 'apps', 'other', 'dist'), { recursive: true });
    expect((await t.run('game_version', { folder: 'apps/other', note: 'x' })).structuredContent).toMatchObject({ refused: { code: 'invalid_folder' } });
    expect((await t.run('game_versions', { folder: '../..' })).structuredContent).toMatchObject({ refused: { code: 'invalid_folder' } });
  });

  it('makes a Godot game outside the apps, with the title in project.godot', async () => {
    const t = tools();
    const r = await t.run('game_new', { template: 'godot-adventure', slug: 'ile', title: 'L’île', tagline: 'Cinq reliques' });
    expect(r.structuredContent).toMatchObject({ game: { folder: 'games/ile', kind: 'godot' } });
    const project = await fs.readFile(path.join(workDir, 'games', 'ile', 'project.godot'), 'utf8');
    expect(project).toContain('config/name="L’île"');
    await t.run('game_version', { folder: 'games/ile', note: 'Brume plus dense' });
    expect(await fs.readFile(path.join(workDir, 'games', 'ile', 'project.godot'), 'utf8')).toContain('config/version="0.2.0"');
  });

  it('bumps and cleans as documented', () => {
    expect(bump('0.4.2', 'patch')).toBe('0.4.3');
    expect(bump('0.4.2', 'minor')).toBe('0.5.0');
    expect(bump('0.4.2', 'major')).toBe('1.0.0');
    expect(plain('a "b"\n{{c}}\\', 99)).toBe('a b c');
    expect(Object.keys(TEMPLATES)).toEqual(['three-action', 'three-anime', 'phaser-adventure', 'godot-adventure']);
  });
});

describe('game_assets', () => {
  const files = {
    hdri: { '1k': { hdr: { url: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/sky_1k.hdr' } } },
    Diffuse: { '1k': { jpg: { url: 'https://dl.polyhaven.org/a/rock_diff_1k.jpg' } } },
    nor_gl: { '1k': { jpg: { url: 'https://dl.polyhaven.org/a/rock_nor_gl_1k.jpg' } } },
    gltf: { '1k': { gltf: { url: 'https://dl.polyhaven.org/m/crate_1k.gltf', include: { 'textures/crate_diff_1k.jpg': { url: 'https://dl.polyhaven.org/m/crate_diff_1k.jpg' } } } } },
  };
  it('picks the files of each kind of asset', () => {
    expect(pickFiles('hdris', files, '1k')).toEqual([['sky_1k.hdr', files.hdri['1k'].hdr.url]]);
    expect(pickFiles('textures', files, '1k').map(([n]) => n)).toEqual(['diffuse.jpg', 'normal.jpg']);
    expect(pickFiles('models', files, '1k').map(([n]) => n)).toEqual(['crate_1k.gltf', 'textures/crate_diff_1k.jpg']);
    expect(pickFiles('hdris', files, '4k')).toEqual([]);
  });

  it('downloads into the game and credits it once', async () => {
    const asked: string[] = [];
    const fake = async (url: string) => {
      asked.push(url);
      const body = url.includes('/info/') ? { name: 'Wooden Crate 01', authors: { 'A. Author': 'All' } } : url.includes('/files/') ? files : null;
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => body, arrayBuffer: async () => new TextEncoder().encode('data').buffer };
    };
    const t = tools({ fetch: fake });
    await t.run('game_new', { template: 'phaser-adventure', slug: 'caisse', title: 'Caisse' });
    const r = await t.run('game_assets', { action: 'get', type: 'models', id: 'wooden_crate_01', folder: 'apps/caisse' });
    expect(r.isError).toBeUndefined();
    await fs.access(path.join(workDir, 'apps', 'caisse', 'dist', 'assets', 'models', 'wooden_crate_01', 'textures', 'crate_diff_1k.jpg'));
    await t.run('game_assets', { action: 'get', type: 'models', id: 'wooden_crate_01', folder: 'apps/caisse' });
    const credits = await fs.readFile(path.join(workDir, 'apps', 'caisse', 'CREDITS.md'), 'utf8');
    expect(credits.match(/polyhaven\.com\/a\/wooden_crate_01/g)).toHaveLength(1);
    expect(credits).toContain('A. Author');
    expect(asked.every((u) => /^https:\/\/(api\.polyhaven\.com|dl\.polyhaven\.org)\//.test(u))).toBe(true);
  });

  it('refuses a file from another host', async () => {
    const evil = { hdri: { '1k': { hdr: { url: 'https://evil.example/x.hdr' } } } };
    const fake = async (url: string) => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => (url.includes('/files/') ? evil : { name: 'x' }), arrayBuffer: async () => new ArrayBuffer(1) });
    const t = tools({ fetch: fake });
    await t.run('game_new', { template: 'phaser-adventure', slug: 'ciel', title: 'Ciel' });
    const r = await t.run('game_assets', { action: 'get', type: 'hdris', id: 'x', folder: 'apps/ciel' });
    expect(r.structuredContent).toMatchObject({ refused: { code: 'assets_failed' } });
  });
});

describe('export, keys and zip', () => {
  it('adds the Godot preset, imports, then exports with the templates folder', async () => {
    const calls: Array<{ args: string[]; env?: NodeJS.ProcessEnv }> = [];
    const exec: Exec = async (file, args, opts) => {
      calls.push({ args, env: opts.env });
      if (file === 'godot' && args.includes('--export-release')) await fs.writeFile(args[args.length - 1], 'exe');
      return { stdout: '', stderr: '' };
    };
    const t = tools({ exec, godotData: '/opt/djazzi-game/godot-data' });
    await t.run('game_new', { template: 'godot-adventure', slug: 'ile', title: 'Île' });
    const r = await t.run('game_export', { folder: 'games/ile', target: 'godot-windows', name: 'ile' });
    expect(r.isError).toBeUndefined();
    const godot = calls.filter((c) => c.args.includes('--headless'));
    expect(godot.map((c) => c.args.find((a) => a.startsWith('--import') || a.startsWith('--export')))).toEqual(['--import', '--export-release']);
    expect(godot[1].env?.XDG_DATA_HOME).toBe('/opt/djazzi-game/godot-data');
    expect(await fs.readFile(path.join(workDir, 'games', 'ile', 'export_presets.cfg'), 'utf8')).toContain('name="Djazzi Windows Desktop"');
    await fs.access(path.join(workDir, 'exports', 'games', 'ile', 'ile-windows.zip'));
  });

  it('writes a macOS preset Godot accepts without a certificate', () => {
    const mac = godotPreset(0, 'Djazzi macOS', 'macOS', 'mon-jeu');
    expect(mac).toContain('application/bundle_identifier="com.djazzi.monjeu"');
    expect(mac).toContain('codesign/codesign=0');
  });

  it('keeps the itch.io key private and never echoes it', async () => {
    const t = tools();
    expect((await t.run('game_itch_key', { key: 'short' })).structuredContent).toMatchObject({ refused: { code: 'invalid_key' } });
    const key = 'a'.repeat(40);
    expect(text(await t.run('game_itch_key', { key }))).not.toContain(key);
    expect((await fs.stat(path.join(workDir, 'config', 'itch.json'))).mode & 0o777).toBe(0o600);
    // A zip for itch.io never carries the key: the folder that holds it cannot be exported.
    await fs.writeFile(path.join(workDir, 'config', 'index.html'), '<canvas></canvas>');
    expect((await t.run('game_export', { folder: 'config', target: 'web', name: 'cles' })).structuredContent).toMatchObject({ refused: { code: 'invalid_folder' } });
  });

  it('zips a folder that unzips to the same files', async () => {
    const dir = path.join(workDir, 'site');
    await fs.mkdir(path.join(dir, 'src'), { recursive: true });
    await fs.writeFile(path.join(dir, 'index.html'), '<!doctype html>été');
    await fs.writeFile(path.join(dir, 'src', 'a.js'), 'x'.repeat(5000));
    await fs.writeFile(path.join(dir, '.secret'), 'no');
    expect((await listFiles(dir)).sort()).toEqual(['index.html', 'src/a.js']);
    const zip = path.join(workDir, 'site.zip');
    expect(await zipFolder(dir, zip)).toBe(2);
    // Read the central directory back and inflate each entry.
    const buf = await fs.readFile(zip);
    const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    let at = buf.readUInt32LE(end + 16);
    const out: Record<string, string> = {};
    for (let i = 0; i < buf.readUInt16LE(end + 10); i++) {
      const nameLen = buf.readUInt16LE(at + 28), extra = buf.readUInt16LE(at + 30), comment = buf.readUInt16LE(at + 32);
      const name = buf.subarray(at + 46, at + 46 + nameLen).toString('utf8');
      const local = buf.readUInt32LE(at + 42), size = buf.readUInt32LE(at + 20), method = buf.readUInt16LE(at + 10);
      const data = buf.subarray(local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28)).subarray(0, size);
      out[name] = (method === 8 ? zlib.inflateRawSync(data) : data).toString('utf8');
      at += 46 + nameLen + extra + comment;
    }
    expect(out).toEqual({ 'index.html': '<!doctype html>été', 'src/a.js': 'x'.repeat(5000) });
  });

  it('maps scenario keys to physical keys', () => {
    expect(keyOf('a')).toEqual({ key: 'a', code: 'KeyA', keyCode: 65 });
    expect(keyOf('Space')?.code).toBe('Space');
    expect(keyOf('F13')).toBeNull();
  });
});

describe('browserCommand', () => {
  // 02/12/2026: Chromium's software GL starved rowboat-server on the instance's single vCPU.
  it('runs Chromium at the lowest priority on the instance (Linux)', () => {
    expect(browserCommand('/usr/bin/chromium', ['--headless=new'], 'linux')).toEqual(['nice', ['-n', '19', '/usr/bin/chromium', '--headless=new']]);
  });
  it('runs it as is elsewhere', () => {
    expect(browserCommand('/Applications/Chromium', ['--headless=new'], 'darwin')).toEqual(['/Applications/Chromium', ['--headless=new']]);
  });
});

describe('a playtest that runs out of time', () => {
  // 02/12/2026: on the instance, two playtests ended in « MCP error -32001:
  // Request timed out »: the agent got nothing, and Chromium played on.
  it('stops at its budget, stops Chromium and keeps what it saw', async () => {
    // A « Chromium » that never says it is listening, like one too slow to start.
    const fake = path.join(workDir, 'slow-chromium.sh');
    await fs.writeFile(fake, '#!/bin/sh\necho $$ > "$(dirname "$0")/pid"\nexec sleep 30\n', { mode: 0o755 });
    const root = path.join(workDir, 'game');
    await fs.mkdir(root);
    await fs.writeFile(path.join(root, 'index.html'), '<canvas></canvas>');
    const began = Date.now();
    const report = await playtest({ chromium: fake, root, entry: 'index.html', seconds: 12, steps: [], shotsAt: [6], shotsDir: workDir, width: 1280, height: 720, mobile: false, budgetMs: 1_500 });
    expect(Date.now() - began).toBeLessThan(8_000);
    expect(report).toMatchObject({ ok: false, cut: expect.any(Number), errors: [], missing: [], shots: [] });
    const pid = Number(await fs.readFile(path.join(workDir, 'pid'), 'utf8'));
    expect(() => process.kill(pid, 0)).toThrow();
  });

  it('tells the agent the play was cut, without blaming the game', async () => {
    const dist = path.join(workDir, 'apps', 'jeu', 'dist');
    await fs.mkdir(dist, { recursive: true });
    await fs.writeFile(path.join(dist, 'index.html'), '<canvas></canvas>');
    let asked = 0;
    const cut: PlayReport = { ok: false, errors: [], missing: [], shots: [], canvas: false, title: '', game: null, drill: null, cut: 45 };
    const game = tools({ play: async (o) => { asked = o.seconds; return cut; } });
    const result = await game.run('game_playtest', { folder: 'apps/jeu/dist', seconds: 60 });
    expect(asked).toBe(30);
    expect(text(result)).toMatch(/^Stopped after 45 s/);
    expect(text(result)).not.toMatch(/No <canvas>|No drill/);
  });
});
