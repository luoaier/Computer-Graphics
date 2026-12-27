import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import * as M from './mat4.ts';
import { bounds, createSphere, parseMtlKd, parseObj, smoothNormals, parseMaterials } from './mesh.ts';

const near = (a: ArrayLike<number>, b: ArrayLike<number>, eps = 1e-5) => {
  assert.equal(a.length, b.length);
  for (let i = 0; i < a.length; i++) assert.ok(Math.abs(a[i] - b[i]) < eps, `[${i}] ${a[i]} != ${b[i]}`);
};
const model = (f: string) => readFileSync(new URL(`../../public/models/${f}`, import.meta.url), 'utf8');

test('矩陣結果與 three.js 一致', () => {
  const cam = new THREE.PerspectiveCamera(40, 1.5, 0.1, 100);
  cam.position.set(1, 2, 5); cam.lookAt(0, 0.5, 0); cam.updateMatrixWorld();
  near(M.perspective(M.rad(40), 1.5, 0.1, 100), cam.projectionMatrix.elements);
  near(M.lookAt([1, 2, 5], [0, 0.5, 0], [0, 1, 0]), cam.matrixWorldInverse.elements);
  const o = new THREE.OrthographicCamera(-3, 3, 2, -2, 0.1, 100);
  near(M.orthographic(2, 1.5, 0.1, 100), o.projectionMatrix.elements);
  const m = M.mulAll(M.translate([1, 2, 3]), M.rotateY(0.7), M.rotateX(-0.4), M.scale([1.5, 1.5, 1.5]));
  const t = new THREE.Matrix4().makeTranslation(1, 2, 3)
    .multiply(new THREE.Matrix4().makeRotationY(0.7)).multiply(new THREE.Matrix4().makeRotationX(-0.4))
    .multiply(new THREE.Matrix4().makeScale(1.5, 1.5, 1.5));
  near(m, t.elements);
  near(M.inverse(m), t.clone().invert().elements);
  near(M.normalMatrix(m), t.clone().invert().transpose().elements);
});

test('applyTransformCPU 等於逐點乘矩陣後做透視除法', () => {
  const mvp = M.mul(M.perspective(M.rad(40), 1, 0.1, 100), M.lookAt([0, 0.5, 2], [0, 0, 0], [0, 1, 0]));
  const src = new Float32Array([0.2, -0.3, 0.4]), dst = new Float32Array(3);
  M.applyTransformCPU(src, dst, mvp);
  const c = M.mulVec(mvp, [0.2, -0.3, 0.4, 1]);
  near(dst, [c[0] / c[3], c[1] / c[3], c[2] / c[3]]);
});

test('OBJ 載入：去重、三角化、SubMesh、正規化', () => {
  const cube = parseObj(model('ColorCube.obj'));
  assert.equal(cube.indices.length / 3, 12);
  assert.equal(cube.subMeshes.length, 6);
  const b = bounds(cube.positions);
  near(b.min, [-0.5, -0.5, -0.5]); near(b.max, [0.5, 0.5, 0.5]);
  assert.deepEqual(parseMtlKd(model('ColorCube.mtl')).redMtl, [1, 0, 0]);
  const quad = parseObj('v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nf 1 2 3 4\nf -4 -3 -2\n', false);
  assert.deepEqual([...quad.indices], [0, 1, 2, 0, 2, 3, 4, 5, 6]);
});

test('平滑法向量在球面上等於半徑方向', () => {
  const s = createSphere(48, 24, 1);
  const n = smoothNormals(s);
  // 作業的球面三角形為順時針，算出來朝內，所以比較絕對值；略過三角形退化的兩極
  for (let i = 49 * 3; i < 49 * 20; i++) {
    const d = n[i * 3] * s.normals[i * 3] + n[i * 3 + 1] * s.normals[i * 3 + 1] + n[i * 3 + 2] * s.normals[i * 3 + 2];
    assert.ok(Math.abs(d) > 0.995, `${i}: ${d}`);
  }
});

test('球面網格的三角形數與半徑', () => {
  const s = createSphere(36, 18, 50);
  assert.equal(s.indices.length / 3, 36 * 18 * 2);
  assert.ok(Math.abs(Math.hypot(s.positions[300], s.positions[301], s.positions[302]) - 50) < 1e-3);
});

test('parseMaterials 讀取 HW3 用到的欄位，未寫的為 0', () => {
  const m = parseMaterials('newmtl a\nKa 1 1 1\nKd .5 .25 0\nNs 18\nmap_Kd -s 2 2 1 textures/my tex.png\n\nnewmtl b\nKs 0.2 0.2 0.2\r\n');
  assert.deepEqual(m.a, { name: 'a', Ka: [1, 1, 1], Kd: [0.5, 0.25, 0], Ks: [0, 0, 0], Ns: 18, mapKd: 'textures/my tex.png' });
  assert.deepEqual(m.b, { name: 'b', Ka: [0, 0, 0], Kd: [0, 0, 0], Ks: [0.2, 0.2, 0.2], Ns: 0 });
});
