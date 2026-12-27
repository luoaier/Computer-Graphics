import { cross, normalize, sub, type Vec3 } from './mat4.ts';

export interface SubMesh { material: string; start: number; count: number }
export interface MeshData {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
  subMeshes: SubMesh[];
  /** OBJ 內 mtllib 指定的檔名 */
  mtllib?: string;
}

/**
 * OBJ 載入器，移植自 HW1 / HW2 的 TriangleMesh::LoadFromFile：
 * 以 (v, vt, vn) 組合去重、扇形三角化多邊形、依 usemtl 切 SubMesh，
 * 最後把模型中心移到原點、最長邊縮放為 1。
 */
export function parseObj(text: string, normalized = true): MeshData {
  const v: number[] = [], vt: number[] = [], vn: number[] = [];
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], idx: number[] = [];
  const seen = new Map<string, number>();
  const subMeshes: SubMesh[] = [];
  let mtllib: string | undefined;

  const emit = (token: string) => {
    const hit = seen.get(token);
    if (hit !== undefined) return hit;
    const [p, t, n] = token.split('/').map((s) => (s ? parseInt(s, 10) : 0));
    const at = (i: number, len: number) => (i > 0 ? i - 1 : len + i); // OBJ 允許負索引
    const pi = at(p, v.length / 3) * 3;
    pos.push(v[pi], v[pi + 1], v[pi + 2]);
    if (t) { const i = at(t, vt.length / 2) * 2; uv.push(vt[i], vt[i + 1]); } else uv.push(0, 0);
    if (n) { const i = at(n, vn.length / 3) * 3; nrm.push(vn[i], vn[i + 1], vn[i + 2]); } else nrm.push(0, 0, 1);
    const id = pos.length / 3 - 1;
    seen.set(token, id);
    return id;
  };

  for (const line of text.split('\n')) {
    const s = line.trim().split(/\s+/);
    switch (s[0]) {
      case 'v': v.push(+s[1], +s[2], +s[3]); break;
      case 'vt': vt.push(+s[1], +s[2]); break;
      case 'vn': vn.push(+s[1], +s[2], +s[3]); break;
      case 'mtllib': mtllib = s.slice(1).join(' '); break;
      case 'usemtl': subMeshes.push({ material: s[1], start: idx.length, count: 0 }); break;
      case 'f': {
        if (!subMeshes.length) subMeshes.push({ material: '', start: 0, count: 0 });
        const corner = s.slice(1).map(emit);
        for (let i = 1; i + 1 < corner.length; i++) idx.push(corner[0], corner[i], corner[i + 1]);
        subMeshes[subMeshes.length - 1].count = idx.length - subMeshes[subMeshes.length - 1].start;
      }
    }
  }

  const positions = new Float32Array(pos);
  if (normalized) normalizePositions(positions);
  return {
    positions, normals: new Float32Array(nrm), uvs: new Float32Array(uv),
    indices: new Uint32Array(idx), subMeshes: subMeshes.filter((m) => m.count > 0), mtllib,
  };
}

export function bounds(p: Float32Array): { min: Vec3; max: Vec3 } {
  const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i++) {
    const a = i % 3;
    if (p[i] < min[a]) min[a] = p[i];
    if (p[i] > max[a]) max[a] = p[i];
  }
  return { min, max };
}

export function normalizePositions(p: Float32Array) {
  const { min, max } = bounds(p);
  const s = 1 / (Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) || 1);
  for (let i = 0; i < p.length; i++) p[i] = (p[i] - (min[i % 3] + max[i % 3]) / 2) * s;
}

/** 把位置相同的頂點法向量加總後正規化，讓原本一片片的表面變平滑 */
export function smoothNormals(m: MeshData): Float32Array {
  const sum = new Map<string, [number, number, number]>();
  const key = (i: number) => [0, 1, 2].map((a) => Math.round(m.positions[i * 3 + a] * 1e4)).join();
  const p = (i: number): Vec3 => [m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]];
  for (let t = 0; t < m.indices.length; t += 3) {
    const ids = [m.indices[t], m.indices[t + 1], m.indices[t + 2]];
    const [a, b, c] = ids.map(p);
    const n = cross(sub(b, a), sub(c, a)); // 長度與面積成正比，大三角形影響較大
    for (const i of ids) {
      const k = key(i), s = sum.get(k) ?? [0, 0, 0];
      sum.set(k, [s[0] + n[0], s[1] + n[1], s[2] + n[2]]);
    }
  }
  const out = new Float32Array(m.positions.length);
  for (let i = 0; i < out.length / 3; i++) out.set(normalize(sum.get(key(i)) ?? [0, 0, 1]), i * 3);
  return out;
}

export interface Material { name: string; Ka: Vec3; Kd: Vec3; Ks: Vec3; Ns: number; mapKd?: string }

/** 移植自 HW3 的 MTL 解析：沒寫的項目維持 PhongMaterial 的預設值 0 */
export function parseMaterials(text: string): Record<string, Material> {
  const out: Record<string, Material> = {};
  let cur: Material | null = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim(), s = line.split(/\s+/);
    if (s[0] === 'newmtl') cur = out[s[1]] = { name: s[1], Ka: [0, 0, 0], Kd: [0, 0, 0], Ks: [0, 0, 0], Ns: 0 };
    else if (!cur) continue;
    else if (s[0] === 'Ka' || s[0] === 'Kd' || s[0] === 'Ks') cur[s[0]] = [+s[1], +s[2], +s[3]];
    else if (s[0] === 'Ns') cur.Ns = +s[1];
    // 作業只讀第一個字；這裡另外容許 -s、-o 等選項與含空白的檔名
    else if (s[0] === 'map_Kd' || s[0] === 'mapKd') cur.mapKd = line.slice(s[0].length).replace(/\s-\w+(\s+(-?[\d.]+|on|off))+(?=\s)/g, '').trim();
  }
  return out;
}

/** 只取 MTL 的 Kd，HW2 的 vis_material 只用到這一項 */
export function parseMtlKd(text: string): Record<string, Vec3> {
  const out: Record<string, Vec3> = {};
  let cur = '';
  for (const line of text.split('\n')) {
    const s = line.trim().split(/\s+/);
    if (s[0] === 'newmtl') cur = s[1];
    else if (s[0] === 'Kd' && cur) out[cur] = [+s[1], +s[2], +s[3]];
  }
  return out;
}

/** 移植自 HW3 的 Skybox::CreateSphere3D，另外補上法向量 */
export function createSphere(nSlices: number, nStacks: number, radius: number): MeshData {
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let t = 0; t <= nStacks; t++)
    for (let p = 0; p <= nSlices; p++) {
      const phi = (p / nSlices) * 2 * Math.PI;
      const theta = Math.PI / 2 - (t / nStacks) * Math.PI;
      const n = [Math.cos(theta) * Math.cos(phi), Math.sin(theta), Math.cos(theta) * Math.sin(phi)];
      nrm.push(...n);
      pos.push(...n.map((c) => c * radius));
      uv.push(p / nSlices, t / nStacks);
    }
  const w = nSlices + 1;
  for (let t = 0; t < nStacks; t++)
    for (let p = 0; p < nSlices; p++) {
      const a = t * w + p, b = a + 1, c = a + w, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  return {
    positions: new Float32Array(pos), normals: new Float32Array(nrm), uvs: new Float32Array(uv),
    indices: new Uint32Array(idx), subMeshes: [{ material: '', start: 0, count: idx.length }],
  };
}
