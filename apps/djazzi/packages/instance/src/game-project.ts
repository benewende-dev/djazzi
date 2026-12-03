import fs from 'node:fs/promises';
import path from 'node:path';
import type { Exec } from './game-mcp.js';

// A game is made in turns (« créer, peaufiner, améliorer au fur et à mesure »,
// 30/11/2026): it starts from a template that already plays well, and every
// change the user asks for becomes a numbered version in the game's own git
// history, with one line in CHANGELOG.md. Going back to a version never
// deletes the later ones: it adds a new version with the old files.

export interface Template {
  /** Where the game's files go: a Djazzi app (web, opens at <slug>.apps…) or a Godot project. */
  kind: 'web' | 'godot';
  label: string;
  /** Vendor folders copied from the image into dist/vendor/ (web only). */
  vendor: string[];
  /** CREDITS.md of a new game, for the CC0 assets its vendor brings. */
  credits?: string;
  /** three.js add-ons this template imports, on top of THREE_ADDONS. */
  addons?: string[];
}

// 30/11/2026, step 1 of « jeux haut de gamme »: the 3D action template ships
// with animated soldiers (Quaternius' Universal Animation Library) and two
// photographed surfaces (Poly Haven). Both are CC0; we credit them anyway.
const ACTION_CREDITS = `# Crédits

Ressources CC0 (domaine public), citées par courtoisie.

- Soldats : mannequin et animations de la Universal Animation Library, par Quaternius — https://quaternius.com/packs/universalanimationlibrary.html
- Béton des murs : Concrete Wall 008, Poly Haven — https://polyhaven.com/a/concrete_wall_008
- Sable du sol : Sand 01, Poly Haven — https://polyhaven.com/a/sand_01
`;

/** The add-ons three-anime imports, with the files they import in turn. */
export const ANIME_ADDONS = [
  'objects/Reflector.js',
  'postprocessing/EffectComposer.js', 'postprocessing/RenderPass.js', 'postprocessing/UnrealBloomPass.js', 'postprocessing/BokehPass.js', 'postprocessing/OutputPass.js',
  'postprocessing/ShaderPass.js', 'postprocessing/MaskPass.js', 'postprocessing/Pass.js',
  'shaders/CopyShader.js', 'shaders/LuminosityHighPassShader.js', 'shaders/BokehShader.js', 'shaders/OutputShader.js',
];

export const TEMPLATES: Record<string, Template> = {
  'three-action': { kind: 'web', label: '3D action (three.js, Rapier physics, post-processing)', vendor: ['three', 'postprocessing', 'rapier', 'characters', 'textures'], credits: ACTION_CREDITS },
  // 03/12/2026: the anime-style street (mock-up « Rue sous la pluie » validated
  // by the founder): toon shading, ink outlines, wet reflective ground, rain,
  // grass, bloom and depth of field, all from three.js and its add-ons.
  'three-anime': { kind: 'web', label: '3D anime-style exploration (three.js, toon shading, rain, reflections)', vendor: ['three'], addons: ANIME_ADDONS },
  'phaser-adventure': { kind: 'web', label: '2D adventure / platformer (Phaser)', vendor: ['phaser'] },
  'godot-adventure': { kind: 'godot', label: '3D adventure (Godot 4, exports to web, Windows, Linux, macOS)', vendor: [] },
};

/** three.js add-ons a new game gets; the others stay in the image, copied on demand. */
export const THREE_ADDONS = ['objects/Sky.js', 'objects/Water.js', 'loaders/GLTFLoader.js', 'loaders/HDRLoader.js', 'utils/BufferGeometryUtils.js', 'utils/SkeletonUtils.js'];

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const GIT_ID = ['-c', 'user.name=Djazzi', '-c', 'user.email=jeux@djazzi.invalid', '-c', 'commit.gpgsign=false', '-c', 'init.defaultBranch=main'];

export function gameRoot(workDir: string, kind: Template['kind'], slug: string): string {
  return kind === 'web' ? path.join(workDir, 'apps', slug) : path.join(workDir, 'games', slug);
}

/** The folder whose files are the game (dist/ for an app, the project for Godot). */
export async function gameFiles(root: string): Promise<string> {
  return (await fs.stat(path.join(root, 'dist', 'game.json')).catch(() => null)) ? path.join(root, 'dist') : root;
}

