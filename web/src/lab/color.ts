import { ColorManagement } from 'three';

// 作業的 OpenGL 程式沒有做 sRGB 轉換。關掉色彩管理，畫面數值才會和作業一致。
// 必須比任何 new THREE.Color('#…') 更早執行，所以獨立成一個模組最先匯入。
ColorManagement.enabled = false;
