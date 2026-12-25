// 本地 HTTP 服务：列表 / 轨迹 / 实时跟随(SSE) / 离线导出 / 静态页。
// 只监听 127.0.0.1，不向外部发任何请求，数据不出本机。

import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listAdapters, adapterAvailable } from '../adapters/index.mjs';
import { buildTrace } from '../core/build.mjs';
import { renderOfflineHtml } from './export.mjs';
import { redactTrace } from '../core/redact.mjs';
import { getAdapter } from '../adapters/index.mjs';
import { translateText, translateBatch, translatorInfo } from '../translate/translate.mjs';

const WEB_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');

const STATIC_FILES = new Map([
  ['/static/styles.css', { file: 'styles.css', type: 'text/css; charset=utf-8' }],
  ['/static/app.js', { file: 'app.js', type: 'application/javascript; charset=utf-8' }],
]);

/** 最近 90 秒内有写入的会话，视为「进行中」 */
export const RUNNING_WINDOW_MS = 90_000;
/** 每个会话的 Trace 缓存条数上限 */
const TRACE_CACHE_MAX = 8;

// 记录里出现过的本地图片路径（相对会话）才可以被 /api/media 读取
const MEDIA_MIME = new Map([
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.gif', 'image/gif'],
  ['.webp', 'image/webp'],
  ['.bmp', 'image/bmp'],
  ['.svg', 'image/svg+xml'],
]);
const MEDIA_MAX_BYTES = 40 * 1024 * 1024;
const MEDIA_PATH_KEYS = ['file_path', 'filePath', 'path', 'file', 'target_file', 'notebook_path', 'image', 'image_path', 'imagePath'];

function normFsPath(p) {
  let s = String(p || '').trim().replace(/\\/g, '/').replace(/\/+/g, '/');
  if (process.platform === 'win32') s = s.toLowerCase();
  return s;
}

// 记录文本里提到的本地图片路径（工具参数、输出里都可能带）
const IMG_PATHS_RE = /[A-Za-z]:\\[^\s"'<>|*?\r\n]+?\.(?:png|jpe?g|webp|gif|bmp)|(?<![:\w/])\/(?:[^\s"'<>|*?\r\n/]+\/)*[^\s"'<>|*?\r\n/]+?\.(?:png|jpe?g|webp|gif|bmp)/gi;

function extractImgPaths(text) {
  const out = [];
  if (!text) return out;
  IMG_PATHS_RE.lastIndex = 0;
  let m;
  while ((m = IMG_PATHS_RE.exec(String(text)))) out.push(m[0]);
  return out;
}

/** 本条 trace 的工具参数 / 输出里出现过的路径（按出现顺序，去重）—— /api/media 的读取白名单 + 原始文件包的附件来源 */
function collectMediaCandidates(trace) {
  const out = [];
  const seen = new Set();
  const add = (raw) => {
    if (typeof raw !== 'string' || !raw) return;
    const n = normFsPath(raw);
    if (!n || seen.has(n)) return;
    seen.add(n);
    out.push({ raw, norm: n });
  };
  for (const turn of (trace && trace.turns) || []) {
    for (const step of turn.steps || []) {
      if (!step.tool) continue;
      const args = step.tool.args;
      if (args && typeof args === 'object') {
        for (const k of MEDIA_PATH_KEYS) add(args[k]);
        if (Array.isArray(args.paths)) for (const p of args.paths) add(p);
      }
      for (const p of extractImgPaths(step.tool.resultText || '')) add(p);
    }
  }
  return out;
}

function mediaWhitelist(trace) {
  return new Set(collectMediaCandidates(trace).map((x) => x.norm));
}

