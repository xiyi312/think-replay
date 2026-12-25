// 用合成 fixture 跑 core + WorkBuddy adapter 的行为断言
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_ROOT = path.join(here, 'fixtures', 'workbuddy');
process.env.THINK_REPLAY_WORKBUDDY_DIR = FIXTURE_ROOT;
process.env.THINK_REPLAY_WORKBUDDY_AI_DIR = FIXTURE_ROOT; // 两个产品格式一致，共用一个 fixture

const wb = await import('../src/adapters/workbuddy.mjs');
const { buildTrace } = await import('../src/core/build.mjs');
const { splitUserText } = await import('../src/core/text.mjs');

test('splitUserText: 拆分 <user_query> 与系统注入', () => {
  const r = splitUserText(
    '<system-reminder data-role="user-context">\nhello\n</system-reminder>\n<user_query>真实问题</user_query>'
  );
  assert.equal(r.query, '真实问题');
  assert.ok(r.injected.includes('system-reminder'));
  assert.ok(r.injectedChars > 0);

  const bare = splitUserText('直接写的消息');
  assert.equal(bare.query, '直接写的消息');
  assert.equal(bare.injectedChars, 0);
});

test('workbuddy.listSessions: 扫描 fixture 目录', () => {
  assert.equal(wb.available(), true);
  const list = wb.listSessions();
  assert.equal(list.length, 1);
  const m = list[0];
  assert.equal(m.id, 'workbuddy:11111111-2222-3333-4444-555555555555');
  assert.equal(m.source, 'workbuddy');
  assert.equal(m.title, '修复登录 bug');
  assert.equal(m.cwd, 'C:\\demo\\login-fix');
  assert.equal(m.counts.turns, 2);
  assert.equal(m.counts.thinking, 3);
  assert.equal(m.counts.tools, 3);
  assert.equal(m.counts.replies, 2);
  assert.equal(m.startedAt, 1798000000000);
  assert.equal(m.updatedAt, 1798000110000);
});

test('workbuddy.readSession + buildTrace: 轮次 / 步骤 / 工具配对 / 回放轴', () => {
  const meta = wb.listSessions()[0];
  const events = wb.readSession(meta);
  const trace = buildTrace({ session: meta, events });

  assert.equal(trace.turns.length, 2);
  assert.equal(trace.steps.length, 8);

  // 第一轮：用户问题的 query 被拆出来，注入被折叠
  const t1 = trace.turns[0];
  assert.equal(t1.user.text, '帮我修一下登录 bug');
  assert.equal(t1.user.hasInjected, true);
  assert.ok(t1.user.injectedChars > 0);
  assert.deepEqual(
    t1.steps.map((s) => s.kind),
    ['thinking', 'tool', 'thinking', 'tool', 'reply']
  );

  // 工具调用与结果配对
  const read = t1.steps[1];
  assert.equal(read.tool.name, 'Read');
  assert.equal(read.tool.status, 'ok');
  assert.equal(read.tool.durationMs, 2500);
  assert.equal(read.tool.args.file_path, 'src/login.js');
  assert.ok(read.tool.resultText.includes('export function login'));
  assert.equal(read.durationMs, 2500);

  // 第二轮：裸文本用户消息
  const t2 = trace.turns[1];
  assert.equal(t2.user.text, '再补一个单测');
  assert.deepEqual(t2.steps.map((s) => s.kind), ['thinking', 'tool', 'reply']);
  assert.equal(t2.steps[1].tool.name, 'Bash');
  assert.equal(t2.steps[1].tool.resultText, '1 passing');

  // 计数
  assert.deepEqual(trace.session.counts, {
    steps: 8,
    thinking: 3,
    tools: 3,
    replies: 2,
    notes: 0,
    internal: 0,
    chars: trace.session.counts.chars,
    turns: 2,
    users: 2,
  });

  // 回放轴：严格递增，不重叠
  let prevEnd = 0;
  for (const s of trace.steps) {
    assert.ok(s.rel >= prevEnd, `step ${s.i} rel 应接在上一步之后`);
    assert.ok(s.dur >= 150 && s.dur <= 12000);
    prevEnd = s.rel + s.dur;
  }
  assert.equal(trace.session.playbackMs, prevEnd);
  // 89 秒的真实空档被压到 12 秒
  assert.equal(trace.turns[0].steps[4].dur, 12000);
  // 真实墙钟时长没有被压缩
  assert.equal(trace.session.durationMs, 110000);
  assert.equal(trace.session.startedAt, 1798000000000);
  assert.equal(trace.session.endedAt, 1798000110000);
});

