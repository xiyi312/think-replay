// 本地 HTTP 服务：列表 / 轨迹 / 实时跟随(SSE) / 离线导出 / 静态页。
// 只监听 127.0.0.1，不向外部发任何请求，数据不出本机。

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listAdapters, adapterAvailable } from '../adapters/index.mjs';
import { buildTrace } from '../core/build.mjs';
import { renderOfflineHtml } from './export.mjs';

const WEB_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');

const STATIC_FILES = new Map([
  ['/static/styles.css', { file: 'styles.css', type: 'text/css; charset=utf-8' }],
  ['/static/app.js', { file: 'app.js', type: 'application/javascript; charset=utf-8' }],
]);

/** 最近 90 秒内有写入的会话，视为「进行中」 */
export const RUNNING_WINDOW_MS = 90_000;
/** 每个会话的 Trace 缓存条数上限 */
const TRACE_CACHE_MAX = 8;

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
    updatedAt: meta.updatedAt || 0,
    counts: meta.counts || { turns: 0, steps: 0, thinking: 0, tools: 0, replies: 0 },
    running: Date.now() - (meta.updatedAt || 0) < RUNNING_WINDOW_MS,
  };
}

export function createServer() {
  const traceCache = new Map(); // id -> { key, trace }

  function collectSessions() {
    const out = [];
    for (const adapter of listAdapters()) {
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
    const sourceId = String(id).split(':')[0];
    for (const item of collectSessions()) {
      if (item.meta.id === id && item.adapter.id === sourceId) return item;
    }
    return null;
  }

  function getTrace(id) {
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

  function handle(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return sendJson(res, 405, { error: 'method_not_allowed' });
    }
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = url.pathname;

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
      return sendJson(res, 200, { ok: true, name: 'think-replay', version: '0.1.0' });
    }

    if (pathname === '/api/adapters') {
      return sendJson(res, 200, {
        adapters: listAdapters().map((a) => {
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
      const items = collectSessions().map(({ adapter, meta }) => publicSession(meta, adapter.name || adapter.id));
      return sendJson(res, 200, { sessions: items, generatedAt: Date.now() });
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

    if (pathname.startsWith('/api/export/')) {
      const id = decodeURIComponent(pathname.slice('/api/export/'.length));
      const trace = getTrace(id);
      if (!trace) return sendJson(res, 404, { error: 'session_not_found' });
      let html;
      try {
        html = renderOfflineHtml(trace);
      } catch (err) {
        return sendJson(res, 500, { error: String(err.message || err) });
      }
      const short = String(trace.session.id || 'trace').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(-28);
      const filename = `think-replay-${short}.html`;
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      });
      return res.end(html);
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
