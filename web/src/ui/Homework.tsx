import { useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { HW1_MODELS, Hw1, Hw2, Hw3, LIGHT_MODES, SKY_NAMES, createApp, type HwApp, type MenuItem } from '../hw/apps';
import { Renderer, type Mode } from '../hw/gl';
import { HOMEWORK, type HwInfo } from '../hw/info';
import { assetUrl, droppedFiles, pickedFiles } from '../hw/load';
import { GpuTimer } from '../lab/gpuTimer';
import { history, useLab } from '../lab/store';
import { Code, type SourceFile } from './Code';
import { DetailToggle } from './DetailToggle';
import { FrameGraph, ms } from './Dock';

const MODES: [Mode, string][] = [['point', '點'], ['line', '線'], ['fill', '面']];
const useApp = (app: HwApp) => useSyncExternalStore(app.subscribe, () => app.version);

interface Stats { fps: number; cpu: number; gpu: number | null; triangles: number }
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : null);

/** 對應 glutMainLoop：每幀重畫，並統計效能 */
function runLoop(app: HwApp, canvas: HTMLCanvasElement, timer: GpuTimer, onStats: (s: Stats) => void) {
  let id = 0, last = performance.now(), start = last, frames = 0, cpu: number[] = [], gpu: number[] = [];
  const frame = () => {
    id = requestAnimationFrame(frame);
    const now = performance.now(), dpr = Math.min(devicePixelRatio, 2);
    history.data[history.head] = now - last;
    history.head = (history.head + 1) % history.data.length;
    last = now;
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    app.r.triangles = 0;
    timer.begin('f');
    app.draw(w, h, dpr);
    timer.end();
    cpu.push(performance.now() - now);
    timer.poll((_, t) => gpu.push(t));
    if (++frames && now - start >= 500) {
      onStats({ fps: (frames * 1000) / (now - start), cpu: median(cpu)!, gpu: median(gpu), triangles: app.r.triangles });
      start = now; frames = 0; cpu = []; gpu = [];
    }
  };
  frame();
  return () => cancelAnimationFrame(id);
}

