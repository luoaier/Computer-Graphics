import { useControls } from 'leva';
import { useEffect, useMemo, type RefObject } from 'react';
import * as THREE from 'three';
import * as M from '../lib/mat4';
import type { Mat4, Vec3 } from '../lib/mat4';
import { bounds } from '../lib/mesh';
import { ACCENT, AXIS, Floor, Segments, toGeometry, useModel } from '../lab/shared';
import { publishReadouts, stepK } from '../lab/store';
import type { LabModule, Pass, SceneApi } from '../lab/types';
import hw1Cpu from '../homework/hw1_apply_transform_cpu.cpp?raw';
import hw2Mvp from '../homework/hw2_mvp.cpp?raw';
import hw3Mvp from '../homework/hw3_mvp.cpp?raw';
import mat4Src from '../lib/mat4.ts?raw';
import selfSrc from './transform.tsx?raw';

const vert = /* glsl */ `
uniform mat4 MVP;
uniform mat4 uNormal;
uniform bool uPretransformed;   // true：頂點已在 CPU 乘完 MVP（HW1 的做法）
in vec3 kd;
out vec3 vN;
out vec3 vKd;
void main() {
  gl_Position = uPretransformed ? vec4(position, 1.0) : MVP * vec4(position, 1.0);
  vN = mat3(uNormal) * normal;
  vKd = kd;
}`;
const frag = /* glsl */ `
uniform bool uShade;
in vec3 vN;
in vec3 vKd;
out vec4 FragColor;
void main() {
  // HW2 直接輸出 Kd；開啟輔助明暗時加上固定方向的漫反射，方便看出形狀
  float d = uShade ? 0.35 + 0.65 * max(dot(normalize(vN), normalize(vec3(0.4, 0.8, 0.6))), 0.0) : 1.0;
  FragColor = vec4(vKd * d, 1.0);
}`;

type Op = 'S' | 'Rx' | 'Ry' | 'T';
/** 套用順序（由先到後）。寫成矩陣乘法時，先套用的在最右邊。 */
const ORDER: Record<string, Op[]> = {
  trs: ['S', 'Rx', 'Ry', 'T'],
  yx: ['S', 'Ry', 'Rx', 'T'],
  srt: ['T', 'Ry', 'Rx', 'S'],
  cpu: ['S', 'Rx', 'Ry', 'T'],
};
const OP_NAME: Record<Op, string> = { S: '縮放 S', Rx: '繞 X 軸 Rx', Ry: '繞 Y 軸 Ry', T: '平移 T' };
const OP_COLOR: Record<Op, THREE.Color> = {
  S: new THREE.Color('#b9b9b9'), Rx: new THREE.Color(AXIS.x), Ry: new THREE.Color(AXIS.y), T: new THREE.Color(ACCENT),
};
const AXES = [new THREE.Color(AXIS.x), new THREE.Color(AXIS.y), new THREE.Color(AXIS.z)];

