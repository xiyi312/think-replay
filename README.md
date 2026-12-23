# 思考回放 · think-replay

> 把 AI Agent 的思考过程，当作一段可以播放的轨迹来读。

一个跑在本机的小工具：读取 Agent 的会话记录，把 **思考 / 工具调用 / 工具结果 / 回复** 拆开，铺成一条可回放的时间线，用一个干净的浅色卡片网页展示出来。

- **本地优先**：只监听 `127.0.0.1`，不请求任何外部网络，数据不出本机
- **可插拔多 Agent**：核心只认统一的 Trace 模型；接一个新 Agent 只写一个 adapter，core 与界面一行不改
- **可回放**：播放 / 倍速 / 拖时间轴 / 单步 / 只看某一轮 / 实时跟随正在跑的会话
- **可带走**：导出单文件离线 HTML、Markdown、轨迹 PNG

![会话页](docs/screenshots/session.png)

## 30 秒上手

要求：Node.js ≥ 18，**零依赖**。

> 启动器 `bin/think-replay.js` 是兼容老版本的 CommonJS：就算你终端里的 `node` 偏旧（比如 v10），它也会自动在本机找一个 ≥ 18 的 node 来跑；找不到才会报错提示。也可以用环境变量 `THINK_REPLAY_NODE` 指定要用的 node。

```bash
git clone <repo-url> think-replay && cd think-replay
node bin/think-replay.js serve          # 默认 http://127.0.0.1:5177，自动打开浏览器
# 或 npm start
```

先跑一个 WorkBuddy 会话（默认读取 `~/.workbuddy/projects/**/*.jsonl`），再打开页面：历史会话与进行中的会话都会列出来；进行中的会话会**实时跟随**（SSE 监听文件变化）。

| 命令 | 说明 |
| --- | --- |
| `think-replay serve [--port 5177] [--host 127.0.0.1] [--no-open]` | 启动本地回放服务（默认命令） |
| `think-replay list [--json]` | 列出本机所有 Agent 会话 |
| `think-replay export <id \| id 片段 \| 标题片段> [--out 文件.html]` | 导出单文件离线 HTML |
| `think-replay adapters` | 查看已注册的适配器 |

全局安装后可以直接用 `think-replay`（`npm link` / `npm i -g .`）。只装了包没 link 时，用 `node bin/think-replay.js`。

| 环境变量 | 默认 | 说明 |
| --- | --- | --- |
| `THINK_REPLAY_WORKBUDDY_DIR` | `~/.workbuddy/projects` | WorkBuddy 会话目录 |

## 界面怎么读

![详情与回放](docs/screenshots/detail.png)

- **顶栏**：仅在本机处理 · 使用说明（快捷键、回放规则都在里面）
- **信息条**：会话标题、来源、模型、轮数 / 步数、思考 / 工具次数、真实跨度、时间；`更换会话`、`导出离线 HTML`
- **左卡「原始对话」**：按时间线回放用户问题（系统注入默认折叠）、思考、工具调用（参数 + 结果）、回复；
  下方是**活动时间轴**——柱子的高度代表长度 / 耗时，亮=已播、淡=未播，红色竖线是游标，可拖动定位
- **右卡「思考轨迹」**：**每张卡 = 一轮**，折线 = 这一轮里每一步的起伏（高度 ≈ 思考字数 / 工具耗时），
  点的颜色 = 步骤类型；下面的小 chip 是这轮每一步的缩略。点一张卡 = 只看这一轮
- **左下 tabs**：
  - `推理参数`：思考显示字数、工具参数截断、工具结果截断（只影响展示，不改写记录）
  - `工具统计`：按工具名聚合调用次数、总耗时、失败数
  - `步骤详情`：选中步骤的完整原文（思考全文 / 工具参数与结果 / 回复全文）
- **右下「本次产出」**：最后一条回复的摘要 + 导出按钮（复制 Markdown / 导出 MD / 导出轨迹 PNG / 导出离线 HTML）
- **复选框**：显示思考、工具参数、工具结果、折叠系统注入、只看当前轮

三色约定：**紫色** = 思考　**红色** = 工具调用　**蓝色** = 回复（灰 = 备注）

**回放轴 ≠ 真实时间**：真实时间动辄几分钟甚至跨天。回放轴把每一步压到 `0.15s–12s` 之间，所以回放总时长比顶部写的「跨度」短。默认倍速 4x，可选 1x–16x。打开时默认停在最新；按 ▶ 从头放。

**快捷键**：`空格` 播放 / 暂停　`←` `→` 上一步 / 下一步　`R` 回到开头

**实时跟随**：正在写入的会话会自动同步（合并约 1s 一次，播放中延后推送，避免打断）。`切换会话` 回到列表。

## 数据从哪来

WorkBuddy 把每个会话追加写到一个 JSONL 文件：

```
~/.workbuddy/projects/<工作区转义名>/<会话id>.jsonl      每行一条 JSON 记录
```

