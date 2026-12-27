import { useControls } from 'leva';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import * as M from '../lib/mat4';
import type { Mat4 } from '../lib/mat4';
import { createSphere, parseObj } from '../lib/mesh';
import { toGeometry, usePanorama } from '../lab/shared';
import { publishReadouts, stepK } from '../lab/store';
import type { LabModule, Pass, SceneApi } from '../lab/types';
import { texFrag, texVert } from './texture.glsl';
import glslSrc from './texture.glsl.ts?raw';
import hw3Tex from '../homework/hw3_imagetexture.cpp?raw';
import hw3Sky from '../homework/hw3_skybox_sphere.cpp?raw';
import hw3Fs from '../homework/hw3_phong.fs.glsl?raw';
import selfSrc from './texture.tsx?raw';

const METHOD: Record<string, number> = { nearest: 0, bilinear: 1, trilinear: 2, hw3: 3, aniso: 3 };
const WRAP = [THREE.RepeatWrapping, THREE.ClampToEdgeWrapping, THREE.MirroredRepeatWrapping];

/** 程式產生的測試貼圖：每格標上編號，能看出方向、鏡射與模糊程度 */
function drawTestCard() {
  const n = 512, k = 8, s = n / k;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const c = cv.getContext('2d')!;
  for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) {
    const dark = (x + y) % 2;
    c.fillStyle = dark ? '#23262a' : '#e6e2da';
    c.fillRect(x * s, y * s, s, s);
    c.fillStyle = dark ? '#e8862e' : '#23262a';
    c.font = `600 ${s * 0.42}px "IBM Plex Mono", monospace`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(`${'ABCDEFGH'[x]}${k - y}`, (x + 0.5) * s, (y + 0.54) * s);
  }
  return cv;
}

