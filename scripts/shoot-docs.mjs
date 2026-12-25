#!/usr/bin/env node
// 生成 README 文档截图（全部来自合成数据，不含本机真实会话）。
//
// 这个脚本是开发辅助工具，不属于运行时依赖（项目运行时依然 0 依赖）。
// 运行前需要本机有 Node.js >= 18、Edge / Chromium 浏览器，以及 playwright-core：
//   npm i --no-save playwright-core        # 或指向已有的 playwright-core 目录
//   node scripts/shoot-docs.mjs
//
// 可选参数 / 环境变量：
//   --out <dir>            截图输出目录，默认 docs/screenshots
//   --playwright <path>    playwright-core 包目录或入口文件（也可设 PLAYWRIGHT_CORE）
//   --edge <path>          Edge / Chrome 可执行文件路径（也可设 EDGE_PATH，缺省自动找本机 Edge）

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    if (eq > -1) out[a.slice(2, eq)] = a.slice(eq + 1);
    else out[a.slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
  return out;
}
const args = parseArgs(process.argv.slice(2));
const OUT = path.resolve(args.out || path.join(ROOT, 'docs', 'screenshots'));
fs.mkdirSync(OUT, { recursive: true });

async function loadPlaywright() {
  const spec = args.playwright || process.env.PLAYWRIGHT_CORE || 'playwright-core';
  let target = spec;
  if (/^([A-Za-z]:[\\/]|[./\\])/.test(spec)) {
    const abs = path.resolve(spec);
    if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) {
      const mjs = path.join(abs, 'index.mjs');
      target = pathToFileURL(fs.existsSync(mjs) ? mjs : path.join(abs, 'index.js')).href;
    } else {
      target = pathToFileURL(abs).href;
    }
  }
  try {
    return await import(target);
  } catch (e) {
    console.error('找不到 playwright-core：请先 npm i --no-save playwright-core，或用 --playwright 指定路径。\n' + e.message);
    process.exit(2);
  }
}

function findBrowserExecutable() {
  if (args.edge || process.env.EDGE_PATH) return args.edge || process.env.EDGE_PATH;
  const candidates = [
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/microsoft-edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ];
  for (const p of candidates) if (fs.existsSync(p)) return p;
  return undefined; // 交给 playwright 默认 chromium
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const p = srv.address().port;
      srv.close(() => resolve(p));
    });
  });
}

async function waitHttp(url, timeoutMs = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('服务未就绪: ' + url);
}

// 纯 Node 生成一份 60 组的超大会话（仅放系统临时目录，用于 big.png）
function writeBigSession(bigWbRoot) {
  const sid = 'a1b2c3d4-0004-4000-8000-000000000004';
  const rows = [];
  let seq = 0;
  let t = 1797386400000;
  const cwd = 'C:/demo/api-audit';
  const push = (d) => rows.push(Object.assign({ sessionId: sid, cwd, id: 'r-' + String(++seq).padStart(4, '0') }, d));
  const user = (text) => {
    t += 25000;
    push({ timestamp: t, type: 'message', role: 'user', content: [{ type: 'input_text', text: '<user_query>' + text + '</user_query>' }] });
  };
  const thinking = (text) => {
    t += 4800;
    push({ timestamp: t, type: 'reasoning', content: [], rawContent: [{ type: 'reasoning_text', text }], providerData: { requestModelName: 'Demo-Model-1', model: 'demo-model-1' } });
  };
  const tool = (name, args, result, dur = 600) => {
    t += 300;
    const callId = 'call_' + String(seq + 1).padStart(4, '0');
    push({ timestamp: t, type: 'function_call', name, arguments: JSON.stringify(args), callId, providerData: { requestModelName: 'Demo-Model-1' } });
    t += dur;
    push({ timestamp: t, type: 'function_call_result', callId, name, status: 'completed', output: { type: 'text', text: result } });
  };
  const reply = (text) => {
    t += 2000;
    push({ timestamp: t, type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] });
  };
  push({ timestamp: t, type: 'ai-title', aiTitle: '批量核对接口变更记录' });
  for (let i = 1; i <= 60; i++) {
    const mod = 'module-' + String(i).padStart(2, '0');
    user(i === 1 ? '核对 docs/api 下 60 个接口的变更记录，逐个确认是否与实现一致，最后给汇总' : `继续核对第 ${i} 组接口（${i * 3 - 2}–${i * 3}）`);
    thinking(`第 ${i} 组：读取接口定义与实现，比对字段、状态码和错误码三处是否一致，发现差异记入汇总。`);
    tool('Read', { file_path: `docs/api/${mod}.yaml` }, `paths:\n  /api/v1/${mod}/list:\n    get:\n      summary: list ${mod}`, 260);
    tool('Grep', { pattern: `${mod}/list`, path: 'src/routes' }, `src/routes/${mod}.ts:14:router.get("/${mod}/list", handler)`, 310);
    tool('Bash', { command: `node scripts/check-api.mjs ${mod}` }, `Exit Code: 0\n\n${mod}: 3 endpoints checked, 0 diffs`, 480);
    reply(`第 ${i} 组核对完成：\`${mod}\` 的 3 个接口与文档一致，0 处差异。累计进度 ${i} / 60。`);
  }
  const dir = path.join(bigWbRoot, 'big-project');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, sid + '.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
}