test('buildTrace: 孤儿结果 / 未返回调用 / 未知事件 / 无用户开场', () => {
  const trace = buildTrace({
    session: { id: 'x:1', source: 'x' },
    events: [
      { at: 100, kind: 'thinking', text: '开场先想一下' },
      { at: 200, kind: 'tool_call', tool: { callId: 'a', name: 'Bash', args: 'not-json' } },
      { at: 400, kind: 'tool_result', tool: { callId: 'zzz', name: 'Grep', result: '孤儿结果', status: 'completed' } },
      { at: 500, kind: 'tool_result', tool: { callId: 'a', name: 'Bash', result: 'boom', status: 'error' } },
      { at: 600, kind: 'mystery', text: '不认识的类型' },
      { at: 700, kind: 'note', text: '备注' },
    ],
  });

  assert.equal(trace.turns.length, 1);
  assert.equal(trace.turns[0].user, null);
  assert.deepEqual(trace.turns[0].steps.map((s) => s.kind), ['thinking', 'tool', 'tool', 'note']);
  // 未配对的 call 最终收到了 error 状态；非 JSON 参数保留原文
  const call = trace.turns[0].steps[1];
  assert.equal(call.tool.status, 'error');
  assert.equal(call.tool.ok, false);
  assert.equal(call.tool.resultText, 'boom');
  assert.equal(call.tool.durationMs, 300);
  assert.equal(call.tool.args, null);
  assert.equal(call.tool.argsText, 'not-json');
  // 孤儿结果独立成步
  const orphan = trace.turns[0].steps[2];
  assert.equal(orphan.tool.name, 'Grep');
  assert.equal(orphan.tool.resultText, '孤儿结果');
  assert.equal(trace.steps.length, 4);
  assert.equal(trace.session.title, '未命名会话');

  // 未返回的调用
  const running = buildTrace({
    session: {},
    events: [{ at: 1, kind: 'tool_call', tool: { callId: 'q', name: 'WebSearch', args: '{}' } }],
  });
  assert.equal(running.turns[0].steps[0].tool.status, 'running');
  assert.equal(running.turns[0].steps[0].tool.ok, null);
});


test('WorkBuddy AI 适配器：与 WorkBuddy 同格式、独立 id 前缀', () => {
  const ai = wb.workbuddyAI;
  assert.equal(ai.id, 'workbuddy-ai');
  assert.equal(ai.name, 'WorkBuddy AI');
  assert.equal(ai.available(), true);
  const list = ai.listSessions();
  assert.equal(list.length, 1);
  const m = list[0];
  assert.equal(m.id, 'workbuddy-ai:11111111-2222-3333-4444-555555555555');
  assert.equal(m.source, 'workbuddy-ai');
  // 与 WorkBuddy 的同名会话互不冲突
  assert.notEqual(m.id, wb.listSessions()[0].id);
  assert.equal(m.title, '修复登录 bug');
  assert.equal(m.counts.turns, 2);
  // 事件解析与 trace 构建与 WorkBuddy 一致
  const trace = buildTrace({ session: m, events: ai.readSession(m) });
  assert.equal(trace.source, 'workbuddy-ai');
  assert.equal(trace.turns.length, 2);
  assert.equal(trace.steps.length, 8);
  assert.equal(trace.turns[0].steps[1].tool.name, 'Read');
});

test('两个 WorkBuddy 适配器实例的缓存/根目录互相独立', () => {
  assert.notEqual(wb.workbuddy, wb.workbuddyAI);
  assert.notEqual(wb.workbuddy.rootDir(), undefined);
  assert.equal(typeof wb.workbuddyAI.watchKey, 'function');
  // listSessions 使用各自的 env 根目录
  assert.equal(wb.workbuddy.listSessions().length, 1);
  assert.equal(wb.workbuddyAI.listSessions().length, 1);
});

// ---------- 内容译文：纯函数（不联网） ----------
const tr = await import('../src/translate/translate.mjs');

test('translate: 只在文本确实不是目标语言时才翻译', () => {
  assert.equal(tr.needsTranslation('The user wants me to polish the README and push it to GitHub.', 'zh-CN'), true);
  assert.equal(tr.needsTranslation('这是一段中文思考，只夹了 README 和 GitHub 两个词。', 'zh-CN'), false);
  assert.equal(tr.needsTranslation('```bash\ngit push -u origin main\n```', 'zh-CN'), false);
  assert.equal(tr.needsTranslation('用户希望我完善 README 并推送到 GitHub 仓库。', 'en'), true);
  assert.equal(tr.needsTranslation('The user wants me to polish README.', 'en'), false);
});

