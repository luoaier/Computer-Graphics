import { useControls } from 'leva';
import { useEffect, useMemo, type RefObject } from 'react';
import * as THREE from 'three';
import * as M from '../lib/mat4';
import type { Mat4, Vec3, Vec4 } from '../lib/mat4';
import { ACCENT, AXIS, toGeometry, useModel } from '../lab/shared';
import { publishReadouts, stepK } from '../lab/store';
import type { LabModule, Pass, SceneApi } from '../lab/types';
import hw1Scene from '../homework/hw1_setup_scene.cpp?raw';
import hw1Cpu from '../homework/hw1_apply_transform_cpu.cpp?raw';
import hw2Camera from '../homework/hw2_camera.cpp?raw';
import hw2Vs from '../homework/hw2_vis_material.vs.glsl?raw';
import mat4Src from '../lib/mat4.ts?raw';
import selfSrc from './projection.tsx?raw';

const vert = /* glsl */ `
uniform mat4 uM;          // 物件的 world matrix
uniform mat4 uV;          // 被觀察相機的 view matrix
uniform mat4 uP;          // 被觀察相機的 projection matrix
uniform mat4 uDisplay[5]; // 只為了觀看：把每個空間擺到畫面中央
uniform float uK[5];      // 各步驟完成度
uniform float uWRef;      // 裁切空間是 4D，畫的時候統一除以這個常數
uniform float uAspect;
uniform bool uInset;      // true：畫被觀察相機真正看到的影像
in vec3 kd;
out vec3 vN;
out vec3 vKd;
out vec4 vClip;

vec3 show(int i, vec3 p) { return (uDisplay[i] * vec4(p, 1.0)).xyz; }

void main() {
  vec4 world = uM * vec4(position, 1.0);
  vec4 view = uV * world;
  vec4 clip = uP * view;
  vClip = clip;
  vN = mat3(uM) * normal;
  vKd = kd;
  if (uInset) { gl_Position = clip; return; }

  // NDC 是左手座標，直接畫會前後顛倒，所以顯示時把 z 反向
  float w = max(clip.w, 1e-3);
  vec3 ndc = clip.xyz / w;
  vec3 p = show(0, world.xyz);
  p = mix(p, show(1, view.xyz), uK[0]);
  p = mix(p, show(2, vec3(clip.xy, -clip.z) / uWRef), uK[1]);
  p = mix(p, show(3, vec3(ndc.xy, -ndc.z)), uK[3]);
  p = mix(p, show(4, vec3(ndc.x * uAspect, ndc.y, -ndc.z * 0.01)), uK[4]);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  // 壓平後 3D 位置幾乎重疊，改用原本的深度排前後
  gl_Position.z += uK[4] * 0.05 * clip.z / uWRef * gl_Position.w;
#ifdef POINT
  gl_PointSize = 11.0;
#endif
}`;
const frag = /* glsl */ `
uniform float uK[5];
uniform float uShade;
uniform bool uInset;
in vec3 vN;
in vec3 vKd;
in vec4 vClip;
out vec4 FragColor;
void main() {
  vec3 c = vKd;
  if (uShade > 0.5) {
    float d = 0.35 + 0.65 * max(dot(normalize(vN), normalize(vec3(0.4, 0.8, 0.6))), 0.0);
    c *= d;
    // 裁切測試：-w <= x, y, z <= w
    bool outside = any(greaterThan(abs(vClip.xyz), vec3(vClip.w)));
    if (outside && !uInset) {
      if (uK[2] >= 0.999) discard;
      c = mix(c, vec3(0.94, 0.25, 0.3), smoothstep(0.0, 0.35, uK[2]));
      // 用棋盤網點逐漸淡出
      if (fract(dot(floor(gl_FragCoord.xy), vec2(0.5, 0.25))) < (uK[2] - 0.35) * 1.5) discard;
    }
  }
#ifdef POINT
  if (length(gl_PointCoord - 0.5) > 0.5) discard;
#endif
  FragColor = vec4(c, 1.0);
}`;

const CUBE_EDGES = Array.from({ length: 8 }, (_, i) => [1, 2, 4].filter((b) => !(i & b)).map((b) => [i, i | b])).flat();
const SUBDIV = 24;

