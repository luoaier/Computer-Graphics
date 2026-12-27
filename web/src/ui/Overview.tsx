import { HOMEWORK } from '../hw/info';
import { CATALOG } from '../modules/catalog';

const base = import.meta.env.BASE_URL;

export function Overview() {
  return (
    <main id="main" className="overview" tabIndex={-1}>
      <h1>電腦圖學作業</h1>
      <p>點一份作業，直接在瀏覽器裡操作。</p>
      <ul className="cards">
        {HOMEWORK.map((h) => (
          <li key={h.id}>
            <a href={`#/${h.id}`}>
              <img src={`${base}thumbs/${h.id}.webp`} width={720} height={450} alt="" />
              <span><b>{h.no}</b> {h.title}</span>
            </a>
          </li>
        ))}
      </ul>
      <h2>演算法展示</h2>
      <p className="links">{CATALOG.filter((c) => c.ready).map((c) => <a key={c.id} href={`#/${c.id}`}>{c.zh}</a>)}</p>
      <details>
        <summary>關於這個網站</summary>
        <p>四份 OpenGL 作業從 C++ 改寫到 WebGL 2。模型用的是作業附的檔案，HW2 到 HW4 執行的也是作業裡的 shader。每頁右上角的「詳細」有原本的按鍵、數據與原始碼。</p>
        <p>矩陣、OBJ 解析、投影與紋理過濾都是自己實作。演算法頁面由 three.js 與 React Three Fiber 管理 WebGL 資源和視角。GPU 時間使用 <code>EXT_disjoint_timer_query_webgl2</code> 量測。</p>
        <figure>
          <img src={`${base}textures/hw4-result.webp`} width={1560} height={858} loading="lazy" alt="HW4 程式執行畫面：草原背景前有多個角色、武器與一條龍" />
          <figcaption>HW4 桌面程式的執行截圖。角色與武器版權屬於 miHoYo，耿鬼屬於任天堂等權利人。網站沒有收錄 miHoYo 的模型，可以在 HW4 載入自己電腦上的檔案重現。</figcaption>
        </figure>
        <p>全景圖 photostudio_02、sunflowers、veranda 來自 Poly Haven（CC0）。</p>
      </details>
    </main>
  );
}
