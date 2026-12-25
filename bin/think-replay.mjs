#!/usr/bin/env node
// think-replay —— 把 AI Agent 的思考过程变成可回放的网页
import process from 'node:process';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { startServer, RUNNING_WINDOW_MS } from '../src/server/server.mjs';
import { listAdapters, adapterAvailable } from '../src/adapters/index.mjs';
import { renderOfflineHtml } from '../src/server/export.mjs';
import { buildTrace } from '../src/core/build.mjs';

const VERSION = '0.1.0';
const HELP = `
think-replay v${VERSION} —— 把 AI Agent 的思考过程变成可回放的网页

用法
  think-replay [serve] [--port 5177] [--host 127.0.0.1] [--no-open]
      启动本地回放服务（默认命令），浏览器打开 http://127.0.0.1:5177
  think-replay list [--json]
      列出本机找到的所有 Agent 会话
  think-replay export <会话id | id 片段 | 标题片段> [--out 文件.html]
      把某个会话导出为单个离线 HTML 文件
  think-replay adapters
      查看已注册的 Agent 适配器
  think-replay --help | --version

环境变量
  THINK_REPLAY_WORKBUDDY_DIR      覆盖 WorkBuddy 会话目录（默认 ~/.workbuddy/projects）
  THINK_REPLAY_WORKBUDDY_AI_DIR   覆盖 WorkBuddy AI 会话目录（默认 ~/.workbuddy-ai/projects）
  THINK_REPLAY_NODE               指定启动器要用的 node（需 >= 18）
`;

function getFlags(args) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > -1) flags[a.slice(2, eq)] = a.slice(eq + 1);
      else if (i + 1 < args.length && !args[i + 1].startsWith('--')) flags[a.slice(2)] = args[++i];
      else flags[a.slice(2)] = true;
    } else {
      positional.push(a);
    }
  }
  return { flags, positional };
}

function fmtDateTime(ms) {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '-';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function collectAll() {
  const out = [];
  for (const adapter of listAdapters()) {
    if (!adapterAvailable(adapter)) continue;
    let list = [];
    try {
      list = adapter.listSessions() || [];
    } catch (err) {
      console.error(`[warn] adapter ${adapter.id}: ${err.message}`);
    }
    for (const meta of list) out.push({ adapter, meta });
  }
  out.sort((a, b) => (b.meta.updatedAt || 0) - (a.meta.updatedAt || 0));
  return out;
}

function describeAdapters() {
  const lines = [];
  for (const a of listAdapters()) {
    const ok = adapterAvailable(a);
    let n = 0;
    if (ok) {
      try {
        n = (a.listSessions() || []).length;
      } catch {
        n = 0;
      }
    }
    lines.push({ id: a.id, name: a.name || a.id, available: ok, sessions: n });
  }
  return lines;
}

function openBrowser(url) {
  try {
    const opts = { stdio: 'ignore', detached: true, windowsHide: true };
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', url], opts).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], opts).unref();
    } else {
      spawn('xdg-open', [url], opts).unref();
    }
  } catch {
    // 打不开就让用户自己点链接
  }
}

async function cmdServe(flags) {
  if (flags.help) {
    console.log(HELP);
    return;
  }
  const port = Number(flags.port) || 5177;
  const host = flags.host || '127.0.0.1';
  const { server, url, port: actual } = await startServer({ port, host });

  const adapters = describeAdapters();
  const total = adapters.reduce((n, a) => n + a.sessions, 0);
  const sources = adapters
    .filter((a) => a.available)
    .map((a) => `${a.name} ${a.sessions}`)
    .join(' · ');

  console.log('');
  console.log(`  思考回放 · think-replay v${VERSION}`);
  console.log(`  ──────────────────────────────────────────────────────`);
  console.log(`  本地地址   ${url}${actual !== port ? `（默认端口 ${port} 被占用，已自动顺延）` : ''}`);
  console.log(`  数据源     ${sources || '未发现本机会话（打开网页点「看示例」可先体验）'}`);
  console.log(`  会话总数   ${total}`);
  console.log('');
  console.log('  怎么用     浏览器会自动打开上面的网址（没弹出来就手动复制到浏览器）');
  console.log('             这个窗口在用的时候要留着别关；按 Ctrl+C 或直接关窗口即停止');
  console.log('  隐私说明   会话文件只在本机读取，不往别处传；但顶栏「预翻译」默认开启，');
  console.log('             会把外文思考/回复/提问发给免费翻译接口。介意可在网页顶栏关掉，');
  console.log('             或用 THINK_REPLAY_TRANSLATE_PROVIDER=off 启动（已缓存译文不受影响）');
  console.log('');

  if (!flags['no-open']) openBrowser(url);

  const shutdown = () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 500).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  // 保持进程存活
  await new Promise(() => {});
}

