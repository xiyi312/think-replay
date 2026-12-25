# 架构、数据契约与内部机制

面向想把 think-replay 接到别的 Agent、或者想排查内部行为细节的开发者。日常使用只需要看 [README](../README.md)。

## 1. 整体结构

```
本机 JSONL 文件 或 浏览器拖入的 .jsonl 文本
  (~/.workbuddy/projects/**, ~/.workbuddy-ai/projects/**, examples/demo/workbuddy)
              │  adapter.listSessions() / readSession() / parseText()
              ▼
src/adapters/*.mjs  ──►  RawEvent[]（归一事件，适配器唯一需要输出的契约）
              │
              ▼
src/core/build.mjs   buildTrace()  ──►  Trace { session, turns[], steps[], ... }
              │                         轮次切分、工具调用配对、回放轴压缩、统计（与平台无关）
              ▼
src/server/server.mjs  ──►  HTTP / SSE API（只绑 127.0.0.1）
              │
              ▼
src/web/  （index.html + styles.css + app.js，原生 JS，无构建、零外链资源）
```

运行时只使用 Node 内置模块（`node:http` / `node:fs` / `node:crypto` / `node:test` 等），没有 `node_modules` 需要安装，也不需要打包前端。

```
bin/
  think-replay.js  启动器（CommonJS，兼容 Node 10 语法）：自动找 >=18 的 node 去跑 think-replay.mjs
  think-replay.mjs CLI 本体：serve / list / export / adapters
src/
  core/
    build.mjs      统一 Trace 模型：轮次切分、工具配对、回放轴、统计与摘要基础数据
    text.mjs       拆分 <user_query> / 折叠系统注入、截断与文本工具
    redact.mjs     常见密钥正则打码（redactSecrets / redactTrace，纯本地正则）
  adapters/
    index.mjs      适配器注册表 + 内置 workbuddy / workbuddy-ai + 隐藏 demo
    workbuddy.mjs  WorkBuddy 系列适配器工厂 createWorkbuddyAdapter（产出 workbuddy / workbuddy-ai / demo，并提供 parseText）
  translate/
    translate.mjs  译文：语言判断 / 代码块与行内保护 / Edge 批量 + Google + LLM / 冷却熔断 / 哈希分文件缓存
  server/
    server.mjs     本地 HTTP + SSE + 图片白名单 + 导入内存缓存 + 打码导出 + 译文接口
    export.mjs     离线单文件 HTML：内联 CSS / JS / Trace + 已缓存译文
  web/
    index.html · styles.css · app.js    首页与执行记录页 SPA（含摘要卡计算与 Diff 渲染）
scripts/
  shoot-docs.mjs   开发辅助：用合成数据自动生成 README 截图（非运行时依赖）
start-think-replay.bat / .command       给非程序员的 Windows / macOS 双击启动脚本
```

## 2. 数据从哪来、字段怎么映射

WorkBuddy 与 WorkBuddy AI 都是每行一条 JSON 的追加式 JSONL：

```
~/.workbuddy/projects/<工作区转义名>/<会话id>.jsonl
~/.workbuddy-ai/projects/<工作区转义名>/<会话id>.jsonl
```

| 适配器 id | 显示名 | 目录 | 是否出现在首页 Agent 栏 |
| --- | --- | --- | --- |
| `workbuddy` | WorkBuddy | `~/.workbuddy/projects`（可用 `THINK_REPLAY_WORKBUDDY_DIR` 覆盖） | 有数据时出现 |
| `workbuddy-ai` | WorkBuddy AI | `~/.workbuddy-ai/projects`（可用 `THINK_REPLAY_WORKBUDDY_AI_DIR` 覆盖） | 有数据时出现 |
| `demo`（`hidden: true`） | 示例对话 | `<仓库>/examples/demo/workbuddy`（`THINK_REPLAY_DEMO_DIR` 可改） | 不出现，供「看示例」直达 |
| `import`（运行时内存） | 导入的日志 | 浏览器上传的 `.jsonl` 文本 | 导入后以卡片形式排在最前 |

