import './color';
import { Grid } from '@react-three/drei';
import { useLoader } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { createSphere, parseMtlKd, parseObj, type MeshData } from '../lib/mesh';
import type { Vec3 } from '../lib/mat4';
import { useLab } from './store';

export const AXIS = { x: '#f0596a', y: '#86bf3c', z: '#4f95e6' } as const;
export const ACCENT = '#e8862e';
const base = import.meta.env.BASE_URL;

export interface Model { data: MeshData; kd: Record<string, Vec3>; maps?: Record<string, THREE.Texture> }

/** 把 SubMesh 的 Kd 寫進頂點色，一次 draw call 畫完整個模型 */
export function toGeometry({ data, kd }: Model, fallback: Vec3 = [0.7, 0.7, 0.7]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(data.uvs, 2));
  const col = new Float32Array(data.positions.length);
  for (const sm of data.subMeshes) {
    const c = kd[sm.material] ?? fallback;
    for (let i = sm.start; i < sm.start + sm.count; i++) col.set(c, data.indices[i] * 3);
  }
  g.setAttribute('kd', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(data.indices, 1));
  return g;
}

export type ModelId = 'teapot' | 'cube' | 'sphere' | 'knot' | 'user';
export const MODELS: [ModelId, string][] = [
  ['teapot', 'Teapot（HW1）'], ['cube', 'ColorCube（HW2）'], ['sphere', '球面（HW3）'], ['knot', '環面結（新增）'],
];

/** 目前在工具列選取的模型 */
export function useModel(): Model {
  const id = useLab((s) => s.model);
  const user = useLab((s) => s.userModel);
  const [teapot, cube, mtl] = useLoader(THREE.FileLoader, [
    `${base}models/Teapot.obj`, `${base}models/ColorCube.obj`, `${base}models/ColorCube.mtl`,
  ]) as string[];
  return useMemo(() => {
    if (id === 'user' && user) return user;
    if (id === 'cube') return { data: parseObj(cube), kd: parseMtlKd(mtl) };
    if (id === 'teapot' || id === 'user') return { data: parseObj(teapot), kd: {} };
    if (id === 'sphere') return { data: createSphere(36, 18, 0.5), kd: {} };
    const k = new THREE.TorusKnotGeometry(0.3, 0.1, 160, 24);
    const data: MeshData = {
      positions: k.attributes.position.array as Float32Array,
      normals: k.attributes.normal.array as Float32Array,
      uvs: k.attributes.uv.array as Float32Array,
      indices: new Uint32Array(k.index!.array),
      subMeshes: [{ material: '', start: 0, count: k.index!.count }],
    };
    return { data, kd: {} };
  }, [id, user, teapot, cube, mtl]);
}

export const PANORAMAS = {
  'photostudio_02': 'photostudio_02.webp', sunflowers: 'sunflowers.webp', veranda: 'veranda.webp',
};

export function usePanorama(file: string) {
  const t = useLoader(THREE.TextureLoader, `${base}textures/${file}`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function Floor({ y = 0 }: { y?: number }) {
  return (
    <Grid position={[0, y, 0]} args={[20, 20]} cellSize={0.5} cellThickness={0.6} cellColor="#3a3c3e"
      sectionSize={2.5} sectionThickness={0.9} sectionColor="#505356" fadeDistance={22} fadeStrength={1.5} infiniteGrid side={THREE.DoubleSide} />
  );
}

/** 可每幀改寫端點的線段集合 */
export class Segments {
  readonly object: THREE.LineSegments;
  private geo = new THREE.BufferGeometry();
  private pos: THREE.BufferAttribute;
  private col: THREE.BufferAttribute;
  private n = 0;

  constructor(max: number, opts: THREE.LineBasicMaterialParameters = {}) {
    this.pos = new THREE.BufferAttribute(new Float32Array(max * 6), 3);
    this.col = new THREE.BufferAttribute(new Float32Array(max * 6), 3);
    this.geo.setAttribute('position', this.pos);
    this.geo.setAttribute('color', this.col);
    this.object = new THREE.LineSegments(this.geo, new THREE.LineBasicMaterial({ vertexColors: true, ...opts }));
    this.object.frustumCulled = false;
  }
  begin() { this.n = 0; }
  line(a: ArrayLike<number>, b: ArrayLike<number>, color: THREE.Color) {
    if (this.n * 2 + 1 >= this.pos.count) return;
    const i = this.n++ * 2;
    this.pos.setXYZ(i, a[0], a[1], a[2]);
    this.pos.setXYZ(i + 1, b[0], b[1], b[2]);
    this.col.setXYZ(i, color.r, color.g, color.b);
    this.col.setXYZ(i + 1, color.r, color.g, color.b);
  }
  end() {
    this.geo.setDrawRange(0, this.n * 2);
    this.pos.needsUpdate = this.col.needsUpdate = true;
  }
  dispose() {
    this.geo.dispose();
    (this.object.material as THREE.Material).dispose();
  }
}

/** 以圓柱與圓錐畫的箭頭；WebGL 的線寬固定 1px，不適合表示向量 */
export class Arrow {
  readonly object = new THREE.Group();
  private shaft: THREE.Mesh;
  private head: THREE.Mesh;
  constructor(color: string, radius = 0.009) {
    const mat = new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true });
    this.shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1, 8).translate(0, 0.5, 0), mat);
    this.head = new THREE.Mesh(new THREE.ConeGeometry(radius * 3, radius * 9, 12).translate(0, -radius * 4.5, 0), mat);
    this.object.add(this.shaft, this.head);
    this.object.renderOrder = this.shaft.renderOrder = this.head.renderOrder = 10;
  }
  set(origin: Vec3, dir: Vec3, len: number) {
    this.object.position.set(...origin);
    this.object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir).normalize());
    this.shaft.scale.y = Math.max(len - 0.05, 0.001);
    this.head.position.y = len;
  }
  dispose() {
    this.shaft.geometry.dispose(); this.head.geometry.dispose();
    (this.shaft.material as THREE.Material).dispose();
  }
}
