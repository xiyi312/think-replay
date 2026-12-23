# 写一个 Agent 适配器

think-replay 的插拔点在 **adapter 层**：adapter 只负责把某个 Agent 的原生记录翻译成统一事件（RawEvent）；
轮次切分、工具结果配对、回放轴、统计全部在 `src/core/build.mjs`，界面只消费 `Trace`。
所以接一个新 Agent = 新增一个文件 + 注册一行，**core / server / 页面都不用动**。

## 适配器接口

```js
// src/adapters/my-agent.mjs
export default {
  id: 'my-agent',        // 小写短横线；同时是 session.id 前缀和 Trace.source
  name: 'My Agent',      // 首页 / 信息条里显示的名字
  available(),           // 这台机器上有没有这个 Agent 的数据 → boolean
  listSessions(),        // → SessionMeta[]
  readSession(meta),     // → RawEvent[]
  watchKey(meta),        // 实时跟随要盯的文件路径（可选，默认 meta.file）
};
```

`SessionMeta`：

```js
{
  id: 'my-agent:<原生会话id>',        // 必须以 `${adapter.id}:` 开头，避免不同 Agent 撞 id
  source: 'my-agent',
  title, model, cwd,                  // 字符串；没有就给 ''
  startedAt, updatedAt,               // epoch 毫秒
  counts: { turns, steps, thinking, tools, replies },   // 大致数量（列表展示用）
  file: '/path/to/session.jsonl',     // 原始文件路径（刷新判断 / 实时跟随）
}
```

## 事件契约（RawEvent）

adapter 唯一需要理解的模型，只有 7 种事件：

| kind | 形状 | 说明 |
| --- | --- | --- |
| `user` | `{ at, text }` | 一条**真实用户**消息（会开新的一轮）。`text` 原样给，core 会自己拆 `<user_query>` / 折叠 `system-reminder` |
| `internal` | `{ at, subtype, text }` | Agent 内部循环 / 注入（如后台任务完成通知、上下文压缩摘要）。**不会开新轮**，归入当前轮并渲染成缩进子阶段；`subtype` 可为 `'task'` / `'summary'` / `'other'` |
| `thinking` | `{ at, text }` | 模型的推理 / 思考正文 |
| `assistant_text` | `{ at, text }` | 给用户看的回复正文 |
| `tool_call` | `{ at, tool: { callId, name, args } }` | `args` 可以是对象，也可以是 JSON 字符串（解析失败会原样保留在 `argsText`） |
| `tool_result` | `{ at, tool: { callId, name, result, status } }` | 通过 `callId` 配回 `tool_call`；`result` 统一成字符串 |
| `note` | `{ at, text }` | 备注（可选），如系统提示 |

约定：

- `at` 是 epoch 毫秒，决定排序与时间轴；请保证 `tool_call` 早于它的 `tool_result`
- 不认识的记录类型**不要产出**（core 也会忽略未知 kind）
- `tool_result` 找不到对应调用时会在 core 里独立成一步（不会丢信息）
- 没有返回的 `tool_call` 状态保持 `running`
- 文本**原样**输出，不要在 adapter 里截断——前端会按滑块裁剪显示，详情视图需要全文
- 平台若把「内部通知」也记在 `role=user` 里（WorkBuddy 的 `<task-notification>` / `<cb_summary>`），adapter 要把它识成 `internal` 而不是 `user`，否则会被误算成用户轮次（WorkBuddy 适配器里的 `internalKindOfUserText()` 就是做这件事）

core 自动完成：按 `at` 稳定排序 → 遇 `user` 开新轮（`internal` 留在当前轮）→ 按 `callId` 合并工具调用与结果 →
计算每步真实耗时与回放轴（每步压到 `0.15s–12s`）→ 轮次 / 会话统计。

## 落地 4 步

1. 新建 `src/adapters/my-agent.mjs`（见下方模板）
2. 在 `src/adapters/index.mjs` 注册：

   ```js
   import myAgent from './my-agent.mjs';
   // 文件末尾的注册区加一行：
   registerAdapter(myAgent);
   ```

3. 加 fixture 单测（照 `test/trace.test.mjs`：用环境变量覆盖数据目录，放一份合成 JSONL 到 `test/fixtures/`）
4. `npm test` → `npm start` 打开页面确认

## 最小模板