内置 WorkBuddy 会话 id 带 `workbuddy:` 前缀，WorkBuddy AI 带 `workbuddy-ai:`，导入会话带 `import:<12位hex>`，互不冲突。

### 原生记录 → RawEvent → 界面条目

| JSONL 原生记录 | `RawEvent.kind` | 界面条目类型 | 处理规则 |
| --- | --- | --- | --- |
| `message` / `role=user`，含 `<user_query>` 或裸文本 | `user` | **提问**（tag 标签「提问 / 用户」） | `<user_query>` 取正文；`<system-reminder>` 等系统注入折叠进 `injected`（默认收起显示预览字数） |
| `message` / `role=user`，正文是 `<task-notification>` 或 `<cb_summary>` | `internal`（`subtype: 'task' \| 'summary'`） | **内部** | **不开启新轮**，归入当前轮；目录与主列表做缩进子阶段 |
| `reasoning` 的 `rawContent[].reasoning_text` | `thinking` | **思考** | 正文进入 `step.text` |
| `function_call`（`name`、`arguments`、`callId`） | `tool_call` | 按工具归类 | Bash / Shell 等 → **命令**；Read / Write / Edit / Glob / Grep 等 → **文件**；Agent / Task 系列 → **协作**；图片 / 视频路径 → **看图 / 视频**；其余 → **工具** |
| `function_call_result`（`output.text`、`status`） | `tool_result` | 输出配对 | 按 `callId` 合回上一条调用的 `tool.resultText`；`status` 非成功或输出中 `Exit Code` 非 0 → 标记 `failed` |
| `message` / `role=assistant` 的 `output_text` | `assistant_text` | **答复** | Markdown 渲染 |
| `ai-title` | （只取标题） | 会话标题 | — |
| `file-history-snapshot` / `context-usage` / `credit-usage` 等 | 忽略 | — | — |

会话 meta 额外派生字段：
- `previewFirst` / `previewLast`：首次真实提问与最后答复的摘要（跳过 `Interrupted by user` 中断提示），首页卡片「问 / 答」两行用
- `searchText`：提问正文与答复拼接的搜索索引（供首页全文搜索，不只是标题）
- `counts.filesChanged` / `counts.failed` / `counts.turns` / `counts.internal`：首页卡片数字 pill 与筛选 / 排序用

### 导入的 `.jsonl`（`POST /api/import`）

- 请求体 JSON `{ name, text }`，body 上限 64MB（前端文件限制 60MB）。
- 调 WorkBuddy 适配器的 `parseText(text)` 解析；有效事件（user / thinking / assistant_text / tool_call）不足 1 条返回 `400 unsupported_format`。
- 用 `buildTrace` 建 Trace，以 `import:` 前缀 id 存入 `createServer()` 闭包里的 `importedSessions: Map`，**最多保留最近 10 份**（先进先出淘汰），服务重启即消失，不写 `~/.workbuddy`。

## 3. 统一数据模型（Trace）

```js
Session { id, title, source, model, cwd, startedAt, endedAt, durationMs, playbackMs, counts }
Turn    { index, user, counts, durationMs, rel, dur, steps[] }
Step    { index, n, turnIndex, kind: 'thinking' | 'tool' | 'reply' | 'note' | 'internal',
          internalKind: '' | 'task' | 'summary' | 'other',   // 仅 internal
          at, endedAt, durationMs,                           // 真实时间戳
          rel, dur,                                          // 回放轴（去掉长时间空闲，供节奏与顺序参考）
          text, chars,                                       // 思考 / 回复 / 备注 正文
          tool: { callId, name, args, argsText, argsChars,
                  resultText, resultChars, status: 'running' | 'ok' | 'error',
                  ok, durationMs } }
```

`Trace.steps` 是轻量摘要；`Trace.turns[].steps` 带全文。前端在 `buildModel` 中把 `turns[].user` 与各轮 steps 按发生顺序混排成执行记录条目（`key` 为 `A01`…），并计算分组、内部子阶段与摘要数据。

