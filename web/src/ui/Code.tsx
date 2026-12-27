import { useEffect, useState } from 'react';
import type { HighlighterCore } from 'shiki/core';
import type { CodeFile } from '../lab/types';

/** source 可以是內嵌的程式碼，也可以是打開時才下載的網址 */
export type SourceFile = Omit<CodeFile, 'source'> & ({ source: string } | { url: string });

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

export function Code({ files }: { files: SourceFile[] }) {
  const [i, setI] = useState(0);
  const [html, setHtml] = useState('');
  const [copied, setCopied] = useState('');
  const [text, setText] = useState('');
  const file = files[i];
  useEffect(() => {
    let on = true;
    setHtml('');
    setText('source' in file ? file.source : '載入中');
    (async () => {
      let src: string;
      if ('source' in file) src = file.source;
      else {
        const r = await fetch(file.url).catch(() => null);
        if (!on) return;
        if (!r?.ok) { setText('無法下載這個檔案，請重新整理頁面。'); return; }
        src = await r.text();
        if (on) setText(src);
      }
      try {
        const h = await getHighlighter();
        if (on) setHtml(h.codeToHtml(src.trimEnd(), { lang: file.lang, theme: 'vitesse-dark' }));
      } catch { /* 高亮失敗時保留純文字版本 */ }
    })();
    return () => { on = false; };
  }, [file]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setCopied('已複製'); } catch { setCopied('無法複製'); }
    setTimeout(() => setCopied(''), 1500);
  };
  return (
    <div className="code">
      <ul aria-label="檔案">
        {files.map((f, k) => (
          <li key={f.label + f.origin}><button aria-pressed={k === i} onClick={() => setI(k)}><span>{f.label}</span><small>{f.origin}</small></button></li>
        ))}
      </ul>
      <div className="source">
        <button className="btn copy" onClick={copy} aria-live="polite">{copied || '複製'}</button>
        <div className="scroll" tabIndex={0} role="region" aria-label={`${file.label} 原始碼`}>
          {html ? <div dangerouslySetInnerHTML={{ __html: html }} /> : <pre>{text}</pre>}
        </div>
      </div>
    </div>
  );
}