```js
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export default {
  id: 'my-agent',
  name: 'My Agent',
  rootDir() {
    return process.env.THINK_REPLAY_MYAGENT_DIR || path.join(os.homedir(), '.my-agent', 'sessions');
  },

  available() {
    try { return fs.statSync(this.rootDir()).isDirectory(); } catch { return false; }
  },

  listSessions() {
    const root = this.rootDir();
    let files = [];
    try { files = fs.readdirSync(root).filter((f) => f.endsWith('.jsonl')); } catch { return []; }
    return files.map((f) => {
      const file = path.join(root, f);
      const st = fs.statSync(file);
      const id = f.replace(/\.jsonl$/, '');
      return {
        id: `my-agent:${id}`, source: 'my-agent',
        title: id, model: '', cwd: '',
        startedAt: Math.round(st.birthtimeMs || st.mtimeMs),
        updatedAt: Math.round(st.mtimeMs),
        counts: { turns: 0, steps: 0, thinking: 0, tools: 0, replies: 0 },
        file,
      };
    });
  },

  readSession(meta) {
    const events = [];
    for (const line of fs.readFileSync(meta.file, 'utf8').split(/\r?\n/)) {
      if (!line.trim()) continue;
      let rec;
      try { rec = JSON.parse(line); } catch { continue; }   // 半截行直接跳过
      const at = Number(rec.ts || rec.timestamp) || 0;

      // ↓↓↓ 全部的「平台差异」就在这几行：按你的 Agent 的记录格式翻译成 7 种事件
      if (rec.type === 'prompt') events.push({ at, kind: 'user', text: rec.text });
      else if (rec.type === 'thought') events.push({ at, kind: 'thinking', text: rec.text });
      else if (rec.type === 'tool_start') events.push({ at, kind: 'tool_call', tool: { callId: rec.id, name: rec.tool, args: rec.input } });
      else if (rec.type === 'tool_end') events.push({ at, kind: 'tool_result', tool: { callId: rec.id, name: rec.tool, result: String(rec.output ?? ''), ok: !rec.error } });
      else if (rec.type === 'answer') events.push({ at, kind: 'assistant_text', text: rec.text });
    }
    return events;
  },

  watchKey(meta) { return meta.file; },
};
```

## 对照：常见 Agent 的记录长什么样

### WorkBuddy（已内置，见 `src/adapters/workbuddy.mjs`）

> **WorkBuddy AI**（`~/.workbuddy-ai/projects/**/*.jsonl`）与 WorkBuddy 记录格式完全一致，已作为第二个实例注册（id `workbuddy-ai`）：在 `workbuddy.mjs` 里用 `createWorkbuddyAdapter({ id, name, envVar, defaultRoot })` 再建一个对象即可，无需新写解析。

`~/.workbuddy/projects/<工作区>/<会话id>.jsonl`，每行一个 JSON 对象：

| 记录 | 取什么 | → 事件 |
| --- | --- | --- |
| `type:"message"` + `role:"user"` | `content[].type:"input_text"` 的 `text` 拼接 | `user` |
| `type:"reasoning"` | `rawContent[].type:"reasoning_text"` 的 `text` | `thinking` |
| `type:"function_call"` | `callId` / `name` / `arguments` | `tool_call` |
| `type:"function_call_result"` | `callId` / `name` / `output.text` / `status`（`completed` / `incomplete`） | `tool_result` |
| `type:"message"` + `role:"assistant"` | `content[].type:"output_text"` 的 `text` | `assistant_text` |
| `type:"ai-title"` | `aiTitle` | 仅作会话标题 |

### Claude Code（未内置，映射示意）

`~/.claude/projects/<转义后的工作区>/<sessionId>.jsonl`，每行大致形如：

- `type:"assistant"` 的 `message.content[]`：`thinking` → `thinking`；`text` → `assistant_text`；`tool_use` → `tool_call`（`callId = id`，`args = input`）
- `type:"user"` 的 `message.content[]`：`tool_result` → `tool_result`（`callId = tool_use_id`，`result` 拼成字符串，`is_error` → `ok = false`）；纯文本 → `user`
- 其间可能夹杂摘要 / 元数据行，按需忽略

> 各家字段会随版本变动 —— 以你本机实际文件为准，`head -n 3 *.jsonl` 看一眼最省事。

### 其它 CLI / 自研 Agent

只要能分清「谁说的、想了什么、调了什么工具、结果是什么、什么时间」，就能写成上面这张表。

## 常见坑

- **id 必须带前缀**：`<adapter.id>:<原生id>`，否则不同 Agent 的同名 uuid 会互相覆盖
- **`listSessions` 要做缓存**：按 `mtime:size` 缓存扫描结果；每次 `/api/sessions` 都会调用它，全量 parse 大文件会卡
- **读文件要容错**：正在写入的 JSONL 可能带半截行，`JSON.parse` 失败就跳过
- **不要依赖行顺序**：core 按 `at` 稳定排序；同毫秒内保持你给的顺序
- **`result` 统一成字符串**：对象请 `JSON.stringify`
- **单测只用合成 fixture**：别把真实用户会话提交进仓库
- **实时跟随**：`watchKey` 指向被追加写入的那个文件即可，server 会根据它的 `mtime:size` 变化推 SSE

## 测试怎么写

参照 `test/trace.test.mjs`：

```js
process.env.THINK_REPLAY_MYAGENT_DIR = path.join(here, 'fixtures', 'myagent');

const { test } = await import('node:test');
const assert = (await import('node:assert/strict')).default;
const myAgent = (await import('../src/adapters/my-agent.mjs')).default;
const { buildTrace } = await import('../src/core/build.mjs');

test('my-agent 映射', () => {
  const meta = myAgent.listSessions()[0];
  const trace = buildTrace({ session: meta, events: myAgent.readSession(meta) });
  assert.equal(trace.turns[0].steps[0].kind, 'thinking');
  assert.equal(trace.turns[0].steps[1].tool.name, 'Read');
  assert.equal(trace.turns[0].steps[1].tool.ok, true);
});
```
