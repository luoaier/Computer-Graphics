/** 規格的十個項目。ready 為 false 的還沒實作，作業也沒有涵蓋。 */
export const CATALOG: { id: string; title: string; zh: string; ready: boolean; origins: string[] }[] = [
  { id: 'transform', title: '3D Transformation', zh: '三維變換', ready: true, origins: ['HW2', 'HW3'] },
  { id: 'projection', title: 'Perspective Projection', zh: '透視投影', ready: true, origins: ['HW1', 'HW2'] },
  { id: 'rasterization', title: 'Rasterization', zh: '光柵化', ready: false, origins: [] },
  { id: 'phong', title: 'Phong Shading', zh: '光照與著色', ready: true, origins: ['HW3', 'HW4'] },
  { id: 'raytracing', title: 'Ray Tracing', zh: '光線追蹤', ready: false, origins: [] },
  { id: 'texture', title: 'Texture Mapping', zh: '紋理映射', ready: true, origins: ['HW3', 'HW4'] },
  { id: 'shadow', title: 'Shadow Mapping', zh: '陰影貼圖', ready: false, origins: [] },
  { id: 'subdivision', title: 'Mesh Subdivision', zh: '網格細分', ready: false, origins: [] },
  { id: 'bezier', title: 'Bézier Curve', zh: '貝茲曲線', ready: false, origins: [] },
  { id: 'pbr', title: 'Physically Based Rendering', zh: '物理式渲染', ready: false, origins: [] },
];
