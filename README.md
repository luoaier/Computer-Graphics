# 計算機圖學作業集 Computer Graphics

以 C++ 與 OpenGL 寫成的四份計算機圖學作業，從讀取 OBJ 模型開始，一路做到多光源、貼圖與多物件場景。

![HW4 多物件場景](images/CG.png)

_畫面中的《原神》與《崩壞》角色版權屬於 miHoYo，僅用於課堂作業展示。_

| 作業 | 主題 | 重點 |
| --- | --- | --- |
| [HW1](HW1) | OBJ Loader | 模型解析、正規化、頂點共用、ImGui 操作介面 |
| [HW2](HW2) | Shaders and Materials | sub-mesh、MTL 材質、GLSL 著色器 |
| [HW3](HW3) | Lighting and Texturing | Blinn-Phong、三種光源、貼圖、天空盒、多物件管理 |
| [HW4（加分）](HW4) | 多角色場景 | 以 HW3 為基礎，組合多個角色與武器模型 |

## 作品畫面

| HW1 | HW2 | HW3 |
| --- | --- | --- |
| ![HW1](images/hw1-wireframe.png) | ![HW2](images/hw2-material.png) | ![HW3](images/hw3-lights.png) |

## 互動網站

**[開啟網站](https://luoaier.github.io/Computer-Graphics/)**。[`web/`](web) 把 HW1 到 HW4 改寫成 WebGL，可以直接在瀏覽器操作，另有三維變換、透視投影、光照與紋理映射的演算法展示。

## 建置方式

環境為 Windows x64、Visual Studio 2022（v143 工具組）。

1. 開啟各作業資料夾裡的 `.sln`。
2. 組態選擇 `x64`，再選 `Debug` 或 `Release`。
3. 建置並執行。

標頭檔與 `.lib` 已放在各作業的 `Library/`。執行檔與 DLL 不在 repo 內，執行前請自行準備下列 DLL，放在執行檔旁邊：

- 全部作業：`freeglut.dll`（Debug 為 `freeglutd.dll`）、`glew32.dll`
- HW3、HW4：另需 OpenCV 4.5.5 的 `opencv_world455.dll`（Debug 為 `opencv_world455d.dll`）

## 使用的函式庫

FreeGLUT、GLEW、GLM、Dear ImGui（HW1）、OpenCV（HW3、HW4）。各函式庫與測試模型的權利屬於原作者，模型僅用於課堂作業展示。