适配器开发接口契约见 **[docs/adapters.md](adapters.md)**。接新 Agent 时如果平台把「后台任务通知 / 上下文压缩摘要」也记成 `role=user`，务必在 adapter 里识别成 `internal` 而不是 `user`，否则会虚增用户轮次。

## 4. 摘要卡、报错恢复与「只看重点」的判定（前端 `computeDigest`）

- **报错恢复 `recovery`**（从后往前扫描条目）：
  - 某条失败执行（命令 / 文件 / 工具 / 协作）后面只要还有**任意一次成功的执行**，或**同名工具后面成功过**（`laterToolOk`），判为 `recovered`（界面绿标 `已跑通`）；否则判为 `stuck`（红标 `需留意`）。
  - 摘要卡结论优先级：进行中 → 无最终答复 → 有 `stuck`（提示需留意，`stuck` 项在报错列表排最前）→ 有 `recovered` 但全跑通（绿色安心文案「中途出现过 N 次报错，但后面都跑通了」）→ 无报错顺利完成。
  - 数字卡「未解决报错」只计 `stuck` 数量；全跑通时显示 `0` 与 `总报错数→0`。
- **改过文件 `files`**：只统计 Edit / Write 等写入修改类工具（不含 Read / Glob / Grep），按路径聚合 `firstKey` / `lastKey` / 次数。
- **「只看重点」`keyKeys` 包含**：全部真实用户提问 + 全部报错条目 + 每个改过文件的第一次与最后一次修改 + 最后一次答复（若没有答复则取最后一条）。列表上的 `只看重点` chip 与摘要卡按钮共用这一集合。
- **摘要默认展开/收起**：`digestExpandedHtml()` 首次渲染时写 `localStorage['think-replay.digestEverShown'] = '1'`；之后会话默认 `state.digestOpen` 为 `false`（渲染 `#digest-bar` 细横条）。手动展开/收起只改当前内存态 `state.digestOpen`，切会话/刷新恢复默认。
- **Diff 展示**：Edit 用 `old_string` 与 `new_string` 做行级 LCS Diff（连续未变行超过阈值时折叠成省略块，保留上下文行）；Write 展示 `content` 全文绿色块；原始参数 JSON 放在 `<details class="raw-details">` 默认折叠。Read 文件内容走 `<pre class="code-out">` 原样展示且 `trEligible` 对 `kind === 'file'` 恒为 `false`（不机翻文件内容）。

## 5. 译文与缓存内部机制

### 翻译源计划 `providerPlan()`

- 环境变量 `THINK_REPLAY_TRANSLATE_PROVIDER`：
  - 未设或 `auto`：`['edge', 'google', ...（配置了 THINK_REPLAY_LLM_BASE_URL 时追加 'llm'）]`
  - 显式 `edge` / `google` / `llm` / `off`：只返回对应单一源或 `[]` —— **显式指定时不偷换别家**（保护隐私）；`llm` 未配 `LLM_BASE_URL` 时也不可用。
- 单次请求计划跳过冷却中的源；**若所有源都在冷却中，仍照常尝试**，绝不把服务卡死。

### 三个翻译源

| 源 | 端点 | 说明 |
| --- | --- | --- |
| `edge` | `POST https://edge.microsoft.com/translate/translatetext?from=&to=zh-Hans&isEnterpriseClient=false` | 免密钥；接收字符串数组实现一次批量翻多段（`translateBatch` 跨条目合并为数组）；译文按 `Microsoft Translator` 规则回填 |
| `google` | `https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl=auto&tl=...` | 免密钥 `gtx` 表单接口 |
| `llm` | `POST <THINK_REPLAY_LLM_BASE_URL>/chat/completions` | OpenAI 兼容接口（模型 `THINK_REPLAY_LLM_MODEL`，Key 取 `THINK_REPLAY_LLM_API_KEY` 或 `OPENAI_API_KEY`） |

### 防串码保护

