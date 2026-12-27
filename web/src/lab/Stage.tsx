import './color';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Suspense, useEffect, useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { GpuTimer } from './gpuTimer';
import { clock, history, steps, useLab, type PassStats } from './store';
import type { LabModule, Pass, SceneApi } from './types';

const BG = new THREE.Color('#222324');
const INSET_BG = new THREE.Color('#161718');
const INSET_LINE = new THREE.Color('#e8862e');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

interface Acc { cpu: number[]; gpu: number[]; triangles: number; calls: number }
const emptyAcc = (): Acc => ({ cpu: [], gpu: [], triangles: 0, calls: 0 });
/** 用中位數，避免偶發的排程延遲或 GPU 降頻把平均拉高 */
const median = (a: number[]) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  return s[s.length >> 1];
};

/**
 * 自己接管渲染：單畫面畫一次，並排比較時用 scissor 畫兩次，各自計時。
 * 實測模式在同一幀內把所有演算法都畫一遍，順序每幀輪替，最後再畫回目前的演算法，
 * 這樣每個演算法面對相同的 GPU 時脈與負載，畫面也不會閃爍。
 */
function PassRenderer({ module, api, captions }: { module: LabModule; api: RefObject<SceneApi>; captions: RefObject<(HTMLElement | null)[]> }) {
  const { gl, scene, camera, size } = useThree();
  const timer = useMemo(() => new GpuTimer(gl.getContext() as WebGL2RenderingContext), [gl]);
  const acc = useRef(new Map<string, Acc>());
  const win = useRef({ start: performance.now(), frames: 0, tick: 0 });

  useEffect(() => {
    const ctx = gl.getContext();
    const info = ctx.getExtension('WEBGL_debug_renderer_info');
    const raw = String(ctx.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : ctx.RENDERER));
    const name = raw.match(/ANGLE \([^,]+, ([^,(]+)/)?.[1].trim() ?? raw;
    useLab.getState().set({ gpuSupported: timer.supported, renderer: name });
    gl.autoClear = false;
    return () => timer.dispose();
  }, [gl, timer]);

  useFrame((_, dt) => {
    steps.tick(Math.min(dt, 0.1), reducedMotion.matches);
    history.data[history.head] = dt * 1000;
    history.head = (history.head + 1) % history.data.length;

    const lab = useLab.getState();
    if (!lab.a) return;
    const cam = camera as THREE.PerspectiveCamera;
    const slots = lab.split ? [lab.a, lab.b] : [lab.a];
    const w = size.width / slots.length;

    gl.setScissorTest(true);
    const ids = module.variants.map((v) => v.id);
    const turn = win.current.tick++ % ids.length;
    const work = lab.benching
      ? [...ids.slice(turn), ...ids.slice(0, turn)].map((variant) => ({ variant, i: 0, measure: true })).concat({ variant: lab.a, i: 0, measure: false })
      : slots.map((variant, i) => ({ variant, i, measure: true }));
    for (const { variant, i, measure } of work) {
      const slot = i as 0 | 1;
      const pass: Pass = { variant, camera: cam, width: w, height: size.height, progress: clock.progress, slot };
      const key = variant;

      if (measure) timer.begin(key);
      const t0 = performance.now();
      cam.aspect = w / size.height;
      cam.updateProjectionMatrix();
      gl.setViewport(i * w, 0, w, size.height);
      gl.setScissor(i * w, 0, w, size.height);
      gl.setClearColor(BG);
      gl.clear();
      api.current.prepare?.(pass);
      gl.render(scene, cam);
      let triangles = gl.info.render.triangles;
      let calls = gl.info.render.calls;

      const inset = api.current.prepareInset?.(pass);
      if (inset) {
        const iw = Math.min(w * 0.34, size.height * 0.34 * inset.aspect);
        const ih = iw / inset.aspect;
        const x = (i + 1) * w - iw - 12, y = 12;
        gl.setScissor(x - 1, y - 1, iw + 2, ih + 2);
        gl.setClearColor(INSET_LINE);
        gl.clear();
        gl.setViewport(x, y, iw, ih);
        gl.setScissor(x, y, iw, ih);
        gl.setClearColor(INSET_BG);
        gl.clear();
        gl.render(scene, cam);
        triangles += gl.info.render.triangles;
        calls += gl.info.render.calls;
      }
      const cpu = performance.now() - t0;
      if (measure) {
        timer.end();
        const a = acc.current.get(key) ?? emptyAcc();
        a.cpu.push(cpu); a.triangles = triangles; a.calls = calls;
        acc.current.set(key, a);
      }
      const el = captions.current[i];
      const text = api.current.caption?.(pass) ?? '';
      if (el && el.textContent !== text) el.textContent = text;
    }
    gl.setScissorTest(false);
    gl.setViewport(0, 0, size.width, size.height);
    cam.aspect = size.width / size.height;
    cam.updateProjectionMatrix();

    timer.poll((key, ms) => {
      const a = acc.current.get(key);
      a?.gpu.push(ms);
    });

    win.current.frames++;
    const now = performance.now();
    const span = now - win.current.start;
    if (span >= (lab.benching ? 2000 : 500)) {
      const toStats = (v: string): PassStats | null => {
        const a = acc.current.get(v);
        if (!a) return null;
        return { variant: v, cpu: median(a.cpu) ?? 0, gpu: median(a.gpu), triangles: a.triangles, calls: a.calls };
      };
      const stats = slots.map(toStats).filter((s) => s !== null);
      const measured = { ...lab.measured };
      const seen = lab.benching ? ids.map(toStats).filter((s) => s !== null) : stats;
      seen.forEach((s) => (measured[s.variant] = s));
      lab.set({ fps: (win.current.frames * 1000) / span, stats, measured, ...(lab.benching && { benching: false }) });
      acc.current.clear();
      win.current = { ...win.current, start: now, frames: 0 };
    }
  }, 1);
  return null;
}

/** 點擊（非拖曳）時對模型做 raycast；並排時換算到對應的半邊 */
function Picker({ api }: { api: RefObject<SceneApi> }) {
  const { gl, camera } = useThree();
  useEffect(() => {
    const el = gl.domElement;
    const ray = new THREE.Raycaster();
    let down = [0, 0];
    const onDown = (e: PointerEvent) => { down = [e.clientX, e.clientY]; };
    const onUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
      const { split, a, b } = useLab.getState();
      const r = el.getBoundingClientRect();
      const w = r.width / (split ? 2 : 1);
      const x = e.clientX - r.left;
      const half = split && x > w ? 1 : 0;
      const cam = camera as THREE.PerspectiveCamera;
      cam.aspect = w / r.height;
      cam.updateProjectionMatrix();
      ray.setFromCamera(new THREE.Vector2(((x - half * w) / w) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), cam);
      api.current.pick?.(ray, half ? b : a);
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    return () => { el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointerup', onUp); };
  }, [gl, camera, api]);
  return null;
}

function Rig({ module }: { module: LabModule }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update(): void } | null;
  const reset = useLab((s) => s.resetView);
  useEffect(() => {
    const { position, target, fov } = module.camera;
    camera.position.set(...position);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    if (controls) { controls.target.set(...target); controls.update(); }
  }, [module, reset, camera, controls]);
  return <OrbitControls makeDefault enableDamping={false} minDistance={0.8} maxDistance={40} />;
}

export function Stage({ module, captions }: { module: LabModule; captions: RefObject<(HTMLElement | null)[]> }) {
  const api = useRef<SceneApi>({});
  const { Scene } = module;
  return (
    <Canvas
      legacy // 關閉色彩管理，見 color.ts
      flat
      linear
      dpr={[1, 2]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ near: 0.1, far: 200 }}
      aria-label={`${module.title} 即時 3D 畫面，可拖曳旋轉、滾輪縮放`}
    >
      <Rig module={module} />
      <Picker api={api} />
      <Suspense fallback={null}>
        <Scene key={module.id} api={api} />
      </Suspense>
      <PassRenderer module={module} api={api} captions={captions} />
    </Canvas>
  );
}
