const HW = [
  {
    id: 'HW1', title: 'OBJ 模型載入器', tech: 'C++、OpenGL 固定管線、FreeGLUT、Dear ImGui',
    text: '自己解析 OBJ：以（位置、UV、法向量）組合去除重複頂點，把多邊形扇形三角化，再把模型置中並縮放到邊長 1。頂點在 CPU 乘上 MVP 後送進 VBO 與 IBO。工具列可以切換八個模型，以及點、線、面三種顯示方式。',
    links: [['projection', '透視投影'], ['transform', '三維變換的 CPU 版本']],
  },
  {
    id: 'HW2', title: 'Shader 與材質', tech: 'GLSL 3.30、多 SubMesh、MTL',
    text: '改用 vertex shader 計算 MVP，並讀取 MTL，依材質把模型切成多個 SubMesh，各自設定 Kd。加入滑鼠拖曳旋轉、滾輪縮放與右鍵選單。',
    links: [['transform', '三維變換'], ['projection', '透視投影']],
  },
  {
    id: 'HW3', title: '光照、貼圖與 Skybox', tech: 'Phong 與 Blinn-Phong、OpenCV、mipmap',
    text: '在 fragment shader 逐像素計算平行光、點光源與聚光燈，貼圖取代材質的 Kd。背景是貼上全景圖並緩慢旋轉的球面。支援同時載入多個模型並分別操作。',
    links: [['phong', '光照與著色'], ['texture', '紋理映射']],
  },
  {
    id: 'HW4', title: '加分作業：角色與武器場景', tech: '沿用 HW3 引擎',
    text: '用 HW3 的程式載入大型角色與武器模型，調亮環境光並更換背景。原神與崩壞系列模型的版權屬於 miHoYo，本站沒有收錄；可以在光照展示中載入自己電腦上的 OBJ 重現。',
    links: [['phong', '載入自己的模型']],
  },
];

export function Overview() {
  return (
    <main id="main" className="overview" tabIndex={-1}>
      <header>
        <h1>Computer Graphics Interactive Lab</h1>
        <p>把大學電腦圖學課的四份 OpenGL 作業，改寫成可以在瀏覽器操作的展示。每個畫面都由你的顯示卡即時計算，可以調參數、逐步播放，也能把兩種演算法放在一起比較。</p>
        <p><a className="btn primary" href="#/phong">開啟光照展示</a> <a className="btn" href="#/transform">從三維變換開始</a></p>
      </header>
      <section aria-labelledby="hw">
        <h2 id="hw">四份作業</h2>
        {HW.map((h) => (
          <article key={h.id}>
            <div className="hw-id">{h.id}</div>
            <div>
              <h3>{h.title}</h3>
              <p className="tech">{h.tech}</p>
              <p>{h.text}</p>
              {h.id === 'HW4' && (
                <figure>
                  <img src={`${import.meta.env.BASE_URL}textures/hw4-result.webp`} width={1560} height={858} loading="lazy" alt="HW4 程式執行畫面：草原背景前有多個角色、武器與一條龍" />
                  <figcaption>HW4 桌面程式的執行截圖，不是即時畫面。角色與武器版權屬於 miHoYo，耿鬼屬於任天堂等權利人。</figcaption>
                </figure>
              )}
              <p className="links">{h.links.map(([id, label]) => <a key={id} href={`#/${id}`}>{label}</a>)}</p>
            </div>
          </article>
        ))}
      </section>
      <section aria-labelledby="about">
        <h2 id="about">怎麼做的</h2>
        <p>矩陣、OBJ 解析、投影與紋理過濾都是自己實作，沒有呼叫 three.js 的現成版本。three.js 與 React Three Fiber 負責 WebGL 資源管理和視角控制。每個展示的程式碼分頁同時列出作業原始碼和網站的實作。</p>
        <p>GPU 時間使用 <code>EXT_disjoint_timer_query_webgl2</code> 量測。瀏覽器不支援時，介面會註明只有 CPU 時間。</p>
        <p>全景圖 photostudio_02、sunflowers、veranda 來自 Poly Haven（CC0）。</p>
      </section>
    </main>
  );
}
