// 4×4 矩陣，column-major，與 GLM / OpenGL 的記憶體排列相同。
// m[col * 4 + row]。這裡自己實作，不使用 three.js 的 Matrix4。
export type Mat4 = number[];
export type Vec3 = [number, number, number];
export type Vec4 = [number, number, number, number];

export const rad = (deg: number) => (deg * Math.PI) / 180;

export function identity(): Mat4 {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

/** a · b，先套用 b 再套用 a */
export function mul(a: Mat4, b: Mat4): Mat4 {
  const out = new Array<number>(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      out[c * 4 + r] = s;
    }
  return out;
}

export const mulAll = (...ms: Mat4[]): Mat4 => ms.reduce((acc, m) => mul(acc, m));

export function translate([x, y, z]: Vec3): Mat4 {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
}

export function scale([x, y, z]: Vec3): Mat4 {
  return [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
}

export function rotateX(a: number): Mat4 {
  const c = Math.cos(a), s = Math.sin(a);
  return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
}

export function rotateY(a: number): Mat4 {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
}

export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mulS = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const normalize = (a: Vec3): Vec3 => mulS(a, 1 / (length(a) || 1));

/** 對應 glm::lookAt（右手座標，相機看向 -z） */
export function lookAt(eye: Vec3, target: Vec3, up: Vec3): Mat4 {
  const f = normalize(sub(target, eye));
  const s = normalize(cross(f, up));
  const u = cross(s, f);
  return [
    s[0], u[0], -f[0], 0,
    s[1], u[1], -f[1], 0,
    s[2], u[2], -f[2], 0,
    -dot(s, eye), -dot(u, eye), dot(f, eye), 1,
  ];
}

/** 對應 glm::perspective（NDC z 範圍 -1 到 1） */
export function perspective(fovy: number, aspect: number, n: number, f: number): Mat4 {
  const t = 1 / Math.tan(fovy / 2);
  return [
    t / aspect, 0, 0, 0,
    0, t, 0, 0,
    0, 0, -(f + n) / (f - n), -1,
    0, 0, (-2 * f * n) / (f - n), 0,
  ];
}

/** 對應 glm::ortho，左右、上下對稱 */
export function orthographic(halfH: number, aspect: number, n: number, f: number): Mat4 {
  return [
    1 / (halfH * aspect), 0, 0, 0,
    0, 1 / halfH, 0, 0,
    0, 0, -2 / (f - n), 0,
    0, 0, -(f + n) / (f - n), 1,
  ];
}

export function mulVec(m: Mat4, v: Vec4): Vec4 {
  const o: Vec4 = [0, 0, 0, 0];
  for (let r = 0; r < 4; r++) o[r] = m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r] * v[3];
  return o;
}

export function transpose(m: Mat4): Mat4 {
  return m.map((_, i) => m[(i % 4) * 4 + Math.floor(i / 4)]);
}

/** Gauss-Jordan 消去法，含部分選主元 */
export function inverse(m: Mat4): Mat4 {
  const a = Array.from({ length: 4 }, (_, r) => [
    ...Array.from({ length: 4 }, (_, c) => m[c * 4 + r]),
    ...Array.from({ length: 4 }, (_, c) => (r === c ? 1 : 0)),
  ]);
  for (let i = 0; i < 4; i++) {
    let p = i;
    for (let r = i + 1; r < 4; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r;
    [a[i], a[p]] = [a[p], a[i]];
    const d = a[i][i];
    if (Math.abs(d) < 1e-12) return identity();
    for (let c = 0; c < 8; c++) a[i][c] /= d;
    for (let r = 0; r < 4; r++) {
      if (r === i) continue;
      const k = a[r][i];
      for (let c = 0; c < 8; c++) a[r][c] -= k * a[i][c];
    }
  }
  const out: Mat4 = new Array(16);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) out[c * 4 + r] = a[r][c + 4];
  return out;
}

/** HW3 的 normalMatrix = transpose(inverse(M)) */
export const normalMatrix = (m: Mat4) => transpose(inverse(m));

/**
 * HW1 的 ApplyTransformCPU：在 CPU 對每個頂點乘 MVP 並做透視除法。
 * 作業會覆寫原頂點；這裡寫到另一個陣列，才能每一幀重算。
 */
export function applyTransformCPU(src: Float32Array, dst: Float32Array, m: Mat4) {
  for (let i = 0; i < src.length; i += 3) {
    const x = src[i], y = src[i + 1], z = src[i + 2];
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    const inv = w !== 0 ? 1 / w : 1;
    dst[i] = (m[0] * x + m[4] * y + m[8] * z + m[12]) * inv;
    dst[i + 1] = (m[1] * x + m[5] * y + m[9] * z + m[13]) * inv;
    dst[i + 2] = (m[2] * x + m[6] * y + m[10] * z + m[14]) * inv;
  }
}
