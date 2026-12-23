// 内容译文：按需翻译展开条目里的思考 / 回复 / 输出。
// 设计原则：
//   - 默认不联网；只有用户在界面打开「内容译文」或点条目上的「译文」时，才翻译这一条。
//   - 原文永远保留；译文只作为展示层附加，不改 Trace。
//   - 翻译源可插拔：默认 Google 翻译（免密钥）；也支持任意 OpenAI 兼容接口（本机 LLM / API）。
//   - 结果本地缓存（内存 + ~/.think-replay/translate-cache.json），重复查看不再请求。

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import tls from 'node:tls';

export const MAX_TEXT = 60000;
const MAX_CACHE_ENTRIES = 1500;
const GOOGLE_URL = 'https://translate.googleapis.com/translate_a/single?client=gtx';
const DEFAULT_PROXY = 'http://127.0.0.1:7890';

// ============================================================
//  语言判断：这条文本值不值得翻译
// ============================================================
export function scriptStats(raw) {
  let text = String(raw || '');
  text = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`\n]+`/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ');
  const cjk = (text.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || []).length;
  const latin = (text.match(/[A-Za-z]{2,}/g) || []).length;
  return { cjk, latin };
}

export function needsTranslation(text, to) {
  if (!text || typeof text !== 'string') return false;
  const { cjk, latin } = scriptStats(text);
  if (to === 'en') return cjk >= 4 && cjk >= latin * 0.9;
  // 默认译成中文：英文单词足够多，且中文占比不高
  return latin >= 8 && cjk < latin * 1.6;
}