function Scene({ api }: { api: RefObject<SceneApi> }) {
  const p = useControls({
    t: { value: { x: 1.2, y: 0.4, z: 0 }, step: 0.05, label: '平移 T' },
    rotY: { value: 40, min: -180, max: 180, step: 1, label: 'Ry 角度' },
    rotX: { value: 30, min: -180, max: 180, step: 1, label: 'Rx 角度' },
    s: { value: 1, min: 0.05, max: 3, step: 0.01, label: '縮放倍率' },
    shade: { value: true, label: '輔助明暗' },
    guides: { value: true, label: '各階段外框' },
  });
  const model = useModel();
  const three = useMemo(() => {
    const geo = toGeometry(model);
    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: vert, fragmentShader: frag, side: THREE.DoubleSide,
      uniforms: {
        MVP: { value: new THREE.Matrix4() }, uNormal: { value: new THREE.Matrix4() },
        uShade: { value: true }, uPretransformed: { value: false },
      },
    });
    const gpu = new THREE.Mesh(geo, mat);
    const cpuGeo = geo.clone();
    (cpuGeo.attributes.position as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    const cpu = new THREE.Mesh(cpuGeo, mat);
    gpu.frustumCulled = cpu.frustumCulled = false;
    const b = bounds(model.data.positions);
    return { geo, cpuGeo, mat, gpu, cpu, b, seg: new Segments(120) };
  }, [model]);
  useEffect(() => () => { three.geo.dispose(); three.cpuGeo.dispose(); three.mat.dispose(); three.seg.dispose(); }, [three]);

  api.current.prepare = (pass: Pass) => {
    const order = ORDER[pass.variant] ?? ORDER.trs;
    const make = (op: Op, k: number): Mat4 => {
      // HW2 / HW3 的模型固定先放大 1.5 倍，再乘滾輪倍率
      if (op === 'S') { const s = 1 + (1.5 * p.s - 1) * k; return M.scale([s, s, s]); }
      if (op === 'Rx') return M.rotateX(M.rad(p.rotX) * k);
      if (op === 'Ry') return M.rotateY(M.rad(p.rotY) * k);
      return M.translate([p.t.x * k, p.t.y * k, p.t.z * k]);
    };
    const partial = (progress: number) =>
      order.reduce((acc, op, i) => M.mul(make(op, stepK(progress, i)), acc), M.identity());

    const model3 = partial(pass.progress);
    const V = pass.camera.matrixWorldInverse.elements as unknown as Mat4;
    const P = pass.camera.projectionMatrix.elements as unknown as Mat4;
    const MVP = M.mulAll(P, V, model3);
    const u = three.mat.uniforms;
    const isCpu = pass.variant === 'cpu';
    u.MVP.value.fromArray(MVP);
    u.uNormal.value.fromArray(M.normalMatrix(model3));
    u.uShade.value = p.shade;
    u.uPretransformed.value = isCpu;
    three.gpu.visible = !isCpu;
    three.cpu.visible = isCpu;
    if (isCpu) {
      const a = three.cpuGeo.attributes.position as THREE.BufferAttribute;
      M.applyTransformCPU(model.data.positions, a.array as Float32Array, MVP);
      a.needsUpdate = true;
    }

    const seg = three.seg;
    seg.begin();
    if (p.guides) {
      const { min, max } = three.b;
      const drawBox = (m: Mat4, color: THREE.Color) => {
        const c = Array.from({ length: 8 }, (_, i) =>
          M.mulVec(m, [i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2], 1]));
        for (let i = 0; i < 8; i++) for (const bit of [1, 2, 4]) if (!(i & bit)) seg.line(c[i], c[i | bit], color);
      };
      drawBox(M.identity(), new THREE.Color('#6a6d70'));
      order.forEach((op, i) => { if (pass.progress > i) drawBox(partial(Math.min(i + 1, pass.progress)), OP_COLOR[op]); });
      const o = M.mulVec(model3, [0, 0, 0, 1]);
      ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as Vec3[]).forEach((e, i) =>
        seg.line(o, M.mulVec(model3, [e[0] * 0.9, e[1] * 0.9, e[2] * 0.9, 1]), AXES[i]));
    }
    seg.end();

    if (pass.slot === 0) {
      const now = Math.min(Math.floor(pass.progress), 3);
      publishReadouts(() => [
        ...[...order].reverse().map((op) => {
          const i = order.indexOf(op);
          return { kind: 'matrix' as const, name: op, m: make(op, stepK(pass.progress, i)), active: pass.progress < 4 && i === now };
        }),
        { kind: 'matrix', name: 'M', m: model3, note: `${[...order].reverse().join(' · ')}` },
      ]);
    }
  };
  api.current.caption = (pass) => {
    const order = ORDER[pass.variant] ?? ORDER.trs;
    const expr = `M = ${[...order].reverse().join(' · ')}`;
    return pass.progress >= 4 ? expr : `${expr}　目前：${OP_NAME[order[Math.floor(pass.progress)]]}`;
  };

  return (
    <>
      <Floor y={-0.001} />
      <primitive object={three.gpu} />
      <primitive object={three.cpu} />
      <primitive object={three.seg.object} />
    </>
  );
}

