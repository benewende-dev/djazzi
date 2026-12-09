import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';

// A web game leaves the instance as one zip (itch.io's HTML upload, a
// download for the user), 30/11/2026. The image has no `zip` program and the
// format is small enough to write here: stored central directory, deflated
// entries, no zip64, so a game stays under 4 GiB and 65 535 files.

export const MAX_ZIP_FILES = 5_000;
export const MAX_ZIP_BYTES = 1024 * 1024 * 1024;

/** Files of a folder, relative and with forward slashes, dot files and links left out. */
export async function listFiles(root: string): Promise<string[]> {
  const out: string[] = [];
  async function walk(dir: string): Promise<void> {
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile()) out.push(path.relative(root, full).split(path.sep).join('/'));
      if (out.length > MAX_ZIP_FILES) throw new Error(`More than ${MAX_ZIP_FILES} files.`);
    }
  }
  await walk(root);
  return out.sort();
}

function dosTime(date: Date): { time: number; day: number } {
  const year = Math.max(1980, date.getFullYear());
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
    day: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

/** Zips every file of `root` into `target`; returns the number of files. */
export async function zipFolder(root: string, target: string, now = new Date()): Promise<number> {
  const files = await listFiles(root);
  if (!files.length) throw new Error('The folder is empty.');
  const { time, day } = dosTime(now);
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const name of files) {
    const data = await fs.readFile(path.join(root, ...name.split('/')));
    const packed = zlib.deflateRawSync(data);
    const stored = packed.length >= data.length;
    const body = stored ? data : packed;
    const crc = zlib.crc32(data);
    const fileName = Buffer.from(name, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(stored ? 0 : 8, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(day, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(fileName.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt16LE(stored ? 0 : 8, 10);
    entry.writeUInt16LE(time, 12);
    entry.writeUInt16LE(day, 14);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(body.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(fileName.length, 28);
    entry.writeUInt32LE(offset, 42);
    parts.push(local, fileName, body);
    central.push(entry, fileName);
    offset += local.length + fileName.length + body.length;
    if (offset > MAX_ZIP_BYTES) throw new Error('The game is larger than 1 GiB.');
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, Buffer.concat([...parts, dir, end]));
  return files.length;
}
