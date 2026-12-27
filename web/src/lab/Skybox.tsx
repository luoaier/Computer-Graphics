import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { createSphere } from '../lib/mesh';
import { toGeometry, usePanorama } from './shared';

/** HW3 的 Skybox：半徑 50、36×18 的球面貼上全景圖。緩慢自轉是網站加的，作業裡的背景是固定的 */
export function Skybox({ file }: { file: string }) {
  const map = usePanorama(file);
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(
      toGeometry({ data: createSphere(36, 18, 50), kd: {} }),
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, side: THREE.DoubleSide, depthWrite: false,
        uniforms: { mapKd: { value: null } },
        vertexShader: 'out vec2 iTexCoord; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); iTexCoord = uv; }',
        // uv 由上往下產生，所以 v 要反過來
        fragmentShader: 'uniform sampler2D mapKd; in vec2 iTexCoord; out vec4 FragColor; void main() { FragColor = texture(mapKd, vec2(iTexCoord.x, 1.0 - iTexCoord.y)); }',
      }),
    );
    m.renderOrder = -10;
    m.frustumCulled = false;
    return m;
  }, []);
  useEffect(() => { mesh.material.uniforms.mapKd.value = map; }, [mesh, map]);
  useEffect(() => () => { mesh.geometry.dispose(); mesh.material.dispose(); }, [mesh]);
  useFrame((_, dt) => { mesh.rotation.y += dt * 0.06; });
  return <primitive object={mesh} />;
}
