import { applyTransformCPU, lookAt, mul, mulAll, normalMatrix, normalize, perspective, rad, rotateX, rotateY, scale, translate, type Mat4, type Vec3 } from '../lib/mat4';
import { createSphere } from '../lib/mesh';
import { Program, Renderer, portShader, type GpuMesh, type Mode } from './gl';
import { assetUrl, decodeImage, loadBundled, loadLocal, loadText, type Loaded, type LocalFile } from './load';

export type HwId = 'hw1' | 'hw2' | 'hw3' | 'hw4';
export type MenuItem = { label: string; value: number } | { label: string; items: MenuItem[] };

/** std::cout 印浮點數的預設格式：6 位有效數字 */
const num = (n: number) => String(+(Math.abs(n) < 1e-9 ? 0 : n).toPrecision(6));
const list = <T extends string>(names: readonly T[], base: number): MenuItem[] => names.map((label, i) => ({ label, value: base + i }));

/** 一份作業程式：狀態、鍵盤滑鼠回呼與繪製，對應各作業的 CG_HWx.cpp */
export abstract class HwApp {
  readonly r: Renderer;
  readonly log: string[] = [];
  /** 正在讀取的模型名稱，空字串表示沒有 */
  loading = '';
  error = '';
  exited = false;
  private busy = 0;
  private listeners = new Set<() => void>();
  version = 0;
  protected dead = false;

  constructor(r: Renderer) { this.r = r; }
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  changed() { this.version++; this.listeners.forEach((f) => f()); }
  protected print(...lines: string[]) {
    this.log.push(...lines);
    if (this.log.length > 400) this.log.splice(0, this.log.length - 400);
  }

  abstract start(): Promise<void>;
  /** w、h 是畫布的實際像素，dpr 用來放大點的尺寸 */
  abstract draw(w: number, h: number, dpr: number): void;
  /** 回傳 true 表示這個鍵有作用 */
  protected abstract onKey(key: string): boolean;
  protected abstract onLocal(objs: LocalFile[], files: LocalFile[]): Promise<void>;
  protected abstract release(): void;
  menu(): MenuItem[] { return []; }
  pick(_value: number) {}
  drag(_dx: number, _dy: number) {}
  wheel(_direction: number) {}

  setMode(m: Mode) { this.r.mode = m; this.changed(); }
  key(key: string): boolean {
    if (this.exited) return false;
    const k = key.length === 1 ? key.toLowerCase() : key;
    if (k === 'Escape') { this.exit(); return true; }
    const mode = ({ F1: 'point', F2: 'line', F3: 'fill' } as const)[k];
    if (mode) { this.setMode(mode); return true; }
    const hit = this.onKey(k);
    if (hit) this.changed();
    return hit;
  }
  exit() { this.release(); this.exited = true; this.changed(); }
  dispose() { this.dead = true; this.release(); this.listeners.clear(); }

  protected async load(name: string, make: () => Promise<Loaded>): Promise<Loaded | null> {
    this.busy++;
    this.loading = name;
    this.error = '';
    this.changed();
    try {
      const m = await make();
      if (this.dead || this.exited) return null;
      if (m.missing.length) this.error = `${m.name} 缺少貼圖：${m.missing.join('、')}`;
      return m;
    } catch (e) {
      if (!this.dead) this.error = `無法載入 ${name}：${e instanceof Error ? e.message : e}`;
      return null;
    } finally {
      if (!--this.busy) this.loading = '';
      if (!this.dead) this.changed();
    }
  }
  async open(files: LocalFile[]) {
    if (this.exited) return;
    const objs = files.filter((f) => /\.obj$/i.test(f.path));
    if (!objs.length) { this.error = '沒有找到 .obj 檔。請選 OBJ、MTL 和貼圖，或直接選整個資料夾。'; this.changed(); return; }
    await this.onLocal(objs, files);
  }

