<h1 align="center">思考回放 · think-replay</h1>

<p align="center">
  <strong>看懂 AI 刚才替你干了什么。</strong><br>
  把本机 AI Agent（WorkBuddy / WorkBuddy AI）的会话记录，还原成一份普通人也能逐条看懂的「执行记录」。<br>
  先看结论，再看细节；留在本机，想用离线网页带走就一键导出。
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-%E2%89%A518-3c873a?style=flat-square" alt="Node.js >= 18">
  <img src="https://img.shields.io/badge/dependencies-0-brightgreen?style=flat-square" alt="Dependencies 0">
  <img src="https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square" alt="License MIT">
  <img src="https://img.shields.io/badge/启动-Windows%20%7C%20macOS%20%7C%20Linux-64748b?style=flat-square" alt="Platforms">
</p>

<p align="center">
  <img src="https://gcore.jsdelivr.net/gh/xiyi312/think-replay@971e0fdeed6faf3763fc561632cb6b37f577e64d/docs/screenshots/record.png" alt="思考回放 · 执行记录页" width="920">
</p>

<p align="center">
  <a href="#安装与运行">安装与运行</a> ·
  <a href="#第一次用怎么上手">第一次用怎么上手</a> ·
  <a href="#界面导览">界面导览</a> ·
  <a href="#怎么把结果分享给别人">分享给别人</a> ·
  <a href="#常见问题">常见问题</a> ·
  <a href="#进阶文档">进阶文档</a>
</p>

## 它能帮你做什么

- **30 秒先看结论，不用翻几十条记录**：自动总结「这次任务顺利完成没有、改了哪几个文件、最后 AI 说了什么」。摘要卡只在第一次完整展示，之后默认收起成一行细横条，不占屏幕；想更省事可点 **「只看重点」**。
- **报错不吓人，自动区分「已跑通」和「需留意」**：中途命令失败、但后面修复跑通了的，给绿色安心提示（`完成（中途 N 次报错已跑通）`）；真正没跑通的才标红字 `需留意` 放在最前面。
- **英文看不懂就点一下变中文**：思考、回复、提问、命令输出展开后都有 `EN | 中文` 切换按钮，逐条独立、原文随时切回。默认走微软 Edge 免费翻译通道，配合后台「预翻译」提前存好缓存，点下去基本秒开。
- **改了哪些文件一目了然**：Edit 直接显示红删绿增 Diff（没改的行自动折叠），左侧「文件改动」页把改过的文件和每次改动聚在一起，点编号就能跳回那一行记录。
- **分得清「你发的指令」和「AI 的内部循环」**：后台任务通知、上下文压缩摘要这类 AI 内部自动续跑，缩进挂在所属提问下面单独成组（`↳ 内部 1 后台任务通知`），不会把你的轮次刷得乱七八糟。
- **多 Agent 可插拔、开箱有示例**：内置 **WorkBuddy** 与 **WorkBuddy AI** 适配器，首页左侧可按 Agent 筛选；接 Claude Code / OpenCode 等只需写一个适配器，核心和界面不用改（见 [适配器开发指南](docs/adapters.md)）。仓库自带合成示例数据，没数据也能先玩。

## 安装与运行

