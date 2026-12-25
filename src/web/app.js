/* think-replay · 思考回放 —— 执行记录页
 * 信息层次仿「笔迹实验室 · 执行记录」：顶栏工具 → 标题区 + 轨迹缩略 → 提示条 → 记录目录 / 记录列表（按组展开）→ 条目正文（命令深色块 / 输出 / 字段）
 * 纯静态、无依赖、无构建；在线模式读本地 API，离线模式读 window.__TRACE__。
 */
(() => {
  'use strict';

  const OFFLINE = !!window.__OFFLINE__;
  const app = document.getElementById('app');
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ============================================================
  //  i18n —— 「说明语言」：界面说明文案中 / EN，记录正文保持原文
  // ============================================================
  const DICT = {
    zh: {
      docTitleHome: '思考回放 · think-replay',
      docTitleRecord: '执行记录',
      lang: '说明语言',
      preTrLabel: '后台预翻译',
      preTrTitle: '后台自动预翻译「思考 / 回复 / 提问」的外文并永久存在本机：优先微软 Edge 免费通道，失败自动换 Google；多条合并批量请求。预翻译只悄悄填缓存、不会替换你正在看的原文，你点「中文」时秒切。开启期间这些文本会提前发给翻译源；关掉后只在手动点译文时才翻译。',
      preTrReadyShort: '译文已就绪',
      preTrProgressShort: '已备 {done}/{total}',
      preTrDisabledToast: '翻译服务未开启，已停止后台预翻译',
      trKindThinking: '思考过程 · 译文',
      trKindReply: '回复 · 译文',
      trKindOutput: '执行输出 · 译文',
      trKindUser: '提问 · 译文',
      trTitle: '只翻译这一条（只发送该条文本给翻译源；原文始终保留）',
      trLoading: '正在翻译…',
      trFailed: '翻译失败',
      trRetry: '重试',
      trSame: '原文已是中文',
      trProviderGoogle: 'Google 翻译',
      trProviderEdge: '微软翻译',
      trProviderLocal: '本机离线翻译',
      trLocalDownloading: '正在准备浏览器离线模型…',
      trProviderLlm: 'LLM',
      trProviderCache: '本地缓存',
      trAutoNote: '自动翻译',
      hideMarked: '隐藏已标记',
      scope: '记录范围',
      scopeAll: '全部记录',
      scopeGroup: '仅第 {n} 轮',
      exportJson: '导出 JSON',
      exportJsonTitle: '导出 JSON：给程序或排查问题用的完整结构化数据',
      moreActions: '更多',
      exportMdBtn: '导出 Markdown',
      preTrShort: '预翻译',
      dgExpandBtn: '展开摘要',
      dgCollapseBtn: '收起摘要',
      dgJumpLastShort: '最后答复',
      dgBarMetaShort: '{turns} 轮 · 改 {files} 文件 · 未解决 {err}',
      dgBarOk: '顺利完成',
      dgBarOkRec: '完成（中途 {n} 次报错已跑通）',
      dgBarWarn: '有 {n} 处报错未跑通，需留意',
      dgBarRunning: 'AI 正在处理中',
      dgBarNoReply: '尚无最终答复',
      exportHtml: '导出网页',
      exportHtmlTitle: '导出单个 HTML 文件：发给同事，双击离线就能看（自动打码密钥、内嵌已缓存译文，不含图片）',
      rawFile: '原始文件包',
      rawFileTitle: '下载原始记录包（zip：原始日志 + 相关图片）',
      help: '使用说明',
      linkCopied: '页面链接已复制',
      exportHtmlToast: '正在生成离线网页…',
      fontDown: '缩小文字',
      fontUp: '放大文字',
      homeH1: 'AI 刚才',
      homeH1Em: '做了什么？',
      homeSub: '本机找到 {n} 个对话 · 来自 {agents} · 挑一个，先看结论、改动和报错',
      agentLabel: 'Agent',
      agentAll: '全部',
      homeRailNote: '按 Agent 筛选对话；只读本机数据，不会上传。',
      homeEmptyTitle: '还没有找到对话记录',
      homeEmptyStep1: '打开 WorkBuddy 随便聊一句，或让它跑一个任务',
      homeEmptyStep2: '回到这里点「刷新」；还没出现就看看左侧的 Agent 筛选',
      homeEmptyHint: '本工具只读本机记录，不会上传任何内容。',
      homeEmptyAgent: '这个 Agent 还没有对话记录。',
      homeEmpty: '还没有找到对话记录。',
      homeRefresh: '刷新',
      homeSearchPh: '搜标题、你问过的话、工作区…',
      demoBtn: '看示例',
      demoBtnTitle: '打开内置的合成示例对话，先体验一下（不含真实数据）',
      demoUnavailable: '没有找到内置示例数据',
      homeEmptyDemo: '先看一个示例对话 →',
      cardTurns: '{n} 轮对话',
      cardFiles: '改了 {n} 个文件',
      cardFilesNone: '没改文件',
      cardFailed: '出错 {n} 次',
      cardNoFail: '没记录到报错',
      cardInternal: '内部续跑 {n} 次',
      cardDuration: '用时 {d}',
      dgKicker: '30 秒看懂',
      dgTitle: '先看结论：这次对话干了什么',
      dgOutcomeOk: '顺利完成：没有遇到失败的命令或工具，最后给出了答复',
      dgOutcomeWarn: '过程里出现过 {n} 次报错，最后仍给出了答复（可逐条点开看）',
      dgOutcomeStuck: '有 {stuck} 处报错之后没再跑通，建议点下面看看（标记「需留意」的）',
      dgOutcomeStuckWithRec: '有 {stuck} 处报错之后没再跑通（需留意）；另有 {rec} 次中途报错后来已跑通',
      dgOutcomeRecovered: '中途出现过 {n} 次报错，但后面都跑通了，最后也给出了答复',
      dgStuckBadge: '需留意',
      dgRecBadge: '已跑通',
      dgStuckTip: '这次失败之后，再没有成功的命令或工具执行',
      dgFactErrorsStuckLabel: '需要留意的报错',
      dgFactErrorsClean: '没留下未解决的报错',
      dgRecTip: '这次失败之后，后续步骤已成功跑通',
      dgOutcomeNoReply: '对话停在半路，还没有最终答复',
      dgOutcomeRunning: 'AI 正在处理这次任务，结果还没出来',
      dgMeta: '{turns} 轮对话 · 用时 {dur}{internal}',
      dgMetaInternal: ' · 内部续跑 {n} 次',
      dgFactTurns: '真实提问',
      dgFactTurnsUnit: '轮',
      dgFactFiles: '改过的文件',
      dgFactFilesUnit: '个',
      dgFactCmd: '命令 / 工具',
      dgFactCmdUnit: '次',
      dgFactCmdSub: '其中命令 {n} 条',
      dgFactErrors: '报错',
      dgFactErrorsUnit: '次',
      dgFactErrorsNone: '没有记录到',
      dgFinalCap: 'AI 最后说',
      dgFinalCapRunning: 'AI 最近一次回复',
      dgFinalEmpty: '还没有最终答复',
      dgFinalBtn: '看完整答复',
      dgFilesCap: '改过的文件',
      dgFilesEmpty: '没有修改文件（只读取或执行了命令）',
      dgFilesMore: '还有 {n} 个，见「文件与校验值」',
      dgFileCount: '改 / 写 {n} 次',
      dgOpW: '写',
      dgOpE: '改',
      dgErrorsCap: '出错的地方',
      dgErrorsEmpty: '记录里没有失败的命令或工具',
      dgErrorsMore: '查看全部 {n} 条报错',
      dgKeyBtn: '只看重点（{n} 条）',
      dgKeyOn: '正在只看重点 · 点此看全部',
      dgCopyLink: '复制本页链接',
      dgExport: '导出网页发给同事',
      dgExportSub: '离线单文件，自动打码常见密钥，内嵌已缓存译文（不含图片）',
      exportRedactedToast: '已导出，并自动打码 {n} 处疑似密钥',
      exportDoneToast: '已导出（未发现需打码的密钥）',
      diffTitle: '改了什么（红删绿增）',
      diffReplaceAll: '替换所有匹配处',
      diffWriteCap: '写入的内容',
      diffLines: '{n} 行',
      diffPreviewCap: '内容较长，先预览前 {n} 行，完整内容见下方记录字段',
      diffSkip: '… 中间 {n} 行相同，已折叠 …',
      rawArgsToggle: '查看原始参数 JSON',
      filesChangedCap: '改过的文件（{n}）',
      filesReadCap: '只读过的文件（{n}）',
      filesOpsJump: '跳到这次改动',
      fhChangedCol: '改动记录',
      homeFilterAll: '全部',
      homeFilterRunning: '进行中',
      homeFilterFailed: '有报错',
      homeFilterChanged: '改过文件',
      homeSortRecent: '最近更新',
      homeSortFailed: '报错最多',
      homeSortFiles: '改动最多',
      homeSortDur: '用时最长',
      homeSortLabel: '排序',
      homeNoMatchFilter: '没有符合当前筛选或搜索条件的对话。',
      homeClearFilter: '清除筛选与搜索',
      homeImportBtn: '导入日志',
      homeImportTitle: '打开别人发给你的 WorkBuddy 会话文件（.jsonl），只在本地解析',
      importReading: '正在读取并解析日志…',
      importOk: '已导入，正在打开…',
      importFail: '导入失败：',
      dropTitle: '松开鼠标，查看这份 Agent 日志',
      dropSub: '支持 WorkBuddy / WorkBuddy AI 的 .jsonl 文件；只在你的电脑上解析，不上传到外网',
      cardAsk: '问',
      cardAns: '答',
      markOff: '标个重点（方便之后找回）',
      markOn: '取消重点标记',
      dgKeyChip: '只看重点',
      dgKeyChipOn: '看全部',
      recordSuffix: '执行记录',
      crumbBack: '会话回看',
      live: '实时跟随',
      heroLinkLast: '最后答复',
      heroLinkFirst: '最早输入',
      heroLinkTech: '技术对照',
      overviewTag: '全程节奏图',
      overviewLink: '看大图',
      thumbAlt: '整段对话的步骤节奏图',
      notice: '先看上面的结论就够了；想核对细节，展开任意一条看原文。左边按你的真实提问分轮，AI 内部自动续跑会缩进挂在对应轮次下。',
      sourceLink: '查看来源与缺项',
      railTitle: '记录目录',
      railSummary: '{turns} 轮对话 · {internal} 次内部',
      railSummaryNoInternal: '{turns} 轮对话',
      internalBadge: '内部',
      internalSubBadge: '内部 {n}',
      internalPhase: '内部 #{n}',
      internalTask: '后台任务通知',
      internalSummary: '上下文摘要',
      internalSummaryDesc: '上下文已压缩，以下是续接前文用的摘要',
      internalOther: 'Agent 内部事件',
      internalCount: '内部事件 {n}',
      internalPreviewNote: '仅预览前 4000 字（复制或原始文件可看全文）',
      heroInternalFragment: '，其中 AI 内部自动续跑 {n} 次',
      tagInternal: '内部',
      catInternal: '内部',
      statInternal: '内部事件',
      allRecords: '全部记录',
      railAllBadge: '全',
      techTitle: '技术对照',
      filesTitle: '文件改动',
      railNote: '记录和文件包含本机路径与工具输出，对外分享前请先检查隐私。',
      searchPh: '搜索对话、命令、解释或输出',
      expandAll: '展开全部',
      collapseAll: '收起全部',
      showMore: '显示更多',
      unitEntries: '条',
      unitTurns: '轮',
      unitSteps: '步',
      unitChars: '字',
      catAll: '全部',
      catDialog: '对话',
      catThinking: '思考',
      catCommand: '命令',
      catFile: '文件',
      catTool: '工具',
      catMedia: '图片与视频',
      catCollab: '协作',
      catFailed: '出错',
      tagUser: '用户',
      tagReply: '答复',
      tagThinking: '思考',
      tagCommand: '命令',
      tagFile: '文件',
      tagTool: '工具',
      tagMedia: '图片',
      tagImage: '看图',
      tagVideo: '视频',
      tagCollab: '协作',
      tagNote: '备注',
      statusOk: '成功',
      statusFail: '失败',
      statusRunning: '运行中',
      exitCode: '退出码',
      cmdCap: '原命令 · shell 记录',
      argsCap: '工具参数',
      outputCap: '执行输出',
      noOutput: '（无输出）',
      expandExplain: '展开解释',
      fields: '查看记录字段',
      fieldsHide: '收起记录字段',
      copy: '复制',
      copied: '已复制',
      anchorCopied: '已复制链接',
      revealPrompt: '查看含系统注入的完整提问',
      promptInjected: '系统注入 {n} 字 · 已折叠',
      turnN: '第 {n} 轮',
      groupDesc: '用户提问：「{q}」 · 本轮 {steps} 条记录 · 用时 {dur}',
      heroDesc: '共 {turns} 轮真实提问、{steps} 条记录{internal}；模型 {model}；{start} 至 {end}。想核对细节，展开下面的条目即可。',
      ovHeader: '思考回放 · 轨迹图',
      ovEmpty: '这次会话还没有步骤',
      ovFooter: '本机生成',
      listEmpty: '没有匹配的记录。试试换关键词，或切回「全部」分类。',
      markOn: '取消标记（开启「隐藏已标记」后会被隐藏）',
      markOff: '标记此条（开启「隐藏已标记」后会隐藏）',
      videoNa: '视频文件（本轮暂不支持内嵌预览）：',
      mediaOffline: '离线文件中不包含媒体文件',
      mediaOpen: '点开放大预览',
      lbHint: '滚轮缩放 · 拖拽移动 · 双击 1:1 / 适应 · Esc 关闭',
      lbSave: '保存 PNG',
      lbSaveImg: '保存图片',
      statEntries: '记录总数',
      statThinking: '思考',
      statDialog: '对话',
      statCommands: '命令',
      statFiles: '文件',
      statTools: '工具',
      statMedia: '图片与视频',
      statCollab: '协作',
      statFailed: '出错',
      statTurns: '轮次',
      statSpan: '真实跨度',
      statModel: '模型',
      statMarked: '已标记',
      toolTableTitle: '工具调用',
      typeDistTitle: '类型分布',
      thTool: '工具 / 函数',
      thCount: '次数',
      thTime: '总耗时',
      thAvg: '平均',
      thFail: '失败',
      filesNote: '把这次对话里改过的文件集中放在一起，直接看每次改了哪几行（红删绿增）；只读过的文件列在下方。',
      filesEmpty: '记录里没有出现文件路径。',
      fhPath: '文件',
      fhOps: '操作',
      fhCount: '次数',
      fhLast: '最近条目',
      fhHash: '校验值',
      exportMd: '导出 Markdown',
      synced: '已同步最新内容',
      errNotFound: '找不到这个会话（可能已被清理或移动）',
      errLoad: '加载失败',
      backHome: '返回会话列表',
      opRead: '读',
      opWrite: '写',
      opEdit: '改',
      docUnit: '条',
    },
    en: {
      docTitleHome: 'ThinkReplay · think-replay',
      docTitleRecord: 'Execution Record',
      lang: 'UI language',
      preTrLabel: 'Pre-translate',
      preTrTitle: 'Translate thinking, replies and prompts in the background into permanent local cache (Microsoft Edge first, Google fallback, batched). Pre-translated text is cached silently — your screen does not change until you click the translation button. Text is sent to the translator ahead of time while this is on.',
      preTrReadyShort: 'All ready',
      preTrProgressShort: '{done}/{total} ready',
      preTrDisabledToast: 'Translator is disabled — background pre-translation stopped',
      trKindThinking: 'Thinking · Translation',
      trKindReply: 'Reply · Translation',
      trKindOutput: 'Output · Translation',
      trKindUser: 'Prompt · Translation',
      trTitle: 'Translate this entry only (only its text is sent to the translator; the original is kept)',
      trLoading: 'Translating…',
      trFailed: 'Translation failed',
      trRetry: 'Retry',
      trSame: 'Already in English',
      trProviderGoogle: 'Google Translate',
      trProviderEdge: 'Microsoft',
      trProviderLocal: 'On-device',
      trLocalDownloading: 'Preparing on-device model…',
      trProviderCache: 'local cache',
      trProviderLlm: 'LLM',
      trProviderCache: 'local cache',
      trAutoNote: 'auto-translated',
      hideMarked: 'Hide flagged',
      scope: 'Scope',
      scopeAll: 'All entries',
      scopeGroup: 'Turn {n} only',
      exportJson: 'Export JSON',
      exportJsonTitle: 'Export JSON: full structured data for scripts or debugging',
      moreActions: 'More',
      exportMdBtn: 'Export Markdown',
      preTrShort: 'Pre-translate',
      dgExpandBtn: 'Expand summary',
      dgCollapseBtn: 'Collapse summary',
      dgJumpLastShort: 'Final reply',
      dgBarMetaShort: '{turns} turns · {files} files · {err} open',
      dgBarOk: 'Completed smoothly',
      dgBarOkRec: 'Done ({n} mid-run errors recovered)',
      dgBarWarn: '{n} unresolved error(s) to check',
      dgBarRunning: 'AI is still working',
      dgBarNoReply: 'No final reply yet',
      exportHtml: 'Share page',
      exportHtmlTitle: 'Export one HTML file: send it to a colleague and they can open it offline (images not embedded)',
      rawFile: 'Raw bundle',
      rawFileTitle: 'Download the raw bundle (zip: original log + referenced images)',
      help: 'Help',
      linkCopied: 'Page link copied',
      exportHtmlToast: 'Preparing offline page…',
      fontDown: 'Smaller text',
      fontUp: 'Larger text',
      homeH1: 'What did your AI',
      homeH1Em: 'just do?',
      homeSub: '{n} conversations found on this machine · from {agents} · pick one to see the outcome, changes and errors first',
      agentLabel: 'Agents',
      agentAll: 'All',
      homeRailNote: 'Filter conversations by agent. Local only — nothing leaves this machine.',
      homeEmptyTitle: 'No conversations found yet',
      homeEmptyStep1: 'Open WorkBuddy and chat once, or let it run a task',
      homeEmptyStep2: 'Come back and click Refresh; if it still does not appear, check the agent filter on the left',
      homeEmptyHint: 'This tool only reads local records and never uploads anything.',
      homeEmptyAgent: 'No conversations for this agent yet.',
      homeEmpty: 'No conversations found yet.',
      homeRefresh: 'Refresh',
      homeSearchPh: 'Search titles, what you asked, workspace…',
      demoBtn: 'Try demo',
      demoBtnTitle: 'Open a built-in synthetic sample conversation to try the viewer (no real data)',
      demoUnavailable: 'Built-in demo data not found',
      homeEmptyDemo: 'Try a sample conversation →',
      cardTurns: '{n} turns',
      cardFiles: '{n} files changed',
      cardFilesNone: 'No file changes',
      cardFailed: '{n} errors',
      cardNoFail: 'No errors recorded',
      cardInternal: '{n} internal runs',
      cardDuration: 'took {d}',
      dgKicker: '30-second read',
      dgTitle: 'The gist: what happened in this conversation',
      dgOutcomeOk: 'Completed smoothly: no failed commands or tools, and a final reply was given',
      dgOutcomeWarn: '{n} errors occurred along the way, and a final reply was still given (click to inspect each)',
      dgOutcomeStuck: '{stuck} error(s) were never followed by a successful run — check the “Check” items below',
      dgOutcomeStuckWithRec: '{stuck} error(s) were never followed by a successful run (check below); {rec} earlier ones recovered',
      dgOutcomeRecovered: '{n} error(s) happened along the way, but later steps ran through and a final reply was given',
      dgStuckBadge: 'Check',
      dgRecBadge: 'Recovered',
      dgStuckTip: 'No successful command or tool ran after this failure',
      dgFactErrorsStuckLabel: 'Errors needing attention',
      dgFactErrorsClean: 'no unresolved errors left',
      dgRecTip: 'Later steps ran successfully after this failure',
      dgOutcomeNoReply: 'The conversation stopped before a final reply',
      dgOutcomeRunning: 'The AI is still working on this task; no result yet',
      dgMeta: '{turns} turns · took {dur}{internal}',
      dgMetaInternal: ' · {n} internal runs',
      dgFactTurns: 'Real prompts',
      dgFactTurnsUnit: 'turns',
      dgFactFiles: 'Files changed',
      dgFactFilesUnit: 'files',
      dgFactCmd: 'Commands / tools',
      dgFactCmdUnit: 'calls',
      dgFactCmdSub: 'incl. {n} commands',
      dgFactErrors: 'Errors',
      dgFactErrorsUnit: 'errors',
      dgFactErrorsNone: 'none recorded',
      dgFinalCap: 'The AI concluded',
      dgFinalCapRunning: 'Latest from the AI',
      dgFinalEmpty: 'No final reply yet',
      dgFinalBtn: 'Read full reply',
      dgFilesCap: 'Files changed',
      dgFilesEmpty: 'No files were modified (only reads or commands)',
      dgFilesMore: '{n} more — see Files & checksums',
      dgFileCount: '{n} edits/writes',
      dgOpW: 'W',
      dgOpE: 'E',
      dgErrorsCap: 'Where it went wrong',
      dgErrorsEmpty: 'No failed commands or tools recorded',
      dgErrorsMore: 'Show all {n} errors',
      dgKeyBtn: 'Key moments only ({n})',
      dgKeyOn: 'Key moments only · click to show all',
      dgCopyLink: 'Copy page link',
      dgExport: 'Export page to share',
      dgExportSub: 'One offline HTML file, common secrets redacted, cached translations embedded (no images)',
      exportRedactedToast: 'Exported · {n} possible secret(s) redacted',
      exportDoneToast: 'Exported (no obvious secrets found)',
      diffTitle: 'What changed (red removed, green added)',
      diffReplaceAll: 'Replace all matches',
      diffWriteCap: 'Content written',
      diffLines: '{n} lines',
      diffPreviewCap: 'Previewing first {n} lines; see record fields for full content',
      diffSkip: '… {n} unchanged lines skipped …',
      rawArgsToggle: 'View raw argument JSON',
      filesChangedCap: 'Files changed ({n})',
      filesReadCap: 'Files only read ({n})',
      filesOpsJump: 'Jump to this change',
      fhChangedCol: 'Changes',
      homeFilterAll: 'All',
      homeFilterRunning: 'Running',
      homeFilterFailed: 'With errors',
      homeFilterChanged: 'Files changed',
      homeSortRecent: 'Recently updated',
      homeSortFailed: 'Most errors',
      homeSortFiles: 'Most file changes',
      homeSortDur: 'Longest duration',
      homeSortLabel: 'Sort',
      homeNoMatchFilter: 'No conversations match the current filter or search.',
      homeClearFilter: 'Clear filters & search',
      homeImportBtn: 'Open log file',
      homeImportTitle: 'Open a WorkBuddy session file (.jsonl) someone shared with you — parsed locally only',
      importReading: 'Reading and parsing log…',
      importOk: 'Imported — opening…',
      importFail: 'Import failed: ',
      dropTitle: 'Drop the file to inspect this agent log',
      dropSub: 'WorkBuddy / WorkBuddy AI .jsonl files. Parsed locally on your machine, never uploaded anywhere else.',
      cardAsk: 'Q',
      cardAns: 'A',
      markOff: 'Bookmark this entry',
      markOn: 'Remove bookmark',
      dgKeyChip: 'Key moments',
      dgKeyChipOn: 'Show all',
      recordSuffix: 'Execution Record',
      crumbBack: 'Session review',
      live: 'Live',
      heroLinkLast: 'Final reply',
      heroLinkFirst: 'First input',
      heroLinkTech: 'Technical view',
      overviewTag: 'Session pace',
      overviewLink: 'Open chart',
      thumbAlt: 'Overall step rhythm of the session',
      notice: 'The gist above is usually enough; to verify, expand any entry to read the original text. The left rail groups by your real prompts, with the AI’s internal auto-continuations nested under each turn.',
      sourceLink: 'Sources & gaps',
      railTitle: 'Record index',
      railSummary: '{turns} turns · {internal} internal',
      railSummaryNoInternal: '{turns} turns',
      internalBadge: 'Internal',
      internalSubBadge: 'Internal {n}',
      internalPhase: 'Internal #{n}',
      internalTask: 'Background task notice',
      internalSummary: 'Context summary',
      internalSummaryDesc: 'Conversation was compacted; this summary carries context forward',
      internalOther: 'Agent internal event',
      internalCount: '{n} internal',
      internalPreviewNote: 'Previewing first 4,000 chars (copy or raw file for full text)',
      heroInternalFragment: ', incl. {n} internal auto-runs',
      tagInternal: 'Internal',
      catInternal: 'Internal',
      statInternal: 'Internal events',
      allRecords: 'All entries',
      railAllBadge: 'All',
      techTitle: 'Technical view',
      filesTitle: 'File changes',
      railNote: 'Records and files contain local paths and tool output — check for privacy before sharing.',
      searchPh: 'Search dialogue, commands, explanations or output',
      expandAll: 'Expand all',
      collapseAll: 'Collapse all',
      showMore: 'Show more',
      unitEntries: 'entries',
      unitTurns: 'turns',
      unitSteps: 'steps',
      unitChars: 'chars',
      catAll: 'All',
      catDialog: 'Dialogue',
      catThinking: 'Thinking',
      catCommand: 'Commands',
      catFile: 'Files',
      catTool: 'Tools',
      catMedia: 'Images',
      catCollab: 'Collab',
      catFailed: 'Failed',
      tagUser: 'User',
      tagReply: 'Reply',
      tagThinking: 'Thinking',
      tagCommand: 'Command',
      tagFile: 'File',
      tagTool: 'Tool',
      tagMedia: 'Image',
      tagImage: 'Image',
      tagVideo: 'Video',
      tagCollab: 'Collab',
      tagNote: 'Note',
      statusOk: 'OK',
      statusFail: 'Failed',
      statusRunning: 'Running',
      exitCode: 'Exit code',
      cmdCap: 'Original command · shell log',
      argsCap: 'Tool arguments',
      outputCap: 'Output',
      noOutput: '(no output)',
      expandExplain: 'Explain this step',
      fields: 'Record fields',
      fieldsHide: 'Hide record fields',
      copy: 'Copy',
      copied: 'Copied',
      anchorCopied: 'Link copied',
      revealPrompt: 'Show full prompt with system context',
      promptInjected: 'system context {n} chars · folded',
      turnN: 'Turn {n}',
      groupDesc: 'User prompt: “{q}” · {steps} entries in this turn · {dur}',
      heroDesc: '{turns} real prompts · {steps} entries{internal}; model {model}; {start} – {end}. Expand any entry below to verify the details.',
      ovHeader: 'think-replay · trace map',
      ovEmpty: 'No steps in this session yet',
      ovFooter: 'generated locally',
      listEmpty: 'No matching entries. Try another keyword or switch back to All.',
      markOn: 'Unflag (hidden when “Hide flagged” is on)',
      markOff: 'Flag this entry (hidden when “Hide flagged” is on)',
      videoNa: 'Video file (inline preview not supported in this run):',
      mediaOffline: 'Media files are not embedded in offline export',
      mediaOpen: 'Click to zoom',
      lbHint: 'Wheel to zoom · drag to pan · double-click 1:1 / fit · Esc to close',
      lbSave: 'Save PNG',
      lbSaveImg: 'Save image',
      statEntries: 'Entries',
      statThinking: 'Thinking',
      statDialog: 'Dialogue',
      statCommands: 'Commands',
      statFiles: 'Files',
      statTools: 'Tools',
      statMedia: 'Images',
      statCollab: 'Collab',
      statFailed: 'Failed',
      statTurns: 'Turns',
      statSpan: 'Wall span',
      statModel: 'Model',
      statMarked: 'Flagged',
      toolTableTitle: 'Tool calls',
      typeDistTitle: 'Distribution',
      thTool: 'Tool / function',
      thCount: 'Calls',
      thTime: 'Total time',
      thAvg: 'Avg',
      thFail: 'Failed',
      filesNote: 'Files modified in this conversation, with line-by-line before/after diffs (red removed, green added). Files only read are listed below.',
      filesEmpty: 'No file paths found in this record.',
      fhPath: 'File',
      fhOps: 'Ops',
      fhCount: 'Count',
      fhLast: 'Last entry',
      fhHash: 'Checksum',
      exportMd: 'Export Markdown',
      synced: 'Synced latest content',
      errNotFound: 'Session not found (it may have been removed or moved)',
      errLoad: 'Failed to load',
      backHome: 'Back to session list',
      opRead: 'read',
      opWrite: 'write',
      opEdit: 'edit',
      docUnit: 'entries',
    },
  };

  const t = (key, vars) => {
    const d = DICT[state.lang] || DICT.zh;
    let s = d[key] != null ? d[key] : DICT.zh[key] != null ? DICT.zh[key] : key;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m));
    return s;
  };

  // ============================================================
  //  小工具
  // ============================================================
  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC_MAP[c]);
  const fmtNum = (n) => (Number(n) || 0).toLocaleString('en-US');
  const fmtDur = (ms) => {
    ms = Math.max(0, Number(ms) || 0);
    if (ms < 1000) return Math.round(ms) + ' ms';
    const s = ms / 1000;
    if (s < 60) return s.toFixed(1) + 's';
    const m = Math.floor(s / 60);
    if (m < 60) return m + 'm' + String(Math.round(s % 60)).padStart(2, '0') + 's';
    const h = Math.floor(m / 60);
    if (h < 24) return h + 'h' + String(m % 60).padStart(2, '0') + 'm';
    return Math.floor(h / 24) + 'd' + (h % 24) + 'h';
  };
  const fmtDurPlain = (ms) => {
    ms = Math.max(0, Number(ms) || 0);
    const sec = Math.round(ms / 1000);
    const en = state.lang === 'en';
    if (sec < 60) return en ? sec + 's' : sec + ' 秒';
    const m = Math.floor(sec / 60);
    const s2 = sec % 60;
    if (m < 60) {
      if (en) return s2 ? m + 'm ' + s2 + 's' : m + 'm';
      return s2 ? m + ' 分 ' + s2 + ' 秒' : m + ' 分钟';
    }
    const h = Math.floor(m / 60);
    const mm = m % 60;
    if (h < 24) {
      if (en) return mm ? h + 'h ' + mm + 'm' : h + 'h';
      return mm ? h + ' 小时 ' + mm + ' 分' : h + ' 小时';
    }
    const d = Math.floor(h / 24);
    return en ? d + 'd ' + (h % 24) + 'h' : d + ' 天 ' + (h % 24) + ' 小时';
  };
  const pad = (n) => String(n).padStart(2, '0');
  const fmtTime = (ms) => {
    const d = new Date(Number(ms) || 0);
    if (isNaN(d.getTime())) return '--:--:--';
    return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  };
  const fmtHM = (ms) => {
    const d = new Date(Number(ms) || 0);
    if (isNaN(d.getTime())) return '--:--';
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  };
  const fmtDateDot = (ms) => {
    const d = new Date(Number(ms) || 0);
    if (isNaN(d.getTime())) return '----------';
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate());
  };
  const oneL = (text, max) => {
    const s = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    return s.length > max ? s.slice(0, Math.max(0, max - 1)).trimEnd() + '…' : s;
  };
  const clip = (text, max) => {
    const s = String(text == null ? '' : text);
    if (max <= 0) return '';
    return s.length > max ? s.slice(0, max) + ' …' : s;
  };
  const shortenPath = (p, n) => {
    p = String(p || '');
    if (p.length <= n) return p;
    const head = Math.ceil(n * 0.34);
    return p.slice(0, head) + '…' + p.slice(-(n - head - 1));
  };
  const agentName = (src) => ({ workbuddy: 'WorkBuddy', 'workbuddy-ai': 'WorkBuddy AI', demo: '示例对话', import: '导入的日志', 'claude-code': 'Claude Code', codex: 'Codex' }[src] || src || 'Agent');
  const letterFor = (i) => (i < 26 ? String.fromCharCode(65 + i) : 'G' + (i + 1));
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  /** 极简 Markdown：先转义再替换，不执行任何原始 HTML */
  function mdLite(text) {
    const safe = esc(text == null ? '' : text);
    const parts = safe.split(/```/);
    return parts
      .map((chunk, i) => {
        if (i % 2 === 1) {
          const nl = chunk.indexOf('\n');
          const head = nl > -1 ? chunk.slice(0, nl) : '';
          const body = nl > -1 && /^[a-zA-Z0-9_+-]*$/.test(head.trim()) ? chunk.slice(nl + 1) : chunk;
          return '<pre class="md-code">' + body.replace(/\n$/, '') + '</pre>';
        }
        return chunk
          .replace(/`([^`\n]+)`/g, '<code>$1</code>')
          .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
          .replace(/(^|\n)#{1,3} ([^\n]+)/g, '$1<b class="md-h">$2</b>');
      })
      .join('');
  }

  // ============================================================
  //  状态
  // ============================================================
  const state = {
    lang: 'zh',
    view: 'home', // home | record | error
    trace: null,
    model: null,
    sessions: [],
    adapters: [],
    agentFilter: 'all',
    homeQuery: '',
    homeFilter: 'all',
    homeSort: 'recent',
    // 记录页
    viewMode: 'list', // list | tech | files
    scope: 'all', // 'all' | turnIndex
    phaseScope: null, // 仅看某轮下的某个内部阶段（phaseIndex）
    keyOnly: false,
    cat: 'all',
    q: '',
    hideMarked: false,
    marked: new Set(),
    expanded: new Set(),
    limit: 400,
    fontScale: 100,
    trOn: new Set(), // 正在显示译文的条目 key（逐条切换，默认关）
    preTrEnabled: true,
    digestOpen: true,
    trCache: new Map(), // `${to}::${text}` -> { status, text, provider, error, same }
    thumbUrl: '',
    live: false,
    liveRev: '',
    syncTimer: 0,
    lastSyncToast: 0,
    homeTimer: 0,
    es: null,
    lb: { open: false, scale: 1, x: 0, y: 0, drag: null, dl: '' },
  };

  function savePref(k, v) {
    try {
      localStorage.setItem('think-replay.' + k, v);
    } catch (e) {}
  }
  function loadPref(k, fallback) {
    try {
      const v = localStorage.getItem('think-replay.' + k);
      return v == null ? fallback : v;
    } catch (e) {
      return fallback;
    }
  }

  // ============================================================
  //  记录模型：把 Trace 摊成「组 → 条目」
  // ============================================================
  const FILE_TOOLS = {
    read: 'r', write: 'w', edit: 'e', multiedit: 'e', glob: 'r', grep: 'r', ls: 'r',
    notebookedit: 'e', view_file: 'r', create_file: 'w', edit_file: 'e', read_file: 'r',
    write_file: 'w', str_replace_editor: 'e', apply_patch: 'e',
  };
  const COMMAND_RE = /^(bash|shell|sh|zsh|terminal|exec|exec_command|run_command|shell_command|command)$/i;
  const COLLAB_RE = /^(agent|task|taskcreate|taskupdate|taskget|tasklist|taskoutput|taskstop|sendmessage|teamcreate)$/i;
  const MEDIA_RE = /\.(png|jpe?g|gif|webp|bmp|svg)$/i;
  const VIDEO_RE = /\.(mp4|webm|mov|mkv|avi)$/i;
  const OUT_IMG_RE = /[A-Za-z]:\\[^\s"'<>|*?\r\n]+?\.(?:png|jpe?g|webp|gif|bmp)|(?<![:\w/])\/(?:[^\s"'<>|*?\r\n/]+\/)*[^\s"'<>|*?\r\n/]+?\.(?:png|jpe?g|webp|gif|bmp)/gi;
  const PATH_KEYS = ['file_path', 'filePath', 'path', 'file', 'target_file', 'notebook_path', 'image', 'image_path', 'imagePath'];

  /** 从命令输出里读退出码（WorkBuddy 的 Bash 结果带 `Exit Code: N`） */
  function exitCodeOf(tool) {
    const r = (tool && tool.resultText) || '';
    const m = /Exit Code: *(-?[0-9]+)/i.exec(r);
    return m ? Number(m[1]) : null;
  }

  /** 工具输出 / 参数里提到且看起来是本地图片的路径（最多 6 个，点开会经 /api/media 鉴权） */
  function outImagesOf(e) {
    if (!e.tool) return [];
    const src = ((e.tool.resultText || '') + '\n' + (e.tool.argsText || ''));
    const seen = new Set();
    const out = [];
    OUT_IMG_RE.lastIndex = 0;
    let m;
    while ((m = OUT_IMG_RE.exec(src))) {
      const p = m[0];
      const k = p.toLowerCase();
      if (p === e.media || seen.has(k)) continue;
      seen.add(k);
      if (/^[a-z][a-z0-9+.-]*:\/\//i.test(p)) continue;
      out.push(p);
      if (out.length >= 6) break;
    }
    return out;
  }

  function pathFromArgs(args) {
    if (!args || typeof args !== 'object') return '';
    for (const k of PATH_KEYS) if (typeof args[k] === 'string' && args[k].trim()) return args[k].trim();
    return '';
  }

  function classifyStep(step) {
    if (step.kind === 'internal') return { kind: 'internal', cat: 'internal' };
    if (step.kind === 'thinking') return { kind: 'thinking', cat: 'thinking' };
    if (step.kind === 'reply') return { kind: 'reply', cat: 'dialog' };
    if (step.kind === 'note') return { kind: 'note', cat: 'dialog' };
    const tool = step.tool || {};
    const nm = String(tool.name || 'tool').toLowerCase();
    const args = tool.args && typeof tool.args === 'object' ? tool.args : {};
    const path = pathFromArgs(args);
    if ((path && (MEDIA_RE.test(path) || VIDEO_RE.test(path))) || /viewimage|view_image|read_image|viewvideo|view_video/.test(nm)) {
      const video = (path && VIDEO_RE.test(path)) || /viewvideo|view_video/.test(nm);
      return { kind: 'media', cat: 'media', media: path, video: !!video };
    }
    if (COMMAND_RE.test(nm) || (typeof args.command === 'string' && args.command)) {
      return { kind: 'command', cat: 'command' };
    }
    if (COLLAB_RE.test(nm)) return { kind: 'collab', cat: 'collab' };
    if (FILE_TOOLS[nm] || path) return { kind: 'file', cat: 'file', path };
    return { kind: 'tool', cat: 'tool' };
  }

  function toolVerb(name, lang) {
    const n = String(name || '').toLowerCase();
    const zh = {
      read: '读取', write: '写入', edit: '编辑', multiedit: '编辑', glob: '查找文件', grep: '搜索内容', ls: '列出目录',
      bash: '运行命令', viewimage: '查看图片', view_image: '查看图片', read_image: '查看图片',
      webfetch: '抓取网页', websearch: '搜索网页', taskcreate: '创建任务', taskupdate: '更新任务', toolsearch: '查找工具',
      agent: '委派子任务', taskget: '查看任务', tasklist: '列出任务', taskoutput: '查看任务输出', taskstop: '停止任务', sendmessage: '发送消息', teamcreate: '组建协作',
    };
    const en = {
      read: 'Read', write: 'Write', edit: 'Edit', multiedit: 'Edit', glob: 'Glob', grep: 'Grep', ls: 'List',
      bash: 'Run', viewimage: 'View image', view_image: 'View image', read_image: 'View image',
      webfetch: 'Fetch', websearch: 'Search web', taskcreate: 'Create task', taskupdate: 'Update task', toolsearch: 'Find tools',
      agent: 'Delegate', taskget: 'Get task', tasklist: 'List tasks', taskoutput: 'Task output', taskstop: 'Stop task', sendmessage: 'Message', teamcreate: 'Team',
    };
    const m = lang === 'en' ? en : zh;
    return (m[n] || name || 'tool') + (lang === 'en' ? ' ' : '');
  }

  function briefArgs(tool) {
    const a = tool && tool.args;
    if (!a || typeof a !== 'object') return '';
    for (const k of ['description', 'prompt', 'query', 'url', 'pattern', 'command', 'cmd', 'file_path', 'path']) {
      const v = a[k];
      if (typeof v === 'string' && v.trim()) return oneL(v.replace(/\s+/g, ' '), 30);
    }
    const ks = Object.keys(a);
    if (!ks.length) return '';
    const v = a[ks[0]];
    return typeof v === 'string' ? oneL(v, 30) : '';
  }

  function buildModel(trace) {
    const groups = [];
    const entries = [];
    const byKey = new Map();
    const files = new Map();

    (trace.turns || []).forEach((turn, gi) => {
      const letter = letterFor(gi);
      const group = { index: turn.index, letter, turn, entries: [], phases: [], internalCount: 0 };
      const raw = [];
      if (turn.user) {
        raw.push({ kind: 'user', cat: 'dialog', user: turn.user, step: null, tool: null, at: turn.user.at || turn.startedAt, durationMs: 0, failed: false, _phase: 0 });
      }
      let phaseIdx = 0;
      for (const s of turn.steps || []) {
        // 内部事件（后台任务通知 / 上下文摘要）开启一个新的缩进子阶段，仍属于同一轮用户对话
        if (s.kind === 'internal') {
          phaseIdx++;
          group.internalCount++;
        }
        const c = classifyStep(s);
        const ec = s.tool ? exitCodeOf(s.tool) : null;
        raw.push({
          kind: c.kind,
          cat: c.cat,
          media: c.media || '',
          video: !!c.video,
          path: c.path || '',
          step: s,
          tool: s.tool || null,
          at: s.at,
          durationMs: s.durationMs || 0,
          failed: !!(s.tool && (s.tool.ok === false || (ec !== null && ec !== 0))),
          _phase: phaseIdx,
        });
      }
      const phaseMap = new Map();
      raw.forEach((it, i) => {
        it.key = letter + pad(i + 1);
        it.group = group;
        it.turnIndex = turn.index;
        it.phaseIndex = it._phase;
        delete it._phase;
        let ph = phaseMap.get(it.phaseIndex);
        if (!ph) {
          ph = { index: it.phaseIndex, entries: [], internal: null };
          phaseMap.set(it.phaseIndex, ph);
        }
        ph.entries.push(it);
        if (it.kind === 'internal') ph.internal = it;
        group.entries.push(it);
        entries.push(it);
        byKey.set(it.key, it);
      });
      group.phases = Array.from(phaseMap.values()).sort((a, b) => a.index - b.index);
      if (group.entries.length) groups.push(group);

      for (const e of group.entries) {
        if (e.kind !== 'file' || !e.path) continue;
        const nm = String((e.tool && e.tool.name) || '').toLowerCase();
        const op = FILE_TOOLS[nm] || 'r';
        const f = files.get(e.path) || { path: e.path, r: 0, w: 0, e: 0, count: 0, lastKey: '', lastAt: 0, ops: [] };
        f[op]++;
        if (op === 'w' || op === 'e') f.ops.push(e);
        f.count++;
        f.lastKey = e.key;
        f.lastAt = e.at;
        files.set(e.path, f);
      }
    });

    const model = { groups, entries, byKey, files: Array.from(files.values()).sort((a, b) => b.count - a.count) };
    model.digest = computeDigest(model, trace);
    return model;
  }

  // ============================================================
  //  「30 秒看懂」摘要：从记录里本地汇总，不调用模型
  // ============================================================
  function stripMdBrief(text, max) {
    let s = String(text || '');
    s = s
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/^\s{0,3}#{1,6}\s+/gm, '')
      .replace(/^\s*\|?[\s:|-]+\|?\s*$/gm, ' ')
      .replace(/^\s*[-*]\s+/gm, ' · ')
      .replace(/[*_`~>|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return oneL(s, max);
  }

  function computeDigest(model, trace) {
    const entries = model.entries;
    const users = entries.filter((e) => e.kind === 'user');
    const replies = entries.filter((e) => e.kind === 'reply' && e.step && String(e.step.text || '').trim());
    const lastReply = replies.length ? replies[replies.length - 1] : null;
    const failures = entries.filter((e) => e.failed);
    // 判断报错后来有没有跑通：向后看是否还有成功的命令/工具执行（同工具成功过更说明已恢复）
    const isExec = (x) => !!(x.tool && (x.kind === 'command' || x.kind === 'file' || x.kind === 'tool' || x.kind === 'collab' || x.kind === 'media'));
    const suffixOk = new Array(entries.length + 1).fill(false);
    const laterToolOk = new Set();
    for (let i = entries.length - 1; i >= 0; i--) {
      const x = entries[i];
      const okExec = isExec(x) && !x.failed;
      suffixOk[i] = suffixOk[i + 1] || okExec;
      if (x.failed && x.tool) {
        const tn = x.tool.name || '';
        x.recovery = okExec || suffixOk[i] || laterToolOk.has(tn) ? 'recovered' : 'stuck';
        x.retryOk = laterToolOk.has(tn);
      } else {
        x.recovery = '';
      }
      if (okExec && x.tool) laterToolOk.add(x.tool.name || '');
    }
    const stuckFailures = failures.filter((e) => e.recovery === 'stuck');
    const recoveredFailures = failures.filter((e) => e.recovery !== 'stuck');
    const changed = new Map();
    for (const e of entries) {
      if (e.kind !== 'file' || !e.path) continue;
      const nm = String((e.tool && e.tool.name) || '').toLowerCase();
      const op = FILE_TOOLS[nm] || 'r';
      if (op !== 'w' && op !== 'e') continue;
      let f = changed.get(e.path);
      if (!f) {
        f = { path: e.path, count: 0, w: 0, e: 0, firstKey: e.key, lastKey: e.key, lastAt: e.at };
        changed.set(e.path, f);
      }
      f.count++;
      f[op]++;
      f.lastKey = e.key;
      f.lastAt = e.at;
    }
    const files = Array.from(changed.values()).sort((a, b) => b.lastAt - a.lastAt);
    const keyKeys = new Set();
    for (const e of users) keyKeys.add(e.key);
    for (const e of failures) keyKeys.add(e.key);
    for (const f of files) {
      keyKeys.add(f.lastKey);
      keyKeys.add(f.firstKey);
    }
    if (lastReply) keyKeys.add(lastReply.key);
    if (!lastReply && entries.length) keyKeys.add(entries[entries.length - 1].key);
    const tools = entries.filter((e) => e.kind === 'command' || e.kind === 'file' || e.kind === 'tool' || e.kind === 'collab' || e.kind === 'media');
    const meta = (trace && trace.session) || {};
    const counts = meta.counts || {};
    return {
      turns: counts.turns != null ? counts.turns : users.length,
      internal: counts.internal || 0,
      commands: entries.filter((e) => e.kind === 'command').length,
      toolCalls: tools.length,
      failures,
      stuckFailures,
      recoveredFailures,
      files,
      lastReply,
      lastReplyText: lastReply ? stripMdBrief(lastReply.step.text, 190) : '',
      keyKeys,
      durationMs: meta.durationMs || 0,
      endedAt: meta.endedAt || 0,
    };
  }

  function countsOf(entries) {
    const c = { all: entries.length, dialog: 0, thinking: 0, command: 0, file: 0, tool: 0, collab: 0, media: 0, internal: 0, failed: 0 };
    for (const e of entries) {
      if (c[e.cat] != null) c[e.cat]++;
      if (e.failed) c.failed++;
    }
    return c;
  }

  // ---------- 内部事件文案 ----------
  function decodeEntities(s) {
    return String(s == null ? '' : s)
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&');
  }
  function internalInfo(e) {
    const text = (e && e.step && e.step.text) || '';
    const kind = (e && e.step && e.step.internalKind) || 'other';
    if (kind === 'task') {
      const st = /<status>\s*([^<]+?)\s*<\/status>/i.exec(text);
      const rawStatus = st ? st[1].trim() : '';
      let status = '';
      if (/fail|error/i.test(rawStatus)) status = t('statusFail');
      else if (/complete|success|ok/i.test(rawStatus)) status = t('statusOk');
      else status = rawStatus;
      let summary = '';
      const sm = /<summary>([\s\S]*?)<\/summary>/i.exec(text) || /<summary>([^<]+)/i.exec(text);
      if (sm) summary = decodeEntities(sm[1].replace(/\s+/g, ' ').trim());
      return { kind, label: t('internalTask'), status, rawStatus, summary, text };
    }
    if (kind === 'summary') {
      return { kind, label: t('internalSummary'), status: '', rawStatus: '', summary: t('internalSummaryDesc'), text };
    }
    return { kind, label: t('internalOther'), status: '', rawStatus: '', summary: oneL(text, 80), text };
  }

  function internalRailLabel(e) {
    return internalInfo(e).label;
  }

  // ---------- 条目文案 ----------
  function summaryOf(e) {
    if (e.kind === 'internal') {
      const info = internalInfo(e);
      return info.label + (info.status ? ' · ' + info.status : '') + (info.summary && info.kind !== 'summary' ? ' · ' + oneL(info.summary, 40) : '');
    }
    const lang = state.lang;
    if (e.kind === 'user') return (lang === 'en' ? 'Prompt: ' : '提问：') + oneL(e.user.text || '', 34);
    if (e.kind === 'thinking' || e.kind === 'reply' || e.kind === 'note') return oneL(e.step && e.step.text, 44);
    const name = (e.tool && e.tool.name) || 'tool';
    const p = String(e.path || e.media || '').split(/[\\/]/).pop() || '';
    if (e.kind === 'command') {
      const a = e.tool && e.tool.args && typeof e.tool.args === 'object' ? e.tool.args : {};
      const cmd = a.command || a.cmd || (e.tool && e.tool.argsText) || '';
      return oneL(String(cmd), 44);
    }
    if (e.kind === 'file' || e.kind === 'media') return (toolVerb(name, lang) + (p ? ' ' + p : '')).trim();
    return oneL(name + (briefArgs(e.tool) ? ' · ' + briefArgs(e.tool) : ''), 44);
  }

  function metaOf(e) {
    if (e.kind === 'user' || e.kind === 'reply' || e.kind === 'note') return '';
    return e.durationMs > 0 ? fmtDur(e.durationMs) : '';
  }

  function commandPurposeOf(rawCmd, lang) {
    const c = String(rawCmd || '');
    const en = lang === 'en';
    const table = [
      [/\bnpm\s+(?:run\s+)?test\b|\bpytest\b|\bjest\b|\bvitest\b|\bgo\s+test\b/, en ? 'Run automated tests to check nothing broke' : '跑自动化测试，检查改动有没有把功能弄坏'],
      [/\bnpm\s+(?:ci|i|install)\b|\byarn\s+install\b|\bpnpm\s+install\b|\bpip\s+install\b/, en ? 'Install third-party packages the project depends on' : '安装项目需要的依赖包（第三方组件）'],
      [/\btsc\b|\btypecheck\b|\bmypy\b/, en ? 'Type-check the code for type errors' : '做类型检查，看代码里的类型有没有写错'],
      [/\beslint\b|\bprettier\b|\bruff\b|\bflake8\b|\blint\b/, en ? 'Check code style and common pitfalls' : '做代码规范检查（格式和潜在问题）'],
      [/\bgit\s+status\b/, en ? 'See which files have been modified' : '查看工作区里哪些文件被修改过'],
      [/\bgit\s+diff\b/, en ? 'Inspect exact line-by-line code changes' : '查看代码具体改了哪些行'],
      [/\bgit\s+log\b/, en ? 'View recent commit history' : '查看最近的提交历史'],
      [/\bgit\s+(?:add|commit)\b/, en ? 'Save a local git snapshot (commit)' : '把改动保存到本地版本库（git 提交）'],
      [/\bgit\s+push\b/, en ? 'Push local commits to the remote repository' : '把本地提交推送到远端仓库'],
      [/\bgit\s+(?:clone|pull|fetch)\b/, en ? 'Fetch code from the remote repository' : '从远端仓库拉取代码'],
      [/\b(?:grep|rg)\b/, en ? 'Search text inside files' : '在文件内容里搜索关键词'],
      [/\bls\b|\bdir\b/, en ? 'List files in a directory' : '列出目录里有哪些文件'],
      [/\b(?:cat|head|tail)\b/, en ? 'Read the contents of a file' : '查看文件里的内容'],
      [/\bmkdir\b/, en ? 'Create a new folder' : '新建文件夹'],
      [/\brm\b/, en ? 'Delete files or folders' : '删除文件或文件夹'],
      [/\bnode\b|\bpython3?\b/, en ? 'Run a script / program' : '运行一个脚本或程序'],
      [/\bcurl\b|\binvoke-webrequest\b/, en ? 'Send an HTTP request to a URL' : '向某个网址发起网络请求'],
    ];
    for (const [re, label] of table) if (re.test(c)) return label;
    return en ? 'Run a shell command in the workspace' : '在终端里执行一条命令';
  }

  function explainFor(e) {
    const lang = state.lang;
    const cwd = (state.trace && state.trace.session.cwd) || '';
    const name = (e.tool && e.tool.name) || 'tool';
    if (e.kind === 'command') {
      const a = e.tool && e.tool.args && typeof e.tool.args === 'object' ? e.tool.args : {};
      const rawCmd = String(a.command || a.cmd || '');
      const cmd = oneL(rawCmd, 70);
      const purpose = commandPurposeOf(rawCmd, lang);
      return purpose + (lang === 'en' ? ' — `' + cmd + '`.' : '（执行 `' + cmd + '`）');
    }
    if (e.kind === 'file') {
      const op = FILE_TOOLS[String(name).toLowerCase()] || 'r';
      const p = e.path || '';
      if (lang === 'en') return ({ r: 'Reads', w: 'Writes', e: 'Edits' }[op] || 'Accesses') + ' ' + (p || 'a file') + (e.failed ? ' (failed).' : '.');
      return ({ r: '读取', w: '写入', e: '编辑' }[op] || '访问') + (p ? '文件 ' + p : '文件') + (e.failed ? '（失败）。' : '。');
    }
    if (e.kind === 'media') return lang === 'en' ? 'Opens / previews media: ' + (e.media || '—') + '.' : (e.video ? '查看 / 预览视频：' : '查看 / 预览图片：') + (e.media || '—') + '。';
    if (e.kind === 'collab') {
      const b = briefArgs(e.tool);
      return lang === 'en' ? 'Delegates / coordinates work with another agent' + (b ? ' — ' + b : '') + '.' : '与另一个 Agent 协作 / 委派子任务' + (b ? '：' + b : '') + '。';
    }
    return lang === 'en' ? 'Calls tool “' + name + '”.' : '调用工具「' + name + '」。';
  }

  function rawRecord(e) {
    const rec = {
      key: e.key,
      group: e.group.letter,
      turn: e.turnIndex,
      kind: e.kind,
      at: new Date(e.at).toISOString(),
      durationMs: e.durationMs,
      failed: e.failed || undefined,
    };
    if (e.user) rec.user = { textChars: (e.user.text || '').length, hasInjected: !!e.user.hasInjected, injectedChars: e.user.injectedChars || 0 };
    if (e.kind === 'internal') rec.internalKind = (e.step && e.step.internalKind) || 'other';
    if (e.step && e.step.chars) rec.chars = e.step.chars;
    if (e.tool) {
      rec.tool = {
        name: e.tool.name,
        callId: e.tool.callId || null,
        status: e.tool.status,
        args: e.tool.args,
        argsChars: e.tool.argsChars,
        resultChars: e.tool.resultChars,
      };
    }
    return rec;
  }

  function copyTextOf(e) {
    if (e.kind === 'user') return e.user.text || '';
    if (e.kind === 'internal' || e.kind === 'thinking' || e.kind === 'reply' || e.kind === 'note') return (e.step && e.step.text) || '';
    const tool = e.tool || {};
    const a = tool.args && typeof tool.args === 'object' ? tool.args : {};
    const head = e.kind === 'command' ? '$ ' + (a.command || a.cmd || tool.argsText || '') : tool.argsText || '';
    return (head + '\n\n' + (tool.resultText || '')).trim();
  }

  // ============================================================
  //  选择器（搜索 / 分类）
  // ============================================================
  function scopedEntries() {
    let arr = state.model.entries;
    if (state.scope !== 'all') arr = arr.filter((e) => e.turnIndex === state.scope);
    if (state.scope !== 'all' && state.phaseScope != null) arr = arr.filter((e) => e.phaseIndex === state.phaseScope);
    if (state.hideMarked) arr = arr.filter((e) => !state.marked.has(e.key));
    return arr;
  }
  function haystackOf(e) {
    if (e._hay !== undefined) return e._hay;
    const parts = [e.key, e.kind, e.cat, e.failed ? 'failed error 出错 失败' : ''];
    if (e.user) parts.push(e.user.text || '');
    if (e.kind === 'internal') parts.push('内部 internal 后台任务 上下文摘要', e.step && e.step.text ? String(e.step.text).slice(0, 4000) : '');
    else if (e.step) parts.push(e.step.text || '');
    if (e.tool) parts.push(e.tool.name || '', e.tool.argsText || '', e.tool.resultText || '');
    e._hay = parts.join('\n').toLowerCase();
    return e._hay;
  }
  function computeView() {
    const baseAll = scopedEntries();
    const base = state.keyOnly && state.model && state.model.digest ? baseAll.filter((e) => state.model.digest.keyKeys.has(e.key)) : baseAll;
    const q = state.q.trim().toLowerCase();
    const searched = q ? base.filter((e) => haystackOf(e).indexOf(q) > -1) : base;
    const counts = countsOf(searched);
    let list = searched;
    if (state.cat === 'failed') list = searched.filter((e) => e.failed);
    else if (state.cat !== 'all') list = searched.filter((e) => e.cat === state.cat);
    return { counts, list, total: state.model.entries.length };
  }

  // ============================================================
  //  轨迹总览图（Canvas → dataURL）
  // ============================================================
  function ovLevel(s) {
    if (s.kind === 'thinking') return 0.35 + 0.55 * Math.min(1, (s.chars || 0) / 900);
    if (s.kind === 'reply') return 0.4;
    if (s.kind === 'note') return 0.18;
    const nm = String((s.tool && s.tool.name) || '').toLowerCase();
    if (COMMAND_RE.test(nm)) return 0.5 + 0.4 * Math.min(1, (s.durationMs || 0) / 6000);
    return 0.44 + 0.34 * Math.min(1, (s.durationMs || 0) / 6000);
  }
  function ovColor(s) {
    if (s.kind === 'thinking') return '#6d5bd0';
    if (s.kind === 'reply') return '#12996a';
    if (s.kind === 'note') return '#94a3b8';
    if (s.tool && s.tool.ok === false) return '#dc2626';
    const nm = String((s.tool && s.tool.name) || '').toLowerCase();
    if (COMMAND_RE.test(nm)) return '#2563eb';
    if (FILE_TOOLS[nm]) return '#0e9fb5';
    return '#4f7cf7';
  }

  function drawOverview(trace, opts) {
    opts = opts || {};
    const W = 1280;
    const H = 560;
    const S = opts.scale || 1.25;
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * S);
    cv.height = Math.round(H * S);
    const g = cv.getContext('2d');
    if (!g) return cv;
    g.scale(S, S);
    const F = '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", "Segoe UI", sans-serif';
    const s = trace.session;
    const en = state.lang === 'en';

    const C = {
      user: '#2563eb',
      thinking: '#8b5cf6',
      command: '#f59e0b',
      file: '#10b981',
      reply: '#4f46e5',
      other: '#94a3b8',
      internal: '#cbd5e1',
      fail: '#ef4444',
    };
    const colorOf = (it) => {
      if (it.failed) return C.fail;
      if (it.kind === 'user') return C.user;
      if (it.kind === 'internal') return C.internal;
      if (it.kind === 'thinking') return C.thinking;
      if (it.kind === 'reply') return C.reply;
      if (it.kind === 'tool') {
        const nm = String((it.tool && it.tool.name) || '').toLowerCase();
        if (COMMAND_RE.test(nm)) return C.command;
        const op = FILE_TOOLS[nm];
        if (op === 'w' || op === 'e') return C.file;
      }
      return C.other;
    };

    // 收集完整序列（含每次真实提问）
    const items = [];
    (trace.turns || []).forEach((turn) => {
      if (turn.user) items.push({ kind: 'user', durationMs: 1200, turnIndex: turn.index, at: turn.user.at || turn.startedAt });
      for (const st of turn.steps || []) {
        const ec = st.tool ? exitCodeOf(st.tool) : null;
        items.push({
          kind: st.kind,
          tool: st.tool || null,
          failed: !!(st.tool && (st.tool.ok === false || (ec !== null && ec !== 0))),
          durationMs: st.durationMs || 800,
          turnIndex: turn.index,
          at: st.at,
        });
      }
    });

    // 背景
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, W, H);

    // 标题与概况
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    g.fillStyle = '#111827';
    g.font = '700 21px ' + F;
    g.fillText(oneL(s.title, 44), 44, 44);
    g.fillStyle = '#8a94a6';
    g.font = '400 12.5px ' + F;
    g.fillText(
      t('ovHeader') + '  ·  ' + s.counts.turns + ' ' + t('unitTurns') + ' / ' + items.length + ' ' + t('unitSteps') + '  ·  ' + fmtTime(s.startedAt) + ' – ' + fmtTime(s.endedAt),
      44, 68
    );
    g.strokeStyle = '#edf1f7';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(44, 82);
    g.lineTo(W - 44, 82);
    g.stroke();

    // 图例
    const legend = [
      [en ? 'Prompt' : '你的提问', C.user],
      [t('tagThinking'), C.thinking],
      [en ? 'Commands' : '跑命令', C.command],
      [en ? 'File edits' : '改文件', C.file],
      [t('tagReply'), C.reply],
      [en ? 'Reads/other' : '读取/其他', C.other],
      [en ? 'Internal' : '内部通知', C.internal],
      [en ? 'Error' : '出错', C.fail],
    ];
    let lx = 46;
    g.font = '500 12px ' + F;
    for (const [lb, col] of legend) {
      g.fillStyle = col;
      g.beginPath();
      if (g.roundRect) g.roundRect(lx, 96, 11, 11, 3);
      else g.rect(lx, 96, 11, 11);
      g.fill();
      g.fillStyle = '#4b5563';
      g.fillText(lb, lx + 17, 106);
      lx += 17 + g.measureText(lb).width + 18;
    }

    const x0 = 46;
    const x1 = W - 46;
    if (!items.length) {
      g.fillStyle = '#8a94a6';
      g.font = '400 14px ' + F;
      g.textAlign = 'center';
      g.fillText(t('ovEmpty'), W / 2, 260);
      return cv;
    }

    // 彩色时间带：按顺序切成不超过 4 条均衡轨道（绝不出现空轨道），色块宽度≈耗时
    const weights = items.map((it) => Math.max(250, Math.min(20000, it.durationMs || 800)));
    const T = Math.min(4, items.length);
    const bounds = [];
    for (let k = 0; k < T; k++) {
      const a = Math.round((items.length * k) / T);
      const b = k === T - 1 ? items.length : Math.max(a + 1, Math.round((items.length * (k + 1)) / T));
      bounds.push([a, Math.min(items.length, b)]);
    }

    const trackH = 38;
    const rowGap = 26;
    const yBase = 140;
    for (let k = 0; k < bounds.length; k++) {
      const [a, b] = bounds[k];
      const ty = yBase + k * (trackH + rowGap);
      // 轨道底色与时间标注
      g.fillStyle = '#f8fafc';
      g.beginPath();
      if (g.roundRect) g.roundRect(x0, ty, x1 - x0, trackH, 6);
      else g.rect(x0, ty, x1 - x0, trackH);
      g.fill();
      g.fillStyle = '#9aa4b5';
      g.font = '400 10.5px ' + F;
      g.fillText((k + 1) + ' / ' + bounds.length + (a < b && items[a].at ? ' · ' + fmtTime(items[a].at) + ' 起' : ''), x0 + 2, ty - 6);

      const n = b - a;
      if (n <= 0) continue;
      const gap = 2;
      const avail = Math.max(0, (x1 - x0) - gap * (n - 1));
      const sumW = weights.slice(a, b).reduce((p, q) => p + q, 0) || 1;
      const minW = Math.min(3.5, n ? avail / n : 3.5);
      const flexW = Math.max(0, avail - minW * n);
      let x = x0;
      for (let i = a; i < b; i++) {
        const w = n === 1 ? avail : minW + flexW * (weights[i] / sumW);
        const drawW = i === b - 1 ? Math.max(1, x1 - x) : Math.max(1, w - 0.4);
        g.fillStyle = colorOf(items[i]);
        g.beginPath();
        if (g.roundRect) g.roundRect(x, ty, drawW, trackH, 3);
        else g.rect(x, ty, drawW, trackH);
        g.fill();
        x += w + gap;
      }
    }

    // 下方两张文字卡：你问的 / AI 最后答的
    const c1w = ((x1 - x0) - 16) / 2;
    const cy = 398;
    const ch = 112;
    const wrapText = (text, x, y, maxWidth, lineH, maxLines) => {
      g.font = '400 14px ' + F;
      let line = '';
      let lines = 0;
      for (const chch of String(text || '')) {
        if (g.measureText(line + chch).width > maxWidth) {
          g.fillText(line, x, y + lines * lineH);
          lines++;
          line = chch;
          if (lines >= maxLines) {
            g.fillText(oneL(line, 18) + '…', x, y + (maxLines - 1) * lineH);
            return maxLines;
          }
        } else line += chch;
      }
      if (line && lines < maxLines) { g.fillText(line, x, y + lines * lineH); lines++; }
      return lines;
    };
    const firstQ = (trace.turns || []).map((t0) => (t0.user && t0.user.text) || '').find((x) => x && x.trim()) || (en ? '—' : '（无文字提问）');
    const lastR = (() => {
      const turs = trace.turns || [];
      for (let i = turs.length - 1; i >= 0; i--) {
        const reps = (turs[i].steps || []).filter((x) => x.kind === 'reply' && x.text);
        if (reps.length) return stripMdBrief(reps[reps.length - 1].text, 220);
      }
      return en ? 'No final reply yet' : '还没有最终答复';
    })();

    [ [x0, en ? 'Your first question' : '你的第一个问题', firstQ, (en ? s.counts.turns + ' real prompts' : '共 ' + s.counts.turns + ' 轮真实提问')],
      [x0 + c1w + 16, en ? 'AI’s final reply' : 'AI 最后的回答', lastR, s.model ? (en ? 'Model: ' : '模型：') + s.model : ''] ].forEach(([bx, cap, bodyTxt, footTxt]) => {
      g.fillStyle = '#f8fafc';
      g.strokeStyle = '#eef2f7';
      g.beginPath();
      if (g.roundRect) g.roundRect(bx, cy, c1w, ch, 10);
      else g.rect(bx, cy, c1w, ch);
      g.fill();
      g.stroke();
      g.fillStyle = '#64748b';
      g.font = '700 11.5px ' + F;
      g.fillText(cap, bx + 16, cy + 25);
      g.fillStyle = '#1f2937';
      wrapText(oneL(bodyTxt, 220), bx + 16, cy + 52, c1w - 32, 22, 2);
      g.fillStyle = '#94a3b8';
      g.font = '400 11px ' + F;
      g.fillText(oneL(footTxt, 44), bx + 16, cy + 98);
    });

    g.fillStyle = '#94a3b8';
    g.font = '400 11.5px ' + F;
    g.textAlign = 'left';
    g.fillText(en ? 'Block width ≈ step duration · Red = failed step' : '色块越宽 ≈ 那一步耗时越长 · 红色 = 出错的那一步', x0, H - 14);
    g.textAlign = 'right';
    g.fillText('think-replay', x1, H - 14);
    return cv;
  }

  function overviewDataUrl(trace, scale) {
    try {
      return drawOverview(trace, { scale: scale || 1.25 }).toDataURL('image/png');
    } catch (e) {
      return '';
    }
  }

  // ============================================================
  //  图标
  // ============================================================
  const SVG = {
    logo: '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 20.5c1.7-8 3.7-10.2 5.8-5.6 2 4.6 3.2 7.8 5.2 1.6 1.8-5.6 3.6-9 5.9-4.6"/><path d="M5 24.5h18"/></svg>',
    clock: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="5.6"/><path d="M8 5v3.2l2 1.2"/></svg>',
    search: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="7.8" cy="7.8" r="5"/><path d="M11.6 11.6L15.5 15.5"/></svg>',
    chev: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l4 4 4-4"/></svg>',
    eye: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M10 2.6l2.2 4.5 4.9.7-3.6 3.5.9 4.9L10 14.4l-4.4 2.3.9-4.9-3.6-3.5 4.9-.7z"/></svg>',
    eyeOff: '<svg viewBox="0 0 20 20" fill="#f59e0b" stroke="#d97706" stroke-width="1.3" stroke-linejoin="round"><path d="M10 2.6l2.2 4.5 4.9.7-3.6 3.5.9 4.9L10 14.4l-4.4 2.3.9-4.9-3.6-3.5 4.9-.7z"/></svg>',
    tech: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M3 6h8M14 6h3M3 10h3M8 10h9M3 14h11"/><circle cx="12.5" cy="6" r="1.6" fill="currentColor" stroke="none"/><circle cx="6.5" cy="10" r="1.6" fill="currentColor" stroke="none"/><circle cx="15.5" cy="14" r="1.6" fill="currentColor" stroke="none"/></svg>',
    folder: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M2.6 6.2c0-1 .8-1.8 1.8-1.8h3l1.6 1.8h5.6c1 0 1.8.8 1.8 1.8v5.6c0 1-.8 1.8-1.8 1.8H4.4c-1 0-1.8-.8-1.8-1.8V6.2z"/></svg>',
    info: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="6"/><path d="M8 7.2v3.6"/><circle cx="8" cy="5.1" r=".7" fill="currentColor" stroke="none"/></svg>',
    dl: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.2v7.6M5 7.1l3 3 3-3M2.8 11.2v1.6c0 .6.4 1 1 1h8.4c.6 0 1-.4 1-1v-1.6"/></svg>',
  };

  // ============================================================
  //  首页
  // ============================================================
  function fontGroupHtml() {
    return (
      '<span class="font-group">' +
      '<button class="tb-iconbtn" id="btn-font-down" title="' + esc(t('fontDown')) + '">A−</button>' +
      '<button class="tb-iconbtn" id="btn-font-up" title="' + esc(t('fontUp')) + '">A+</button>' +
      '</span>'
    );
  }

  function topbarHtml(mode) {
    const langBtns =
      '<button class="lang-btn' + (state.lang === 'en' ? ' active' : '') + '" data-lang="en">EN</button>' +
      '<button class="lang-btn' + (state.lang === 'zh' ? ' active' : '') + '" data-lang="zh">中文</button>';
    let right = '';
    if (mode === 'record') {
      const groups = state.model ? state.model.groups : [];
      right +=
        '<label class="switch" title="' + esc(t('hideMarked')) + '">' +
        '<input type="checkbox" id="chk-hide-marked"' + (state.hideMarked ? ' checked' : '') + '>' +
        '<i class="sw-track"></i>' +
        '<span class="sw-text" id="hide-marked-label">' + t('hideMarked') + ' <b>' + state.marked.size + '</b></span>' +
        '</label>' +
        '<span class="scope-box">' + SVG.tech +
        '<select id="scope-select" class="scope-select" title="' + esc(t('scope')) + '">' +
        '<option value="all"' + (state.scope === 'all' ? ' selected' : '') + '>' + t('scopeAll') + '</option>' +
        groups
          .map((g) => '<option value="' + g.index + '"' + (state.scope === g.index ? ' selected' : '') + '>' + esc(t('scopeGroup', { n: g.index })) + '</option>')
          .join('') +
        '</select></span>' +
        (OFFLINE ? '' : '<button class="btn primary" id="btn-export-html" title="' + esc(t('exportHtmlTitle')) + '">' + SVG.dl + t('exportHtml') + '</button>') +
        '<div class="more-wrap">' +
        '<button class="btn more-btn" id="btn-more-menu" aria-expanded="false" aria-haspopup="true">' + esc(t('moreActions')) + ' <span class="more-caret">▾</span></button>' +
        '<div class="more-pop" id="more-pop" hidden>' +
        '<button class="menu-item" id="btn-export-json" title="' + esc(t('exportJsonTitle')) + '">' + SVG.dl + esc(t('exportJson')) + '</button>' +
        (OFFLINE ? '' : '<button class="menu-item" id="btn-raw" title="' + esc(t('rawFileTitle')) + '">' + SVG.dl + esc(t('rawFile')) + '</button>') +
        '<button class="menu-item" id="btn-export-md-menu">' + SVG.dl + esc(t('exportMdBtn')) + '</button>' +
        '<div class="menu-sep"></div>' +
        '<button class="menu-item" id="btn-help-record">' + esc(t('help')) + '</button>' +
        '</div></div>';
    } else {
      right += '<button class="btn ghost" id="btn-help">' + t('help') + '</button>';
    }
    right += fontGroupHtml();

    return (
      '<header class="topbar"><div class="tb-inner">' +
      '<div class="tb-left">' +
      '<button class="brand" id="brand" title="' + esc(t('homeH1')) + '">' +
      '<span class="brand-mark">' + SVG.logo + '</span>' +
      '<span class="brand-name">思考回放</span>' +
      '<span class="brand-en">think-replay</span>' +
      '</button>' +
      '<span class="tb-divider"></span>' +
      '<div class="lang-switch"><span class="lang-label">' + t('lang') + '</span>' + langBtns + '</div>' +
      (mode === 'record' && !OFFLINE
        ? '<span class="tb-divider"></span><label class="switch pre-tr-switch" title="' + esc(t('preTrTitle')) + '">' +
          '<input type="checkbox" id="chk-pre-tr"' + (state.preTrEnabled ? ' checked' : '') + '><i class="sw-track"></i>' +
          '<span class="sw-text">' + esc(t('preTrShort')) + '</span></label><span class="pre-tr-status" id="pre-tr-status"></span>'
        : '') +
      '</div>' +
      '<div class="tb-right">' +
      right +
      '</div>' +
      '</div></header>'
    );
  }

  function sessionCardHtml(s) {
    const c = s.counts || {};
    const live = s.running ? '<span class="sc-live"><i></i>' + (state.lang === 'en' ? 'running' : '进行中') + '</span>' : '';
    const durMs = s.updatedAt && s.startedAt && s.updatedAt > s.startedAt ? s.updatedAt - s.startedAt : 0;
    const parts = ['<span class="pill">' + esc(t('cardTurns', { n: c.turns || 0 })) + '</span>'];
    if (typeof c.filesChanged === 'number') {
      parts.push('<span class="pill' + (c.filesChanged ? ' p-file' : '') + '">' + esc(c.filesChanged ? t('cardFiles', { n: c.filesChanged }) : t('cardFilesNone')) + '</span>');
    }
    if (typeof c.failed === 'number') {
      parts.push('<span class="pill' + (c.failed ? ' p-fail' : ' p-ok') + '">' + esc(c.failed ? t('cardFailed', { n: c.failed }) : t('cardNoFail')) + '</span>');
    }
    if (c.internal) parts.push('<span class="pill p-internal">' + esc(t('cardInternal', { n: c.internal })) + '</span>');
    const metaTitle = [s.agent || agentName(s.source), s.model, s.cwd].filter(Boolean).join(' · ');
    return (
      '<article class="s-card" data-id="' + esc(s.id) + '" tabindex="0" title="' + esc(metaTitle) + '">' +
      '<div class="sc-top"><h3 class="sc-title">' + esc(s.title || '未命名会话') + '</h3>' + live + '</div>' +
      '<div class="sc-meta"><b>' + esc(s.agent || agentName(s.source)) + '</b>' +
      (s.model ? ' · ' + esc(s.model) : '') +
      (durMs ? ' · ' + esc(t('cardDuration', { d: fmtDurPlain(durMs) })) : '') + '</div>' +
      (s.previewFirst || s.previewLast
        ? '<div class="sc-preview">' +
          (s.previewFirst ? '<div class="sc-line"><span class="sc-k">' + esc(t('cardAsk')) + '</span><span class="sc-v">' + esc(oneL(s.previewFirst, 90)) + '</span></div>' : '') +
          (s.previewLast ? '<div class="sc-line"><span class="sc-k ans">' + esc(t('cardAns')) + '</span><span class="sc-v">' + esc(oneL(s.previewLast, 100)) + '</span></div>' : '') +
          '</div>'
        : '') +
      '<div class="sc-foot">' + parts.join('') + '<span class="sc-date">' + esc(fmtDateDot(s.updatedAt) + ' ' + fmtHM(s.updatedAt)) + '</span></div>' +
      '</article>'
    );
  }

  /** 本机可用的 Agent（来自 /api/adapters）+ 会话里出现过的 source，带各自会话数 */
  function agentList() {
    const map = new Map();
    for (const a of state.adapters || []) {
      if (a.available === false) continue;
      map.set(a.id, { id: a.id, name: a.name || agentName(a.id), count: 0 });
    }
    for (const s of state.sessions) {
      const k = s.source || 'unknown';
      if (!map.has(k)) map.set(k, { id: k, name: s.agent || agentName(k), count: 0 });
      map.get(k).count++;
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || String(a.name).localeCompare(String(b.name)));
  }

  function filterSessions() {
    let list = state.sessions.slice();
    if (state.agentFilter !== 'all') list = list.filter((s) => (s.source || 'unknown') === state.agentFilter);
    const hf = state.homeFilter || 'all';
    if (hf === 'running') list = list.filter((s) => !!s.running);
    else if (hf === 'failed') list = list.filter((s) => ((s.counts && s.counts.failed) || 0) > 0);
    else if (hf === 'changed') list = list.filter((s) => ((s.counts && s.counts.filesChanged) || 0) > 0);

    const q = state.homeQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((s) =>
        [s.title, s.cwd, s.model, s.agent, s.id, s.previewFirst, s.previewLast, s.searchText]
          .some((x) => String(x || '').toLowerCase().indexOf(q) > -1)
      );
    }
    const sort = state.homeSort || 'recent';
    if (sort !== 'recent') {
      list.sort((a, b) => {
        if (sort === 'failed') return ((b.counts && b.counts.failed) || 0) - ((a.counts && a.counts.failed) || 0) || (b.updatedAt || 0) - (a.updatedAt || 0);
        if (sort === 'files') return ((b.counts && b.counts.filesChanged) || 0) - ((a.counts && a.counts.filesChanged) || 0) || (b.updatedAt || 0) - (a.updatedAt || 0);
        if (sort === 'duration') {
          const da = Math.max(0, (a.updatedAt || 0) - (a.startedAt || 0));
          const db = Math.max(0, (b.updatedAt || 0) - (b.startedAt || 0));
          return db - da || (b.updatedAt || 0) - (a.updatedAt || 0);
        }
        return 0;
      });
    }
    return list;
  }

  function homeRailHtml() {
    const agents = agentList();
    let h = '<aside class="rail home-rail"><div class="rail-h">' + t('agentLabel') + '</div>';
    h +=
      '<button class="rail-item' + (state.agentFilter === 'all' ? ' active' : '') + '" data-agent="all">' +
      '<span class="rail-badge all">' + t('railAllBadge') + '</span>' +
      '<span class="rail-name">' + t('agentAll') + '</span><i>' + state.sessions.length + '</i></button>';
    for (const a of agents) {
      const badge = a.id === 'workbuddy-ai' ? 'AI' : a.id === 'import' ? 'IN' : (String(a.name || 'A').replace(/[^A-Za-z]/g, '').slice(0, 1) || 'A').toUpperCase();
      h +=
        '<button class="rail-item' + (state.agentFilter === a.id ? ' active' : '') + '" data-agent="' + esc(a.id) + '">' +
        '<span class="rail-badge' + (badge.length > 1 ? ' wide' : '') + '">' + esc(badge) + '</span>' +
        '<span class="rail-name">' + esc(a.name) + '</span><i>' + a.count + '</i></button>';
    }
    h += '<div class="rail-sep"></div><p class="rail-note">' + t('homeRailNote') + '</p></aside>';
    return h;
  }

  function homeEmptyHtml() {
    const cur = state.agentFilter !== 'all' ? agentList().find((a) => a.id === state.agentFilter) : null;
    if (cur) return '<div class="empty">' + esc(t('homeEmptyAgent')) + '</div>';
    return (
      '<div class="empty onboarding">' +
      '<h3>' + esc(t('homeEmptyTitle')) + '</h3>' +
      '<ol class="empty-steps"><li>' + esc(t('homeEmptyStep1')) + '</li><li>' + esc(t('homeEmptyStep2')) + '</li></ol>' +
      '<p class="empty-hint">' + esc(t('homeEmptyHint')) + '</p>' +
      '<button class="btn primary empty-cta" id="btn-demo-empty">' + esc(t('homeEmptyDemo')) + '</button>' +
      '</div>'
    );
  }

  function homeMainHtml() {
    const list = filterSessions();
    const filtered = state.homeFilter !== 'all' || !!state.homeQuery.trim();
    if (!state.sessions.length) return homeEmptyHtml();
    if (!list.length) {
      return (
        '<div class="home-filter-bar">' + homeFilterBarInnerHtml() + '</div>' +
        '<div class="empty">' +
        '<p>' + esc(t('homeNoMatchFilter')) + '</p>' +
        (filtered ? '<button class="btn" id="btn-clear-home-filter">' + esc(t('homeClearFilter')) + '</button>' : '') +
        '</div>'
      );
    }
    return (
      '<div class="home-filter-bar">' + homeFilterBarInnerHtml() + '</div>' +
      '<div class="s-grid" id="s-grid">' + list.map(sessionCardHtml).join('') + '</div>'
    );
  }

  function homeFilterBarInnerHtml() {
    const base = state.agentFilter !== 'all' ? state.sessions.filter((s) => (s.source || 'unknown') === state.agentFilter) : state.sessions;
    const nRun = base.filter((s) => s.running).length;
    const nFail = base.filter((s) => ((s.counts && s.counts.failed) || 0) > 0).length;
    const nChg = base.filter((s) => ((s.counts && s.counts.filesChanged) || 0) > 0).length;
    const chips = [
      ['all', t('homeFilterAll'), base.length],
      ['running', t('homeFilterRunning'), nRun],
      ['failed', t('homeFilterFailed'), nFail],
      ['changed', t('homeFilterChanged'), nChg],
    ];
    let h = '<div class="hfc-left">';
    for (const [id, label, n] of chips) {
      h += '<button class="hf-chip' + (state.homeFilter === id ? ' active' : '') + '" data-home-filter="' + id + '">' + esc(label) + ' <b>' + n + '</b></button>';
    }
    h += '</div><div class="hfc-right"><label class="hfc-sort">' + esc(t('homeSortLabel')) + '</label>' +
      '<select id="home-sort" class="hf-sort">' +
      [['recent', t('homeSortRecent')], ['failed', t('homeSortFailed')], ['files', t('homeSortFiles')], ['duration', t('homeSortDur')]]
        .map(([v, lb]) => '<option value="' + v + '"' + ((state.homeSort || 'recent') === v ? ' selected' : '') + '>' + esc(lb) + '</option>')
        .join('') +
      '</select></div>';
    return h;
  }

  function renderHome() {
    if (OFFLINE) return;
    const agents = agentList();
    if (state.agentFilter !== 'all' && !agents.some((a) => a.id === state.agentFilter)) state.agentFilter = 'all';
    const agentNames = agents.map((a) => a.name).join(' / ') || '—';
    app.innerHTML =
      topbarHtml('home') +
      '<main class="home">' +
      '  <section class="home-hero">' +
      '    <div class="hero-crumb">' + t('homeSub', { n: state.sessions.length, agents: agentNames }) + '</div>' +
      '    <h1 class="hero-title"><span>' + t('homeH1') + '</span> <em>' + t('homeH1Em') + '</em></h1>' +
      '    <div class="home-tools">' +
      '      <div class="searchbox"><span class="sb-ico">' + SVG.search + '</span>' +
      '        <input id="home-search" type="search" placeholder="' + esc(t('homeSearchPh')) + '" value="' + esc(state.homeQuery) + '" autocomplete="off" spellcheck="false">' +
      '      </div>' +
      '      <button class="btn" id="btn-home-refresh">' + t('homeRefresh') + '</button>' +
      '      <button class="btn ghost" id="btn-demo" title="' + esc(t('demoBtnTitle')) + '">' + esc(t('demoBtn')) + '</button>' +
      '      <button class="btn ghost" id="btn-import-jsonl" title="' + esc(t('homeImportTitle')) + '">' + esc(t('homeImportBtn')) + '</button>' +
      '      <input type="file" id="file-import" accept=".jsonl,.ndjson,.json,.txt" hidden>' +
      '    </div>' +
      '  </section>' +
      '  <div class="layout home-layout">' +
           homeRailHtml() +
      '    <section class="home-main" id="home-main">' + homeMainHtml() + '</section>' +
      '  </div>' +
      '</main>';
    document.title = t('docTitleHome');
  }

  function renderSessionGrid() {
    const wrap = document.getElementById('home-main');
    if (wrap) wrap.innerHTML = homeMainHtml();
  }

  async function loadHome() {
    if (OFFLINE) return;
    try {
      const [sRes, aRes] = await Promise.all([
        fetch('/api/sessions', { cache: 'no-store' }),
        fetch('/api/adapters', { cache: 'no-store' }).catch(() => null),
      ]);
      if (!sRes.ok) throw new Error('HTTP ' + sRes.status);
      state.sessions = (await sRes.json()).sessions || [];
      state.adapters = aRes && aRes.ok ? (await aRes.json()).adapters || [] : [];
    } catch (e) {
      state.sessions = [];
    }
    if (state.view === 'home') renderHome();
  }

  async function openDemo() {
    if (OFFLINE) return;
    try {
      const res = await fetch('/api/demo/sessions', { cache: 'no-store' });
      const j = await res.json();
      const first = j && j.sessions && j.sessions[0];
      if (!first) {
        toast(t('demoUnavailable'));
        return;
      }
      location.hash = '#/s/' + encodeURIComponent(first.id);
    } catch (e) {
      toast(t('demoUnavailable'));
    }
  }

  // ============================================================
  //  内容译文（按需翻译展开条目）
  // ============================================================
  function scriptStatsClient(raw) {
    let text = String(raw || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`[^`\n]+`/g, ' ')
      .replace(/https?:\/\/\S+/g, ' ');
    const cjk = (text.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || []).length;
    const latin = (text.match(/[A-Za-z]{2,}/g) || []).length;
    return { cjk, latin };
  }
  /** 与 src/translate/translate.mjs 的 needsTranslation 一致：只翻“确实不是目标语言”的文本 */
  function needsTrClient(raw, to) {
    const { cjk, latin } = scriptStatsClient(raw);
    if (to === 'en') return cjk >= 4 && cjk >= latin * 0.9;
    return latin >= 8 && cjk < latin * 1.6;
  }
  /** 条目右上「EN / 中文」两段按钮的标签（源语言 / 目标语言） */
  function trLabelsOf(e) {
    const st = scriptStatsClient(trSourceOf(e));
    const srcIsCjk = st.cjk >= 4 && st.cjk * 0.8 >= st.latin;
    return { source: srcIsCjk ? '中文' : 'EN', target: trTarget() === 'en' ? 'EN' : '中文' };
  }
  function trKindLabelOf(e) {
    if (e.kind === 'thinking') return t('trKindThinking');
    if (e.kind === 'user') return t('trKindUser');
    if (e.kind === 'reply' || e.kind === 'note') return t('trKindReply');
    return t('trKindOutput');
  }
  function trTarget() {
    return state.lang === 'en' ? 'en' : 'zh-CN';
  }
  function trSourceOf(e) {
    if (!e) return '';
    if (e.kind === 'user') return (e.user && e.user.text) || '';
    if (e.kind === 'thinking' || e.kind === 'reply' || e.kind === 'note') return (e.step && e.step.text) || '';
    if (e.tool && e.tool.resultText) return e.tool.resultText;
    return '';
  }
  function trEligible(e) {
    if (!e || e.kind === 'file') return false; // 文件内容与代码保持原样，不机翻
    const src = trSourceOf(e);
    if (!src) return false;
    if (OFFLINE) {
      // 离线导出网页：只有导出时已内嵌译文的条目才显示切换按钮（点击不发任何网络请求）
      const pack = (typeof window !== 'undefined' && window.__TR_OFFLINE__ && window.__TR_OFFLINE__[trTarget()]) || null;
      const hit = pack && pack[src];
      return !!(hit && hit.text && needsTrClient(src, trTarget()));
    }
    return needsTrClient(src, trTarget());
  }
  function trKeyOf(e) {
    return trTarget() + '::' + trSourceOf(e);
  }
  function trModeOf(e) {
    return state.trOn.has(e.key) ? 'tr' : 'orig';
  }
  function trProviderLabel(p) {
    if (p === 'edge') return t('trProviderEdge');
    if (p === 'google') return t('trProviderGoogle');
    if (p === 'llm') return t('trProviderLlm');
    if (p === 'local-browser') return t('trProviderLocal');
    return t('trProviderCache');
  }

  // ---------- 浏览器内置离线翻译（Edge Translator API，免费、不外传；可用/可下载时才走） ----------
  const localAvailCache = new Map();
  function clientProtectInline(text) {
    const items = [];
    const re = /`[^`\n]+`|https?:\/\/[^\s)\]}>"']+/g;
    const replaced = String(text || '').replace(re, (m) => {
      let item = m;
      let trail = '';
      if (item[0] !== '`') {
        const tm = /[.,;:!?，。；：！？]+$/.exec(item);
        if (tm) { trail = tm[0]; item = item.slice(0, -trail.length); }
      }
      const i = items.length;
      items.push(item);
      return '⟦' + i + '⟧' + trail;
    });
    return { text: replaced, items };
  }
  function clientRestoreInline(text, items) {
    const seen = new Set();
    const out = String(text || '').replace(/[​‌‍﻿]*⟦\s*(\d+)\s*⟧[​‌‍﻿]*/g, (m, n) => {
      const i = Number(n);
      if (items[i] == null) return m;
      seen.add(i);
      return items[i];
    });
    if (seen.size !== items.length) throw new Error('placeholder lost');
    return out;
  }
  function clientProseChunks(text, maxLen = 1200) {
    // 返回 [{ code: boolean, text: string }]（代码块原样不送模型）
    const lines = String(text || '').split(/(?<=\n)/);
    const out = [];
    let buf = '';
    let code = '';
    let fence = null;
    const flush = () => { if (buf) { out.push({ code: false, text: buf }); buf = ''; } };
    for (const ln of lines) {
      const m = /^\s*(```+|~~~+)/.exec(ln);
      if (!fence) {
        if (m) { flush(); fence = m[1]; code = ln; }
        else buf += ln;
      } else {
        code += ln;
        if (m && m[1][0] === fence[0] && m[1].length >= fence.length) {
          out.push({ code: true, text: code }); code = ''; fence = null;
        }
      }
    }
    if (code) out.push({ code: true, text: code });
    else flush();
    // 把过长的正文段切成小段，避免超出端侧模型上下文
    const finalParts = [];
    for (const p of out) {
      if (p.code || p.text.length <= maxLen) { finalParts.push(p); continue; }
      let rest = p.text;
      while (rest.length > maxLen) {
        let cut = rest.lastIndexOf('\n', maxLen);
        if (cut < maxLen * 0.4) cut = rest.lastIndexOf(' ', maxLen);
        if (cut <= 0) cut = maxLen;
        finalParts.push({ code: false, text: rest.slice(0, cut) });
        rest = rest.slice(cut);
      }
      if (rest) finalParts.push({ code: false, text: rest });
    }
    return finalParts;
  }

  async function tryBrowserLocalTr(e, item) {
    if (typeof self === 'undefined' || typeof self.Translator !== 'function' || !self.Translator.availability) return null;
    const to = trTarget();
    const pair = to === 'en' ? { sourceLanguage: 'zh', targetLanguage: 'en' } : { sourceLanguage: 'en', targetLanguage: 'zh-Hans' };
    const pk = pair.sourceLanguage + '->' + pair.targetLanguage;
    try {
      if (!localAvailCache.has(pk)) localAvailCache.set(pk, self.Translator.availability(pair).catch(() => 'unavailable'));
      const avail = await localAvailCache.get(pk);
      if (avail !== 'available' && avail !== 'downloadable') return null;
      if (avail === 'downloadable') {
        item.note = t('trLocalDownloading');
        refreshTrBoxes(e);
      }
      const session = await self.Translator.create(pair);
      try {
        const src = trSourceOf(e);
        const parts = clientProseChunks(src, 1200);
        let out = '';
        for (const p of parts) {
          if (p.code) { out += p.text; continue; }
          const mm = /^(\s*)([\s\S]*?)(\s*)$/.exec(p.text);
          const lead = mm ? mm[1] : '';
          const core = mm ? mm[2] : p.text;
          const trail = mm ? mm[3] : '';
          if (!core) { out += p.text; continue; }
          const prot = clientProtectInline(core);
          const tr = await session.translate(prot.text);
          out += lead + clientRestoreInline(tr, prot.items) + trail;
        }
        return { text: out, provider: 'local-browser' };
      } finally {
        try { if (session.destroy) session.destroy(); } catch (err) {}
      }
    } catch (err) {
      return null; // 本地模型失败自动落到服务端免费通道
    }
  }

  let preTrTimer = null;
  let preTrRunning = false;
  let foregroundTrActive = 0;
  let lastScrollPreTrTs = 0;

  function trKeyForText(text, to) {
    return to + '::' + text;
  }

  /** 统一批量执行（手动点与后台预翻译共用同一个缓存 Map，绝不重复发同一文本的请求） */
  async function runTrJobs(jobs, isBackground) {
    if (!jobs.length) return;
    const to = jobs[0].to;
    try {
      const r = await fetch('/api/translate/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texts: jobs.map((j) => j.text), to }),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j || j.ok === false) {
        const msg = (j && (j.message || j.error)) || 'HTTP ' + r.status;
        const attempts = (j && j.attempts) || [];
        for (const job of jobs) {
          job.item.status = 'error';
          job.item.error = msg;
          job.item.attempts = attempts;
          job.item.note = '';
        }
        if (r.status === 503 && state.preTrEnabled) {
          state.preTrEnabled = false;
          savePref('preTr', '0');
          toast(t('preTrDisabledToast'));
        }
      } else {
        const results = j.results || [];
        jobs.forEach((job, idx) => {
          const res = results[idx];
          if (res && !res.error && typeof res.text === 'string') {
            job.item.status = 'done';
            job.item.text = res.text;
            job.item.provider = res.provider || '';
            job.item.same = !!res.same;
            job.item.error = '';
            job.item.attempts = [];
          } else {
            job.item.status = 'error';
            job.item.error = (res && res.error) || 'translate_failed';
            job.item.attempts = (res && res.attempts) || [];
          }
          job.item.note = '';
        });
      }
    } catch (err) {
      for (const job of jobs) {
        job.item.status = 'error';
        job.item.error = String((err && err.message) || err);
        job.item.attempts = (err && err.attempts) || [];
        job.item.note = '';
      }
    }
    // 只刷新当前正在显示译文的条目；用户在看原文时不触碰 DOM（后台静默填缓存）
    for (const job of jobs) {
      if (state.trOn.has(job.e.key) || document.querySelector('.tr-box[data-tr-entry="' + job.e.key + '"] .tr-err')) {
        refreshTrBoxes(job.e);
      }
    }
    updatePreTrBadge();
  }

  function ensureTr(e) {
    if (!trEligible(e)) return null;
    const to = trTarget();
    const key = trKeyOf(e);
    const hit = state.trCache.get(key);
    if (hit) return hit; // 已在后台缓存（done）或正在翻译（loading）→ 直接复用，绝不重发
    if (OFFLINE) {
      // 离线文件：直接读导出时内嵌进来的已缓存译文
      const pack = (window.__TR_OFFLINE__ && window.__TR_OFFLINE__[to]) || null;
      const offHit = pack && pack[trSourceOf(e)];
      const offItem = offHit
        ? { status: 'done', text: offHit.text, provider: offHit.provider || 'cache', error: '', same: false, attempts: [], note: '' }
        : { status: 'error', text: '', provider: '', error: 'offline_not_cached', same: false, attempts: [], note: '' };
      state.trCache.set(key, offItem);
      return offItem;
    }
    const item = { status: 'loading', text: '', provider: '', error: '', same: false, attempts: [], note: '' };
    state.trCache.set(key, item);
    foregroundTrActive++;
    (async () => {
      try {
        // 浏览器内置离线模型可用时优先本地翻（0 成本、不外传）
        const local = await tryBrowserLocalTr(e, item);
        if (local && local.text) {
          item.status = 'done';
          item.text = local.text;
          item.provider = local.provider;
          item.same = false;
          item.note = '';
          if (state.trOn.has(e.key)) refreshTrBoxes(e);
          return;
        }
      } catch (err) {}
      await runTrJobs([{ key, text: trSourceOf(e), to, item, e }], false);
    })().finally(() => {
      foregroundTrActive = Math.max(0, foregroundTrActive - 1);
    });
    return item;
  }

  // ---------- 后台预翻译调度：优先级=手动点击 > 屏幕可见区 > 当前选中轮次 > 其余思考/回复/提问 ----------
  function preTrScope(e) {
    if (e.kind !== 'thinking' && e.kind !== 'reply' && e.kind !== 'user') return false;
    return trEligible(e);
  }

  function updatePreTrBadge() {
    const el = document.getElementById('pre-tr-status');
    const chk = document.getElementById('chk-pre-tr');
    if (chk) chk.checked = !!state.preTrEnabled;
    if (!el) return;
    if (!state.model || OFFLINE || !state.preTrEnabled) {
      el.textContent = '';
      el.classList.remove('is-ready');
      return;
    }
    const to = trTarget();
    const cands = state.model.entries.filter(preTrScope);
    if (!cands.length) {
      el.textContent = '';
      el.classList.remove('is-ready');
      return;
    }
    let done = 0;
    for (const e of cands) {
      const it = state.trCache.get(trKeyForText(trSourceOf(e), to));
      if (it && it.status === 'done') done++;
    }
    if (done >= cands.length) {
      el.textContent = t('preTrReadyShort');
      el.classList.add('is-ready');
    } else {
      el.textContent = t('preTrProgressShort', { done, total: cands.length });
      el.classList.remove('is-ready');
    }
  }

  function pickPreTrJobs(maxN) {
    const to = trTarget();
    const vh = window.innerHeight || 800;
    const visibleKeys = new Set();
    document.querySelectorAll('.entry[data-key]').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.bottom > -vh * 0.25 && r.top < vh * 1.25) visibleKeys.add(el.dataset.key);
    });
    const rest = [];
    for (const e of state.model.entries) {
      if (!preTrScope(e)) continue;
      const key = trKeyForText(trSourceOf(e), to);
      const cached = state.trCache.get(key);
      // done/loading 不重复；error 不自动后台重试（避免死循环打接口），只由用户手动点重试
      if (cached && cached.status !== '') continue;
      const pri = visibleKeys.has(e.key) ? 0 : (state.scope !== 'all' && e.turnIndex === state.scope ? 1 : 2);
      rest.push({ e, key, text: trSourceOf(e), to, pri });
    }
    rest.sort((a, b) => a.pri - b.pri);
    const picked = rest.slice(0, maxN);
    return picked.map((j) => {
      const item = { status: 'loading', text: '', provider: '', error: '', same: false, attempts: [], note: '' };
      state.trCache.set(j.key, item);
      return { key: j.key, text: j.text, to: j.to, item, e: j.e };
    });
  }

  function preTrTick() {
    preTrTimer = null;
    if (!state.preTrEnabled || OFFLINE || state.view !== 'record' || !state.model) return;
    if (document.hidden || foregroundTrActive > 0 || preTrRunning) {
      schedulePreTrTick(900);
      return;
    }
    const batch = pickPreTrJobs(6);
    updatePreTrBadge();
    if (!batch.length) {
      schedulePreTrTick(5000); // 空闲低频检查（不联网），方便实时会话新增内容或滚动时触发
      return;
    }
    preTrRunning = true;
    runTrJobs(batch, true)
      .catch(() => {})
      .finally(() => {
        preTrRunning = false;
        schedulePreTrTick(300); // 批间留 300ms 喘息，温和对待免费接口，避免限流
      });
  }

  function schedulePreTrTick(delay = 500, force = false) {
    if (preTrTimer && !force) return;
    if (preTrTimer) { clearTimeout(preTrTimer); preTrTimer = null; }
    updatePreTrBadge();
    if (!state.preTrEnabled || OFFLINE) return;
    preTrTimer = setTimeout(preTrTick, delay);
  }

  function shortProviderName(p) {
    if (p === 'edge') return state.lang === 'en' ? 'Edge' : '微软';
    if (p === 'google') return 'Google';
    if (p === 'llm') return 'LLM';
    return p;
  }
  function trOrigHtml(e) {
    const text = trSourceOf(e);
    if (e.kind === 'file') return '<pre class="code-out">' + esc(text) + '</pre>';
    if (e.kind === 'user') return '<div class="md body-text">' + mdLite(text) + '</div>';
    if (e.kind === 'thinking') return '<div class="md body-text think-text">' + mdLite(text) + '</div>';
    if (e.kind === 'reply' || e.kind === 'note') return '<div class="md body-text">' + mdLite(text) + '</div>';
    return '<div class="md out-md">' + mdLite(text) + '</div>';
  }
  function trDoneHtml(e, text) {
    if (e.kind === 'file') return '<pre class="code-out">' + esc(text) + '</pre>';
    if (e.kind === 'user') return '<div class="md body-text tr-text">' + mdLite(text) + '</div>';
    if (e.kind === 'thinking') return '<div class="md body-text think-text tr-text">' + mdLite(text) + '</div>';
    if (e.kind === 'reply' || e.kind === 'note') return '<div class="md body-text tr-text">' + mdLite(text) + '</div>';
    return '<div class="md out-md tr-text">' + mdLite(text) + '</div>';
  }
  function renderTrBlock(e, withText) {
    const origHtml = trOrigHtml(e);
    if (!trEligible(e)) return origHtml;
    const mode = trModeOf(e);
    let body = origHtml;
    let meta = '';
    if (mode === 'tr') {
      const item = ensureTr(e);
      if (!item || item.status === 'loading') meta = esc(item.note || t('trLoading'));
      else if (item.status === 'error') {
        meta = '<span class="tr-err">' + esc(t('trFailed')) + '</span><button class="mini-link" data-tr-retry="' + esc(e.key) + '">' + esc(t('trRetry')) + '</button>';
        const list = item.attempts && item.attempts.length
          ? '<ul class="tr-attempts">' + item.attempts.map((a) => '<li><b>' + esc(shortProviderName(a.provider)) + '</b>：' + esc(a.reason) + '</li>').join('') + '</ul>'
          : '<div class="tr-attempt-raw">' + esc(item.error) + '</div>';
        body = '<div class="tr-fail-wrap">' + list + '</div>' + origHtml;
      } else if (item.same) {
        meta = esc(t('trSame'));
      } else {
        meta = esc(trProviderLabel(item.provider)) + ' · ' + esc(t('trAutoNote'));
        body = trDoneHtml(e, item.text || '');
      }
    }
    const lab = trLabelsOf(e);
    return (
      '<div class="tr-box' + (mode === 'tr' ? ' is-tr' : '') + '" data-tr-entry="' + esc(e.key) + '" data-tr-target="' + esc(trTarget()) + '">' +
      '<div class="tr-bar">' +
      '<span class="tr-seg" title="' + esc(t('trTitle')) + '">' +
      '<button class="tr-tab' + (mode === 'orig' ? ' active' : '') + '" data-tr-mode="orig" data-tr-key="' + esc(e.key) + '" aria-pressed="' + (mode === 'orig') + '">' + esc(lab.source) + '</button>' +
      '<button class="tr-tab' + (mode === 'tr' ? ' active' : '') + '" data-tr-mode="tr" data-tr-key="' + esc(e.key) + '" aria-pressed="' + (mode === 'tr') + '">' + esc(lab.target) + '</button>' +
      '</span>' +
      '<span class="tr-label">' + esc(trKindLabelOf(e)) + '</span>' +
      (meta ? '<span class="tr-meta">' + meta + '</span>' : '') +
      '</div>' +
      '<div class="tr-body">' + body + '</div>' +
      '</div>'
    );
  }
  function trRefreshEntry(e) {
    if (!e || !state.model) return;
    const art = document.querySelector('.entry[data-key="' + e.key + '"]');
    const body = art && art.querySelector('.e-body');
    if (body) body.innerHTML = bodyHtml(e);
  }
  function refreshTrBoxes(e) {
    if (!state.trace || !state.model) return;
    const boxes = document.querySelectorAll('.tr-box[data-tr-entry="' + e.key + '"]');
    for (const box of boxes) {
      if (box.dataset.trTarget !== trTarget()) continue;
      box.outerHTML = renderTrBlock(e, true);
    }
  }

  // ============================================================
  //  记录页
  // ============================================================
  function heroHtml() {
    const tr = state.trace;
    const s = tr.session;
    const c = s.counts;
    const desc = t('heroDesc', {
      turns: c.turns,
      steps: (c.steps || 0) + (c.users || 0),
      thinking: c.thinking,
      dialog: (c.users || 0) + (c.replies || 0),
      cmd: countCmd(),
      file: countFiles(),
      tool: countTool(),
      media: countMedia(),
      collab: countCollab(),
      internal: c.internal ? t('heroInternalFragment', { n: c.internal }) : '',
      model: s.model || '—',
      start: fmtTime(s.startedAt),
      end: fmtTime(s.endedAt),
    });
    const live = !OFFLINE && state.live ? '<span class="live-pill on" id="live-pill">● ' + t('live') + '</span>' : '<span id="live-pill"></span>';
    return (
      '<section class="hero">' +
      '  <div class="hero-main">' +
      '    <div class="crumb"><span class="crumb-ico">' + SVG.clock + '</span>' + esc(fmtDateDot(s.startedAt)) + ' <span class="slash">/</span> ' + t('crumbBack') +
        ' <span class="agent-pill">' + esc(agentName(s.source)) + '</span> ' + live + '</div>' +
      '    <h1 class="hero-title"><span>' + esc(s.title) + '</span> <em>' + t('recordSuffix') + '</em></h1>' +
      '    <p class="hero-desc">' + esc(desc) + '</p>' +
      '    <div class="hero-links">' +
      '      <button class="hlink" data-action="last-reply">' + t('heroLinkLast') + ' →</button>' +
      '      <button class="hlink" data-action="first-input">' + t('heroLinkFirst') + ' →</button>' +
      '      <button class="hlink" data-action="go-tech">' + t('heroLinkTech') + ' →</button>' +
      '    </div>' +
      '  </div>' +
      '  <aside class="hero-side">' +
      '    <button class="thumb" data-img="__trace__" data-img-title="' + esc(s.title + ' · ' + t('overviewTag')) + '" title="' + esc(t('mediaOpen')) + '">' +
      '      <span class="thumb-tag">' + t('overviewTag') + ' · ' + c.turns + ' ' + t('unitTurns') + ' / ' + c.steps + ' ' + t('unitSteps') + '</span>' +
      (state.thumbUrl ? '<img src="' + state.thumbUrl + '" alt="' + esc(t('thumbAlt')) + '">' : '<span class="thumb-empty">' + t('ovEmpty') + '</span>') +
      '      <span class="thumb-link">' + t('overviewLink') + ' ↗</span>' +
      '    </button>' +
      '    <div class="thumb-legend">' +
      '      <span><i style="background:#2563eb"></i>' + (state.lang === 'en' ? 'Prompt' : '提问') + '</span>' +
      '      <span><i style="background:#8b5cf6"></i>' + t('tagThinking') + '</span>' +
      '      <span><i style="background:#f59e0b"></i>' + (state.lang === 'en' ? 'Cmd' : '命令') + '</span>' +
      '      <span><i style="background:#10b981"></i>' + (state.lang === 'en' ? 'Edit' : '改文件') + '</span>' +
      '      <span><i style="background:#ef4444"></i>' + (state.lang === 'en' ? 'Error' : '出错') + '</span>' +
      '    </div>' +
      '  </aside>' +
      '</section>'
    );
  }

  let _catCache = null;
  function modelCounts() {
    if (!state.model) return { all: 0, dialog: 0, thinking: 0, command: 0, file: 0, tool: 0, collab: 0, media: 0, internal: 0, failed: 0 };
    return (_catCache && _catCache.entries === state.model.entries.length) ? _catCache.c : (_catCache = { entries: state.model.entries.length, c: countsOf(state.model.entries) }).c;
  }
  const countCmd = () => modelCounts().command;
  const countFiles = () => modelCounts().file;
  const countTool = () => modelCounts().tool;
  const countMedia = () => modelCounts().media;
  const countCollab = () => modelCounts().collab;

  function noticeHtml() {
    return (
      '<div class="notice">' +
      '<span class="notice-ico">' + SVG.info + '</span>' +
      '<div class="notice-text">' + t('notice') + ' <button class="hlink inline" id="btn-source">' + t('sourceLink') + '</button></div>' +
      '</div>'
    );
  }

  function defaultDigestOpen() {
    return loadPref('digestEverShown', '0') !== '1';
  }

  function digestHtml() {
    const slotHtml = state.digestOpen ? digestExpandedHtml() : digestBarHtml();
    return '<div id="digest-slot">' + slotHtml + '</div>';
  }

  function renderDigestSlot() {
    const slot = document.getElementById('digest-slot');
    if (!slot) return;
    const y = window.scrollY;
    slot.innerHTML = state.digestOpen ? digestExpandedHtml() : digestBarHtml();
    window.scrollTo(0, y);
  }

  function scrollToMainList() {
    const mainEl = document.getElementById('main');
    if (!mainEl) return;
    const tb = document.querySelector('.topbar');
    const tbH = tb ? tb.getBoundingClientRect().height : 56;
    const y = window.scrollY + mainEl.getBoundingClientRect().top - tbH - 10;
    window.scrollTo(0, Math.max(0, Math.round(y)));
  }

  function closeMoreMenu() {
    const pop = document.getElementById('more-pop');
    const btn = document.getElementById('btn-more-menu');
    if (pop && !pop.hidden) pop.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  function toggleMoreMenu() {
    const pop = document.getElementById('more-pop');
    const btn = document.getElementById('btn-more-menu');
    if (!pop) return;
    pop.hidden = !pop.hidden;
    if (btn) btn.setAttribute('aria-expanded', String(!pop.hidden));
  }

  function digestExpandedHtml() {
    const d = state.model && state.model.digest;
    if (!d) return '';
    if (loadPref('digestEverShown', '0') !== '1') savePref('digestEverShown', '1');
    const running = !OFFLINE && d.endedAt && Date.now() - d.endedAt < 90000;
    const errN = d.failures.length;
    const stuckN = d.stuckFailures ? d.stuckFailures.length : errN;
    const recN = errN - stuckN;
    const level = running ? 'running' : !d.lastReply ? 'noreply' : stuckN > 0 ? 'warn' : 'ok';
    const outcome =
      level === 'running' ? t('dgOutcomeRunning') :
      level === 'noreply' ? t('dgOutcomeNoReply') :
      stuckN > 0 ? (recN > 0 ? t('dgOutcomeStuckWithRec', { stuck: stuckN, rec: recN }) : t('dgOutcomeStuck', { stuck: stuckN })) :
      recN > 0 ? t('dgOutcomeRecovered', { n: recN }) : t('dgOutcomeOk');
    const meta = t('dgMeta', {
      turns: d.turns,
      dur: fmtDurPlain(d.durationMs),
      internal: d.internal ? t('dgMetaInternal', { n: d.internal }) : '',
    });
    const facts =
      '<div class="dg-facts">' +
      '<div class="dg-fact"><b>' + d.turns + '<small>' + esc(t('dgFactTurnsUnit')) + '</small></b><span>' + esc(t('dgFactTurns')) + '</span></div>' +
      '<div class="dg-fact' + (d.files.length ? ' is-blue' : '') + '"><b>' + d.files.length + '<small>' + esc(t('dgFactFilesUnit')) + '</small></b><span>' + esc(t('dgFactFiles')) + '</span></div>' +
      '<div class="dg-fact"><b>' + fmtNum(d.toolCalls) + '<small>' + esc(t('dgFactCmdUnit')) + '</small></b><span>' + esc(t('dgFactCmd')) + ' · ' + esc(t('dgFactCmdSub', { n: fmtNum(d.commands) })) + '</span></div>' +
      '<div class="dg-fact' + (stuckN > 0 ? ' is-fail' : ' is-ok') + '"><b>' + stuckN + '<small>' + esc(t('dgFactErrorsUnit')) + '</small></b><span>' + esc(stuckN > 0 ? t('dgFactErrorsStuckLabel') : t('dgFactErrorsClean')) + (recN > 0 && !stuckN ? ' · ' + errN + '→0' : '') + '</span></div>' +
      '</div>';
    const finalHtml = d.lastReply
      ? '<p class="dg-final-text">' + esc(d.lastReplyText || oneL(d.lastReply.step.text, 180)) + '</p>' +
        '<button class="mini-link" data-jump="' + esc(d.lastReply.key) + '">' + esc(t('dgFinalBtn')) + ' · ' + esc(d.lastReply.key) + ' →</button>'
      : '<p class="dg-empty">' + esc(t('dgFinalEmpty')) + '</p>';
    const filesHtml = d.files.length
      ? '<div class="dg-list">' +
        d.files.slice(0, 4).map((f) => {
          const op = f.w && !f.e ? t('dgOpW') : t('dgOpE');
          return (
            '<button class="dg-item" data-jump="' + esc(f.lastKey) + '" title="' + esc(f.path) + '">' +
            '<span class="dg-op">' + esc(op) + '</span>' +
            '<span class="dg-item-main"><b>' + esc(shortenPath(f.path, 44)) + '</b><i>' + esc(t('dgFileCount', { n: f.count })) + '</i></span>' +
            '<span class="dg-item-key">' + esc(f.lastKey) + '</span></button>'
          );
        }).join('') +
        '</div>' +
        (d.files.length > 4 ? '<p class="dg-more">' + esc(t('dgFilesMore', { n: d.files.length - 4 })) + '</p>' : '')
      : '<p class="dg-empty">' + esc(t('dgFilesEmpty')) + '</p>';
    const orderedErrs = d.stuckFailures ? d.stuckFailures.concat(d.recoveredFailures) : d.failures;
    const errsHtml = errN
      ? '<div class="dg-list">' +
        orderedErrs.slice(0, 3).map((e) => {
          const st = e.recovery === 'stuck';
          return (
            '<button class="dg-item" data-jump="' + esc(e.key) + '" title="' + esc(st ? t('dgStuckTip') : t('dgRecTip')) + '">' +
            '<span class="dg-op ' + (st ? 'dg-op-err' : 'dg-op-ok') + '">' + (st ? '!' : '✓') + '</span>' +
            '<span class="dg-item-main"><b>' + esc(e.key + ' · ' + summaryOf(e)) + '</b><i>' + esc(tagLabelOf(e)) + '</i></span>' +
            '<span class="dg-rec-badge ' + (st ? 'bad' : 'ok') + '">' + esc(st ? t('dgStuckBadge') : t('dgRecBadge')) + '</span></button>'
          );
        }).join('') +
        '</div>' +
        (errN > 3 ? '<button class="mini-link dg-more-link" data-digest-cat="failed">' + esc(t('dgErrorsMore', { n: errN })) + '</button>' : '')
      : '<p class="dg-empty dg-empty-ok">' + esc(t('dgErrorsEmpty')) + '</p>';
    const keyLabel = state.keyOnly ? t('dgKeyOn') : t('dgKeyBtn', { n: d.keyKeys.size });
    return (
      '<section class="digest" id="digest" aria-label="' + esc(t('dgKicker')) + '">' +
      '<div class="dg-head"><span class="dg-kicker">' + esc(t('dgKicker')) + '</span><h2 class="dg-title">' + esc(t('dgTitle')) + '</h2><button class="dg-collapse-btn" id="btn-digest-collapse">' + esc(t('dgCollapseBtn')) + ' ▴</button></div>' +
      '<div class="dg-outcome ' + level + '"><span class="dg-dot"></span><span>' + esc(outcome) + '</span></div>' +
      '<div class="dg-meta">' + esc(meta) + '</div>' +
      facts +
      '<div class="dg-grid">' +
      '<div class="dg-panel dg-panel-final"><div class="dg-cap">' + esc(running ? t('dgFinalCapRunning') : t('dgFinalCap')) + '</div>' + finalHtml + '</div>' +
      '<div class="dg-panel"><div class="dg-cap">' + esc(t('dgFilesCap')) + '</div>' + filesHtml + '</div>' +
      '<div class="dg-panel"><div class="dg-cap">' + esc(t('dgErrorsCap')) + '</div>' + errsHtml + '</div>' +
      '</div>' +
      '<div class="dg-actions">' +
      (OFFLINE ? '' : '<button class="btn primary" id="btn-digest-html" title="' + esc(t('exportHtmlTitle')) + '">' + SVG.dl + esc(t('dgExport')) + '</button>') +
      '<button class="btn" id="btn-digest-copy">' + esc(t('dgCopyLink')) + '</button>' +
      '<button class="btn' + (state.keyOnly ? ' active-filter' : '') + '" id="btn-digest-key">' + esc(keyLabel) + '</button>' +
      (OFFLINE ? '' : '<span class="dg-export-sub">' + esc(t('dgExportSub')) + '</span>') +
      '</div>' +
      '</section>'
    );
  }

  function digestBarHtml() {
    const d = state.model && state.model.digest;
    if (!d) return '';
    const running = !OFFLINE && d.endedAt && Date.now() - d.endedAt < 90000;
    const stuckN = d.stuckFailures ? d.stuckFailures.length : d.failures.length;
    const recN = d.failures.length - stuckN;
    const level = running ? 'running' : !d.lastReply ? 'noreply' : stuckN > 0 ? 'warn' : 'ok';
    const text = running ? t('dgBarRunning') :
      !d.lastReply ? t('dgBarNoReply') :
      stuckN > 0 ? t('dgBarWarn', { n: stuckN }) :
      recN > 0 ? t('dgBarOkRec', { n: recN }) : t('dgBarOk');
    const meta = t('dgBarMetaShort', { turns: d.turns, files: d.files.length, err: stuckN });
    const lastJump = d.lastReply
      ? '<button class="mini-link" data-jump="' + esc(d.lastReply.key) + '">' + esc(t('dgJumpLastShort')) + ' →</button>'
      : '';
    return (
      '<div class="dg-bar ' + level + '" id="digest-bar">' +
      '<span class="dg-dot"></span>' +
      '<span class="dg-bar-outcome">' + esc(text) + '</span>' +
      '<span class="dg-bar-meta">' + esc(meta) + '</span>' +
      '<span class="dg-bar-spacer"></span>' +
      lastJump +
      '<button class="dg-bar-btn" id="btn-digest-expand">' + esc(t('dgExpandBtn')) + ' ▾</button>' +
      '</div>'
    );
  }

  function railHtml() {
    const m = state.model;
    const allActive = state.viewMode === 'list' && state.scope === 'all';
    const totalInternal = m.entries.filter((e) => e.kind === 'internal').length;
    let html = '<aside class="rail"><div class="rail-h">' + t('railTitle') + '</div>';
    html += '<div class="rail-sum">' + esc(totalInternal ? t('railSummary', { turns: m.groups.length, internal: totalInternal }) : t('railSummaryNoInternal', { turns: m.groups.length })) + '</div>';
    html +=
      '<button class="rail-item' + (allActive ? ' active' : '') + '" data-rail="all">' +
      '<span class="rail-badge all">' + t('railAllBadge') + '</span>' +
      '<span class="rail-name">' + t('allRecords') + '</span><i>' + m.entries.length + '</i></button>';
    for (const g of m.groups) {
      const active = state.viewMode === 'list' && state.scope === g.index && state.phaseScope == null;
      const q = g.turn.user ? oneL(g.turn.user.text || '', 9) : '';
      html +=
        '<button class="rail-item' + (active ? ' active' : '') + '" data-rail="' + g.index + '">' +
        '<span class="rail-badge">' + g.letter + '</span>' +
        '<span class="rail-name">' + t('turnN', { n: g.index }) + (q ? ' · ' + esc(q) : '') + '</span><i>' + g.entries.length + '</i></button>';
      // 该轮下由 Agent 内部事件触发的循环：缩进挂在所属轮次下面，不算新的一轮
      for (const ph of g.phases) {
        if (ph.index <= 0 || !ph.entries.length) continue;
        const subActive = state.viewMode === 'list' && state.scope === g.index && state.phaseScope === ph.index;
        const lab = ph.internal ? internalRailLabel(ph.internal) : t('internalPhase', { n: ph.index });
        html +=
          '<button class="rail-item rail-sub' + (subActive ? ' active' : '') + '" data-rail="' + g.index + '" data-rail-phase="' + ph.index + '" title="' + esc(lab) + '">' +
          '<span class="rail-sub-ico">↳</span>' +
          '<span class="rail-sub-badge">' + esc(t('internalSubBadge', { n: ph.index })) + '</span>' +
          '<span class="rail-name">' + esc(oneL(lab, 13)) + '</span><i>' + ph.entries.length + '</i></button>';
      }
    }
    html += '<div class="rail-sep"></div>';
    html +=
      '<button class="rail-link' + (state.viewMode === 'tech' ? ' active' : '') + '" data-view="tech"><span class="rl-ico">' + SVG.tech + '</span>' + t('techTitle') + '<i>' + m.entries.length + '</i></button>' +
      '<button class="rail-link' + (state.viewMode === 'files' ? ' active' : '') + '" data-view="files"><span class="rl-ico">' + SVG.folder + '</span>' + t('filesTitle') + '<i>' + m.files.length + '</i></button>' +
      '<p class="rail-note">' + t('railNote') + '</p>' +
      '</aside>';
    return html;
  }

  function chipsHtmlInner(v) {
    const cats = ['all', 'dialog', 'thinking', 'command', 'file', 'tool', 'collab', 'internal', 'media', 'failed'];
    let html = '<div class="chips">';
    for (const c of cats) {
      if ((c === 'failed' || c === 'collab' || c === 'internal') && v.counts[c] === 0) continue;
      const label = t('cat' + cap(c));
      html += '<button class="chip' + (state.cat === c ? ' active' : '') + '" data-cat="' + c + '">' + label + ' <b>' + v.counts[c] + '</b></button>';
    }
    html += '</div><span class="result-count">' + v.list.length + ' / ' + v.total + ' ' + t('unitEntries') + '</span>';
    return html;
  }

  function allVisibleExpanded() {
    const keys = computeView().list.slice(0, state.limit).map((e) => e.key);
    return keys.length > 0 && keys.every((k) => state.expanded.has(k));
  }
  function expandAllLabel() {
    return allVisibleExpanded() ? t('collapseAll') : t('expandAll');
  }
  function keyOnlyLabelHtml() {
    const n = state.model && state.model.digest ? state.model.digest.keyKeys.size : 0;
    return state.keyOnly ? esc(t('dgKeyChipOn')) : esc(t('dgKeyChip')) + ' <span class="btn-count">' + n + '</span>';
  }
  function syncKeyOnlyButtons() {
    const n = state.model && state.model.digest ? state.model.digest.keyKeys.size : 0;
    const kb = document.getElementById('btn-key-only');
    if (kb) {
      kb.classList.toggle('active-filter', state.keyOnly);
      kb.setAttribute('aria-pressed', String(state.keyOnly));
      kb.innerHTML = keyOnlyLabelHtml();
    }
    const db = document.getElementById('btn-digest-key');
    if (db) {
      db.classList.toggle('active-filter', state.keyOnly);
      db.textContent = state.keyOnly ? t('dgKeyOn') : t('dgKeyBtn', { n });
    }
  }
  function toggleKeyOnly() {
    state.keyOnly = !state.keyOnly;
    state.limit = 400;
    syncKeyOnlyButtons();
    renderListArea();
    if (state.keyOnly) {
      const list = document.getElementById('list');
      if (list) requestAnimationFrame(() => list.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }
  function showDigestCategory(cat) {
    state.cat = cat;
    state.keyOnly = false;
    state.limit = 400;
    state.viewMode = 'list';
    renderRecord();
    requestAnimationFrame(() => {
      const list = document.getElementById('list');
      if (list) list.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function listAreaHtml() {
    const v = computeView();
    return (
      '<div class="toolbar">' +
      '<div class="searchbox"><span class="sb-ico">' + SVG.search + '</span>' +
      '<input id="search" type="search" placeholder="' + esc(t('searchPh')) + '" value="' + esc(state.q) + '" autocomplete="off" spellcheck="false">' +
      '<kbd>/</kbd></div>' +
      '<button class="btn' + (state.keyOnly ? ' active-filter' : '') + '" id="btn-key-only" aria-pressed="' + state.keyOnly + '">' + keyOnlyLabelHtml() + '</button>' +
      '<button class="btn" id="btn-expand-all">' + expandAllLabel() + '</button>' +
      '</div>' +
      '<div class="chips-row" id="chips-row">' + chipsHtmlInner(v) + '</div>' +
      '<div id="list">' + listHtml() + '</div>'
    );
  }

  function groupHeadHtml(g, listCount) {
    const tot = g.entries.length;
    const first = g.entries[0];
    const last = g.entries[tot - 1];
    const startAt = first.at;
    const endAt = last.at + (last.durationMs || 0);
    const q = g.turn.user ? oneL(g.turn.user.text || '', 76) : '—';
    const desc = t('groupDesc', { q, steps: tot, dur: fmtDur(g.turn.durationMs || 0) });
    return (
      '<div class="group-head">' +
      '<span class="gh-letter">' + g.letter + '</span>' +
      '<h2 class="gh-title">' + t('turnN', { n: g.index }) + '</h2>' +
      '<span class="gh-range">' + fmtTime(startAt) + ' – ' + fmtTime(endAt) + ' · ' + listCount + ' / ' + tot + ' ' + t('unitEntries') +
        (g.internalCount ? ' · ' + esc(t('internalCount', { n: g.internalCount })) : '') + '</span>' +
      '</div>' +
      '<p class="group-desc">' + esc(desc) + '</p>'
    );
  }

  function listHtml() {
    const v = computeView();
    const list = v.list;
    if (!list.length) return '<div class="empty">' + t('listEmpty') + '</div>';

    const byGroup = new Map();
    for (const e of list) {
      if (!byGroup.has(e.group.index)) byGroup.set(e.group.index, []);
      byGroup.get(e.group.index).push(e);
    }
    let html = '';
    let rendered = 0;
    for (const g of state.model.groups) {
      const ge = byGroup.get(g.index);
      if (!ge || !ge.length) continue;
      html += '<section class="group" data-group="' + g.index + '">' + groupHeadHtml(g, ge.length);
      let mainBuf = [];
      const flushMain = () => {
        if (!mainBuf.length) return;
        html += '<div class="entries">' + mainBuf.join('') + '</div>';
        mainBuf = [];
      };
      for (const ph of g.phases) {
        const pe = ge.filter((e) => e.phaseIndex === ph.index);
        if (!pe.length) continue;
        if (ph.index === 0) {
          for (const e of pe) {
            if (rendered >= state.limit) break;
            mainBuf.push(entryHtml(e));
            rendered++;
          }
          flushMain();
          if (rendered >= state.limit) break;
        } else {
          flushMain();
          if (rendered >= state.limit) break;
          const info = ph.internal ? internalInfo(ph.internal) : null;
          const phTitle = info ? info.label + (info.status ? ' · ' + info.status : '') : t('internalPhase', { n: ph.index });
          const lastE = pe[pe.length - 1];
          const endAt = lastE.at + (lastE.durationMs || 0);
          const inner = [];
          for (const e of pe) {
            if (rendered >= state.limit) break;
            inner.push(entryHtml(e));
            rendered++;
          }
          html +=
            '<div class="subphase" data-phase="' + ph.index + '">' +
            '<div class="subphase-head"><span class="sp-branch">↳</span>' +
            '<span class="sp-badge">' + esc(t('internalSubBadge', { n: ph.index })) + '</span>' +
            '<span class="sp-title">' + esc(phTitle) + '</span>' +
            '<span class="sp-meta">' + fmtTime(pe[0].at) + ' – ' + fmtTime(endAt) + ' · ' + pe.length + ' ' + t('unitEntries') + '</span></div>' +
            '<div class="entries">' + inner.join('') + '</div></div>';
          if (rendered >= state.limit) break;
        }
      }
      flushMain();
      html += '</section>';
      if (rendered >= state.limit) break;
    }
    const remaining = list.length - rendered;
    if (remaining > 0) {
      html += '<div class="more-row"><button class="btn" id="btn-more">' + t('showMore') + ' · ' + remaining + ' ' + t('unitEntries') + '</button></div>';
    }
    return html;
  }

  function tagClassOf(e) {
    if (e.kind === 'media') return e.video ? 'video' : 'media';
    return e.kind;
  }
  function tagLabelOf(e) {
    if (e.kind === 'media') return t(e.video ? 'tagVideo' : 'tagImage');
    const map = { user: 'tagUser', reply: 'tagReply', thinking: 'tagThinking', command: 'tagCommand', file: 'tagFile', tool: 'tagTool', collab: 'tagCollab', note: 'tagNote', internal: 'tagInternal' };
    return t(map[e.kind] || 'tagTool');
  }

  function entryHtml(e) {
    const open = state.expanded.has(e.key);
    const marked = state.marked.has(e.key);
    const meta = metaOf(e);
    return (
      '<article class="entry' + (open ? ' open' : '') + (marked ? ' marked' : '') + '" data-key="' + e.key + '" id="e-' + e.key + '">' +
      '  <div class="e-row">' +
      '    <button class="eye' + (marked ? ' on' : '') + '" data-mark="' + e.key + '" title="' + esc(marked ? t('markOn') : t('markOff')) + '" aria-pressed="' + marked + '">' + (marked ? SVG.eyeOff : SVG.eye) + '</button>' +
      '    <span class="e-code">' + e.key + '</span>' +
      '    <span class="tag tag-' + tagClassOf(e) + '">' + tagLabelOf(e) + '</span>' +
      '    <span class="e-sum">' + esc(summaryOf(e)) + '</span>' +
      '    <span class="e-meta">' + esc(meta) + (e.failed ? '<span class="fail-dot" title="' + esc(t('statusFail')) + '"></span>' : '') + '</span>' +
      '    <span class="chev">' + SVG.chev + '</span>' +
      '  </div>' +
      (open ? '<div class="e-body">' + bodyHtml(e) + '</div>' : '') +
      '</article>'
    );
  }

  function explainHtml(e) {
    return '<details class="expl"><summary>' + t('expandExplain') + '</summary><p>' + esc(explainFor(e)) + '</p></details>';
  }

  function mediaUrlPath(p) {
    return '/api/media/' + encodeURIComponent(state.trace.session.id) + '?path=' + encodeURIComponent(p);
  }
  function mediaUrl(e) {
    return mediaUrlPath(e.media);
  }
  function outImgsHtml(paths) {
    let h = '<div class="out-imgs">';
    for (const p of paths) {
      const u = mediaUrlPath(p);
      h += '<span class="oi"><button class="media-thumb out-thumb" data-img="' + esc(u) + '" data-img-title="' + esc(p) + '" title="' + esc(t('mediaOpen')) + '">' +
        '<img src="' + esc(u) + '" alt="" loading="lazy"></button></span>';
    }
    return h + '</div>';
  }

  function footHtml(e) {
    const rec = JSON.stringify(rawRecord(e), null, 2);
    const href = '#/s/' + encodeURIComponent(state.trace.session.id) + '/' + e.key;
    return (
      '<div class="entry-foot">' +
      '<button class="mini-link" data-fields="' + e.key + '">' + t('fields') + '</button>' +
      '<span class="flex"></span>' +
      '<button class="mini-link" data-copy="' + e.key + '">' + t('copy') + '</button>' +
      '<a class="mini-link" href="' + href + '" data-anchor="' + e.key + '">' + e.key + ' ↗</a>' +
      '</div>' +
      '<pre class="raw-json" data-raw="' + e.key + '" hidden>' + esc(rec) + '</pre>'
    );
  }

  // ============================================================
  //  文件 Diff（把 Edit/Write 的 JSON 参数变成普通人能看懂的红绿对比）
  // ============================================================
  function lineDiff(oldText, newText) {
    const a = String(oldText == null ? '' : oldText).replace(/\r\n/g, '\n').split('\n');
    const b = String(newText == null ? '' : newText).replace(/\r\n/g, '\n').split('\n');
    if (!oldText && newText) return b.map((s) => ({ t: '+', s }));
    if (oldText && !newText) return a.map((s) => ({ t: '-', s }));
    let pre = 0;
    while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
    let suf = 0;
    while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
    const am = a.slice(pre, a.length - suf);
    const bm = b.slice(pre, b.length - suf);
    const out = [];
    for (let i = 0; i < pre; i++) out.push({ t: ' ', s: a[i] });
    const n = am.length;
    const m = bm.length;
    if (n === 0) for (const s of bm) out.push({ t: '+', s });
    else if (m === 0) for (const s of am) out.push({ t: '-', s });
    else if ((n + 1) * (m + 1) > 260000) {
      for (const s of am) out.push({ t: '-', s });
      for (const s of bm) out.push({ t: '+', s });
    } else {
      const W = m + 1;
      const dp = new Uint32Array((n + 1) * W);
      for (let i = n - 1; i >= 0; i--) {
        for (let j = m - 1; j >= 0; j--) {
          dp[i * W + j] = am[i] === bm[j] ? dp[(i + 1) * W + (j + 1)] + 1 : Math.max(dp[(i + 1) * W + j], dp[i * W + (j + 1)]);
        }
      }
      let i = 0;
      let j = 0;
      while (i < n && j < m) {
        if (am[i] === bm[j]) { out.push({ t: ' ', s: am[i] }); i++; j++; }
        else if (dp[(i + 1) * W + j] >= dp[i * W + (j + 1)]) { out.push({ t: '-', s: am[i] }); i++; }
        else { out.push({ t: '+', s: bm[j] }); j++; }
      }
      while (i < n) out.push({ t: '-', s: am[i++] });
      while (j < m) out.push({ t: '+', s: bm[j++] });
    }
    for (let i = a.length - suf; i < a.length; i++) out.push({ t: ' ', s: a[i] });
    return out;
  }

  function collapseDiffRows(rows) {
    const keep = new Uint8Array(rows.length); // 2=保留 0=跳过
    for (let i = 0; i < rows.length; i++) if (rows[i].t !== ' ') keep[i] = 2;
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].t === ' ') continue;
      for (let k = Math.max(0, i - 2); k <= Math.min(rows.length - 1, i + 2); k++) if (!keep[k]) keep[k] = 2;
    }
    const out = [];
    let skip = 0;
    for (let i = 0; i < rows.length; i++) {
      if (keep[i] === 2) {
        if (skip) { out.push({ t: '~', s: t('diffSkip', { n: skip }) }); skip = 0; }
        out.push(rows[i]);
      } else skip++;
    }
    if (skip) out.push({ t: '~', s: t('diffSkip', { n: skip }) });
    return out;
  }

  function diffBlockHtml(oldText, newText, maxRows = 320) {
    const all = collapseDiffRows(lineDiff(oldText, newText));
    const rows = all.slice(0, maxRows);
    let h = '<div class="diff-block">';
    for (const r of rows) {
      if (r.t === '~') {
        h += '<div class="dl skip">' + esc(r.s) + '</div>';
      } else {
        const cls = r.t === '+' ? 'add' : r.t === '-' ? 'del' : 'ctx';
        h += '<div class="dl ' + cls + '"><span class="dl-s">' + (r.t === ' ' ? ' ' : r.t) + '</span><span class="dl-c">' + (esc(r.s) || ' ') + '</span></div>';
      }
    }
    if (all.length > maxRows) h += '<div class="dl skip">' + esc(t('diffPreviewCap', { n: maxRows })) + '</div>';
    return h + '</div>';
  }

  function fileArgsObj(tool) {
    if (tool && tool.args && typeof tool.args === 'object') return tool.args;
    if (tool && tool.argsText) {
      try { return JSON.parse(tool.argsText); } catch (e) {}
    }
    return {};
  }

  function fileDiffArgsHtml(e) {
    const tool = e.tool || {};
    const nm = String(tool.name || '').toLowerCase();
    const op = FILE_TOOLS[nm] || 'r';
    const a = fileArgsObj(tool);
    const rawDetails =
      '<details class="raw-details"><summary>' + esc(t('rawArgsToggle')) + '</summary>' +
      '<div class="term"><pre class="term-code">' + esc(tool.argsText || '—') + '</pre></div></details>';
    if (op === 'e') {
      const edits = Array.isArray(a.edits) ? a.edits : [a];
      let h = '<div class="diff-head"><span class="diff-title">' + esc(t('diffTitle')) + '</span>' +
        (a.replace_all || edits.some((x) => x && x.replace_all) ? '<span class="diff-badge">' + esc(t('diffReplaceAll')) + '</span>' : '') + '</div>';
      edits.forEach((ed, idx) => {
        const o = ed && ed.old_string != null ? String(ed.old_string) : '';
        const nw = ed && ed.new_string != null ? String(ed.new_string) : '';
        h += edits.length > 1 ? '<div class="diff-subcap">#' + (idx + 1) + ' / ' + edits.length + '</div>' : '';
        h += diffBlockHtml(o, nw);
      });
      return h + rawDetails;
    }
    if (op === 'w') {
      const content = a.content != null ? String(a.content) : '';
      const totalLines = content ? content.split(/\r?\n/).length : 0;
      let h = '<div class="diff-head"><span class="diff-title">' + esc(t('diffWriteCap')) + '</span><span class="diff-count">' + esc(t('diffLines', { n: fmtNum(totalLines) })) + '</span></div>';
      h += diffBlockHtml('', content, 180);
      return h + rawDetails;
    }
    return rawDetails;
  }

  function fileDiffOpsHtml(ops) {
    let h = '';
    ops.forEach((e, idx) => {
      const tool = e.tool || {};
      const nm = String(tool.name || '').toLowerCase();
      const op = FILE_TOOLS[nm] || 'r';
      const a = fileArgsObj(tool);
      h += '<div class="fd-op">' +
        '<div class="fd-op-head"><span class="fd-op-badge">' + (op === 'w' ? esc(t('opWrite')) : esc(t('opEdit'))) + '</span>' +
        '<span class="fd-op-time">#' + (idx + 1) + ' · ' + esc(fmtTime(e.at)) + '</span>' +
        '<button class="mini-link" data-jump="' + esc(e.key) + '">' + esc(e.key) + ' →</button></div>';
      if (op === 'w') {
        h += diffBlockHtml('', a.content != null ? String(a.content) : '', 120);
      } else {
        const edits = Array.isArray(a.edits) ? a.edits : [a];
        for (const ed of edits) {
          h += diffBlockHtml(ed && ed.old_string != null ? String(ed.old_string) : '', ed && ed.new_string != null ? String(ed.new_string) : '', 100);
        }
      }
      h += '</div>';
    });
    return h;
  }

  function bodyHtml(e) {
    const parts = [];
    if (e.kind === 'user') {
      parts.push(renderTrBlock(e));
      if (e.user.hasInjected) {
        parts.push(
          '<button class="mini-link reveal" data-toggle-inj="' + e.key + '">' + t('revealPrompt') + ' <span class="muted">· ' + t('promptInjected', { n: fmtNum(e.user.injectedChars) }) + '</span></button>'
        );
        parts.push('<pre class="inj-pre" data-inj="' + e.key + '" hidden>' + esc(e.user.injected) + ' …</pre>');
      }
    } else if (e.kind === 'internal') {
      const info = internalInfo(e);
      let txt = info.text || '';
      let clipped = false;
      if (info.kind === 'summary' && txt.length > 4000) {
        txt = txt.slice(0, 4000);
        clipped = true;
      }
      parts.push(
        '<div class="internal-box">' +
        '<div class="internal-head"><span class="internal-badge">' + esc(t('tagInternal')) + '</span>' +
        '<span class="internal-title">' + esc(info.label) + '</span>' +
        (info.status ? '<span class="internal-status' + (/失败|Failed/i.test(info.status) ? ' fail' : '') + '">' + esc(info.status) + '</span>' : '') +
        '<span class="internal-chars">' + fmtNum(info.text.length) + ' ' + t('unitChars') + '</span></div>' +
        (info.kind === 'summary' ? '<p class="internal-desc">' + esc(info.summary) + '</p>' : '') +
        '<div class="md body-text internal-text">' + mdLite(txt) + '</div>' +
        (clipped ? '<p class="internal-note">' + esc(t('internalPreviewNote')) + '</p>' : '') +
        '</div>'
      );
    } else if (e.kind === 'thinking') {
      parts.push(renderTrBlock(e));
    } else if (e.kind === 'reply' || e.kind === 'note') {
      parts.push(renderTrBlock(e));
    } else {
      const tool = e.tool || {};
      const ec = exitCodeOf(tool);
      let st = tool.status === 'running' ? 'running' : tool.ok === false ? 'fail' : 'ok';
      let stLabel = t('status' + cap(st));
      if (e.kind === 'command' && ec !== null) {
        st = ec === 0 ? 'ok' : 'fail';
        stLabel = t('exitCode') + ' ' + ec;
      }
      const cwd = (state.trace && state.trace.session.cwd) || '';
      parts.push(
        '<div class="meta-line"><span class="st ' + st + '">' + stLabel + '</span>' +
          '<span class="dot-sep">·</span>' + esc(fmtDur(e.durationMs)) +
          (cwd ? '<span class="dot-sep">·</span><span class="cwd">' + esc(cwd) + '</span>' : '') +
          (e.failed && e.recovery ? '<span class="st-recovery ' + e.recovery + '" title="' + esc(e.recovery === 'stuck' ? t('dgStuckTip') : t('dgRecTip')) + '">' + esc(e.recovery === 'stuck' ? t('dgStuckBadge') : t('dgRecBadge')) + '</span>' : '') +
          '</div>'
      );
      if (e.kind === 'command') {
        const a = tool.args && typeof tool.args === 'object' ? tool.args : {};
        const cmd = a.command || a.cmd || tool.argsText || '';
        parts.push('<div class="term"><div class="term-cap">' + t('cmdCap') + '</div><pre class="term-code">$ ' + esc(cmd) + '</pre></div>');
      } else if (e.kind === 'file') {
        parts.push(fileDiffArgsHtml(e));
      } else {
        parts.push('<div class="term"><div class="term-cap plain">' + t('argsCap') + ' · ' + esc(tool.name || 'tool') + '</div><pre class="term-code">' + esc(tool.argsText || '—') + '</pre></div>');
      }
      parts.push(explainHtml(e));
      if (e.kind === 'media' && e.media) {
        if (e.video) parts.push('<div class="media-na">' + t('videoNa') + ' ' + esc(e.media) + '</div>');
        else if (OFFLINE) parts.push('<div class="media-na">' + t('mediaOffline') + ' · ' + esc(e.media) + '</div>');
        else {
          const u = mediaUrl(e);
          parts.push(
            '<div class="media-row"><button class="media-thumb" data-img="' + esc(u) + '" data-img-title="' + esc(e.media) + '" title="' + esc(t('mediaOpen')) + '">' +
              '<img src="' + esc(u) + '" alt="' + esc(e.media) + '" loading="lazy"></button><span class="media-cap">' + esc(e.media) + '</span></div>'
          );
        }
      }
      if (tool.resultText) {
        parts.push(
          '<div class="out-head"><span>' + t('outputCap') + '</span><span class="out-stat">' + fmtNum(tool.resultChars || tool.resultText.length) + ' ' + t('unitChars') + '</span></div>' +
          renderTrBlock(e)
        );
        const imgs = outImagesOf(e);
        if (imgs.length) parts.push(outImgsHtml(imgs));
      } else if (st !== 'running') {
        parts.push('<div class="out-head"><span>' + t('outputCap') + '</span></div><div class="out-empty">' + t('noOutput') + '</div>');
      }
    }
    parts.push(footHtml(e));
    return parts.join('');
  }

  // ---------- 技术对照 / 文件视图 ----------
  function techHtml() {
    const tr = state.trace;
    const s = tr.session;
    const m = state.model;
    const c = countsOf(m.entries);
    // 工具聚合
    const map = new Map();
    for (const e of m.entries) {
      if (!e.tool) continue;
      const k = e.tool.name || 'tool';
      const o = map.get(k) || { name: k, count: 0, ms: 0, fail: 0 };
      o.count++;
      o.ms += e.durationMs || 0;
      if (e.failed) o.fail++;
      map.set(k, o);
    }
    const stats = Array.from(map.values()).sort((a, b) => b.count - a.count || b.ms - a.ms);
    const maxCount = Math.max(1, ...stats.map((x) => x.count));

    const cards = [
      [t('statEntries'), c.all],
      [t('statThinking'), c.thinking],
      [t('statCommands'), c.command],
      [t('statFiles'), c.file],
      [t('statTools'), c.tool],
      [t('statCollab'), c.collab],
      ...(c.internal ? [[t('statInternal'), c.internal]] : []),
      [t('statMedia'), c.media],
      [t('statFailed'), c.failed],
      [t('statTurns'), c.turns != null ? s.counts.turns : m.groups.length],
      [t('statSpan'), fmtDur(s.durationMs)],
      [t('statModel'), s.model || '—'],
      [t('statMarked'), state.marked.size],
    ];
    const statHtml = cards
      .map(([k, v]) => '<div class="stat-card"><span>' + esc(k) + '</span><b>' + esc(String(v)) + '</b></div>')
      .join('');

    const toolRows = stats.length
      ? '<div class="ttable">' +
        '<div class="tt-row tt-head"><span>' + t('thTool') + '</span><span>' + t('thCount') + '</span><span>' + t('thTime') + '</span><span>' + t('thAvg') + '</span><span>' + t('thFail') + '</span><span></span></div>' +
        stats
          .map(
            (x) =>
              '<div class="tt-row"><span class="tt-name">' + esc(x.name) + '</span>' +
              '<span class="tt-num"><b>' + x.count + '</b></span>' +
              '<span class="tt-num">' + esc(fmtDur(x.ms)) + '</span>' +
              '<span class="tt-num">' + esc(fmtDur(x.count ? x.ms / x.count : 0)) + '</span>' +
              '<span class="tt-num' + (x.fail ? ' err' : '') + '">' + x.fail + '</span>' +
              '<span class="tt-bar"><i style="width:' + Math.max(4, Math.round((x.count / maxCount) * 100)) + '%"></i></span></div>'
          )
          .join('') +
        '</div>'
      : '<div class="empty small">—</div>';

    // 类型分布
    const totalChars = m.entries.reduce((a, e) => a + (e.step && e.step.chars ? e.step.chars : 0) + (e.tool ? (e.tool.argsChars || 0) + (e.tool.resultChars || 0) : 0), 0);
    const rowsByKind = ['user', 'reply', 'thinking', 'command', 'file', 'tool', 'collab', 'internal', 'media', 'note']
      .map((kind) => {
        const es = m.entries.filter((e) => e.kind === kind);
        const chars = es.reduce((a, e) => a + (e.step && e.step.chars ? e.step.chars : 0) + (e.tool ? (e.tool.argsChars || 0) + (e.tool.resultChars || 0) : 0), 0);
        return { kind, n: es.length, chars };
      })
      .filter((x) => x.n > 0);
    const maxKind = Math.max(1, ...rowsByKind.map((x) => x.n));
    const distHtml = rowsByKind.length
      ? rowsByKind
          .map(
            (x) =>
              '<div class="dist-row"><span class="tag tag-' + x.kind + '">' + t('tag' + cap(x.kind)) + '</span>' +
              '<span class="dist-bar"><i class="bar-' + x.kind + '" style="width:' + Math.max(3, Math.round((x.n / maxKind) * 100)) + '%"></i></span>' +
              '<span class="dist-num">' + x.n + ' · ' + fmtNum(x.chars) + ' ' + t('unitChars') + '</span></div>'
          )
          .join('') + '<p class="panel-note">' + fmtNum(totalChars) + ' ' + t('unitChars') + '</p>'
      : '<div class="empty small">—</div>';

    return (
      '<div class="panel">' +
      '<div class="panel-head"><h2>' + t('techTitle') + '</h2><button class="btn" id="btn-export-md">' + t('exportMd') + '</button></div>' +
      '<div class="stat-grid">' + statHtml + '</div>' +
      '<h3 class="ph3">' + t('toolTableTitle') + '</h3>' + toolRows +
      '<h3 class="ph3">' + t('typeDistTitle') + '</h3>' + distHtml +
      '</div>'
    );
  }

  function filesHtml() {
    const files = state.model.files;
    const changed = files.filter((f) => f.ops && f.ops.length);
    const readOnly = files.filter((f) => !f.ops || !f.ops.length);
    let changedHtml;
    if (!changed.length) {
      changedHtml = '<p class="dg-empty">' + esc(t('dgFilesEmpty')) + '</p>';
    } else {
      changedHtml = changed
        .map((f, idx) => {
          const ops = [];
          if (f.w) ops.push(t('opWrite') + ' ×' + f.w);
          if (f.e) ops.push(t('opEdit') + ' ×' + f.e);
          return (
            '<details class="fd-card"' + (idx < 5 ? ' open' : '') + '>' +
            '<summary><span class="fd-path" title="' + esc(f.path) + '">' + esc(shortenPath(f.path, 68)) + '</span>' +
            '<span class="fd-ops">' + ops.map((o) => '<em>' + esc(o) + '</em>').join('') + '</span>' +
            '<span class="fd-count">' + f.ops.length + '</span></summary>' +
            '<div class="fd-body">' + fileDiffOpsHtml(f.ops) + '</div></details>'
          );
        })
        .join('');
    }
    const readHtml = readOnly.length
      ? '<div class="fd-read-block"><div class="dg-cap">' + esc(t('filesReadCap', { n: readOnly.length })) + '</div>' +
        '<div class="ftable">' +
        readOnly
          .map(
            (f) =>
              '<div class="ft-row ft-read"><span class="ft-path" title="' + esc(f.path) + '">' + esc(shortenPath(f.path, 64)) + '</span>' +
              '<span class="ft-ops"><em>' + esc(t('opRead')) + ' ×' + f.r + '</em></span>' +
              '<span class="ft-num">' + f.count + '</span>' +
              '<span class="ft-last"><button class="mini-link" data-jump="' + f.lastKey + '">' + f.lastKey + ' →</button></span></div>'
          )
          .join('') +
        '</div></div>'
      : '';
    return (
      '<div class="panel ftable">' +
      '<div class="panel-head"><h2>' + t('filesTitle') + '</h2></div>' +
      '<p class="panel-note">' + t('filesNote') + '</p>' +
      '<div class="dg-cap">' + esc(t('filesChangedCap', { n: changed.length })) + '</div>' +
      changedHtml +
      readHtml +
      '</div>'
    );
  }

  function mainHtml() {
    if (state.viewMode === 'tech') return techHtml();
    if (state.viewMode === 'files') return filesHtml();
    return listAreaHtml();
  }

  function renderRecord() {
    if (!state.trace || !state.model) return;
    const y = window.scrollY;
    app.innerHTML =
      topbarHtml('record') +
      '<main class="record">' +
      heroHtml() +
      digestHtml() +
      noticeHtml() +
      '<div class="layout">' +
      railHtml() +
      '<section class="main" id="main">' + mainHtml() + '</section>' +
      '</div>' +
      '</main>';
    window.scrollTo(0, y);
    applyZoom();
    updatePreTrBadge();
    schedulePreTrTick(600);
  }

  function renderListArea() {
    schedulePreTrTick(800);
    const v = computeView();
    const chips = $('#chips-row');
    const list = $('#list');
    const btn = $('#btn-expand-all');
    if (chips) chips.innerHTML = chipsHtmlInner(v);
    if (list) list.innerHTML = listHtml();
    if (btn) btn.textContent = expandAllLabel();
    syncKeyOnlyButtons();
  }

  function applyZoom() {
    try {
      document.body.style.zoom = String(state.fontScale / 100);
    } catch (e) {}
  }

  function setEntryTr(key, mode) {
    if (mode !== 'tr' && mode !== 'orig') return;
    if (mode === 'tr') state.trOn.add(key);
    else state.trOn.delete(key);
    const e = state.model && state.model.byKey.get(key);
    if (!e) return;
    const art = document.querySelector('.entry[data-key="' + key + '"]');
    if (art && art.classList.contains('open') && art.querySelector('.tr-box')) trRefreshEntry(e);
  }

  function retryEntryTr(key) {
    const e = state.model && state.model.byKey.get(key);
    if (!e) return;
    state.trCache.delete(trKeyOf(e));
    trRefreshEntry(e);
  }

  function setLang(lang) {
    if (lang !== 'zh' && lang !== 'en') return;
    state.lang = lang;
    schedulePreTrTick(400, true);
    state.trOn.clear();
    savePref('lang', lang);
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    if (state.view === 'record' && state.trace) {
      renderRecord();
      document.title = state.trace.session.title + ' · ' + t('docTitleRecord');
    } else if (state.view === 'home') {
      renderHome();
    } else if (state.view === 'error') {
      renderError(state.errMsg || '');
    }
  }

  // ============================================================
  //  交互动作
  // ============================================================
  function toggleExpand(key) {
    if (state.expanded.has(key)) state.expanded.delete(key);
    else state.expanded.add(key);
    renderListArea();
  }

  function toggleMark(key) {
    if (state.marked.has(key)) state.marked.delete(key);
    else state.marked.add(key);
    // 顶栏计数
    const sw = document.getElementById('hide-marked-label');
    if (sw) sw.innerHTML = t('hideMarked') + ' <b>' + state.marked.size + '</b>';
    if (state.hideMarked) renderListArea();
    else {
      const art = document.getElementById('e-' + key);
      if (art) {
        const marked = state.marked.has(key);
        art.classList.toggle('marked', marked);
        const eye = art.querySelector('.eye');
        if (eye) {
          eye.classList.toggle('on', marked);
          eye.setAttribute('aria-pressed', String(marked));
          eye.innerHTML = marked ? SVG.eyeOff : SVG.eye;
          eye.title = marked ? t('markOn') : t('markOff');
        }
      }
    }
  }

  function toggleExpandAll() {
    const keys = computeView().list.slice(0, state.limit).map((e) => e.key);
    if (allVisibleExpanded()) keys.forEach((k) => state.expanded.delete(k));
    else keys.forEach((k) => state.expanded.add(k));
    renderListArea();
  }

  function focusEntry(key) {
    if (!key || !state.model) return;
    const e = state.model.byKey.get(key);
    if (!e) return;
    state.viewMode = 'list';
    state.scope = 'all';
    state.phaseScope = null;
    state.keyOnly = false;
    state.cat = 'all';
    state.q = '';
    state.hideMarked = false;
    state.expanded.add(key);
    const idx = state.model.entries.indexOf(e);
    if (idx >= state.limit) state.limit = idx + 40;
    renderRecord();
    requestAnimationFrame(() => {
      const node = document.getElementById('e-' + key);
      if (node) {
        node.scrollIntoView({ block: 'center' });
        node.classList.add('flash');
        setTimeout(() => node.classList.remove('flash'), 1400);
      }
    });
  }

  function lastReplyEntry() {
    const arr = state.model.entries;
    for (let i = arr.length - 1; i >= 0; i--) if (arr[i].kind === 'reply') return arr[i].key;
    return arr.length ? arr[arr.length - 1].key : '';
  }
  function firstUserEntry() {
    const f = state.model.entries.find((e) => e.kind === 'user');
    return f ? f.key : '';
  }

  function copyText(text, msgKey) {
    const done = () => toast(t(msgKey || 'copied'));
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, done));
    } else fallbackCopy(text, done);
  }
  function fallbackCopy(text, done) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      if (ok) done();
    } catch (e) {}
  }

  function downloadText(text, name, type) {
    const blob = new Blob([text], { type: type || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  function fileStem() {
    const id = (state.trace && state.trace.session.id) || 'trace';
    return 'think-replay-' + String(id).split(':').pop().replace(/[^a-zA-Z0-9_-]+/g, '-').slice(-12);
  }

  function buildMarkdown() {
    const tr = state.trace;
    const s = tr.session;
    const c = s.counts;
    const out = [];
    out.push('# ' + s.title, '');
    out.push('> ' + agentName(s.source) + (s.model ? ' · ' + s.model : '') + ' · ' + fmtDateDot(s.startedAt) + ' ' + fmtTime(s.startedAt) + ' · ' + t('statSpan') + ' ' + fmtDur(s.durationMs));
    out.push('> ' + c.turns + ' ' + t('unitTurns') + ' · ' + c.steps + ' ' + t('unitSteps') + ' · ' + t('tagThinking') + ' ' + c.thinking + ' · ' + t('tagCommand') + ' ' + c.tools + ' · ' + t('tagReply') + ' ' + c.replies, '');
    for (const g of state.model.groups) {
      out.push('## ' + g.letter + ' · ' + t('turnN', { n: g.index }) + (g.turn.user ? ' — ' + oneL(g.turn.user.text || '', 120) : ''), '');
      for (const e of g.entries) {
        if (e.kind === 'user') out.push('**' + t('tagUser') + '** ' + e.key + '：' + e.user.text, '');
        else if (e.kind === 'thinking') out.push('- ' + e.key + ' ' + t('tagThinking') + '：' + oneL(e.step.text, 800));
        else if (e.kind === 'internal') { const info = internalInfo(e); out.push('', '> ' + e.key + ' [' + t('tagInternal') + '] ' + info.label + (info.status ? ' · ' + info.status : ''), '', info.text, ''); }
        else if (e.kind === 'reply') out.push('', '**' + t('tagReply') + '** ' + e.key + '：', '', e.step.text, '');
        else if (e.kind === 'tool' || e.kind === 'file' || e.kind === 'command' || e.kind === 'media') {
          out.push('- ' + e.key + ' ' + tagLabelOf(e) + ' `' + e.tool.name + '` ' + (e.failed ? '✗' : '✓') + ' ' + fmtDur(e.durationMs) + '：`' + oneL(String(e.tool.argsText || '').replace(/\s+/g, ' '), 160) + '`');
        }
      }
      out.push('');
    }
    out.push('<!-- generated by think-replay -->');
    return out.join('\n');
  }

  function clientRedactText(text) {
    let out = String(text || '');
    let count = 0;
    const patterns = [
      /\bgh[pousr]_[A-Za-z0-9]{16,}\b/g,
      /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
      /\bsk-[A-Za-z0-9_-]{20,}\b/g,
      /\bAKIA[0-9A-Z]{16}\b/g,
      /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
    ];
    for (const re of patterns) out = out.replace(re, (m) => { count++; return '***REDACTED***'; });
    out = out.replace(/(\bBearer\s+)(?!REDACTED\b)[A-Za-z0-9._~+/=-]{18,}/gi, (m, p1) => { count++; return p1 + '***REDACTED***'; });
    return { text: out, count };
  }

  async function downloadFromServer(url, fallbackName) {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const redactedCount = Number(res.headers.get('X-Redacted-Count') || 0);
    const blob = await res.blob();
    let name = fallbackName;
    const cd = res.headers.get('Content-Disposition') || '';
    const m = /filename="?([^";]+)"?/i.exec(cd);
    if (m && m[1]) name = m[1];
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
    return { name, redactedCount };
  }

  function toastRedactedResult(kindLabel, count) {
    if (count > 0) toast(t('exportRedactedToast', { n: count }));
    else toast(kindLabel + ' · ' + t('exportDoneToast'));
  }

  function exportJson() {
    if (!state.trace) return;
    if (OFFLINE) {
      const c = clientRedactText(JSON.stringify(state.trace, null, 2));
      downloadText(c.text, fileStem() + '.json', 'application/json;charset=utf-8');
      toastRedactedResult('JSON', c.count);
      return;
    }
    downloadFromServer('/api/export-json/' + encodeURIComponent(state.trace.session.id), fileStem() + '.json')
      .then((r) => toastRedactedResult('JSON', r.redactedCount))
      .catch(() => {
        const c = clientRedactText(JSON.stringify(state.trace, null, 2));
        downloadText(c.text, fileStem() + '.json', 'application/json;charset=utf-8');
        toastRedactedResult('JSON', c.count);
      });
  }
  function exportHtml() {
    if (OFFLINE || !state.trace) return;
    toast(t('exportHtmlToast'));
    downloadFromServer('/api/export/' + encodeURIComponent(state.trace.session.id), fileStem() + '.html')
      .then((r) => toastRedactedResult('HTML', r.redactedCount))
      .catch(() => {
        const a = document.createElement('a');
        a.href = '/api/export/' + encodeURIComponent(state.trace.session.id);
        a.download = '';
        document.body.appendChild(a);
        a.click();
        a.remove();
      });
  }
  function exportMd() {
    const raw = buildMarkdown();
    const c = clientRedactText(raw);
    downloadText(c.text, fileStem() + '.md', 'text/markdown;charset=utf-8');
    toastRedactedResult('Markdown', c.count);
  }

  async function importJsonlFile(file) {
    if (!file || OFFLINE) return;
    if (file.size > 60 * 1024 * 1024) {
      toast(t('importFail') + 'file > 60 MB');
      return;
    }
    toast(t('importReading'));
    try {
      const text = await file.text();
      const res = await fetch('/api/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: file.name || 'imported.jsonl', text }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j || !j.ok) throw new Error((j && (j.message || j.error)) || 'HTTP ' + res.status);
      toast(t('importOk'));
      location.hash = '#/s/' + encodeURIComponent(j.id);
    } catch (err) {
      toast(t('importFail') + String((err && err.message) || err));
    }
  }

  function setupDropZone() {
    if (OFFLINE || typeof document === 'undefined' || !document.body) return;
    const veil = document.createElement('div');
    veil.id = 'drop-veil';
    veil.hidden = true;
    veil.innerHTML = '<div class="drop-card"><div class="drop-icon">⇩</div><h3>' + esc(t('dropTitle')) + '</h3><p>' + esc(t('dropSub')) + '</p></div>';
    document.body.appendChild(veil);
    let depth = 0;
    const hasFiles = (ev) => ev.dataTransfer && Array.from(ev.dataTransfer.types || []).includes('Files');
    window.addEventListener('dragenter', (ev) => {
      if (!hasFiles(ev)) return;
      ev.preventDefault();
      depth++;
      veil.hidden = false;
    });
    window.addEventListener('dragover', (ev) => {
      if (!hasFiles(ev)) return;
      ev.preventDefault();
      if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'copy';
    });
    window.addEventListener('dragleave', () => {
      depth = Math.max(0, depth - 1);
      if (!depth) veil.hidden = true;
    });
    window.addEventListener('drop', (ev) => {
      if (!hasFiles(ev)) return;
      ev.preventDefault();
      depth = 0;
      veil.hidden = true;
      const f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
      if (f) importJsonlFile(f);
    });
  }

  function rawDownload() {
    if (OFFLINE || !state.trace) return;
    location.href = '/api/bundle/' + encodeURIComponent(state.trace.session.id);
  }

  function bumpFont(delta) {
    state.fontScale = Math.max(80, Math.min(140, state.fontScale + delta));
    savePref('fontScale', String(state.fontScale));
    applyZoom();
    toast(state.fontScale + '%');
  }

  // ============================================================
  //  弹窗（说明 / 来源与缺项）
  // ============================================================
  function infoHtml(kind) {
    const zh = state.lang !== 'en';
    if (kind === 'help') {
      if (zh) {
        return (
          '<section><h4>这是什么</h4><p>把一次 Agent 会话的记录按发生顺序摊平成一条一条：用户提问、思考、命令、文件操作、工具、图片与回复。每一条都能展开看原文，像核对执行记录一样逐条过。</p></section>' +
          '<section><h4>怎么读</h4><ul>' +
          '<li><b>先看摘要</b>：页面顶部的「30 秒看懂」先给结论、AI 最后答复、改过的文件和出错的地方；点「只看重点」能把几百条记录收成几条关键节点，随时可切回全部。</li>' +
          '<li><b>点任意一行</b>展开 / 收起原文；同一行的箭头同效。</li>' +
          '<li><b>点行首的星标</b>给这条加书签；开启顶栏「隐藏已标记」后，加书签的行会在列表里隐藏（只影响当前屏幕显示，不影响导出）。</li>' +
          '<li><b>左侧「记录目录」</b>按你的真实提问分轮；Agent 内部触发的后台任务通知 / 上下文摘要会缩进挂在所属轮次下面，不算新的一轮。「文件改动」页按文件直接汇总红绿 Diff（红删绿增），「技术对照」看工具次数与耗时。</li>' +
          '<li><b>搜索框</b>过滤对话、命令、输出；分类小标签可按 对话 / 思考 / 命令 / 文件 / 工具 / 图片 / 出错 过滤。</li>' +
          '<li><b>右上缩略图</b>是彩色时间带：蓝=你的提问、紫=思考、橙=命令、绿=改文件、靛=答复、红=出错；点开看大图、缩放、保存 PNG。</li>' +
          '<li>顶栏 <b>A− / A+</b> 可整体放大或缩小文字；<b>说明语言</b>切换中文 / English（只影响界面说明）。展开英文的思考 / 回复 / 输出后，点正文上方的 <b>EN / 中文</b>（旁边写着「思考过程 · 译文」「执行输出 · 译文」）就只翻译这一条，随时点 EN 切回原文。</li>' +
          '<li><b>发给别人</b>：点「导出网页」下载一个 HTML，对方双击离线就能看（不含图片；已缓存好的译文会一并内嵌，对方断网也能切译文），导出网页 / JSON / Markdown 都会自动打码常见 token 与密码；「复制本页链接」适合同一台电脑。</li>' +
          '<li><b>看别人的记录</b>：在首页点「导入日志」，或直接把 <code>.jsonl</code> 会话文件拖进窗口（支持 WorkBuddy / WorkBuddy AI），只在本地解析。</li>' +
          '</ul></section>' +
          '<section><h4>快捷键</h4><p><kbd>/</kbd> 聚焦搜索　<kbd>Esc</kbd> 关闭预览 / 弹窗</p></section>' +
          '<section><h4>数据与隐私</h4><p>只监听 127.0.0.1，会话文件只在本机读取。顶栏「预翻译」默认开启：打开会话后会把<strong>思考 / 回复 / 提问</strong>的外文提前发给免费翻译接口（优先微软 Edge、失败换 Google）存到本机缓存，只填缓存不改屏幕原文，你点「中文」时秒切；命令日志与文件内容不预翻译。关掉「预翻译」开关后，只有你手动点某条译文时才发那条文本。译文缓存在本机 <code>~/.think-replay/translate-cache/</code>（跨会话、重启不失效）；也可设 <code>THINK_REPLAY_TRANSLATE_PROVIDER=off</code> 关闭未缓存文本外发（已缓存仍可用），或设 <code>llm</code> 配本机模型离线翻译。导出网页 / JSON / Markdown 默认打码疑似密钥，屏幕原文不打码；「原始文件包」与命令行 export 保留未打码原文，请勿直接外传。</p></section>'
        );
      }
      return (
        '<section><h4>What is this</h4><p>Flattens one agent session into an ordered list of entries — user prompt, thinking, commands, file operations, tools, images and replies. Every entry expands to its original text, so you can audit the run line by line.</p></section>' +
        '<section><h4>How to read</h4><ul>' +
        '<li><b>Start with the gist</b>: the “30-second read” at the top shows the outcome, the AI’s final reply, changed files and errors. Click “Key moments” to fold hundreds of entries down to a few highlights, and switch back to all at any time.</li>' +
        '<li><b>Click any row</b> to expand / collapse the original text.</li>' +
        '<li><b>Click the star</b> to bookmark an entry; “Hide flagged” hides bookmarked rows on screen (does not change exports).</li>' +
        '<li><b>Left rail</b> lists your real prompts as turns. Internal loop events (background-task notices, context summaries) are nested under the turn they belong to — labelled “Internal 1 · …” — and are not counted as new turns; click one to view just that phase. The technical view and files live below.</li>' +
        '<li><b>Search</b> filters dialogue, commands and output; chips filter by type.</li>' +
        '<li><b>The thumbnail</b> is a color ribbon: blue = prompt, purple = thinking, orange = commands, green = file edits, indigo = reply, red = errors. Click to zoom and save PNG.</li>' +
        '<li><b>A− / A+</b> scale the whole page; <b>UI language</b> switches Chinese / English for interface text only. For Chinese thinking / replies / output, expand an entry and click the <b>中文 / EN</b> toggle (labelled “Thinking · Translation”, “Output · Translation”) — it translates just that entry, and one click switches back to the original.</li>' +
        '<li><b>Share</b>: click “Share page” to download one offline HTML (images not embedded); exported HTML / JSON / Markdown auto-redact common tokens and passwords. “Copy page link” works on the same machine.</li>' +
        '</ul></section>' +
        '<section><h4>Shortcuts</h4><p><kbd>/</kbd> focus search　<kbd>Esc</kbd> close preview / dialog</p></section>' +
        '<section><h4>Privacy</h4><p>Reads local session files only and listens on 127.0.0.1 only. No external request is made unless you click the translation toggle on a specific entry: then only that entry’s text is sent to the translator (Google Translate by default; set <code>THINK_REPLAY_TRANSLATE_PROVIDER=llm</code> to use your own local LLM). Translations are cached under <code>~/.think-replay/</code>. Export JSON / Markdown / raw bundle always use the original text.</p></section>'
      );
    }
    // source & gaps
    const s = state.trace ? state.trace.session : {};
    const idLine = '<code>' + esc(s.id || '—') + '</code>';
    const pathLine = '<code>~/.workbuddy/projects/**/&lt;session-id&gt;.jsonl</code>';
    if (zh) {
      return (
        '<section><h4>来源</h4><p>会话 ' + idLine + ' · ' + esc(agentName(s.source)) + ' · 模型 ' + esc(s.model || '—') + '<br>本地记录文件：' + pathLine + '</p></section>' +
        '<section><h4>记录映射</h4><ul>' +
        '<li><code>message / user</code> → 用户（<code>&lt;user_query&gt;</code> 为提问，<code>&lt;system-reminder&gt;</code> 折叠为系统注入）；若内容是 <code>&lt;task-notification&gt;</code> 或 <code>&lt;cb_summary&gt;</code> → 内部（不算新一轮）</li>' +
        '<li><code>reasoning</code> → 思考</li>' +
        '<li><code>function_call</code> → 命令 / 文件 / 工具（按工具名与参数归类）</li>' +
        '<li><code>function_call_result</code> → 执行输出（按 callId 配回上一条调用）</li>' +
        '<li><code>message / assistant</code> → 答复</li>' +
        '</ul></section>' +
        '<section><h4>已知缺项</h4><ul>' +
        '<li>没有录屏、鼠标轨迹与界面截图（本工具只读记录文本）。</li>' +
        '<li>系统注入只保留 400 字预览并默认折叠，完整原文请看「原始文件包」。</li>' +
        '<li>记录原文不改写、不补写；条目里的译文是按需生成的自动翻译（可随时切回原文），不是记录本身。</li>' +
        '<li>图片仅在路径出现在工具参数里、且本机文件仍存在时才能预览；离线导出文件不内嵌媒体。</li>' +
        '<li>每条耗时由相邻记录的时间戳差估算。</li>' +
        '</ul></section>'
      );
    }
    return (
      '<section><h4>Source</h4><p>Session ' + idLine + ' · ' + esc(agentName(s.source)) + ' · model ' + esc(s.model || '—') + '<br>Local file: ' + pathLine + '</p></section>' +
      '<section><h4>Mapping</h4><ul><li><code>message / user</code> → user; <code>&lt;task-notification&gt;</code> / <code>&lt;cb_summary&gt;</code> → internal (not a new turn)</li><li><code>reasoning</code> → thinking</li><li><code>function_call</code> → command / file / tool</li><li><code>function_call_result</code> → output</li><li><code>message / assistant</code> → reply</li></ul></section>' +
      '<section><h4>Known gaps</h4><ul>' +
      '<li>No screen recording or mouse trace — text records only.</li>' +
      '<li>System context keeps a 400-character preview and is folded by default; use “Raw file” for the original.</li>' +
      '<li>Recorded text is never rewritten; the per-entry translation is an on-demand machine translation you can switch off, not part of the record.</li>' +
      '<li>Images preview only when a path appears in tool arguments and the file still exists locally; offline exports do not embed media.</li>' +
      '<li>Per-entry durations are estimated from adjacent timestamps.</li>' +
      '</ul></section>'
    );
  }

  function openInfo(kind) {
    const dlg = document.getElementById('dlg');
    if (!dlg) return;
    $('#dlg-title').textContent = kind === 'help' ? t('help') : t('sourceLink');
    $('#dlg-body').innerHTML = infoHtml(kind);
    if (dlg.showModal) dlg.showModal();
    else dlg.setAttribute('open', '');
  }
  function closeInfo() {
    const dlg = document.getElementById('dlg');
    if (dlg && dlg.open) dlg.close();
  }

  // ============================================================
  //  放大预览（Lightbox）：图片 / 轨迹图，滚轮缩放、拖拽、保存
  // ============================================================
  function applyLb() {
    const lb = state.lb;
    const img = document.getElementById('lb-img');
    if (img) img.style.transform = 'translate(' + lb.x + 'px,' + lb.y + 'px) scale(' + lb.scale + ')';
    const pct = document.getElementById('lb-pct');
    if (pct) pct.textContent = Math.round(lb.scale * 100) + '%';
  }
  function openLightbox(src, title, opts) {
    opts = opts || {};
    const box = document.getElementById('lightbox');
    const img = document.getElementById('lb-img');
    if (!box || !img || !src) return;
    state.lb = { open: true, scale: 1, x: 0, y: 0, drag: null, dl: opts.download || src, dlName: opts.downloadName || '' };
    $('#lb-title').textContent = title || '';
    img.src = src;
    img.alt = title || '';
    const dl = document.getElementById('lb-dl');
    dl.href = state.lb.dl;
    dl.download = state.lb.dlName || 'image';
    dl.textContent = opts.isTrace ? t('lbSave') : t('lbSaveImg');
    const hint = document.getElementById('lb-hint');
    if (hint) hint.textContent = t('lbHint');
    box.hidden = false;
    document.body.classList.add('no-scroll');
    applyLb();
  }
  function closeLightbox() {
    const box = document.getElementById('lightbox');
    if (box) box.hidden = true;
    const img = document.getElementById('lb-img');
    if (img) img.removeAttribute('src');
    document.body.classList.remove('no-scroll');
    state.lb.open = false;
    state.lb.drag = null;
  }
  function openTracePreview() {
    if (!state.trace) return;
    const hi = overviewDataUrl(state.trace, 2) || state.thumbUrl;
    openLightbox(hi, state.trace.session.title + ' · ' + t('overviewTag'), { isTrace: true, download: hi, downloadName: fileStem() + '-trace.png' });
  }
  function lbZoom(factor) {
    state.lb.scale = Math.max(0.2, Math.min(8, state.lb.scale * factor));
    applyLb();
  }
  function lbFit() {
    state.lb.scale = 1;
    state.lb.x = 0;
    state.lb.y = 0;
    applyLb();
  }

  // ============================================================
  //  实时跟随
  // ============================================================
  function closeWatch() {
    if (state.es) {
      try {
        state.es.close();
      } catch (e) {}
      state.es = null;
    }
    clearTimeout(state.syncTimer);
    state.live = false;
  }
  function updateLivePill(on, text) {
    state.live = on;
    const el = document.getElementById('live-pill');
    if (!el) return;
    el.className = on ? 'live-pill on' : '';
    el.textContent = on ? '● ' + (text || t('live')) : '';
  }
  function connectWatch(id) {
    if (OFFLINE || typeof EventSource === 'undefined') return;
    closeWatch();
    const es = new EventSource('/api/watch/' + encodeURIComponent(id));
    state.es = es;
    es.onopen = () => updateLivePill(true);
    es.onerror = () => updateLivePill(false, '');
    es.addEventListener('rev', (e) => {
      let rev = '';
      try {
        rev = (JSON.parse(e.data) || {}).rev || '';
      } catch (err) {}
      if (!rev || rev === state.liveRev) return;
      const first = !state.liveRev;
      state.liveRev = rev;
      if (first) {
        updateLivePill(true);
        return;
      }
      clearTimeout(state.syncTimer);
      state.syncTimer = setTimeout(() => flushSync(id), 900);
    });
  }
  async function flushSync(id) {
    if (state.view !== 'record' || !state.trace || state.trace.session.id !== id) return;
    try {
      const r = await fetch('/api/trace/' + encodeURIComponent(id), { cache: 'no-store' });
      if (!r.ok) return;
      const tr = await r.json();
      if (!state.trace || tr.session.id !== state.trace.session.id) return;
      liveApply(tr);
    } catch (e) {}
  }
  function liveApply(tr) {
    state.trace = tr;
    state.model = buildModel(tr);
    _catCache = null;
    state.thumbUrl = overviewDataUrl(tr, 1.25);
    updateLivePill(true);
    renderRecord();
    const now = Date.now();
    if (now - state.lastSyncToast > 15000) {
      state.lastSyncToast = now;
      toast(t('synced'));
    }
  }

  // ============================================================
  //  打开会话 / 路由 / 错误页
  // ============================================================
  function setTrace(tr) {
    if (preTrTimer) { clearTimeout(preTrTimer); preTrTimer = null; }
    state.trace = tr;
    state.model = buildModel(tr);
    _catCache = null;
    state.thumbUrl = overviewDataUrl(tr, 1.25);
    state.viewMode = 'list';
    state.scope = 'all';
    state.phaseScope = null;
    state.cat = 'all';
    state.q = '';
    state.hideMarked = false;
    state.marked = new Set();
    state.expanded = new Set();
    state.keyOnly = false;
    state.digestOpen = defaultDigestOpen();
    state.trOn = new Set();
    state.trCache = new Map();
    state.limit = 400;
    state.liveRev = '';
  }

  async function openRecord(id, anchor) {
    closeWatch();
    state.view = 'record';
    try {
      let tr;
      if (OFFLINE) {
        tr = window.__TRACE__;
        if (!tr) throw new Error('no embedded trace');
      } else {
        const res = await fetch('/api/trace/' + encodeURIComponent(id), { cache: 'no-store' });
        if (!res.ok) throw new Error(res.status === 404 ? t('errNotFound') : t('errLoad') + ' (HTTP ' + res.status + ')');
        tr = await res.json();
      }
      setTrace(tr);
      renderRecord();
      document.title = tr.session.title + ' · ' + t('docTitleRecord');
      if (!OFFLINE) connectWatch(id);
      if (anchor) focusEntry(anchor);
      else window.scrollTo(0, 0);
    } catch (err) {
      renderError((err && err.message) || String(err));
    }
  }

  function renderError(msg) {
    state.view = 'error';
    state.errMsg = msg;
    app.innerHTML =
      topbarHtml('home') +
      '<main class="home"><div class="empty err-card"><h2>' + t('errLoad') + '</h2><p>' + esc(msg) + '</p>' +
      '<button class="btn primary" id="btn-back-home">' + t('backHome') + '</button></div></main>';
  }

  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    if (h.indexOf('s/') === 0) {
      const rest = h.slice(2);
      const slash = rest.indexOf('/');
      const idPart = slash > -1 ? rest.slice(0, slash) : rest;
      const anchor = slash > -1 ? decodeURIComponent(rest.slice(slash + 1)) : '';
      const id = decodeURIComponent(idPart);
      if (state.view === 'record' && state.trace && state.trace.session.id === id && !OFFLINE) {
        if (anchor) focusEntry(anchor);
        else scrollToMainList();
        return;
      }
      openRecord(id, anchor);
    } else {
      closeWatch();
      if (OFFLINE) return;
      state.view = 'home';
      state.trace = null;
      state.model = null;
      applyZoom();
      loadHome();
    }
  }

  // ============================================================
  //  事件
  // ============================================================
  function toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 1900);
  }

  let dragging = false;

  function bind() {
    app.addEventListener('click', (ev) => {
      const tgt = ev.target;
      if (!tgt || !tgt.closest) return;
      const hit = (sel) => tgt.closest(sel);

      // 顶栏
      if (hit('#brand')) {
        if (state.view !== 'home' && !OFFLINE) location.hash = '#/';
        else if (state.view !== 'home' && OFFLINE) window.scrollTo({ top: 0 });
        return;
      }
      const langBtn = hit('.lang-btn');
      if (langBtn) {
        setLang(langBtn.dataset.lang);
        return;
      }
      const trTab = hit('.tr-tab');
      if (trTab) {
        setEntryTr(trTab.dataset.trKey, trTab.dataset.trMode);
        return;
      }
      const trRetry = hit('[data-tr-retry]');
      if (trRetry) {
        retryEntryTr(trRetry.dataset.trRetry);
        return;
      }
      if (hit('#btn-font-up')) return bumpFont(15);
      if (hit('#btn-font-down')) return bumpFont(-15);
      if (hit('#btn-export-html') || hit('#btn-digest-html')) return exportHtml();
      if (hit('#btn-export-json')) { closeMoreMenu(); return exportJson(); }
      if (hit('#btn-raw')) { closeMoreMenu(); return rawDownload(); }
      if (hit('#btn-digest-copy')) return copyText(location.href, 'linkCopied');
      if (hit('#btn-digest-key') || hit('#btn-key-only')) return toggleKeyOnly();
      const dgCat = hit('[data-digest-cat]');
      if (dgCat) return showDigestCategory(dgCat.dataset.digestCat);
      if (hit('#btn-more-menu')) { toggleMoreMenu(); return; }
      if (hit('#btn-export-md-menu')) { closeMoreMenu(); return exportMd(); }
      if (hit('#btn-help-record')) { closeMoreMenu(); return openInfo('help'); }
      if (!hit('.more-wrap')) closeMoreMenu();
      if (hit('#btn-digest-expand')) { state.digestOpen = true; renderDigestSlot(); return; }
      if (hit('#btn-digest-collapse')) { state.digestOpen = false; renderDigestSlot(); return; }
      if (hit('#btn-help')) return openInfo('help');
      if (hit('#btn-source')) return openInfo('source');

      // 首页
      if (hit('#btn-home-refresh')) {
        loadHome();
        return;
      }
      if (hit('#btn-demo') || hit('#btn-demo-empty')) {
        openDemo();
        return;
      }
      if (hit('#btn-import-jsonl')) {
        const fi = document.getElementById('file-import');
        if (fi) fi.click();
        return;
      }
      if (hit('#btn-clear-home-filter')) {
        state.homeFilter = 'all';
        state.homeQuery = '';
        const hs = document.getElementById('home-search');
        if (hs) hs.value = '';
        renderSessionGrid();
        return;
      }
      const hfc = hit('[data-home-filter]');
      if (hfc) {
        state.homeFilter = hfc.dataset.homeFilter || 'all';
        renderSessionGrid();
        return;
      }
      const ag = hit('[data-agent]');
      if (ag) {
        state.agentFilter = ag.dataset.agent;
        renderHome();
        return;
      }
      const sc = hit('.s-card');
      if (sc) {
        location.hash = '#/s/' + encodeURIComponent(sc.dataset.id);
        return;
      }
      if (hit('#btn-back-home')) {
        location.hash = '#/';
        return;
      }

      // hero 链接
      const act = hit('[data-action]');
      if (act) {
        const a = act.dataset.action;
        if (a === 'last-reply') focusEntry(lastReplyEntry());
        else if (a === 'first-input') focusEntry(firstUserEntry());
        else if (a === 'go-tech') {
          state.viewMode = 'tech';
          renderRecord();
          scrollToMainList();
        }
        return;
      }

      // 侧栏
      const rail = hit('[data-rail]');
      if (rail) {
        const v = rail.dataset.rail;
        state.viewMode = 'list';
        state.scope = v === 'all' ? 'all' : Number(v);
        state.phaseScope = v !== 'all' && rail.dataset.railPhase != null ? Number(rail.dataset.railPhase) : null;
        state.limit = 400;
        renderRecord();
        scrollToMainList();
        return;
      }
      const rv = hit('[data-view]');
      if (rv) {
        state.viewMode = rv.dataset.view;
        renderRecord();
        scrollToMainList();
        return;
      }

      // 工具栏 / chips
      if (hit('#btn-expand-all')) return toggleExpandAll();
      if (hit('#btn-more')) {
        state.limit += 400;
        renderListArea();
        return;
      }
      const chip = hit('.chip');
      if (chip) {
        state.cat = chip.dataset.cat;
        state.limit = 400;
        renderListArea();
        return;
      }

      // 条目交互
      const mark = hit('[data-mark]');
      if (mark) {
        ev.stopPropagation();
        toggleMark(mark.dataset.mark);
        return;
      }
      const fld = hit('[data-fields]');
      if (fld) {
        const key = fld.dataset.fields;
        const art = document.getElementById('e-' + key);
        const pre = art && art.querySelector('[data-raw]');
        if (pre) {
          const show = pre.hidden;
          pre.hidden = !show;
          fld.textContent = show ? t('fieldsHide') : t('fields');
        }
        return;
      }
      const cp = hit('[data-copy]');
      if (cp) {
        const e = state.model.byKey.get(cp.dataset.copy);
        if (e) copyText(copyTextOf(e), 'copied');
        return;
      }
      const tinj = hit('[data-toggle-inj]');
      if (tinj) {
        const key = tinj.dataset.toggleInj;
        const pre = document.querySelector('[data-inj="' + key + '"]');
        if (pre) pre.hidden = !pre.hidden;
        return;
      }
      if (hit('#btn-export-md')) return exportMd();
      const jump = hit('[data-jump]');
      if (jump) {
        focusEntry(jump.dataset.jump);
        return;
      }
      const imgBtn = hit('[data-img]');
      if (imgBtn) {
        const v = imgBtn.dataset.img;
        if (v === '__trace__') {
          openTracePreview();
        } else {
          const title = imgBtn.dataset.imgTitle || '';
          openLightbox(v, title, { download: v, downloadName: (title.split(/[\\/]/).pop() || 'image') });
        }
        return;
      }
      const anchorA = hit('[data-anchor]');
      if (anchorA) return; // 让 <a href> 走 hash 路由
      const row = hit('.e-row');
      if (row) {
        const art = row.closest('.entry');
        if (art) toggleExpand(art.dataset.key);
        return;
      }
    });

    app.addEventListener('change', (ev) => {
      const el = ev.target;
      if (!el || !el.id) return;
      if (el.id === 'chk-pre-tr') {
        state.preTrEnabled = !!el.checked;
        savePref('preTr', state.preTrEnabled ? '1' : '0');
        schedulePreTrTick(200, true);
      } else if (el.id === 'chk-hide-marked') {
        state.hideMarked = el.checked;
        state.limit = 400;
        renderListArea();
      } else if (el.id === 'file-import') {
        const f = el.files && el.files[0];
        if (f) importJsonlFile(f);
        el.value = '';
      } else if (el.id === 'home-sort') {
        state.homeSort = el.value || 'recent';
        renderSessionGrid();
      } else if (el.id === 'scope-select') {
        const v = el.value;
        state.scope = v === 'all' ? 'all' : Number(v);
        state.phaseScope = null;
        state.limit = 400;
        state.viewMode = 'list';
        renderRecord();
        scrollToMainList();
      }
    });

    app.addEventListener('input', (ev) => {
      const el = ev.target;
      if (!el) return;
      if (el.id === 'search') {
        state.q = el.value;
        state.limit = 400;
        renderListArea();
      } else if (el.id === 'home-search') {
        state.homeQuery = el.value;
        renderSessionGrid();
      }
    });

    app.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && ev.target && ev.target.classList && ev.target.classList.contains('s-card')) {
        location.hash = '#/s/' + encodeURIComponent(ev.target.dataset.id);
      }
    });

    // 图片加载失败（比如文件已被删）→ 换成占位
    app.addEventListener(
      'error',
      (ev) => {
        const el = ev.target;
        if (el && el.tagName === 'IMG' && el.closest('.media-thumb')) {
          const oi = el.closest('.oi');
          if (oi) oi.classList.add('broken');
          const row = el.closest('.media-row');
          if (row) row.classList.add('broken');
        }
      },
      true
    );

    // 弹窗
    document.addEventListener('click', (ev) => {
      const tgt = ev.target;
      if (!tgt || !tgt.closest) return;
      if (tgt.closest('#dlg-close')) closeInfo();
      const dlg = document.getElementById('dlg');
      if (dlg && tgt === dlg) dlg.close();
    });

    // Lightbox
    const lbClose = document.getElementById('lb-close');
    if (lbClose) lbClose.addEventListener('click', closeLightbox);
    const lbIn = document.getElementById('lb-zoom-in');
    if (lbIn) lbIn.addEventListener('click', () => lbZoom(1.25));
    const lbOut = document.getElementById('lb-zoom-out');
    if (lbOut) lbOut.addEventListener('click', () => lbZoom(0.8));
    const lbFitBtn = document.getElementById('lb-fit');
    if (lbFitBtn) lbFitBtn.addEventListener('click', lbFit);
    const stage = document.getElementById('lb-stage');
    if (stage) {
      stage.addEventListener(
        'wheel',
        (ev) => {
          if (!state.lb.open) return;
          ev.preventDefault();
          lbZoom(ev.deltaY < 0 ? 1.12 : 0.89);
        },
        { passive: false }
      );
      stage.addEventListener('pointerdown', (ev) => {
        if (!state.lb.open) return;
        state.lb.drag = { sx: ev.clientX, sy: ev.clientY, x: state.lb.x, y: state.lb.y };
        try {
          stage.setPointerCapture(ev.pointerId);
        } catch (e) {}
      });
      stage.addEventListener('pointermove', (ev) => {
        const d = state.lb.drag;
        if (!d) return;
        state.lb.x = d.x + (ev.clientX - d.sx);
        state.lb.y = d.y + (ev.clientY - d.sy);
        applyLb();
      });
      const end = () => {
        state.lb.drag = null;
      };
      stage.addEventListener('pointerup', end);
      stage.addEventListener('pointercancel', end);
      stage.addEventListener('dblclick', () => {
        if (!state.lb.open) return;
        if (Math.abs(state.lb.scale - 1) < 0.01) {
          state.lb.scale = 2;
          state.lb.x = 0;
          state.lb.y = 0;
        } else lbFit();
        applyLb();
      });
      stage.addEventListener('click', (ev) => {
        if (ev.target === stage) closeLightbox();
      });
    }

    // 快捷键
    document.addEventListener('keydown', (ev) => {
      const dlg = document.getElementById('dlg');
      if (ev.key === 'Escape') {
        closeMoreMenu();
        if (state.lb.open) {
          closeLightbox();
          ev.preventDefault();
          return;
        }
        if (dlg && dlg.open) dlg.close();
        return;
      }
      if (state.view !== 'record' || !state.trace) return;
      const tag = (ev.target && ev.target.tagName) || '';
      if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
      if (ev.key === '/' && state.viewMode === 'list') {
        const s = document.getElementById('search');
        if (s) {
          ev.preventDefault();
          s.focus();
          s.select();
        }
      }
    });

    window.addEventListener('resize', () => {});
  }

  // ============================================================
  //  启动
  // ============================================================
  function init() {
    state.lang = loadPref('lang', 'zh') === 'en' ? 'en' : 'zh';
    state.fontScale = Math.max(80, Math.min(140, Number(loadPref('fontScale', '100')) || 100));
    state.preTrEnabled = !OFFLINE && loadPref('preTr', '1') !== '0';
    document.documentElement.lang = state.lang === 'en' ? 'en' : 'zh-CN';
    bind();
    applyZoom();

    if (OFFLINE && window.__TRACE__) {
      state.view = 'record';
      setTrace(window.__TRACE__);
      renderRecord();
      document.title = state.trace.session.title + ' · ' + t('docTitleRecord');
      return;
    }

    setupDropZone();
    if (!OFFLINE) {
      window.addEventListener('scroll', () => {
        if (!state.preTrEnabled || state.view !== 'record') return;
        const now = Date.now();
        if (now - lastScrollPreTrTs > 1000) {
          lastScrollPreTrTs = now;
          schedulePreTrTick(800);
        }
      }, { passive: true });
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) schedulePreTrTick(400);
      });
    }
    window.addEventListener('hashchange', route);
    state.homeTimer = setInterval(() => {
      if (state.view !== 'home' || document.hidden) return;
      const ae = document.activeElement;
      if (ae && ae.id === 'home-search') return;
      loadHome();
    }, 6000);
    route();
  }

  init();
})();
