// 從 repo 根目錄的 HW1 到 HW4 取出模型、貼圖與原始碼，放到 public/hw/（不進版控）。
// dev 與 build 之前自動執行，網站用的就是作業資料夾裡的同一批檔案。
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(web, '..');
const out = join(web, 'public', 'hw');
const pack = promisify(gzip);

const MODELS = { HW1: 'HW1/CG_HW1/TestModels_HW1', HW2: 'HW2/CG_HW2/TestModels_HW2', HW3: 'HW3/CG_HW3/TestModels_HW3' };
const SOURCES = { HW1: 'HW1/CG_HW1/CG_HW1', HW2: 'HW2/CG_HW2/CG_HW2', HW3: 'HW3/CG_HW3/CG_HW3', HW4: 'HW4/CG_HW3/CG_HW3' };

/** 作業的原始碼有些存成 Big5 */
const decode = (buf) => {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('big5').decode(buf); }
};
async function walk(dir) {
  const items = await readdir(dir, { withFileTypes: true });
  return (await Promise.all(items.map((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)])))).flat();
}
const slash = (p) => p.replaceAll('\\', '/');

await mkdir(join(out, 'm'), { recursive: true });
/** models：作業中的路徑 → 壓縮後的檔名。內容相同的檔案（例如 HW1 與 HW3 的 Bunny）只存一份 */
const manifest = { models: {}, mtl: {}, textures: {} };

await Promise.all(Object.entries(MODELS).map(async ([hw, dir]) => {
  const root = join(repo, dir);
  await Promise.all((await walk(root)).map(async (file) => {
    const key = `${hw}/${slash(relative(root, file))}`;
    const buf = await readFile(file);
    const ext = extname(file).toLowerCase();
    if (ext === '.mtl') { manifest.mtl[key] = decode(buf); return; }
    const hash = createHash('sha256').update(buf).digest('hex').slice(0, 12);
    if (ext === '.obj') {
      const name = `m/${hash}.objz`;
      manifest.models[key] = { file: name, bytes: buf.length };
      if (!existsSync(join(out, name))) await writeFile(join(out, name), await pack(buf, { level: 9 }));
    } else if (/\.(png|jpe?g)$/.test(ext)) {
      const name = `m/${hash}${ext}`;
      manifest.textures[key] = name;
      if (!existsSync(join(out, name))) await copyFile(file, join(out, name));
    }
  }));
}));

await Promise.all(Object.entries(SOURCES).map(async ([hw, dir]) => {
  const root = join(repo, dir);
  const files = (await readdir(root)).filter((f) => /\.(cpp|h)$/.test(f)).map((f) => join(root, f));
  const shaders = join(root, 'shaders');
  if (existsSync(shaders)) files.push(...(await walk(shaders)));
  await mkdir(join(out, 'src', hw), { recursive: true });
  await Promise.all(files.map(async (f) => writeFile(join(out, 'src', hw, basename(f)), decode(await readFile(f)).replace(/^\uFEFF/, '').replaceAll('\r\n', '\n'))));
}));
await copyFile(join(repo, SOURCES.HW4, 'textures', '123.jpg'), join(out, '123.jpg'));

const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
await writeFile(join(out, 'manifest.json'), JSON.stringify({ models: sorted(manifest.models), mtl: sorted(manifest.mtl), textures: sorted(manifest.textures) }));
const total = (await Promise.all((await walk(out)).map(async (f) => (await stat(f)).size))).reduce((a, b) => a + b, 0);
console.log(`homework assets: ${Object.keys(manifest.models).length} models, ${(total / 1e6).toFixed(1)} MB`);
