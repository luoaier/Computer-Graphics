import { lazy, Suspense, useEffect, useState } from 'react';
import { HOMEWORK } from '../hw/info';
import { CATALOG } from '../modules/catalog';
import { Overview } from './Overview';

const Lab = lazy(() => import('./Lab'));
const Homework = lazy(() => import('./Homework'));
const read = () => location.hash.replace(/^#\/?/, '');

export function App() {
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const item = CATALOG.find((c) => c.id === route && c.ready);
  const hw = HOMEWORK.find((h) => h.id === route);
  useEffect(() => {
    document.title = hw ? `${hw.no} ${hw.title} · CG Interactive Lab` : item ? `${item.title} · CG Interactive Lab` : 'Computer Graphics Interactive Lab';
  }, [item, hw]);

  return (
    <div className={item || hw ? 'shell shell-lab' : 'shell'}>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>跳到主要內容</a>
      <nav className="side" aria-label="主選單">
        <a className="brand" href="#/" aria-current={item || hw ? undefined : 'page'}>
          <strong>CG Interactive Lab</strong>
          <span>電腦圖學互動實驗室</span>
        </a>
        <h2>作業</h2>
        <ol className="hw-list">
          {HOMEWORK.map((h) => (
            <li key={h.id}>
              <a href={`#/${h.id}`} aria-current={hw?.id === h.id ? 'page' : undefined}>
                <span className="no">{h.no}</span>
                <span className="name">{h.title}</span>
              </a>
            </li>
          ))}
        </ol>
        <h2>演算法</h2>
        <ol>
          {CATALOG.map((c, i) => (
            <li key={c.id}>
              {c.ready ? (
                <a href={`#/${c.id}`} aria-current={item?.id === c.id ? 'page' : undefined}>
                  <span className="no">{i + 1}</span>
                  <span className="name">{c.title}<small>{c.zh}</small></span>
                  <span className="hw">{c.origins.join(' ')}</span>
                </a>
              ) : (
                <span className="todo">
                  <span className="no">{i + 1}</span>
                  <span className="name">{c.title}<small>{c.zh}</small></span>
                  <span className="hw">未完成</span>
                </span>
              )}
            </li>
          ))}
        </ol>
        <p className="side-note">演算法標示的 HW 是內容的來源作業。未完成的六項在作業中沒有實作，之後會另外新增。</p>
      </nav>
      {hw
        ? <Suspense fallback={<main id="main" className="loading">載入中</main>}><Homework id={hw.id} /></Suspense>
        : item
        ? <Suspense fallback={<main id="main" className="loading">載入中</main>}><Lab id={item.id} /></Suspense>
        : <Overview />}
    </div>
  );
}
