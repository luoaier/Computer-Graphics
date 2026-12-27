import { useEffect, useState } from 'react';
import type { HighlighterCore } from 'shiki/core';
import type { LabModule } from '../lab/types';

let highlighter: Promise<HighlighterCore> | null = null;
/** 只在打開程式碼分頁時才下載語法高亮 */
const getHighlighter = () => (highlighter ??= (async () => {
  const [{ createHighlighterCore }, { createJavaScriptRegexEngine }] = await Promise.all([import('shiki/core'), import('shiki/engine/javascript')]);
  return createHighlighterCore({
    themes: [import('shiki/themes/vitesse-dark.mjs')],
    langs: [import('shiki/langs/cpp.mjs'), import('shiki/langs/glsl.mjs'), import('shiki/langs/typescript.mjs')],
    engine: createJavaScriptRegexEngine({ forgiving: true }),
  });
})());

export function Code({ module }: { module: LabModule }) {
  const [i, setI] = useState(0);
  const [html, setHtml] = useState('');
  const [copied, setCopied] = useState('');
  const file = module.code[i];
  useEffect(() => {
    let on = true;
    setHtml('');
    getHighlighter()
      .then((h) => { if (on) setHtml(h.codeToHtml(file.source.trimEnd(), { lang: file.lang, theme: 'vitesse-dark' })); })
      .catch(() => {}); // 高亮失敗時保留純文字版本
    return () => { on = false; };
  }, [file]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(file.source); setCopied('已複製'); } catch { setCopied('無法複製'); }
    setTimeout(() => setCopied(''), 1500);
  };
  return (
    <div className="code">
      <ul aria-label="檔案">
        {module.code.map((f, k) => (
          <li key={f.label + f.origin}><button aria-pressed={k === i} onClick={() => setI(k)}><span>{f.label}</span><small>{f.origin}</small></button></li>
        ))}
      </ul>
      <div className="source">
        <button className="btn copy" onClick={copy} aria-live="polite">{copied || '複製'}</button>
        <div className="scroll" tabIndex={0} role="region" aria-label={`${file.label} 原始碼`}>
          {html ? <div dangerouslySetInnerHTML={{ __html: html }} /> : <pre>{file.source}</pre>}
        </div>
      </div>
    </div>
  );
}
