import { useEffect, useRef, useState } from 'react';
import { MODELS, type ModelId } from '../lab/shared';
import { Stage } from '../lab/Stage';
import { clock, steps, useLab } from '../lab/store';
import type { LabModule } from '../lab/types';
import { loadUserModel } from '../lab/userModel';
import { DetailToggle } from './DetailToggle';
import { Icon } from './Icon';

function VariantSelect({ module, slot }: { module: LabModule; slot: 'a' | 'b' }) {
  const value = useLab((s) => s[slot]);
  const set = useLab((s) => s.set);
  return (
    <select aria-label={slot === 'a' ? '演算法' : '比較的演算法'} value={value} onChange={(e) => set({ [slot]: e.target.value })}>
      {module.variants.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
    </select>
  );
}

function ModelPicker() {
  const { model, userModel, userName, userLoading, set } = useLab();
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <select aria-label="模型" value={model} onChange={(e) => set({ model: e.target.value as ModelId })}>
        {MODELS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        {userModel && <option value="user">{userName}</option>}
      </select>
      <button className="btn" disabled={userLoading} onClick={() => input.current?.click()}
        title="一次選取 OBJ、MTL 和貼圖。檔案只在瀏覽器內處理，不會上傳。">
        {userLoading ? '讀取中…' : '載入自己的模型'}
      </button>
      <input ref={input} type="file" multiple hidden accept=".obj,.mtl,.png,.jpg,.jpeg,.webp,.bmp" data-testid="model-files"
        onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) void loadUserModel(f); }} />
    </>
  );
}

function Timeline({ module }: { module: LabModule }) {
  const { playing, step, finished, speed, detail, set } = useLab();
  const range = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let id = 0;
    const loop = () => {
      if (range.current && document.activeElement !== range.current) range.current.value = String(clock.progress);
      else if (range.current && useLab.getState().playing) range.current.value = String(clock.progress);
      id = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(id);
  }, []);
  const n = module.steps.length;
  return (
    <div className="timeline">
      <div className="transport">
        <button className="icon" aria-label="上一步" onClick={() => steps.prev()}><Icon name="prev" /></button>
        <button className="icon main" aria-label={playing ? '暫停' : '播放逐步動畫'} onClick={() => steps.toggle()}><Icon name={playing ? 'pause' : 'play'} /></button>
        <button className="icon" aria-label="下一步" onClick={() => steps.next()}><Icon name="next" /></button>
      </div>
      <div className="track">
        <ol style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
          {module.steps.map((s, i) => (
            <li key={s.title}>
              <button className={finished || i < step ? 'done' : i === step ? 'now' : ''} aria-current={!finished && i === step ? 'step' : undefined}
                title={`播放第 ${i + 1} 步：${s.title}`} onClick={() => steps.only(i)}>
                <b>{i + 1}</b> {s.title}
              </button>
            </li>
          ))}
        </ol>
        <input ref={range} type="range" min={0} max={n} step={0.01} defaultValue={n} aria-label="步驟進度"
          onInput={(e) => steps.seek(Number(e.currentTarget.value))} />
      </div>
      {detail && <select aria-label="播放速度" value={speed} onChange={(e) => set({ speed: Number(e.target.value) })}>
        {[0.25, 0.5, 1, 2].map((v) => <option key={v} value={v}>{v}×</option>)}
      </select>}
    </div>
  );
}

export function Viewport({ module }: { module: LabModule }) {
  const { split, a, b, benching, userError, userInfo, userLoading, resetView, detail, set } = useLab();
  const captions = useRef<(HTMLElement | null)[]>([]);
  const [drop, setDrop] = useState(false);
  const name = (id: string) => module.variants.find((v) => v.id === id)?.name ?? '';
  const slots = split ? [a, b] : [a];
  const message = userError || userInfo;
  return (
    <section className="viewport" aria-label="3D 視窗">
      <div className="bar">
        {detail ? module.model && <ModelPicker /> : <strong className="win-title">{module.zh}</strong>}
        <span className="grow" />
        {detail && <div className="seg" role="group" aria-label="檢視方式">
          <button aria-pressed={!split} disabled={benching} onClick={() => set({ split: false })}>單一</button>
          <button aria-pressed={split} disabled={benching} onClick={() => set({ split: true })}>並排比較</button>
        </div>}
        <VariantSelect module={module} slot="a" />
        {split && (
          <>
            <button className="icon" aria-label="左右對調" onClick={() => set({ a: b, b: a })}><Icon name="swap" /></button>
            <VariantSelect module={module} slot="b" />
          </>
        )}
        <button className="btn" onClick={() => set({ resetView: resetView + 1 })}>重設視角</button>
        <DetailToggle />
      </div>
      <div className={drop ? 'canvas drop' : 'canvas'}
        onDragOver={(e) => { if (module.model) { e.preventDefault(); setDrop(true); } }}
        onDragLeave={() => setDrop(false)}
        onDrop={(e) => { e.preventDefault(); setDrop(false); if (module.model) void loadUserModel([...e.dataTransfer.files]); }}>
        <Stage module={module} captions={captions} />
        {slots.map((id, i) => (
          <div key={i} className="label" style={{ left: `calc(${(i * 100) / slots.length}% + 12px)` }}>
            <strong>{name(id)}</strong>
            <span ref={(el) => { captions.current[i] = el; }} />
          </div>
        ))}
        {split && <div className="divider" />}
        <p className="hint">{detail ? module.hint : module.hint.split('；')[0]}</p>
        {module.model && (message || userLoading) && (
          <div className={userError ? 'toast error' : 'toast'} role="status">
            <span>{userLoading ? '正在讀取模型，大型 OBJ 需要幾秒鐘' : message}</span>
            {!userLoading && <button className="btn" onClick={() => set({ userError: '', userInfo: '' })}>關閉</button>}
          </div>
        )}
      </div>
      <Timeline module={module} />
    </section>
  );
}