// ---------- 最小 zip（store，无压缩）：原始文件包 ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
/** @param {{name: string, data: Buffer}[]} entries */
function zipStore(entries) {
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const ent of entries) {
    const name = Buffer.from(String(ent.name).replace(/\\/g, '/'), 'utf8');
    const data = ent.data;
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 文件名
    local.writeUInt16LE(0, 8); // store
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x21, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    chunks.push(local, name, data);

    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(0, 10);
    cen.writeUInt16LE(0, 12);
    cen.writeUInt16LE(0x21, 14);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(data.length, 20);
    cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(name.length, 28);
    cen.writeUInt16LE(0, 30);
    cen.writeUInt16LE(0, 32);
    cen.writeUInt16LE(0, 34);
    cen.writeUInt16LE(0, 36);
    cen.writeUInt32LE(0, 38);
    cen.writeUInt32LE(offset, 42);
    central.push(cen, name);
    offset += local.length + name.length + data.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([chunks.length ? Buffer.concat(chunks) : Buffer.alloc(0), centralBuf, end].filter(Boolean));
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function sendText(res, status, text, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(text);
}

function sessionFile(adapter, meta) {
  try {
    return typeof adapter.watchKey === 'function' ? adapter.watchKey(meta) : meta.file || null;
  } catch {
    return meta.file || null;
  }
}

function fileRev(file) {
  if (!file) return '';
  try {
    const st = fs.statSync(file);
    return `${st.mtimeMs}:${st.size}`;
  } catch {
    return '';
  }
}

function publicSession(meta, agentName) {
  return {
    id: meta.id,
    source: meta.source,
    agent: agentName,
    title: meta.title,
    model: meta.model || '',
    cwd: meta.cwd || '',
    startedAt: meta.startedAt || 0,
    updatedAt: meta.updatedAt || meta.endedAt || 0,
    counts: meta.counts || { turns: 0, steps: 0, thinking: 0, tools: 0, replies: 0, filesChanged: 0, failed: 0 },
    running: Date.now() - (meta.updatedAt || 0) < RUNNING_WINDOW_MS,
    previewFirst: meta.previewFirst || '',
    previewLast: meta.previewLast || '',
    searchText: meta.searchText || '',
    imported: !!meta.imported,
  };
}

export function createServer() {
  const traceCache = new Map(); // id -> { key, trace }
  const importedSessions = new Map(); // 拖入的 .jsonl：id -> { meta, trace, text }（仅内存，不写用户目录）

  function collectSessions(includeHidden = false) {
    const out = [];
    for (const adapter of listAdapters()) {
      if (adapter.hidden && !includeHidden) continue;
      if (!adapterAvailable(adapter)) continue;
      let list = [];
      try {
        list = adapter.listSessions() || [];
      } catch (err) {
        console.error(`[think-replay] adapter ${adapter.id} listSessions 失败:`, err.message);
        continue;
      }
      for (const meta of list) out.push({ adapter, meta });
    }
    return out.sort((a, b) => (b.meta.updatedAt || 0) - (a.meta.updatedAt || 0));
  }

  function findSession(id) {
    if (importedSessions.has(id)) {
      return { adapter: getAdapter('workbuddy') || listAdapters()[0], meta: importedSessions.get(id).meta, imported: true };
    }
    const sourceId = String(id).split(':')[0];
    for (const item of collectSessions(true)) {
      if (item.meta.id === id && item.adapter.id === sourceId) return item;
    }
    return null;
  }

  function getTrace(id) {
    if (importedSessions.has(id)) return importedSessions.get(id).trace;
    const found = findSession(id);
    if (!found) return null;
    const { adapter, meta } = found;
    const file = sessionFile(adapter, meta);
    const key = fileRev(file);
    const hit = traceCache.get(id);
    if (hit && key && hit.key === key) return hit.trace;

    const events = adapter.readSession(meta) || [];
    const trace = buildTrace({ session: meta, events, source: adapter.id });
    if (key) {
      traceCache.delete(id);
      traceCache.set(id, { key, trace });
      while (traceCache.size > TRACE_CACHE_MAX) {
        traceCache.delete(traceCache.keys().next().value);
      }
    }
    return trace;
  }

  function handleWatch(req, res, id) {
    const found = findSession(id);
    if (!found) return sendJson(res, 404, { error: 'session_not_found' });
    const file = sessionFile(found.adapter, found.meta);

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    if (req.socket) req.socket.setNoDelay(true);

    let last = fileRev(file);
    res.write('retry: 2000\n\n');
    res.write(`event: rev\ndata: ${JSON.stringify({ rev: last })}\n\n`);

    let tick = 0;
    let closed = false;
    const timer = setInterval(() => {
      if (closed) return;
      tick++;
      const rev = fileRev(file);
      if (rev && rev !== last) {
        last = rev;
        res.write(`event: rev\ndata: ${JSON.stringify({ rev })}\n\n`);
      } else if (tick % 15 === 0) {
        res.write(`: ping ${Date.now()}\n\n`);
      }
    }, 900);

    const cleanup = () => {
      closed = true;
      clearInterval(timer);
    };
    req.on('close', cleanup);
    res.on('error', cleanup);
  }

  function readJsonBody(req, maxBytes = 512 * 1024) {
    return new Promise((resolve, reject) => {
      let size = 0;
      let over = false;
      const chunks = [];
      req.on('data', (c) => {
        if (over) return;
        size += c.length;
        if (size > maxBytes) {
          over = true;
          const e = new Error('request too large');
          e.status = 413;
          reject(e);
          return;
        }
        chunks.push(c);
      });
      req.on('end', () => {
        if (over) return;
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
        } catch {
          const e = new Error('invalid json');
          e.status = 400;
          reject(e);
        }
      });
      req.on('error', reject);
    });
  }

  async function handleTranslate(req, res) {
    try {
      const body = await readJsonBody(req);
      const to = body && (body.to === 'en' || body.to === 'zh-CN') ? body.to : '';
      const text = body && typeof body.text === 'string' ? body.text : '';
      if (!to || !text.trim()) return sendJson(res, 400, { ok: false, error: 'bad_request' });
      const r = await translateText({ text, to });
      return sendJson(res, 200, Object.assign({ ok: true, to }, r));
    } catch (err) {
      const status = (err && err.status) || 502;
      if (status >= 500) console.error('[think-replay] translate error:', (err && err.message) || err);
      return sendJson(res, status, {
        ok: false,
        error: 'translate_failed',
        message: String((err && err.message) || err),
        attempts: (err && err.attempts) || [],
      });
    }
  }

  function importCwdOf(text) {
    for (const ln of String(text).split(/\r?\n/).slice(0, 40)) {
      try { const d = JSON.parse(ln); if (d && typeof d.cwd === 'string' && d.cwd) return d.cwd; } catch {}
    }
    return '';
  }
  function importModelOf(text) {
    for (const ln of String(text).split(/\r?\n/).slice(0, 120)) {
      try {
        const d = JSON.parse(ln);
        const pd = d && d.providerData;
        const m = pd && (pd.requestModelName || pd.model || pd.requestModelId);
        if (typeof m === 'string' && m) return m;
      } catch {}
    }
    return '';
  }

  async function handleImport(req, res) {
    try {
      const body = await readJsonBody(req, 64 * 1024 * 1024);
      const text = body && typeof body.text === 'string' ? body.text : '';
      if (!text.trim()) return sendJson(res, 400, { ok: false, error: 'empty_file', message: '文件是空的' });
      const adapter = getAdapter('workbuddy');
      if (!adapter || typeof adapter.parseText !== 'function') {
        return sendJson(res, 500, { ok: false, error: 'no_parser', message: '解析器未就绪' });
      }
      const events = adapter.parseText(text) || [];
      const meaningful = events.filter((e) => e.kind === 'user' || e.kind === 'thinking' || e.kind === 'assistant_text' || e.kind === 'tool_call').length;
      if (meaningful < 1) {
        return sendJson(res, 400, { ok: false, error: 'unsupported_format', message: '没认出这是 WorkBuddy / WorkBuddy AI 的会话记录（.jsonl）' });
      }
      const cleanName = String(body.name || '导入的对话').replace(/[\/\\]/g, '_').replace(/\.jsonl$/i, '').slice(0, 80) || '导入的对话';
      const id = 'import:' + crypto.randomUUID().replace(/-/g, '').slice(0, 12);
      const trace = buildTrace({
        session: { id, source: 'import', title: cleanName, cwd: importCwdOf(text), model: importModelOf(text) },
        events,
        source: 'import',
      });
      const turns = trace.turns || [];
      const users = turns.filter((t) => t.user).map((t) => t.user.text || '');
      const replies = turns.flatMap((t) => (t.steps || []).filter((s) => s.kind === 'reply').map((s) => s.text || ''));
      const meta = Object.assign({}, trace.session, {
        id,
        source: 'import',
        title: cleanName,
        imported: true,
        file: null,
        previewFirst: users.length ? users[0].replace(/\s+/g, ' ').trim().slice(0, 90) : '',
        previewLast: replies.length ? replies[replies.length - 1].replace(/\s+/g, ' ').replace(/[#*_`>|]+/g, ' ').trim().slice(0, 110) : '',
        searchText: (users.join(' ').slice(0, 3800) + ' ' + (replies[replies.length - 1] || '').slice(0, 600)).slice(0, 4600),
      });
      meta.startedAt = meta.startedAt || trace.session.startedAt || Date.now();
      meta.updatedAt = trace.session.endedAt || meta.updatedAt || meta.startedAt;
      meta.durationMs = trace.session.durationMs || Math.max(0, meta.updatedAt - meta.startedAt);
      meta.counts = Object.assign({}, meta.counts || trace.session.counts);
      trace.session = meta;
      importedSessions.set(id, { meta, trace, text });
      while (importedSessions.size > 10) importedSessions.delete(importedSessions.keys().next().value);
      return sendJson(res, 200, { ok: true, id });
    } catch (err) {
      const status = (err && err.status) || 500;
      return sendJson(res, status, { ok: false, error: 'import_failed', message: String((err && err.message) || err) });
    }
  }

  async function handleTranslateBatch(req, res) {
    try {
      const body = await readJsonBody(req, 2 * 1024 * 1024);
      const to = body && (body.to === 'en' || body.to === 'zh-CN') ? body.to : '';
      if (!to || !Array.isArray(body.texts)) return sendJson(res, 400, { ok: false, error: 'bad_request' });
      const r = await translateBatch({ texts: body.texts, to });
      return sendJson(res, 200, { ok: true, to, results: r.results });
    } catch (err) {
      const status = (err && err.status) || 502;
      return sendJson(res, status, {
        ok: false,
        error: 'translate_failed',
        message: String((err && err.message) || err),
        attempts: (err && err.attempts) || [],
      });
    }
  }

  function handle(req, res) {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = url.pathname;

    if (pathname === '/api/import') {
      if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'method_not_allowed' });
      handleImport(req, res);
      return;
    }

    if (pathname === '/api/translate/batch') {
      // 批量按需翻译（后台预翻译合并请求用，缓存优先）
      if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'method_not_allowed' });
      handleTranslateBatch(req, res);
      return;
    }

    if (pathname === '/api/translate') {
      // 内容译文：按需翻译单条文本（POST { text, to }）
      if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'method_not_allowed' });
      handleTranslate(req, res);
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return sendJson(res, 405, { error: 'method_not_allowed' });
    }

    if (pathname === '/' || pathname === '/index.html') {
      const html = fs.readFileSync(path.join(WEB_DIR, 'index.html'), 'utf8');
      return sendText(res, 200, html, 'text/html; charset=utf-8');
    }

    const staticHit = STATIC_FILES.get(pathname);
    if (staticHit) {
      const text = fs.readFileSync(path.join(WEB_DIR, staticHit.file), 'utf8');
      return sendText(res, 200, text, staticHit.type);
    }

    if (pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, name: 'think-replay', version: '0.1.0', translate: translatorInfo() });
    }

    if (pathname === '/api/adapters') {
      return sendJson(res, 200, {
        adapters: listAdapters().filter((a) => !a.hidden).map((a) => {
          const ok = adapterAvailable(a);
          let count = 0;
          if (ok) {
            try {
              count = (a.listSessions() || []).length;
            } catch {
              count = 0;
            }
          }
          return { id: a.id, name: a.name || a.id, available: ok, sessions: count };
        }),
      });
    }

    if (pathname === '/api/sessions') {
      const imported = Array.from(importedSessions.values()).map((up) => publicSession(up.meta, '导入的日志'));
      const items = collectSessions().map(({ adapter, meta }) => publicSession(meta, adapter.name || adapter.id));
      return sendJson(res, 200, { sessions: imported.concat(items), generatedAt: Date.now() });
    }

    if (pathname === '/api/demo/sessions') {
      // 内置合成示例：给「看示例」按钮用（不出现在正常会话列表里）
      const demo = listAdapters().find((a) => a.id === 'demo');
      let items = [];
      if (demo && adapterAvailable(demo)) {
        try {
          items = (demo.listSessions() || []).map((meta) => publicSession(meta, demo.name || '示例对话'));
        } catch {
          items = [];
        }
      }
      return sendJson(res, 200, { sessions: items });
    }

    if (pathname.startsWith('/api/trace/')) {
      const id = decodeURIComponent(pathname.slice('/api/trace/'.length));
      const trace = getTrace(id);
      if (!trace) return sendJson(res, 404, { error: 'session_not_found' });
      return sendJson(res, 200, trace);
    }

    if (pathname.startsWith('/api/watch/')) {
      const id = decodeURIComponent(pathname.slice('/api/watch/'.length));
      return handleWatch(req, res, id);
    }

    if (pathname.startsWith('/api/bundle/')) {
      // 原始文件包：原始 JSONL + 记录里出现过且仍存在的图片（zip / store）
      const id = decodeURIComponent(pathname.slice('/api/bundle/'.length));
      const found = findSession(id);
      if (!found) return sendJson(res, 404, { error: 'session_not_found' });
      const upImp = importedSessions.get(id);
      const file = sessionFile(found.adapter, found.meta);
      const trace = getTrace(id);
      const entries = [];
      try {
        entries.push({ name: 'session.jsonl', data: upImp ? Buffer.from(upImp.text, 'utf8') : fs.readFileSync(file) });
      } catch {
        return sendJson(res, 404, { error: 'source_unavailable' });
      }
      let totalBytes = entries[0].data.length;
      let n = 0;
      for (const cand of collectMediaCandidates(trace || { turns: [] })) {
        if (n >= 40 || totalBytes > 60 * 1024 * 1024) break;
        const raw = cand.raw;
        const ext = path.extname(raw).toLowerCase();
        if (!MEDIA_MIME.has(ext)) continue;
        try {
          const st = fs.statSync(raw);
          if (!st.isFile() || st.size > 12 * 1024 * 1024) continue;
          const data = fs.readFileSync(raw);
          n++;
          const base = path.basename(raw).replace(/[^\w.\-]+/g, '_').slice(-56) || 'file' + ext;
          entries.push({ name: 'media/' + String(n).padStart(2, '0') + '-' + base, data });
          totalBytes += data.length;
        } catch {
          // 文件已不在：跳过
        }
      }
      const zip = zipStore(entries);
      const short = String(id).split(':').pop().replace(/[^a-zA-Z0-9_-]+/g, '-').slice(-12);
      res.writeHead(200, {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="think-replay-${short}.zip"`,
        'Content-Length': zip.length,
        'Cache-Control': 'no-store',
      });
      return res.end(zip);
    }

    if (pathname.startsWith('/api/raw/')) {
      // 下载会话原始记录（原始 JSONL）
      const id = decodeURIComponent(pathname.slice('/api/raw/'.length));
      const found = findSession(id);
      if (!found) return sendJson(res, 404, { error: 'session_not_found' });
      const upImp = importedSessions.get(id);
      const file = sessionFile(found.adapter, found.meta);
      let data;
      try {
        data = upImp ? Buffer.from(upImp.text, 'utf8') : fs.readFileSync(file);
      } catch {
        return sendJson(res, 404, { error: 'source_unavailable' });
      }
      const base = upImp ? 'session.jsonl' : path.basename(file).replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '');
      res.writeHead(200, {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Content-Disposition': `attachment; filename="${base}"`,
        'Content-Length': data.length,
        'Cache-Control': 'no-store',
      });
      return res.end(data);
    }

    if (pathname.startsWith('/api/media/')) {
      // 预览记录里提到过的本地图片：路径必须在 trace 的工具参数里出现过
      const id = decodeURIComponent(pathname.slice('/api/media/'.length));
      const reqPath = url.searchParams.get('path') || '';
      const trace = getTrace(id);
      if (!trace) return sendJson(res, 404, { error: 'session_not_found' });
      const key = normFsPath(reqPath);
      if (!key || !mediaWhitelist(trace).has(key)) return sendJson(res, 403, { error: 'media_not_in_session' });
      const mime = MEDIA_MIME.get(path.extname(reqPath).toLowerCase());
      if (!mime) return sendJson(res, 415, { error: 'unsupported_media' });
      let st;
      try {
        st = fs.statSync(reqPath);
      } catch {
        return sendJson(res, 404, { error: 'file_missing' });
      }
      if (!st.isFile() || st.size > MEDIA_MAX_BYTES) return sendJson(res, 413, { error: 'too_large' });
      let buf;
      try {
        buf = fs.readFileSync(reqPath);
      } catch {
        return sendJson(res, 403, { error: 'media_unreadable' });
      }
      res.writeHead(200, {
        'Content-Type': mime,
        'Content-Length': buf.length,
        'Cache-Control': 'private, max-age=30',
      });
      return res.end(buf);
    }

    if (pathname.startsWith('/api/export-json/')) {
      const id = decodeURIComponent(pathname.slice('/api/export-json/'.length));
      const trace = getTrace(id);
      if (!trace) return sendJson(res, 404, { error: 'session_not_found' });
      const noRedact = url.searchParams.get('raw') === '1';
      const { trace: safeTrace, count } = noRedact ? { trace, count: 0 } : redactTrace(trace);
      const body = Buffer.from(JSON.stringify(safeTrace, null, 2), 'utf8');
      const short = String(trace.session.id || 'trace').split(':').pop().replace(/[^a-zA-Z0-9_-]+/g, '-').slice(-12);
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="think-replay-${short}.json"`,
        'Content-Length': body.length,
        'X-Redacted-Count': String(count),
        'Cache-Control': 'no-store',
      });
      return res.end(body);
    }

    if (pathname.startsWith('/api/export/')) {
      const id = decodeURIComponent(pathname.slice('/api/export/'.length));
      const trace = getTrace(id);
      if (!trace) return sendJson(res, 404, { error: 'session_not_found' });
      const noRedact = url.searchParams.get('raw') === '1';
      const { trace: safeTrace, count } = noRedact ? { trace, count: 0 } : redactTrace(trace);
      let html;
      try {
        html = renderOfflineHtml(safeTrace);
      } catch (err) {
        return sendJson(res, 500, { error: String(err.message || err) });
      }
      const short = String(trace.session.id || 'trace').split(':').pop().replace(/[^a-zA-Z0-9_-]+/g, '-').slice(-12);
      const filename = `think-replay-${short}.html`;
      const buf = Buffer.from(html, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': buf.length,
        'X-Redacted-Count': String(count),
        'Cache-Control': 'no-store',
      });
      return res.end(buf);
    }

    if (pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'not_found' });
    return sendText(res, 404, 'Not found');
  }

  return http.createServer((req, res) => {
    try {
      handle(req, res);
    } catch (err) {
      console.error('[think-replay] request error:', err);
      if (!res.headersSent) sendJson(res, 500, { error: String((err && err.message) || err) });
      else res.end();
    }
  });
}

/**
 * 启动服务；端口被占用时自动向后尝试。
 * @returns {Promise<{ server: import('node:http').Server, port: number, host: string, url: string }>}
 */
export async function startServer({ port = 5177, host = '127.0.0.1', maxTries = 20 } = {}) {
  const server = createServer();
  const listenOn = (p) =>
    new Promise((resolve, reject) => {
      const onError = (err) => {
        server.removeListener('listening', onListening);
        reject(err);
      };
      const onListening = () => {
        server.removeListener('error', onError);
        resolve();
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(p, host);
    });

  let lastErr = null;
  for (let i = 0; i <= maxTries; i++) {
    try {
      await listenOn(port + i);
      const actual = server.address().port;
      return { server, port: actual, host, url: `http://${host}:${actual}` };
    } catch (err) {
      lastErr = err;
      if (err.code !== 'EADDRINUSE') throw err;
    }
  }
  throw lastErr || new Error('no free port');
}
