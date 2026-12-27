# Computer Graphics Interactive Lab

把電腦圖學課的 HW1 到 HW4 從 C++ 改寫到 WebGL 2，在瀏覽器裡直接操作。預設只有畫面與模型按鈕，用滑鼠旋轉、縮放和移動；按「詳細」會打開原程式的選單與按鍵說明、數據和原始碼。模型、貼圖與 shader 取自 repo 裡的作業資料夾。

HW4 原本載入的 11 個模型版權屬於 miHoYo，網站沒有收錄。在 HW4 頁面按「載入資料夾」選自己電腦上的 `TestModels_HW3`，會照原程式的順序載入，檔案只在瀏覽器裡處理。

另有四個演算法展示，可以逐步播放並比較不同做法：

| 展示 | 作業來源 |
| --- | --- |
| 3D Transformation | HW2、HW3（CPU 版本來自 HW1） |
| Perspective Projection | HW1、HW2 |
| Phong Shading | HW3、HW4 |
| Texture Mapping | HW3、HW4 |

Rasterization、Ray Tracing、Shadow Mapping、Mesh Subdivision、Bézier Curve、PBR 尚未完成，作業中也沒有實作。

## 執行

需要 Node.js 22.18 以上。

```
npm ci
npm run dev        # 開發，會先執行 npm run assets
npm test           # 矩陣、OBJ 載入、網格的單元測試
npm run build      # 型別檢查並輸出到 dist/
```

推送到 `main` 時，`.github/workflows/pages.yml` 會測試、建置並部署到 GitHub Pages。

## 結構

- `src/lib/`：自己實作的 4×4 矩陣、OBJ / MTL 解析、球面網格
- `src/hw/`：HW1 到 HW4 的移植：WebGL 繪製、鍵盤滑鼠與選單、模型載入
- `scripts/homework-assets.mjs`：從 `../HW1` 到 `../HW4` 取出模型、貼圖與原始碼，產生 `public/hw/`（不進版控）
- `src/lab/`：渲染迴圈、並排比較、GPU 計時、逐步動畫、載入自己的模型
- `src/modules/`：四個展示，每個檔案包含場景、公式說明與比較資料
- `src/homework/`：從作業節錄、顯示在程式碼分頁的原始碼

## 素材

- 全景圖 photostudio_02、sunflowers、veranda：[Poly Haven](https://polyhaven.com/)，CC0
- 模型與貼圖：課程提供的測試模型，權利屬於原作者，僅用於課堂作業展示
- `hw4-result.webp`：HW4 程式的執行截圖。角色與武器版權屬於 miHoYo，耿鬼屬於任天堂等權利人，本專案不提供這些模型檔

介面設計參考 [UI/UX Pro Max Skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill)（MIT）的無障礙、版面與 Three.js 準則。
