# 思考回放 · think-replay

> 把一次 AI Agent 会话，摊成一份可以逐条核对的「执行记录」。

[![Node.js ≥ 18](https://img.shields.io/badge/Node.js-%E2%89%A518-3c873a)](https://nodejs.org/)
[![Dependencies 0](https://img.shields.io/badge/dependencies-0-brightgreen)](package.json)
[![License MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

界面与信息层次参考「笔迹实验室 · 执行记录」（浅色卡片 + 蓝色主色）。读的是本机 Agent 的会话记录：**用户提问、思考、答复、命令、文件操作、工具、图片、内部续跑通知**，按发生顺序编号（A01、A02…），每一条都能展开看原文。

![执行记录页](docs/screenshots/record.png)

- **本地优先、零依赖**：只监听 `127.0.0.1`，页面不加载任何 CDN / 统计 / 外链字体，运行时只用 Node 内置模块。注意：**顶栏「预翻译」默认开启**，会提前把外文思考 / 回复 / 提问发给免费翻译接口存本机缓存；不需要的话顶栏一键关掉，或 `THINK_REPLAY_TRANSLATE_PROVIDER=off` 启动（详见[隐私](#隐私)）
- **先看结论，再看细节**：「30 秒看懂」摘要卡第一次打开会话时完整展示，之后默认收起成一行细横条（结论 + 轮次 / 文件 / 未解决报错数 + `最后答复 →`），点「展开摘要」随时再看；点左侧目录只定位到记录区，不再弹回页首
- **报错区分「已跑通」与「需留意」**：中途失败但后面修好了的，摘要给绿色安心结论（`完成（中途 N 次报错已跑通）`），条目挂绿色 `已跑通` 标签；真正没跑通才标 `需留意` 并优先展示
- **可插拔多 Agent**：核心只认统一的 Trace 模型；接一个新 Agent 只写一个 adapter，core 与界面一行不改。内置 **WorkBuddy** 与 **WorkBuddy AI** 两个适配器，另有一个隐藏的合成示例适配器 `demo`（首页点「看示例」直达，不混进你的会话列表）；OpenCode、Claude Code 等可按契约接入
- **真实提问 vs Agent 内部循环**：左侧目录只按你真正发的提问分轮；`<task-notification>` 后台任务通知、`<cb_summary>` 上下文摘要触发的自动续跑缩进挂在所属轮次下（`↳ 内部 1 后台任务通知 · 失败`），不算新一轮
- **文件改动直接看 Diff**：Edit 按行做 LCS Diff（红删绿增、自动折叠未变行），Write 展示写入内容，原始参数 JSON 折叠在 `查看原始参数 JSON` 里；左侧「文件改动」页把改过的文件聚在一起逐次展示，点编号跳到对应条目；Read 文件内容原样代码块展示、**不做机翻**
- **译文好用也不抢原文**：英文思考 / 回复 / 提问 / 命令输出展开后有 `EN | 中文` 两段按钮 + `思考过程 · 译文` / `执行输出 · 译文` 标签，逐条独立、原文随时切回；默认优先微软 Edge 免密钥通道（失败冷却 25s 自动换 Google），后台预翻译只悄悄填缓存、不改屏幕原文
- **首页好找、会话好带走**：左侧 Agent 侧栏（默认全部）+ 卡片「问 / 答」两行预览 + 正文级搜索 + 筛选（全部 / 进行中 / 有报错 / 改过文件）与排序；支持「导入日志」或直接拖入 `.jsonl`；导出单文件离线网页 / JSON / Markdown 默认自动打码常见密钥

## 目录

- [30 秒上手](#30-秒上手)
- [界面怎么读](#界面怎么读)
- [30 秒看懂：摘要卡与「只看重点」](#30-秒看懂摘要卡与只看重点)
- [译文与后台预翻译怎么工作](#译文与后台预翻译怎么工作)
- [导入别人的日志（.jsonl）](#导入别人的日志jsonl)
- [数据从哪来](#数据从哪来)
- [架构](#架构)
- [新增一个 Agent 适配器](#新增一个-agent-适配器)
- [开发 / 测试](#开发--测试)
- [隐私与分享前必读](#隐私与分享前必读)
- [和「笔迹实验室」的对应关系](#和笔迹实验室的对应关系)
- [路线图](#路线图)

## 30 秒上手

要求：Node.js ≥ 18，**零依赖**。

> 启动器 `bin/think-replay.js` 是兼容老版本的 CommonJS：就算你终端里的 `node` 偏旧（比如 v10），它也会自动在本机找一个 ≥ 18 的 node 来跑；找不到才会报错提示。也可以用环境变量 `THINK_REPLAY_NODE` 指定要用的 node。

```bash
git clone https://github.com/xiyi312/think-replay.git
cd think-replay
node bin/think-replay.js serve          # 默认 http://127.0.0.1:5177（被占用则自动顺延），并自动打开浏览器
# 或 npm start
```

打开页面即可：历史会话与进行中的会话都会列出来（默认读 `~/.workbuddy/projects/**/*.jsonl` 与 `~/.workbuddy-ai/projects/**/*.jsonl`）；进行中的会话会**实时跟随**（SSE 监听文件变化，自动同步）。

**没装 WorkBuddy / 想先看界面？** 最省事的方式：直接启动后点首页搜索框右侧的 **「看示例」** 按钮（或空列表里的 `先看一个示例对话 →`），它会打开仓库自带 `examples/demo/` 里的合成会话（`Demo-Model-1`，不含任何真实数据），不需要配任何环境变量。

想在首页列表里同时看到 WorkBuddy 与 WorkBuddy AI 的全部 3 个合成会话，也可以用环境变量指定目录启动：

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

![首页](docs/screenshots/home.png)

首页能做什么：

- **按 Agent 筛选**：左侧「Agent」侧栏列出本机有数据的 Agent（全部 / WorkBuddy / WorkBuddy AI…，带会话数），默认「全部」；卡片上标明来源 Agent、模型、用时
- **看摘要再点进去**：每张卡片直接显示 `问`（首次真实提问）、`答`（最后一次答复）两行预览，以及轮次、改过文件数、报错数（绿=无报错，红=有报错）、内部续跑次数
- **搜索与筛选**：搜索框搜的不只是标题，还包括提问和答复正文；筛选 chip `全部 / 进行中 / 有报错 / 改过文件`，排序支持 `最近更新 / 报错最多 / 改动最多 / 用时最长`
- **导入别人的日志**：点「导入日志」选 `.jsonl`，或直接把 `.jsonl` 文件拖进浏览器窗口（见[导入别人的日志](#导入别人的日志jsonl)）

| 命令 | 说明 |
| --- | --- |
| `think-replay serve [--port 5177] [--host 127.0.0.1] [--no-open]` | 启动本地服务（默认命令） |
| `think-replay list [--json]` | 列出本机所有 Agent 会话 |
| `think-replay export <id \| id 片段 \| 标题片段> [--out 文件.html]` | 导出单文件离线 HTML（**CLI 直导原文、不打码**，发别人请用网页里的「导出网页」） |
| `think-replay adapters` | 查看已注册的适配器 |
| `npm test` | 运行 `node --test` 单元测试 |

| 环境变量 | 默认 | 说明 |
| --- | --- | --- |
| `THINK_REPLAY_WORKBUDDY_DIR` | `~/.workbuddy/projects` | WorkBuddy 会话目录 |
| `THINK_REPLAY_WORKBUDDY_AI_DIR` | `~/.workbuddy-ai/projects` | WorkBuddy AI 会话目录（记录格式与 WorkBuddy 相同） |
| `THINK_REPLAY_DEMO_DIR` | `<仓库>/examples/demo/workbuddy` | 首页「看示例」读取的内置示例目录 |
| `THINK_REPLAY_NODE` | 自动探测 | 启动器使用哪个 node（需 ≥ 18） |
| `THINK_REPLAY_TRANSLATE_PROVIDER` | `auto` | 翻译源策略：`auto`（`edge → google`，设了 `LLM_BASE_URL` 再追加 `llm`）/ `edge` / `google` / `llm` / `off`（关在线源，**已缓存译文仍可用**）。显式指定单一源时失败不偷换别家 |
| `THINK_REPLAY_LLM_BASE_URL` | — | OpenAI 兼容接口地址，如本机 `http://127.0.0.1:11434/v1` |
| `THINK_REPLAY_LLM_MODEL` | `gpt-4o-mini` | 走 `llm` 时的模型名 |
| `THINK_REPLAY_LLM_API_KEY` | 空（或 `OPENAI_API_KEY`） | 走 `llm` 时的 Key；本机接口可留空 |
| `THINK_REPLAY_TRANSLATE_PROXY` | 直连失败后自动试 `http://127.0.0.1:7890` | 访问翻译接口的 HTTP 代理；填 `off` 关闭代理兜底，填 `http://127.0.0.1:端口` 指定 |
| `THINK_REPLAY_TRANSLATE_CACHE_DIR` | `~/.think-replay/translate-cache` | 译文缓存目录（按哈希分桶存小文件）；也可用 `THINK_REPLAY_TRANSLATE_CACHE` 指定目录或填 `off` 关闭磁盘缓存 |

## 界面怎么读

![展开命令与执行解释](docs/screenshots/command.png)

**顶栏**（所有控件收在一行胶囊与分组里，`A− / A+` 在同一胶囊中；窄屏按整块干净换行，不会挤出半行按钮）

- 左：品牌（点回会话列表）· `说明语言 EN / 中文`（只切界面说明，不翻译记录正文）· `预翻译` 开关 + 固定宽度进度（`已备 N/M` → `译文已就绪`）
- 右：`隐藏已标记 N` 开关 · `记录范围`（全部记录 / 仅第 N 轮）· 蓝色主按钮 `导出网页` · `更多 ▾` 菜单（`导出 JSON`、`原始文件包`、`导出 Markdown`、`使用说明`）· `A− / A+` 文字缩放

**标题区**

- 面包屑：日期 / 会话回看 / Agent 徽标（带实时跟随标记）
- 大标题：会话标题 + 蓝色「执行记录」
- 说明段：自动生成的记录概况（真实提问轮数、总条数、内部自动续跑次数、模型、起止时间）
- 三个直达链接：`最后答复 →`、`最早输入 →`、`技术对照 →`
- 右侧卡片：**全程节奏图**缩略图（彩色时间带：蓝=提问、紫=思考、橙=命令、绿=改文件，另有答复 / 读取 / 内部 / 出错颜色；下方附 5 色图例），点开全屏放大可保存 PNG

**摘要槽位与提示条**

- 摘要槽位：首次是完整「30 秒看懂」卡，之后是一行细横条（见[下一节](#30-秒看懂摘要卡与只看重点)）
- 提示条：一句话说明怎么读 + `查看来源与缺项`

**左侧「记录目录」**

- 顶部摘要：`共 N 轮对话 · M 次内部`（M = 后台任务通知 / 上下文摘要等内部事件）
- `全部记录` 与每一轮（`A 第 1 轮…`…，带短标题与条数）；点一轮 = 只看这一轮
- 真实用户轮次下缩进的 **Agent 内部子项**（`↳ 内部 1 后台任务通知`）：点一项 = 只看这一段（顶栏「记录范围」下拉同步为对应轮次）
- `技术对照`：记录总数、各类型计数（含内部事件）、真实跨度、模型、已标记数；工具调用表（次数 / 总耗时 / 平均 / 失败 / 条形图）；类型分布；`导出 Markdown`
- `文件改动`：改过文件的卡片列表，每个文件下列出每次 `写 / 改` 的时间、内容 Diff 和条目锚点（如 `B05 →`），点击直接跳到该条目并展开；只读过的文件也列在下方

![文件改动与红绿 Diff](docs/screenshots/diff.png)

**主区记录列表**

- 搜索框（`/` 聚焦）：搜对话、命令、解释、参数、输出；旁边是 `只看重点 N` 和 `展开全部`
- 分类小标签：`全部 / 对话 / 思考 / 命令 / 文件 / 工具 / 协作 / 内部 / 图片与视频 / 出错`，各带计数；右侧 `已显示 / 总数 条`
- 分组（每轮一组）：字母徽章 + 标题 + `起止时间 · 命中/本轮 条`（有内部事件时追加 `· 内部事件 N`）+ 用户提问摘要
- 轮内夹着内部循环时，插入缩进子阶段：左侧竖线 + `↳ 内部 1 后台任务通知 · 失败 · 时间 · N 条`，其下条目略缩进、底色更淡
- 每条记录一行：☆ 星标按钮（点了变黄星，可配合顶栏 `隐藏已标记` 过滤屏幕）· 编号（A01）· 类型标签（提问 / 思考 / 答复 / 命令 / 文件 / 工具 / 协作 / 内部 / 看图）· 摘要 · 报错恢复标签（`已跑通` / `需留意`，仅失败条目）· 耗时（出错带红点）· 展开箭头

![真实轮次与内部循环的层级](docs/screenshots/hierarchy.png)

![单独查看一个内部子阶段](docs/screenshots/hierarchy-sub.png)

**展开一条记录后能看到什么**

| 类型 | 展开内容 |
| --- | --- |
| 提问（用户） | 完整提问 + `提问 · 译文` 切换；`查看含系统注入的完整提问`（默认折叠，显示字数） |
| 内部 | 虚线卡片：`内部 · 后台任务通知 · 失败` 标签 + 字数 + 原始通知 / 摘要正文（上下文摘要超长时只预览前 4000 字，复制或原始文件可看全文） |
| 思考 | 完整思考原文（紫边引用块）+ `思考过程 · 译文` 切换 |
| 答复 / 备注 | 完整正文（Markdown 渲染）+ `回复 · 译文` 切换 |
| 命令 | `退出码 N` · 耗时 · 工作目录；深色「**原命令 · shell 记录**」块；`展开解释`（自动生成这一步在做什么）；`执行输出`（带 `执行输出 · 译文` 切换）；输出里提到的本地图片显示缩略图 |
| 文件 | Edit：直接显示「改了什么（红删绿增）」行级 Diff；Write：显示「写入的内容」；Read：原样代码块 `pre.code-out`（保留缩进，**不显示机翻按钮**）；原始参数 JSON 默认折叠在 `查看原始参数 JSON` 下 |
| 工具 / 协作 / 图片 | 参数块 + 解释 + 输出；图片（标签「看图」）显示缩略图 + 文件名，点击放大；视频路径（标签「视频」）显示路径 |

每条底部：`查看记录字段`（该条的结构化 JSON：编号、组、时间、耗时、参数元信息）· `复制` · `A02 ↗`（锚点链接，可定位到这一条）。

**放大预览**：点右上「全程节奏图」缩略图或任何图片缩略图 → 全屏预览：滚轮缩放、拖拽移动、双击 1:1 / 适应、`保存 PNG`、`Esc` 关闭。

**逐条译文**：展开思考 / 回复 / 提问 / 命令输出后，正文上方有一组 `EN | 中文` 两段按钮（EN 界面下中文原文显示 `中文 | EN`），旁边写着 `思考过程 · 译文` / `提问 · 译文` / `回复 · 译文` / `执行输出 · 译文`：

- 默认选中原文；点另一段**只翻译这一条**，译好后标签旁标出翻译源（`微软翻译` / `Google 翻译` / `LLM` + `· 自动翻译`），点 `EN`（或 `中文`）随时切回原文
- **逐条独立**：译了 A 条不影响 B 条；收起再展开仍保持该条的选择（后台预翻译只是提前把缓存填好，不会替你点开译文）
- 已是目标语言的文本、纯代码块 / 太短的文本、Read 文件内容不显示译文按钮，也不发请求
- 代码块不送翻译，行内代码与 URL 用占位符保护后回填；失败时显示简短原因（如 `被限流 (429)`、`连接超时`）与重试
- 译文缓存在内存与 `~/.think-replay/translate-cache/`（跨会话共享、重启不失效）；离线导出 HTML 始终为原文

![逐条译文](docs/screenshots/translate.png)

## 30 秒看懂：摘要卡与「只看重点」

![首次打开时的完整摘要卡](docs/screenshots/digest.png)

打开一个会话，你不用先读几十条记录就能知道结果：

- **一句话结论（四种状态色）**：进行中（`AI 正在处理…`）/ 顺利完成（绿色）/ 报错但已跑通（绿色：`中途出现过 N 次报错，但后面都跑通了…`）/ 有未解决报错（红色或橙色提醒，`需留意` 项排在最前）/ 停在半路无最终答复
- **四个大数字**：真实提问轮数、改过的文件数、命令与工具次数（附纯命令次数）、未解决报错数（全跑通时显示 `0 次 · 没留下未解决的报错`，并附 `总报错数→0`）
- **三栏速览**：`AI 最后说`（最终答复摘要 + 跳转锚点）· `改过的文件`（前 4 个，点击直达）· `出错的地方`（前 3 条，带 `✓ 已跑通` 或 `! 需留意` 徽标）
- **四个动作**：`导出网页发给同事`（单文件 HTML，离线可看，不含图片，自动打码常见密钥）· `复制本页链接` · `只看重点（N 条）`（只留提问、关键报错/修复、最终答复等重点条目；列表上方的 `只看重点` chip 同步高亮）· `收起摘要`

**默认展开 / 收起规则**：浏览器第一次打开摘要时展示完整卡并记录 `localStorage['think-replay.digestEverShown'] = '1'`；之后打开或切换会话，默认收起成细横条（`完成（中途 1 次报错已跑通）  4 轮 · 改 2 文件 · 未解决 0 ｜ 最后答复 →  展开摘要`）。手动点「展开摘要 / 收起摘要」只对当前这次查看生效，刷新或换会话仍回到「默认收起」，不会一直霸占屏幕顶部。

## 译文与后台预翻译怎么工作

不需要装浏览器翻译插件，也不需要 API Key。默认 `auto` 链路优先用**微软 Edge 免密钥翻译接口**（国内直连快、支持一次批量翻多段），不稳定时自动换 Google `gtx`，也可指定自己的 LLM：

```
手动点某条「中文」/「EN」             后台「预翻译」（默认开，可关）
   （只翻这一条，最优先）               （只翻思考 / 回复 / 提问的外文，命令日志不预翻）
        │                                  │  优先级：手动点击 > 屏幕可见区 > 当前选中轮 > 其余
        │                                  │  6 条一批合并请求，批间停 300ms；标签页隐藏时暂停
        └──────────────┬───────────────────┘
                       ▼
前端 ensureTr / preTr：先试浏览器内置离线 Translator API（当前多数浏览器未开放，自动回退）
                       │  POST /api/translate  或  POST /api/translate/batch { texts, to }
                       ▼
src/translate/translate.mjs
  1. 缓存检查优先：命中内存或磁盘缓存直接返回（即使 PROVIDER=off 也照返，绝不重发请求）
  2. inflight 去重：同一段文本并发请求只发一次网络调用
  3. needsTranslation()：判断语言是否确实需要翻；splitByFences() / protectInline() 跳过围栏代码块、保护行内代码与 URL
  4. 按 providerPlan 依次尝试（默认 ['edge', 'google', (有 LLM 配置时 'llm')]）：
       · edge   ：edge.microsoft.com/translate/translatetext（免密钥，支持数组批量；超时/429/5xx 冷却 25s，期间 auto 直接走 Google）
       · google ：translate.googleapis.com 免密钥 gtx（直连失败自动试 127.0.0.1:7890 代理）
       · llm    ：任意 OpenAI 兼容 /chat/completions（本机 Ollama / vLLM / 自有 API）
     注：若显式指定 PROVIDER=edge / google / llm，则只用它（保护隐私，不偷换别家）
  5. 回填占位符 → 合并回原 Markdown → 写入缓存
                       │
                       ▼
磁盘缓存 ~/.think-replay/translate-cache/<哈希前2位>/<sha256>.json
  （内存 LRU 2000 条 + 磁盘上限 3 万个文件；旧版整文件 translate-cache.json 自动迁移为 .migrated）
```

- **手动点击永远优先**：后台预翻译正在跑时你点了某条「中文」，手动请求立即发出；若预翻译接口返回 503（已停用），前端会自动关掉「预翻译」开关避免空转
- **预翻译只填缓存不改屏幕**：进度显示 `已备 done/total`（全部就绪显示 `译文已就绪`），屏幕上仍是原文，直到你亲手点某条的 `中文`
- **关掉外发的方式**：
  - 只想「我点了才发」：关掉顶栏 `预翻译` 开关（选择记在 `localStorage['think-replay.preTr']`，下次打开保持）
  - 连手动也不许发未缓存内容：`THINK_REPLAY_TRANSLATE_PROVIDER=off node bin/think-replay.js serve`（已缓存的译文仍可秒切，未缓存的返回 503）
  - 想用本机模型离线翻（`llm` 链路走 `THINK_REPLAY_LLM_BASE_URL` 本机地址，不经过公网）：

```bash
# 例：用本机 OpenAI 兼容接口（如 Ollama / vLLM / LM Studio），且不让公网源参与
THINK_REPLAY_TRANSLATE_PROVIDER=llm \
THINK_REPLAY_LLM_BASE_URL=http://127.0.0.1:11434/v1 \
THINK_REPLAY_LLM_MODEL=qwen2.5:7b \
node bin/think-replay.js serve
```

国内网络直连 Google 不通时无需手动配代理：直连失败后会自动尝试本机 `http://127.0.0.1:7890`（Clash 默认端口），成功后本次进程记住该通道；代理地址不同就用 `THINK_REPLAY_TRANSLATE_PROXY=http://127.0.0.1:端口` 指定（本工具访问本机翻译服务时 `NO_PROXY` 照常生效）。

![英文界面](docs/screenshots/en.png)

**技术对照与 EN 界面**：切到 `EN` 只把按钮、标签、说明换成英文，记录原文一个字不改；中文条目会显示 `中文 | EN` 可译成英文。

![技术对照](docs/screenshots/tech.png)

## 导入别人的日志（.jsonl）

同事把一份 WorkBuddy / WorkBuddy AI 的会话 `.jsonl` 发给你，你不想把它塞进自己的 `~/.workbuddy/projects` 目录，只想看一眼：

1. 首页点 **「导入日志」** 选择文件，或直接把 `.jsonl` 文件**拖进页面**（会出现拖放遮罩，松手即导入）
2. 浏览器把文本 `POST /api/import` 给本机服务，服务端用 WorkBuddy 适配器的 `parseText` 解析并用 `buildTrace` 构建 Trace
3. 导入的会话以 `import:` 前缀出现在首页最上方（来源显示 `导入的日志`），筛选、搜索、摘要、Diff、译文、导出全部可用

边界与限制：

- 单个文件上限 **60 MB**；只保留在**服务端内存**里，最多存最近 **10 份**（超出的先进先出淘汰），服务重启即清空
- **不会写入** `~/.workbuddy` 或任何用户目录；不是 WorkBuddy 格式的 `.jsonl`（解析不出提问/思考/工具记录）会明确报错 `没认出这是 WorkBuddy / WorkBuddy AI 的会话记录（.jsonl）`
- 导入会话没有磁盘文件可供 SSE 监听，因此不会实时增长；`原始文件包` / 原始 JSONL 下载的是导入时的原文

## 数据从哪来

WorkBuddy 把每个会话追加写到一个 JSONL 文件：

```
~/.workbuddy/projects/<工作区转义名>/<会话id>.jsonl      每行一条 JSON 记录
```

### WorkBuddy 与 WorkBuddy AI

两个产品的 JSONL 记录格式一致，共用 `createWorkbuddyAdapter()` 工厂，只换 id / 名称 / 根目录。装两个产品的机器可以一起读、在首页按 Agent 分开看，记录页徽标也会标明当前来自哪一个：

| 适配器 id | 显示名 | 会话目录 |
| --- | --- | --- |
| `workbuddy` | WorkBuddy | `~/.workbuddy/projects/**/*.jsonl` |
| `workbuddy-ai` | WorkBuddy AI | `~/.workbuddy-ai/projects/**/*.jsonl` |
| `demo`（隐藏） | 示例对话 | `<仓库>/examples/demo/workbuddy`（仅「看示例」或 `#/s/demo:...` 使用，不在首页 Agent 栏露出） |
| `import`（运行时） | 导入的日志 | 浏览器拖入 / 上传的 `.jsonl`（仅内存） |

![WorkBuddy AI 会话记录](docs/screenshots/wbai.png)

内置两个适配器的会话 id 分别带 `workbuddy:` / `workbuddy-ai:` 前缀，互不冲突。字段映射（→ 执行记录条目类型）：

| 原生记录 | 归一事件 | 执行记录里的类型 |
| --- | --- | --- |
| `message` / `role=user`，含 `<user_query>` 或裸文本 | `user` | **提问**（`<user_query>` 取正文；`<system-reminder>` 折叠成「系统注入」） |
| `message` / `role=user`，是 `<task-notification>` / `<cb_summary>` | `internal`（`subtype: 'task' \| 'summary'`） | **内部**（不算新用户轮，归入当前轮；目录与列表里做缩进子阶段） |
| `reasoning` 的 `rawContent[].reasoning_text` | `thinking` | **思考** |
| `function_call`（`name`、`arguments`、`callId`） | `tool_call` | 按工具归类：Bash 等 → **命令**；Read / Write / Edit / Glob / Grep 等 → **文件**；Agent / Task 系列 → **协作**；ViewImage 或图片路径 → **看图 / 视频**；其余 → **工具** |
| `function_call_result`（`output.text`、`status`） | `tool_result` | 按 `callId` 配回上一条，成为它的**执行输出**；`status` 非成功或输出里的 `Exit Code` 非 0 → 计为失败，并按**同轮后续是否出现成功执行**判定 `已跑通` / `需留意` |
| `message` / `role=assistant` 的 `output_text` | `assistant_text` | **答复** |
| `ai-title` | （仅取标题） | 会话标题 |
| `file-history-snapshot`、`context-usage`、`credit-usage` 等 | 忽略 | — |

会话 meta 里还会附带 `previewFirst`（首次提问前 90 字）、`previewLast`（最后答复前 110 字，跳过 `Interrupted by user` 一类中断提示）、`searchText`（供首页正文搜索）与 `counts.filesChanged` / `counts.failed`（供首页筛选与排序）。

## 架构

```
~/.workbuddy/projects/**/*.jsonl            （本机 Agent 原生记录，或浏览器拖入的 .jsonl 文本）
              │  adapter.listSessions() / readSession() / parseText()
              ▼
src/adapters/workbuddy.mjs  ──►  RawEvent[]  （七种归一事件：user / internal / thinking / tool_call / tool_result / assistant_text …，唯一的适配契约）
              │
              ▼
src/core/build.mjs   buildTrace()  ──►  Trace { session, turns[], steps[], digest… }
              │                         轮次切分 / 内部事件归属 / 工具配对 / 报错恢复判定 / 重点条目 / 统计（与平台无关）
              ▼
src/server/server.mjs  ──►  GET /api/sessions · /api/adapters · /api/demo/sessions
                            GET /api/trace/:id · /api/watch/:id (SSE 实时跟随)
                            GET /api/media/:id?path=…（记录内图片白名单预览）
                            GET /api/export/:id（离线 HTML，默认打码，?raw=1 关）
                            GET /api/export-json/:id（结构化 JSON，默认打码）
                            GET /api/bundle/:id（原始文件包 zip，不打码）· /api/raw/:id（原始 JSONL，不打码）
                            POST /api/import（导入 .jsonl 到内存）
                            POST /api/translate · /api/translate/batch（单条 / 批量译文）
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
    build.mjs      统一 Trace 模型：轮次切分、工具配对、回放轴压缩、摘要与统计   ← 唯一的数据契约
    text.mjs       拆分 <user_query> / 折叠系统注入、截断工具
    redact.mjs     常见密钥正则打码（redactSecrets / redactTrace，纯本地）
  adapters/
    index.mjs      适配器注册表 + 内置 workbuddy / workbuddy-ai + 隐藏 demo 注册
    workbuddy.mjs  WorkBuddy 系列适配器工厂 → workbuddy + workbuddy-ai（另复用做 demo 与 parseText）
  translate/
    translate.mjs  译文链路：语言判断 / 代码保护 / Edge 批量 + Google + LLM 多源 / 25s 冷却熔断 / 哈希分文件缓存
  server/
    server.mjs     本地 HTTP 服务 + SSE + 图片白名单 + 导入内存缓存 + 打码导出 + 译文接口
    export.mjs     离线单文件 HTML：内联 CSS / JS / Trace 数据
  web/
    index.html · styles.css · app.js    执行记录页与首页（原生 JS，无构建）
scripts/
  shoot-docs.mjs   可选：用合成数据重新生成 README 全部截图（需另装 playwright-core，非运行时依赖）
test/
  trace.test.mjs   node:test 单元测试（core + adapter + redact + translate 缓存与批量）
examples/
  demo/            合成演示会话（WorkBuddy 2 个 + WorkBuddy AI 1 个，供「看示例」与截图使用）
```

**安全细节**：`/api/media` 只允许读取「这条会话的工具参数或输出里出现过的路径」，其它一律 403；服务只绑定 `127.0.0.1`。`/api/bundle` 的 zip 内只带 `session.jsonl` + 上述白名单里仍存在、≤12MB 的图片（最多 40 张）。导出的离线 HTML / JSON 在服务端用深拷贝打码（`redactTrace`），**不会改写内存里的原 Trace，屏幕原文也不打码**。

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

`Trace.steps` 是轻量摘要；`Trace.turns[].steps` 是带全文的完整步骤。界面把 `turns[].user` 与 `steps` 混排成执行记录条目（A01…），并基于它在前端计算摘要卡数据（`digest`）、报错恢复状态与「只看重点」集合。

## 新增一个 Agent 适配器

内置适配器：**WorkBuddy**（`workbuddy`）与 **WorkBuddy AI**（`workbuddy-ai`）。Claude Code、Codex、OpenCode 等欢迎按同样的契约加，见 **[docs/adapters.md](docs/adapters.md)**（接口说明、最小模板、常见 Agent 记录对照与坑）。

要点：新建 `src/adapters/<agent>.mjs`，导出符合契约的对象，在 `src/adapters/index.mjs` 里 `registerAdapter(...)` 一行即可 —— core、server、界面基本都不用改。

接入后首页「Agent」侧栏、筛选、记录页徽标、实时跟随、导出功能都会自动多出这个 Agent。若平台也把「后台任务通知 / 上下文压缩摘要」写成 `role=user`，务必在 adapter 里识别为 `internal` 事件而不是 `user`，否则会污染轮次计数。

## 开发 / 测试

```bash
npm test        # 内部是 node --test：core + adapter + 打码 + 翻译缓存/批量（全部合成 fixture，不联网）
```

- 测试不依赖网络与浏览器；`test/fixtures/` 与 `examples/demo/` 全部是合成数据，不含真实会话。
- 仅使用 Node 内置模块（`node:http` / `node:fs` / `node:path` / `node:crypto` / `node:test` 等），没有 `node_modules` 需要安装。
- 当前 `npm test`：**18/18 通过**（含语言判断、代码块/行内代码保护、`<task-notification>` / `<cb_summary>` 识别为 internal 且不增轮次、报错恢复判定、Diff、密钥打码、译文哈希分文件缓存与旧缓存迁移、Edge 批量合并与冷却熔断等）。
- 界面在本机用 Playwright + Edge headless 做过端到端验证（本地验证脚本未随仓库发布）：合成 demo 下的摘要展开/收起规则、多宽度顶栏单行不溢出、Diff 视图与跳转、文件内容不机翻、Edge 译文链路、后台预翻译缓存命中秒切、首页搜索/筛选/导入/打码导出，以及真实大路径会话（含 2800+ 步超大会话分批渲染、离线 HTML 新窗口打开、WorkBuddy AI 会话）等。

**重新生成文档截图**：`docs/screenshots/` 全部由 `examples/demo/` 和临时生成的 60 组合成大会话产出（模型名 `Demo-Model-1` / `Demo-Model-AI`），不含任何真实会话。复现方式：

```bash
npm i --no-save playwright-core      # 仅为截图临时安装，不会写进 package.json 依赖
node scripts/shoot-docs.mjs          # 自动起临时端口服务、预热译文、截图后清理临时目录和进程
```

也可以用 `--playwright <已有 playwright-core 路径>`、`--edge <浏览器 exe 路径>`、`--out <输出目录>` 指定环境。截图脚本本身只用 Node 内置模块 + `playwright-core`。

![大会话](docs/screenshots/big.png)

（`big.png` 里的 60 组大会话由截图脚本在系统临时目录现场合成，跑完即删，不进仓库。）

## 隐私与分享前必读

**数据与网络**

- 只读本机会话文件；HTTP 服务只绑定 `127.0.0.1`，页面零外链、无统计脚本
- **译文外发要说清楚**：顶栏「预翻译」**默认开启**，打开会话后会把**外文思考 / 回复 / 提问**的正文发给在线翻译源（优先微软 Edge 免密钥接口，失败换 Google），用于提前填本机缓存。**命令日志与文件内容不参与预翻译**。想完全不自动外发：关掉顶栏「预翻译」开关（之后只有你手动点某条译文才发那一条），或 `THINK_REPLAY_TRANSLATE_PROVIDER=off` 启动（彻底关闭未缓存文本外发）
- 译文只作为展示层附加缓存在本机 `~/.think-replay/translate-cache/`，**不写回会话 JSONL、不改 Trace 原文**；代码块不送翻译，行内代码与 URL 做占位保护
- 若浏览器本地 `Translator` API 可用，手动单条翻译会优先走浏览器本地模型（不外传）

**导出与分享（很重要）**

| 方式 | 是否默认打码 | 是否含图片 | 说明 |
| --- | --- | --- | --- |
| 网页「导出网页」/ 摘要卡「导出网页发给同事」（`/api/export/:id`） | ✅ 默认打码（`?raw=1` 关闭） | 不含图片（离线纯文本单文件） | 打码处数通过 `X-Redacted-Count` 返回并弹 toast 提示 |
| 网页「更多 → 导出 JSON」（`/api/export-json/:id`） | ✅ 默认打码 | — | 给程序排查用的结构化 Trace |
| 网页「导出 Markdown」 | ✅ 默认打码（前端 `clientRedactText`） | — | 纯文本纪要 |
| CLI `think-replay export` | ❌ **不打码** | 不含图片 | 本地直导原文，发别人前请自行检查 |
| 「更多 → 原始文件包」（zip）/ 原始 JSONL | ❌ **不打码** | 含白名单内图片（≤12MB × 40 张） | 保留完整原始记录，**不要直接发外人** |

- **打码规则**（`src/core/redact.mjs`，高置信正则，纯本地）：GitHub `ghp_ / gho_ / github_pat_` 等、OpenAI/Anthropic `sk-` 长密钥、AWS `AKIA…`、Slack `xox…`、JWT（`eyJ…` 三段）、`Bearer <token>`、`api_key / access_token / password` 等键值对及 `export TOKEN=…` 环境变量赋值，统一替换为 `***REDACTED***`。
- **打码不是万能 DLP**：正则只覆盖常见形态，业务数据、内部域名、未识别的口令仍可能在原文里，分享导出文件前请扫一眼。
- **顶栏「隐藏已标记」只隐藏当前屏幕显示**：服务端导出时并不知道你星标了哪几条，所以星标隐藏**不会**替你过滤导出的 HTML / JSON / Markdown。要保护隐私请用「默认打码导出」并在发前核对，而不是只靠星标隐藏。
- 导入的 `.jsonl` 只在服务端内存驻留（重启即失），不会写进你的本机会话目录。
- 轨迹缩略图（全程节奏图）是按记录类型绘制的彩色时间带，不是屏幕录屏。

## 和「笔迹实验室」的对应关系

| 笔迹实验室 · 执行记录 | 本工具（通用 Agent 记录） |
| --- | --- |
| 视频、鼠标轨迹、画面像素 | Agent 的会话记录：提问、思考、命令、工具参数与输出；缩略图 = 按类型绘制的彩色时间带（Canvas，非录屏） |
| 分组 A / S（两个任务） | 分组 A / B / C…（按你真实发的提问分轮；内部续跑缩进为子阶段，不另算轮） |
| 类型：用户 / 进展 / 命令 / 视频 / 图片 / 协作 | 提问 / 答复 / 思考 / 命令 / 文件 / 工具 / 协作 / 图片与视频 / 内部 |
| 原命令深色块、展开解释、执行输出 | 相同（深色「原命令 · shell 记录」+ 自动「展开解释」+ 执行输出，命令带 `退出码 N`） |
| 说明语言 EN / 中文、隐藏已标记、记录范围、导出 JSON、原始文件包 | 相同（说明语言只切界面；星标替代眼睛图标；导出 JSON / 原始文件包收进「更多 ▾」，另加一键「导出网页」） |
| 视频 / 图片点击放大预览 | 全程节奏图与记录内图片都可点开放大（滚轮、拖拽、保存 PNG） |
| 执行输出 · 译文切换（`EN \| 中文` 按钮 +「执行输出 · 译文」标注） | 思考 / 提问 / 回复 / 命令输出展开后都有两段按钮与对应「· 译文」标签，逐条独立；另有默认开启、只填缓存的后台预翻译 |
| 预算、页码等专用统计 | 无对应；已知缺项在「查看来源与缺项」里逐条写明（无录屏、无鼠标轨迹等） |

## 路线图

- [ ] Claude Code / Codex / OpenCode 适配器（按 `docs/adapters.md` 契约接入）
- [ ] 文件视图补充真实 SHA-256 校验值（对仍存在的小文件）
- [ ] 视频 / 帧序列类记录的预览（现在只显示路径）
- [ ] 离线导出 HTML 内嵌已缓存译文；术语表与更多翻译源
- [ ] 深色主题、更多键盘快捷键

## License

[MIT](LICENSE)