  protected clear() {
    const { gl } = this.r;
    gl.clearColor(0.44, 0.57, 0.75, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }
  protected showInfo(m: GpuMesh, l: Loaded) {
    this.print('----------------------------------------', `Vertices:  ${m.vertices}`, `Triangles: ${m.triangles}`, `SubMeshes: ${m.subs.length}`,
      ...m.subs.map((s, i) => `  [${i}] tris = ${s.count / 3}, material = ${s.found ? s.name : '(none)'}`),
      `Center : ${l.center.map(num).join(' ')}`, `Extent : ${l.extent.map(num).join(' ')}`);
  }
}

// ---------------------------------------------------------------- HW1

export const HW1_MODELS = ['Bunny.obj', 'Cube.obj', 'Forklift.obj', 'Gengar.obj', 'Koffing.obj', 'Polygons.obj', 'Teapot.obj', 'Triangles.obj'];

/** 固定管線：頂點在 CPU 乘好 MVP，GPU 只負責畫。沒有開深度測試，也沒有光照 */
export class Hw1 extends HwApp {
  current = 3; // 預設 Gengar
  mesh: GpuMesh | null = null;
  private prog!: Program;
  private want = 0;

  async start() {
    const { gl } = this.r;
    // 固定管線在 WebGL 不存在，用最小的 shader 代替：位置直接輸出，顏色固定為白
    this.prog = new Program(gl, portShader('layout(location = 0) in vec3 Position;\nvoid main() { gl_Position = vec4(Position, 1.0); }', 'vs'),
      portShader('out vec4 FragColor;\nvoid main() { FragColor = vec4(1.0); }', 'fs'));
    gl.disable(gl.DEPTH_TEST);
    this.r.mode = 'line';
    await this.loadCurrent();
  }
  async loadCurrent() {
    const name = HW1_MODELS[this.current];
    await this.setup(name, () => loadBundled(`HW1/${name}`, false));
  }
  private async setup(name: string, make: () => Promise<Loaded>) {
    this.release();
    const ticket = ++this.want;
    const l = await this.load(name, make);
    if (!l || ticket !== this.want) return;
    this.print('[*] Mesh Information: ', `# Vertices: ${l.data.positions.length / 3}`, `# Triangles: ${l.data.indices.length / 3}`, `Center: (${l.center.map(num).join(' , ')})`);
    const MVP = mul(perspective(rad(40), 1, 0.1, 100), lookAt([0, 0.5, 2], [0, 0, 0], [0, 1, 0]));
    const positions = new Float32Array(l.data.positions.length);
    applyTransformCPU(l.data.positions, positions, MVP);
    this.mesh = this.r.mesh({ ...l, data: { ...l.data, positions } });
    this.changed();
  }
  release() {
    this.want++;
    if (!this.mesh) return;
    this.print('[TriangleMesh] Destructor called, releasing GPU buffers...', '[TriangleMesh] Memory released');
    this.r.free(this.mesh);
    this.mesh = null;
    this.changed();
  }
  protected onKey(k: string) {
    if (k >= '1' && k <= '8') { this.current = +k - 1; void this.loadCurrent(); return true; }
    if (k === 'd') { this.release(); this.print('[D] 模型已釋放記憶體'); return true; }
    return false;
  }
  protected onLocal(objs: LocalFile[], files: LocalFile[]) { return this.setup(objs[0].file.name, () => loadLocal(objs[0], files, false)); }
  draw(w: number, h: number) {
    this.clear();
    if (!this.mesh) return;
    // 作業的視窗是 600×600，投影也固定用 1:1，所以畫在置中的正方形裡
    const s = Math.min(w, h);
    this.r.gl.viewport((w - s) >> 1, (h - s) >> 1, s, s);
    this.prog.use().f('pointSize', 1);
    this.r.bind(this.mesh);
    this.r.draw(0, this.mesh.indices.length);
  }
}

// ---------------------------------------------------------------- HW2

const CAMERA: Vec3 = [0, 1, 5];
const VIEW = lookAt(CAMERA, [0, 0, 0], [0, 1, 0]);
const viewProj = (w: number, h: number): Mat4 => mul(perspective(rad(30), w / h, 0.1, 1000), VIEW);
const HW2_MODELS = ['Ivysaur', 'ColorCube', 'Forklift', 'Pillows', 'Rose', 'Slowbro', 'Soccer'];

export class Hw2 extends HwApp {
  mesh: GpuMesh | null = null;
  rotX = 0;
  rotY = 0;
  scale = 1;
  private prog!: Program;
  private want = 0;

