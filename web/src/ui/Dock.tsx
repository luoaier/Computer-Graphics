import { useEffect, useRef, useState } from 'react';
import { history, useLab } from '../lab/store';
import type { LabModule } from '../lab/types';
import { Code } from './Code';

export const ms = (n: number | null | undefined) => (n == null ? '—' : n < 0.01 ? '<0.01' : n.toFixed(2));

export function FrameGraph() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let id = 0;
    const draw = () => {
      id = requestAnimationFrame(draw);
      const cv = ref.current;
      if (!cv) return;
      const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth * dpr, h = cv.clientHeight * dpr;
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      const c = cv.getContext('2d')!;
      const max = 36, y = (v: number) => h - (Math.min(v, max) / max) * h;
      c.clearRect(0, 0, w, h);
      c.strokeStyle = '#45484b';
      c.fillStyle = '#9da1a4';
      c.font = `${10 * dpr}px "IBM Plex Mono", monospace`;
      for (const [v, label] of [[16.7, '60 fps'], [33.3, '30 fps']] as const) {
        c.beginPath(); c.moveTo(0, y(v)); c.lineTo(w, y(v)); c.stroke();
        c.fillText(label, 2 * dpr, v < 20 ? y(v) - 3 * dpr : y(v) + 11 * dpr);
      }
      c.strokeStyle = '#e8862e';
      c.lineWidth = 1.2 * dpr;
      c.beginPath();
      const n = history.data.length;
      for (let i = 0; i < n; i++) {
        const v = history.data[(history.head + i) % n];
        if (i) c.lineTo((i / (n - 1)) * w, y(v)); else c.moveTo(0, y(v));
      }
      c.stroke();
    };
    draw();
    return () => cancelAnimationFrame(id);
  }, []);
  return <canvas ref={ref} className="graph" role="img" aria-label="最近 180 幀的幀時間折線圖" />;
}

function Performance({ module }: { module: LabModule }) {
  const { fps, stats, gpuSupported, renderer } = useLab();
  return (
    <section className="perf" aria-label="效能數據">
      <div className="fps"><b>{fps ? fps.toFixed(0) : '—'}</b> FPS</div>
      <FrameGraph />
      <table>
        <thead><tr><th scope="col">畫面</th><th scope="col">GPU ms</th><th scope="col">CPU ms</th><th scope="col">三角形</th></tr></thead>
        <tbody>
          {stats.map((s) => (
            <tr key={s.variant}>
              <th scope="row">{module.variants.find((v) => v.id === s.variant)?.name}</th>
              <td>{gpuSupported === false ? '不支援' : ms(s.gpu)}</td><td>{ms(s.cpu)}</td><td>{s.triangles.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="gpu">{gpuSupported === false ? '這個瀏覽器不支援 GPU 計時，只顯示 CPU 時間。' : renderer}</p>
    </section>
  );
}

function Compare({ module }: { module: LabModule }) {
  const { measured, a, b, split, benching, gpuSupported, set } = useLab();
  // 量測由渲染迴圈執行（見 Stage.tsx），約兩秒後會自動把 benching 設回 false
  const bench = () => set({ benching: true, split: false, measured: {} });
  return (
    <div className="compare">
      <div className="compare-head">
        <p>按「左」「右」放進並排畫面。實測值是最近一次顯示時的中位數，受視窗大小與視角影響。三角形數包含地面、箭頭等輔助圖形。</p>
        <button className="btn" onClick={bench} disabled={benching}>{benching ? '量測中…' : '逐一實測全部'}</button>
      </div>
      <div className="scroll" tabIndex={0} role="region" aria-label="演算法比較表">
        <table>
          <thead>
            <tr><th scope="col">項目</th>{module.variants.map((v) => (
              <th scope="col" key={v.id}>
                <span>{v.name}</span>
                <span className="pick">
                  <button aria-pressed={a === v.id} disabled={benching} aria-label={`${v.name} 放左邊`} onClick={() => set(v.id === b ? { a: b, b: a, split: true } : { a: v.id, split: true })}>左</button>
                  <button aria-pressed={split && b === v.id} disabled={benching} aria-label={`${v.name} 放右邊`} onClick={() => set(v.id === a ? { a: b, b: a, split: true } : { b: v.id, split: true })}>右</button>
                </span>
              </th>
            ))}</tr>
          </thead>
          <tbody>
            <tr><th scope="row">來源</th>{module.variants.map((v) => <td key={v.id}>{v.origin ?? '網站新增'}</td>)}</tr>
            <tr className="num"><th scope="row">GPU 時間（ms）</th>{module.variants.map((v) => <td key={v.id}>{gpuSupported === false ? '不支援' : ms(measured[v.id]?.gpu)}</td>)}</tr>
            <tr className="num"><th scope="row">CPU 時間（ms）</th>{module.variants.map((v) => <td key={v.id}>{ms(measured[v.id]?.cpu)}</td>)}</tr>
            <tr className="num"><th scope="row">三角形</th>{module.variants.map((v) => <td key={v.id}>{measured[v.id]?.triangles.toLocaleString() ?? '—'}</td>)}</tr>
            {module.traits.map((t) => <tr key={t.label}><th scope="row">{t.label}</th>{module.variants.map((v) => <td key={v.id}>{t.values[v.id]}</td>)}</tr>)}
            <tr><th scope="row">說明</th>{module.variants.map((v) => <td key={v.id}>{v.note}</td>)}</tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

const TABS = [['compare', '演算法比較'], ['code', '程式碼']] as const;

export function Dock({ module }: { module: LabModule }) {
  const [tab, setTab] = useState<'compare' | 'code'>('compare');
  return (
    <div className="dock">
      <Performance module={module} />
      <section className="tabs">
        <div role="tablist" aria-label="下方面板">
          {TABS.map(([id, label]) => (
            <button key={id} id={`tab-${id}`} role="tab" aria-selected={tab === id} aria-controls="dock-panel" tabIndex={tab === id ? 0 : -1}
              onClick={() => setTab(id)}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                const other = id === 'code' ? 'compare' : 'code';
                setTab(other);
                document.getElementById(`tab-${other}`)?.focus();
              }}>{label}</button>
          ))}
        </div>
        <div id="dock-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {tab === 'compare' ? <Compare module={module} /> : <Code files={module.code} />}
        </div>
      </section>
    </div>
  );
}
