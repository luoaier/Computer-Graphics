import type { ComponentType, RefObject } from 'react';
import type { PerspectiveCamera, Raycaster } from 'three';
import type { Mat4 } from '../lib/mat4';

export interface Pass {
  variant: string;
  camera: PerspectiveCamera;
  /** 這個畫面的寬高（CSS px） */
  width: number;
  height: number;
  /** 逐步動畫進度，0 到 steps.length */
  progress: number;
  /** 0 = 左（或唯一）畫面，1 = 右側比較畫面 */
  slot: 0 | 1;
}

/** 場景元件交給渲染迴圈的介面 */
export interface SceneApi {
  /** 每個畫面繪製前呼叫：設定矩陣、uniform 與可見度。計入 CPU 時間 */
  prepare?: (p: Pass) => void;
  /** 有回傳值時，在畫面右下角多畫一次（例如被觀察相機看到的畫面） */
  prepareInset?: (p: Pass) => { aspect: number } | null;
  /** 點擊模型 */
  pick?: (ray: Raycaster, variant: string) => void;
  /** 畫面左上角的即時說明 */
  caption?: (p: Pass) => string;
}

export type Readout =
  | { kind: 'matrix'; name: string; m: Mat4; active?: boolean; note?: string }
  | { kind: 'vec'; name: string; v: number[]; active?: boolean; note?: string };

export interface Step { title: string; text: string; tex?: string }
export interface Variant {
  id: string;
  name: string;
  /** 來自哪份作業；沒有代表網站新增的對照組 */
  origin?: string;
  note: string;
}
export interface CodeFile {
  label: string;
  origin: string;
  lang: 'cpp' | 'glsl' | 'typescript';
  source: string;
}
export interface LabModule {
  id: string;
  title: string;
  zh: string;
  summary: string;
  steps: Step[];
  variants: Variant[];
  compare: [string, string];
  /** 比較表的靜態欄位 */
  traits: { label: string; values: Record<string, string> }[];
  code: CodeFile[];
  camera: { position: [number, number, number]; target: [number, number, number]; fov: number };
  hint: string;
  /** 剛打開時的動畫進度，預設為全部完成 */
  initial?: number;
  /** 預設模型；null 表示這個展示自己管理表面 */
  model: 'teapot' | 'cube' | null;
  Scene: ComponentType<{ api: RefObject<SceneApi> }>;
}
