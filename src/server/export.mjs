// 离线单文件 HTML 导出：把样式、脚本、Trace 数据全部内联进一个文件。
// 断网、换电脑、丢进任何浏览器（file://）都能直接打开回放。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lookupCachedTranslations } from '../translate/translate.mjs';

const WEB_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');

/** 转义成可安全放进 <script> 的 JSON */
export function scriptJson(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function renderOfflineHtml(trace) {
  const html = fs.readFileSync(path.join(WEB_DIR, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(WEB_DIR, 'styles.css'), 'utf8');
  const js = fs.readFileSync(path.join(WEB_DIR, 'app.js'), 'utf8');

  // 内嵌本机「已经缓存好」的译文（中英两个方向命中的都带上），纯本地查表不联网。
  // 注意传入的 trace 在服务端已经做过密钥打码：以打码后文本查缓存，原文打码前的译文哈希不会命中，
  // 因此不会把含未打码原文的译文意外带进导出文件。
  const candidates = [];
  for (const turn of (trace && trace.turns) || []) {
    if (turn.user && turn.user.text) candidates.push(turn.user.text);
    for (const s of turn.steps || []) {
      if ((s.kind === 'thinking' || s.kind === 'reply' || s.kind === 'note') && s.text) candidates.push(s.text);
      else if (s.kind !== 'internal' && s.tool && s.tool.resultText) candidates.push(s.tool.resultText);
    }
  }
  const offlineTr = lookupCachedTranslations(candidates, ['zh-CN', 'en']);

  const payload =
    '<script>window.__OFFLINE__ = true;\n' +
    `window.__TRACE__ = ${scriptJson(trace)};\n` +
    `window.__TR_OFFLINE__ = ${scriptJson(offlineTr)};</script>\n` +
    `<script>\n${js}\n</script>`;

  const out = html
    .replace('<link rel="stylesheet" href="static/styles.css">', `<style>\n${css}\n</style>`)
    .replace('<script src="static/app.js"></script>', () => payload);

  if (out === html || !out.includes('window.__TRACE__') || !out.includes('window.__TR_OFFLINE__')) {
    throw new Error('导出失败：index.html 模板里找不到待内联的样式/脚本占位');
  }
  return out;
}
