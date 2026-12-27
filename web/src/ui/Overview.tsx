import { HOMEWORK } from '../hw/info';

export function Overview() {
  return (
    <main id="main" className="overview" tabIndex={-1}>
      <header>
        <h1>電腦圖學作業，在瀏覽器裡執行</h1>
        <p>四份 OpenGL 作業從 C++ 改寫到 WebGL，視窗、選單和按鍵都照原程式。模型用的是作業附的同一批檔案，HW2 到 HW4 執行的也是作業裡的 shader。</p>
        <p>{HOMEWORK.map((h, i) => <a key={h.id} className={i === 2 ? 'btn primary' : 'btn'} href={`#/${h.id}`}>執行 {h.no}</a>)}</p>
      </header>
      <section aria-labelledby="hw">
        <h2 id="hw">四份作業</h2>
        {HOMEWORK.map((h) => (
          <article key={h.id}>
            <div className="hw-id">{h.no}</div>
            <div>
              <h3><a href={`#/${h.id}`}>{h.title}</a></h3>
              <p className="tech">{h.tech}</p>
              <p>{h.summary}</p>
              {h.id === 'hw4' && (
                <figure>
                  <img src={`${import.meta.env.BASE_URL}textures/hw4-result.webp`} width={1560} height={858} loading="lazy" alt="HW4 程式執行畫面：草原背景前有多個角色、武器與一條龍" />
                  <figcaption>HW4 桌面程式的執行截圖。角色與武器版權屬於 miHoYo，耿鬼屬於任天堂等權利人。網站沒有收錄 miHoYo 的模型，可以在 HW4 載入自己電腦上的檔案重現。</figcaption>
                </figure>
              )}
              <p className="links"><a href={`#/${h.id}`}>執行 {h.no}</a>{h.links.map(([id, label]) => <a key={id} href={`#/${id}`}>{label}</a>)}</p>
            </div>
          </article>
        ))}
      </section>
      <section aria-labelledby="about">
        <h2 id="about">演算法展示</h2>
        <p>三維變換、透視投影、光照與紋理映射另外各有一頁，可以逐步播放計算過程，並把不同做法放在一起比較。</p>
        <p>矩陣、OBJ 解析、投影與紋理過濾都是自己實作，沒有呼叫 three.js 的現成版本。演算法頁面由 three.js 與 React Three Fiber 管理 WebGL 資源和視角，作業頁面直接呼叫 WebGL 2。</p>
        <p>GPU 時間使用 <code>EXT_disjoint_timer_query_webgl2</code> 量測。瀏覽器不支援時，介面會註明。</p>
        <p>全景圖 photostudio_02、sunflowers、veranda 來自 Poly Haven（CC0）。</p>
      </section>
    </main>
  );
}