// ============================================================
//  Markdown 保护：围栏代码块整段不送翻译；行内代码 / URL 用占位符换回来
// ============================================================
export function splitByFences(text) {
  const chunks = String(text || '').split(/(?<=\n)/);
  const parts = [];
  let buf = '';
  let code = '';
  let inFence = null;
  const flushProse = () => {
    if (buf) {
      parts.push({ code: false, text: buf });
      buf = '';
    }
  };
  for (const ln of chunks) {
    const bare = ln.replace(/\r?\n$/, '');
    const m = /^\s*(```+|~~~+)/.exec(bare);
    if (!inFence) {
      if (m) {
        flushProse();
        inFence = m[1];
        code = ln;
      } else {
        buf += ln;
      }
    } else {
      code += ln;
      if (m && m[1][0] === inFence[0] && m[1].length >= inFence.length) {
        parts.push({ code: true, text: code });
        code = '';
        inFence = null;
      }
    }
  }
  if (code) parts.push({ code: true, text: code });
  else if (buf) parts.push({ code: false, text: buf });
  return parts;
}

const PROTECT_RE = /`[^`\n]+`|https?:\/\/[^\s)\]}>"']+/g;

function protectInline(text) {
  const items = [];
  const replaced = text.replace(PROTECT_RE, (m) => {
    let item = m;
    let trail = '';
    if (item[0] !== '`') {
      const tm = /[.,;:!?，。；：！？]+$/.exec(item);
      if (tm) {
        trail = tm[0];
        item = item.slice(0, -trail.length);
      }
    }
    const i = items.length;
    items.push(item);
    return '⟦' + i + '⟧' + trail;
  });
  return { text: replaced, items };
}

function restoreInline(text, items) {
  const re = /[\u200b\u200c\u200d\ufeff]*⟦\s*(\d+)\s*⟧[\u200b\u200c\u200d\ufeff]*/g;
  const seen = new Set();
  const out = String(text || '').replace(re, (m, n) => {
    const i = Number(n);
    if (!items[i]) return m;
    seen.add(i);
    return items[i];
  });
  if (seen.size !== items.length) {
    const miss = items.length - seen.size;
    const err = new Error('translation lost ' + miss + ' protected span(s)');
    err.code = 'placeholder_lost';
    throw err;
  }
  return out;
}

function chunkText(text, max = 3500) {
  if (text.length <= max) return [{ text, sep: '' }];
  const out = [];
  let rest = text;
  while (rest.length > max) {
    let cut = rest.lastIndexOf('\n\n', max);
    let sepLen = 2;
    if (cut < max * 0.35) {
      cut = rest.lastIndexOf('\n', max);
      sepLen = 1;
    }
    if (cut < max * 0.35) {
      cut = rest.lastIndexOf(' ', max);
      sepLen = 1;
    }
    if (cut <= 0) {
      cut = max;
      sepLen = 0;
    }
    out.push({ text: rest.slice(0, cut), sep: rest.slice(cut, cut + sepLen) });
    rest = rest.slice(cut + sepLen);
  }
  if (rest) out.push({ text: rest, sep: '' });
  return out;
}

// ============================================================
//  HTTP：直连 / 本机代理（CONNECT 隧道）
// ============================================================
function postViaProxy(proxyUrl, targetUrl, body, headers, timeoutMs = 9000) {
  return new Promise((resolve, reject) => {
    let proxy;
    let target;
    try {
      proxy = new URL(proxyUrl);
      target = new URL(targetUrl);
    } catch (e) {
      return reject(new Error('invalid proxy/url'));
    }
    const targetPort = Number(target.port) || 443;
    let done = false;
    const finish = (fn, val) => {
      if (done) return;
      done = true;
      fn(val);
    };
    const req = http.request({
      host: proxy.hostname,
      port: Number(proxy.port) || 80,
      method: 'CONNECT',
      path: target.hostname + ':' + targetPort,
      headers: { Host: target.hostname + ':' + targetPort },
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error('proxy connect timeout')));
    req.on('connect', (res, socket, head) => {
      if (res.statusCode !== 200) {
        socket.destroy();
        return finish(reject, new Error('proxy CONNECT ' + res.statusCode));
      }
      if (head && head.length) socket.unshift(head);
      const tlsSock = tls.connect({ socket, servername: target.hostname, ALPNProtocols: ['http/1.1'] }, () => {
        const hreq = https.request(
          {
            host: target.hostname,
            servername: target.hostname,
            port: targetPort,
            path: target.pathname + target.search,
            method: 'POST',
            headers: Object.assign({}, headers, {
              Host: target.hostname,
              'Content-Length': Buffer.byteLength(body),
            }),
            createConnection: () => tlsSock,
          },
          (hres) => {
            const arr = [];
            hres.on('data', (c) => arr.push(c));
            hres.on('end', () =>
              finish(resolve, { status: hres.statusCode, text: Buffer.concat(arr).toString('utf8') })
            );
          }
        );
        hreq.setTimeout(timeoutMs, () => hreq.destroy(new Error('proxy request timeout')));
        hreq.on('error', (e) => finish(reject, e));
        hreq.end(body);
      });
      tlsSock.on('error', (e) => finish(reject, e));
      socket.on('error', (e) => finish(reject, e));
    });
    req.on('error', (e) => finish(reject, e));
    req.end();
  });
}

let preferredRoute = null; // 记住上次成功的通道：'direct' 或代理 URL

async function postForm(targetUrl, form, headers, timeoutMs = 9000) {
  const body = new URLSearchParams(form).toString();
  const baseHeaders = Object.assign(
    { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    headers || {}
  );
  const proxyEnv = (process.env.THINK_REPLAY_TRANSLATE_PROXY || '').trim();
  const proxyDisabled = proxyEnv.toLowerCase() === 'off' || proxyEnv === '0';

  const routes = [];
  const add = (r) => {
    if (r && !routes.includes(r)) routes.push(r);
  };
  if (proxyEnv && !proxyDisabled) {
    add(proxyEnv);
    add('direct');
    add(DEFAULT_PROXY);
  } else {
    add('direct');
    if (!proxyDisabled) add(DEFAULT_PROXY);
  }
  if (preferredRoute && routes.includes(preferredRoute)) {
    routes.splice(routes.indexOf(preferredRoute), 1);
    routes.unshift(preferredRoute);
  }

  let lastErr = null;
  for (const route of routes) {
    try {
      let text;
      if (route === 'direct') {
        const r = await fetch(targetUrl, {
          method: 'POST',
          headers: baseHeaders,
          body,
          signal: AbortSignal.timeout(Math.min(timeoutMs, 4500)),
        });
        text = await r.text();
        if (!r.ok) throw new Error('HTTP ' + r.status);
      } else {
        const r = await postViaProxy(route, targetUrl, body, baseHeaders, Math.min(timeoutMs, 8000));
        if (r.status < 200 || r.status >= 300) throw new Error('proxy HTTP ' + r.status);
        text = r.text;
      }
      preferredRoute = route;
      return text;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('translation network error');
}

// ============================================================
//  Google 翻译（translate.googleapis.com 免密钥端点）
// ============================================================
async function googleChunk(text, to) {
  const raw = await postForm(
    GOOGLE_URL,
    { q: text, sl: 'auto', tl: to === 'en' ? 'en' : 'zh-CN', dt: 't', format: 'text' },
    { 'User-Agent': 'Mozilla/5.0 (think-replay)' }
  );
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error('google: bad response');
  }
  if (!Array.isArray(data) || !Array.isArray(data[0])) throw new Error('google: unexpected shape');
  const out = data[0]
    .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
    .join('');
  if (!out) throw new Error('google: empty translation');
  return out;
}

async function googleTranslate(text, to) {
  const parts = splitByFences(text);
  let out = '';
  for (const part of parts) {
    if (part.code) {
      out += part.text;
      continue;
    }
    // 保留首尾空白/换行，避免代码块与正文粘在一起
    const mm = /^(\s*)([\s\S]*?)(\s*)$/.exec(part.text);
    const lead = mm ? mm[1] : '';
    const core = mm ? mm[2] : part.text;
    const trail = mm ? mm[3] : '';
    if (!core) {
      out += part.text;
      continue;
    }
    const { text: protectedText, items } = protectInline(core);
    const chunks = chunkText(protectedText, 3500);
    let translated = '';
    for (const c of chunks) {
      const r = await googleChunk(c.text, to);
      translated += r + c.sep;
    }
    out += lead + restoreInline(translated, items) + trail;
  }
  return out;
}

// ============================================================
//  OpenAI 兼容接口（本地 LLM / 自有 API Key）
// ============================================================
async function llmTranslate(text, to) {
  const base = (process.env.THINK_REPLAY_LLM_BASE_URL || '').trim().replace(/\/+$/, '');
  if (!base) throw new Error('THINK_REPLAY_LLM_BASE_URL 未配置');
  const model = (process.env.THINK_REPLAY_LLM_MODEL || 'gpt-4o-mini').trim();
  const key = (process.env.THINK_REPLAY_LLM_API_KEY || process.env.OPENAI_API_KEY || '').trim();
  const langName = to === 'en' ? 'English' : 'Simplified Chinese';
  const system =
    'You are a translation engine. Translate the user-provided text into ' + langName +
    '. Preserve Markdown formatting, fenced code blocks, inline code, URLs, commands and technical identifiers exactly as written; never translate code. Output only the translation, with no preamble or notes.';
  const chunks = chunkText(text, 8000);
  let out = '';
  for (const c of chunks) {
    const headers = { 'Content-Type': 'application/json' };
    if (key) headers.Authorization = 'Bearer ' + key;
    const body = JSON.stringify({
      model,
      temperature: 0.1,
      stream: false,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: c.text },
      ],
    });
    const r = await fetch(base + '/chat/completions', {
      method: 'POST',
      headers,
      body,
      signal: AbortSignal.timeout(60000),
    });
    const raw = await r.text();
    if (!r.ok) throw new Error('llm HTTP ' + r.status + ': ' + raw.slice(0, 120));
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error('llm: bad response');
    }
    let content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (Array.isArray(content)) content = content.map((x) => (typeof x === 'string' ? x : x && x.text) || '').join('');
    if (typeof content !== 'string' || !content.trim()) throw new Error('llm: empty translation');
    content = content.trim();
    const wrapped = /^```[a-zA-Z]*\n([\s\S]*)\n```$/.exec(content);
    if (wrapped) content = wrapped[1].trim();
    out += content + c.sep;
  }
  return out.trim();
}

// ============================================================
//  缓存
// ============================================================
function cacheFile() {
  const v = (process.env.THINK_REPLAY_TRANSLATE_CACHE || '').trim();
  if (v.toLowerCase() === 'off' || v === '0') return '';
  if (v) return v;
  return path.join(os.homedir(), '.think-replay', 'translate-cache.json');
}

const mem = new Map();
let loaded = false;
let saveTimer = null;

function loadCache() {
  if (loaded) return;
  loaded = true;
  const file = cacheFile();
  if (!file) return;
  try {
    const raw = fs.readFileSync(file, 'utf8');
    const data = JSON.parse(raw);
    const items = (data && data.items) || {};
    for (const [k, v] of Object.entries(items)) {
      if (v && typeof v.t === 'string') mem.set(k, { text: v.t, provider: v.p || 'cache', at: v.a || 0 });
    }
  } catch {
    // 没缓存或损坏：从空开始
  }
}

function scheduleSave() {
  const file = cacheFile();
  if (!file) return;
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      const entries = Array.from(mem.entries()).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, MAX_CACHE_ENTRIES);
      const items = {};
      for (const [k, v] of entries) items[k] = { t: v.text, p: v.provider, a: v.at };
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify({ v: 1, items }));
      fs.renameSync(tmp, file);
    } catch {
      // 缓存写失败不影响翻译结果
    }
  }, 300);
  if (saveTimer.unref) saveTimer.unref();
}

