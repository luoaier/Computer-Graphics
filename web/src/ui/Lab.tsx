import { Leva } from 'leva';
import { useEffect, useLayoutEffect } from 'react';
import { steps, useLab } from '../lab/store';
import { MODULES } from '../modules';
import { Dock } from './Dock';
import { Inspector } from './Inspector';
import { Viewport } from './Viewport';

export default function Lab({ id }: { id: string }) {
  const module = MODULES.find((m) => m.id === id)!;
  const detail = useLab((s) => s.detail);
  useLayoutEffect(() => {
    const s = useLab.getState();
    s.set({
      a: module.compare[0] === module.variants[0].id ? module.compare[0] : module.variants[0].id,
      b: module.compare.find((v) => v !== module.variants[0].id)!,
      split: false, stats: [], measured: {}, readouts: [], benching: false,
      model: s.model === 'user' && s.userModel ? 'user' : module.model ?? s.model,
    });
    steps.init(module.steps.length, module.initial);
  }, [module]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, select, textarea, button, a, summary, [role=tab], [contenteditable]')) return;
      if (e.key === ' ') { e.preventDefault(); steps.toggle(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <>
      <main id="main" className="work" tabIndex={-1}>
        <Viewport module={module} />
        {detail && <Dock key={module.id} module={module} />}
      </main>
      {/* 沒有掛載 Leva 時，它會自己跳出一個浮動面板 */}
      {detail ? <Inspector module={module} /> : <Leva hidden />}
    </>
  );
}