  async start() {
    const [vs, fs] = await Promise.all(['vs', 'fs'].map((e) => loadText(`src/HW2/vis_material.${e}`)));
    if (this.dead) return;
    this.prog = new Program(this.r.gl, portShader(vs, 'vs'), portShader(fs, 'fs'));
    this.r.gl.enable(this.r.gl.DEPTH_TEST);
    await this.pick(1);
  }
  menu(): MenuItem[] { return [...list(HW2_MODELS, 1), { label: '---------', value: 0 }, { label: 'Exit', value: 99 }]; }
  async pick(value: number) {
    if (value === 99) { this.exit(); return; }
    const name = HW2_MODELS[value - 1];
    if (name) await this.setup(name, () => loadBundled(`HW2/${name}/${name}.obj`, false));
  }
  private async setup(name: string, make: () => Promise<Loaded>) {
    this.release();
    const ticket = this.want;
    this.rotX = this.rotY = 0;
    this.scale = 1;
    const l = await this.load(name, make);
    if (!l || ticket !== this.want) return;
    this.mesh = this.r.mesh(l);
    this.showInfo(this.mesh, l);
    this.changed();
  }
  protected release() {
    this.want++;
    if (this.mesh) this.r.free(this.mesh);
    this.mesh = null;
  }
  protected onKey(k: string) {
    switch (k) {
      case 'a': this.rotY -= 5; return true;
      case 'd': this.rotY += 5; return true;
      case 'w': this.rotX -= 5; return true;
      case 's': this.rotX += 5; return true;
      case 'q': this.rotX = this.rotY = 0; this.scale = 1; return true;
    }
    return false;
  }
  drag(dx: number, dy: number) { this.rotY += dx * 0.5; this.rotX += dy * 0.5; this.changed(); }
  wheel(d: number) { this.scale = Math.max(0.05, this.scale * (d > 0 ? 1.1 : 0.9)); this.changed(); }
  protected onLocal(objs: LocalFile[], files: LocalFile[]) { return this.setup(objs[0].file.name, () => loadLocal(objs[0], files, false)); }
  draw(w: number, h: number) {
    this.r.gl.viewport(0, 0, w, h);
    this.clear();
    if (!this.mesh) return;
    const s = 1.5 * this.scale;
    const M = mulAll(rotateY(rad(this.rotY)), rotateX(rad(this.rotX)), scale([s, s, s]));
    this.prog.use().f('pointSize', 1).m4('MVP', mul(viewProj(w, h), M));
    this.r.bind(this.mesh);
    for (const sub of this.mesh.subs) {
      this.prog.v3('Kd', sub.Kd);
      this.r.draw(sub.start, sub.count);
    }
  }
}

// ---------------------------------------------------------------- HW3、HW4

export interface SceneObject { id: number; mesh: GpuMesh; position: Vec3; rotation: Vec3; scale: number }

const FINAL = ['Ferrari', 'Forklift', 'Gengar', 'Ivysaur', 'Koffing', 'MagikarpF', 'Rose', 'Slowbro', 'TexCube'];
const LIGHTING = ['Bunny', 'ColorCube', 'Forklift', 'Gengar', 'Koffing', 'Pillows', 'Rose', 'Soccer'];
const SKY = ['photostudio_02_2k', 'sunflowers_2k', 'veranda_2k'];
export const LIGHT_MODES = ['平行光', '點光源', '聚光燈', '全部'];

/** HW4 的 main() 一啟動就載入的 11 個模型，路徑相對於 TestModels_HW3 */
export const HW4_SCENE = [
  'FinalTest/SkirkV4/skirk.obj', 'FinalTest/Stormterror/Stormterror.obj',
  '00/girl/columbina_rigged_free.obj', '00/bow/amos_bow_-_genshin_impact.obj', '00/fu/fu_hua_honkai_impact.obj',
  '00/homa/staff_of_homa_-_genshin_impact.obj', '00/lilu/bronya_5_honkai_impact.obj', '00/raidn/raiden_mei_3_honkai_impact.obj',
  '00/sword/mist_splitter_-_genshin_impact.obj', '00/sword2/kagotsurube_isshin_-_genshin_impact.obj', '00/void/herrscher_of_the_void.obj',
];
/** 沒有本機模型時的替代場景，只用課程提供的模型 */
const HW4_FALLBACK = ['Gengar', 'Ivysaur', 'Slowbro', 'Koffing', 'MagikarpF', 'Forklift'];
const MAX_LOCAL = 24;

export class Hw3 extends HwApp {
  readonly hw4: boolean;
  objects: SceneObject[] = [];
  selected = -1;
  lightMode = 3;
  pointPos: Vec3 = [0.8, 0, 0.8];
  spotPos: Vec3 = [0, 1, 0];
  sky = '';
  /** 已經載入過使用者自己的檔案 */
  local = false;
  private nextId = 0;
  private phong!: Program;
  private fill!: Program;
  private skyProg!: Program;
  private skyMesh!: GpuMesh;
  private skyTex: WebGLTexture | null = null;
  private dot!: WebGLVertexArrayObject;
  private wantSky = 0;

