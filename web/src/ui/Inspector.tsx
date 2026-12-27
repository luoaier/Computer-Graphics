import katex from 'katex';
import { Leva } from 'leva';
import { useEffect, useRef } from 'react';
import { steps, useLab } from '../lab/store';
import type { LabModule, Readout } from '../lab/types';
import { CATALOG } from '../modules/catalog';

const Tex = ({ children }: { children: string }) => (
  <div className="tex" tabIndex={0} role="group" aria-label="數學公式"
    dangerouslySetInnerHTML={{ __html: katex.renderToString(children, { displayMode: true, throwOnError: false }) }} />
);
const num = (n: number) => (Object.is(n, -0) || Math.abs(n) < 5e-4 ? 0 : n);
const fmt = (n: number) => (Number.isInteger(num(n)) && Math.abs(n) >= 100 ? String(n) : num(n).toFixed(Math.abs(n) >= 100 ? 1 : 3));

function Values({ items }: { items: Readout[] }) {
  return (
    <dl className="values">
      {items.map((r) => (
        <div key={r.name} className={r.active ? 'active' : ''}>
          <dt>{r.name}</dt>
          <dd>
            {r.kind === 'matrix'
              ? <span className="matrix">{[0, 1, 2, 3].flatMap((row) => [0, 1, 2, 3].map((c) => <i key={`${row}${c}`}>{num(r.m[c * 4 + row]).toFixed(2)}</i>))}</span>
              : <span className="vec">{r.v.map((x, i) => <i key={i}>{fmt(x)}</i>)}</span>}
            {r.note && <small>{r.note}</small>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const levaTheme = {
  colors: {
    elevation1: '#1d1e1f', elevation2: '#1d1e1f', elevation3: '#2d2f31',
    accent1: '#b8641a', accent2: '#e8862e', accent3: '#f09a4a',
    highlight1: '#8f9396', highlight2: '#c4c7c9', highlight3: '#f0f0f0', vivid1: '#e8862e',
  },
  fonts: { mono: "'IBM Plex Mono', monospace", sans: "'IBM Plex Sans', 'Microsoft JhengHei UI', 'PingFang TC', 'Noto Sans TC', sans-serif" },
  fontSizes: { root: '12px', toolTip: '12px' },
  radii: { xs: '2px', sm: '2px', lg: '2px' },
  sizes: { rootWidth: '100%', controlWidth: '190px', numberInputMinWidth: '48px', rowHeight: '26px' },
  shadows: { level1: 'none', level2: '0 4px 16px #0008' },
};

export function Inspector({ module }: { module: LabModule }) {
  const { step, finished, readouts } = useLab();
  const list = useRef<HTMLOListElement>(null);
  const item = CATALOG.find((c) => c.id === module.id)!;
  // 播放時讓目前步驟的說明保持在可視範圍，但不搶走整個面板的捲動
  useEffect(() => {
    if (!finished) list.current?.children[step]?.scrollIntoView({ block: 'nearest' });
  }, [step, finished]);
  return (
    <aside className="inspector" aria-label="參數與說明">
      <header>
        <h1>{module.title}</h1>
        <p className="origin">{module.zh}，來自 {item.origins.join('、')}</p>
        <p>{module.summary}</p>
      </header>
      <section aria-labelledby="h-param">
        <h2 id="h-param">參數</h2>
        <div className="leva"><Leva fill flat titleBar={false} hideCopyButton theme={levaTheme} /></div>
      </section>
      <section aria-labelledby="h-val">
        <h2 id="h-val">即時數值</h2>
        <Values items={readouts} />
      </section>
      <section aria-labelledby="h-step">
        <h2 id="h-step">公式與步驟</h2>
        <ol className="steps" ref={list}>
          {module.steps.map((s, i) => (
            <li key={s.title} className={!finished && i === step ? 'now' : ''}>
              <h3><button onClick={() => steps.only(i)} title="播放這一步"><b>{i + 1}</b>{s.title}</button></h3>
              {s.tex && <Tex>{s.tex}</Tex>}
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </aside>
  );
}