1. `needsTranslation(text, to)`：已是目标语言的不送翻译（中文原文默认不送 `zh-CN`，短文本 / 纯代码不送）。
2. `splitByFences()`：围栏代码块（```` ``` ```` / `~~~`）原样保留不送外网。
3. `protectInline()`：行内代码 `` `…` `` 与 `http(s)://` URL 替换为 `⟦n⟧` 占位符，译完 `restoreInline()` 回填并校验全部占位符都在（丢失则判失败抛 `placeholder lost`，不把残缺译文当成功结果）。

### 网络与熔断

- `postBody` 路由顺序：默认先直连 `direct`；失败再试 `THINK_REPLAY_TRANSLATE_PROXY`（若设）与默认 `http://127.0.0.1:7890`。`THINK_REPLAY_TRANSLATE_PROXY=off` 关闭一切代理兜底。成功的通道记在模块级 `preferredRoute` 供后续优先使用。
- `noteFailure`：超时 / 429 / 5xx / 网络连接失败会把该源写入 `cooldown[provider] = Date.now() + 25000`（**25 秒冷却**）。冷却期间 `auto` 直接跳过它走下一个源（例如 Edge 冷却时直接走 Google）。
- `inflight: Map<hash, Promise>`：同一 `(to, text)` 的并发翻译共享同一个 Promise，不会重复发请求。
- 单条文本上限 `MAX_TEXT = 60000` 字符。

### 持久化缓存与批量

- 键：`hash = sha256(to + '\n' + text)`（hex）。
- 磁盘路径：`~/.think-replay/translate-cache/<hash前2位>/<hash>.json`，内容 `{ t: 译文, p: provider, a: 时间戳 }`。
- 目录覆盖优先级：`THINK_REPLAY_TRANSLATE_CACHE_DIR` > `THINK_REPLAY_TRANSLATE_CACHE`（非 `.json` 路径直接当目录；`.json` 结尾旧变量则放同级 `translate-cache-store/`）。`THINK_REPLAY_TRANSLATE_CACHE=off` 关闭磁盘读写（内存缓存仍生效）。
- 容量策略：内存 LRU 上限 2000 条；磁盘单文件分桶存取避免整文件重写，累计写满一定量或定期触发修剪（磁盘总文件数封顶约 3 万）。旧的 `~/.think-replay/translate-cache.json` 整文件缓存在首次 `loadCache` 时自动拆分迁移，并把旧文件改名为 `.migrated` 保留不删。

### 前端预翻译与离线内嵌

- 顶栏「预翻译」默认开启（`localStorage['think-replay.preTr']` 记偏好；`OFFLINE` 离线文件里强制关闭后台预翻译）。
- 候选范围：仅 `kind` 为 `thinking` / `reply` / `user` 且需要翻译的条目；命令输出不预翻（手动点时才翻）。
- 调度优先级：手动点击（`foregroundTrActive` 计数 > 0 时后台暂停，每 900ms 重试）> 屏幕可见区（前后各 0.25 屏余量）> 当前 `scope` 选中轮 > 其余；每批 6 条发 `/api/translate/batch`，批间间隔 300ms；`document.hidden`（标签页在后台）时暂停；`error` 状态不自动后台重试（避免死循环打接口），由用户手动点重试。返回 503 自动关掉预翻译开关并写 `preTr=0`。
- 手动 `ensureTr` 会先尝试浏览器内置 `Translator` API（本机离线模型，可用则不外传），不可用再回退服务端 `/api/translate/batch`。
- **离线导出内嵌**：`renderOfflineHtml` 通过 `lookupCachedTranslations` **纯本地查表**收集候选文本在 `zh-CN` 与 `en` 两个方向命中的已缓存译文，嵌入 `window.__TR_OFFLINE__`（形态 `{ [to]: { [原文]: { text, provider } } }`）。离线文件里 `trEligible` 只对命中内嵌译文的条目显示 `EN | 中文` 切换按钮，点击 `ensureTr` 直接从 `window.__TR_OFFLINE__` 同步返回 `status:'done'` 的缓存项，零网络。

## 6. HTTP 接口一览

