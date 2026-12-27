/** EXT_disjoint_timer_query_webgl2 的薄包裝。瀏覽器不支援時 supported 為 false。 */
interface TimerExt { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }

export class GpuTimer {
  readonly supported: boolean;
  private gl: WebGL2RenderingContext;
  private ext: TimerExt | null;
  private pending: { key: string; query: WebGLQuery }[] = [];
  private active = false;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.supported = !!this.ext;
  }

  begin(key: string) {
    if (!this.ext || this.pending.length > 40) return;
    const query = this.gl.createQuery();
    if (!query) return;
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, query);
    this.pending.push({ key, query });
    this.active = true;
  }

  end() {
    if (this.ext && this.active) this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.active = false;
  }

  /** 取回已完成的結果（通常落後 1 到 3 幀） */
  poll(onResult: (key: string, ms: number) => void) {
    const { gl, ext } = this;
    if (!ext) return;
    const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
    while (this.pending.length) {
      const { key, query } = this.pending[0];
      if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) break;
      if (!disjoint) onResult(key, gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(query);
      this.pending.shift();
    }
  }

  dispose() {
    this.end();
    this.pending.forEach((p) => this.gl.deleteQuery(p.query));
    this.pending = [];
  }
}
