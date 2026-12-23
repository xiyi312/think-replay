# 思考回放 · think-replay

> 把一次 AI Agent 会话，摊成一份可以逐条核对的「执行记录」。

[![Node.js ≥ 18](https://img.shields.io/badge/Node.js-%E2%89%A518-3c873a)](https://nodejs.org/)
[![Dependencies 0](https://img.shields.io/badge/dependencies-0-brightgreen)](package.json)
[![License MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

界面与信息层次参考「笔迹实验室 · 执行记录」（浅色卡片 + 蓝色主色）。读的是本机 Agent 的会话记录：**用户提问、思考、答复、命令、文件操作、工具、图片**，按发生顺序编号（A01、A02…），每一条都能展开看原文。

![执行记录页](docs/screenshots/record.png)

- **本地优先**：只监听 `127.0.0.1`；默认不发起任何外部请求。只有你在某一条上点「中文」译文按钮时，才把这一条的文本发给翻译源（默认 Google 翻译，可改成自己的本机 LLM，也可整体关闭）
- **可插拔多 Agent**：核心只认统一的 Trace 模型；接一个新 Agent 只写一个 adapter，core 与界面一行不改（内置 **WorkBuddy** 与 **WorkBuddy AI** 两个适配器；OpenCode 等有会话后按同一契约接入）
- **逐条可核对**：命令有深色「原命令 · shell 记录」块 + 自动「展开解释」+ 执行输出（带 `退出码 N`）；输出里提到的本地图片会直接出缩略图，点了放大；工具参数 / 输出 / 用户的系统注入 / 记录字段 JSON 都能单独展开
- **区分真实提问与 Agent 内部循环**：左侧目录只按你真正发的提问分轮；由 `<task-notification>` 后台任务通知、`<cb_summary>` 上下文摘要触发的自动续跑缩进挂在所属轮次下面（`↳ 内部 1 后台任务通知 · 失败`），不算新的一轮，可单独点开查看这一段
- **逐条译文**：英文的思考 / 回复 / 命令输出，展开后点正文上方的 `EN | 中文`（旁边写着「思考过程 · 译文」「执行输出 · 译文」）只翻译这一条，点 `EN` 切回原文；EN 界面下中文条目则是 `中文 | EN`；条目之间互不影响，译文不写回 Trace、缓存在本机
- **看清全局**：左侧目录按轮次分组，另有「技术对照」「文件与校验值」；右上角是整段会话的轨迹总览图（可放大、可保存 PNG）
- **可带走**：导出 JSON、下载「原始文件包」（zip：原始 JSONL + 记录里引用且仍存在的图片）、导出单文件离线 HTML（断网可开）

## 目录

- [30 秒上手](#30-秒上手)
- [界面怎么读](#界面怎么读)
- [逐条译文怎么工作](#逐条译文怎么工作)
- [数据从哪来](#数据从哪来)
- [架构](#架构)
- [新增一个 Agent 适配器](#新增一个-agent-适配器)
- [开发 / 测试](#开发--测试)
- [隐私](#隐私)
- [和「笔迹实验室」的对应关系](#和笔迹实验室的对应关系)
- [路线图](#路线图)

## 30 秒上手

要求：Node.js ≥ 18，**零依赖**。

> 启动器 `bin/think-replay.js` 是兼容老版本的 CommonJS：就算你终端里的 `node` 偏旧（比如 v10），它也会自动在本机找一个 ≥ 18 的 node 来跑；找不到才会报错提示。也可以用环境变量 `THINK_REPLAY_NODE` 指定要用的 node。

```bash
git clone https://github.com/xiyi312/think-replay.git
cd think-replay
node bin/think-replay.js serve          # 默认 http://127.0.0.1:5177（被占用则自动顺延到下一个端口），并自动打开浏览器
# 或 npm start
```

打开页面即可：历史会话与进行中的会话都会列出来（默认读 `~/.workbuddy/projects/**/*.jsonl` 与 `~/.workbuddy-ai/projects/**/*.jsonl`）；进行中的会话会**实时跟随**（SSE 监听文件变化，自动同步）。

**没装 WorkBuddy，只想先看看界面？** 仓库自带一份合成演示数据（`examples/demo/`，不含任何真实会话）：

```bash
THINK_REPLAY_WORKBUDDY_DIR=examples/demo/workbuddy \
THINK_REPLAY_WORKBUDDY_AI_DIR=examples/demo/workbuddy-ai \
node bin/think-replay.js serve --port 5178
```

Windows PowerShell：

```powershell
$env:THINK_REPLAY_WORKBUDDY_DIR="examples/demo/workbuddy"
$env:THINK_REPLAY_WORKBUDDY_AI_DIR="examples/demo/workbuddy-ai"
node bin/think-replay.js serve --port 5178
```

**首页按 Agent 筛选**：左侧「Agent」侧栏列出本机可用的 Agent（全部 / WorkBuddy / WorkBuddy AI …，带各自会话数），点一个只看它的会话，默认「全部」；每个会话卡片与记录页标题区都带 Agent 标识。

![首页](docs/screenshots/home.png)

| 命令 | 说明 |
| --- | --- |
| `think-replay serve [--port 5177] [--host 127.0.0.1] [--no-open]` | 启动本地服务（默认命令） |
| `think-replay list [--json]` | 列出本机所有 Agent 会话 |
| `think-replay export <id \| id 片段 \| 标题片段> [--out 文件.html]` | 导出单文件离线 HTML |
| `think-replay adapters` | 查看已注册的适配器 |

| 环境变量 | 默认 | 说明 |
| --- | --- | --- |
| `THINK_REPLAY_WORKBUDDY_DIR` | `~/.workbuddy/projects` | WorkBuddy 会话目录 |
| `THINK_REPLAY_WORKBUDDY_AI_DIR` | `~/.workbuddy-ai/projects` | WorkBuddy AI 会话目录（记录格式与 WorkBuddy 相同） |
| `THINK_REPLAY_NODE` | 自动探测 | 启动器使用哪个 node（需 ≥ 18） |
| `THINK_REPLAY_TRANSLATE_PROVIDER` | `google`（设了 LLM_BASE_URL 则 `llm`） | 翻译源：`google` / `llm` / `off`（关闭） |
| `THINK_REPLAY_LLM_BASE_URL` | — | OpenAI 兼容接口地址，如本机 `http://127.0.0.1:11434/v1` |
| `THINK_REPLAY_LLM_MODEL` | `gpt-4o-mini` | 走 `llm` 时的模型名 |
| `THINK_REPLAY_LLM_API_KEY` | 空（或 `OPENAI_API_KEY`） | 走 `llm` 时的 Key；本机接口可留空 |
| `THINK_REPLAY_TRANSLATE_PROXY` | 直连失败后自动试 `http://127.0.0.1:7890` | 访问翻译接口的 HTTP 代理；填 `off` 关闭代理兜底 |
| `THINK_REPLAY_TRANSLATE_CACHE` | `~/.think-replay/translate-cache.json` | 译文磁盘缓存；填 `off` 不落盘 |

## 界面怎么读

![展开与字段](docs/screenshots/command.png)

**顶栏**

- 左：品牌（点回会话列表）；品牌右侧是 `说明语言 EN / 中文`（只切换界面说明，不翻译记录正文）
- 右：`隐藏已标记 N` 开关 · `记录范围`（全部 / 仅某一轮）· `导出 JSON` · `原始文件包`（zip：原始 JSONL + 记录里引用且存在的图片）· `A− / A+`（整页文字缩放）

**标题区**

- 面包屑：日期 / 会话回看 / Agent 徽标（带实时跟随标记）
- 大标题：会话标题 + 蓝色「执行记录」
- 说明段：自动生成的记录概况（轮次、各类型条数、模型、起止时间）
- 三个直达链接：`最后答复 →`、`最早输入 →`、`技术对照 →`
- 右侧卡片：**轨迹取样**——整段会话的轨迹总览图，点开可放大（见下）

**提示条**：一句话说明怎么读 + `查看来源与缺项`

**左侧「记录目录」**

- 顶部一行摘要：`共 N 轮对话 · M 次内部`（M = 后台任务通知 / 上下文摘要等 Agent 内部事件）
- `全部记录` 与每一轮（A / B / C…，带短标题与条数）；点一轮 = 只看这一轮
- 真实用户轮次下面缩进列出 **Agent 内部子项**（`↳ 内部 1 后台任务通知 · 失败 3`）：由后台任务通知 / 上下文摘要触发的续跑；点一项 = 只看这一段（记录范围下拉同步为该轮）
- `技术对照`：记录总数、各类型计数、真实跨度、模型、已标记数；工具调用表（次数 / 总耗时 / 平均 / 失败 / 条形图）；类型分布；`导出 Markdown`
- `文件与校验值`：记录里读写过的文件列表（路径、操作次数、最近条目、可跳转）

**主区**

- 搜索框（`/` 聚焦）：搜对话、命令、解释、参数、输出
- 分类小标签：`全部 / 对话 / 思考 / 命令 / 文件 / 工具 / 协作 / 内部 / 图片与视频 / 出错`，各带当前计数（协作、内部、出错为 0 时不显示）；右侧 `已显示 / 总数 条`
- `展开全部`：一次展开 / 收起当前可见条目
- 分组（每轮一组）：字母徽章 + 标题 + `起止时间 · 命中/本轮 条`（有内部事件时追加 `· 内部事件 N`）+ 用户提问摘要
- 轮内若夹着 Agent 内部循环，会插入一个缩进子阶段：左侧竖线 + `↳ 内部 1 后台任务通知 · 失败 · 时间 · N 条`，其下条目略缩进、卡片底色更淡，和该轮真正的主线区分开
- 每条记录一行：👁 标记按钮 · 编号（A01）· 类型标签 · 摘要 · 耗时 · 展开箭头

![真实轮次与内部循环的层级](docs/screenshots/hierarchy.png)

![单独查看一个内部子阶段](docs/screenshots/hierarchy-sub.png)

**展开一条记录后能看到什么**

| 类型 | 展开内容 |
| --- | --- |
| 用户 | 完整提问；`查看含系统注入的完整提问`（默认折叠，显示字数） |
| 内部 | 虚线卡片：`内部 · 后台任务通知 · 失败` 等标签 + 字数 + 原始通知 / 摘要正文（上下文摘要超 4000 字只预览前 4000 字，复制或原始文件可看全文） |
| 思考 | 完整思考原文（紫边引用块） |
| 答复 / 备注 | 完整正文（Markdown 渲染） |
| 命令 | `退出码 N`（从输出里的 `Exit Code` 解析）· 耗时 · 工作目录；深色「**原命令 · shell 记录**」块；`展开解释`（自动生成这一步在做什么）；`执行输出`（字数 + Markdown 渲染）；输出里提到的本地图片显示缩略图 |
| 工具 / 文件 / 协作 / 图片 | 同上结构：参数块 + 解释 + 输出；图片（标签「看图」）显示缩略图 + 文件名，点击放大预览；视频路径（标签「视频」）显示路径（暂不内嵌播放） |

每条底部：`查看记录字段`（该条的结构化 JSON：编号、组、时间、耗时、参数元信息）· `复制`（复制原文 / 命令+输出）· `A01 ↗`（锚点链接，可直接发给别人定位到这一条）。

**放大预览**：点右上「轨迹取样」缩略图或任何图片缩略图 → 全屏预览：滚轮缩放、拖拽移动、双击 1:1 / 适应、`保存 PNG`、`Esc` 关闭。

**逐条译文**：展开一条思考 / 回复 / 命令输出后，正文上方有一组 `EN | 中文` 两段按钮（EN 界面下中文原文显示 `中文 | EN`），旁边写着 `思考过程 · 译文` / `回复 · 译文` / `执行输出 · 译文`：

- 默认选中 `EN`（原文）；点 `中文` **只翻译这一条**，译好后正文上方标注翻译源（`Google 翻译 · 自动翻译` 或 `LLM · 自动翻译`），点 `EN` 随时切回原文
- **逐条独立**：译了 A 条不影响 B 条；收起再展开仍保持该条的选择；不会自动翻译列表里未展开的条目
- 已是目标语言的文本（中文思考等）不显示译文按钮，也不发请求；纯代码块 / 太短的文本同样不触发
- 翻译只发这一条的正文文本；代码块不送翻译，行内代码与 URL 用占位符保护，译文仍保留 Markdown 格式；失败时显示原因与 `重试`
- 译文缓存在内存与 `~/.think-replay/translate-cache.json`，二次查看即时显示；离线导出 HTML 不含翻译（始终是原文）

![逐条译文](docs/screenshots/translate.png)

## 逐条译文怎么工作

不是调浏览器翻译插件，也不需要 API Key（默认走 Google 翻译的免密钥 `gtx` 端点）：

```
用户点某一条的「中文」按钮（只翻这一条）
        │  POST /api/translate { text, to }
        ▼
src/translate/translate.mjs
  1. needsTranslation()：判断是否确实不是目标语言（中文原文不送翻译）
  2. splitByFences() / protectInline()：围栏代码块跳过，行内代码与 URL 换成占位符
  3. 按 3500 字分块 → 翻译源
       · google：translate.googleapis.com（直连，失败自动试 127.0.0.1:7890 代理）
       · llm   ：任意 OpenAI 兼容 /chat/completions（本机 Ollama / vLLM / 自有 API）
  4. 回填占位符 → 与原 Markdown 合并
  5. 本地缓存（内存 + ~/.think-replay/translate-cache.json）
        │
        ▼
前端把译文按 Markdown 渲染到当前条目；原文仍留在「原文」页签里
```

**换成自己的 LLM / 关闭外部翻译**：

```bash
# 例：用本机 OpenAI 兼容接口（如 Ollama / vLLM / LM Studio）
THINK_REPLAY_TRANSLATE_PROVIDER=llm \
THINK_REPLAY_LLM_BASE_URL=http://127.0.0.1:11434/v1 \
THINK_REPLAY_LLM_MODEL=qwen2.5:7b \
node bin/think-replay.js serve

# 或完全关闭译文（按钮仍在，点击会显示已停用）
THINK_REPLAY_TRANSLATE_PROVIDER=off node bin/think-replay.js serve
```

国内网络直连 Google 不通时无需手动配代理：直连失败后会自动尝试本机 `http://127.0.0.1:7890`（Clash 默认端口），成功后本次进程记住该通道；代理地址不同就用 `THINK_REPLAY_TRANSLATE_PROXY=http://127.0.0.1:端口` 指定。

**标记与隐藏**：点行首眼睛 = 标记（适合分享前藏敏感条目）；打开顶栏 `隐藏已标记` 后，被标记的条目不再显示。

![技术对照](docs/screenshots/tech.png)

## 数据从哪来

WorkBuddy 把每个会话追加写到一个 JSONL 文件：

```
~/.workbuddy/projects/<工作区转义名>/<会话id>.jsonl      每行一条 JSON 记录
```

### WorkBuddy 与 WorkBuddy AI

两个产品的 JSONL 记录格式一致，共用 `createWorkbuddyAdapter()` 工厂，只换 id / 名称 / 根目录：

| 适配器 id | 显示名 | 会话目录 |
| --- | --- | --- |
| `workbuddy` | WorkBuddy | `~/.workbuddy/projects/**/*.jsonl` |
| `workbuddy-ai` | WorkBuddy AI | `~/.workbuddy-ai/projects/**/*.jsonl` |

会话 id 分别带 `workbuddy:` / `workbuddy-ai:` 前缀，互不冲突。字段映射（→ 十种记录类型）：

| 原生记录 | 归一事件 | 执行记录里的类型 |
| --- | --- | --- |
| `message` / `role=user`，含 `<user_query>` 或裸文本 | `user` | **用户**（`<user_query>` 取正文；`<system-reminder>` 折叠成「系统注入」） |
| `message` / `role=user`，是 `<task-notification>` / `<cb_summary>` | `internal`（`subtype: 'task' \| 'summary'`） | **内部**（不算新用户轮，归入当前轮；前端按内部事件在目录与列表里做缩进子阶段） |
| `reasoning` 的 `rawContent[].reasoning_text` | `thinking` | **思考** |
| `function_call`（`name`、`arguments`、`callId`） | `tool_call` | 按工具归类：Bash 等 → **命令**；Read / Write / Edit / Glob / Grep 等 → **文件**；Agent / Task 系列 → **协作**；ViewImage 或图片路径 → **看图 / 视频**（图片与视频）；其余 → **工具** |
| `function_call_result`（`output.text`、`status`） | `tool_result` | 按 `callId` 配回上一条，成为它的**执行输出**；`status` 非成功或输出里的 `Exit Code` 非 0 → 计入 **出错** |
| `message` / `role=assistant` 的 `output_text` | `assistant_text` | **答复** |
| `ai-title` | （仅取标题） | 会话标题 |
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
              │                         轮次 / 工具配对 / 回放轴 / 统计都在这层（与平台无关）
              ▼
src/server/server.mjs  ──►  /api/sessions · /api/trace/:id · /api/watch/:id (SSE)
                            /api/media/:id?path=（记录内图片预览）· /api/export/:id（单文件离线 HTML）
                            /api/bundle/:id（原始文件包 zip）· /api/raw/:id（原始 JSONL）
                            /api/translate（POST：按需翻译单条文本）
              │
              ▼
src/web/  （index.html + styles.css + app.js，纯静态、无构建、无外链资源）
```

```
bin/
  think-replay.js  启动器（CommonJS，兼容老 node）：挑一个 ≥ 18 的 node 去跑 think-replay.mjs
  think-replay.mjs CLI 本体：serve / list / export / adapters / test
src/
  core/
    build.mjs      统一 Trace 模型：轮次切分、工具配对、回放轴压缩、统计   ← 唯一的数据契约
    text.mjs       拆分 <user_query> / 折叠系统注入、截断工具
  adapters/
    index.mjs      适配器注册表（registerAdapter / getAdapter / listAdapters）
    workbuddy.mjs  WorkBuddy 系列适配器工厂 → workbuddy + workbuddy-ai 两个实例（内置，已实测）
  translate/
    translate.mjs  逐条译文：语言判断 / 代码保护 / Google 与 LLM 双翻译源 / 代理兜底 / 本地缓存
  server/
    server.mjs     本地 HTTP 服务 + SSE 实时跟随 + 记录内图片白名单 + 原始文件下载 + /api/translate
    export.mjs     离线单文件 HTML：内联 CSS / JS / Trace 数据
  web/
    index.html · styles.css · app.js    执行记录页（本文件的界面）
test/
  trace.test.mjs   node:test（core + WorkBuddy / WorkBuddy AI adapter，合成 fixture）
examples/
  demo/            合成演示会话（WorkBuddy 2 个 + WorkBuddy AI 1 个，供无数据时试用 / 截图）
```

**安全细节**：`/api/media` 只允许读取「这条会话的工具参数或输出里出现过的路径」，其它一律 403；服务只绑定 `127.0.0.1`。`/api/bundle` 的 zip 内只带 `session.jsonl` + 上述白名单里仍存在、≤12MB 的图片（最多 40 张）。

### 统一模型（Trace）

```js
Session { id, title, source, model, cwd, startedAt, endedAt, durationMs, playbackMs, counts }
Turn    { index, user, counts, durationMs, rel, dur, steps[] }
Step    { index, n, turnIndex, kind: 'thinking' | 'tool' | 'reply' | 'note' | 'internal',
          internalKind: '' | 'task' | 'summary' | 'other',   // 仅 internal
          at, endedAt, durationMs,           // 真实时间
          rel, dur,                          // 回放轴（供摘要 / 顺序用）
          text, chars,                       // 思考 / 回复 / 备注 正文
          tool: { callId, name, args, argsText, argsChars,
                  resultText, resultChars, status: 'running' | 'ok' | 'error',
                  ok, durationMs } }
```

`Trace.steps` 是轻量摘要；`Trace.turns[].steps` 是带全文的完整步骤。界面把 `turns[].user` 与 `steps` 混排成执行记录条目（A01…）。

## 新增一个 Agent 适配器

内置适配器：**WorkBuddy**（`workbuddy`）与 **WorkBuddy AI**（`workbuddy-ai`）。Claude Code、Codex、OpenCode 等欢迎按同样的契约加，见 **[docs/adapters.md](docs/adapters.md)**（接口说明、最小模板、常见 Agent 记录对照与坑）。

要点：新建 `src/adapters/<agent>.mjs`，导出符合契约的对象，在 `src/adapters/index.mjs` 末尾 `registerAdapter(...)` 一行即可 —— core、server、界面全都不用改。

接入后首页「Agent」侧栏、筛选、记录页徽标、实时跟随、导出功能都会自动多出这个 Agent。

## 开发 / 测试

```bash
npm test        # 内部是 node --test：core + 两个内置 adapter 的单元测试（合成 fixture）
```

- 测试不依赖网络；`test/fixtures/` 与 `examples/demo/` 全部是合成数据，不含真实会话。
- 仅使用 Node 内置模块（`node:http` / `node:fs` / `node:path` / `node:url` / `node:test`），没有 `node_modules` 需要安装。
- 单测 11/11（含翻译语言判断、代码块/行内代码保护、`<task-notification>` / `<cb_summary>` 识别与 internal 事件不增轮次）；层级端到端 23/23（`examples/demo` 合成数据：真实 4 轮 vs 内部 1 次、缩进子项、单独看内部阶段、内部卡片、`内部` 分类过滤、记录范围同步）；逐条译文端到端 24/24（`examples/demo` 合成数据：API 校验、EN/中文按钮与「思考过程 · 译文」标注、原文回切、缓存命中、条目间状态独立、中文不误翻、命令输出标注「执行输出 · 译文」并独立翻译、EN 界面中文条目译成英文）
- 界面用真实 WorkBuddy / WorkBuddy AI 会话做过端到端验证（Playwright + 本机 Edge headless，76 项检查）：首页 Agent 侧栏（全部 / WorkBuddy / WorkBuddy AI 过滤与计数）、记录页、展开/收起、分类（含协作）、搜索、只看某轮、标记与隐藏已标记、技术对照、文件视图、轨迹/图片放大预览、看图条目 `/api/media` 200、命令退出码、中英切换、A±、导出 JSON / Markdown、原始文件包 zip 完整性、锚点定位、2836 步的超大会话（含嵌套内部阶段，默认只渲染前 400 条 + 「显示更多」）、离线单文件在新窗口可展开、WorkBuddy AI 会话（710 步）可正常打开。
- 文档里的截图由 `examples/demo/` 的合成数据生成（`Demo-Model-1`），可复现。

![大记录](docs/screenshots/big.png)

## 隐私

- 只读本机会话文件；HTTP 服务只绑定 `127.0.0.1`
- 页面不引入任何外部资源（无 CDN、无统计、无外链字体）
- 默认不发起外部请求；只有你在某一条上点「中文」译文按钮时，才把这一条的正文发给翻译源（默认 Google 翻译，可 `THINK_REPLAY_TRANSLATE_PROVIDER=llm` 换成本机 LLM / `off` 关闭）；译文缓存保存在本机 `~/.think-replay/`
- 「原始文件包」是本地打包的 zip（原始 JSONL + 记录引用的图片）；「导出 JSON」「离线 HTML」「轨迹 PNG」都是本地生成的文件
- 轨迹缩略图是根据记录生成的折线图，不是录屏、也不是视频
- 仓库里的示例数据与截图均为合成内容，不含任何真实用户会话

## 和「笔迹实验室」的对应关系

| 笔迹实验室 · 执行记录 | 本工具（通用 Agent 记录） |
| --- | --- |
| 视频、鼠标轨迹、画面像素 | Agent 的会话记录：思考、命令、工具参数与输出；轨迹图 = 按步骤生成的折线总览（Canvas） |
| 分组 A / S（两个任务） | 分组 A / B / C…（每一轮对话一组） |
| 类型：用户 / 进展 / 命令 / 视频 / 图片 / 协作 | 用户 / 答复 / 思考 / 命令 / 文件 / 工具 / 图片 / 备注 |
| 原命令深色块、展开解释、执行输出 | 相同（深色「原命令 · shell 记录」+ 自动解释 + Markdown 输出，命令带 `退出码 N`） |
| 说明语言 EN / 中文、隐藏已标记、记录范围、导出 JSON、原始文件包 | 相同（说明语言只切界面说明，不翻译记录正文；原始文件包 = zip：原始 JSONL + 引用图片） |
| 类型：命令 / 视频 / 图片 / 协作 / 答复 | 命令 / 视频 / 看图 / 协作 / 答复，另有 用户 / 思考 / 文件 / 工具 / 备注 |
| 视频 / 图片点击放大预览 | 轨迹图与记录内图片都可点开放大（滚轮、拖拽、保存 PNG） |
| 执行输出 · 译文切换（`EN | 中文` 按钮 +「执行输出 · 译文」标注） | 思考 / 回复 / 命令输出展开后都有 `EN | 中文` 两段按钮（旁边写「思考过程 · 译文」「执行输出 · 译文」），逐条独立翻译，原文随时可回 |
| 预算、页码等专用统计 | 无对应；已知缺项在「查看来源与缺项」里逐条写明（无录屏、无鼠标轨迹、无翻译、系统注入只留预览等） |

## 路线图

- [ ] Claude Code / Codex / OpenCode 适配器（OpenCode 本机暂无会话，待有记录后接）
- [ ] 文件与校验值：真实 SHA-256（对仍存在的小文件）
- [ ] 视频 / 帧序列类记录的预览（现在只显示路径）
- [ ] 离线导出时内嵌已缓存译文；更多翻译源（Bing / DeepL / 本机模型）与术语表
- [ ] 深色主题、更多快捷键

## License

[MIT](LICENSE)