| 方法 | 路由 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查 |
| GET | `/api/adapters` | 已注册适配器及可用性 |
| GET | `/api/sessions` | 会话列表（含内存导入的日志，带 `previewFirst` / `previewLast` / `searchText` / `counts`） |
| GET | `/api/demo/sessions` | 内置合成示例会话列表（供「看示例」） |
| GET | `/api/trace/:id` | 单个会话完整 Trace |
| GET | `/api/watch/:id` | SSE 实时跟随会话文件变更（导入内存会话无文件可监听） |
| GET | `/api/media/:id?path=…` | 记录内图片预览（白名单校验） |
| GET | `/api/export/:id` | 离线单文件 HTML（**默认打码**，`?raw=1` 关闭打码；内嵌已缓存译文；不含图片） |
| GET | `/api/export-json/:id` | Trace JSON 下载（**默认打码**，`?raw=1` 关闭） |
| GET | `/api/bundle/:id` | 原始文件包 zip（**不打码**：`session.jsonl` + 白名单内图片） |
| GET | `/api/raw/:id` | 原始 JSONL 下载（**不打码**） |
| POST | `/api/import` | `{ name, text }` 导入 `.jsonl` 到内存 |
| POST | `/api/translate` | `{ text, to }` 单条译文 |
| POST | `/api/translate/batch` | `{ texts, to }` 批量译文（返回 `{ ok, results, attempts? }`，`results[i]` 带 `text/provider/cached` 或 `error`） |

## 7. 安全与打码实现（`src/core/redact.mjs`）

- `redactTrace` 用 `JSON.parse(JSON.stringify(trace, replacer))` 深拷贝打码，不修改内存中的原 Trace，屏幕展示保持原文。服务端导出接口在 `?raw=1` 缺省时调用它，并通过响应头 `X-Redacted-Count` 告诉前端打码了几处（前端弹 toast「已导出，并自动打码 N 处疑似密钥」）。
- 打码标记统一为 `***REDACTED***`；高置信正则规则：
  1. GitHub token：`ghp_ / gho_ / ghs_ / ghr_ / ghu_`（≥16 位后缀）与 `github_pat_`（≥20 位）
  2. `sk-` 开头的 OpenAI / Anthropic 风格长密钥（≥20 位）
  3. AWS Access Key ID `AKIA[0-9A-Z]{16}`
  4. Slack `xox[baprs]-` token
  5. JWT：`eyJ…` 三段点分形式
  6. `Bearer <≥18 位 token>`（保留 `Bearer ` 前缀）
  7. 引号键值对：`api_key` / `apikey` / `access_token` / `auth_token` / `refresh_token` / `client_secret` / `password` / `passwd` 等键名后接 ≥10 位值（保留引号）
  8. `.env` / shell 赋值：`API_KEY` / `TOKEN` / `PASSWORD` / `SECRET` 等变量名 `=值`（≥12 位无空格）
- **防打码前缓存泄漏**：离线导出在 `redactTrace` **之后**才执行 `renderOfflineHtml` 查译文缓存；缓存键是 `sha256(to + '\n' + 文本)`，原文一旦因打码改变，哈希随之改变，打码前缓存的译文自然不命中，不会把含明文密钥的译文混进导出文件（已有单元测试覆盖）。
- 前端 Markdown 导出（`exportMd`）使用同规则的前端 `clientRedactText` 打码。
- CLI `think-replay export` 在本地直接调用 `renderOfflineHtml(trace)`，**不经过 `redactTrace`**（定位为本地留档直出）。

其他防护：
- `/api/media/:id` 只放行「这条会话的工具参数或输出文本里真实出现过的路径」，其它一律 403，防目录穿越读任意文件。
- `/api/bundle/:id` zip 内只打包白名单中仍存在、单张 ≤12MB 的图片（最多 40 张）加 `session.jsonl`。
- 服务默认 `host = '127.0.0.1'`；若手动 `--host 0.0.0.0` 暴露到局域网/公网，由于工具没有登录鉴权，任何人都能读取会话并调用翻译接口——切勿在不可信网络开放。