export function clearMemoryCache() {
  mem.clear();
  loaded = false;
}

// ============================================================
//  对外入口
// ============================================================
export function acknowledgeCache() {
  loadCache();
}

export function translatorInfo() {
  const want = (process.env.THINK_REPLAY_TRANSLATE_PROVIDER || '').trim().toLowerCase();
  if (want === 'off') return { provider: 'off', available: false };
  let provider = want;
  if (!provider) provider = process.env.THINK_REPLAY_LLM_BASE_URL ? 'llm' : 'google';
  if (provider === 'auto') provider = process.env.THINK_REPLAY_LLM_BASE_URL ? 'llm' : 'google';
  if (provider !== 'google' && provider !== 'llm') return { provider, available: false };
  return { provider, available: true };
}

export async function translateText({ text, to }) {
  if (typeof text !== 'string' || !text.trim()) {
    const e = new Error('text required');
    e.status = 400;
    throw e;
  }
  if (to !== 'zh-CN' && to !== 'en') {
    const e = new Error('to must be zh-CN or en');
    e.status = 400;
    throw e;
  }
  if (text.length > MAX_TEXT) {
    const e = new Error('text too long');
    e.status = 413;
    throw e;
  }
  if (!needsTranslation(text, to)) {
    return { text, provider: 'none', cached: true, same: true };
  }
  loadCache();
  const key = crypto.createHash('sha256').update(to + '\n' + text).digest('hex');
  const hit = mem.get(key);
  if (hit) return { text: hit.text, provider: hit.provider, cached: true, same: false };

  const info = translatorInfo();
  if (!info.available) {
    const e = new Error(info.provider === 'off' ? 'translation disabled' : 'unknown translator: ' + info.provider);
    e.status = 503;
    throw e;
  }
  let result;
  const started = Date.now();
  if (info.provider === 'llm') {
    result = await llmTranslate(text, to);
  } else {
    result = await googleTranslate(text, to);
  }
  const provider = info.provider;
  mem.set(key, { text: result, provider, at: Date.now() });
  if (mem.size > MAX_CACHE_ENTRIES * 1.2) {
    const oldest = Array.from(mem.entries()).sort((a, b) => a[1].at - b[1].at)[0];
    if (oldest) mem.delete(oldest[0]);
  }
  scheduleSave();
  return { text: result, provider, cached: false, same: false, ms: Date.now() - started };
}

export const _internals = { protectInline, restoreInline, chunkText, postForm, postViaProxy };
