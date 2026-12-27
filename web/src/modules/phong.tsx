import { button, folder, useControls } from 'leva';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import * as M from '../lib/mat4';
import type { Mat4, Vec3 } from '../lib/mat4';
import { smoothNormals } from '../lib/mesh';
import { Arrow, AXIS, Floor, PANORAMAS, Segments, toGeometry, useModel } from '../lab/shared';
import { Skybox } from '../lab/Skybox';
import { publishReadouts, stepK } from '../lab/store';
import type { LabModule, Pass, SceneApi } from '../lab/types';
import { phongFrag, phongVert } from './phong.glsl';
import glslSrc from './phong.glsl.ts?raw';
import hw3Fs from '../homework/hw3_phong.fs.glsl?raw';
import hw3Vs from '../homework/hw3_phong.vs.glsl?raw';
import hw4Fs from '../homework/hw4_phong.fs.glsl?raw';
import hw3Lights from '../homework/hw3_lights.cpp?raw';
import selfSrc from './phong.tsx?raw';

const DEFINES: Record<string, Record<string, number | string>> = {
  hw3: { SPECULAR: 0 },
  phong: { SPECULAR: 1 },
  blinn: { SPECULAR: 2 },
  gouraud: { SPECULAR: 0, GOURAUD: '' },
  flat: { SPECULAR: 0, FLAT: '' },
};
/** 平均後的法向量若和檔案原本的方向相反（三角形順時針），翻回同一側 */
function orient(n: Float32Array, ref: Float32Array) {
  for (let i = 0; i < n.length; i += 3)
    if (n[i] * ref[i] + n[i + 1] * ref[i + 1] + n[i + 2] * ref[i + 2] < 0) for (let k = 0; k < 3; k++) n[i + k] *= -1;
  return n;
}
const hex = (s: string): Vec3 => { const c = new THREE.Color(s); return [c.r, c.g, c.b]; };
const VEC_COLORS = { N: '#f2f2f2', L: '#ffd34d', V: AXIS.z, R: AXIS.x, H: AXIS.y } as const;
type VecName = keyof typeof VEC_COLORS;