  constructor(r: Renderer, hw4: boolean) { super(r); this.hw4 = hw4; }

  async start() {
    const dir = `src/${this.hw4 ? 'HW4' : 'HW3'}/`;
    const make = async (name: string) => {
      const [vs, fs] = await Promise.all(['vs', 'fs'].map((e) => loadText(`${dir}${name}.${e}`)));
      // 桌面版開 MSAA 時 GL_POINTS 是圓的，WebGL 是方的，所以把角落去掉
      const round = (s: string) => (name === 'fixed_color' ? s.replace(/void main\s*\(\)\s*\{/, 'void main() {\n  vec2 q = gl_PointCoord - 0.5; if (dot(q, q) > 0.25) discard;') : s);
      return this.dead ? null! : new Program(this.r.gl, portShader(vs, 'vs'), round(portShader(fs, 'fs')));
    };
    [this.phong, this.fill, this.skyProg] = await Promise.all(['phong_shading_demo', 'fixed_color', 'skybox'].map(make));
    if (this.dead) return;
    const { gl } = this.r;
    gl.enable(gl.DEPTH_TEST);
    // skybox.vs 的 location 1 是 texcoord，所以把 uv 放進 normal 的位置（補成三個分量）
    const s = createSphere(36, 18, 50), uv3 = new Float32Array(s.positions.length);
    for (let i = 0; i < s.uvs.length / 2; i++) uv3.set([s.uvs[i * 2], s.uvs[i * 2 + 1], 0], i * 3);
    this.skyMesh = this.r.mesh({ name: 'skybox', data: { ...s, normals: uv3 }, materials: {}, images: new Map() });
    this.dot = gl.createVertexArray();
    gl.bindVertexArray(this.dot);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(3), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    void this.setSky(this.hw4 ? '123' : SKY[0]);
    if (!this.hw4) { await this.pick(104); return; }
    for (const n of HW4_FALLBACK) await this.add(n, () => loadBundled(`HW3/FinalTest/${n}/${n}.obj`, true));
    if (this.dead) return;
    this.arrange();
  }

  private async setSky(name: string) {
    const ticket = ++this.wantSky;
    const { gl } = this.r;
    let tex: WebGLTexture | null = null;
    if (name) {
      const url = name === '123' ? assetUrl('123.jpg') : `${import.meta.env.BASE_URL}textures/${name.replace('_2k', '')}.webp`;
      try { tex = this.r.texture(await decodeImage(await (await fetch(url)).blob())); } catch { this.error = `無法載入背景 ${name}`; }
    }
    if (this.dead || ticket !== this.wantSky) { gl.deleteTexture(tex); return; }
    gl.deleteTexture(this.skyTex);
    this.skyTex = tex;
    this.sky = tex ? name : '';
    this.changed();
  }

  menu(): MenuItem[] {
    return [
      { label: 'FinalTest', items: list(FINAL, 101) },
      { label: 'LightingTest', items: list(LIGHTING, 201) },
      { label: '===select===', items: this.objects.length ? this.objects.map((o, i) => ({ label: `sel ${i}（${o.mesh.name.replace(/\.obj$/i, '')}）`, value: 400 + i })) : [{ label: 'not', value: 0 }] },
      { label: 'Textures', items: [{ label: 'No Skybox', value: 300 }, ...list(SKY, 301)] },
      { label: '---------', value: 0 },
      { label: 'Exit', value: 999 },
    ];
  }
  async pick(v: number) {
    if (v === 999) return this.exit();
    if (v >= 400) { if (v - 400 < this.objects.length) this.selected = v - 400; this.changed(); return; }
    if (v >= 300) return this.setSky(SKY[v - 301] ?? '');
    const [dir, name] = v > 200 ? ['LightingTest', LIGHTING[v - 201]] : ['FinalTest', FINAL[v - 101]];
    if (name) await this.add(name, () => loadBundled(`HW3/${dir}/${name}/${name}.obj`, true));
  }
  private async add(name: string, make: () => Promise<Loaded>) {
    const l = await this.load(name, make);
    if (!l) return;
    const mesh = this.r.mesh(l);
    this.showInfo(mesh, l);
    this.objects.push({ id: this.nextId++, mesh, position: [0, 0, 0], rotation: [0, 30, 0], scale: 1 });
    this.selected = this.objects.length - 1;
    this.changed();
  }
  select(i: number) { this.selected = i; this.changed(); }
  /** 網站新增：把所有物件排成格狀，不用逐一按鍵移動 */
  arrange() {
    const n = this.objects.length;
    if (!n) return;
    const cols = Math.ceil(Math.sqrt(n * 1.6)), rows = Math.ceil(n / cols);
    const cw = Math.min(1.7, 3.9 / cols), ch = Math.min(1.7, 2.3 / rows);
    this.objects.forEach((o, i) => {
      const r = Math.floor(i / cols), inRow = r === rows - 1 ? n - r * cols : cols;
      o.position = [((i % cols) - (inRow - 1) / 2) * cw, ((rows - 1) / 2 - r) * ch, 0];
      o.scale = (Math.min(cw, ch) / 1.5) * 0.95;
    });
    this.changed();
  }
  protected async onLocal(objs: LocalFile[], files: LocalFile[]) {
    this.local = true;
    // 選到的是 HW4 的模型資料夾時，照 main() 的順序載入那 11 個
    const path = (f: LocalFile) => `/${f.path.replaceAll('\\', '/').toLowerCase()}`;
    const scene = HW4_SCENE.flatMap((p) => {
      const tail = `/${p.toLowerCase()}`, short = tail.replace(/^\/finaltest/, '');
      return objs.find((o) => path(o).endsWith(tail)) ?? objs.find((o) => path(o).endsWith(short)) ?? [];
    });
    const queue = (this.hw4 && scene.length ? scene : objs).slice(0, MAX_LOCAL);
    const replace = this.hw4 && scene.length > 1;
    if (replace) this.release();
    const missing: string[] = [];
    for (const [i, o] of queue.entries()) {
      if (this.dead || this.exited) return;
      await this.add(queue.length > 1 ? `${o.file.name}（${i + 1}/${queue.length}）` : o.file.name, () => loadLocal(o, files, true));
      if (this.error) missing.push(this.error);
    }
    if (queue.length > 1) this.arrange();
    const skipped = objs.length - queue.length;
    this.error = [...missing, ...(!scene.length && skipped > 0 ? [`一次最多載入 ${MAX_LOCAL} 個，略過 ${skipped} 個`] : [])].join('；');
    this.changed();
  }
  protected release() {
    this.objects.forEach((o) => this.r.free(o.mesh));
    this.objects = [];
    this.selected = -1;
  }

  protected onKey(k: string) {
    // 光源每按一次移動 0.2 × 0.1，與 light.h 相同
    const step = 0.02, dir: Record<string, [0 | 1, number]> = { Left: [0, -step], Right: [0, step], Up: [1, step], Down: [1, -step] };
    const arrow = dir[k.replace('Arrow', '')];
    if (arrow) { this.pointPos[arrow[0]] += arrow[1]; return true; }
    const wasd = ({ a: 'Left', d: 'Right', w: 'Up', s: 'Down' } as Record<string, string>)[k];
    if (wasd) { this.spotPos[dir[wasd][0]] += dir[wasd][1]; return true; }
    if (k >= '0' && k <= '3') { this.lightMode = +k; return true; }
    if (k === 'Tab') { if (this.objects.length) this.selected = (this.selected + 1) % this.objects.length; return true; }
    const o = this.objects[this.selected];
    if (!o) return false;
    switch (k) {
      case 'i': o.position[1] += 0.1; return true;
      case 'k': o.position[1] -= 0.1; return true;
      case 'j': o.position[0] -= 0.1; return true;
      case 'l': o.position[0] += 0.1; return true;
      case 'u': o.position[2] -= 0.1; return true;
      case 'o': o.position[2] += 0.1; return true;
      case '8': o.rotation[0] -= 2; return true;
      case '5': o.rotation[0] += 2; return true;
      case '4': o.rotation[1] -= 2; return true;
      case '6': o.rotation[1] += 2; return true;
      case 'q': o.rotation = [0, 0, 0]; o.scale = 1; return true;
      case 'x':
        this.r.free(o.mesh);
        this.objects.splice(this.selected, 1);
        this.selected = this.objects.length ? Math.max(0, this.selected - 1) : -1;
        return true;
    }
    return false;
  }
  drag(dx: number, dy: number) {
    const o = this.objects[this.selected];
    if (!o) return;
    o.rotation[1] += dx * 0.3;
    o.rotation[0] += dy * 0.3;
    this.changed();
  }
  wheel(d: number) {
    const o = this.objects[this.selected];
    if (!o) return;
    o.scale = Math.min(10, Math.max(0.05, o.scale * (d > 0 ? 1.1 : 0.9)));
    this.changed();
  }

  draw(w: number, h: number, dpr: number) {
    const { gl } = this.r, VP = viewProj(w, h);
    gl.viewport(0, 0, w, h);
    this.clear();
    if (this.exited || !this.phong) return;
    gl.activeTexture(gl.TEXTURE0);
    if (this.skyTex) {
      this.skyProg.use().f('pointSize', 1).m4('MVP', VP).i('mapKd', 0);
      gl.bindTexture(gl.TEXTURE_2D, this.skyTex);
      this.r.bind(this.skyMesh);
      this.r.draw(0, this.skyMesh.indices.length);
    }
    const on = (i: number, v: Vec3): Vec3 => (this.lightMode === i || this.lightMode === 3 ? v : [0, 0, 0]);
    const point: Vec3 = [0.5, 0.1, 0.1], spot: Vec3 = [0.25, 0.25, 0.1];
    const p = this.phong.use().f('pointSize', 1).i('mapKd', 0)
      .v3('cameraPos', CAMERA).v3('ambientLight', [0.2, 0.2, 0.2])
      .v3('dirLightDir', [0, 0, -1]).v3('dirLightRadiance', on(0, [0.6, 0.6, 0.6]))
      .v3('pointLightPos', this.pointPos).v3('pointLightIntensity', on(1, point))
      .v3('spotLightPos', this.spotPos).v3('spotLightDir', [0, -1, 0]).v3('spotLightIntensity', on(2, spot))
      .f('spotLightCosFalloff', Math.cos(rad(30))).f('spotLightCosTotal', Math.cos(rad(75)));
    for (const o of this.objects) {
      const s = 1.5 * o.scale;
      const M = mulAll(translate(o.position), rotateY(rad(o.rotation[1])), rotateX(rad(o.rotation[0])), scale([s, s, s]));
      p.m4('MVP', mul(VP, M)).m4('worldMatrix', M).m4('normalMatrix', normalMatrix(M));
      this.r.bind(o.mesh);
      for (const sub of o.mesh.subs) {
        p.v3('Ka', sub.Ka).v3('Kd', sub.Kd).v3('Ks', sub.Ks).f('Ns', 0.4 * sub.Ns).i('hasMapKd', sub.tex ? 1 : 0);
        gl.bindTexture(gl.TEXTURE_2D, sub.tex);
        this.r.draw(sub.start, sub.count);
      }
    }
    // 光源位置用 16 px 的點表示，顏色是 normalize(intensity)
    this.fill.use().f('pointSize', 16 * dpr);
    gl.bindVertexArray(this.dot);
    for (const [pos, color] of [[this.pointPos, point], [this.spotPos, spot]] as const) {
      this.fill.m4('MVP', mul(VP, translate(pos))).v3('fillColor', normalize(color));
      gl.drawArrays(gl.POINTS, 0, 1);
    }
  }
}

export const createApp = (id: HwId, r: Renderer): HwApp => (id === 'hw1' ? new Hw1(r) : id === 'hw2' ? new Hw2(r) : new Hw3(r, id === 'hw4'));