test('translate: 围栏代码块不送翻译，行内代码与 URL 用占位符保护', () => {
  const text = 'Run `git push` and open https://example.com/a.\n\n```bash\ngit status\n```\n\nDone.';
  const parts = tr.splitByFences(text);
  assert.equal(parts.filter((p) => p.code).length, 1);
  assert.ok(parts.find((p) => p.code).text.includes('git status'));
  const { text: protectedText, items } = tr._internals.protectInline('Run `git push` and open https://example.com/a.');
  assert.ok(protectedText.includes('⟦0⟧') && protectedText.includes('⟦1⟧'));
  assert.ok(!protectedText.includes('git push') && !protectedText.includes('example.com'));
  assert.deepEqual(items, ['`git push`', 'https://example.com/a']);
  // 回填时容忍 Google 插入的零宽空格
  assert.equal(tr._internals.restoreInline('运行⟦0⟧并打开\u200b⟦1⟧。', items), '运行`git push`并打开https://example.com/a。');
});

// ---------- 内部事件（后台任务通知 / 上下文摘要）不算新的用户轮 ----------
test('workbuddy: 识别 user 角色里的内部注入', () => {
  assert.equal(wb.internalKindOfUserText('<task-notification>\n<task-id>x</task-id>\n</task-notification>'), 'task');
  assert.equal(
    wb.internalKindOfUserText('<system-reminder data-role="additional-data">\n<current_time>now</current_time>\n</system-reminder>\n<task-notification><status>failed</status></task-notification>'),
    'task'
  );
  assert.equal(wb.internalKindOfUserText('<cb_summary>\nSummary of the conversation so far\n</cb_summary>'), 'summary');
  assert.equal(wb.internalKindOfUserText('<system-reminder>x</system-reminder>\n<user_query>修一下 bug</user_query>'), '');
  assert.equal(wb.internalKindOfUserText('再补一个单测'), '');
  assert.equal(wb.internalKindOfUserText('<user_query>顺便看下 <task-notification> 怎么处理</user_query>'), '');
});

test('buildTrace: internal 事件留在当前轮，不增加 turns，并记录 subtype', () => {
  const trace = buildTrace({
    session: { title: '内部事件测试' },
    events: [
      { at: 1000, kind: 'user', text: '<user_query>修一下登录</user_query>' },
      { at: 2000, kind: 'thinking', text: '先看代码' },
      { at: 3000, kind: 'internal', subtype: 'task', text: '<task-notification><status>failed</status></task-notification>' },
      { at: 4000, kind: 'thinking', text: '后台任务失败，继续' },
      { at: 5000, kind: 'internal', subtype: 'summary', text: '<cb_summary>摘要</cb_summary>' },
      { at: 6000, kind: 'user', text: '<user_query>补个测试</user_query>' },
    ],
  });
  assert.equal(trace.turns.length, 2);
  assert.equal(trace.session.counts.turns, 2);
  assert.equal(trace.session.counts.internal, 2);
  const t1 = trace.turns[0];
  assert.equal(t1.steps.filter((s) => s.kind === 'internal').length, 2);
  assert.equal(t1.steps.find((s) => s.kind === 'internal').internalKind, 'task');
  const ints = t1.steps.filter((s) => s.kind === 'internal');
  assert.equal(ints.length, 2);
  assert.equal(ints[1].internalKind, 'summary');
  assert.equal(trace.turns[1].user.text, '补个测试');
});

test('buildTrace: 只有内部事件、还没有用户消息时不丢内容', () => {
  const trace = buildTrace({
    session: { title: '空开场' },
    events: [{ at: 1000, kind: 'internal', subtype: 'task', text: '<task-notification>x</task-notification>' }],
  });
  assert.equal(trace.turns.length, 1);
  assert.equal(trace.turns[0].user, null);
  assert.equal(trace.turns[0].steps[0].kind, 'internal');
  assert.equal(trace.session.counts.internal, 1);
});

test('workbuddy.scanMeta: 首页卡片用的改动文件数与失败次数', () => {
  const list = wb.listSessions();
  const m = list.find((x) => x.title === '修复登录 bug');
  assert.equal(m.counts.filesChanged, 1); // Edit src/login.js；Read 不算改动
  assert.equal(m.counts.failed, 0);
});

