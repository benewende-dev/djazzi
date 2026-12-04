import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import type { ToolDef, ToolResult } from './media-mcp.js';
import { playtest, keyOf, type PlayReport, type PlayStep } from './game-playtest.js';
import { zipFolder } from './game-zip.js';
import { TEMPLATES, SLUG, createGame, gameFiles, listVersions, plain, restoreVersion, saveVersion } from './game-project.js';
import { ASSET_TYPES, downloadAsset, searchAssets, type AssetType, type Fetch } from './game-assets.js';

// The `djazzi-game` MCP server (mockup « Créer un jeu », 30/11/2026): what a
// game needs that the agent's file and shell tools cannot do well on their
// own. Start from a template that already plays well (game_new), keep every
// asked change as a version that can be reopened (game_version, game_versions,
// game_restore), fetch CC0 skies, textures and models (game_assets), play it
// headless and look (game_playtest), make its sound effects (game_sound,
// earshot), export it (game_export: a web zip, or Godot's exports), and put it
// on itch.io with the user's own key (game_publish_itch).
// Engines are pinned in the instance image (Dockerfile); none is downloaded
// at run time.

export const GODOT_VERSION = '4.7.2';
export const BUTLER_VERSION = '15.32.0';
export const EARSHOT_COMMIT = '7a7f7c5c70d4a763a1eca4b3666af7c77e313f97';
export const ITCH_KEY_FILE = path.join('config', 'itch.json');

export interface GameEngines { chromium: string; godot: string; butler: string; earshot: string }
export type Exec = (file: string, args: string[], opts: { cwd?: string; timeout: number; env?: NodeJS.ProcessEnv }) => Promise<{ stdout: string; stderr: string }>;
export interface GameDeps {
  workDir: string;
  engines: GameEngines;
  /** XDG_DATA_HOME holding godot/export_templates/<version>.stable (Dockerfile). */
  godotData?: string;
  /** The templates (game-templates/) and the pinned web engines copied into each new game (Dockerfile). */
  templatesDir?: string;
  vendorDir?: string;
  exec?: Exec;
  play?: typeof playtest;
  fetch?: Fetch;
}

const run = promisify(execFile);
const defaultExec: Exec = (file, args, opts) => run(file, args, { ...opts, killSignal: 'SIGKILL', maxBuffer: 4 * 1024 * 1024 });

/** Godot's export presets, by our target name: [preset platform, file name]. */
export const GODOT_TARGETS: Record<string, { platform: string; file: (name: string) => string; zip: boolean }> = {
  'godot-web': { platform: 'Web', file: () => 'index.html', zip: true },
  'godot-windows': { platform: 'Windows Desktop', file: (n) => `${n}.exe`, zip: true },
  'godot-linux': { platform: 'Linux', file: (n) => `${n}.x86_64`, zip: true },
  'godot-mac': { platform: 'macOS', file: (n) => `${n}.zip`, zip: false },
};

const FOLDER = { type: 'string', description: 'The game\'s folder from game_new: apps/<slug> for a web game, games/<slug> for Godot.' };

