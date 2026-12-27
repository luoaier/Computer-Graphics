import { bounds, parseObj, type MeshData } from '../lib/mesh';

export interface ParseRequest { id: number; buf: ArrayBuffer; packed: boolean }
export interface ParseReply { id: number; data?: MeshData; center?: number[]; extent?: number[]; error?: string }

/** OBJ 動輒十幾 MB，放在 worker 解壓縮與解析，畫面才不會停住 */
self.onmessage = async ({ data: { id, buf, packed } }: MessageEvent<ParseRequest>) => {
  try {
    const text = packed
      ? await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
      : new TextDecoder().decode(buf);
    const data = parseObj(text);
    if (!data.indices.length || data.positions.some(Number.isNaN)) throw new Error('OBJ 內沒有可用的三角形');
    const { min, max } = bounds(data.positions);
    const reply: ParseReply = { id, data, center: min.map((v, i) => (v + max[i]) / 2), extent: min.map((v, i) => max[i] - v) };
    postMessage(reply, { transfer: [data.positions.buffer, data.normals.buffer, data.uvs.buffer, data.indices.buffer] });
  } catch (e) {
    postMessage({ id, error: e instanceof Error ? e.message : String(e) } satisfies ParseReply);
  }
};