// ---------- 导出打码：防误把 token 发给同事 ----------
const rd = await import('../src/core/redact.mjs');

test('redact: 常见密钥打码且不误伤代码变量、不重复计数', () => {
  const r1 = rd.redactSecrets('Token 是 ghp_1234567890abcdefghijklmnopqrstuv 请勿外传');
  assert.equal(r1.count, 1);
  assert.ok(!r1.text.includes('ghp_') && r1.text.includes('***REDACTED***'));
  assert.equal(rd.redactSecrets('export GITHUB_TOKEN=ghp_1234567890abcdefghijklmnopqrstuv').count, 1);
  const r2 = rd.redactSecrets('const token = getToken(); let password = input; "api_key": "abcdef1234567890"');
  assert.equal(r2.count, 1);
  assert.ok(r2.text.includes('getToken()') && r2.text.includes('input'));
  assert.ok(r2.text.includes('"api_key": "***REDACTED***"'));
  assert.equal(rd.redactSecrets('Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJVadQssw5c').count >= 1, true);
});

test('redactTrace: 深拷贝打码不改原 Trace', () => {
  const tr = { session: { title: 'a' }, turns: [{ user: { text: 'token ghp_1234567890abcdefghijklmnopqrstuv' }, steps: [{ tool: { args: { command: 'curl -H "Authorization: Bearer abcdefghijklmnopqrstuvwxyz123456"' } } }] }] };
  const { trace: safe, count } = rd.redactTrace(tr);
  assert.equal(count, 2);
  assert.ok(JSON.stringify(safe).includes('***REDACTED***'));
  assert.ok(JSON.stringify(tr).includes('ghp_1234567890'));
});

// ---------- 翻译多源链路：Edge 优先、失败自动降级 Google、并发去重、显式单源不偷换 ----------
test('translate: Edge 优先（批量+代码保护），失败自动降级 Google，并发去重', async () => {
  const savedFetch = globalThis.fetch;
  const savedProv = process.env.THINK_REPLAY_TRANSLATE_PROVIDER;
  const savedProxy = process.env.THINK_REPLAY_TRANSLATE_PROXY;
  const savedCache = process.env.THINK_REPLAY_TRANSLATE_CACHE;
  const savedLlm = process.env.THINK_REPLAY_LLM_BASE_URL;
  process.env.THINK_REPLAY_TRANSLATE_PROVIDER = 'auto';
  process.env.THINK_REPLAY_TRANSLATE_PROXY = 'off';
  process.env.THINK_REPLAY_TRANSLATE_CACHE = 'off';
  delete process.env.THINK_REPLAY_LLM_BASE_URL;

  const calls = [];
  let edgeShouldFail = false;
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    calls.push(u);
    if (u.includes('edge.microsoft.com')) {
      if (edgeShouldFail) return { ok: false, status: 429, text: async () => 'Too Many Requests' };
      const arr = JSON.parse(init.body);
      assert.ok(Array.isArray(arr));
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify(arr.map((txt) => ({ translations: [{ text: txt.replace('user', '用户').replace('wants', '想要') }] }))),
      };
    }
    if (u.includes('translate.googleapis.com')) {
      return { ok: true, status: 200, text: async () => JSON.stringify([[['谷歌兜底译文', 'The user wants something']]]) };
    }
    throw new Error('unexpected url ' + u);
  };

  try {
    tr.clearMemoryCache();
    const text1 = 'The user wants me to inspect the repository carefully and then run the full test suite before committing anything with `npm test`.\n\n```bash\nnpm test\n```';
    const results = await Promise.all([
      tr.translateText({ text: text1, to: 'zh-CN' }),
      tr.translateText({ text: text1, to: 'zh-CN' }),
    ]);
    assert.equal(results[0].provider, 'edge');
    assert.equal(results[0].attempts.length, 0);
    assert.equal(calls.filter((u) => u.includes('edge.microsoft.com')).length, 1, '并发同文本只发一次请求');
    assert.ok(results[0].text.includes('`npm test`'), '行内代码保留');
    assert.ok(results[0].text.includes('```bash\nnpm test\n```'), '代码块保留');

    // Edge 故障 -> 自动降级 Google
    edgeShouldFail = true;
    const beforeGoogle = calls.filter((u) => u.includes('translate.googleapis.com')).length;
    const r2 = await tr.translateText({ text: 'Another distinct English sentence about deploying servers safely.', to: 'zh-CN' });
    assert.equal(r2.provider, 'google');
    assert.equal(r2.fallbacks, 1);
    assert.equal(r2.attempts[0].provider, 'edge');
    assert.ok(calls.filter((u) => u.includes('translate.googleapis.com')).length > beforeGoogle);

    // 两家都失败 -> 报错带各家原因（先清冷却确保两家都参与）
    tr.clearMemoryCache();
    globalThis.fetch = async () => ({ ok: false, status: 429, text: async () => '429' });
    await assert.rejects(
      tr.translateText({ text: 'Yet another brand new English sentence that is definitely not cached.', to: 'zh-CN' }),
      (e) => e.status === 502 && Array.isArray(e.attempts) && e.attempts.length === 2
    );

    // 显式 llm 未配置时直接报不可用，不偷发给外部免费接口
    process.env.THINK_REPLAY_TRANSLATE_PROVIDER = 'llm';
    tr.clearMemoryCache();
    await assert.rejects(
      tr.translateText({ text: 'Fresh sentence for privacy provider verification without external network requests.', to: 'zh-CN' }),
      (e) => e.status === 503
    );
  } finally {
    globalThis.fetch = savedFetch;
    if (savedProv === undefined) delete process.env.THINK_REPLAY_TRANSLATE_PROVIDER; else process.env.THINK_REPLAY_TRANSLATE_PROVIDER = savedProv;
    if (savedProxy === undefined) delete process.env.THINK_REPLAY_TRANSLATE_PROXY; else process.env.THINK_REPLAY_TRANSLATE_PROXY = savedProxy;
    if (savedCache === undefined) delete process.env.THINK_REPLAY_TRANSLATE_CACHE; else process.env.THINK_REPLAY_TRANSLATE_CACHE = savedCache;
    if (savedLlm === undefined) delete process.env.THINK_REPLAY_LLM_BASE_URL; else process.env.THINK_REPLAY_LLM_BASE_URL = savedLlm;
    tr.clearMemoryCache();
  }
});