export const GAME_TOOLS: ToolDef[] = [
  { name: 'game_new', description: `Start a new game from a template that already plays well, then shape it to what the user asked. Templates: ${Object.entries(TEMPLATES).map(([k, t]) => `"${k}" ${t.label}`).join('; ')}. A web game becomes a Djazzi app (apps/<slug>, its files in dist/, engines in dist/vendor/, opens at once); a Godot game goes to games/<slug>. Both start a version history (0.1.0) with CHANGELOG.md.`, inputSchema: {
    type: 'object', required: ['template', 'slug', 'title'], properties: {
      template: { type: 'string', enum: Object.keys(TEMPLATES) },
      slug: { type: 'string', description: 'Folder name: lowercase letters, digits, single dashes (e.g. course-en-ville).' },
      title: { type: 'string', description: 'The game\'s title, as the player sees it.' },
      tagline: { type: 'string', description: 'One short line under the title.' },
    },
  } },
  { name: 'game_version', description: 'Save the game\'s current files as the next version, after a change the user asked for has been made and playtested. Bumps game.json (and the app manifest or project.godot), adds the note on top of CHANGELOG.md, and records it in the game\'s history. One version per asked change.', inputSchema: {
    type: 'object', required: ['folder', 'note'], properties: {
      folder: FOLDER,
      note: { type: 'string', description: 'What changed, in the user\'s language, one or two sentences (e.g. « Ajout de la pluie et d\'un deuxième niveau »).' },
      level: { type: 'string', enum: ['patch', 'minor', 'major'], description: 'patch: a fix or tuning; minor (default): a new feature, level or look; major: a new game direction.' },
    },
  } },
  { name: 'game_versions', description: 'List the game\'s versions, newest first: number, date and what changed.', inputSchema: { type: 'object', required: ['folder'], properties: { folder: FOLDER } } },
  { name: 'game_restore', description: 'Bring back the files of an earlier version, when the user wants to undo changes. Nothing is lost: unsaved edits are kept as a version first, and the restore itself becomes a new version on top.', inputSchema: {
    type: 'object', required: ['folder', 'version'], properties: { folder: FOLDER, version: { type: 'string', description: 'A version from game_versions, e.g. 0.3.0.' } },
  } },
  { name: 'game_assets', description: 'Real CC0 (public domain) assets from Poly Haven for a high-end look: HDR skies (hdris, light the whole scene), PBR textures (diffuse, normal, roughness, ao… for ground, walls, metal) and 3D models (glTF with their textures). action "search" lists matches; action "get" downloads one into the game (default <game files>/assets/<type>/<id>/) and credits it in CREDITS.md. Use 1k for the web and phones, 2k for desktop exports.', inputSchema: {
    type: 'object', required: ['action', 'type'], properties: {
      action: { type: 'string', enum: ['search', 'get'] },
      type: { type: 'string', enum: [...ASSET_TYPES] },
      query: { type: 'string', description: 'search: English words (e.g. "desert sunset", "rusty metal", "crate").' },
      id: { type: 'string', description: 'get: the id from search.' },
      folder: { type: 'string', description: 'get: the game\'s folder (apps/<slug> or games/<slug>).' },
      resolution: { type: 'string', enum: ['1k', '2k', '4k'], description: 'Default 1k.' },
    },
  } },
  { name: 'game_status', description: 'Which game engines this instance has (Chromium for playtests, Godot and its export templates, butler for itch.io, earshot for sound effects) and whether an itch.io key is saved.', inputSchema: { type: 'object', properties: {} } },
  { name: 'game_playtest', description: 'Play a web game headless before showing it: serves the folder on loopback, opens the entry page in Chromium, follows the key/tap scenario, and takes screenshots. Returns JavaScript errors, missing files, the screenshot paths and whether each one is blank. Fix every error and every blank screenshot, then play again. Never tell the user a game works without a clean playtest.', inputSchema: {
    type: 'object', required: ['folder'], properties: {
      folder: { type: 'string', description: 'Workspace folder holding the game (for a Djazzi app: apps/<slug>/dist).' },
      entry: { type: 'string', description: 'Page inside the folder; default index.html.' },
      seconds: { type: 'number', description: 'How long to play, 3 to 30; default 12. Software rendering makes a playtest last several times longer than this.' },
      steps: { type: 'array', description: 'What the player does: {at: seconds, key: "ArrowLeft"|"Space"|"Enter"|"a"…, hold: seconds} or {at, tap: [x, y]}.', items: { type: 'object' } },
      shots: { type: 'number', description: 'Screenshots spread over the play, 1 to 6; default 3.' },
      phone: { type: 'boolean', description: 'Play in a 390×844 touch screen instead of 1280×720.' },
    },
  } },
  { name: 'game_sound', description: 'Make one sound effect, an ambience or a short loop from words with earshot (catalogue of game, interface and everyday sounds, computed on the instance, nothing downloaded). One call per sound; ask in English, the thing first then feelings ("coin pickup, 8-bit", "a footstep on gravel", "rain on a tin roof, 30 seconds"). Free.', inputSchema: {
    type: 'object', required: ['want', 'out'], properties: {
      want: { type: 'string', description: 'The sound, in English.' },
      out: { type: 'string', description: 'Workspace path of the file to write, .ogg or .wav (e.g. apps/<slug>/dist/sounds/coin.ogg).' },
      takes: { type: 'number', description: 'Variations for a sound the player repeats (steps, hits), 1 to 6; written as name-1, name-2…' },
    },
  } },
  { name: 'game_export', description: 'Export a game to files the user can download or publish. target "web": zips a web game folder (index.html at its root) for itch.io or a download. "godot-web", "godot-windows", "godot-linux", "godot-mac": exports a Godot 4 project (project.godot) with the instance\'s Godot and templates, adding the export preset when missing, then zips it. Writes into exports/games/<name>/ and returns the paths.', inputSchema: {
    type: 'object', required: ['folder', 'target', 'name'], properties: {
      folder: { type: 'string', description: 'Workspace folder of the web game or the Godot project.' },
      target: { type: 'string', enum: ['web', ...Object.keys(GODOT_TARGETS)] },
      name: { type: 'string', description: 'The game\'s short name for the files, letters, digits and dashes (e.g. course-en-ville).' },
    },
  } },
  { name: 'game_itch_key', description: 'Save the user\'s itch.io API key (itch.io › Settings › API keys) on this instance, only when the user gives it for publishing. It stays in the instance, readable by nobody else; never repeat it in a message.', inputSchema: { type: 'object', required: ['key'], properties: { key: { type: 'string' } } } },
  { name: 'game_publish_itch', description: 'Upload an exported zip to the user\'s itch.io page with butler. Only after the user said yes to publishing this game, on that page. The page must already exist on itch.io (the user creates it once, as a draft or HTML game); the upload adds a version to it, it does not make the page public.', inputSchema: {
    type: 'object', required: ['zip', 'page', 'channel'], properties: {
      zip: { type: 'string', description: 'Workspace path of the zip from game_export.' },
      page: { type: 'string', description: 'user/game, as in https://user.itch.io/game.' },
      channel: { type: 'string', description: 'html5 for a web game, windows, linux or mac for the others.' },
    },
  } },
];