function cmdList(flags) {
  const all = collectAll();
  if (flags.json) {
    console.log(JSON.stringify(all.map(({ adapter, meta }) => ({
      ...meta,
      agent: adapter.name || adapter.id,
      running: Date.now() - (meta.updatedAt || 0) < RUNNING_WINDOW_MS,
    })), null, 2));
    return;
  }
  if (!all.length) {
    console.log('没有找到任何会话。');
    for (const a of describeAdapters()) {
      console.log(`  ${a.available ? '✓' : '✗'} ${a.name} (${a.id})  ${a.available ? a.sessions + ' 个会话' : '未检测到数据目录'}`);
    }
    return;
  }
  for (const { adapter, meta } of all) {
    const running = Date.now() - (meta.updatedAt || 0) < RUNNING_WINDOW_MS ? ' ● 进行中' : '';
    const c = meta.counts || {};
    console.log(`${meta.title}${running}`);
    console.log(`  ${meta.id}`);
    console.log(`  ${adapter.name || adapter.id} · ${meta.model || '-'} · ${c.turns || 0} 轮 ${c.steps || 0} 步（思考 ${c.thinking || 0} · 工具 ${c.tools || 0}）· ${fmtDateTime(meta.updatedAt)}`);
    if (meta.cwd) console.log(`  ${meta.cwd}`);
    console.log('');
  }
}

function cmdExport(positional, flags) {
  const q = positional[0];
  if (!q) {
    console.error('用法: think-replay export <会话id | id 片段 | 标题片段> [--out 文件.html]');
    process.exitCode = 1;
    return;
  }
  const all = collectAll();
  const matches = all.filter(
    ({ meta }) => meta.id === q || meta.id.endsWith(q) || String(meta.title || '').includes(q)
  );
  if (!matches.length) {
    console.error(`未找到匹配的会话：${q}`);
    process.exitCode = 1;
    return;
  }
  if (matches.length > 1) {
    console.error(`匹配到多个会话，请给出更精确的 id：`);
    for (const { meta } of matches) console.error(`  ${meta.id}  ${meta.title}`);
    process.exitCode = 1;
    return;
  }
  const { adapter, meta } = matches[0];
  const events = adapter.readSession(meta) || [];
  const trace = buildTrace({ session: meta, events, source: adapter.id });
  const html = renderOfflineHtml(trace);
  const suffix = String(meta.id).replace(/[^a-zA-Z0-9_-]+/g, '-').slice(-28);
  const out = path.resolve(flags.out || `think-replay-${suffix}.html`);
  fs.writeFileSync(out, html, 'utf8');
  console.log(`已导出离线回放：${out}`);
  console.log(`  会话：${meta.title}（${trace.session.counts.turns} 轮 · ${trace.session.counts.steps} 步）`);
  console.log(`  大小：${(Buffer.byteLength(html) / 1024).toFixed(0)} KB —— 单文件，断网可用`);
}

async function main() {
  const argv = process.argv.slice(2);
  const first = argv[0];
  const cmd = !first || first.startsWith('-') ? 'serve' : first;
  const rest = cmd === 'serve' && (!first || first.startsWith('-')) ? argv : argv.slice(1);
  const { flags, positional } = getFlags(rest);

  if (flags.version || cmd === 'version') {
    console.log(VERSION);
    return;
  }
  if (flags.help || cmd === 'help' || cmd === '--help' || cmd === '-h') {
    console.log(HELP);
    return;
  }

  switch (cmd) {
    case 'serve':
      await cmdServe(flags);
      break;
    case 'list':
      cmdList(flags);
      break;
    case 'export':
      cmdExport(positional, flags);
      break;
    case 'adapters': {
      const rows = describeAdapters();
      for (const a of rows) {
        console.log(`${a.available ? '✓' : '✗'} ${a.name} (${a.id})  ${a.available ? `${a.sessions} 个会话` : '未检测到数据目录'}`);
      }
      break;
    }
    default:
      console.error(`未知命令：${cmd}\n`);
      console.log(HELP);
      process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exitCode = 1;
});
