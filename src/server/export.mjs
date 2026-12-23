// 离线单文件 HTML 导出：把样式、脚本、Trace 数据全部内联进一个文件。
// 断网、换电脑、丢进任何浏览器（file://）都能直接打开回放。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

  const payload =
    '<script>window.__OFFLINE__ = true;\n' +
    `window.__TRACE__ = ${scriptJson(trace)};</script>\n` +
    `<script>\n${js}\n</script>`;

  const out = html
    .replace('<link rel="stylesheet" href="static/styles.css">', `<style>\n${css}\n</style>`)
    .replace('<script src="static/app.js"></script>', () => payload);

  if (out === html || !out.includes('window.__TRACE__')) {
    throw new Error('导出失败：index.html 模板里找不到待内联的样式/脚本占位');
  }
  return out;
}