export function createGameTools(deps: GameDeps) {
  const exec = deps.exec ?? defaultExec;
  const play = deps.play ?? playtest;
  let busy = false;
  const reply = (message: string, data: Record<string, unknown>, error = false): ToolResult => ({ content: [{ type: 'text', text: message }], structuredContent: data, ...(error ? { isError: true } : {}) });
  const refuse = (code: string, message: string) => reply(message, { refused: { code, message } }, true);

  /** A path inside the workdir, real or to be created; null when it leaves it. */
  async function inside(rel: unknown, mustExist: boolean): Promise<string | null> {
    if (typeof rel !== 'string' || !rel.trim() || path.isAbsolute(rel)) return null;
    const root = await fs.realpath(deps.workDir);
    const full = path.resolve(root, rel);
    if (full !== root && !full.startsWith(root + path.sep)) return null;
    const existing = await fs.realpath(full).catch(() => null);
    if (mustExist) return existing && (existing === root || existing.startsWith(root + path.sep)) ? existing : null;
    let parent = path.dirname(full);
    while (!(await fs.stat(parent).catch(() => null))) parent = path.dirname(parent);
    const realParent = await fs.realpath(parent);
    return realParent === root || realParent.startsWith(root + path.sep) ? full : null;
  }
  /** A game folder made by game_new: apps/<slug> or games/<slug>, with its own history. */
  async function gameRootOf(rel: unknown): Promise<string | null> {
    const root = await inside(rel, true);
    if (!root) return null;
    const parts = (await relative(root)).split('/');
    if (parts.length !== 2 || !['apps', 'games'].includes(parts[0]) || !SLUG.test(parts[1])) return null;
    return (await has(path.join(root, '.git'))) && (await has(path.join(await gameFiles(root), 'game.json'))) ? root : null;
  }
  const relative = async (full: string) => path.relative(await fs.realpath(deps.workDir), full).split(path.sep).join('/');
  const has = async (file: string) => !!(await fs.stat(file).catch(() => null));
  const itchKey = async (): Promise<string | null> => {
    try { const v = JSON.parse(await fs.readFile(path.join(deps.workDir, ITCH_KEY_FILE), 'utf8')).key; return typeof v === 'string' && v ? v : null; } catch { return null; }
  };
  const version = async (file: string, args: string[]) => {
    try { const { stdout, stderr } = await exec(file, args, { timeout: 15_000 }); return (stdout || stderr).trim().split('\n')[0] || 'ready'; } catch { return null; }
  };

  async function run(name: string, args: Record<string, unknown>): Promise<ToolResult> {
    if (name === 'game_status') {
      const [chromium, godot, butler, earshot] = await Promise.all([
        version(deps.engines.chromium, ['--version']), version(deps.engines.godot, ['--version', '--headless']),
        version(deps.engines.butler, ['--version']), version(deps.engines.earshot, ['--help']),
      ]);
      const engines = { chromium, godot, butler, earshot: earshot ? 'ready' : null, itchKey: !!(await itchKey()) };
      const list = Object.entries(engines).map(([k, v]) => `${k}: ${v === null || v === false ? 'missing' : v === true ? 'saved' : v}`).join('; ');
      return reply(list, { engines });
    }

    if (name === 'game_itch_key') {
      const key = typeof args.key === 'string' ? args.key.trim() : '';
      if (!/^[A-Za-z0-9_-]{20,128}$/.test(key)) return refuse('invalid_key', 'This does not look like an itch.io API key. It is on itch.io › Settings › API keys.');
      const file = path.join(deps.workDir, ITCH_KEY_FILE);
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, JSON.stringify({ key }) + '\n', { mode: 0o600 });
      await fs.chmod(file, 0o600);
      return reply('The itch.io key is saved on this instance. Do not repeat it.', { saved: true });
    }

    if (busy) return refuse('game_busy', 'Another game job is running on this instance. Try again when it finishes.');
    busy = true;
    try {
      if (name === 'game_new') {
        const template = String(args.template);
        if (!TEMPLATES[template]) return refuse('invalid_template', `Choose a template: ${Object.keys(TEMPLATES).join(', ')}.`);
        const slug = typeof args.slug === 'string' ? args.slug.trim() : '';
        if (!SLUG.test(slug) || slug.length > 40) return refuse('invalid_slug', 'Give a folder name of lowercase letters, digits and single dashes, 40 characters at most.');
        const title = typeof args.title === 'string' ? plain(args.title, 60) : '';
        if (!title) return refuse('invalid_title', 'Give the game a title.');
        if (!deps.templatesDir || !deps.vendorDir) return refuse('templates_unavailable', 'The game templates are not installed on this instance.');
        try {
          const made = await createGame({ workDir: await fs.realpath(deps.workDir), templatesDir: deps.templatesDir, vendorDir: deps.vendorDir, exec, template, slug, title, tagline: typeof args.tagline === 'string' ? args.tagline : '' });
          const [folder, files] = await Promise.all([relative(made.root), relative(made.files)]);
          const web = TEMPLATES[template].kind === 'web';
          return reply([
            `Created ${folder} from ${template}, version ${made.version}.`,
            `Game files: ${files} (game.json holds the look and tuning).`,
            web ? `It is a Djazzi app: it opens at ${slug}.apps and reloads when dist/ changes.` : 'Export it with game_export (godot-web to play it in the browser).',
            'Shape it to the request, playtest, then game_version with what changed.',
          ].join('\n'), { game: { folder, files, template, version: made.version, kind: TEMPLATES[template].kind } });
        } catch (error) {
          const e = error as { code?: string; message?: string };
          if (e.code === 'EEXIST') return refuse('game_exists', `A game named ${slug} already exists. Pick another name, or change that one.`);
          return refuse('game_new_failed', `The game could not be created: ${e.message ?? String(error)}.`);
        }
      }

      if (name === 'game_version' || name === 'game_versions' || name === 'game_restore') {
        const root = await gameRootOf(args.folder);
        if (!root) return refuse('invalid_folder', 'Give the game\'s folder from game_new (apps/<slug> or games/<slug>).');
        try {
          if (name === 'game_versions') {
            const list = await listVersions(exec, root);
            return reply(list.map((v) => `${v.version} · ${v.date} · ${v.note}`).join('\n') || 'No version yet.', { versions: list });
          }
          if (name === 'game_version') {
            const note = typeof args.note === 'string' ? plain(args.note, 300) : '';
            if (!note) return refuse('invalid_note', 'Say in one sentence what changed.');
            const level = args.level === 'patch' || args.level === 'major' ? args.level : 'minor';
            const version = await saveVersion(exec, root, note, level);
            return reply(`Saved version ${version}: ${note}`, { version });
          }
          const wanted = typeof args.version === 'string' ? args.version.trim().replace(/^v/, '') : '';
          if (!/^\d+\.\d+\.\d+$/.test(wanted)) return refuse('invalid_version', 'Give a version from game_versions, like 0.3.0.');
          const version = await restoreVersion(exec, root, wanted);
          return reply(`The files of ${wanted} are back, saved as version ${version}. Later versions are still in the history.`, { version, restored: wanted });
        } catch (error) {
          const e = error as { stderr?: string; message?: string };
          return refuse('version_failed', `The game's history could not be changed: ${(e.stderr ?? e.message ?? '').trim().split('\n').pop()}.`);
        }
      }

      if (name === 'game_assets') {
        const type = ASSET_TYPES.includes(args.type as AssetType) ? (args.type as AssetType) : null;
        if (!type) return refuse('invalid_type', 'Choose hdris, textures or models.');
        const f = deps.fetch ?? (globalThis.fetch as unknown as Fetch);
        try {
          if (args.action === 'search') {
            const found = await searchAssets(f, type, typeof args.query === 'string' ? args.query.slice(0, 100) : '');
            return reply(found.map((a) => `${a.id} · ${a.name} · ${a.categories.join(', ')}`).join('\n') || 'Nothing found; try other English words.', { assets: found });
          }
          const root = await gameRootOf(args.folder);
          if (!root) return refuse('invalid_folder', 'Give the game\'s folder from game_new (apps/<slug> or games/<slug>).');
          const id = typeof args.id === 'string' ? args.id.trim() : '';
          const res = args.resolution === '2k' || args.resolution === '4k' ? args.resolution : '1k';
          const files = await gameFiles(root);
          const got = await downloadAsset(f, { type, id, res, dir: path.join(files, 'assets', type, id), creditsFile: path.join(root, 'CREDITS.md') });
          const rel = await Promise.all(got.files.map(relative));
          return reply([`Downloaded ${got.name} (${(got.bytes / 1048576).toFixed(1)} MB, CC0, credited in CREDITS.md):`, ...rel].join('\n'), { asset: { id, type, resolution: res, files: rel } });
        } catch (error) {
          return refuse('assets_failed', `Poly Haven: ${error instanceof Error ? error.message : String(error)}.`);
        }
      }

      if (name === 'game_playtest') {
        const root = await inside(args.folder, true);
        if (!root || !(await fs.stat(root)).isDirectory()) return refuse('invalid_folder', 'Choose the game\'s folder inside the workspace.');
        const entry = typeof args.entry === 'string' && args.entry.trim() ? args.entry.trim().replace(/^\/+/, '') : 'index.html';
        const entryFile = await inside(path.join(await relative(root), entry.split('?')[0]), true);
        if (!entryFile || !entryFile.startsWith(root + path.sep)) return refuse('no_entry', `There is no ${entry} in this folder.`);
        // 02/12/2026: 30 s at most, so the play fits in the playtest's time
        // budget (PLAY_BUDGET_MS, under the MCP client's 60 s) with room for
        // Chromium's start and the screenshots.
        const seconds = Math.min(30, Math.max(3, Number(args.seconds) || 12));
        const count = Math.min(6, Math.max(1, Math.round(Number(args.shots) || 3)));
        const steps: PlayStep[] = [];
        for (const raw of Array.isArray(args.steps) ? args.steps.slice(0, 200) : []) {
          const s = raw as { at?: unknown; key?: unknown; hold?: unknown; tap?: unknown };
          const at = Number(s.at);
          if (!Number.isFinite(at) || at < 0 || at > seconds) continue;
          if (typeof s.key === 'string' && keyOf(s.key)) steps.push({ at, key: s.key, hold: Number(s.hold) || undefined });
          else if (Array.isArray(s.tap) && s.tap.length === 2 && s.tap.every((n) => Number.isFinite(Number(n)))) steps.push({ at, tap: [Number(s.tap[0]), Number(s.tap[1])] });
        }
        const shotsAt = Array.from({ length: count }, (_, i) => Math.round(((i + 1) * seconds) / (count + 1) * 10) / 10);
        const shotsDir = path.join(deps.workDir, 'exports', 'playtests', path.basename(path.dirname(root)) + '-' + path.basename(root));
        await fs.rm(shotsDir, { recursive: true, force: true });
        await fs.mkdir(shotsDir, { recursive: true });
        const phone = args.phone === true;
        let report: PlayReport;
        try {
          report = await play({ chromium: deps.engines.chromium, root, entry, seconds, steps, shotsAt, shotsDir, width: phone ? 390 : 1280, height: phone ? 844 : 720, mobile: phone });
        } catch (error) {
          return refuse('playtest_failed', `The playtest could not run: ${error instanceof Error ? error.message : String(error)}.`);
        }
        const shots = await Promise.all(report.shots.map(async (s) => ({ ...s, file: await relative(s.file) })));
        const lines = [
          report.cut !== undefined
            ? `Stopped after ${report.cut} s, before the end of the play: this instance draws in software and was too slow to finish in time. This says nothing against the game. Play again with fewer seconds and fewer shots; the errors below are real.`
            : report.ok ? `Played ${seconds} s without an error.` : `Played ${seconds} s: problems to fix.`,
          ...report.errors.map((e) => `Error: ${e}`),
          ...report.missing.map((m) => `Missing file: ${m}`),
          ...shots.map((s) => `Screenshot at ${s.at} s: ${s.file}${s.blank ? ' — BLANK, nothing drawn' : ''}`),
          // A cut-short play never read the page: no claim about its canvas or drill.
          report.canvas || report.cut !== undefined ? '' : 'No <canvas> on the page.',
          // Headless Chromium draws in software: the figure compares versions of one game, it is not the player's frame rate.
          report.game ? `Game says: state ${String(report.game.state)}, ${String(report.game.fps ?? '?')} fps in software rendering, ${String(report.game.frames ?? '?')} frames.` : '',
          !report.drill ? (report.cut !== undefined ? '' : 'No drill (window.__game.drill): hits on enemies were not tried.')
            : report.drill.skipped ? `Drill skipped: the game was "${String(report.drill.skipped)}" at mid-play, so hits were not tried.`
            : report.drill.failed ? 'Drill failed: hitting an enemy throws (see the error).'
            : `Drill at ${seconds / 2} s: ${String(report.drill.hit ?? '?')} enemies hit, ${String(report.drill.killed ?? '?')} killed; the play went on after it.`,
        ].filter(Boolean);
        return reply(lines.join('\n'), { playtest: { ...report, shots } }, !report.ok);
      }

      if (name === 'game_sound') {
        const want = typeof args.want === 'string' ? args.want.trim() : '';
        if (!want || want.length > 300) return refuse('invalid_want', 'Describe the sound in a few English words.');
        const out = await inside(args.out, false);
        if (!out || !/\.(ogg|wav)$/i.test(out)) return refuse('invalid_out', 'Give a workspace path ending in .ogg or .wav.');
        await fs.mkdir(path.dirname(out), { recursive: true });
        const takes = Math.min(6, Math.max(1, Math.round(Number(args.takes) || 1)));
        const files = takes === 1 ? [out] : Array.from({ length: takes }, (_, i) => out.replace(/(\.\w+)$/, `-${i + 1}$1`));
        const said: string[] = [];
        try {
          for (const [i, file] of files.entries()) {
            const { stdout } = await exec(deps.engines.earshot, ['make', want, '-o', file, ...(takes > 1 ? ['--seed', String(i + 1)] : [])], { timeout: 120_000, env: { PATH: process.env.PATH, HOME: process.env.HOME, LANG: 'C.UTF-8', NUMBA_CACHE_DIR: path.join(deps.workDir, '.cache', 'numba') } });
            said.push(stdout.trim().split('\n').slice(0, 3).join(' '));
          }
        } catch (error) {
          const e = error as { code?: string; stderr?: string };
          return refuse(e.code === 'ENOENT' ? 'earshot_unavailable' : 'sound_failed', e.code === 'ENOENT' ? 'earshot is not installed on this instance.' : `earshot could not make it: ${(e.stderr ?? '').trim().split('\n').pop() ?? ''}`);
        }
        const rel = await Promise.all(files.map(relative));
        return reply([...said, ...rel.map((f) => `Saved: ${f}`)].join('\n'), { sound: { files: rel, earshot: said } });
      }

      if (name === 'game_export') {
        const root = await inside(args.folder, true);
        if (!root || root === (await fs.realpath(deps.workDir)) || !(await fs.stat(root)).isDirectory()) return refuse('invalid_folder', 'Choose the game\'s folder inside the workspace.');
        // The itch.io key lives in config/: a zip made for itch.io must never carry it.
        if (path.join(await fs.realpath(deps.workDir), ITCH_KEY_FILE).startsWith(root + path.sep)) return refuse('invalid_folder', 'This folder holds the instance\'s settings; export the game\'s own folder.');
        const slug = typeof args.name === 'string' && /^[a-z0-9][a-z0-9-]{0,62}$/.test(args.name) ? args.name : null;
        if (!slug) return refuse('invalid_name', 'Give a short name: lowercase letters, digits and dashes.');
        const target = String(args.target);
        const outDir = path.join(deps.workDir, 'exports', 'games', slug);
        await fs.mkdir(outDir, { recursive: true });
        if (target === 'web') {
          if (!(await has(path.join(root, 'index.html')))) return refuse('no_index', 'A web game needs index.html at the root of its folder.');
          const zip = path.join(outDir, `${slug}-web.zip`);
          const count = await zipFolder(root, zip);
          return reply(`Exported ${count} files: ${await relative(zip)}`, { export: { target, zip: await relative(zip), files: count } });
        }
        const spec = GODOT_TARGETS[target];
        if (!spec) return refuse('invalid_target', 'Unknown export target.');
        if (!(await has(path.join(root, 'project.godot')))) return refuse('not_godot', 'This folder has no project.godot.');
        const presetName = `Djazzi ${spec.platform}`;
        const presetsFile = path.join(root, 'export_presets.cfg');
        const presets = (await fs.readFile(presetsFile, 'utf8').catch(() => ''));
        if (!presets.includes(`name="${presetName}"`)) {
          const index = (presets.match(/^\[preset\.(\d+)\]$/gm) ?? []).length;
          await fs.writeFile(presetsFile, `${presets}${presets && !presets.endsWith('\n') ? '\n' : ''}${godotPreset(index, presetName, spec.platform, slug)}`);
        }
        const build = path.join(outDir, target);
        await fs.rm(build, { recursive: true, force: true });
        await fs.mkdir(build, { recursive: true });
        const file = path.join(build, spec.file(slug));
        // The templates live in the image (Dockerfile), found through XDG_DATA_HOME;
        // a project never opened in the editor must be imported before it exports.
        const env = { PATH: process.env.PATH, HOME: process.env.HOME, LANG: 'C.UTF-8', ...(deps.godotData ? { XDG_DATA_HOME: deps.godotData } : {}) };
        try {
          await exec(deps.engines.godot, ['--headless', '--path', root, '--import'], { cwd: root, timeout: 600_000, env });
          await exec(deps.engines.godot, ['--headless', '--path', root, '--export-release', presetName, file], { cwd: root, timeout: 600_000, env });
        } catch (error) {
          const e = error as { code?: string; stderr?: string; stdout?: string };
          if (e.code === 'ENOENT') return refuse('godot_unavailable', 'Godot is not installed on this instance.');
          const log = `${e.stdout ?? ''}\n${e.stderr ?? ''}`.split('\n').filter((l) => /error|fail/i.test(l)).slice(-8).join('\n');
          return refuse('godot_export_failed', `Godot could not export the game.\n${log}`);
        }
        if (!(await has(file))) return refuse('godot_export_failed', 'Godot finished without writing the game. Check the project for errors.');
        const zip = spec.zip ? path.join(outDir, `${slug}-${target.slice(6)}.zip`) : file;
        if (spec.zip) await zipFolder(build, zip);
        return reply(`Exported: ${await relative(zip)}`, { export: { target, zip: await relative(zip), godot: GODOT_VERSION } });
      }

      if (name === 'game_publish_itch') {
        const zip = await inside(args.zip, true);
        if (!zip || !/\.zip$/i.test(zip)) return refuse('invalid_zip', 'Give the zip made by game_export.');
        const page = typeof args.page === 'string' ? args.page.trim() : '';
        const channel = typeof args.channel === 'string' ? args.channel.trim() : '';
        if (!/^[a-z0-9_-]+\/[a-z0-9_-]+$/i.test(page)) return refuse('invalid_page', 'Give the page as user/game, as in https://user.itch.io/game.');
        if (!/^[a-z0-9_-]{1,40}$/i.test(channel)) return refuse('invalid_channel', 'Give a channel: html5, windows, linux or mac.');
        const key = await itchKey();
        if (!key) return refuse('no_itch_key', 'No itch.io key yet. Ask the user for one (itch.io › Settings › API keys), then game_itch_key.');
        try {
          const { stdout } = await exec(deps.engines.butler, ['push', zip, `${page}:${channel}`, '--if-changed'], {
            timeout: 600_000, env: { PATH: process.env.PATH, HOME: process.env.HOME, BUTLER_API_KEY: key, BUTLER_NO_TELEMETRY: '1' },
          });
          const [user, game] = page.split('/');
          const url = `https://${user}.itch.io/${game}`;
          return reply(`Uploaded to ${url} (${channel}).\n${stdout.trim().split('\n').slice(-2).join('\n')}`, { published: { url, channel } });
        } catch (error) {
          const e = error as { code?: string; stderr?: string };
          if (e.code === 'ENOENT') return refuse('butler_unavailable', 'butler is not installed on this instance.');
          const why = (e.stderr ?? '').split('\n').filter(Boolean).pop() ?? '';
          return refuse('itch_failed', `itch.io refused the upload: ${why.replaceAll(key, '•••')}. Check that the page exists and the key is valid.`);
        }
      }

      return refuse('unknown_tool', `Unknown tool ${name}.`);
    } finally {
      busy = false;
    }
  }

  return { tools: GAME_TOOLS, run };
}

/** One Godot 4 export preset, with the defaults the editor writes. */
export function godotPreset(index: number, name: string, platform: string, slug = 'game'): string {
  const web = platform === 'Web';
  // macOS refuses an export without a bundle id; signing stays off (no Apple certificate on the instance).
  const mac = platform === 'macOS' ? `application/bundle_identifier="com.djazzi.${slug.replace(/[^a-z0-9]/g, '')}"\ncodesign/codesign=0\nnotarization/notarization=0\n` : '';
  return `[preset.${index}]

name="${name}"
platform="${platform}"
runnable=true
dedicated_server=false
custom_features=""
export_filter="all_resources"
include_filter=""
exclude_filter=""
export_path=""

[preset.${index}.options]

${web ? 'variant/thread_support=false\nhtml/export_icon=true\nhtml/canvas_resize_policy=2\nhtml/focus_canvas_on_start=true\nprogressive_web_app/enabled=false\n' : 'binary_format/embed_pck=true\n'}${mac}`;
}
