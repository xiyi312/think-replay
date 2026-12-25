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

async function postBody(targetUrl, body, headers, timeoutMs = 9000) {
  const baseHeaders = headers || {};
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
          signal: AbortSignal.timeout(Math.min(timeoutMs, 6000)),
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

async function postForm(targetUrl, form, headers, timeoutMs = 9000) {
  const body = new URLSearchParams(form).toString();
  return postBody(
    targetUrl,
    body,
    Object.assign({ 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' }, headers || {}),
    timeoutMs
  );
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

// ============================================================
//  通用正文映射：围栏代码块原样保留；行内代码/URL 占位保护；分块翻译后回填
//  batchTranslate: (string[], 'zh-CN'|'en') => Promise<string[]>，一次可翻多条
// ============================================================
async function translateProseByBatch(text, to, batchTranslate, chunkSize = 3500, batchItems = 20, batchChars = 16000) {
  const parts = splitByFences(text);
  const jobs = []; // 每项 { partIdx, chunkIdx, sep, text }
  const prose = []; // 每个正文段 { lead, trail, items, chunkCount }

  parts.forEach((part) => {
    if (part.code) {
      prose.push({ codeText: part.text });
      return;
    }
    const mm = /^(\s*)([\s\S]*?)(\s*)$/.exec(part.text);
    const lead = mm ? mm[1] : '';
    const core = mm ? mm[2] : part.text;
    const trail = mm ? mm[3] : '';
    if (!core) {
      prose.push({ codeText: part.text });
      return;
    }
    const { text: protectedText, items } = protectInline(core);
    const chunks = chunkText(protectedText, chunkSize);
    const entry = { lead, trail, items, chunkCount: chunks.length };
    const partIdx = prose.length;
    prose.push(entry);
    chunks.forEach((c, chunkIdx) => {
      jobs.push({ partIdx, chunkIdx, sep: c.sep, text: c.text });
    });
  });

  // 按批打包（控制单批条数与总字符数）
  const batches = [];
  let cur = [];
  let curChars = 0;
  for (const j of jobs) {
    if (cur.length && (cur.length >= batchItems || curChars + j.text.length > batchChars)) {
      batches.push(cur);
      cur = [];
      curChars = 0;
    }
    cur.push(j);
    curChars += j.text.length;
  }
  if (cur.length) batches.push(cur);

  const results = new Map(); // job -> translated string
  // 批之间并发限制为 2，避免突发打爆免费端点
  let cursor = 0;
  async function worker() {
    while (cursor < batches.length) {
      const b = batches[cursor++];
      const out = await batchTranslate(b.map((j) => j.text), to);
      if (!Array.isArray(out) || out.length !== b.length) {
        throw new Error('batch size mismatch');
      }
      for (let i = 0; i < b.length; i++) results.set(b[i], String(out[i] || ''));
    }
  }
  await Promise.all([worker(), worker()]);

  // 组装回每个正文段
  const partJoined = new Array(prose.length).fill('');
  const partDone = new Array(prose.length).fill(0);
  for (const j of jobs) {
    partJoined[j.partIdx] += (results.get(j) || '') + j.sep;
    partDone[j.partIdx]++;
  }
  return prose
    .map((p, idx) => {
      if (p.codeText != null) return p.codeText;
      if (partDone[idx] !== p.chunkCount) throw new Error('missing translated chunk');
      return p.lead + restoreInline(partJoined[idx], p.items) + p.trail;
    })
    .join('');
}

// ============================================================
//  微软 Edge 免密钥端点（edge.microsoft.com/translate/translatetext）
//  优点：不需要 token / cookie / API Key，国内可直连，支持数组批量，质量为微软神经网络翻译
// ============================================================
const EDGE_TR_URL = 'https://edge.microsoft.com/translate/translatetext?from=&to=';
const EDGE_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';

async function edgeBatch(texts, to) {
  if (!texts.length) return [];
  const target = to === 'en' ? 'en' : 'zh-Hans';
  const url = EDGE_TR_URL + encodeURIComponent(target) + '&isEnterpriseClient=false';
  const raw = await postBody(
    url,
    JSON.stringify(texts),
    { 'Content-Type': 'application/json;charset=UTF-8', 'User-Agent': EDGE_UA },
    9000
  );
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error('edge: bad response');
  }
  if (!Array.isArray(data) || data.length !== texts.length) throw new Error('edge: unexpected batch shape');
  return data.map((d) => {
    const t = d && Array.isArray(d.translations) && d.translations[0] && d.translations[0].text;
    if (typeof t !== 'string' || !t) throw new Error('edge: empty translation item');
    return t;
  });
}

async function edgeTranslate(text, to) {
  return translateProseByBatch(text, to, edgeBatch);
}

async function googleTranslate(text, to) {
  return translateProseByBatch(
    text,
    to,
    async (chunks) => {
      const out = [];
      for (const c of chunks) out.push(await googleChunk(c, to));
      return out;
    },
    3500,
    4,
    8000
  );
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
//  缓存：内存 LRU（热数据）+ 按内容哈希分文件持久化（冷数据）
//  - 文件路径：cacheDir()/<hash 前 2 位>/<hash>.json
//  - 命中按路径直接读，不扫目录、不整文件重写；重启服务照样命中
//  - 内容哈希包含目标语言 to，所以同一原文改几个字后旧缓存自动失效
// ============================================================
const MEM_MAX = 2000;
const DISK_MAX_FILES = 30000;
let diskWrites = 0;
let pruneScheduled = false;

function diskEnabled() {
  const v = (process.env.THINK_REPLAY_TRANSLATE_CACHE || '').trim().toLowerCase();
  return v !== 'off' && v !== '0';
}

function cacheDir() {
  const customDir = (process.env.THINK_REPLAY_TRANSLATE_CACHE_DIR || '').trim();
  if (customDir) return customDir;
  const v = (process.env.THINK_REPLAY_TRANSLATE_CACHE || '').trim();
  if (v && v.toLowerCase() !== 'off' && v !== '0' && !v.toLowerCase().endsWith('.json')) return v;
  if (v && v.toLowerCase().endsWith('.json')) return path.join(path.dirname(v), 'translate-cache-store');
  return path.join(os.homedir(), '.think-replay', 'translate-cache');
}

function legacyCacheFiles() {
  if (!diskEnabled()) return [];
  const out = [path.join(os.homedir(), '.think-replay', 'translate-cache.json')];
  const v = (process.env.THINK_REPLAY_TRANSLATE_CACHE || '').trim();
  if (v.toLowerCase().endsWith('.json') && !out.includes(v)) out.push(v);
  return out;
}

function cachePathFor(key) {
  return path.join(cacheDir(), key.slice(0, 2), key + '.json');
}

const mem = new Map();
let loaded = false;

function memSet(key, entry) {
  if (mem.has(key)) mem.delete(key);
  mem.set(key, entry);
  while (mem.size > MEM_MAX) mem.delete(mem.keys().next().value);
}

function memGet(key) {
  const hit = mem.get(key);
  if (!hit) return null;
  mem.delete(key);
  mem.set(key, hit);
  return hit;
}

function writeDiskEntry(key, entry) {
  if (!diskEnabled()) return;
  try {
    const file = cachePathFor(key);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + '.tmp.' + process.pid + '.' + Math.floor(Math.random() * 1e6);
    fs.writeFileSync(tmp, JSON.stringify({ t: entry.text, p: entry.provider, a: entry.at || Date.now() }));
    fs.renameSync(tmp, file);
    diskWrites++;
    schedulePruneIfNeeded();
  } catch {
    // 磁盘缓存写失败不影响翻译结果
  }
}

function loadCache() {
  if (loaded) return;
  loaded = true;
  // 一次性迁移旧版整文件 JSON 缓存到新目录（迁移后改名保留，不删除用户数据）
  for (const legacy of legacyCacheFiles()) {
    try {
      if (!fs.existsSync(legacy)) continue;
      const data = JSON.parse(fs.readFileSync(legacy, 'utf8'));
      const items = (data && data.items) || {};
      for (const [k, v] of Object.entries(items)) {
        if (!/^[0-9a-f]{64}$/.test(k) || !v || typeof v.t !== 'string') continue;
        const entry = { text: v.t, provider: v.p || 'cache', at: v.a || Date.now() };
        memSet(k, entry);
        writeDiskEntry(k, entry);
      }
      try { fs.renameSync(legacy, legacy + '.migrated'); } catch {}
    } catch {
      // 旧缓存损坏不影响正常使用
    }
  }
  if (diskEnabled()) schedulePruneIfNeeded(true);
}

function getCached(key) {
  loadCache();
  const hit = memGet(key);
  if (hit) return { text: hit.text, provider: hit.provider, cached: true, same: false };
  if (diskEnabled()) {
    try {
      const raw = fs.readFileSync(cachePathFor(key), 'utf8');
      const d = JSON.parse(raw);
      if (d && typeof d.t === 'string' && d.t) {
        const entry = { text: d.t, provider: d.p || 'cache', at: d.a || 0 };
        memSet(key, entry);
        return { text: entry.text, provider: entry.provider, cached: true, same: false };
      }
    } catch {
      // ENOENT 或损坏：当作未命中
    }
  }
  return null;
}

function setCached(key, text, provider) {
  const entry = { text, provider, at: Date.now() };
  memSet(key, entry);
  writeDiskEntry(key, entry);
}

function schedulePruneIfNeeded(force = false) {
  if (pruneScheduled || !diskEnabled()) return;
  if (!force && diskWrites < 3000) return;
  pruneScheduled = true;
  const timer = setTimeout(() => {
    pruneDiskCache().catch(() => {}).finally(() => { pruneScheduled = false; diskWrites = 0; });
  }, force ? 8000 : 1000);
  if (timer.unref) timer.unref();
}

async function pruneDiskCache() {
  const dir = cacheDir();
  const all = [];
  const hex = '0123456789abcdef';
  for (const a of hex) {
    for (const b of hex) {
      const sub = path.join(dir, a + b);
      let names = [];
      try { names = fs.readdirSync(sub); } catch { continue; }
      for (const n of names) {
        if (!n.endsWith('.json') || n.includes('.tmp.')) continue;
        try {
          const st = fs.statSync(path.join(sub, n));
          all.push({ file: path.join(sub, n), mtime: st.mtimeMs });
        } catch {}
      }
      // 每扫描 16 个目录让出一次事件循环，避免卡顿接口
      if ((all.length & 1023) === 0) await new Promise((r) => setImmediate(r));
    }
  }
  if (all.length <= DISK_MAX_FILES) return;
  all.sort((x, y) => x.mtime - y.mtime);
  const toDelete = all.slice(0, all.length - Math.floor(DISK_MAX_FILES * 0.8));
  for (const item of toDelete) {
    try { fs.unlinkSync(item.file); } catch {}
  }
}

// ============================================================
//  对外入口
// ============================================================
export function acknowledgeCache() {
  loadCache();
}

export function providerPlan() {
  const want = (process.env.THINK_REPLAY_TRANSLATE_PROVIDER || '').trim().toLowerCase();
  if (want === 'off') return [];
  const hasLlm = !!(process.env.THINK_REPLAY_LLM_BASE_URL || '').trim();
  if (!want || want === 'auto') return ['edge', 'google', ...(hasLlm ? ['llm'] : [])];
  if (want === 'microsoft') return ['edge', 'google', ...(hasLlm ? ['llm'] : [])];
  if (want === 'edge' || want === 'google' || want === 'llm') {
    // 显式指定单一源时不偷偷外发给别家（尊重隐私/用途选择）
    if (want === 'llm' && !hasLlm) return [];
    return [want];
  }
  return ['edge', 'google', ...(hasLlm ? ['llm'] : [])];
}

export function translatorInfo() {
  const plan = providerPlan();
  return { provider: plan.length ? (plan.length > 1 ? 'auto' : plan[0]) : 'off', chain: plan, available: plan.length > 0 };
}

const inflight = new Map(); // key -> Promise
const cooldown = { edge: 0, google: 0, llm: 0 }; // 冷却截止时间（熔断，避免反复撞 429/超时）

export function clearMemoryCache() {
  mem.clear();
  inflight.clear();
  cooldown.edge = 0;
  cooldown.google = 0;
  cooldown.llm = 0;
  loaded = false;
}

export function _shortErrReason(e) {
  const msg = String((e && e.message) || e || '');
  if (/timeout|abort/i.test(msg)) return '连接超时';
  if (/HTTP 429|proxy HTTP 429/.test(msg)) return '被限流 (429)';
  const hm = /HTTP (\d+)/.exec(msg);
  if (hm && Number(hm[1]) >= 500) return '服务端错误 (' + hm[1] + ')';
  if (hm && Number(hm[1]) >= 400) return '接口拒绝 (' + hm[1] + ')';
  if (/placeholder_lost|protected span/.test(msg)) return '译文占位符丢失';
  if (/fetch failed|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|network|socket|connect/i.test(msg)) return '网络连不上';
  return msg.slice(0, 80) || '未知错误';
}

function noteFailure(provider, err) {
  const msg = String((err && err.message) || err || '');
  if (/timeout|abort|HTTP 429|proxy HTTP 429|HTTP 5\d\d|fetch failed|ECONNREFUSED|ENOTFOUND|network|socket|connect/i.test(msg)) {
    cooldown[provider] = Date.now() + 25000; // 25s 内自动链路先走别家，不反复撞墙
  }
}

async function runProvider(provider, text, to) {
  if (provider === 'edge') return edgeTranslate(text, to);
  if (provider === 'google') return googleTranslate(text, to);
  if (provider === 'llm') return llmTranslate(text, to);
  throw new Error('unknown provider: ' + provider);
}

function validateTranslateArgs(text, to) {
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
}

function hashOf(to, text) {
  return crypto.createHash('sha256').update(to + '\n' + text).digest('hex');
}

async function translateUncached(text, to, key) {
  const fullPlan = providerPlan();
  if (!fullPlan.length) {
    const e = new Error('translation disabled or not configured');
    e.status = 503;
    throw e;
  }
  // 多源模式下跳过刚失败冷却中的源；但如果全在冷却，仍照常尝试，绝不卡死
  const active = fullPlan.length > 1 ? fullPlan.filter((p) => (cooldown[p] || 0) <= Date.now()) : fullPlan;
  const plan = active.length ? active : fullPlan;

  const attempts = [];
  for (const provider of plan) {
    try {
      const result = await runProvider(provider, text, to);
      cooldown[provider] = 0;
      setCached(key, result, provider);
      return { text: result, provider, cached: false, same: false, attempts, fallbacks: attempts.length };
    } catch (err) {
      noteFailure(provider, err);
      attempts.push({ provider, reason: _shortErrReason(err) });
    }
  }
  const e = new Error(attempts.map((a) => a.provider + ' ' + a.reason).join('；') || 'all translators failed');
  e.status = 502;
  e.attempts = attempts;
  throw e;
}

export async function translateText({ text, to }) {
  validateTranslateArgs(text, to);
  if (!needsTranslation(text, to)) {
    return { text, provider: 'none', cached: true, same: true };
  }
  const key = hashOf(to, text);
  const hit = getCached(key);
  if (hit) return hit;
  if (inflight.has(key)) return inflight.get(key);

  const p = translateUncached(text, to, key);
  inflight.set(key, p);
  try {
    return await p;
  } finally {
    inflight.delete(key);
  }
}

// ============================================================
//  跨条目批量翻译（供后台预翻译）：多条思考的外文碎片合并进少数几次 Edge 请求
// ============================================================
// 上面保留结构重写为带 tIdx 版本（避免闭包引用歧义）
async function translateManyEdgeClean(texts, to) {
  const allProse = texts.map(() => []);
  const perTextJobs = texts.map(() => []);
  for (let tIdx = 0; tIdx < texts.length; tIdx++) {
    const text = texts[tIdx];
    const parts = splitByFences(text);
    const prose = allProse[tIdx];
    for (const part of parts) {
      if (part.code) { prose.push({ codeText: part.text }); continue; }
      const mm = /^(\s*)([\s\S]*?)(\s*)$/.exec(part.text);
      const lead = mm ? mm[1] : '';
      const core = mm ? mm[2] : part.text;
      const trail = mm ? mm[3] : '';
      if (!core) { prose.push({ codeText: part.text }); continue; }
      const { text: protectedText, items } = protectInline(core);
      const chunks = chunkText(protectedText, 3500);
      const partIdx = prose.length;
      prose.push({ lead, trail, items, chunkCount: chunks.length });
      chunks.forEach((c) => {
        const j = { tIdx, partIdx, sep: c.sep, text: c.text };
        perTextJobs[tIdx].push(j);
      });
    }
  }
  const flatJobs = [];
  perTextJobs.forEach((arr) => arr.forEach((j) => flatJobs.push(j)));
  if (!flatJobs.length) return texts.map(() => '');

  const batches = [];
  let cur = [];
  let curChars = 0;
  for (const j of flatJobs) {
    if (cur.length && (cur.length >= 20 || curChars + j.text.length > 16000)) {
      batches.push(cur);
      cur = [];
      curChars = 0;
    }
    cur.push(j);
    curChars += j.text.length;
  }
  if (cur.length) batches.push(cur);

  const results = new Map();
  let cursor = 0;
  let failed = false;
  async function worker() {
    while (cursor < batches.length && !failed) {
      const b = batches[cursor++];
      const out = await edgeBatch(b.map((j) => j.text), to).catch((e) => { failed = true; throw e; });
      if (!Array.isArray(out) || out.length !== b.length) {
        failed = true;
        throw new Error('edge: batch size mismatch');
      }
      for (let i = 0; i < b.length; i++) results.set(b[i], String(out[i] || ''));
    }
  }
  await Promise.all([worker(), worker()]);
  if (failed) throw new Error('edge batch failed');

  return allProse.map((prose, tIdx) => {
    const partJoined = new Array(prose.length).fill('');
    const partDone = new Array(prose.length).fill(0);
    for (const j of perTextJobs[tIdx]) {
      partJoined[j.partIdx] += (results.get(j) || '') + j.sep;
      partDone[j.partIdx]++;
    }
    return prose
      .map((p, idx) => {
        if (p.codeText != null) return p.codeText;
        if (partDone[idx] !== p.chunkCount) throw new Error('missing translated chunk');
        return p.lead + restoreInline(partJoined[idx], p.items) + p.trail;
      })
      .join('');
  });
}

export async function translateBatch({ texts, to }) {
  if (!Array.isArray(texts) || !texts.length || texts.length > 30) {
    const e = new Error('texts must be an array of 1..30 items');
    e.status = 400;
    throw e;
  }
  if (to !== 'zh-CN' && to !== 'en') {
    const e = new Error('to must be zh-CN or en');
    e.status = 400;
    throw e;
  }
  let totalChars = 0;
  for (const t of texts) {
    if (typeof t !== 'string') {
      const e = new Error('each text must be string');
      e.status = 400;
      throw e;
    }
    if (t.length > MAX_TEXT) {
      const e = new Error('text too long');
      e.status = 413;
      throw e;
    }
    totalChars += t.length;
  }
  if (totalChars > 400000) {
    const e = new Error('batch too large');
    e.status = 413;
    throw e;
  }
  const plan = providerPlan();
  const out = new Array(texts.length).fill(null);
  const missTexts = [];
  const missIdx = [];
  texts.forEach((text, i) => {
    if (!needsTranslation(text, to)) {
      out[i] = { text, provider: 'none', cached: true, same: true };
      return;
    }
    const hit = getCached(hashOf(to, text));
    if (hit) {
      out[i] = hit;
      return;
    }
    missTexts.push(text);
    missIdx.push(i);
  });

  // 缓存命中的永远直接返回（哪怕在线翻译源已设为 off）；只有还有未命中的才检查翻译源开关
  if (!missIdx.length) return { results: out };
  if (!plan.length) {
    const e = new Error('translation disabled or not configured');
    e.status = 503;
    throw e;
  }

  // 第一优先：跨条目合并走 Edge 批量接口（一次请求翻多段）
  const useEdgeFirst = plan.includes('edge') && (cooldown.edge || 0) <= Date.now() && missTexts.length > 0;
  if (useEdgeFirst) {
    try {
      const edgeResults = await translateManyEdgeClean(missTexts, to);
      for (let k = 0; k < missIdx.length; k++) {
        const i = missIdx[k];
        const r = edgeResults[k];
        setCached(hashOf(to, missTexts[k]), r, 'edge');
        out[i] = { text: r, provider: 'edge', cached: false, same: false };
      }
      return { results: out };
    } catch (err) {
      noteFailure('edge', err);
      // 整批 Edge 失败不硬扛：剩余未命中的逐条走常规自动链路（Edge 已进冷却，会直走 Google/LLM）
    }
  }

  // 剩余项走单条自动链路（内部含缓存/inflight 去重/降级），并发限制为 2
  let cursor = 0;
  async function worker() {
    while (cursor < missIdx.length) {
      const k = cursor++;
      const i = missIdx[k];
      if (out[i]) continue;
      try {
        out[i] = await translateText({ text: missTexts[k], to });
      } catch (err) {
        out[i] = { error: String((err && err.message) || err), attempts: (err && err.attempts) || [] };
      }
    }
  }
  await Promise.all([worker(), worker()]);
  return { results: out };
}

// 纯本地查询已缓存译文（绝不发起网络请求），供离线导出 HTML 内嵌使用。
// 返回形如 { 'zh-CN': { [原文]: { text, provider } }, 'en': { ... } }（只包含命中项）。
export function lookupCachedTranslations(texts, tos = ['zh-CN', 'en']) {
  const out = {};
  const uniq = Array.from(new Set((texts || []).map((x) => String(x || '')).filter(Boolean)));
  for (const to of tos) {
    const map = {};
    for (const t of uniq) {
      const hit = getCached(hashOf(to, t));
      if (hit && hit.text) map[t] = { text: hit.text, provider: hit.provider || 'cache' };
    }
    if (Object.keys(map).length) out[to] = map;
  }
  return out;
}

export const _internals = {
  protectInline,
  restoreInline,
  chunkText,
  postForm,
  postBody,
  postViaProxy,
  edgeBatch,
  edgeTranslate,
  googleTranslate,
  translateProseByBatch,
  runProvider,
  getCached,
  setCached,
  cachePathFor,
};
