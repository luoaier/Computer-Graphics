import type { HwId } from './apps';

/** [按鍵, 畫面上顯示的鍵名] */
type Key = readonly [key: string, cap: string];
export interface HwInfo {
  id: HwId;
  no: string;
  /** 原程式 glutCreateWindow 的視窗標題 */
  window: string;
  title: string;
  tech: string;
  summary: string;
  keys: { keys: Key[]; text: string }[];
  /** 畫面上的一行操作提示 */
  hint: string;
  mouse: string[];
  diffs: string[];
  files: string[];
  links: [string, string][];
}

const MODES = { keys: [['F1', 'F1'], ['F2', 'F2'], ['F3', 'F3']] as Key[], text: '點、線、面模式' };
const ESC = { keys: [['Escape', 'Esc']] as Key[], text: '離開程式' };
const chars = (s: string): Key[] => [...s].map((c) => [c, c.toUpperCase()] as const);
const HW3_KEYS = [
  { keys: [['Tab', 'Tab']] as Key[], text: '切換選取的物件' },
  { keys: chars('ijkluo'), text: '移動物件' },
  { keys: chars('4568'), text: '旋轉物件' },
  { keys: chars('q'), text: '重設角度與大小' },
  { keys: chars('x'), text: '刪除物件' },
  { keys: chars('0123'), text: '平行光、點光源、聚光燈、全部' },
  { keys: [['ArrowLeft', '←'], ['ArrowUp', '↑'], ['ArrowDown', '↓'], ['ArrowRight', '→']] as Key[], text: '移動點光源' },
  { keys: chars('wasd'), text: '移動聚光燈' },
  MODES, ESC,
];
const HW3_FILES = ['CG_HW3.cpp', 'phong_shading_demo.fs', 'phong_shading_demo.vs', 'trianglemesh.cpp', 'light.h', 'material.cpp', 'material.h', 'imagetexture.cpp', 'skybox.cpp', 'skybox.fs', 'skybox.vs', 'shaderprog.cpp', 'camera.cpp'];
const HW3_MOUSE = ['右鍵：選單', '左鍵：點選物件，拖曳旋轉（可切換成移動）', '左鍵拖曳圓點：移動光源', '滾輪：縮放選取的物件'];
const GLSL = '繪製時執行的是作業的 GLSL 檔，只改了版本宣告與精度，算式沒有動。';
const POLY = 'WebGL 沒有 glPolygonMode，點與線模式改用同一份索引畫 GL_POINTS 與 GL_LINES。';

export const HOMEWORK: HwInfo[] = [
  {
    id: 'hw1', no: 'HW1', window: 'HW1: OBJ Loader', title: 'OBJ 模型載入器', tech: 'C++、OpenGL 固定管線、FreeGLUT、Dear ImGui',
    summary: '自己解析 OBJ：以（位置、UV、法向量）組合去除重複頂點，把多邊形扇形三角化，再把模型置中並縮放到邊長 1。頂點在 CPU 乘上 MVP 後才送進 VBO。',
    keys: [
      { keys: chars('12345678'), text: '載入對應的模型' },
      { keys: chars('d'), text: '釋放目前的模型' },
      MODES, ESC,
    ],
    mouse: ['上方工具列：選模型、載入、釋放、切換點線面', '左鍵拖曳：旋轉', '滾輪：縮放'],
    diffs: ['原程式的模型不能轉，拖曳與滾輪是網站新增的，仍在 CPU 重算每個頂點。', '工具列用 HTML 重做，功能與 ImGui 版相同。', '這份作業還沒有光照，也沒有開深度測試，所以面模式是一片白色，和原程式一樣。', POLY],
    files: ['CG_HW1.cpp', 'TriangleMesh.cpp', 'TriangleMesh.h'],
    hint: '拖曳旋轉，滾輪縮放',
    links: [['projection', '透視投影'], ['transform', '三維變換的 CPU 版本']],
  },
  {
    id: 'hw2', no: 'HW2', window: 'Shader and Material', title: 'Shader 與材質', tech: 'GLSL 3.30、多 SubMesh、MTL',
    summary: '改用 vertex shader 計算 MVP，並讀取 MTL，依材質把模型切成多個 SubMesh，各自設定漫反射顏色 Kd。',
    keys: [{ keys: chars('wasd'), text: '旋轉模型' }, { keys: chars('q'), text: '重設角度與大小' }, MODES, ESC],
    mouse: ['右鍵：選單，切換七個模型', '左鍵拖曳：旋轉', '滾輪：縮放'],
    diffs: [GLSL, POLY],
    files: ['CG_HW2.cpp', 'vis_material.fs', 'vis_material.vs', 'trianglemesh.cpp', 'material.h', 'shaderprog.cpp', 'camera.cpp'],
    hint: '拖曳旋轉，滾輪縮放',
    links: [['transform', '三維變換'], ['projection', '透視投影']],
  },
  {
    id: 'hw3', no: 'HW3', window: 'Lighting and Texturing', title: '光照、貼圖與 Skybox', tech: 'Phong 與 Blinn-Phong、OpenCV、mipmap',
    summary: '在 fragment shader 逐像素計算平行光、點光源與聚光燈，貼圖取代材質的 Kd，背景是貼上全景圖的球面。可以同時載入多個模型並分別操作。',
    keys: HW3_KEYS, mouse: HW3_MOUSE,
    diffs: ['用滑鼠點選模型、拖曳光源與切換成移動是網站新增的，原程式用鍵盤操作。', GLSL, '貼圖由瀏覽器解碼，取代 OpenCV。', POLY],
    files: HW3_FILES,
    hint: '拖曳旋轉，滾輪縮放，也可以拖曳圓點移動光源',
    links: [['phong', '光照與著色'], ['texture', '紋理映射']],
  },
  {
    id: 'hw4', no: 'HW4', window: 'Lighting and Texturing', title: '加分作業：角色與武器場景', tech: '沿用 HW3 引擎',
    summary: '沿用 HW3 的程式，環境光乘上 1.5，更換背景，並在啟動時一次載入 11 個角色與武器模型。',
    keys: HW3_KEYS, mouse: HW3_MOUSE,
    diffs: [
      '原本的 11 個模型版權屬於 miHoYo，網站沒有收錄，先用課程提供的模型代替。按「載入資料夾」選自己電腦上的 TestModels_HW3，就會照原程式的順序載入。',
      '自動排列、用滑鼠點選與移動模型、拖曳光源是網站新增的。原程式的模型都從原點開始，要用鍵盤逐一移動。',
      GLSL, '貼圖由瀏覽器解碼，取代 OpenCV。', POLY,
    ],
    files: HW3_FILES,
    hint: '點選模型後拖曳旋轉，滾輪縮放',
    links: [['phong', '光照與著色']],
  },
];