// ---------- 持久化缓存、跨条目批量、迁移与冷却熔断 ----------
test('translate: 分文件磁盘缓存跨内存清空仍命中，不发网络请求', async () => {
  const os = await import('node:os');
  const fs = await import('node:fs');
  const path = await import('node:path');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-cache-test-'));
  const savedFetch = globalThis.fetch;
  const savedCache = process.env.THINK_REPLAY_TRANSLATE_CACHE;
  const savedDir = process.env.THINK_REPLAY_TRANSLATE_CACHE_DIR;
  const savedProv = process.env.THINK_REPLAY_TRANSLATE_PROVIDER;
  const savedProxy = process.env.THINK_REPLAY_TRANSLATE_PROXY;
  process.env.THINK_REPLAY_TRANSLATE_CACHE = 'on';
  process.env.THINK_REPLAY_TRANSLATE_CACHE_DIR = tmp;
  process.env.THINK_REPLAY_TRANSLATE_PROVIDER = 'edge';
  process.env.THINK_REPLAY_TRANSLATE_PROXY = 'off';
  let netCalls = 0;
  globalThis.fetch = async (url, init) => {
    netCalls++;
    const arr = JSON.parse(init.body);
    return { ok: true, status: 200, text: async () => JSON.stringify(arr.map((s) => ({ translations: [{ text: '【译】' + s }] }))) };
  };
  try {
    tr.clearMemoryCache();
    const text = 'This sentence is specific enough to test persistent disk caching across restarts of the server process.';
    const r1 = await tr.translateText({ text, to: 'zh-CN' });
    assert.equal(r1.cached, false);
    assert.equal(netCalls, 1);
    // 模拟重启：清掉内存缓存与 loaded 标志
    tr.clearMemoryCache();
    assert.ok(fs.existsSync(path.join(tmp)) && fs.readdirSync(tmp).length >= 1, '哈希分目录已写入磁盘');
    const r2 = await tr.translateText({ text, to: 'zh-CN' });
    assert.equal(r2.cached, true);
    assert.equal(r2.text, r1.text);
    assert.equal(netCalls, 1, '从磁盘命中缓存没有再发网络请求');
  } finally {
    globalThis.fetch = savedFetch;
    if (savedCache === undefined) delete process.env.THINK_REPLAY_TRANSLATE_CACHE; else process.env.THINK_REPLAY_TRANSLATE_CACHE = savedCache;
    if (savedDir === undefined) delete process.env.THINK_REPLAY_TRANSLATE_CACHE_DIR; else process.env.THINK_REPLAY_TRANSLATE_CACHE_DIR = savedDir;
    if (savedProv === undefined) delete process.env.THINK_REPLAY_TRANSLATE_PROVIDER; else process.env.THINK_REPLAY_TRANSLATE_PROVIDER = savedProv;
    if (savedProxy === undefined) delete process.env.THINK_REPLAY_TRANSLATE_PROXY; else process.env.THINK_REPLAY_TRANSLATE_PROXY = savedProxy;
    tr.clearMemoryCache();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('translate: 旧版整文件 JSON 缓存自动迁移且不丢数据', async () => {
  const os = await import('node:os');
  const fs = await import('node:fs');
  const path = await import('node:path');
  const crypto = await import('node:crypto');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-legacy-test-'));
  const legacyFile = path.join(tmp, 'legacy-cache.json');
  const to = 'zh-CN';
  const text = 'Legacy cached sentence about migrating older translation files safely.';
  const hash = crypto.createHash('sha256').update(to + '\n' + text).digest('hex');
  fs.writeFileSync(legacyFile, JSON.stringify({ v: 1, items: { [hash]: { t: '迁移后的译文', p: 'google', a: 123 } } }), 'utf8');

  const savedFetch = globalThis.fetch;
  const savedCache = process.env.THINK_REPLAY_TRANSLATE_CACHE;
  const savedDir = process.env.THINK_REPLAY_TRANSLATE_CACHE_DIR;
  process.env.THINK_REPLAY_TRANSLATE_CACHE = legacyFile;
  delete process.env.THINK_REPLAY_TRANSLATE_CACHE_DIR;
  globalThis.fetch = async () => { throw new Error('should not hit network'); };
  try {
    tr.clearMemoryCache();
    const r = await tr.translateText({ text, to });
    assert.equal(r.text, '迁移后的译文');
    assert.equal(r.cached, true);
    assert.ok(!fs.existsSync(legacyFile) && fs.existsSync(legacyFile + '.migrated'), '旧文件已改名保留');
  } finally {
    globalThis.fetch = savedFetch;
    if (savedCache === undefined) delete process.env.THINK_REPLAY_TRANSLATE_CACHE; else process.env.THINK_REPLAY_TRANSLATE_CACHE = savedCache;
    if (savedDir === undefined) delete process.env.THINK_REPLAY_TRANSLATE_CACHE_DIR; else process.env.THINK_REPLAY_TRANSLATE_CACHE_DIR = savedDir;
    tr.clearMemoryCache();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('translateBatch: 多条思考合并成一次 Edge 批量请求；Edge 失败后下批跳过冷却直接走 Google', async () => {
  const savedFetch = globalThis.fetch;
  const savedProv = process.env.THINK_REPLAY_TRANSLATE_PROVIDER;
  const savedProxy = process.env.THINK_REPLAY_TRANSLATE_PROXY;
  const savedCache = process.env.THINK_REPLAY_TRANSLATE_CACHE;
  const savedLlm = process.env.THINK_REPLAY_LLM_BASE_URL;
  process.env.THINK_REPLAY_TRANSLATE_PROVIDER = 'auto';
  process.env.THINK_REPLAY_TRANSLATE_PROXY = 'off';
  process.env.THINK_REPLAY_TRANSLATE_CACHE = 'off';
  delete process.env.THINK_REPLAY_LLM_BASE_URL;

  let edgeHttp = 0;
  let googleHttp = 0;
  let edgeSizes = [];
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes('edge.microsoft.com')) {
      edgeHttp++;
      const arr = JSON.parse(init.body);
      edgeSizes.push(arr.length);
      return { ok: true, status: 200, text: async () => JSON.stringify(arr.map((s) => ({ translations: [{ text: '【E】' + s }] }))) };
    }
    if (u.includes('translate.googleapis.com')) {
      googleHttp++;
      return { ok: true, status: 200, text: async () => JSON.stringify([[['【G】译文', 'src']]]) };
    }
    throw new Error('unexpected ' + u);
  };

  try {
    tr.clearMemoryCache();
    const batch = [
      'First distinct English paragraph about investigating slow database queries in production systems.',
      'Second distinct English paragraph about checking connection pools and query indexes for bottlenecks.',
      'Third distinct English paragraph about rewriting SQL queries with proper pagination and limits.',
    ];
    const r1 = await tr.translateBatch({ texts: batch, to: 'zh-CN' });
    assert.equal(r1.results.length, 3);
    assert.ok(r1.results.every((x) => x.provider === 'edge' && x.text.includes('【E】')));
    assert.equal(edgeHttp, 1, '3 条文本合并进 1 次 Edge HTTP 请求');
    assert.equal(edgeSizes[0], 3);
    assert.ok(!r1.results[0].text.includes('【E】Second'), '每条译文没有串行混淆');

    // 再次翻同样内容 → 全部命中缓存，0 次网络
    const r2 = await tr.translateBatch({ texts: batch, to: 'zh-CN' });
    assert.ok(r2.results.every((x) => x.cached === true));
    assert.equal(edgeHttp, 1);

    // 让 Edge 下一次失败（429）→ 第一批走 auto 冷却 → 后续紧跟着的批量直接走 Google
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes('edge.microsoft.com')) { edgeHttp++; return { ok: false, status: 429, text: async () => '429' }; }
      googleHttp++;
      return { ok: true, status: 200, text: async () => JSON.stringify([[['【G】备用译文', 'src']]]) };
    };
    const beforeEdge = edgeHttp;
    const r3 = await tr.translateBatch({
      texts: ['Fresh unique English alpha paragraph number one for cooldown verification.', 'Fresh unique English beta paragraph number two for cooldown verification.'],
      to: 'zh-CN',
    });
    assert.ok(r3.results.every((x) => x.provider === 'google' && x.text.includes('【G】')));
    const afterFirst = edgeHttp;
    // 下批紧接着发：Edge 还在冷却中，不应再新增 Edge 请求
    const r4 = await tr.translateBatch({
      texts: ['Fresh unique English gamma paragraph number three for cooldown verification.', 'Fresh unique English delta paragraph number four for cooldown verification.'],
      to: 'zh-CN',
    });
    assert.ok(r4.results.every((x) => x.provider === 'google'));
    assert.equal(edgeHttp, afterFirst, '冷却期内第二批不再撞 Edge');
    assert.ok(afterFirst - beforeEdge <= 1, '第一批失败后立即停止剩余 Edge 批次');
  } finally {
    globalThis.fetch = savedFetch;
    if (savedProv === undefined) delete process.env.THINK_REPLAY_TRANSLATE_PROVIDER; else process.env.THINK_REPLAY_TRANSLATE_PROVIDER = savedProv;
    if (savedProxy === undefined) delete process.env.THINK_REPLAY_TRANSLATE_PROXY; else process.env.THINK_REPLAY_TRANSLATE_PROXY = savedProxy;
    if (savedCache === undefined) delete process.env.THINK_REPLAY_TRANSLATE_CACHE; else process.env.THINK_REPLAY_TRANSLATE_CACHE = savedCache;
    if (savedLlm === undefined) delete process.env.THINK_REPLAY_LLM_BASE_URL; else process.env.THINK_REPLAY_LLM_BASE_URL = savedLlm;
    tr.clearMemoryCache();
  }
});

test('离线导出 HTML：内嵌已缓存译文（纯本地查表零网络，含中英文两个方向）', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const tr = await import('../src/translate/translate.mjs');
  const { renderOfflineHtml } = await import('../src/server/export.mjs');
  const tmpCache = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-offline-test-'));
  const savedDir = process.env.THINK_REPLAY_TRANSLATE_CACHE_DIR;
  const savedFetch = globalThis.fetch;
  let fetchCalls = 0;
  try {
    process.env.THINK_REPLAY_TRANSLATE_CACHE_DIR = tmpCache;
    tr.clearMemoryCache();
    globalThis.fetch = async (url, init) => {
      fetchCalls++;
      const u = String(url);
      if (u.includes('edge.microsoft.com')) {
        const arr = JSON.parse(init.body);
        return { ok: true, status: 200, text: async () => JSON.stringify(arr.map((s) => ({ translations: [{ text: '【中】' + s }] }))) };
      }
      throw new Error('unexpected ' + u);
    };
    const srcText = 'Offline export cached translation sentence for non programmer sharing test number one.';
    await tr.translateText({ text: srcText, to: 'zh-CN' });
    fetchCalls = 0;

    // 手动塞一条 en 方向缓存（直接写磁盘格式，验证分文件持久缓存读取）
    const crypto = await import('node:crypto');
    const enSrc = '中文思考：这条在英文界面下可切英文译文';
    const hashEn = crypto.createHash('sha256').update('en\n' + enSrc).digest('hex');
    const sub = path.join(tmpCache, hashEn.slice(0, 2));
    fs.mkdirSync(sub, { recursive: true });
    fs.writeFileSync(path.join(sub, hashEn + '.json'), JSON.stringify({ t: 'EN cached translation offline hit.', p: 'edge', a: Date.now() }));
    tr.clearMemoryCache();

    globalThis.fetch = async () => { fetchCalls++; throw new Error('离线查表绝不应该联网'); };
    const hits = tr.lookupCachedTranslations([srcText, enSrc, 'not cached text'], ['zh-CN', 'en']);
    assert.equal(hits['zh-CN'][srcText].text, '【中】' + srcText);
    assert.equal(hits['en'][enSrc].text, 'EN cached translation offline hit.');
    assert.ok(!hits['zh-CN']['not cached text']);
    assert.equal(fetchCalls, 0, 'lookupCachedTranslations 绝不联网');

    const events = [
      { at: 1000, kind: 'thinking', text: srcText },
      { at: 2000, kind: 'assistant_text', text: '回复完成' },
    ];
    const trace = buildTrace({ session: { id: 't-off', title: '离线译文测试', source: 'workbuddy' }, events });
    const html = renderOfflineHtml(trace);
    assert.ok(html.includes('window.__TR_OFFLINE__'), '内嵌译文表已写入 HTML');
    // 用 vm 真正执行第一个 <script> 块，验证它是合法可执行的脚本（而非标签外普通文本）
    const vm = await import('node:vm');
    const firstScript = (/<script>([\s\S]*?)<\/script>/.exec(html) || [])[1] || '';
    const win = {};
    vm.runInNewContext(firstScript, { window: win });
    assert.equal(win.__OFFLINE__, true);
    assert.ok(win.__TR_OFFLINE__ && win.__TR_OFFLINE__['zh-CN'], '内嵌译文表在浏览器脚本环境里真实存在');
    assert.equal(win.__TR_OFFLINE__['zh-CN'][srcText].text, '【中】' + srcText);
    assert.ok(html.includes('【中】') && html.includes(srcText.slice(0, 30)), '已缓存译文原文与译文都在 HTML 中');
    assert.ok(!html.includes('EN cached translation offline hit.'), '不属于本 trace 的译文不内嵌');
    assert.equal(fetchCalls, 0, 'renderOfflineHtml 全程零网络');
  } finally {
    globalThis.fetch = savedFetch;
    if (savedDir === undefined) delete process.env.THINK_REPLAY_TRANSLATE_CACHE_DIR; else process.env.THINK_REPLAY_TRANSLATE_CACHE_DIR = savedDir;
    tr.clearMemoryCache();
    fs.rmSync(tmpCache, { recursive: true, force: true });
  }
});

test('离线导出内嵌译文安全：打码后的文本不会误命中打码前的译文缓存（防原文密钥泄漏）', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const tr = await import('../src/translate/translate.mjs');
  const { renderOfflineHtml } = await import('../src/server/export.mjs');
  const { redactTrace } = await import('../src/core/redact.mjs');
  const tmpCache = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-redact-test-'));
  const savedDir = process.env.THINK_REPLAY_TRANSLATE_CACHE_DIR;
  try {
    process.env.THINK_REPLAY_TRANSLATE_CACHE_DIR = tmpCache;
    tr.clearMemoryCache();
    const fakeToken = 'ghp_1234567890abcdefghijklmnop';
    const origText = 'Check credential ' + fakeToken + ' in deployment script before running release pipeline.';
    // 直接写入原文缓存（不联网）
    const crypto = await import('node:crypto');
    const h = crypto.createHash('sha256').update('zh-CN\n' + origText).digest('hex');
    fs.mkdirSync(path.join(tmpCache, h.slice(0, 2)), { recursive: true });
    fs.writeFileSync(path.join(tmpCache, h.slice(0, 2), h + '.json'), JSON.stringify({ t: '译文里包含敏感值 ' + fakeToken, p: 'edge', a: Date.now() }));

    const trace = buildTrace({ session: { id: 't-red', title: 'redact test', source: 'workbuddy' }, events: [{ at: 1000, kind: 'thinking', text: origText }] });
    const { trace: safeTrace } = redactTrace(trace);
    const html = renderOfflineHtml(safeTrace);
    assert.ok(!html.includes(fakeToken), '离线导出里不出现未打码 token（含内嵌译文）');
  } finally {
    if (savedDir === undefined) delete process.env.THINK_REPLAY_TRANSLATE_CACHE_DIR; else process.env.THINK_REPLAY_TRANSLATE_CACHE_DIR = savedDir;
    tr.clearMemoryCache();
    fs.rmSync(tmpCache, { recursive: true, force: true });
  }
});