async function copyDir(from: string, to: string): Promise<void> {
  await fs.mkdir(to, { recursive: true });
  for (const entry of await fs.readdir(from, { withFileTypes: true })) {
    const a = path.join(from, entry.name), b = path.join(to, entry.name);
    if (entry.isDirectory()) await copyDir(a, b);
    else if (entry.isFile()) await fs.copyFile(a, b);
  }
}

async function fill(dir: string, values: Record<string, string>): Promise<void> {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) { if (entry.name !== 'vendor') await fill(file, values); continue; }
    if (!/\.(html|json|godot|md|gd|tscn|js|cfg)$/.test(entry.name)) continue;
    let text = await fs.readFile(file, 'utf8');
    if (!text.includes('{{')) continue;
    for (const [k, v] of Object.entries(values)) text = text.split(`{{${k}}}`).join(v);
    await fs.writeFile(file, text);
  }
}

/** Escapes a value for JSON and GDScript/INI strings alike: no quote, backslash or line break survives. */
export function plain(value: string, max: number): string {
  return value.replace(/[\\"\n\r\t{}]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

export async function createGame(opts: {
  workDir: string; templatesDir: string; vendorDir: string; exec: Exec;
  template: string; slug: string; title: string; tagline: string; now?: Date;
}): Promise<{ root: string; files: string; version: string }> {
  const tpl = TEMPLATES[opts.template];
  if (!tpl) throw new Error(`unknown template ${opts.template}`);
  const root = gameRoot(opts.workDir, tpl.kind, opts.slug);
  if (await fs.stat(root).catch(() => null)) throw Object.assign(new Error('exists'), { code: 'EEXIST' });
  const files = tpl.kind === 'web' ? path.join(root, 'dist') : root;
  await copyDir(path.join(opts.templatesDir, opts.template), files);
  for (const v of tpl.vendor) {
    if (v === 'three') {
      const src = path.join(opts.vendorDir, 'three');
      await fs.mkdir(path.join(files, 'vendor', 'three'), { recursive: true });
      for (const f of ['three.module.js', 'three.core.js']) await fs.copyFile(path.join(src, f), path.join(files, 'vendor', 'three', f));
      for (const addon of new Set([...THREE_ADDONS, ...(tpl.addons ?? [])])) {
        await fs.mkdir(path.dirname(path.join(files, 'vendor', 'three', 'addons', addon)), { recursive: true });
        await fs.copyFile(path.join(src, 'addons', addon), path.join(files, 'vendor', 'three', 'addons', addon));
      }
    } else await copyDir(path.join(opts.vendorDir, v), path.join(files, 'vendor', v));
  }
  const title = plain(opts.title, 60), tagline = plain(opts.tagline, 120);
  await fill(files, { TITLE: title, TAGLINE: tagline });
  if (tpl.credits) await fs.writeFile(path.join(root, 'CREDITS.md'), tpl.credits);
  if (tpl.kind === 'web') {
    await fs.writeFile(path.join(root, 'rowboat-app.json'), JSON.stringify({ schemaVersion: 1, name: opts.slug, version: '0.1.0', description: tagline || title, capabilities: [] }, null, 2) + '\n');
  }
  const day = (opts.now ?? new Date()).toISOString().slice(0, 10);
  await fs.writeFile(path.join(root, 'CHANGELOG.md'), `# ${title}\n\nChaque version est une étape demandée. On peut revenir à n'importe laquelle.\n\n## 0.1.0 · ${day}\n\nCréé depuis le gabarit « ${opts.template} ».\n`);
  await fs.writeFile(path.join(root, '.gitignore'), tpl.kind === 'godot' ? '.godot/\n*.import\nexport_presets.cfg\n' : '');
  await git(opts.exec, root, ['init', '-q']);
  await commit(opts.exec, root, '0.1.0', `Créé depuis le gabarit ${opts.template}`);
  return { root, files, version: '0.1.0' };
}

async function git(exec: Exec, cwd: string, args: string[]): Promise<string> {
  const { stdout } = await exec('git', [...GIT_ID, ...args], { cwd, timeout: 60_000, env: { PATH: process.env.PATH, HOME: process.env.HOME, LANG: 'C.UTF-8', GIT_TERMINAL_PROMPT: '0' } });
  return stdout;
}

async function commit(exec: Exec, cwd: string, version: string, note: string): Promise<void> {
  await git(exec, cwd, ['add', '-A']);
  await git(exec, cwd, ['commit', '-q', '--allow-empty', '-m', `${version} · ${note}`]);
  await git(exec, cwd, ['tag', '-f', `v${version}`]);
}

export function bump(version: string, level: 'patch' | 'minor' | 'major'): string {
  const [a, b, c] = (version.match(/^(\d+)\.(\d+)\.(\d+)$/)?.slice(1) ?? ['0', '1', '0']).map(Number);
  return level === 'major' ? `${a + 1}.0.0` : level === 'minor' ? `${a}.${b + 1}.0` : `${a}.${b}.${c + 1}`;
}

async function readVersion(root: string): Promise<{ file: string; data: Record<string, unknown> }> {
  const file = path.join(await gameFiles(root), 'game.json');
  return { file, data: JSON.parse(await fs.readFile(file, 'utf8')) };
}

/** Records the current files as the next version: game.json, the app manifest and CHANGELOG.md follow. */
export async function saveVersion(exec: Exec, root: string, note: string, level: 'patch' | 'minor' | 'major', now = new Date()): Promise<string> {
  const { file, data } = await readVersion(root);
  const next = bump(String(data.version ?? '0.1.0'), level);
  data.version = next;
  await fs.writeFile(file, JSON.stringify(data, null, 2) + '\n');
  const manifest = path.join(root, 'rowboat-app.json');
  const m = await fs.readFile(manifest, 'utf8').then(JSON.parse).catch(() => null);
  if (m) { m.version = next; await fs.writeFile(manifest, JSON.stringify(m, null, 2) + '\n'); }
  const godot = path.join(root, 'project.godot');
  const g = await fs.readFile(godot, 'utf8').catch(() => null);
  if (g) await fs.writeFile(godot, g.replace(/^config\/version=".*"$/m, `config/version="${next}"`));
  const changelog = path.join(root, 'CHANGELOG.md');
  const log = await fs.readFile(changelog, 'utf8').catch(() => '');
  const clean = plain(note, 300);
  const entry = `## ${next} · ${now.toISOString().slice(0, 10)}\n\n${clean}\n`;
  // Newest first, under the title and its sentence.
  const at = log.indexOf('\n## ');
  await fs.writeFile(changelog, at < 0 ? `${log.trimEnd()}\n\n${entry}` : `${log.slice(0, at + 1)}${entry}\n${log.slice(at + 1)}`);
  await commit(exec, root, next, clean);
  return next;
}

export async function listVersions(exec: Exec, root: string): Promise<Array<{ version: string; date: string; note: string }>> {
  const out = await git(exec, root, ['log', '--format=%cs%x09%s', '-n', '50']);
  return out.trim().split('\n').filter(Boolean).map((line) => {
    const [date, subject] = line.split('\t');
    const [version, ...rest] = subject.split(' · ');
    return { version, date, note: rest.join(' · ') };
  });
}

/** Brings back the files of `version` as a new version on top: nothing later is lost. */
export async function restoreVersion(exec: Exec, root: string, version: string, now = new Date()): Promise<string> {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('bad version');
  await git(exec, root, ['rev-parse', '--verify', '-q', `v${version}^{commit}`]);
  // Edits made since the last version are kept as a version of their own first.
  if ((await git(exec, root, ['status', '--porcelain'])).trim()) await saveVersion(exec, root, 'Changements gardés avant un retour en arrière', 'patch', now);
  const current = String((await readVersion(root)).data.version ?? '0.1.0');
  const changelog = await fs.readFile(path.join(root, 'CHANGELOG.md'), 'utf8').catch(() => null);
  // Files added after that version go; its own files come back as they were.
  const added = (await git(exec, root, ['diff', '--name-only', '--diff-filter=A', `v${version}`, 'HEAD'])).split('\n').filter(Boolean);
  if (added.length) await git(exec, root, ['rm', '-q', '--', ...added]);
  await git(exec, root, ['checkout', `v${version}`, '--', '.']);
  // The history keeps growing: the changelog and the version number are today's, not the old ones.
  if (changelog !== null) await fs.writeFile(path.join(root, 'CHANGELOG.md'), changelog);
  const { file, data } = await readVersion(root);
  data.version = current;
  await fs.writeFile(file, JSON.stringify(data, null, 2) + '\n');
  return saveVersion(exec, root, `Retour à la version ${version}`, 'minor', now);
}
