import * as THREE from 'three';
import { parseObj } from '../lib/mesh';
import type { Vec3 } from '../lib/mat4';
import type { Model } from './shared';
import { useLab } from './store';

const baseName = (s: string) => s.replace(/\\/g, '/').split('/').pop()!.trim().toLowerCase();

/** 解析 Kd 與 map_Kd；map_Kd 可能帶有 -s、-o 等選項與反斜線路徑 */
export function parseMtl(text: string) {
  const kd: Record<string, Vec3> = {}, maps: Record<string, string> = {};
  let cur = '';
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const [tag, ...rest] = line.split(/\s+/);
    if (tag === 'newmtl') cur = rest[0];
    else if (tag === 'Kd') kd[cur] = [+rest[0], +rest[1], +rest[2]];
    else if (tag === 'map_Kd') maps[cur] = baseName(line.slice(6).replace(/\s-\w+(\s+(-?[\d.]+|on|off))+/g, ' '));
  }
  return { kd, maps };
}

async function loadTexture(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const t = await new THREE.TextureLoader().loadAsync(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  } finally { URL.revokeObjectURL(url); }
}

let current: Model | null = null;

/** 檔案只在這個分頁的記憶體中處理，沒有任何上傳 */
export async function loadUserModel(files: File[]) {
  const set = useLab.getState().set;
  const find = (ext: RegExp) => files.filter((f) => ext.test(f.name));
  const [obj] = find(/\.obj$/i);
  if (!obj) { set({ userError: '沒有找到 .obj 檔。請一次選取 OBJ、MTL 和貼圖。', userInfo: '' }); return; }
  set({ userLoading: true, userError: '', userInfo: '' });
  try {
    await new Promise((r) => setTimeout(r, 30)); // 先讓「讀取中」畫出來
    const data = parseObj(await obj.text());
    if (!data.indices.length || data.positions.some(Number.isNaN)) throw new Error('OBJ 內沒有可用的三角形');
    const hasNormals = data.normals.some((v, i) => v !== (i % 3 === 2 ? 1 : 0));
    if (!hasNormals) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
      g.setIndex(new THREE.BufferAttribute(data.indices, 1));
      g.computeVertexNormals();
      data.normals = g.attributes.normal.array as Float32Array;
    }
    const mtl = { kd: {} as Record<string, Vec3>, maps: {} as Record<string, string> };
    for (const f of find(/\.mtl$/i)) {
      const m = parseMtl(await f.text());
      Object.assign(mtl.kd, m.kd);
      Object.assign(mtl.maps, m.maps);
    }
    const byName = new Map(find(/\.(png|jpe?g|webp|bmp)$/i).map((f) => [baseName(f.name), f]));
    const missing = new Set<string>();
    const loaded = new Map<string, THREE.Texture>();
    const maps: Record<string, THREE.Texture> = {};
    for (const name of new Set(data.subMeshes.map((s) => s.material))) {
      const file = mtl.maps[name];
      if (!file) continue;
      const f = byName.get(file);
      if (!f) { missing.add(file); continue; }
      if (!loaded.has(file)) loaded.set(file, await loadTexture(f));
      maps[name] = loaded.get(file)!;
    }
    Object.values(current?.maps ?? {}).forEach((t) => t.dispose());
    current = { data, kd: mtl.kd, maps };
    const s = useLab.getState();
    set({
      userModel: current, userName: obj.name, model: 'user', userLoading: false, resetView: s.resetView + 1,
      userInfo: `${obj.name}：${(data.indices.length / 3).toLocaleString()} 個三角形，${loaded.size} 張貼圖`
        + (missing.size ? `。缺少貼圖：${[...missing].join('、')}` : ''),
    });
  } catch (e) {
    set({ userLoading: false, userError: `無法讀取 ${obj.name}：${e instanceof Error ? e.message : e}` });
  }
}
