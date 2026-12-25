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
      trProviderLlm: 'LLM',
      trProviderCache: '本地缓存',
      trAutoNote: '自动翻译',
      hideMarked: '隐藏已标记',
      scope: '记录范围',
      scopeAll: '全部记录',
      scopeGroup: '仅第 {n} 轮',
      exportJson: '导出 JSON',
      exportJsonTitle: '导出 JSON：给程序或排查问题用的完整结构化数据',
      exportHtml: '导出网页',
      exportHtmlTitle: '导出单个 HTML 文件：发给同事，对方双击就能看（不含图片，离线可看）',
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
      homeSearchPh: '按标题、工作区或模型查找…',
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
      dgOutcomeOk: '没有记录到失败的命令或工具，最后给出了答复',
      dgOutcomeWarn: '过程里出现过 {n} 次报错，最后仍给出了答复（可逐条点开看）',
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
      dgExportSub: '单个 HTML 文件，离线可看，不含图片',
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
      filesTitle: '文件与校验值',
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
      filesNote: '路径从工具参数里自动提取；校验值本轮未计算（文件可能在会话之后被改动）。',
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
      trProviderLlm: 'LLM',
      trProviderCache: 'local cache',
      trAutoNote: 'auto-translated',
      hideMarked: 'Hide flagged',
      scope: 'Scope',
      scopeAll: 'All entries',
      scopeGroup: 'Turn {n} only',
      exportJson: 'Export JSON',
      exportJsonTitle: 'Export JSON: full structured data for scripts or debugging',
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
      homeSearchPh: 'Search by title, workspace or model…',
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
      dgOutcomeOk: 'No failed commands or tools were recorded, and a final reply was given',
      dgOutcomeWarn: '{n} errors occurred along the way, and a final reply was still given (click to inspect each)',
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
      dgExportSub: 'One HTML file, works offline, no images inside',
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
      filesTitle: 'Files & checksums',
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
      filesNote: 'Paths are extracted from tool arguments; checksums are not computed in this run (files may have changed since).',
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
  const agentName = (src) => ({ workbuddy: 'WorkBuddy', 'workbuddy-ai': 'WorkBuddy AI', demo: '示例对话', 'claude-code': 'Claude Code', codex: 'Codex' }[src] || src || 'Agent');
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
        const f = files.get(e.path) || { path: e.path, r: 0, w: 0, e: 0, count: 0, lastKey: '', lastAt: 0 };
        f[op]++;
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

  function explainFor(e) {
    const lang = state.lang;
    const cwd = (state.trace && state.trace.session.cwd) || '';
    const name = (e.tool && e.tool.name) || 'tool';
    if (e.kind === 'command') {
      const a = e.tool && e.tool.args && typeof e.tool.args === 'object' ? e.tool.args : {};
      const cmd = oneL(a.command || a.cmd || '', 70);
      return lang === 'en'
        ? 'Runs a shell command' + (cwd ? ' in ' + cwd : '') + (cmd ? ' — `' + cmd + '`.' : '.')
        : '在' + (cwd ? '工作区 ' + cwd : '终端') + '执行一条 shell 命令' + (cmd ? '：`' + cmd + '`' : '') + '。';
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

    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, W, H);

    // header
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    g.fillStyle = '#111827';
    g.font = '700 21px ' + F;
    g.fillText(oneL(s.title, 46), 44, 46);
    g.fillStyle = '#8a94a6';
    g.font = '400 12.5px ' + F;
    const c = s.counts;
    g.fillText(
      t('ovHeader') + '  ·  ' + c.turns + ' ' + t('unitTurns') + ' / ' + c.steps + ' ' + t('unitSteps') + '  ·  ' + fmtTime(s.startedAt) + ' – ' + fmtTime(s.endedAt),
      44, 68
    );
    g.strokeStyle = '#edf1f7';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(44, 86);
    g.lineTo(W - 44, 86);
    g.stroke();

    // plot area
    const x0 = 52;
    const x1 = W - 52;
    const yTop = 122;
    const yBot = H - 78;
    g.strokeStyle = '#f1f4f9';
    for (let i = 0; i < 4; i++) {
      const y = yTop + ((yBot - yTop) * i) / 3;
      g.beginPath();
      g.moveTo(x0, y);
      g.lineTo(x1, y);
      g.stroke();
    }

    const steps = [];
    for (const turn of trace.turns || []) for (const st of turn.steps || []) steps.push({ s: st, turn });
    const n = steps.length;
    if (!n) {
      g.fillStyle = '#8a94a6';
      g.font = '400 14px ' + F;
      g.textAlign = 'center';
      g.fillText(t('ovEmpty'), W / 2, (yTop + yBot) / 2);
      return cv;
    }
    const xAt = (i) => (n === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * i) / (n - 1));
    const yOf = (st) => {
      const lv = Math.max(0, Math.min(1, ovLevel(st)));
      return yBot - lv * (yBot - yTop);
    };
    const veryDense = n > 420;

    // group separators + letters（标签太挤时跳过，避免重叠）
    let cursor = 0;
    let lastLabelX = -9999;
    const labelStep = veryDense ? Math.ceil((trace.turns || []).length / 12) : 1;
    (trace.turns || []).forEach((turn, gi) => {
      const cnt = (turn.steps || []).length;
      if (!cnt) return;
      const gx = xAt(cursor);
      if (gi > 0) {
        g.strokeStyle = '#e6ebf4';
        g.setLineDash([3, 4]);
        g.beginPath();
        g.moveTo(gx, yTop - 10);
        g.lineTo(gx, yBot + 8);
        g.stroke();
        g.setLineDash([]);
      }
      if (gi % labelStep === 0) {
        const lab = letterFor(gi) + ' · ' + t('turnN', { n: turn.index });
        g.font = '600 11px ' + F;
        const lw = g.measureText(lab).width;
        const lx = Math.min(gx + 6, x1 - lw);
        if (lx - lastLabelX > 54) {
          g.fillStyle = '#9aa4b5';
          g.textAlign = 'left';
          g.fillText(lab, lx, yTop - 8);
          lastLabelX = lx + lw;
        }
      }
      cursor += cnt;
    });

    // gradient line
    const grad = g.createLinearGradient(x0, 0, x1, 0);
    grad.addColorStop(0, '#6d5bd0');
    grad.addColorStop(0.5, '#2563eb');
    grad.addColorStop(1, '#0e9fb5');
    g.strokeStyle = grad;
    g.lineWidth = veryDense ? 1.25 : 1.9;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.beginPath();
    steps.forEach((it, i) => {
      const x = xAt(i);
      const y = yOf(it.s);
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    });
    g.stroke();

    // nodes
    const every = n > 500 ? Math.ceil(n / 500) : 1;
    const r = veryDense ? 1.8 : 2.9;
    steps.forEach((it, i) => {
      if (i % every !== 0 && i !== n - 1) return;
      g.beginPath();
      g.arc(xAt(i), yOf(it.s), r, 0, Math.PI * 2);
      g.fillStyle = ovColor(it.s);
      g.fill();
      if (!veryDense) {
        g.strokeStyle = '#ffffff';
        g.lineWidth = 1;
        g.stroke();
      }
    });

    // legend
    const ly = H - 34;
    let lx = 52;
    g.font = '400 12px ' + F;
    g.textAlign = 'left';
    const legend = [
      [t('tagThinking'), '#6d5bd0'],
      [t('tagCommand'), '#2563eb'],
      [t('tagFile'), '#0e9fb5'],
      [t('tagReply'), '#12996a'],
      [t('catFailed'), '#dc2626'],
    ];
    for (const [lb, col] of legend) {
      g.fillStyle = col;
      g.beginPath();
      g.arc(lx + 4, ly - 4, 4, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#566074';
      g.fillText(lb, lx + 13, ly);
      lx += 13 + g.measureText(lb).width + 18;
    }
    g.textAlign = 'right';
    g.fillStyle = '#9aa4b5';
    g.font = '400 11.5px ' + F;
    g.fillText('think-replay · ' + t('ovFooter'), W - 52, ly);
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
    eye: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1.8 10s2.9-5 8.2-5 8.2 5 8.2 5-2.9 5-8.2 5-8.2-5-8.2-5z"/><circle cx="10" cy="10" r="2.1" fill="currentColor" stroke="none"/></svg>',
    eyeOff: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1.8 10s2.9-5 8.2-5 8.2 5 8.2 5-2.9 5-8.2 5-8.2-5-8.2-5z" opacity=".45"/><path d="M3.2 3.2l13.6 13.6"/></svg>',
    tech: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M3 6h8M14 6h3M3 10h3M8 10h9M3 14h11"/><circle cx="12.5" cy="6" r="1.6" fill="currentColor" stroke="none"/><circle cx="6.5" cy="10" r="1.6" fill="currentColor" stroke="none"/><circle cx="15.5" cy="14" r="1.6" fill="currentColor" stroke="none"/></svg>',
    folder: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M2.6 6.2c0-1 .8-1.8 1.8-1.8h3l1.6 1.8h5.6c1 0 1.8.8 1.8 1.8v5.6c0 1-.8 1.8-1.8 1.8H4.4c-1 0-1.8-.8-1.8-1.8V6.2z"/></svg>',
    info: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="6"/><path d="M8 7.2v3.6"/><circle cx="8" cy="5.1" r=".7" fill="currentColor" stroke="none"/></svg>',
    dl: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.2v7.6M5 7.1l3 3 3-3M2.8 11.2v1.6c0 .6.4 1 1 1h8.4c.6 0 1-.4 1-1v-1.6"/></svg>',
  };

  // ============================================================
  //  首页
  // ============================================================
  function topbarHtml(mode) {
    const langBtns =
      '<button class="lang-btn' + (state.lang === 'en' ? ' active' : '') + '" data-lang="en">EN</button>' +
      '<button class="lang-btn' + (state.lang === 'zh' ? ' active' : '') + '" data-lang="zh">中文</button>';
    let right = '';
    if (mode === 'record') {
      const s = state.trace ? state.trace.session : null;
      const groups = state.model ? state.model.groups : [];
      right +=
        '<label class="switch" title="' + esc(t('hideMarked')) + '">' +
        '<input type="checkbox" id="chk-hide-marked"' + (state.hideMarked ? ' checked' : '') + '>' +
        '<i class="sw-track"></i>' +
        '<span class="sw-text">' + t('hideMarked') + ' <b>' + state.marked.size + '</b></span>' +
        '</label>' +
        '<span class="scope-box">' + SVG.tech +
        '<select id="scope-select" class="scope-select" title="' + esc(t('scope')) + '">' +
        '<option value="all"' + (state.scope === 'all' ? ' selected' : '') + '>' + t('scopeAll') + '</option>' +
        groups
          .map((g) => '<option value="' + g.index + '"' + (state.scope === g.index ? ' selected' : '') + '>' + esc(t('scopeGroup', { n: g.index })) + '</option>')
          .join('') +
        '</select></span>' +
        (OFFLINE ? '' : '<button class="btn primary" id="btn-export-html" title="' + esc(t('exportHtmlTitle')) + '">' + SVG.dl + t('exportHtml') + '</button>') +
        '<button class="btn" id="btn-export-json" title="' + esc(t('exportJsonTitle')) + '">' + SVG.dl + t('exportJson') + '</button>' +
        (OFFLINE ? '' : '<button class="btn" id="btn-raw" title="' + esc(t('rawFileTitle')) + '">' + SVG.dl + t('rawFile') + '</button>');
    } else {
      right += '<button class="btn ghost" id="btn-help">' + t('help') + '</button>';
    }
    right +=
      '<button class="tb-iconbtn" id="btn-font-down" title="' + esc(t('fontDown')) + '">A−</button>' +
      '<button class="tb-iconbtn" id="btn-font-up" title="' + esc(t('fontUp')) + '">A+</button>';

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
    let list = state.sessions;
    if (state.agentFilter !== 'all') list = list.filter((s) => (s.source || 'unknown') === state.agentFilter);
    const q = state.homeQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((s) => [s.title, s.cwd, s.model, s.agent, s.id].some((x) => String(x || '').toLowerCase().indexOf(q) > -1));
  }

  function homeRailHtml() {
    const agents = agentList();
    let h = '<aside class="rail home-rail"><div class="rail-h">' + t('agentLabel') + '</div>';
    h +=
      '<button class="rail-item' + (state.agentFilter === 'all' ? ' active' : '') + '" data-agent="all">' +
      '<span class="rail-badge all">' + t('railAllBadge') + '</span>' +
      '<span class="rail-name">' + t('agentAll') + '</span><i>' + state.sessions.length + '</i></button>';
    for (const a of agents) {
      const badge = a.id === 'workbuddy-ai' ? 'AI' : (String(a.name || 'A').replace(/[^A-Za-z]/g, '').slice(0, 1) || 'A').toUpperCase();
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

  function renderHome() {
    if (OFFLINE) return;
    const list = filterSessions();
    const agents = agentList();
    if (state.agentFilter !== 'all' && !agents.some((a) => a.id === state.agentFilter)) state.agentFilter = 'all';
    const agentNames = agents.map((a) => a.name).join(' / ') || '—';
    const body = list.length ? '<div class="s-grid" id="s-grid">' + list.map(sessionCardHtml).join('') + '</div>' : homeEmptyHtml();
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
      '    </div>' +
      '  </section>' +
      '  <div class="layout home-layout">' +
           homeRailHtml() +
      '    <section class="home-main" id="home-main">' + body + '</section>' +
      '  </div>' +
      '</main>';
    document.title = t('docTitleHome');
  }

  function renderSessionGrid() {
    const wrap = document.getElementById('home-main');
    const list = filterSessions();
    if (wrap) wrap.innerHTML = list.length ? '<div class="s-grid" id="s-grid">' + list.map(sessionCardHtml).join('') + '</div>' : homeEmptyHtml();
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
    if (OFFLINE || !e) return false;
    const src = trSourceOf(e);
    return !!src && needsTrClient(src, trTarget());
  }
  function trKeyOf(e) {
    return trTarget() + '::' + trSourceOf(e);
  }
  function trModeOf(e) {
    return state.trOn.has(e.key) ? 'tr' : 'orig';
  }
  function trProviderLabel(p) {
    if (p === 'google') return t('trProviderGoogle');
    if (p === 'llm') return t('trProviderLlm');
    return t('trProviderCache');
  }
  function ensureTr(e) {
    if (!trEligible(e)) return null;
    const key = trKeyOf(e);
    const hit = state.trCache.get(key);
    if (hit) return hit;
    const to = trTarget();
    const item = { status: 'loading', text: '', provider: '', error: '', same: false };
    state.trCache.set(key, item);
    fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: trSourceOf(e), to }),
    })
      .then((r) => r.json().then((j) => ({ ok: r.ok, status: r.status, j })))
      .then(({ ok, status, j }) => {
        if (!ok || !j || j.ok === false) {
          throw new Error((j && (j.message || j.error)) || 'HTTP ' + status);
        }
        item.status = 'done';
        item.text = j.text || '';
        item.provider = j.provider || '';
        item.same = !!j.same;
      })
      .catch((err) => {
        item.status = 'error';
        item.error = String((err && err.message) || err);
      })
      .finally(() => refreshTrBoxes(e));
    return item;
  }
  function trOrigHtml(e) {
    const text = trSourceOf(e);
    if (e.kind === 'user') return '<div class="md body-text">' + mdLite(text) + '</div>';
    if (e.kind === 'thinking') return '<div class="md body-text think-text">' + mdLite(text) + '</div>';
    if (e.kind === 'reply' || e.kind === 'note') return '<div class="md body-text">' + mdLite(text) + '</div>';
    return '<div class="md out-md">' + mdLite(text) + '</div>';
  }
  function trDoneHtml(e, text) {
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
      if (!item || item.status === 'loading') meta = esc(t('trLoading'));
      else if (item.status === 'error') {
        meta = '<span class="tr-err">' + esc(t('trFailed')) + '</span><span class="tr-err-d" title="' + esc(item.error) + '">' + esc(item.error) + '</span>' +
          '<button class="mini-link" data-tr-retry="' + esc(e.key) + '">' + esc(t('trRetry')) + '</button>';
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

  function digestHtml() {
    const d = state.model && state.model.digest;
    if (!d) return '';
    const running = !OFFLINE && d.endedAt && Date.now() - d.endedAt < 90000;
    const errN = d.failures.length;
    const level = running ? 'running' : !d.lastReply ? 'noreply' : errN ? 'warn' : 'ok';
    const outcome =
      level === 'running' ? t('dgOutcomeRunning') :
      level === 'noreply' ? t('dgOutcomeNoReply') :
      level === 'warn' ? t('dgOutcomeWarn', { n: errN }) : t('dgOutcomeOk');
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
      '<div class="dg-fact' + (errN ? ' is-fail' : ' is-ok') + '"><b>' + errN + '<small>' + esc(t('dgFactErrorsUnit')) + '</small></b><span>' + esc(t('dgFactErrors')) + (errN ? '' : ' · ' + esc(t('dgFactErrorsNone'))) + '</span></div>' +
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
    const errsHtml = errN
      ? '<div class="dg-list">' +
        d.failures.slice(0, 3).map((e) =>
          '<button class="dg-item" data-jump="' + esc(e.key) + '">' +
          '<span class="dg-op dg-op-err">!</span>' +
          '<span class="dg-item-main"><b>' + esc(e.key + ' · ' + summaryOf(e)) + '</b><i>' + esc(tagLabelOf(e)) + '</i></span></button>'
        ).join('') +
        '</div>' +
        (errN > 3 ? '<button class="mini-link dg-more-link" data-digest-cat="failed">' + esc(t('dgErrorsMore', { n: errN })) + '</button>' : '')
      : '<p class="dg-empty dg-empty-ok">' + esc(t('dgErrorsEmpty')) + '</p>';
    const keyLabel = state.keyOnly ? t('dgKeyOn') : t('dgKeyBtn', { n: d.keyKeys.size });
    return (
      '<section class="digest" id="digest" aria-label="' + esc(t('dgKicker')) + '">' +
      '<div class="dg-head"><span class="dg-kicker">' + esc(t('dgKicker')) + '</span><h2 class="dg-title">' + esc(t('dgTitle')) + '</h2></div>' +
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
          '</div>'
      );
      if (e.kind === 'command') {
        const a = tool.args && typeof tool.args === 'object' ? tool.args : {};
        const cmd = a.command || a.cmd || tool.argsText || '';
        parts.push('<div class="term"><div class="term-cap">' + t('cmdCap') + '</div><pre class="term-code">$ ' + esc(cmd) + '</pre></div>');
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
    let table;
    if (!files.length) table = '<div class="empty">' + t('filesEmpty') + '</div>';
    else {
      table =
        '<div class="ftable">' +
        '<div class="ft-row ft-head"><span>' + t('fhPath') + '</span><span>' + t('fhOps') + '</span><span>' + t('fhCount') + '</span><span>' + t('fhLast') + '</span><span>' + t('fhHash') + '</span></div>' +
        files
          .map((f) => {
            const ops = [];
            if (f.r) ops.push(t('opRead') + ' ×' + f.r);
            if (f.w) ops.push(t('opWrite') + ' ×' + f.w);
            if (f.e) ops.push(t('opEdit') + ' ×' + f.e);
            return (
              '<div class="ft-row"><span class="ft-path" title="' + esc(f.path) + '">' + esc(shortenPath(f.path, 62)) + '</span>' +
              '<span class="ft-ops">' + ops.map((o) => '<em>' + esc(o) + '</em>').join('') + '</span>' +
              '<span class="ft-num">' + f.count + '</span>' +
              '<span class="ft-last"><button class="mini-link" data-jump="' + f.lastKey + '">' + f.lastKey + ' →</button></span>' +
              '<span class="ft-num muted">—</span></div>'
            );
          })
          .join('') +
        '</div>'
    }
    return (
      '<div class="panel">' +
      '<div class="panel-head"><h2>' + t('filesTitle') + '</h2></div>' +
      '<p class="panel-note">' + t('filesNote') + '</p>' +
      table +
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
  }

  function renderListArea() {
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
    const sw = document.querySelector('.sw-text');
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

  function exportJson() {
    if (!state.trace) return;
    downloadText(JSON.stringify(state.trace, null, 2), fileStem() + '.json', 'application/json;charset=utf-8');
    toast('JSON · ' + fileStem() + '.json');
  }
  function exportHtml() {
    if (OFFLINE || !state.trace) return;
    toast(t('exportHtmlToast'));
    const a = document.createElement('a');
    a.href = '/api/export/' + encodeURIComponent(state.trace.session.id);
    a.download = '';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  function exportMd() {
    downloadText(buildMarkdown(), fileStem() + '.md', 'text/markdown;charset=utf-8');
    toast('Markdown · ' + fileStem() + '.md');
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
          '<li><b>点行首的眼睛</b>标记该条；打开顶栏「隐藏已标记」后，被标记的条目不显示（分享前藏敏感内容用）。</li>' +
          '<li><b>左侧「记录目录」</b>按你的真实提问分轮；Agent 内部触发的后台任务通知 / 上下文摘要会缩进挂在所属轮次下面（如「内部 1 · 后台任务通知」），不算新的一轮，点它可以单独查看这一段。「技术对照」（工具次数 / 耗时）与「文件与校验值」也在下面。</li>' +
          '<li><b>搜索框</b>过滤对话、命令、输出；分类小标签可按 对话 / 思考 / 命令 / 文件 / 工具 / 图片 / 出错 过滤。</li>' +
          '<li><b>右上缩略图</b>点开是大图预览：滚轮缩放、拖拽、保存 PNG；记录里的图片也支持同样预览。</li>' +
          '<li>顶栏 <b>A− / A+</b> 可整体放大或缩小文字；<b>说明语言</b>切换中文 / English（只影响界面说明）。展开英文的思考 / 回复 / 输出后，点正文上方的 <b>EN / 中文</b>（旁边写着「思考过程 · 译文」「执行输出 · 译文」）就只翻译这一条，随时点 EN 切回原文。</li>' +
          '<li><b>发给别人</b>：点「导出网页」会下载一个单独的 HTML 文件，对方双击就能离线看（不含图片）；「复制本页链接」适合同一台电脑。第一次用可以在首页点「看示例」，打开内置的合成示例对话（不含你的真实数据）。</li>' +
          '</ul></section>' +
          '<section><h4>快捷键</h4><p><kbd>/</kbd> 聚焦搜索　<kbd>Esc</kbd> 关闭预览 / 弹窗</p></section>' +
          '<section><h4>数据与隐私</h4><p>只读本机会话文件，只监听 127.0.0.1。默认不发起外部请求；只有你点某一条的「译文」按钮时，才把这一条的文本发给翻译源（默认 Google 翻译，可用 <code>THINK_REPLAY_TRANSLATE_PROVIDER=llm</code> 换成本机 LLM；译文缓存在本机 <code>~/.think-replay/</code>）。「导出 JSON」「导出 Markdown」「原始文件包」始终使用原文。</p></section>'
        );
      }
      return (
        '<section><h4>What is this</h4><p>Flattens one agent session into an ordered list of entries — user prompt, thinking, commands, file operations, tools, images and replies. Every entry expands to its original text, so you can audit the run line by line.</p></section>' +
        '<section><h4>How to read</h4><ul>' +
        '<li><b>Start with the gist</b>: the “30-second read” at the top shows the outcome, the AI’s final reply, changed files and errors. Click “Key moments” to fold hundreds of entries down to a few highlights, and switch back to all at any time.</li>' +
        '<li><b>Click any row</b> to expand / collapse the original text.</li>' +
        '<li><b>Click the eye</b> to flag an entry; with “Hide flagged” on, flagged entries are hidden (handy before sharing).</li>' +
        '<li><b>Left rail</b> lists your real prompts as turns. Internal loop events (background-task notices, context summaries) are nested under the turn they belong to — labelled “Internal 1 · …” — and are not counted as new turns; click one to view just that phase. The technical view and files live below.</li>' +
        '<li><b>Search</b> filters dialogue, commands and output; chips filter by type.</li>' +
        '<li><b>The thumbnail</b> opens a zoomable preview (wheel, drag, save PNG); images in the record preview the same way.</li>' +
        '<li><b>A− / A+</b> scale the whole page; <b>UI language</b> switches Chinese / English for interface text only. For Chinese thinking / replies / output, expand an entry and click the <b>中文 / EN</b> toggle (labelled “Thinking · Translation”, “Output · Translation”) — it translates just that entry, and one click switches back to the original.</li>' +
        '<li><b>Share</b>: click “Share page” to download one HTML file a colleague can open offline (images not embedded); “Copy page link” works on the same machine. First time here? Click “Try demo” on the home page for a built-in synthetic sample (no real data).</li>' +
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
        else window.scrollTo({ top: 0 });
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
      if (hit('#btn-export-json')) return exportJson();
      if (hit('#btn-raw')) return rawDownload();
      if (hit('#btn-digest-copy')) return copyText(location.href, 'linkCopied');
      if (hit('#btn-digest-key') || hit('#btn-key-only')) return toggleKeyOnly();
      const dgCat = hit('[data-digest-cat]');
      if (dgCat) return showDigestCategory(dgCat.dataset.digestCat);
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
        window.scrollTo({ top: 0 });
        return;
      }
      const rv = hit('[data-view]');
      if (rv) {
        state.viewMode = rv.dataset.view;
        renderRecord();
        window.scrollTo({ top: 0 });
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
      if (el.id === 'chk-hide-marked') {
        state.hideMarked = el.checked;
        state.limit = 400;
        renderListArea();
      } else if (el.id === 'scope-select') {
        const v = el.value;
        state.scope = v === 'all' ? 'all' : Number(v);
        state.phaseScope = null;
        state.limit = 400;
        state.viewMode = 'list';
        renderRecord();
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