> **先说清楚「部署」这件事：它不需要部署到服务器。**
> 思考回放是一个跑在**你自己电脑上**的本地小工具，只监听 `127.0.0.1`，直接读取本机的会话记录文件，浏览器自动打开网页来展示。
> **不建议也不要随便把它挂到公网服务器上**：工具本身没有账号密码登录，暴露到公网等于把会话内容公开。
> 想让别人看结果？用页面里的 **「导出网页」** 生成一个离线 HTML 文件发过去就行（见[怎么把结果分享给别人](#怎么把结果分享给别人)）。

### 方式一：双击启动 —— 不用敲命令，也不用自己装 Node（推荐给非程序员）

**唯一前提**：电脑上已经装了 **WorkBuddy** 或 **WorkBuddy AI**（客户端自带 Node 运行环境，启动脚本会自动借用它的 Node，哪怕你系统 PATH 里只有老版本 Node 10 也能跑）。

1. **下载解压**：在 GitHub 本仓库页面点右上角绿色 **`Code` → `Download ZIP`**，下载后右键解压到一个好找的文件夹（例如桌面；如果你会用 Git，`git clone` 下来也一样）。
2. **双击启动脚本**（在解压出来的 `think-replay-...` 文件夹根目录里，和 `README.md` 并排）：
   - **Windows**：双击 **`start-think-replay.bat`**
   - **macOS**：双击 **`start-think-replay.command`**（首次若提示「无法验证开发者」，右键点它选「打开」即可；若提示没有权限，见[常见问题](#常见问题)）
3. **看网页**：稍等两三秒，浏览器会自动弹出 `http://127.0.0.1:5177`（如果 5177 被占用会自动换成 5178 等端口，**以黑色窗口里打印的 `本地地址` 为准**；没自动弹出来就手动把这个地址复制到浏览器）。

使用中的几个小提醒：

- 启动后留在桌面上的**黑色命令行窗口不要关**，关掉了就等于退出软件；不用的时候直接关窗口，或在黑窗口里按 `Ctrl + C`。
- 第一次打开如果担心真实记录太乱：点首页搜索框右侧的 **「看示例」**，会直接打开仓库自带的一段合成示例对话（演示数据，不是你自己的隐私会话）。
- 想关掉后下次再启动：再双击一次那个启动脚本就行。

### 方式二：命令行启动（电脑里已有 Node.js ≥ 18）

```bash
git clone https://github.com/xiyi312/think-replay.git
cd think-replay
node bin/think-replay.js serve
# 或者用 npm start
```

- 启动器 `bin/think-replay.js` 本身是兼容老 Node 语法的 CommonJS 脚本：即使你终端里的 `node` 偏旧（如 v10），它也会自动在本机找一个 ≥18 的 Node（包括 WorkBuddy 自带的），也可以用环境变量 `THINK_REPLAY_NODE` 指定路径。
- 默认命令就是 `serve`，所以直接 `node bin/think-replay.js` 也能启动。

**常用命令行参数与子命令**：

| 命令 | 作用 |
| --- | --- |
| `node bin/think-replay.js serve [--port 5177] [--host 127.0.0.1] [--no-open]` | 启动本地网页服务（`--no-open` 表示只启动不自动弹浏览器） |
| `node bin/think-replay.js list [--json]` | 在终端列出本机搜到的所有会话 |
| `node bin/think-replay.js export <会话id片段或标题片段> [--out 文件.html]` | 在终端导出离线 HTML（**本地直出原文、不打码密钥**，发别人请用网页里的导出按钮） |
| `node bin/think-replay.js adapters` | 查看当前注册了哪些 Agent 适配器、找到了多少个会话 |

## 第一次用，怎么上手

1. **在首页挑一次对话**：左侧 Agent 栏默认「全部」，可点 `WorkBuddy` 或 `WorkBuddy AI` 过滤。每张卡片直接写着 **`问`**（你开头让它干什么）、**`答`**（最后给了你什么结果），还有 `改了 N 个文件`、`出错 N 次` 等标签。顶部还能按 `进行中 / 有报错 / 改过文件` 筛选或按 `报错最多` 排序；搜索框能搜标题、提问和回复正文。
2. **进会话先看「30 秒看懂」**：第一次打开会展开完整摘要卡（结论 + 4 个关键数字 + 最后答复 / 改过文件 / 出错情况三栏）。不想细看每一条就点 **`只看重点`**，列表立刻精简到提问、报错、改动文件和最终答复这几条。
3. **遇到英文点「中文」，想看代码改动点左侧「文件改动」**：确认看明白了、或者想转给别人看时，点右上角蓝色按钮 **「导出网页」**。

![首页：Agent 侧栏、问/答预览与筛选](https://gcore.jsdelivr.net/gh/xiyi312/think-replay@971e0fdeed6faf3763fc561632cb6b37f577e64d/docs/screenshots/home.png)

## 界面导览

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="https://gcore.jsdelivr.net/gh/xiyi312/think-replay@971e0fdeed6faf3763fc561632cb6b37f577e64d/docs/screenshots/digest.png" alt="30 秒看懂摘要卡" width="430"><br>
      <sub><b>首次打开的摘要卡</b>：结论、关键数字、最后答复 / 改动 / 报错三栏一目了然</sub>
    </td>
    <td width="50%" valign="top">
      <img src="https://gcore.jsdelivr.net/gh/xiyi312/think-replay@971e0fdeed6faf3763fc561632cb6b37f577e64d/docs/screenshots/diff.png" alt="文件改动红绿 Diff" width="430"><br>
      <sub><b>文件改动页</b>：按文件汇总红删绿增 Diff，点编号跳到对应记录</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://gcore.jsdelivr.net/gh/xiyi312/think-replay@971e0fdeed6faf3763fc561632cb6b37f577e64d/docs/screenshots/hierarchy.png" alt="真实轮次与内部循环层级" width="430"><br>
      <sub><b>分清提问与内部循环</b>：目录和主列表都把内部续跑缩进展示</sub>
    </td>
    <td width="50%" valign="top">
      <img src="https://gcore.jsdelivr.net/gh/xiyi312/think-replay@971e0fdeed6faf3763fc561632cb6b37f577e64d/docs/screenshots/translate.png" alt="逐条译文" width="430"><br>
      <sub><b>逐条译文</b>：点「中文」只翻这一条，旁边标注微软/Google 翻译源，随时切回原文</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://gcore.jsdelivr.net/gh/xiyi312/think-replay@971e0fdeed6faf3763fc561632cb6b37f577e64d/docs/screenshots/command.png" alt="命令展开" width="430"><br>
      <sub><b>展开命令</b>：深色原命令块、自动「展开解释」、退出码与执行输出</sub>
    </td>
    <td width="50%" valign="top">
      <img src="https://gcore.jsdelivr.net/gh/xiyi312/think-replay@971e0fdeed6faf3763fc561632cb6b37f577e64d/docs/screenshots/hierarchy-sub.png" alt="单独查看内部子阶段" width="430"><br>
      <sub><b>单独查看内部子阶段</b>：点左侧缩进项只看这一段后台续跑</sub>
    </td>
  </tr>
</table>

<details>
<summary>查看更多界面截图（技术对照 / 英文界面 / WorkBuddy AI / 超大会话）</summary>
<p></p>
<table>
  <tr>
    <td width="50%" valign="top">
      <img src="https://gcore.jsdelivr.net/gh/xiyi312/think-replay@971e0fdeed6faf3763fc561632cb6b37f577e64d/docs/screenshots/tech.png" alt="技术对照" width="430"><br>
      <sub><b>技术对照</b>：工具调用次数与耗时统计、类型分布，可导出 Markdown</sub>
    </td>
    <td width="50%" valign="top">
      <img src="https://gcore.jsdelivr.net/gh/xiyi312/think-replay@971e0fdeed6faf3763fc561632cb6b37f577e64d/docs/screenshots/en.png" alt="英文界面" width="430"><br>
      <sub><b>英文界面</b>：顶栏切换 EN / 中文 只换界面文字，不改记录原文</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="https://gcore.jsdelivr.net/gh/xiyi312/think-replay@971e0fdeed6faf3763fc561632cb6b37f577e64d/docs/screenshots/wbai.png" alt="WorkBuddy AI 会话" width="430"><br>
      <sub><b>WorkBuddy AI 会话</b>：与 WorkBuddy 同格式，独立徽标与筛选</sub>
    </td>
    <td width="50%" valign="top">
      <img src="https://gcore.jsdelivr.net/gh/xiyi312/think-replay@971e0fdeed6faf3763fc561632cb6b37f577e64d/docs/screenshots/big.png" alt="60 组超大会话" width="430"><br>
      <sub><b>超大会话也能看</b>：60 轮 / 360 条长会话（长会话默认分批渲染前 400 条）</sub>
    </td>
  </tr>
</table>
</details>

界面小提示：
- 右上角彩色缩略图是「全程节奏图」（蓝=提问、紫=思考、橙=命令、绿=改文件、红=出错），点开能全屏缩放、保存 PNG。
- 每行左侧的 ☆ 星标是用来给重点条目加书签的；配合顶栏 `隐藏已标记` 可以临时把这些行藏起来。
- 顶栏 `A− / A+` 调整整页字号；`更多 ▾` 里放着 `导出 JSON`、`原始文件包`、`导出 Markdown` 和 `使用说明`。所有常用控件在同一行，点左侧目录切换轮次只会滚到记录区顶部，不会弹回整个页面最上头。

## 怎么把结果分享给别人

> **注意：`http://127.0.0.1:5177/...` 链接不能发给别人！**
> `127.0.0.1` 的意思是「每个人自己的这台电脑」。你把本机链接发给同事，他点开后访问的是他自己的电脑，根本打不开你的页面。要给别人看，请用下面三种方式之一：

| 分享方式 | 对方需要装什么 | 包含内容与隐私提醒 |
| --- | --- | --- |
| **导出网页**（推荐）：点右上 `导出网页`（或摘要卡 `导出网页发给同事`） | **只要浏览器**，双击文件离线就能看 | 单个 `.html` 文件，自动打码常见密钥（GitHub token、API Key、密码、JWT 等）并在导出后提示打码处数；**自动内嵌你已经缓存好的译文**（对方断网也能切「中文 / EN」）；不含图片 |
| **把 `.jsonl` 会话文件发给对方** | 对方也装了 WorkBuddy 并有运行环境 | 首页点 **`导入日志`**，或直接把 `.jsonl` **拖进窗口**就能看（保留网页交互、搜索、摘要）。注意 `.jsonl` 是**原始未打码**记录，发之前自己确认有没有敏感信息 |
| **「更多 ▾ → 原始文件包」**（zip） | 解压工具 | 包含原始 JSONL 和会话里引用的本地图片，适合存档或给技术人员排查；**不打码**，不要直接外发 |

关于「导入日志 / 拖入 `.jsonl`」的细节：

- 目前只识别 **WorkBuddy / WorkBuddy AI** 格式的 `.jsonl`，不是这个格式会明确提示「没认出这是 WorkBuddy / WorkBuddy AI 的会话记录」。
- 单文件最大 **60MB**；文件只放在**服务端内存**里，最多保留最近 **10 份**，重启服务后自动清空，**不会写进你自己的 `~/.workbuddy` 目录**。

## 隐私说明（花 30 秒看一眼）

- **记录只在本机读**：服务只绑 `127.0.0.1`，网页本身没有任何 CDN、统计脚本或外链字体。进行中的会话会自动实时跟随（SSE 监听文件变化）。
- **译文外发要知情**：顶栏 **「预翻译」默认是开着的** —— 它会在后台把**外文思考 / 回复 / 提问**发给微软 Edge（失败换 Google）提前译好存到本机，**只填缓存、不改屏幕上的原文**。命令日志和文件内容**不会**参与预翻译。你有三种选择：
  1. **保持默认（最省事）**：外文提前译好，点「中文」秒开；
  2. **只在手动点时才发**：关掉顶栏的 `预翻译` 开关（选择会被记住）；
  3. **完全禁止未缓存内容发到外网**：用环境变量 `THINK_REPLAY_TRANSLATE_PROVIDER=off` 启动（之前已经缓存过的译文照常能看）；如果希望离线高质量翻译，也可以配本机大模型（`provider=llm` + 本机 `LLM_BASE_URL`）。
- **屏幕上看到的原文不会被改写或打码**；打码只发生在「导出网页 / 导出 JSON / 导出 Markdown」那一刻的副本上。密钥打码用的是高置信正则，不是万能脱敏（DLP），发给别人前建议先扫一眼导出文件。

<details>
<summary>查看全部环境变量与翻译链路细节</summary>

| 环境变量 | 默认值 | 说明 |
| --- | --- | --- |
| `THINK_REPLAY_WORKBUDDY_DIR` | `~/.workbuddy/projects` | WorkBuddy 会话目录 |
| `THINK_REPLAY_WORKBUDDY_AI_DIR` | `~/.workbuddy-ai/projects` | WorkBuddy AI 会话目录 |
| `THINK_REPLAY_DEMO_DIR` | `<仓库>/examples/demo/workbuddy` | 「看示例」读取的演示目录 |
| `THINK_REPLAY_NODE` | 自动查找 | 指定启动器用哪个 Node 可执行文件（需 ≥18） |
| `THINK_REPLAY_TRANSLATE_PROVIDER` | `auto` | `auto`（Edge → Google，配了本机 LLM 再追加 LLM）/ `edge` / `google` / `llm` / `off`。**显式指定单一源时失败不会偷换别家**；`off` 只关在线请求，已缓存译文照常返回 |
| `THINK_REPLAY_LLM_BASE_URL` | — | OpenAI 兼容接口地址，如本机 `http://127.0.0.1:11434/v1` |
| `THINK_REPLAY_LLM_MODEL` | `gpt-4o-mini` | `llm` 模式使用的模型名 |
| `THINK_REPLAY_LLM_API_KEY` | 空（或读 `OPENAI_API_KEY`） | `llm` 模式的 Key，本机模型可留空 |
| `THINK_REPLAY_TRANSLATE_PROXY` | 直连失败后自动试 `http://127.0.0.1:7890` | 翻译接口专用 HTTP 代理；填 `off` 关闭代理兜底 |
| `THINK_REPLAY_TRANSLATE_CACHE_DIR` | `~/.think-replay/translate-cache` | 译文磁盘缓存目录（按哈希分桶的小文件；也兼容 `THINK_REPLAY_TRANSLATE_CACHE` 指定路径或 `off` 关磁盘缓存） |

译文链路的处理顺序：

1. **先查缓存**：内存 LRU + 磁盘哈希小文件命中就直接返回（哪怕 `provider=off` 也不影响已缓存译文），同时并发请求做 `inflight` 去重。
2. **保护代码**：围栏代码块不送翻译；行内代码 `` `…` `` 和 URL 用 `⟦n⟧` 占位符保护，译好再回填。
3. **多源翻译与熔断**：`edge` 支持一次批量翻多条（国内免密钥、直连快）；出现超时或 429/5xx 时冷却 25 秒，`auto` 模式在冷却期内自动切到 Google，Google 直连不通自动试本机 `127.0.0.1:7890` 代理。
4. **后台预翻译礼貌限速**：6 条一批合并请求，批间停 300ms；优先级为「手动点击 > 屏幕可见区 > 当前选中轮 > 其余」；浏览器标签页最小化时暂停；某条翻译失败不会在后台无限重试。

想完全离线用本机模型翻译，这样启动：

```bash
THINK_REPLAY_TRANSLATE_PROVIDER=llm \
THINK_REPLAY_LLM_BASE_URL=http://127.0.0.1:11434/v1 \
THINK_REPLAY_LLM_MODEL=qwen2.5:7b \
node bin/think-replay.js serve
```
</details>

## 常见问题

**Q1：双击启动脚本提示找不到 Node.js，或者窗口一闪而过就关了？**
现在失败时窗口会停住等你按键，不会一闪而过。如果确实找不到运行时：
- 装了 WorkBuddy 的话，先正常打开一次 WorkBuddy（它会准备内置的 Node 运行环境），再重新双击启动脚本；
- 如果你的 WorkBuddy 版本非常老、没带 Node 环境，去 [nodejs.org](https://nodejs.org/) 下载 **LTS 版（20 或 22）**，一路默认「下一步」安装，装完再双击启动脚本即可。

**Q2：端口 5177 打不开网页？**
最常见是 5177 被别的东西占了，服务会自动顺延到 5178、5179……请看你双击后那个**黑色窗口里打印的 `本地地址`**。也可以手动指定端口：
- Windows：在文件夹空白处按住 Shift 右键选「在此处打开 PowerShell / 终端」，运行 `.\start-think-replay.bat --port 5200`
- 命令行启动：`node bin/think-replay.js serve --port 5200`

**Q3：macOS 双击 `start-think-replay.command` 提示「无权限」或打不开？**
GitHub 下载的 ZIP 在部分解压方式下会丢掉可执行权限。在终端里进入解压目录，执行一次下面这行（之后直接双击就能用）：
```bash
chmod +x start-think-replay.command
```
首次若被系统安全提示拦截，右键点文件选「打开」，再点「打开」确认即可。

**Q4：点「中文」翻译很慢，或者提示 `被限流 (429)` / `连接超时`？**
免费公共翻译接口偶尔会限流。默认链路是 Edge 优先、失败后冷却 25 秒并自动换 Google（Google 直连不通还会自动试 `127.0.0.1:7890` 代理）。已经翻译过并存进缓存的内容再次点击是**秒开、不联网**的。遇到报错提示旁边有重试按钮，稍等半分钟再点通常就恢复了。

**Q5：为什么有些条目没有「中文」按钮？**
以下情况故意不提供机翻：已经是目标语言的文本、纯代码或很短的文本、**文件内容（Read 的文件原样代码展示，避免翻译坏代码）**；离线导出的 HTML 里没有内嵌该条译文的条目也不显示按钮（发给别人之前想让它能切中文，先在本机打开预翻译跑完或手动点翻译一遍再导出）。

**Q6：为什么会话里提到的图片显示「离线不可看」或加载失败？**
出于安全考虑，工具只预览「在这条会话的工具参数或输出里真实出现过、且本机磁盘上仍然存在」的图片（防任意路径读取），单张超过 12MB 也不打包。图片已经被你清理掉时自然无法预览；离线导出的单文件 HTML 为了保证体积小、单文件就能发，**不内嵌图片**。

**Q7：支持 Claude Code / Codex / OpenCode 吗？**
界面和内核是插件化设计，和具体 Agent 解耦。目前内置并实测了 **WorkBuddy** 和 **WorkBuddy AI** 两个适配器；其他 Agent 只要你按 **[适配器开发指南](docs/adapters.md)** 写一个几十到一两百行的适配器注册进去，首页 Agent 侧栏、筛选、导出、实时跟随都会自动支持。

**Q8：我能不能 `npm start -- --host 0.0.0.0` 让它在局域网内网给大家一起用？**
技术上可以改 `--host`，但**强烈不建议**：工具没有登录鉴权，同网段任何人都能看到你本机所有会话并下载原始日志，还会消耗你的翻译额度。自己用保持默认 `127.0.0.1`；给别人看请用「导出网页」发文件。

## 进阶文档

想深入了解内部实现或扩展第二个 Agent，看这几篇就够了：

- **[架构、统一 Trace 数据契约与接口说明](docs/architecture.md)**：字段映射、轮次与内部事件切分、摘要与报错恢复判定、译文缓存与打码细节、全部 HTTP 路由
- **[新增一个 Agent 适配器](docs/adapters.md)**：适配器最小契约、模板代码、常见坑（如把 `<task-notification>` 误算成用户提问）

核心链路一句话概括（具体契约见上面两篇文档）：

```
本机 JSONL 会话文件  →  适配器解析为归一事件  →  buildTrace 组装 Trace  →  本地 HTTP 服务  →  纯静态网页展示
```

## 开发、测试与截图复现

```bash
npm test
```

- **零运行时依赖**：只用 Node 内置模块，不需要 `npm install` 拉任何运行库（测试同样不需要联网）。
- **单元测试**：当前 `npm test` **20/20 通过**（涵盖轮次与内部事件切分、工具配对、语言判断与代码块保护、Edge 批量合并与冷却熔断、哈希分文件缓存与旧缓存迁移、密钥打码、离线导出内嵌已缓存译文及打码后不误命中缓存的安全校验等）。
- **端到端验证**：在本机用 Playwright + Edge headless 实测过：双击 `.bat` 在 PATH 仅有 Node 10 的环境下自动借用 WorkBuddy Node 启动；浏览器 `offline: true` 完全断网通过 `file://` 打开离线 HTML 切中文/英文译文且零网络请求；首页筛选搜索、只看重点、Diff 跳转、预翻译秒切零请求等用例全绿。
- **合成数据与截图复现**：`test/fixtures/`、`examples/demo/` 与 README 所有截图全部是合成内容（模型名 `Demo-Model-1`），不含任何真实会话。重拍 README 截图：

  ```bash
  npm i --no-save playwright-core     # 仅截图工具需要，不会写进项目依赖
  node scripts/shoot-docs.mjs
  ```

  脚本会自动在临时端口起服务、临时生成 60 组大会话、预热演示译文，截完 12 张图后自动清理临时目录和进程。

## 路线图与参与贡献

- [x] 内置 WorkBuddy、WorkBuddy AI 适配器与 Agent 侧栏筛选
- [x] 30 秒摘要卡、「只看重点」、报错恢复判定（已跑通 / 需留意）
- [x] 文件改动红绿 Diff 与汇总页、真实提问与内部循环分层
- [x] 逐条中英译文 + 多源免费翻译（Edge 优先）+ 后台预翻译与持久缓存
- [x] 导出离线网页（默认打码 + 内嵌已缓存译文）、拖入 `.jsonl` 本地导入、双击启动脚本
- [ ] Claude Code / Codex / OpenCode 适配器
- [ ] 文件改动的 SHA-256 校验值、视频内嵌预览、深色主题

欢迎通过 Issue 提想法或反馈问题，也欢迎直接提交新的 Agent 适配器 PR。

## License

[MIT](LICENSE)
