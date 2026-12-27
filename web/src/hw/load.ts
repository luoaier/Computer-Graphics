import { parseMaterials, type Material, type MeshData } from '../lib/mesh';
import type { ParseReply, ParseRequest } from './parse.worker';

/** 解析完成、尚未送進 GPU 的模型 */
export interface Loaded {
  name: string;
  data: MeshData;
  center: number[];
  extent: number[];
  materials: Record<string, Material>;
  /** 材質名稱 → 已上下翻轉的影像（等同作業的 cv::flip） */
  images: Map<string, ImageBitmap>;
  missing: string[];
}

interface Manifest {
  models: Record<string, { file: string; bytes: number }>;
  mtl: Record<string, string>;
  textures: Record<string, string>;
}

const root = `${import.meta.env.BASE_URL}hw/`;
export const assetUrl = (p: string) => root + p;
const get = async (url: string) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`下載失敗（${r.status}）`);
  return r;
};
/** 失敗時不留住結果，下次可以重試 */
const once = <T>(make: () => Promise<T>) => {
  let p: Promise<T> | null = null;
  return () => (p ??= make().catch((e) => { p = null; throw e; }));
};
const manifest = once(async () => (await get(assetUrl('manifest.json'))).json() as Promise<Manifest>);
export const loadText = async (path: string) => (await get(assetUrl(path))).text();

let worker: Worker | null = null, nextId = 0;
const waiting = new Map<number, (r: ParseReply) => void>();
function parse(buf: ArrayBuffer, packed: boolean) {
  if (!worker) {
    worker = new Worker(new URL('./parse.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<ParseReply>) => { waiting.get(data.id)?.(data); waiting.delete(data.id); };
  }
  const id = nextId++;
  return new Promise<Required<Pick<ParseReply, 'data' | 'center' | 'extent'>>>((ok, fail) => {
    waiting.set(id, (r) => (r.data ? ok({ data: r.data, center: r.center!, extent: r.extent! }) : fail(new Error(r.error))));
    worker!.postMessage({ id, buf, packed } satisfies ParseRequest, [buf]);
  });
}

export const decodeImage = (blob: Blob) =>
  createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });

/** 只解碼實際用到的材質；同一張圖共用 */
async function images(data: MeshData, materials: Record<string, Material>, open: (path: string) => Promise<Blob | null>) {
  const out = new Map<string, ImageBitmap>(), missing = new Set<string>(), cache = new Map<string, Promise<ImageBitmap | null>>();
  await Promise.all([...new Set(data.subMeshes.map((s) => s.material))].map(async (name) => {
    const path = materials[name]?.mapKd;
    if (!path) return;
    if (!cache.has(path)) cache.set(path, open(path).then((b) => b && decodeImage(b)).catch(() => null));
    const img = await cache.get(path)!;
    if (img) out.set(name, img); else missing.add(path);
  }));
  return { images: out, missing: [...missing] };
}

/** key 是作業裡的路徑，例如 HW3/FinalTest/Ivysaur/Ivysaur.obj */
export async function loadBundled(key: string, withTextures: boolean): Promise<Loaded> {
  const m = await manifest();
  const dir = key.slice(0, key.lastIndexOf('/') + 1);
  const buf = await (await get(assetUrl(m.models[key].file))).arrayBuffer();
  const mesh = await parse(buf, true);
  const materials = parseMaterials((mesh.data.mtllib && m.mtl[dir + mesh.data.mtllib]) || '');
  const tex = withTextures
    ? await images(mesh.data, materials, async (p) => (m.textures[dir + p] ? (await get(assetUrl(m.textures[dir + p]))).blob() : null))
    : { images: new Map(), missing: [] };
  return { name: key.split('/').pop()!, ...mesh, materials, ...tex };
}

export interface LocalFile { path: string; file: File }
const norm = (p: string) => p.replaceAll('\\', '/').replace(/^(\.\/)+/, '').toLowerCase();

/** 使用者自己的檔案：只在這個分頁的記憶體裡處理，沒有上傳 */
export async function loadLocal(obj: LocalFile, files: LocalFile[], withTextures: boolean): Promise<Loaded> {
  const dir = norm(obj.path).slice(0, norm(obj.path).lastIndexOf('/') + 1);
  // 先照 MTL 寫的相對路徑找；資料夾結構不同時，改用檔名，並優先選同一個資料夾底下的
  const find = (rel: string) => {
    const want = norm(rel), base = want.split('/').pop()!;
    const same = files.filter((f) => norm(f.path).split('/').pop() === base);
    return files.find((f) => norm(f.path) === dir + want) ?? same.find((f) => norm(f.path).startsWith(dir)) ?? (same.length === 1 ? same[0] : undefined);
  };
  const mesh = await parse(await obj.file.arrayBuffer(), false);
  const mtl = (mesh.data.mtllib && find(mesh.data.mtllib)) || find(obj.path.replace(/\.obj$/i, '.mtl').split(/[\\/]/).pop()!);
  const materials = parseMaterials(mtl ? await mtl.file.text() : '');
  const tex = withTextures ? await images(mesh.data, materials, async (p) => find(p)?.file ?? null) : { images: new Map(), missing: [] };
  return { name: obj.path.split(/[\\/]/).pop()!, ...mesh, materials, ...tex };
}

/** 拖放可能是整個資料夾，要自己往下走 */
export async function droppedFiles(dt: DataTransfer): Promise<LocalFile[]> {
  const entries = [...dt.items].map((i) => i.webkitGetAsEntry?.()).filter((e) => !!e);
  if (!entries.length) return [...dt.files].map((file) => ({ path: file.name, file }));
  const walk = async (e: FileSystemEntry): Promise<LocalFile[]> => {
    if (e.isFile) return [{ path: e.fullPath.slice(1), file: await new Promise<File>((ok, no) => (e as FileSystemFileEntry).file(ok, no)) }];
    const reader = (e as FileSystemDirectoryEntry).createReader(), kids: FileSystemEntry[] = [];
    for (;;) { // readEntries 一次最多給 100 個
      const part = await new Promise<FileSystemEntry[]>((ok, no) => reader.readEntries(ok, no));
      if (!part.length) break;
      kids.push(...part);
    }
    return (await Promise.all(kids.map(walk))).flat();
  };
  return (await Promise.all(entries.map(walk))).flat();
}
export const pickedFiles = (list: FileList): LocalFile[] => [...list].map((file) => ({ path: file.webkitRelativePath || file.name, file }));