function Scene({ api }: { api: RefObject<SceneApi> }) {
  const p = useControls({
    fovy: { value: 40, min: 10, max: 110, step: 1, label: '垂直視角 fovy' },
    aspect: { value: 1.33, min: 0.5, max: 2.4, step: 0.01, label: '寬高比' },
    near: { value: 1, min: 0.1, max: 3, step: 0.05, label: '近平面 near' },
    far: { value: 8, min: 4, max: 20, step: 0.1, label: '遠平面 far' },
    eye: { value: { x: 0, y: 1, z: 5 }, step: 0.05, label: '相機位置' },
    probe: { value: { x: 0.75, y: 0.4, z: 0 }, step: 0.05, label: '追蹤點' },
  });
  const model = useModel();

  const three = useMemo(() => {
    const shared = {
      uV: { value: new THREE.Matrix4() }, uP: { value: new THREE.Matrix4() },
      uDisplay: { value: Array.from({ length: 5 }, () => new THREE.Matrix4()) },
      uK: { value: [0, 0, 0, 0, 0] }, uWRef: { value: 1 }, uAspect: { value: 1 }, uInset: { value: false },
    };
    const material = (shade: number, m: Mat4, defines = {}) => new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: vert, fragmentShader: frag, side: THREE.DoubleSide, defines,
      uniforms: { ...shared, uM: { value: new THREE.Matrix4().fromArray(m) }, uShade: { value: shade } },
    });
    const colored = (pos: number[], col: number[]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      g.setAttribute('kd', new THREE.Float32BufferAttribute(col, 3));
      return g;
    };
    const group = new THREE.Group();

    // 三個距離不同、大小相同的物件：看得出近大遠小
    const tint: Vec3[] = [[0.91, 0.53, 0.18], [0.72, 0.74, 0.76], [0.36, 0.6, 0.86]];
    const spots: Vec3[] = [[-1.1, 0, 1.9], [0.1, 0, 0], [1.25, 0, -1.9]];
    const geos = tint.map((t) => toGeometry(model, t));
    geos.forEach((g, i) => group.add(new THREE.Mesh(g, material(1, M.mul(M.translate(spots[i]), M.rotateY(0.5))))));

    // 地面格線與視錐：切成小段，才能在透視除法途中正確彎曲
    const gp: number[] = [], gc: number[] = [];
    for (let i = -6; i <= 6; i++) for (let k = 0; k < SUBDIV; k++) {
      const a = -3 + (6 * k) / SUBDIV, b = -3 + (6 * (k + 1)) / SUBDIV, c = i / 2;
      gp.push(c, -0.5, a, c, -0.5, b, a, -0.5, c, b, -0.5, c);
      for (let j = 0; j < 4; j++) gc.push(0.5, 0.51, 0.53);
    }
    const grid = new THREE.LineSegments(colored(gp, gc), material(1, M.identity()));
    const n = CUBE_EDGES.length * SUBDIV * 2 * 3;
    const frustum = new THREE.LineSegments(colored(new Array(n).fill(0), new Array(n).fill(1)), material(0, M.identity()));
    const eyeLines = new THREE.LineSegments(colored(new Array(24).fill(0), new Array(24).fill(0.55)), material(0, M.identity()));
    const c = new THREE.Color('#ffffff');
    const probe = new THREE.Points(colored([0, 0, 0], [c.r, c.g, c.b]), material(0, M.identity(), { POINT: '' }));
    (probe.material as THREE.Material).depthTest = false;
    probe.renderOrder = 5;
    group.add(grid, frustum, eyeLines, probe);
    group.traverse((o) => { o.frustumCulled = false; });
    return { shared, group, frustum, eyeLines, probe, grid };
  }, [model]);
  useEffect(() => () => three.group.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    (m.material as THREE.Material | undefined)?.dispose();
  }), [three]);

  const eye: Vec3 = [p.eye.x, p.eye.y, p.eye.z];
  const dist = M.length(eye);
  const matrices = (variant: string) => {
    const V = M.lookAt(eye, [0, 0, 0], [0, 1, 0]);
    const ortho = variant === 'ortho';
    // 正交投影的高度取「注視點所在距離」的透視高度，兩者在該平面上大小相同
    const P = ortho
      ? M.orthographic(dist * Math.tan(M.rad(p.fovy) / 2), p.aspect, p.near, p.far)
      : M.perspective(M.rad(p.fovy), p.aspect, p.near, p.far);
    return { V, P, ortho };
  };

  api.current.prepare = (pass: Pass) => {
    const { V, P, ortho } = matrices(pass.variant);
    const s = three.shared;
    const mid = (p.near + p.far) / 2;
    const wRef = ortho ? 1 : p.far;
    s.uV.value.fromArray(V);
    s.uP.value.fromArray(P);
    s.uWRef.value = wRef;
    s.uAspect.value = p.aspect;
    s.uInset.value = false;
    for (let i = 0; i < 5; i++) s.uK.value[i] = stepK(pass.progress, i);
    const size = 1.5;
    s.uDisplay.value[1].fromArray(M.translate([0, 0, mid]));
    s.uDisplay.value[2].fromArray(M.mul(M.scale([size, size, size]), M.translate([0, 0, ortho ? 0 : 0.5])));
    s.uDisplay.value[3].fromArray(M.scale([size, size, size]));
    s.uDisplay.value[4].fromArray(M.scale([size, size, size]));

    // 視錐八個角：NDC 立方體的角乘上 (PV) 的反矩陣
    const inv = M.inverse(M.mul(P, V));
    const corner = Array.from({ length: 8 }, (_, i) => {
      const h = M.mulVec(inv, [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1, 1]);
      return [h[0] / h[3], h[1] / h[3], h[2] / h[3]] as Vec3;
    });
    const pos = three.frustum.geometry.attributes.position as THREE.BufferAttribute;
    const col = three.frustum.geometry.attributes.kd as THREE.BufferAttribute;
    const nearC = new THREE.Color(ACCENT), farC = new THREE.Color(AXIS.z), side = new THREE.Color('#a9acaf');
    let v = 0;
    for (const [a, b] of CUBE_EDGES) {
      const c = a & 4 && b & 4 ? farC : !(a & 4) && !(b & 4) ? nearC : side;
      for (let k = 0; k < SUBDIV; k++) for (const t of [k / SUBDIV, (k + 1) / SUBDIV]) {
        pos.setXYZ(v, ...M.add(corner[a], M.mulS(M.sub(corner[b], corner[a]), t)));
        col.setXYZ(v++, c.r, c.g, c.b);
      }
    }
    pos.needsUpdate = col.needsUpdate = true;
    const ep = three.eyeLines.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < 4; i++) { ep.setXYZ(i * 2, ...eye); ep.setXYZ(i * 2 + 1, ...corner[i]); }
    ep.needsUpdate = true;
    three.frustum.visible = three.probe.visible = true;
    three.eyeLines.visible = !ortho && pass.progress <= 1; // 相機位置的 w = 0，投影後不存在
    (three.probe.geometry.attributes.position as THREE.BufferAttribute).setXYZ(0, p.probe.x, p.probe.y, p.probe.z).needsUpdate = true;

    if (pass.slot === 0) publishReadouts(() => {
      const world: Vec4 = [p.probe.x, p.probe.y, p.probe.z, 1];
      const view = M.mulVec(V, world), clip = M.mulVec(P, view);
      const ndc = clip.slice(0, 3).map((c) => c / clip[3]);
      const [W, H] = [600 * p.aspect, 600];
      const at = pass.progress >= 5 ? -1 : Math.floor(pass.progress);
      const inside = clip.slice(0, 3).every((c) => Math.abs(c) <= clip[3]);
      return [
        { kind: 'vec', name: 'world', v: world },
        { kind: 'vec', name: 'view', v: view, active: at === 0 },
        { kind: 'vec', name: 'clip', v: clip, active: at === 1 || at === 2, note: inside ? '在視錐內' : '在視錐外，會被裁切' },
        { kind: 'vec', name: 'NDC', v: ndc, active: at === 3, note: `除以 w = ${clip[3].toFixed(2)}` },
        { kind: 'vec', name: 'screen', v: [(ndc[0] * 0.5 + 0.5) * W, (ndc[1] * 0.5 + 0.5) * H], active: at === 4, note: `視窗 ${W.toFixed(0)}×${H}` },
        { kind: 'matrix', name: 'V', m: V, active: at === 0 },
        { kind: 'matrix', name: 'P', m: P, active: at === 1 },
      ];
    });
  };
  api.current.prepareInset = () => {
    three.shared.uInset.value = true;
    three.frustum.visible = three.eyeLines.visible = three.probe.visible = false;
    return { aspect: p.aspect };
  };
  const NAMES = ['世界空間 → 觀察空間', '觀察空間 → 裁切空間', '裁切測試', '裁切空間 → NDC', 'NDC → 螢幕'];
  api.current.caption = (pass) => (pass.progress >= 5 ? '螢幕座標' : pass.progress === 0 ? '世界空間' : NAMES[Math.floor(pass.progress)]);

  return <primitive object={three.group} />;
}