function Scene({ api }: { api: RefObject<SceneApi> }) {
  const [p, setP] = useControls(() => ({
    mode: { value: 3, options: { '全部（按鍵 3）': 3, '只有平行光（0）': 0, '只有點光源（1）': 1, '只有聚光燈（2）': 2 }, label: '光源模式' },
    材質: folder({
      kd: { value: '#b0523a', label: 'Kd 漫反射' },
      ks: { value: 0.8, min: 0, max: 1, step: 0.01, label: 'Ks 鏡面' },
      ns: { value: 80, min: 1, max: 400, step: 1, label: 'Ns 集中度' },
      ka: { value: 0.5, min: 0, max: 1, step: 0.01, label: 'Ka 環境' },
    }),
    光源: folder({
      ambient: { value: 1, min: 0, max: 3, step: 0.05, label: '環境光倍率' },
      dirDir: { value: { x: -0.9, y: -0.8, z: -0.8 }, step: 0.05, label: '平行光方向' },
      dirI: { value: 0.6, min: 0, max: 2, step: 0.01, label: '平行光強度' },
      point: { value: { x: 0.9, y: 0.6, z: 0.9 }, step: 0.05, label: '點光源位置' },
      pointC: { value: '#801a1a', label: '點光源強度' },
      spot: { value: { x: 0, y: 1.4, z: 0 }, step: 0.05, label: '聚光燈位置' },
      spotC: { value: '#ffff66', label: '聚光燈顏色' },
      spotI: { value: 0.5, min: 0, max: 3, step: 0.05, label: '聚光燈倍率' },
      inner: { value: 30, min: 1, max: 60, step: 1, label: '內錐角' },
      width: { value: 45, min: 1, max: 60, step: 1, label: '衰減寬度' },
    }, { collapsed: true }),
    觀察: folder({
      vectors: { value: true, label: '顯示向量' },
      vecLight: { value: 'dir', options: { 平行光: 'dir', 點光源: 'point', 聚光燈: 'spot' }, label: '向量的光源' },
      lock: { value: false, label: '鎖定觀察點' },
      smooth: { value: true, label: '平滑法向量' },
      rotate: { value: 0, min: -180, max: 180, step: 1, label: '模型 Ry' },
      sky: { value: '', options: { 無: '', ...PANORAMAS }, label: 'Skybox' },
    }),
    '套用 HW3 原始光源': button(() => setP({
      ambient: 1, dirDir: { x: 0, y: 0, z: -1 }, dirI: 0.6, point: { x: 0.8, y: 0, z: 0.8 }, pointC: '#801a1a',
      spot: { x: 0, y: 1, z: 0 }, spotC: '#ffff66', spotI: 0.25, inner: 30, width: 45,
    })),
    '套用 HW4 環境光': button(() => setP({ ambient: 1.5 })),
  }));
  const model = useModel();
  const kd = useMemo(() => hex(p.kd), [p.kd]);
  /** 選取的表面點，存在模型座標 */
  const probe = useRef<{ p: Vec3; n: Vec3 } | null>(null);

  const eye = useRef<THREE.Vector3 | null>(null);

  const mats = useMemo(() => {
    const uniforms = {
      worldMatrix: { value: new THREE.Matrix4() }, normalMatrixW: { value: new THREE.Matrix4() }, MVP: { value: new THREE.Matrix4() },
      Ka: { value: new THREE.Vector3() }, Ks: { value: new THREE.Vector3() }, Ns: { value: 1 },
      eyePos: { value: new THREE.Vector3() }, ambientLight: { value: new THREE.Vector3() },
      dirLightDir: { value: new THREE.Vector3() }, dirLightRadiance: { value: new THREE.Vector3() },
      pointLightPos: { value: new THREE.Vector3() }, pointLightIntensity: { value: new THREE.Vector3() },
      spotLightPos: { value: new THREE.Vector3() }, spotLightDir: { value: new THREE.Vector3(0, -1, 0) },
      spotLightIntensity: { value: new THREE.Vector3() },
      spotLightCosFalloff: { value: 1 }, spotLightCosTotal: { value: 0 }, uTerm: { value: [1, 1, 1, 1, 1] },
    };
    const byId = Object.fromEntries(Object.entries(DEFINES).map(([id, defines]) => [id, new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: phongVert, fragmentShader: phongFrag, defines, uniforms, side: THREE.DoubleSide,
    })]));
    return { uniforms, byId };
  }, []);
  /** 有貼圖的模型（自己載入的 OBJ）：和 HW3 一樣逐 SubMesh 換貼圖，貼圖取代 Kd */
  const textured = useMemo(() => {
    if (!model.maps || !Object.keys(model.maps).length) return null;
    const sub = model.data.subMeshes;
    return Object.fromEntries(Object.entries(DEFINES).map(([id, defines]) => [id, sub.map((sm) => {
      const map = model.maps![sm.material] ?? null;
      return new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: phongVert, fragmentShader: phongFrag, side: THREE.DoubleSide,
        defines: map ? { ...defines, MAP_KD: '' } : defines, uniforms: map ? { ...mats.uniforms, mapKd: { value: map } } : mats.uniforms,
      });
    })]));
  }, [model, mats]);
  useEffect(() => () => { if (textured) Object.values(textured).flat().forEach((m) => m.dispose()); }, [textured]);
  const mesh = useMemo(() => {
    const smooth = p.smooth && model.data.positions.length < 1.5e6;
    const g = toGeometry(smooth ? { ...model, data: { ...model.data, normals: orient(smoothNormals(model.data), model.data.normals) } } : model, kd);
    if (textured) model.data.subMeshes.forEach((s, i) => g.addGroup(s.start, s.count, i));
    const m = new THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>(g, mats.byId.hw3);
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    probe.current = null;
    return m;
  }, [model, kd, mats, textured, p.smooth]);
  const gizmo = useMemo(() => {
    const dot = (r: number) => new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshBasicMaterial());
    const group = new THREE.Group();
    const pointDot = dot(0.035), spotDot = dot(0.035), hit = dot(0.016);
    (hit.material as THREE.MeshBasicMaterial).depthTest = false;
    hit.renderOrder = 11;
    const cone = new Segments(80, { transparent: true, opacity: 0.45 });
    const arrows = Object.fromEntries(Object.entries(VEC_COLORS).map(([k, c]) => [k, new Arrow(c)])) as Record<VecName, Arrow>;
    group.add(pointDot, spotDot, hit, cone.object, ...Object.values(arrows).map((a) => a.object));
    return { group, pointDot, spotDot, hit, cone, arrows };
  }, []);
  useEffect(() => () => { mesh.geometry.dispose(); }, [mesh]);
  useEffect(() => () => {
    Object.values(mats.byId).forEach((m) => m.dispose());
    gizmo.cone.dispose();
    Object.values(gizmo.arrows).forEach((a) => a.dispose());
    [gizmo.pointDot, gizmo.spotDot, gizmo.hit].forEach((m) => { m.geometry.dispose(); (m.material as THREE.Material).dispose(); });
  }, [mats, gizmo]);
  // 作業的數字鍵 0 到 3 切換光源
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, select, textarea, [contenteditable]')) return;
      if (!e.ctrlKey && !e.metaKey && !e.altKey && /^[0-3]$/.test(e.key)) setP({ mode: Number(e.key) });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setP]);

  const world = M.mul(M.rotateY(M.rad(p.rotate)), M.scale([1.5, 1.5, 1.5]));
  const toWorld = (pt: Vec3): Vec3 => M.mulVec(world, [...pt, 1]).slice(0, 3) as Vec3;
  const toWorldN = (n: Vec3): Vec3 => M.normalize(M.mulVec(M.normalMatrix(world), [...n, 0]).slice(0, 3) as Vec3);

  api.current.pick = (ray) => {
    mesh.matrixWorld.fromArray(world);
    const hit = ray.intersectObject(mesh)[0];
    if (!hit?.face) return;
    const inv = M.inverse(world);
    const n = mesh.geometry.attributes.normal, { a, b, c } = hit.face;
    const local = M.mulVec(inv, [hit.point.x, hit.point.y, hit.point.z, 1]).slice(0, 3) as Vec3;
    // 用重心座標內插頂點法向量，和 fragment shader 的輸入一致
    const v = (i: number) => new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position, i);
    const bary = THREE.Triangle.getBarycoord(new THREE.Vector3(...local), v(a), v(b), v(c), new THREE.Vector3());
    if (!bary) return;
    const nv = new THREE.Vector3()
      .addScaledVector(new THREE.Vector3().fromBufferAttribute(n, a), bary.x)
      .addScaledVector(new THREE.Vector3().fromBufferAttribute(n, b), bary.y)
      .addScaledVector(new THREE.Vector3().fromBufferAttribute(n, c), bary.z).normalize();
    probe.current = { p: local, n: [nv.x, nv.y, nv.z] };
  };

  api.current.prepare = (pass: Pass) => {
    // 預設選取點：從鏡頭方向打一條射線
    if (!probe.current) {
      const ray = new THREE.Raycaster(new THREE.Vector3(1.2, 1.4, 3), new THREE.Vector3(-0.3, -0.46, -1).normalize());
      api.current.pick!(ray, pass.variant);
      probe.current ??= { p: [0, 0, 0.5], n: [0, 0, 1] };
    }
    const u = mats.uniforms;
    const cam = pass.camera;
    const V = cam.matrixWorldInverse.elements as unknown as Mat4;
    const P = cam.projectionMatrix.elements as unknown as Mat4;
    mesh.matrix.fromArray(world);
    mesh.material = (textured ?? mats.byId)[pass.variant] ?? mats.byId.hw3;
    u.worldMatrix.value.fromArray(world);
    u.normalMatrixW.value.fromArray(M.normalMatrix(world));
    u.MVP.value.fromArray(M.mulAll(P, V, world));
    // 鎖定後 V 不再跟著鏡頭走，才能從側面看清楚 V 與 H
    if (!p.lock) eye.current = null;
    else eye.current ??= cam.position.clone();
    const eyePos = eye.current ?? cam.position;
    u.eyePos.value.copy(eyePos);
    u.Ka.value.setScalar(p.ka);
    u.Ks.value.setScalar(p.ks);
    u.Ns.value = 0.4 * p.ns; // HW3 PhongMaterial::Apply 傳入 0.4 * Ns
    u.ambientLight.value.setScalar(0.2 * p.ambient);
    const on = (m: number) => (p.mode === m || p.mode === 3 ? 1 : 0);
    u.dirLightDir.value.set(p.dirDir.x, p.dirDir.y, p.dirDir.z);
    u.dirLightRadiance.value.setScalar(p.dirI * on(0));
    u.pointLightPos.value.set(p.point.x, p.point.y, p.point.z);
    u.pointLightIntensity.value.set(...hex(p.pointC)).multiplyScalar(on(1));
    u.spotLightPos.value.set(p.spot.x, p.spot.y, p.spot.z);
    u.spotLightIntensity.value.set(...hex(p.spotC)).multiplyScalar(p.spotI * on(2));
    u.spotLightCosFalloff.value = Math.cos(M.rad(p.inner));
    u.spotLightCosTotal.value = Math.cos(M.rad(p.inner + p.width)); // 外錐 = 內錐角 + 衰減寬度
    for (let i = 0; i < 5; i++) u.uTerm.value[i] = stepK(pass.progress, i);

    const g = gizmo;
    g.pointDot.visible = !!on(1);
    g.spotDot.visible = g.cone.object.visible = !!on(2);
    g.pointDot.position.copy(u.pointLightPos.value);
    g.spotDot.position.copy(u.spotLightPos.value);
    (g.pointDot.material as THREE.MeshBasicMaterial).color.set(p.pointC).multiplyScalar(2);
    (g.spotDot.material as THREE.MeshBasicMaterial).color.set(p.spotC);
    const coneColor = new THREE.Color(p.spotC);
    g.cone.begin();
    const s: Vec3 = [p.spot.x, p.spot.y, p.spot.z], len = 0.7, a = M.rad(p.inner);
    const rim = (i: number): Vec3 => {
      const t = (i / 32) * 2 * Math.PI;
      return [s[0] + len * Math.sin(a) * Math.cos(t), s[1] - len * Math.cos(a), s[2] + len * Math.sin(a) * Math.sin(t)];
    };
    for (let i = 0; i < 32; i++) { g.cone.line(rim(i), rim(i + 1), coneColor); if (i % 8 === 0) g.cone.line(s, rim(i), coneColor); }
    g.cone.end();

    const pt = toWorld(probe.current.p), N = toWorldN(probe.current.n);
    const Lpos: Vec3 = p.vecLight === 'point' ? [p.point.x, p.point.y, p.point.z] : s;
    const L = p.vecLight === 'dir' ? M.normalize([-p.dirDir.x, -p.dirDir.y, -p.dirDir.z]) : M.normalize(M.sub(Lpos, pt));
    const E = M.normalize(M.sub(eyePos.toArray() as Vec3, pt));
    const R = M.sub(M.mulS(N, 2 * M.dot(N, L)), L);
    const H = M.normalize(M.add(L, E));
    const vecs: Record<VecName, Vec3> = { N, L, V: E, R, H };
    const blinn = pass.variant === 'blinn' || (pass.variant !== 'phong' && p.vecLight === 'dir');
    for (const k of Object.keys(vecs) as VecName[]) {
      g.arrows[k].set(pt, vecs[k], k === 'N' ? 0.75 : 0.6);
      g.arrows[k].object.visible = p.vectors && (k === 'R' ? !blinn : k === 'H' ? blinn : true);
    }
    g.hit.visible = p.vectors;
    g.hit.position.set(...pt);

    if (pass.slot === 0) publishReadouts(() => {
      const ndl = Math.max(M.dot(N, L), 0), ns = 0.4 * p.ns;
      const rv = Math.max(M.dot(R, E), 0), nh = Math.max(M.dot(N, H), 0);
      return [
        { kind: 'vec', name: 'N 白', v: N }, { kind: 'vec', name: 'L 黃', v: L }, { kind: 'vec', name: 'V 藍', v: E },
        { kind: 'vec', name: 'N·L', v: [ndl], note: '漫反射' },
        { kind: 'vec', name: '(R·V)^n', v: [rv ** ns], active: !blinn, note: `Phong 高光，R·V = ${rv.toFixed(3)}` },
        { kind: 'vec', name: '(N·H)^n', v: [nh ** ns], active: blinn, note: `Blinn-Phong 高光，N·H = ${nh.toFixed(3)}` },
        { kind: 'vec', name: 'n', v: [ns], note: `0.4 × Ns（作業的縮放）` },
      ];
    });
  };
  const TERM = ['環境光', '＋平行光漫反射', '＋平行光高光', '＋點光源', '＋聚光燈'];
  api.current.caption = (pass) => (pass.progress >= 5 ? '五項相加' : TERM[Math.floor(pass.progress)]);

  return (
    <>
      <Floor y={-0.62} />
      <primitive object={mesh} />
      <primitive object={gizmo.group} />
      {p.sky && <Skybox file={p.sky} />}
    </>
  );
}