function Scene({ api }: { api: RefObject<SceneApi> }) {
  const p = useControls({
    surface: { value: 'plane', options: { '地面（看遠處閃爍）': 'plane', 'TexCube（HW3）': 'cube', '全景球（HW3，從外側看）': 'sphere' }, label: '表面' },
    image: { value: 'card', options: { 測試圖卡: 'card', photostudio_02: 'photostudio_02.webp', sunflowers: 'sunflowers.webp', veranda: 'veranda.webp' }, label: '貼圖' },
    size: { value: 512, options: { '512（原尺寸）': 512, 128: 128, 32: 32, 16: 16 }, label: '貼圖解析度' },
    repeat: { value: 6, min: 0.5, max: 24, step: 0.5, label: 'UV 倍率' },
    wrap: { value: 0, options: { GL_REPEAT: 0, GL_CLAMP_TO_EDGE: 1, GL_MIRRORED_REPEAT: 2 }, label: '環繞模式' },
    bias: { value: 0, min: -3, max: 4, step: 0.1, label: 'LOD bias' },
    flip: { value: true, label: 'cv::flip 垂直翻轉' },
    showMip: { value: false, label: '標示 mip 層級' },
    shade: { value: true, label: '套用光照' },
  });
  const gl = useThree((s) => s.gl);
  const pano = usePanorama(p.image === 'card' ? 'photostudio_02.webp' : p.image);
  const cubeObj = useLoader(THREE.FileLoader, `${import.meta.env.BASE_URL}models/TexCube.obj`) as string;

  const tex = useMemo(() => {
    const src = p.image === 'card' ? drawTestCard() : (pano.image as HTMLImageElement);
    const ratio = src.width / src.height;
    const cv = document.createElement('canvas');
    cv.height = p.size; cv.width = p.size * ratio;
    const c = cv.getContext('2d')!;
    c.imageSmoothingQuality = 'high';
    c.drawImage(src, 0, 0, cv.width, cv.height);
    const make = (anisotropy: number) => {
      const t = new THREE.CanvasTexture(cv);
      t.flipY = p.flip; // 對應 cv::flip(texImage, texImage, 0)
      t.wrapS = t.wrapT = WRAP[p.wrap];
      t.magFilter = THREE.LinearFilter;
      t.minFilter = THREE.LinearMipmapLinearFilter; // 作業的 GL_LINEAR_MIPMAP_LINEAR
      t.generateMipmaps = true;
      t.anisotropy = anisotropy;
      return t;
    };
    return { iso: make(1), aniso: make(gl.capabilities.getMaxAnisotropy()), w: cv.width, h: cv.height };
  }, [p.image, pano, p.size, p.flip, p.wrap, gl]);
  useEffect(() => () => { tex.iso.dispose(); tex.aniso.dispose(); }, [tex]);

  const mats = useMemo(() => {
    const uniforms = {
      worldMatrix: { value: new THREE.Matrix4() }, MVP: { value: new THREE.Matrix4() }, mapKd: { value: null as THREE.Texture | null },
      uRepeat: { value: new THREE.Vector2() }, uWrap: { value: 0 }, uLodBias: { value: 0 },
      uShowMip: { value: false }, uShade: { value: true }, uK: { value: [1, 1, 1, 1, 1, 1] },
    };
    const byMethod = [0, 1, 2, 3].map((METHOD) => new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: texVert, fragmentShader: texFrag, defines: { METHOD }, uniforms, side: THREE.DoubleSide,
    }));
    return { uniforms, byMethod };
  }, []);
  useEffect(() => () => mats.byMethod.forEach((m) => m.dispose()), [mats]);

  const { mesh, marker, world } = useMemo(() => {
    let g: THREE.BufferGeometry, world: Mat4;
    if (p.surface === 'plane') {
      g = new THREE.PlaneGeometry(16, 16, 1, 1).rotateX(-Math.PI / 2);
      world = M.translate([0, -0.6, -4]);
    } else if (p.surface === 'cube') {
      g = toGeometry({ data: parseObj(cubeObj), kd: {} });
      world = M.mulAll(M.rotateY(0.6), M.scale([1.7, 1.7, 1.7]));
    } else {
      const data = createSphere(36, 18, 1);
      for (let i = 1; i < data.uvs.length; i += 2) data.uvs[i] = 1 - data.uvs[i];
      g = toGeometry({ data, kd: {} });
      world = M.identity();
    }
    const m = new THREE.Mesh(g, mats.byMethod[3]);
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.matrix.fromArray(world);
    const marker = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), new THREE.MeshBasicMaterial({ color: '#e8862e', depthTest: false }));
    marker.renderOrder = 5;
    marker.visible = false;
    return { mesh: m, marker, world };
  }, [p.surface, cubeObj, mats]);
  useEffect(() => () => { mesh.geometry.dispose(); marker.geometry.dispose(); marker.material.dispose(); }, [mesh, marker]);
  const probe = useRef<[number, number]>([0.31, 0.62]);

  api.current.pick = (ray) => {
    mesh.matrixWorld.fromArray(world);
    const hit = ray.intersectObject(mesh)[0];
    if (!hit?.uv) return;
    probe.current = [hit.uv.x, hit.uv.y];
    marker.position.copy(hit.point);
    marker.visible = true;
  };

  api.current.prepare = (pass: Pass) => {
    const u = mats.uniforms;
    const V = pass.camera.matrixWorldInverse.elements as unknown as Mat4;
    const P = pass.camera.projectionMatrix.elements as unknown as Mat4;
    const r = p.surface === 'plane' ? p.repeat : p.repeat / 6;
    mesh.material = mats.byMethod[METHOD[pass.variant] ?? 3];
    u.worldMatrix.value.fromArray(world);
    u.MVP.value.fromArray(M.mulAll(P, V, world));
    u.mapKd.value = pass.variant === 'aniso' ? tex.aniso : tex.iso;
    u.uRepeat.value.set(r, r);
    u.uWrap.value = p.wrap;
    u.uLodBias.value = p.bias;
    u.uShowMip.value = p.showMip;
    u.uShade.value = p.shade;
    for (let i = 0; i < 6; i++) u.uK.value[i] = stepK(pass.progress, i);

    if (pass.slot === 0) publishReadouts(() => {
      const uv = [probe.current[0] * r, probe.current[1] * r];
      const w1 = (x: number) => (p.wrap === 1 ? Math.min(Math.max(x, 0), 1) : p.wrap === 2 ? 1 - Math.abs((((x % 2) + 2) % 2) - 1) : x - Math.floor(x));
      const st = [w1(uv[0]) * tex.w - 0.5, w1(uv[1]) * tex.h - 0.5];
      const f = st.map((x) => x - Math.floor(x));
      const at = pass.progress >= 6 ? -1 : Math.floor(pass.progress);
      return [
        { kind: 'vec', name: 'uv', v: uv, active: at === 0, note: '內插後再乘 UV 倍率' },
        { kind: 'vec', name: 'wrap', v: uv.map(w1), active: at === 1 },
        { kind: 'vec', name: 'texel', v: [Math.floor(w1(uv[0]) * tex.w), Math.floor(w1(uv[1]) * tex.h)], active: at === 2, note: `貼圖 ${tex.w}×${tex.h}` },
        { kind: 'vec', name: 'f', v: f, active: at === 3, note: 'bilinear 的小數權重' },
        { kind: 'vec', name: '四鄰權重', v: [(1 - f[0]) * (1 - f[1]), f[0] * (1 - f[1]), (1 - f[0]) * f[1], f[0] * f[1]], active: at === 3 },
      ];
    });
  };
  const NAMES = ['UV 內插', '環繞模式', '最近 texel', '雙線性混合', 'mip 層級（顏色）', '混合兩層並套用光照'];
  api.current.caption = (pass) => {
    if (pass.progress >= 6) return '最終結果';
    const i = Math.floor(pass.progress);
    const m = METHOD[pass.variant] ?? 3;
    return (i === 3 && m < 1) || (i === 4 && m < 2) ? `${NAMES[i]}：此方法沒有這一步` : NAMES[i];
  };

  return (
    <>
      <primitive object={mesh} />
      <primitive object={marker} />
    </>
  );
}

