# HW2：Shaders and Materials

依 MTL 材質把模型切成多個 sub-mesh，並用自己的 shader 顯示各部位的漫反射顏色（Kd）。

![材質顏色](../images/hw2-material.png)

## 功能

- 依 OBJ 的 `usemtl` 切分 sub-mesh
- 讀取 MTL 材質參數
- 逐一繪製 sub-mesh，並以 `glUniform3fv` 把 Kd 傳入 shader

## 操作

| 操作 | 功能 |
| --- | --- |
| 滑鼠右鍵 | 開啟選單，切換模型 |
| `W` `A` `S` `D` | 旋轉模型 |
| `Q` | 重設角度與大小 |
| `F1`／`F2`／`F3` | 點／線／面模式 |
| `Esc` | 離開 |
