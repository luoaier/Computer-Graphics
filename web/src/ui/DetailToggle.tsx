import { toggleDetail, useLab } from '../lab/store';

/** 切換參數、公式、數據與程式碼面板 */
export function DetailToggle() {
  const detail = useLab((s) => s.detail), benching = useLab((s) => s.benching);
  return <button className="btn toggle" disabled={benching} aria-pressed={detail} onClick={toggleDetail}>{detail ? '收起詳細' : '詳細'}</button>;
}
