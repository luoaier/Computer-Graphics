import type { Vec3 } from '../lib/mat4';
import type { Loaded } from './load';

/** 對應 glPolygonMode 的 GL_POINT、GL_LINE、GL_FILL */
export type Mode = 'point' | 'line' | 'fill';

export interface GpuMesh {
  name: string;
  vao: WebGLVertexArrayObject;
  tri: WebGLBuffer;
  /** 每個三角形的三條邊，第一次用線模式時才建立 */
  edge: WebGLBuffer | null;
  indices: Uint32Array;
  positions: Float32Array;
  subs: { start: number; count: number; name: string; Ka: Vec3; Kd: Vec3; Ks: Vec3; Ns: number; tex: WebGLTexture | null; found: boolean }[];
  vertices: number;
  triangles: number;
  buffers: WebGLBuffer[];
}

/** 作業的 GLSL 330 轉成 WebGL 2 的 GLSL ES 300：只換版本宣告、精度與舊函式名，算式不動 */
export function portShader(src: string, stage: 'vs' | 'fs') {
  let s = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    .replace(/#version 330 core/, '').replace(/\btexture2D\b/g, 'texture');
  // ES 沒有 glPointSize()，點的大小要由 vertex shader 輸出
  if (stage === 'vs') s = s.replace(/\}\s*$/, '  gl_PointSize = pointSize;\n}\n').replace(/void main/, 'uniform float pointSize;\nvoid main');
  return `#version 300 es\nprecision highp float;\nprecision highp int;\n${s}`;
}

export class Program {
  readonly id: WebGLProgram;
  private gl: WebGL2RenderingContext;
  private locs = new Map<string, WebGLUniformLocation | null>();
  constructor(gl: WebGL2RenderingContext, vs: string, fs: string) {
    this.gl = gl;
    this.id = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`shader 編譯失敗：${gl.getShaderInfoLog(sh)}`);
      gl.attachShader(this.id, sh);
    }
    gl.linkProgram(this.id);
    if (!gl.getProgramParameter(this.id, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`shader 連結失敗：${gl.getProgramInfoLog(this.id)}`);
  }
  use() { this.gl.useProgram(this.id); return this; }
  private at(n: string) {
    if (!this.locs.has(n)) this.locs.set(n, this.gl.getUniformLocation(this.id, n));
    return this.locs.get(n)!;
  }
  f(n: string, v: number) { this.gl.uniform1f(this.at(n), v); return this; }
  i(n: string, v: number) { this.gl.uniform1i(this.at(n), v); return this; }
  v3(n: string, v: readonly number[]) { this.gl.uniform3f(this.at(n), v[0], v[1], v[2]); return this; }
  m4(n: string, m: number[]) { this.gl.uniformMatrix4fv(this.at(n), false, m); return this; }
}

export class Renderer {
  readonly gl: WebGL2RenderingContext;
  mode: Mode = 'fill';
  triangles = 0;
  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('這個瀏覽器不支援 WebGL 2');
    this.gl = gl;
  }

  texture(img: ImageBitmap) {
    const { gl } = this, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }

  /** location 0、1、2 分別是 position、normal、texcoord，與作業相同 */
  mesh({ name, data, materials, images }: Pick<Loaded, 'name' | 'data' | 'materials' | 'images'>): GpuMesh {
    const { gl } = this, vao = gl.createVertexArray(), buffers: WebGLBuffer[] = [];
    gl.bindVertexArray(vao);
    ([[data.positions, 3], [data.normals, 3], [data.uvs, 2]] as const).forEach(([arr, size], loc) => {
      const b = gl.createBuffer();
      buffers.push(b);
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    });
    const tri = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, tri);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const shared = new Map<ImageBitmap, WebGLTexture>();
    const gray: Vec3 = [0.7, 0.7, 0.7]; // 與 HW2 沒有材質時的顏色相同
    const subs = data.subMeshes.map((s) => {
      const m = materials[s.material], img = images.get(s.material);
      if (img && !shared.has(img)) shared.set(img, this.texture(img));
      return {
        start: s.start, count: s.count, name: m?.name ?? s.material, found: !!m,
        Ka: m?.Ka ?? gray, Kd: m?.Kd ?? gray, Ks: m?.Ks ?? [0, 0, 0] as Vec3, Ns: m?.Ns ?? 0, tex: img ? shared.get(img)! : null,
      };
    });
    return { name, vao, tri, edge: null, indices: data.indices, positions: data.positions, subs, vertices: data.positions.length / 3, triangles: data.indices.length / 3, buffers };
  }

  bind(m: GpuMesh) {
    const { gl } = this;
    gl.bindVertexArray(m.vao);
    if (this.mode === 'line' && !m.edge) {
      const t = m.indices, e = new Uint32Array(t.length * 2);
      for (let i = 0; i < t.length; i += 3) e.set([t[i], t[i + 1], t[i + 1], t[i + 2], t[i + 2], t[i]], i * 2);
      m.edge = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.edge);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, e, gl.STATIC_DRAW);
    } else gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.mode === 'line' ? m.edge : m.tri);
  }
  /** 畫 index buffer 的一段。呼叫前先 bind(m) */
  draw(start: number, count: number) {
    const { gl } = this;
    if (this.mode === 'line') gl.drawElements(gl.LINES, count * 2, gl.UNSIGNED_INT, start * 8);
    else gl.drawElements(this.mode === 'fill' ? gl.TRIANGLES : gl.POINTS, count, gl.UNSIGNED_INT, start * 4);
    this.triangles += count / 3;
  }

  free(m: GpuMesh) {
    const { gl } = this;
    new Set(m.subs.map((s) => s.tex)).forEach((t) => t && gl.deleteTexture(t));
    [...m.buffers, m.tri, m.edge].forEach((b) => b && gl.deleteBuffer(b));
    gl.deleteVertexArray(m.vao);
  }
}