export const projection: LabModule = {
  id: 'projection',
  title: 'Perspective Projection',
  zh: '透視投影',
  summary: '把 3D 世界壓到 2D 螢幕。畫面中的視錐是另一台被觀察的相機，逐步執行可以看到整個空間依序變形成 NDC 立方體。右下角小畫面是那台相機看到的影像。',
  model: 'teapot',
  initial: 0,
  hint: '拖曳旋轉視角；播放動畫看視錐變成立方體',
  camera: { position: [6.4, 3.6, 7], target: [0, 0, 1], fov: 36 },
  steps: [
    { title: '觀察變換 V', tex: String.raw`V=\begin{bmatrix}s_x&s_y&s_z&-s\cdot e\\u_x&u_y&u_z&-u\cdot e\\-f_x&-f_y&-f_z&f\cdot e\\0&0&0&1\end{bmatrix}`,
      text: '用 lookAt 建立相機座標軸：f 朝向目標、s 朝右、u 朝上。乘上 V 之後，相機位於原點並看向 -z。' },
    { title: '投影變換 P', tex: String.raw`P=\begin{bmatrix}\frac{1}{a\tan(\theta/2)}&0&0&0\\0&\frac{1}{\tan(\theta/2)}&0&0\\0&0&-\frac{f+n}{f-n}&-\frac{2fn}{f-n}\\0&0&-1&0\end{bmatrix}`,
      text: '乘上 P 後進入裁切空間。最後一列讓 w 等於 -z，也就是到相機的深度。裁切空間是四維的，畫面上統一除以常數 far 才畫得出來。' },
    { title: '裁切測試', tex: String.raw`-w\le x\le w,\quad -w\le y\le w,\quad -w\le z\le w`,
      text: '超出範圍的部分先轉成紅色再消失。裁切要在除以 w 之前做，否則相機後方 w 小於 0 的點會翻到畫面前方。' },
    { title: '透視除法', tex: String.raw`(x_n,y_n,z_n)=\left(\tfrac{x}{w},\tfrac{y}{w},\tfrac{z}{w}\right)`,
      text: '近大遠小就發生在這一步。離相機越遠，w 越大，除完就越小，視錐因此變成邊長 2 的立方體。HW1 的 ApplyTransformCPU 在 CPU 做了同一件事。' },
    { title: '視埠變換', tex: String.raw`x_s=\tfrac{x_n+1}{2}W,\quad y_s=\tfrac{y_n+1}{2}H`,
      text: '最後把 NDC 拉伸到視窗大小，對應作業裡的 glViewport(0, 0, w, h)。z 只留下來做深度測試。' },
  ],
  variants: [
    { id: 'persp', name: '透視投影', origin: 'HW1、HW2', note: 'glm::perspective。w 等於深度，遠的物體會變小。' },
    { id: 'ortho', name: '正交投影', note: '網站新增的對照組。w 固定為 1，透視除法沒有作用，三個模型看起來一樣大。' },
  ],
  compare: ['persp', 'ortho'],
  traits: [
    { label: 'clip.w', values: { persp: '-z（深度）', ortho: '1' } },
    { label: '可視體積', values: { persp: '截頭金字塔', ortho: '長方體' } },
    { label: '近大遠小', values: { persp: '有', ortho: '沒有' } },
    { label: 'NDC 深度分布', values: { persp: '非線性，集中在近平面', ortho: '線性' } },
    { label: '平行線', values: { persp: '會交於消失點', ortho: '保持平行' } },
  ],
  code: [
    { label: 'SetupScene', origin: 'HW1（老師提供）', lang: 'cpp', source: hw1Scene },
    { label: 'ApplyTransformCPU', origin: 'HW1（老師提供）', lang: 'cpp', source: hw1Cpu },
    { label: 'camera.cpp', origin: 'HW2', lang: 'cpp', source: hw2Camera },
    { label: 'vis_material.vs', origin: 'HW2', lang: 'glsl', source: hw2Vs },
    { label: 'mat4.ts', origin: '網站', lang: 'typescript', source: mat4Src },
    { label: 'projection.tsx', origin: '網站', lang: 'typescript', source: selfSrc },
  ],
  Scene,
};