async function startServer({ port, wbDir, aiDir, cacheDir }) {
  const env = Object.assign({}, process.env, {
    THINK_REPLAY_WORKBUDDY_DIR: wbDir,
    THINK_REPLAY_WORKBUDDY_AI_DIR: aiDir,
    THINK_REPLAY_TRANSLATE_CACHE_DIR: cacheDir,
    NO_COLOR: '1',
  });
  const child = spawn(process.execPath, [path.join(ROOT, 'bin', 'think-replay.mjs'), 'serve', '--port', String(port), '--host', '127.0.0.1', '--no-open'], {
    cwd: ROOT,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stderr.on('data', (d) => process.stderr.write('[server] ' + d));
  const base = `http://127.0.0.1:${port}`;
  await waitHttp(base + '/api/adapters');
  return { child, base };
}

const { chromium } = await loadPlaywright();
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'think-replay-shots-'));
const cacheDir = path.join(tmpRoot, 'tr-cache');
const emptyAi = path.join(tmpRoot, 'empty-ai');
fs.mkdirSync(emptyAi, { recursive: true });
const bigWb = path.join(tmpRoot, 'big-wb');
writeBigSession(bigWb);

const children = [];
let browser;
try {
  const p1 = await freePort();
  const p2 = await freePort();
  const demoSrv = await startServer({
    port: p1,
    wbDir: path.join(ROOT, 'examples', 'demo', 'workbuddy'),
    aiDir: path.join(ROOT, 'examples', 'demo', 'workbuddy-ai'),
    cacheDir,
  });
  children.push(demoSrv.child);
  const bigSrv = await startServer({ port: p2, wbDir: bigWb, aiDir: emptyAi, cacheDir });
  children.push(bigSrv.child);

  // 预热演示会话的译文到临时缓存目录：截图时预翻译直接命中缓存，状态稳定、不受外网抖动影响
  const demoSessionId = 'workbuddy:a1b2c3d4-0001-4000-8000-000000000001';
  const trace = await (await fetch(demoSrv.base + '/api/trace/' + encodeURIComponent(demoSessionId))).json();
  const texts = [];
  for (const turn of trace.turns || []) {
    if (turn.user && turn.user.text) texts.push(turn.user.text);
    for (const s of turn.steps || []) if ((s.kind === 'thinking' || s.kind === 'reply') && s.text) texts.push(s.text);
  }
  const uniq = Array.from(new Set(texts));
  for (const to of ['zh-CN', 'en']) {
    for (let i = 0; i < uniq.length; i += 6) {
      await fetch(demoSrv.base + '/api/translate/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texts: uniq.slice(i, i + 6), to }),
      }).catch(() => {});
    }
  }
  console.log('预热译文完成：', uniq.length, '条候选文本');

  const executablePath = findBrowserExecutable();
  browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--disable-extensions', '--hide-scrollbars'],
  });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1080 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.warn('[pageerror]', e.message));

  const DEMO = demoSrv.base;
  const BIG = bigSrv.base;
  const hashA = '#/s/' + encodeURIComponent(demoSessionId);
  const shot = async (name, h = 1080) => {
    await page.setViewportSize({ width: 1440, height: h });
    await page.mouse.move(6, 6); // 避免程序化滚动后鼠标停在左目录项上触发 :hover 高亮
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT, name + '.png') });
    console.log('saved', name + '.png');
  };
  const waitPreTrReady = () =>
    page.waitForFunction(() => {
      const el = document.getElementById('pre-tr-status');
      return el && (el.textContent.trim() === '译文已就绪' || el.textContent.trim() === 'All ready');
    }, { timeout: 20000 }).catch(() => {});
  const scrollEntryToTop = async (locator) => {
    await locator.evaluate((el) => {
      const tb = document.querySelector('.topbar');
      const h = tb ? tb.getBoundingClientRect().height : 56;
      const y = window.scrollY + el.getBoundingClientRect().top - h - 14;
      window.scrollTo(0, Math.max(0, y));
    });
    await page.waitForTimeout(250);
  };

  // 1. home.png：首页（Agent 侧栏 + 问/答预览 + 筛选与排序 + 导入日志 / 看示例）
  await page.goto(DEMO + '/', { waitUntil: 'load' });
  await page.waitForSelector('.s-card');
  await shot('home', 730);

  // 2. digest.png：首次打开会话显示的完整「30 秒看懂」摘要卡（含「报错已跑通」安心结论）
  await page.goto(DEMO + '/', { waitUntil: 'load' });
  await page.evaluate(() => localStorage.removeItem('think-replay.digestEverShown'));
  await page.goto(DEMO + '/?fresh=1' + hashA, { waitUntil: 'load' });
  await page.waitForSelector('#digest .dg-outcome.ok');
  await waitPreTrReady();
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot('digest', 1140);

  // 3. record.png：之后再看同一页，摘要默认收起为细横条；展开第一条思考与命令展示正文块
  await page.goto(DEMO + '/?again=1' + hashA, { waitUntil: 'load' });
  await page.waitForSelector('#digest-bar');
  await waitPreTrReady();
  const firstThinkingKey = await page.evaluate(() => {
    const el = document.querySelector('.entry .tag-thinking');
    return el ? el.closest('.entry').dataset.key : '';
  });
  const firstCmdKey = await page.evaluate(() => {
    const el = document.querySelector('.entry .tag-command');
    return el ? el.closest('.entry').dataset.key : '';
  });
  if (firstThinkingKey) await page.locator(`.entry[data-key="${firstThinkingKey}"] .e-row`).click();
  if (firstCmdKey) await page.locator(`.entry[data-key="${firstCmdKey}"] .e-row`).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(500);
  await shot('record');

  // 4. command.png：展开命令 + 「展开解释」+ 深色原命令块 + 执行输出
  const cmdLoc = page.locator(`.entry[data-key="${firstCmdKey}"]`);
  const explSummary = cmdLoc.locator('details.expl summary').first();
  if (await explSummary.count()) await explSummary.click();
  await scrollEntryToTop(cmdLoc);
  await shot('command', 1040);

  const scrollPanelTitleToTop = async (titleText) => {
    await page.evaluate((txt) => {
      const h = Array.from(document.querySelectorAll('h2, .panel-head h2, h3')).find((el) => (el.textContent || '').trim() === txt);
      const target = (h && (h.closest('.panel') || h)) || document.querySelector('.panel');
      const tb = document.querySelector('.topbar');
      const th = tb ? tb.getBoundingClientRect().height : 56;
      if (target) window.scrollTo(0, window.scrollY + target.getBoundingClientRect().top - th - 12);
    }, titleText);
    await page.waitForTimeout(250);
  };

  // 5. diff.png：文件改动视图（改过文件卡片 + Edit 红删绿增 Diff）
  await page.locator('.rail-link[data-view="files"]').click();
  await page.waitForSelector('.fd-card .dl.del');
  await scrollPanelTitleToTop('文件改动');
  await shot('diff');

  // 6. hierarchy.png：真实用户轮次 vs Agent 内部循环（左目录缩进子项 + 主区缩进子阶段展开内部通知）
  await page.locator('.rail-item[data-rail="all"]').first().click();
  await page.waitForTimeout(400);
  await page.locator('.subphase .entry .e-row').first().click();
  await page.waitForSelector('.subphase .internal-box');
  await page.evaluate(() => {
    const sp = document.querySelector('.subphase');
    const tb = document.querySelector('.topbar');
    const h = tb ? tb.getBoundingClientRect().height : 56;
    if (sp) window.scrollTo(0, window.scrollY + sp.getBoundingClientRect().top - h - 14);
  });
  await shot('hierarchy', 1120);

  // 7. hierarchy-sub.png：单独查看一个内部子阶段（展开内部通知卡片，回页面顶部看全上下文）
  await page.locator('.rail .rail-sub').first().click();
  await page.waitForTimeout(450);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot('hierarchy-sub', 1230);

  // 8. translate.png：逐条译文（干净状态，只展开那一条英文思考并切「中文」，旁边条目不受影响）
  await page.goto(DEMO + '/?tr=1' + hashA, { waitUntil: 'load' });
  await page.waitForSelector('.entry');
  await waitPreTrReady();
  const engKey = await page.evaluate(() => {
    const el = Array.from(document.querySelectorAll('.entry')).find((e) =>
      e.querySelector('.tag-thinking') && ((e.querySelector('.e-sum') || {}).textContent || '').includes('The grep output points')
    );
    return el ? el.dataset.key : '';
  });
  if (engKey) {
    const row = page.locator(`.entry[data-key="${engKey}"]`);
    await row.locator('.e-row').click();
    await row.locator('.tr-tab[data-tr-mode="tr"]').click();
    await page.waitForSelector(`.entry[data-key="${engKey}"] .tr-text`, { timeout: 30000 });
    await scrollEntryToTop(row);
    await shot('translate', 860);
  } else {
    console.warn('未找到演示英文思考条目，跳过 translate.png');
  }

  // 9. tech.png：技术对照
  await page.locator('.rail-link[data-view="tech"]').click();
  await page.waitForTimeout(500);
  await scrollPanelTitleToTop('技术对照');
  await shot('tech');

  // 10. en.png：英文界面（英文思考展开收起恢复整洁，预翻译状态等就绪）
  await page.goto(DEMO + '/?en=1' + hashA, { waitUntil: 'load' });
  await page.waitForSelector('.entry');
  await page.locator('.lang-btn[data-lang="en"]').click();
  await waitPreTrReady();
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot('en');
  await page.locator('.lang-btn[data-lang="zh"]').click();
  await page.waitForTimeout(250);

  // 11. wbai.png：WorkBuddy AI 会话
  await page.goto(DEMO + '/', { waitUntil: 'load' });
  await page.waitForSelector('.home-rail .rail-item[data-agent="workbuddy-ai"]');
  await page.locator('.home-rail .rail-item[data-agent="workbuddy-ai"]').click();
  await page.waitForTimeout(350);
  await page.locator('.s-card').first().click();
  await page.waitForSelector('.entry');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(350);
  await shot('wbai');

  // 12. big.png：60 组超大会话（长目录 + 时间带 + 摘要细横条）
  await page.goto(BIG + '/', { waitUntil: 'load' });
  await page.evaluate(() => localStorage.setItem('think-replay.digestEverShown', '1'));
  await page.waitForSelector('.s-card');
  await page.locator('.s-card').first().click();
  await page.waitForSelector('.entry');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(600);
  await shot('big');

  console.log('全部截图已输出到', OUT);
} finally {
  if (browser) await browser.close().catch(() => {});
  for (const c of children) {
    try { c.kill(); } catch {}
  }
  try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch {}
}
