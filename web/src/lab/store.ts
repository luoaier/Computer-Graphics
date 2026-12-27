import { create } from 'zustand';
import type { Readout } from './types';
import type { Model, ModelId } from './shared';

export interface PassStats { variant: string; cpu: number; gpu: number | null; triangles: number; calls: number }

interface LabState {
  a: string;
  b: string;
  split: boolean;
  playing: boolean;
  speed: number;
  /** 目前步驟；progress 本身每幀變動，放在 clock 避免整個介面重繪 */
  step: number;
  finished: boolean;
  fps: number;
  gpuSupported: boolean | null;
  renderer: string;
  stats: PassStats[];
  /** 每個演算法最近一次的實測值 */
  measured: Record<string, PassStats>;
  benching: boolean;
  readouts: Readout[];
  resetView: number;
  model: ModelId;
  userModel: Model | null;
  userName: string;
  userLoading: boolean;
  userError: string;
  userInfo: string;
  /** 顯示參數、公式、比較與程式碼；預設只留畫面和主要操作 */
  detail: boolean;
  set: (p: Partial<LabState>) => void;
}

const DETAIL = 'cg-lab-detail';
const readDetail = () => { try { return localStorage.getItem(DETAIL) === '1'; } catch { return false; } };
export const toggleDetail = () => {
  const detail = !useLab.getState().detail;
  useLab.getState().set(detail ? { detail } : { detail, split: false });
  try { localStorage.setItem(DETAIL, detail ? '1' : '0'); } catch { /* 無痕模式可能不能寫入，這次有效即可 */ }
};

export const useLab = create<LabState>()((set) => ({
  a: '', b: '', split: false, playing: false, speed: 1, step: 0, finished: true,
  fps: 0, gpuSupported: null, renderer: '', stats: [], measured: {}, benching: false,
  readouts: [], resetView: 0,
  model: 'teapot', userModel: null, userName: '', userLoading: false, userError: '', userInfo: '',
  detail: readDetail(),
  set,
}));

/** 逐步動畫的時鐘 */
export const clock = { progress: 0, target: 0, count: 0 };
export const STEP_SECONDS = 1.8;

const syncStep = () => {
  const step = Math.min(Math.floor(clock.progress + 1e-6), clock.count - 1);
  const finished = clock.progress >= clock.count;
  const s = useLab.getState();
  if (s.step !== step || s.finished !== finished) s.set({ step, finished });
};

export const steps = {
  init(count: number, progress = count) {
    Object.assign(clock, { count, progress, target: progress });
    useLab.getState().set({ playing: false });
    syncStep();
  },
  seek(p: number) {
    clock.progress = clock.target = Math.max(0, Math.min(clock.count, p));
    useLab.getState().set({ playing: false });
    syncStep();
  },
  /** 從頭或從目前位置連續播放 */
  toggle() {
    const { playing, set } = useLab.getState();
    if (playing) { clock.target = clock.progress; set({ playing: false }); return; }
    if (clock.progress >= clock.count) clock.progress = 0;
    clock.target = clock.count;
    set({ playing: true });
    syncStep();
  },
  /** 只播放第 i 步 */
  only(i: number) {
    if (i < 0 || i >= clock.count) return;
    clock.progress = i;
    clock.target = i + 1;
    useLab.getState().set({ playing: true });
    syncStep();
  },
  next() {
    const i = Math.floor(clock.progress + 1e-6);
    this.only(i >= clock.count ? 0 : i);
  },
  prev() { this.seek(Math.ceil(clock.progress - 1e-6) - 1); },
  tick(dt: number, reducedMotion: boolean) {
    const { playing, speed, set } = useLab.getState();
    if (!playing) return;
    if (reducedMotion) clock.progress = Math.min(clock.target, Math.floor(clock.progress + 1e-6) + 1);
    else clock.progress = Math.min(clock.target, clock.progress + (dt * speed) / STEP_SECONDS);
    if (clock.progress >= clock.target) set({ playing: false });
    syncStep();
  },
};

/** 第 i 步的完成度 0..1，含 ease in-out */
export function stepK(progress: number, i: number) {
  const t = Math.max(0, Math.min(1, progress - i));
  return t * t * (3 - 2 * t);
}

let lastReadout = 0;
export function publishReadouts(make: () => Readout[]) {
  const now = performance.now();
  if (now - lastReadout < 100) return;
  lastReadout = now;
  useLab.getState().set({ readouts: make() });
}

/** 幀時間歷史（ms），給折線圖用 */
export const history = { data: new Float32Array(180), head: 0 };
