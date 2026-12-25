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