export const transform: LabModule = {
  id: 'transform',
  title: '3D Transformation',
  zh: '三維變換',
  summary: '用 4×4 齊次矩陣描述縮放、旋轉與平移，再依序相乘成一個 world matrix。矩陣乘法不可交換，順序一換結果就不同。',
  model: 'cube',
  hint: '拖曳旋轉視角，滾輪縮放',
  camera: { position: [2.6, 2.2, 5], target: [0.5, 0.2, 0], fov: 38 },
  steps: [
    { title: '縮放 S', tex: String.raw`S=\begin{bmatrix}s&0&0&0\\0&s&0&0\\0&0&s&0\\0&0&0&1\end{bmatrix},\quad s=1.5\cdot k`,
      text: '最右邊的矩陣最先作用在頂點上。作業把正規化後邊長為 1 的模型先放大 1.5 倍，再乘上滾輪控制的倍率 k。' },
    { title: '繞 X 軸旋轉 Rx', tex: String.raw`R_x=\begin{bmatrix}1&0&0&0\\0&\cos\theta&-\sin\theta&0\\0&\sin\theta&\cos\theta&0\\0&0&0&1\end{bmatrix}`,
      text: '模型在自己的原點上下翻轉。這時模型中心仍在世界原點，所以是自轉。' },
    { title: '繞 Y 軸旋轉 Ry', tex: String.raw`R_y=\begin{bmatrix}\cos\phi&0&\sin\phi&0\\0&1&0&0\\-\sin\phi&0&\cos\phi&0\\0&0&0&1\end{bmatrix}`,
      text: '接著繞世界的 Y 軸左右旋轉。Ry 放在 Rx 左邊，左右拖曳時模型會一直繞著垂直軸轉，操作起來比較直覺。' },
    { title: '平移 T', tex: String.raw`T=\begin{bmatrix}1&0&0&t_x\\0&1&0&t_y\\0&0&1&t_z\\0&0&0&1\end{bmatrix},\quad M=T\,R_y\,R_x\,S`,
      text: '最後才移到指定位置。平移量放在第四欄，需要齊次座標 w = 1 才能和旋轉、縮放寫成同一種矩陣乘法。' },
  ],
  variants: [
    { id: 'trs', name: 'T·Ry·Rx·S（GPU）', origin: 'HW3', note: '作業的順序。頂點著色器對每個頂點乘一次 MVP。' },
    { id: 'cpu', name: 'T·Ry·Rx·S（CPU）', origin: 'HW1', note: '用 HW1 的 ApplyTransformCPU，在 JavaScript 逐頂點乘 MVP 並除以 w，每幀重新上傳頂點。畫面相同，CPU 時間較高。' },
    { id: 'yx', name: 'T·Rx·Ry·S', note: '交換兩個旋轉。兩個角度都不為 0 時，朝向會不同。' },
    { id: 'srt', name: 'S·Rx·Ry·T', note: '完全反過來，先平移再旋轉。模型會繞著世界原點公轉，平移量也被縮放影響。' },
  ],
  compare: ['trs', 'srt'],
  traits: [
    { label: '第一個作用', values: { trs: '縮放', cpu: '縮放', yx: '縮放', srt: '平移' } },
    { label: '旋轉中心', values: { trs: '模型中心', cpu: '模型中心', yx: '模型中心', srt: '世界原點' } },
    { label: '實際平移量', values: { trs: 't', cpu: 't', yx: 't', srt: 'S·Rx·Ry·t' } },
    { label: '頂點運算位置', values: { trs: 'GPU', cpu: 'CPU，每幀上傳', yx: 'GPU', srt: 'GPU' } },
  ],
  code: [
    { label: 'CG_HW3.cpp', origin: 'HW3', lang: 'cpp', source: hw3Mvp },
    { label: 'CG_HW2.cpp', origin: 'HW2', lang: 'cpp', source: hw2Mvp },
    { label: 'ApplyTransformCPU', origin: 'HW1（老師提供）', lang: 'cpp', source: hw1Cpu },
    { label: 'mat4.ts', origin: '網站', lang: 'typescript', source: mat4Src },
    { label: 'transform.tsx', origin: '網站', lang: 'typescript', source: selfSrc },
  ],
  Scene,
};