export const texture: LabModule = {
  id: 'texture',
  title: 'Texture Mapping',
  zh: '紋理映射',
  summary: '用 UV 座標把影像貼到表面。前三種過濾法用 texelFetch 在 shader 裡自己讀 texel、自己混合，可以和作業使用的 GPU 內建取樣器直接對照。',
  model: null,
  hint: '點擊表面查看該點的 UV 與四鄰權重',
  camera: { position: [0, 0.75, 4.4], target: [0, -0.15, 0], fov: 38 },
  steps: [
    { title: 'UV 內插', tex: String.raw`(u,v)=\sum_i \lambda_i\,(u_i,v_i)`, text: '三個頂點的 UV 依重心座標內插到每個像素，GPU 會自動做透視校正。畫面用紅色表示 u、綠色表示 v。' },
    { title: '環繞模式', tex: String.raw`u'=u-\lfloor u\rfloor\quad(\texttt{GL\_REPEAT})`, text: 'UV 超出 0 到 1 時要折回來。作業設定 GL_REPEAT，也就是只取小數部分。' },
    { title: '最近 texel', tex: String.raw`c=T\big[\lfloor uW\rfloor,\lfloor vH\rfloor\big]`, text: '直接讀 UV 落在哪個 texel。放大時會看到方塊，縮小時遠處會閃爍並出現摩爾紋。' },
    { title: '雙線性混合', tex: String.raw`c=\sum_{i,j\in\{0,1\}}w_i\,w_j\,T[x+i,\,y+j]`, text: '讀周圍四個 texel，依距離加權。放大變平滑，但縮小時仍只取樣四個 texel，遠處的雜訊沒有解決。' },
    { title: '選擇 mip 層級', tex: String.raw`\lambda=\log_2\max\!\left(\left\lVert\tfrac{\partial(s,t)}{\partial x}\right\rVert,\left\lVert\tfrac{\partial(s,t)}{\partial y}\right\rVert\right)`, text: '用 dFdx、dFdy 算出一個像素涵蓋幾個 texel，再挑大小相近的 mipmap。顏色代表層級：白、橘、綠、青、藍、紫依序為 0 到 5。' },
    { title: '混合並套用光照', tex: String.raw`K_d=(1-f)\,T_{\lfloor\lambda\rfloor}+f\,T_{\lfloor\lambda\rfloor+1}`, text: '在相鄰兩層各做一次雙線性，再依 λ 的小數混合，就是三線性過濾。結果取代材質的 Kd，進入 Phong 光照。' },
  ],
  variants: [
    { id: 'hw3', name: 'HW3 取樣器', origin: 'HW3、HW4', note: 'texture() 搭配 GL_LINEAR_MIPMAP_LINEAR，由 GPU 硬體完成三線性過濾。' },
    { id: 'nearest', name: 'Nearest（自製）', note: '每個像素讀 1 個 texel。' },
    { id: 'bilinear', name: 'Bilinear（自製）', note: '每個像素讀 4 個 texel，不使用 mipmap。' },
    { id: 'trilinear', name: 'Trilinear（自製）', note: '讀 8 個 texel，並在 shader 裡計算 mip 層級。結果應與 HW3 取樣器幾乎相同。' },
    { id: 'aniso', name: '各向異性', note: '硬體取樣器加上最大各向異性倍率，斜看地面時仍保持清晰。' },
  ],
  compare: ['nearest', 'hw3'],
  traits: [
    { label: '每像素 texel 讀取', values: { hw3: '8（硬體）', nearest: '1', bilinear: '4', trilinear: '8', aniso: '依角度增加' } },
    { label: '使用 mipmap', values: { hw3: '有', nearest: '沒有', bilinear: '沒有', trilinear: '有', aniso: '有' } },
    { label: '近處放大', values: { hw3: '平滑', nearest: '方塊', bilinear: '平滑', trilinear: '平滑', aniso: '平滑' } },
    { label: '遠處縮小', values: { hw3: '穩定但偏糊', nearest: '閃爍', bilinear: '閃爍', trilinear: '穩定但偏糊', aniso: '穩定且清晰' } },
  ],
  code: [
    { label: 'imagetexture.cpp', origin: 'HW3', lang: 'cpp', source: hw3Tex },
    { label: 'phong_shading_demo.fs', origin: 'HW3', lang: 'glsl', source: hw3Fs },
    { label: 'Skybox::CreateSphere3D', origin: 'HW3', lang: 'cpp', source: hw3Sky },
    { label: 'texture.glsl.ts', origin: '網站', lang: 'typescript', source: glslSrc },
    { label: 'texture.tsx', origin: '網站', lang: 'typescript', source: selfSrc },
  ],
  Scene,
};
