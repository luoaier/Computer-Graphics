import { lazy, Suspense, useEffect, useState } from 'react';
import { CATALOG } from '../modules/catalog';
import { Overview } from './Overview';

const Lab = lazy(() => import('./Lab'));
const read = () => location.hash.replace(/^#\/?/, '');

export function App() {
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const item = CATALOG.find((c) => c.id === route && c.ready);
  useEffect(() => {
    document.title = item ? `${item.title} · CG Interactive Lab` : 'Computer Graphics Interactive Lab';
  }, [item]);

  return (
    <div className={item ? 'shell shell-lab' : 'shell'}>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>跳到主要內容</a>
      <nav className="side" aria-label="演算法選單">
        <a className="brand" href="#/" aria-current={item ? undefined : 'page'}>
          <strong>CG Interactive Lab</strong>
          <span>電腦圖學互動實驗室</span>
        </a>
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
        <p className="side-note">標示 HW 的項目以課程作業的程式為基礎。未完成的六項在作業中沒有實作，之後會另外新增。</p>
      </nav>
      {item
        ? <Suspense fallback={<main id="main" className="loading">載入中</main>}><Lab id={item.id} /></Suspense>
        : <Overview />}
    </div>
  );
}