/** 仿 FreeGLUT 的右鍵選單，子選單在滑過或點擊時展開 */
function GlutMenu({ items, at, onPick, onClose }: { items: MenuItem[]; at: { x: number; y: number }; onPick: (v: number) => void; onClose: () => void }) {
  const [open, setOpen] = useState(-1);
  const ref = useRef<HTMLDivElement>(null);
  const [shift, setShift] = useState({ x: 0, y: 0 });
  useEffect(() => { ref.current?.querySelector('button')?.focus(); }, []);
  // 靠近畫面邊緣時往回移，避免選單被切掉
  useEffect(() => {
    const el = ref.current!, box = el.offsetParent!.getBoundingClientRect(), all = [...el.querySelectorAll('ul')].map((u) => u.getBoundingClientRect());
    const right = Math.max(...all.map((r) => r.right)), bottom = Math.max(...all.map((r) => r.bottom));
    setShift((s) => ({ x: Math.min(0, s.x + box.right - 4 - right), y: Math.min(0, s.y + box.bottom - 4 - bottom) }));
  }, [open]);
  useEffect(() => {
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [onClose]);
  const move = (e: React.KeyboardEvent) => {
    const btn = e.target as HTMLElement, ul = btn.closest('ul')!, all = [...ul.querySelectorAll<HTMLElement>(':scope > li > button')];
    const i = all.indexOf(btn);
    const go = (el?: HTMLElement | null) => { e.preventDefault(); e.stopPropagation(); el?.focus(); };
    if (e.key === 'ArrowDown') go(all[(i + 1) % all.length]);
    else if (e.key === 'ArrowUp') go(all[(i - 1 + all.length) % all.length]);
    else if (e.key === 'ArrowRight' && btn.ariaHasPopup) { go(); btn.click(); requestAnimationFrame(() => btn.parentElement?.querySelector<HTMLElement>('ul button')?.focus()); }
    else if (e.key === 'ArrowLeft') { const up = ul.parentElement?.querySelector<HTMLElement>(':scope > button'); go(up); if (up) setOpen(-1); }
    else if (e.key === 'Escape' || e.key === 'Tab') { go(); onClose(); }
  };
  const entry = (it: MenuItem, i: number, top: boolean) => (
    <li key={it.label + i} onPointerEnter={(e) => { if (top && e.pointerType === 'mouse') setOpen('items' in it ? i : -1); }}>
      {'items' in it
        ? <>
          <button role="menuitem" aria-haspopup="menu" aria-expanded={open === i} onClick={() => setOpen(i)}>{it.label}<span aria-hidden="true">▸</span></button>
          {open === i && <ul role="menu" aria-label={it.label}>{it.items.map((s, k) => entry(s, k, false))}</ul>}
        </>
        : <button role="menuitem" onClick={() => { onClose(); if (it.value) onPick(it.value); }}>{it.label}</button>}
    </li>
  );
  return (
    <div ref={ref} className="glut-menu" style={{ left: at.x + shift.x, top: at.y + shift.y }} onKeyDown={move}>
      <ul role="menu" aria-label="右鍵選單">{items.map((it, i) => entry(it, i, true))}</ul>
    </div>
  );
}

/** HW1 的 ImGui 工具列 */
function ImGuiBar({ app }: { app: Hw1 }) {
  useApp(app);
  const [show, setShow] = useState(true);
  if (!show) return <div className="imgui mini"><button onClick={() => setShow(true)}>顯示</button></div>;
  return (
    <div className="imgui" role="toolbar" aria-label="HW1 工具列">
      <label>模型：<select value={app.current} onChange={(e) => { app.current = +e.target.value; app.changed(); }}>
        {HW1_MODELS.map((m, i) => <option key={m} value={i}>{m}</option>)}
      </select></label>
      <button onClick={() => void app.loadCurrent()}>載入</button>
      <button onClick={() => app.release()}>釋放</button>
      <i />
      {MODES.map(([m, label]) => <label key={m}><input type="radio" name="poly" checked={app.r.mode === m} onChange={() => app.setMode(m)} />{label}</label>)}
      <i />
      {app.mesh && <span className="vt">V: {app.mesh.vertices}<br />T: {app.mesh.triangles}</span>}
      <button onClick={() => setShow(false)}>隱藏</button>
    </div>
  );
}

/** 簡單模式的操作：畫面下方一排模型按鈕 */
function QuickBar({ app }: { app: HwApp }) {
  useApp(app);
  const multi = app instanceof Hw3 && app.hw4;
  return (
    <div className="quick" role="group" aria-label={multi ? '加入或移除模型' : '選擇模型'}>
      {app.quick().map((q) => <button key={q.label} aria-pressed={q.on} disabled={app.exited} onClick={q.act}>{q.label}</button>)}
    </div>
  );
}

function Window({ app, info, onRestart, canvas }: { app: HwApp; info: HwInfo; onRestart: () => void; canvas: HTMLCanvasElement }) {
  useApp(app);
  const detail = useLab((s) => s.detail);
  const host = useRef<HTMLDivElement>(null);
  const files = useRef<HTMLInputElement>(null), folder = useRef<HTMLInputElement>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [drop, setDrop] = useState(false);
  const items = app.menu();
  const hasMenu = items.length > 0 && !app.exited;

  useEffect(() => { host.current!.prepend(canvas); }, [canvas]);
  useEffect(() => {
    let last: { x: number; y: number } | null = null, pinch = 0;
    const touches = new Map<number, { x: number; y: number }>();
    const spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    const down = (e: PointerEvent) => {
      canvas.focus({ preventScroll: true });
      if (e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      last = { x: e.clientX, y: e.clientY };
      if (touches.size === 2) { pinch = spread(); return; }
      const r = canvas.getBoundingClientRect();
      app.grab(e.clientX - r.left, e.clientY - r.top, r.width, r.height, e.pointerType === 'touch');
    };
    const move = (e: PointerEvent) => {
      if (!touches.has(e.pointerId) || !last) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) { // 觸控沒有滾輪，用雙指縮放代替
        const d = spread();
        if (Math.abs(d - pinch) > 18) { app.wheel(d > pinch ? 1 : -1); pinch = d; }
        return;
      }
      app.drag(e.clientX - last.x, e.clientY - last.y);
      last = { x: e.clientX, y: e.clientY };
    };
    const up = (e: PointerEvent) => { touches.delete(e.pointerId); last = [...touches.values()][0] ?? null; };
    const wheel = (e: WheelEvent) => { if (!e.deltaY) return; e.preventDefault(); app.wheel(-e.deltaY); };
    const context = (e: MouseEvent) => {
      if (!app.menu().length || app.exited) return;
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      setMenu({ x: e.clientX - r.left, y: e.clientY - r.top });
    };
    const on = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['wheel', wheel], ['contextmenu', context]] as [string, EventListener][];
    on.forEach(([n, f]) => canvas.addEventListener(n, f, { passive: false }));
    return () => on.forEach(([n, f]) => canvas.removeEventListener(n, f));
  }, [app, canvas]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      const t = e.target as HTMLElement;
      if (t.closest('input:not([type=radio]), select, textarea, .glut-menu')) return;
      // Tab 只在畫面取得焦點時攔下，Shift+Tab 仍可離開；其他地方保留正常的鍵盤操作
      if (e.key === 'Tab' && (e.shiftKey || t !== canvas)) return;
      if (e.key.startsWith('Arrow') && t.closest('.scroll, [role=tablist], input')) return;
      // 簡單模式不讓 Esc 直接結束程式
      if (e.key === 'Escape' && (!useLab.getState().detail || (t !== canvas && t !== document.body))) return;
      if (app.key(e.key)) e.preventDefault();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [app, canvas]);

  const local = (list: FileList | null, input: HTMLInputElement) => { if (list?.length) void app.open(pickedFiles(list)); input.value = ''; canvas.focus(); };
  return (
    <section className="viewport hw-window" aria-label={`${info.no} 視窗`}>
      <div className="bar">
        <strong className="win-title">{detail ? info.window : `${info.no} ${info.title}`}</strong>
        <span className="grow" />
        {detail && hasMenu && <button className="btn" aria-haspopup="menu" onClick={() => setMenu({ x: 12, y: 12 })}>選單（右鍵）</button>}
        {(detail ? !(app instanceof Hw1) : app instanceof Hw1) && (
          <div className="seg" role="group" aria-label="繪製模式">
            {MODES.map(([m, label]) => <button key={m} aria-pressed={app.r.mode === m} onClick={() => app.setMode(m)}>{label}</button>)}
          </div>
        )}
        {app instanceof Hw3 && (app.hw4 || app.objects.length > 1) && (
          <div className="seg" role="group" aria-label="拖曳模型時">
            {[false, true].map((m) => <button key={String(m)} aria-pressed={app.moving === m} onClick={() => { app.moving = m; app.changed(); }}>{m ? '移動' : '旋轉'}</button>)}
          </div>
        )}
        {app instanceof Hw3 && !app.hw4 && (
          <label className="sky">背景 <select value={app.sky} onChange={(e) => void app.setSky(e.target.value)}>{SKY_NAMES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
        )}
        {detail && app instanceof Hw3 && <button className="btn" onClick={() => app.arrange()} disabled={app.objects.length < 2}>排開</button>}
        {!detail && <button className="btn" onClick={() => app.reset()} disabled={app.exited}>重設</button>}
        {detail && <button className="btn" onClick={() => files.current!.click()} disabled={app.exited}>載入檔案</button>}
        {(detail || (app instanceof Hw3 && app.hw4)) && <button className="btn" onClick={() => folder.current!.click()} disabled={app.exited}>載入資料夾</button>}
        <DetailToggle />
        <input ref={files} type="file" hidden multiple accept=".obj,.mtl,.png,.jpg,.jpeg,.webp,.bmp" onChange={(e) => local(e.target.files, e.target)} />
        <input ref={folder} type="file" hidden multiple {...{ webkitdirectory: '' }} onChange={(e) => local(e.target.files, e.target)} />
      </div>
      <div ref={host} className={`canvas${drop ? ' drop' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDrop(true); }} onDragLeave={() => setDrop(false)}
        onDrop={(e) => { e.preventDefault(); setDrop(false); void droppedFiles(e.dataTransfer).then((f) => app.open(f)); }}>
        {detail && app instanceof Hw1 && !app.exited && <ImGuiBar app={app} />}
        {!app.loading && !app.exited && <p className="hint">{matchMedia('(pointer: coarse)').matches ? info.hint.replace('滾輪', '雙指') : info.hint}</p>}
        {app.loading && <p className="status" role="status">讀取 {app.loading}</p>}
        {app.error && <div className="toast error" role="alert"><span>{app.error}</span><button className="btn" onClick={() => { app.error = ''; app.changed(); }}>關閉</button></div>}
        {menu && hasMenu && <GlutMenu items={items} at={menu} onPick={(v) => void app.pick(v)} onClose={() => { setMenu(null); canvas.focus(); }} />}
        {app.exited && <div className="exited"><p>程式已結束</p><button className="btn primary" onClick={onRestart} autoFocus>重新執行</button></div>}
      </div>
      <QuickBar app={app} />
    </section>
  );
}

function Dock({ app, info, stats, renderer, gpu }: { app: HwApp; info: HwInfo; stats: Stats | null; renderer: string; gpu: boolean }) {
  useApp(app);
  const [tab, setTab] = useState<'log' | 'code'>('code');
  const end = useRef<HTMLPreElement>(null);
  const lines = app.log.length;
  useEffect(() => { const box = end.current?.parentElement; if (box) box.scrollTop = box.scrollHeight; }, [lines, tab]);
  // 狀態變動時這裡會重繪；檔案清單要保持同一份，否則程式碼會一直重新下載
  const code = useMemo<SourceFile[]>(() => info.files.map((f) => ({ label: f, origin: info.no, lang: /\.(vs|fs)$/.test(f) ? 'glsl' : 'cpp', url: assetUrl(`src/${info.no}/${f}`) })), [info]);
  const tabs = [['code', '作業原始碼'], ['log', '主控台輸出']] as const;
  return (
    <div className="dock">
      <section className="perf" aria-label="效能數據">
        <div className="fps"><b>{stats ? stats.fps.toFixed(0) : '—'}</b> FPS</div>
        <FrameGraph />
        <table><tbody>
          <tr><th scope="row">GPU ms</th><td>{gpu ? ms(stats?.gpu) : '不支援'}</td></tr>
          <tr><th scope="row">CPU ms</th><td>{ms(stats?.cpu)}</td></tr>
          <tr><th scope="row">三角形</th><td>{stats ? Math.round(stats.triangles).toLocaleString() : '—'}</td></tr>
        </tbody></table>
        <p className="gpu">{renderer}</p>
      </section>
      <section className="tabs">
        <div role="tablist" aria-label="下方面板">
          {tabs.map(([id, label]) => (
            <button key={id} id={`hw-${id}`} role="tab" aria-selected={tab === id} aria-controls="hw-panel" tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                const other = id === 'code' ? 'log' : 'code';
                setTab(other);
                document.getElementById(`hw-${other}`)?.focus();
              }}>{label}</button>
          ))}
        </div>
        <div id="hw-panel" role="tabpanel" aria-labelledby={`hw-${tab}`}>
          {tab === 'code' ? <Code files={code} /> : <div className="scroll console" tabIndex={0} role="region" aria-label="主控台輸出"><pre ref={end}>{app.log.join('\n')}</pre></div>}
        </div>
      </section>
    </div>
  );
}

/** 按住時連續觸發，和鍵盤的自動重複相同 */
function KeyCap({ app, k, cap, what }: { app: HwApp; k: string; cap: string; what: string }) {
  const timer = useRef(0);
  const stop = () => { clearTimeout(timer.current); clearInterval(timer.current); };
  useEffect(() => stop, []);
  const repeat = !/^(Escape|Tab|x|F\d)$/.test(k) && !(app instanceof Hw1);
  return (
    <button className="key" aria-label={`${cap}：${what}`} disabled={app.exited}
      onPointerDown={(e) => {
        if (e.button) return;
        app.key(k);
        if (repeat) timer.current = window.setTimeout(() => { timer.current = window.setInterval(() => app.key(k), 50); }, 350);
      }}
      onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => { if (e.detail === 0) app.key(k); }}>{cap}</button>
  );
}

const Row = ({ name, v }: { name: string; v: number[] }) => <div><dt>{name}</dt><dd><span className="vec">{v.map((n, i) => <i key={i}>{(Math.abs(n) < 5e-3 ? 0 : n).toFixed(2)}</i>)}</span></dd></div>;
const rgb = (c: number[]): CSSProperties => ({ background: `rgb(${c.map((v) => Math.round(Math.min(1, v) * 255)).join()})` });

function State({ app }: { app: HwApp }) {
  useApp(app);
  if (app instanceof Hw2) return (
    <section aria-labelledby="h-state"><h2 id="h-state">目前狀態</h2>
      <dl className="values"><Row name="rotX" v={[app.rotX]} /><Row name="rotY" v={[app.rotY]} /><Row name="縮放" v={[app.scale]} /></dl>
      {app.mesh && <ul className="mats" aria-label="材質 Kd">{app.mesh.subs.map((s, i) => <li key={i}><span className="swatch" style={rgb(s.Kd)} />{s.name || '(none)'}<small>{(s.count / 3).toLocaleString()} 個三角形</small></li>)}</ul>}
    </section>
  );
  if (!(app instanceof Hw3)) return null;
  const o = app.objects[app.selected];
  return (
    <section aria-labelledby="h-state"><h2 id="h-state">場景</h2>
      <div className="seg lights" role="group" aria-label="光源">{LIGHT_MODES.map((n, i) => <button key={n} aria-pressed={app.lightMode === i} onClick={() => app.key(String(i))}>{n}</button>)}</div>
      {app.objects.length
        ? <ul className="objects" aria-label="物件">{app.objects.map((x, i) => (
          <li key={x.id}><button aria-pressed={i === app.selected} onClick={() => app.select(i)}><span>{i}</span>{x.mesh.name.replace(/\.obj$/i, '')}<small>{x.mesh.triangles.toLocaleString()}</small></button></li>
        ))}</ul>
        : <p className="empty">{app.loading ? '讀取模型中' : '場景是空的，從選單加入模型。'}</p>}
      <dl className="values">
        {o && <><Row name="位置" v={o.position} /><Row name="旋轉" v={[o.rotation[0], o.rotation[1]]} /><Row name="縮放" v={[o.scale]} /></>}
        <Row name="點光源" v={app.pointPos} /><Row name="聚光燈" v={app.spotPos} />
      </dl>
    </section>
  );
}

function Running({ info, onRestart }: { info: HwInfo; onRestart: () => void }) {
  const [run, setRun] = useState<{ app: HwApp; canvas: HTMLCanvasElement; renderer: string; gpu: boolean } | null>(null);
  const [fatal, setFatal] = useState('');
  const [stats, setStats] = useState<Stats | null>(null);
  const detail = useLab((s) => s.detail);
  useEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'application');
    canvas.setAttribute('aria-label', `${info.no} ${info.window} 即時畫面。Shift+Tab 可離開。`);
    let r: Renderer;
    try { r = new Renderer(canvas); } catch (e) { setFatal((e as Error).message); return; }
    const app = createApp(info.id, r), timer = new GpuTimer(r.gl);
    const ext = r.gl.getExtension('WEBGL_debug_renderer_info');
    const raw = String(r.gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : r.gl.RENDERER));
    setRun({ app, canvas, renderer: raw.match(/ANGLE \([^,]+, ([^,(]+)/)?.[1].trim() ?? raw, gpu: timer.supported });
    let stop = () => {};
    let alive = true;
    // 先等 shader 備妥再開始畫；模型會在之後陸續出現
    app.start().catch((e) => { if (alive) setFatal(e instanceof Error ? e.message : String(e)); });
    stop = runLoop(app, canvas, timer, setStats);
    const lost = (e: Event) => { e.preventDefault(); if (alive) setFatal('顯示卡中斷了這個畫面，請重新執行。'); };
    canvas.addEventListener('webglcontextlost', lost);
    return () => {
      alive = false;
      stop();
      timer.dispose();
      app.dispose();
      canvas.removeEventListener('webglcontextlost', lost);
      r.gl.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.remove();
    };
  }, [info]);
  const app = run?.app;
  return (
    <>
      <main id="main" className="work" tabIndex={-1}>
        {fatal ? <section className="viewport"><div className="exited"><p>{fatal}</p><button className="btn primary" onClick={onRestart}>重新執行</button></div></section>
          : run ? <Window app={run.app} info={info} onRestart={onRestart} canvas={run.canvas} /> : <section className="viewport" />}
        {!detail ? null : run ? <Dock app={run.app} info={info} stats={stats} renderer={run.renderer} gpu={run.gpu} /> : <div className="dock" />}
      </main>
      {detail && <aside className="inspector" aria-label="操作與說明">
        <header>
          <h1>{info.no}　{info.title}</h1>
          <p className="origin">{info.tech}</p>
          <p>{info.summary}</p>
        </header>
        {app && <State app={app} />}
        <section aria-labelledby="h-keys"><h2 id="h-keys">操作</h2>
          <ul className="keys">
            {app && info.keys.map((k) => <li key={k.text}><span>{k.keys.map(([key, cap]) => <KeyCap key={key} app={app} k={key} cap={cap} what={k.text} />)}</span><span>{k.text}</span></li>)}
          </ul>
          <ul className="notes">{info.mouse.map((m) => <li key={m}>{m}</li>)}</ul>
        </section>
        <section aria-labelledby="h-diff"><h2 id="h-diff">與原程式的差異</h2>
          <ul className="notes"><li>原程式是 Windows 桌面程式，這裡把 C++ 改寫成 TypeScript 與 WebGL 2，在瀏覽器執行。</li>{info.diffs.map((d) => <li key={d}>{d}</li>)}</ul>
        </section>
        <section aria-labelledby="h-more"><h2 id="h-more">用到的演算法</h2>
          <p className="links more">{info.links.map(([id, label]) => <a key={id} href={`#/${id}`}>{label}</a>)}</p>
        </section>
      </aside>}
    </>
  );
}

export default function Homework({ id }: { id: string }) {
  const [run, restart] = useReducer((n: number) => n + 1, 0);
  return <Running key={`${id}-${run}`} info={HOMEWORK.find((h) => h.id === id)!} onRestart={restart} />;
}
