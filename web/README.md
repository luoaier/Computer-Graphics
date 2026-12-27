# Computer Graphics Interactive Lab

把電腦圖學課的 HW1 到 HW4 改寫成可以在瀏覽器操作的展示。所有畫面都由 WebGL 2 即時計算。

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
npm run dev        # 開發
npm test           # 矩陣、OBJ 載入、網格的單元測試
npm run build      # 型別檢查並輸出到 dist/
```

推送到 `main` 時，`.github/workflows/pages.yml` 會測試、建置並部署到 GitHub Pages。

## 結構

- `src/lib/`：自己實作的 4×4 矩陣、OBJ / MTL 解析、球面網格
- `src/lab/`：渲染迴圈、並排比較、GPU 計時、逐步動畫、載入自己的模型
- `src/modules/`：四個展示，每個檔案包含場景、公式說明與比較資料
- `src/homework/`：從作業節錄、顯示在程式碼分頁的原始碼

## 素材

- 全景圖 photostudio_02、sunflowers、veranda：[Poly Haven](https://polyhaven.com/)，CC0
- Teapot、ColorCube、TexCube：課程提供的測試模型
- `hw4-result.webp`：HW4 程式的執行截圖。角色與武器版權屬於 miHoYo，耿鬼屬於任天堂等權利人，本專案不提供這些模型檔

介面設計參考 [UI/UX Pro Max Skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill)（MIT）的無障礙、版面與 Three.js 準則。
