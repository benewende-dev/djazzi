import fs from 'node:fs/promises';
import path from 'node:path';

// Real assets for a high-end look (30/11/2026): Poly Haven publishes HDR skies,
// PBR textures and 3D models under CC0, with a public API and no key. Only its
// two hosts are fetched, files are size-capped, and each download adds a line
// to the game's CREDITS.md even though CC0 does not require it.

export const ASSET_TYPES = ['hdris', 'textures', 'models'] as const;
export type AssetType = (typeof ASSET_TYPES)[number];
const API = 'https://api.polyhaven.com';
const HOSTS = new Set(['api.polyhaven.com', 'dl.polyhaven.org']);
const MAX_BYTES = 80 * 1024 * 1024;
const UA = 'Djazzi-Games/1.0 (+https://djazzi.com)';

export type Fetch = (url: string, init?: { headers?: Record<string, string> }) => Promise<{ ok: boolean; status: number; json(): Promise<any>; arrayBuffer(): Promise<ArrayBuffer>; headers: { get(name: string): string | null } }>;

async function getJson(f: Fetch, url: string): Promise<any> {
  if (!HOSTS.has(new URL(url).hostname)) throw new Error('host not allowed');
  const r = await f(url, { headers: { 'user-agent': UA } });
  if (!r.ok) throw new Error(`Poly Haven answered ${r.status}`);
  return r.json();
}

export async function searchAssets(f: Fetch, type: AssetType, query: string, limit = 12): Promise<Array<{ id: string; name: string; categories: string[]; tags: string[] }>> {
  const all = await getJson(f, `${API}/assets?t=${type}`) as Record<string, { name: string; categories?: string[]; tags?: string[]; download_count?: number }>;
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return Object.entries(all)
    .map(([id, a]) => {
      const hay = [id, a.name, ...(a.categories ?? []), ...(a.tags ?? [])].join(' ').toLowerCase();
      return { id, name: a.name, categories: a.categories ?? [], tags: (a.tags ?? []).slice(0, 8), score: words.filter((w) => hay.includes(w)).length, pop: a.download_count ?? 0 };
    })
    .filter((a) => !words.length || a.score > 0)
    .sort((a, b) => b.score - a.score || b.pop - a.pop)
    .slice(0, limit)
    .map(({ id, name, categories, tags }) => ({ id, name, categories, tags }));
}

/** The files of one asset at one resolution: [relative path inside the asset folder, url]. */
export function pickFiles(type: AssetType, files: any, res: string): Array<[string, string]> {
  if (type === 'hdris') {
    const f = files.hdri?.[res]?.hdr;
    return f ? [[path.basename(new URL(f.url).pathname), f.url]] : [];
  }
  if (type === 'textures') {
    // The maps a PBR material uses, as JPG (smaller) at the asked resolution.
    const maps: Record<string, string> = { Diffuse: 'diffuse', nor_gl: 'normal', Rough: 'roughness', AO: 'ao', Displacement: 'height', arm: 'arm' };
    return Object.entries(maps).flatMap(([key, name]) => {
      const f = files[key]?.[res]?.jpg ?? files[key]?.[res]?.png;
      return f ? [[`${name}${path.extname(new URL(f.url).pathname)}`, f.url] as [string, string]] : [];
    });
  }
  const g = files.gltf?.[res]?.gltf;
  if (!g) return [];
  return [[path.basename(new URL(g.url).pathname), g.url], ...Object.entries((g.include ?? {}) as Record<string, { url: string }>).map(([rel, v]) => [rel, v.url] as [string, string])];
}

export async function downloadAsset(f: Fetch, opts: { type: AssetType; id: string; res: string; dir: string; creditsFile: string }): Promise<{ files: string[]; bytes: number; name: string; authors: string[] }> {
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(opts.id)) throw new Error('bad id');
  const [info, files] = await Promise.all([getJson(f, `${API}/info/${opts.id}`), getJson(f, `${API}/files/${opts.id}`)]);
  const list = pickFiles(opts.type, files, opts.res);
  if (!list.length) throw new Error(`no ${opts.res} files for ${opts.id}`);
  const written: string[] = [];
  let bytes = 0;
  for (const [rel, url] of list) {
    const target = path.resolve(opts.dir, rel);
    if (!target.startsWith(path.resolve(opts.dir) + path.sep)) throw new Error('bad file path');
    if (!HOSTS.has(new URL(url).hostname)) throw new Error('host not allowed');
    const r = await f(url, { headers: { 'user-agent': UA } });
    if (!r.ok) throw new Error(`download failed (${r.status})`);
    const buf = Buffer.from(await r.arrayBuffer());
    bytes += buf.length;
    if (bytes > MAX_BYTES) throw new Error('asset too large; ask a smaller resolution');
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, buf);
    written.push(target);
  }
  const authors = Object.keys(info.authors ?? {});
  const line = `- ${info.name ?? opts.id} (${opts.type.replace(/s$/, '')}, ${opts.res}) — ${authors.join(', ') || 'Poly Haven'} — CC0 — https://polyhaven.com/a/${opts.id}\n`;
  const credits = await fs.readFile(opts.creditsFile, 'utf8').catch(() => '# Crédits\n\nRessources CC0 (domaine public) de Poly Haven, citées par courtoisie.\n\n');
  if (!credits.includes(`/a/${opts.id}\n`)) await fs.writeFile(opts.creditsFile, credits + line);
  return { files: written, bytes, name: info.name ?? opts.id, authors };
}