`src/adapters/workbuddy.mjs` 的映射：

| 原生记录 | 归一事件 | 进入 Trace 后 |
| --- | --- | --- |
| `message` / `role=user` | `user` | 开新一轮；`<system-reminder>` 注入折叠，`<user_query>` 里的正文作为问题 |
| `reasoning` 的 `rawContent[].reasoning_text` | `thinking` | 思考步骤 |
| `function_call`（`name`、`arguments`、`callId`） | `tool_call` | 工具步骤（参数） |
| `function_call_result`（`output.text`、`status`） | `tool_result` | 按 `callId` 配回上一步，带结果与状态 |
| `message` / `role=assistant` 的 `output_text` | `assistant_text` | 回复步骤 |
| `ai-title` | （仅取标题） | `session.title` |
| `file-history-snapshot`、`context-usage`、`credit-usage` 等 | 忽略 | — |

## 架构

```
~/.workbuddy/projects/**/*.jsonl            （别的 Agent 的原生记录）
              │  adapter.readSession()
              ▼
src/adapters/workbuddy.mjs  ──►  RawEvent[]  （六种归一事件，唯一的适配契约）
              │
              ▼
src/core/build.mjs   buildTrace()  ──►  Trace { session, turns[], steps[] }
              │                         轮次 / 工具配对 / 回放轴 / 统计 都在这层（与平台无关）
              ▼
src/server/server.mjs  ──►  /api/sessions · /api/trace/:id · /api/watch/:id (SSE) · /api/export/:id
              │
              ▼
src/web/  （index.html + styles.css + app.js，纯静态、无构建、无外链资源）
```

```
bin/
  think-replay.js  启动器（CommonJS，兼容老 node）：挑一个 ≥ 18 的 node 去跑 think-replay.mjs
  think-replay.mjs CLI 本体：serve / list / export / adapters
src/
  core/
    build.mjs      统一 Trace 模型：轮次切分、工具配对、回放轴压缩、统计   ← 唯一的数据契约
    text.mjs       拆分 <user_query> / 折叠系统注入、截断工具
  adapters/
    index.mjs      适配器注册表（registerAdapter / getAdapter / listAdapters）
    workbuddy.mjs  WorkBuddy 适配器（内置，已实测）
  server/
    server.mjs     本地 HTTP 服务 + SSE 实时跟随 + 静态页
    export.mjs     离线单文件 HTML：内联 CSS / JS / Trace 数据
  web/
    index.html · styles.css · app.js   （浏览器侧 classic script，保持不变）
test/
  trace.test.mjs   node:test（core + WorkBuddy adapter，合成 fixture）
```

### 统一模型（Trace）

```js
Session { id, title, source, model, cwd, startedAt, endedAt, durationMs, playbackMs, counts }
Turn    { index, user, counts, durationMs, rel, dur, steps[] }
Step    { index, n, turnIndex, kind: 'thinking' | 'tool' | 'reply' | 'note',
          at, endedAt, durationMs,           // 真实时间
          rel, dur,                          // 回放轴上的位置与长度
          text, chars,                       // 思考 / 回复 / 备注 正文
          tool: { callId, name, args, argsText, argsChars,
                  resultText, resultChars, status: 'running' | 'ok' | 'error',
                  ok, durationMs } }
```

`Trace.steps` 是给时间轴 / 游标用的轻量摘要；`Trace.turns[].steps` 是带全文的完整步骤。

## 新增一个 Agent 适配器

内置适配器：**WorkBuddy**（`workbuddy`）。Claude Code、Codex、OpenCode 等欢迎按同样的契约加，见 **[docs/adapters.md](docs/adapters.md)**（含接口说明、最小模板、常见 Agent 记录对照与坑）。

要点：新建 `src/adapters/<agent>.mjs`，导出符合契约的对象，在 `src/adapters/index.mjs` 末尾 `registerAdapter(...)` 一行即可 —— core、server、界面全都不用改。

## 开发 / 测试

```bash
npm test        # 内部是 node --test：core + WorkBuddy adapter 的单元测试
```

- 测试用合成 fixture（`test/fixtures/`），不包含任何真实用户会话数据，不依赖网络。
- 界面已用真实 WorkBuddy 会话做过端到端验证（含 2836 步 / 173 轮的超大会话、离线导出、PNG/MD 导出与实时跟随）。

![大文件](docs/screenshots/big.png)

## 隐私

- 只读本机会话文件；HTTP 服务只绑定 `127.0.0.1`
- 页面不引入任何外部资源（无 CDN、无统计、无外链字体）
- 导出的离线 HTML / PNG / Markdown 都是本地生成的文件，放哪由你决定
- 仓库里的 fixture 全部是合成数据

## 路线图

- [ ] Claude Code / Codex / OpenCode 适配器
- [ ] 会话内搜索、给关键步骤打标
- [ ] 每轮耗时 / 思考字数分布统计
- [ ] 深色主题

## License

[MIT](LICENSE)