export const phong: LabModule = {
  id: 'phong',
  title: 'Phong Shading',
  zh: '光照與著色',
  summary: '逐像素計算環境光、漫反射與鏡面反射，支援平行光、點光源、聚光燈。算式直接移植自作業的 phong_shading_demo.fs。',
  model: 'teapot',
  hint: '點擊模型可移動取樣點，數字鍵 0 到 3 切換光源；鎖定觀察點後再旋轉，可以看清楚 V 與 H',
  camera: { position: [0.35, 1.15, 3.9], target: [0, 0.14, 0], fov: 32 },
  steps: [
    { title: '環境光', tex: String.raw`I_a=K_a\,L_a`, text: '假設四面八方都有微弱且均勻的光，讓背光面不會全黑。HW4 把這一項乘上 1.5，角色模型的暗部會比較亮。' },
    { title: '平行光漫反射', tex: String.raw`I_d=K_d\,L\,\max(N\cdot L,0)`, text: '表面越正對光源，單位面積收到的光越多。N·L 小於 0 代表光從背面來，所以截成 0。' },
    { title: '平行光高光', tex: String.raw`H=\frac{L+V}{\lVert L+V\rVert},\quad I_s=K_s\,L\,\max(N\cdot H,0)^{n}`, text: '作業的平行光採用 Blinn-Phong：用半向量 H 取代反射向量 R。n 越大，亮點越小越銳利。' },
    { title: '點光源', tex: String.raw`I=\frac{I_p}{d^2}\left(K_d\max(N\cdot L,0)+K_s\max(R\cdot V,0)^n\right)`, text: '每個像素各自算出光源方向與距離，強度隨距離平方衰減。高光用原始的 Phong 反射向量 R。' },
    { title: '聚光燈', tex: String.raw`f=\operatorname{clamp}\!\left(\frac{\cos\theta-\cos\theta_t}{\cos\theta_f-\cos\theta_t},0,1\right)^{6}`, text: '內錐角內全亮，內外錐之間逐漸變暗。作業額外取 6 次方，讓光斑集中在中央。' },
  ],
  variants: [
    { id: 'hw3', name: 'HW3 原版', origin: 'HW3、HW4', note: '平行光用 Blinn-Phong，點光源與聚光燈用 Phong，逐像素計算。' },
    { id: 'phong', name: 'Phong', note: '三種光源都用反射向量 R·V。相同的 n 之下亮點較小。' },
    { id: 'blinn', name: 'Blinn-Phong', note: '三種光源都用半向量 N·H。相同的 n 之下亮點較大，掠射角時形狀較自然。' },
    { id: 'gouraud', name: 'Gouraud', note: '只在頂點算光照再內插。三角形少時高光會破碎或消失。' },
    { id: 'flat', name: 'Flat', note: '整個三角形共用一個面法向量，看得到每一片平面。' },
  ],
  compare: ['hw3', 'gouraud'],
  traits: [
    { label: '計算頻率', values: { hw3: '逐像素', phong: '逐像素', blinn: '逐像素', gouraud: '逐頂點', flat: '逐像素' } },
    { label: '法向量', values: { hw3: '內插後正規化', phong: '內插後正規化', blinn: '內插後正規化', gouraud: '頂點法向量', flat: '面法向量' } },
    { label: '高光', values: { hw3: '平行光 N·H，其餘 R·V', phong: 'R·V', blinn: 'N·H', gouraud: '同 HW3', flat: '同 HW3' } },
  ],
  code: [
    { label: 'phong_shading_demo.fs', origin: 'HW3', lang: 'glsl', source: hw3Fs },
    { label: 'phong_shading_demo.vs', origin: 'HW3', lang: 'glsl', source: hw3Vs },
    { label: '光源設定', origin: 'HW3', lang: 'cpp', source: hw3Lights },
    { label: 'phong_shading_demo.fs', origin: 'HW4', lang: 'glsl', source: hw4Fs },
    { label: 'phong.glsl.ts', origin: '網站', lang: 'typescript', source: glslSrc },
    { label: 'phong.tsx', origin: '網站', lang: 'typescript', source: selfSrc },
  ],
  Scene,
};
