/* think-replay · 思考回放 —— 前端（纯静态、无构建、无依赖；在线模式走本地 API，离线模式读 window.__TRACE__） */
(() => {
  'use strict';

  // ============================================================
  //  基础工具
  // ============================================================
  const OFFLINE = !!window.__OFFLINE__;
  const app = document.getElementById('app');
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC_MAP[c]);

  const fmtClock = (ms) => {
    const s = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    const m = Math.floor(s / 60);
    return String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  };
  const fmtDur = (ms) => {
    ms = Math.max(0, Number(ms) || 0);
    if (ms < 1000) return Math.round(ms) + 'ms';
    const s = ms / 1000;
    if (s < 60) return s.toFixed(1) + 's';
    const m = Math.floor(s / 60);
    if (m < 60) return m + 'm' + String(Math.round(s % 60)).padStart(2, '0') + 's';
    const h = Math.floor(m / 60);
    if (h < 24) return h + 'h' + String(m % 60).padStart(2, '0') + 'm';
    return Math.floor(h / 24) + 'd' + (h % 24) + 'h';
  };
  const fmtNum = (n) => (Number(n) || 0).toLocaleString('en-US');
  const fmtDate = (ms) => {
    const d = new Date(Number(ms) || 0);
    if (isNaN(d.getTime())) return '-';
    const p = (n) => String(n).padStart(2, '0');
    return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  };
  const clip = (text, max) => {
    const s = String(text == null ? '' : text);
    if (max <= 0) return '';
    return s.length > max ? s.slice(0, max) + ' …' : s;
  };
  const oneL = (text, max) => {
    const s = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    return s.length > max ? s.slice(0, Math.max(0, max - 1)).trimEnd() + '…' : s;
  };
  const shortenPath = (p, n) => {
    p = String(p || '');
    if (p.length <= n) return p;
    const head = Math.ceil(n * 0.34);
    return p.slice(0, head) + '…' + p.slice(-(n - head - 1));
  };

  const AGENT_NAMES = { workbuddy: 'WorkBuddy', 'claude-code': 'Claude Code', codex: 'Codex' };
  const agentName = (src) => AGENT_NAMES[src] || src || 'Agent';

  const LOGO_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 15.5c2.6-8 4.9-8 7.1 0s4.6 8 7.1 0"/></svg>';

  const PG_LABELS = ['读取会话记录', '归一化事件', '识别轮次', '生成轨迹'];
  const PG_PCT = [16, 40, 66, 90, 100];

  /** 极简 Markdown：先转义再替换，绝对不执行原始 HTML */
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
    view: 'home',
    sessions: [],
    filter: '',
    trace: null,
    flat: [],
    total: 0,
    turnByIndex: new Map(),
    visCount: 0,
    waveBucket: -1,
    lastConvTs: 0,
    expandAll: false,
    syncTimer: 0,
    lastSyncToast: 0,
    els: {},
    es: null,
    homeTimer: null,
    ui: {
      playing: false,
      t: 0,
      speed: 4,
      showThinking: true,
      showArgs: true,
      showResults: true,
      hideInjected: true,
      onlyTurn: null,
      onlyCurrentTurn: false,
      selected: -1,
      tab: 'params',
      thinkingChars: 300,
      argsChars: 300,
      resultChars: 600,
      live: false,
      liveRev: '',
    },
  };
  const ui = state.ui;

  // ============================================================
  //  Trace → 索引
  // ============================================================
  function applyTrace(trace) {
    state.trace = trace;
    state.flat = [];
    state.turnByIndex = new Map();
    for (const turn of trace.turns || []) {
      state.turnByIndex.set(turn.index, turn);
      for (const s of turn.steps || []) state.flat.push(s);
    }
    state.total = Math.max(0, Number(trace.session.playbackMs) || 0);
    state.visCount = -1;
  }

  function resetUiForTrace() {
    stopTick();
    clearTimeout(state.syncTimer);
    state.expandAll = false;
    ui.playing = false;
    ui.selected = -1;
    ui.onlyTurn = null;
    ui.onlyCurrentTurn = false;
    ui.tab = 'params';
    ui.t = 0;
    ui.live = false;
    ui.liveRev = '';
    state.waveBucket = -1;
    state.lastConvTs = 0;
  }

  function visibleCount(t) {
    const a = state.flat;
    let lo = 0;
    let hi = a.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (a[mid].rel <= t) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  function levelOf(s) {
    if (s.kind === 'thinking') return 0.32 + 0.58 * Math.min(1, (s.chars || 0) / 900);
    if (s.kind === 'tool') return 0.48 + 0.4 * Math.min(1, (s.durationMs || 0) / 6000);
    if (s.kind === 'reply') return 0.34;
    return 0.14;
  }
  function colorOf(s) {
    if (s.kind === 'thinking') return '#7c5cfc';
    if (s.kind === 'tool') return s.tool && s.tool.ok === false ? '#b42318' : '#e5484d';
    if (s.kind === 'reply') return '#2f6bff';
    return '#9aa3b2';
  }

  // ============================================================
  //  渲染：顶栏 / 首页
  // ============================================================
  function topbarHtml() {
    return (
      '<header class="topbar">' +
      '  <div class="brand" id="btn-brand" role="button" tabindex="0" title="回到会话列表">' +
      '    <span class="brand-logo">' + LOGO_SVG + '</span>' +
      '    <span class="brand-name">思考回放</span>' +
      '    <span class="brand-sub">think-replay</span>' +
      '  </div>' +
      '  <div class="top-right">' +
      '    <span class="local-badge"><span class="shield">✓</span>仅在本机处理</span>' +
      '    <button class="link-btn" id="btn-help">使用说明</button>' +
      '  </div>' +
      '</header>'
    );
  }

  function sessionCardHtml(s) {
    const c = s.counts || {};
    const live = s.running ? ' <span class="live on">进行中</span>' : '';
    return (
      '<article class="card session-card" data-id="' + esc(s.id) + '" tabindex="0">' +
      '  <div class="sc-main">' +
      '    <div class="sc-title"><span>' + esc(s.title || '未命名会话') + '</span>' + live + '</div>' +
      '    <div class="sc-meta"><b>' + esc(s.agent || agentName(s.source)) + '</b>' +
      (s.model ? ' · ' + esc(s.model) : '') +
      (s.cwd ? ' · ' + esc(shortenPath(s.cwd, 46)) : '') +
      ' · ' + esc(fmtDate(s.updatedAt)) + '</div>' +
      '    <div class="sc-pills">' +
      '      <span class="pill">' + (c.turns || 0) + ' 轮</span>' +
      '      <span class="pill think">思考 ' + (c.thinking || 0) + '</span>' +
      '      <span class="pill tool">工具 ' + (c.tools || 0) + '</span>' +
      '      <span class="pill reply">回复 ' + (c.replies || 0) + '</span>' +
      '      <span class="pill">' + (c.steps || 0) + ' 步</span>' +
      '    </div>' +
      '  </div>' +
      '  <div class="sc-arrow">›</div>' +
      '</article>'
    );
  }

  function filteredSessions() {
    const q = state.filter.trim().toLowerCase();
    if (!q) return state.sessions;
    return state.sessions.filter((s) =>
      [s.title, s.cwd, s.model, s.agent, s.id].some((x) => String(x || '').toLowerCase().indexOf(q) > -1)
    );
  }

  function emptyHtml() {
    if (state.sessions.length && state.filter.trim()) {
      return '<div class="card empty">没有匹配「' + esc(state.filter.trim()) + '」的会话，换个关键词试试。</div>';
    }
    return (
      '<div class="card empty">' +
      '还没有找到任何会话。<br>' +
      '先跑一个 WorkBuddy 会话，再点「刷新」；或确认会话目录里有 <code>*.jsonl</code>（默认 <code>~/.workbuddy/projects/</code>）。<br>' +
      '<span class="muted">目前内置的数据源：WorkBuddy —— 更多 Agent 适配器持续接入中。</span>' +
      '</div>'
    );
  }

  function homeHtml() {
    const list = filteredSessions();
    const agents = Array.from(new Set(state.sessions.map((s) => s.agent).filter(Boolean)));
    return (
      '<main class="home">' +
      '  <section class="card home-bar">' +
      '    <div class="hb-left">' +
      '      <div class="hb-title">本机会话</div>' +
      '      <div class="hb-sub">找到 <b>' + state.sessions.length + '</b> 个会话' +
      (agents.length ? ' · 来自 <b>' + esc(agents.join(' / ')) + '</b>' : '') +
      ' · 点开任意一个，回放它的思考过程</div>' +
      '    </div>' +
      '    <div class="hb-right">' +
      '      <input id="home-search" class="search" type="search" placeholder="筛选 标题 / 工作区 / 模型…" value="' + esc(state.filter) + '" autocomplete="off" spellcheck="false">' +
      '      <button class="btn" id="btn-refresh">↻ 刷新</button>' +
      '    </div>' +
      '  </section>' +
      '  <div class="session-list" id="session-list">' + (list.length ? list.map(sessionCardHtml).join('') : emptyHtml()) + '</div>' +
      '</main>'
    );
  }

  function renderHome() {
    if (OFFLINE) return;
    app.innerHTML = topbarHtml() + homeHtml();
    document.title = '思考回放 · think-replay';
  }

  function renderSessionList() {
    const el = $('#session-list');
    if (!el) return;
    const list = filteredSessions();
    el.innerHTML = list.length ? list.map(sessionCardHtml).join('') : emptyHtml();
  }

  async function loadHome() {
    if (OFFLINE) return;
    try {
      const res = await fetch('/api/sessions', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      state.sessions = data.sessions || [];
    } catch (err) {
      state.sessions = [];
    }
    if (state.view === 'home') renderHome();
  }

  // ============================================================
  //  渲染：会话页骨架
  // ============================================================
  function sessionHtml() {
    const tr = state.trace;
    const c = tr.session.counts;
    const liveBadge = OFFLINE
      ? ''
      : '<span id="live-badge" class="live ' + (ui.live ? 'on' : 'off') + '">' + (ui.live ? '实时跟随' : '已结束') + '</span>';

    return (
      topbarHtml() +
      '<main class="session-view">' +
      '  <section class="card info-bar">' +
      '    <div class="ib-left">' +
      '      <div class="ib-title"><span>' + esc(tr.session.title) + '</span>' + liveBadge + '</div>' +
      '      <div class="ib-meta">' +
      '        <span>' + esc(agentName(tr.session.source)) + '</span><span class="sep">·</span>' +
      (tr.session.model ? '<span>' + esc(tr.session.model) + '</span><span class="sep">·</span>' : '') +
      '        <span>' + c.turns + ' 轮</span><span class="sep">·</span>' +
      '        <span>' + c.steps + ' 步</span><span class="sep">·</span>' +
      '        <span>思考 ' + c.thinking + '</span><span class="sep">·</span>' +
      '        <span>工具 ' + c.tools + '</span><span class="sep">·</span>' +
      '        <span>跨度 ' + fmtDur(tr.session.durationMs) + '</span><span class="sep">·</span>' +
      '        <span>' + fmtDate(tr.session.startedAt) + '</span>' +
      '      </div>' +
      '    </div>' +
      '    <div class="ib-actions">' +
      (OFFLINE ? '' : '<button class="btn" id="btn-switch">更换会话</button><button class="btn" id="btn-export-html-top">导出离线 HTML</button>') +
      '    </div>' +
      '  </section>' +

      '  <div class="grid-main">' +
      '    <section class="card pane">' +
      '      <div class="pane-head"><h3>原始对话</h3><span class="pane-sub" id="conv-counter"></span></div>' +
      '      <div class="conv-wrap"><div class="conv" id="conv"></div></div>' +
      '      <div class="wave-wrap" id="wave-wrap">' +
      '        <canvas class="wave-canvas" id="wave"></canvas>' +
      '        <div class="wave-marker" id="wave-marker"></div>' +
      '      </div>' +
      '      <div class="wave-legend">' +
      '        <span class="lg"><i style="background:#7c5cfc"></i>思考</span>' +
      '        <span class="lg"><i style="background:#e5484d"></i>工具</span>' +
      '        <span class="lg"><i style="background:#2f6bff"></i>回复</span>' +
      '        <span>柱高 = 长度 / 耗时，拖动可定位</span>' +
      '      </div>' +
      '      <div class="player-bar">' +
      '        <button class="icon-btn" id="btn-rewind" title="回到开头 (R)">⏮</button>' +
      '        <button class="icon-btn" id="btn-prev" title="上一步 (←)">‹</button>' +
      '        <button class="icon-btn play" id="btn-play" title="播放 / 暂停 (空格)">▶</button>' +
      '        <button class="icon-btn" id="btn-next" title="下一步 (→)">›</button>' +
      '        <span class="clock"><b id="clock-now">00:00</b> / <span id="clock-total">00:00</span></span>' +
      '        <span class="spacer"></span>' +
      '        <select id="speed-select" class="speed-select" title="回放倍速">' +
      [1, 2, 4, 8, 16].map((v) => '<option value="' + v + '"' + (v === ui.speed ? ' selected' : '') + '>' + v + 'x</option>').join('') +
      '        </select>' +
      '      </div>' +
      '    </section>' +

      '    <section class="card pane">' +
      '      <div class="pane-head"><h3>思考轨迹</h3><span class="pane-sub">每张卡 = 一轮；折线 = 这轮每一步的起伏</span></div>' +
      '      <div class="trace-opts">' +
      '        <label class="chk"><input type="checkbox" id="chk-thinking"' + (ui.showThinking ? ' checked' : '') + '> 显示思考</label>' +
      '        <label class="chk"><input type="checkbox" id="chk-args"' + (ui.showArgs ? ' checked' : '') + '> 工具参数</label>' +
      '        <label class="chk"><input type="checkbox" id="chk-results"' + (ui.showResults ? ' checked' : '') + '> 工具结果</label>' +
      '        <label class="chk"><input type="checkbox" id="chk-inject"' + (ui.hideInjected ? ' checked' : '') + '> 折叠系统注入</label>' +
      '      </div>' +
      '      <div class="turn-grid" id="turn-grid"></div>' +
      '      <div class="trace-foot">' +
      '        <div class="grad-legend"><span>起</span><i></i><span>终</span><em>紫=思考 · 红=工具 · 蓝=回复</em></div>' +
      '        <label class="chk"><input type="checkbox" id="chk-only"' + (ui.onlyCurrentTurn ? ' checked' : '') + '> 只看当前轮</label>' +
      '        <span class="pane-sub" style="margin-left:auto">共 ' + tr.turns.length + ' 轮 · ' + c.steps + ' 步</span>' +
      '      </div>' +
      '    </section>' +
      '  </div>' +

      '  <div class="grid-bottom">' +
      '    <section class="card pane">' +
      '      <div class="tabs" id="tabs">' +
      '        <button class="tab' + (ui.tab === 'params' ? ' active' : '') + '" data-tab="params">推理参数</button>' +
      '        <button class="tab' + (ui.tab === 'tools' ? ' active' : '') + '" data-tab="tools">工具统计</button>' +
      '        <button class="tab' + (ui.tab === 'detail' ? ' active' : '') + '" data-tab="detail">步骤详情</button>' +
      '      </div>' +
      '      <div class="tab-body" id="tab-body"></div>' +
      '    </section>' +
      '    <section class="card pane">' +
      '      <div class="pane-head"><h3>本次产出</h3><span class="pane-sub" id="output-sub"></span></div>' +
      '      <div class="output-box" id="output-box"></div>' +
      '      <div class="btn-row">' +
      '        <button class="btn" id="btn-copy-md">复制 Markdown</button>' +
      '        <button class="btn" id="btn-export-md">导出 Markdown</button>' +
      '        <button class="btn" id="btn-export-png">导出轨迹 PNG</button>' +
      (OFFLINE ? '' : '<button class="btn primary" id="btn-export-html">导出离线 HTML</button>') +
      '      </div>' +
      '    </section>' +
      '  </div>' +
      '</main>'
    );
  }

  function cacheEls() {
    state.els = {
      conv: $('#conv'),
      convCounter: $('#conv-counter'),
      wave: $('#wave'),
      waveWrap: $('#wave-wrap'),
      marker: $('#wave-marker'),
      turnGrid: $('#turn-grid'),
      tabBody: $('#tab-body'),
      tabs: $('#tabs'),
      outputBox: $('#output-box'),
      outputSub: $('#output-sub'),
      clockNow: $('#clock-now'),
      clockTotal: $('#clock-total'),
      playBtn: $('#btn-play'),
      liveBadge: $('#live-badge'),
    };
  }

  function renderSession() {
    if (!state.trace) return;
    app.innerHTML = sessionHtml();
    cacheEls();
    state.visCount = visibleCount(ui.t);
    renderConv();
    renderTrace();
    renderTabs();
    renderOutput();
    updateClock();
    drawWave();
    drawMarker();
    updatePlayBtn();
    // 打开即「回放完成」态：直接停在最新内容
    if (state.els.conv && ui.t >= state.total - 0.5 && !ui.onlyCurrentTurn) {
      state.els.conv.scrollTop = state.els.conv.scrollHeight;
    }
  }

  // ============================================================
  //  渲染：原始对话（左卡）
  // ============================================================
  function renderUser(turn) {
    const u = turn.user;
    let h = '<div class="turn-user">';
    h += '<div class="who"><span class="who-tag">你</span><span>' + fmtDate(u.at) + '</span><span>· 第 ' + turn.index + ' 轮</span></div>';
    h += '<div class="bubble">' + mdLite(u.text || '（空消息）') + '</div>';
    if (u.hasInjected) {
      if (ui.hideInjected) {
        h +=
          '<details class="inj"><summary>系统注入 · ' + fmtNum(u.injectedChars) + ' 字 · 已折叠（点开看前 ' + u.injected.length + ' 字预览）</summary>' +
          '<pre>' + esc(u.injected) + ' …</pre></details>';
      } else {
        h +=
          '<div class="inj-open"><div class="inj-cap">系统注入 · ' + fmtNum(u.injectedChars) + ' 字 · 已展开预览</div>' +
          '<pre>' + esc(u.injected) + ' …</pre></div>';
      }
    }
    h += '</div>';
    return h;
  }

  function renderStep(s, activeIdx) {
    if (s.kind === 'thinking' && !ui.showThinking) return '';
    const active = s.index === activeIdx ? ' is-active' : '';

    if (s.kind === 'thinking') {
      const dur = s.durationMs >= 1000 ? ' · ' + fmtDur(s.durationMs) : '';
      return (
        '<div class="step st-thinking' + active + '" data-step="' + s.index + '">' +
        '  <div class="st-label"><span class="st-ico">✦</span>思考' + dur + '</div>' +
        '  <div class="st-text">' + mdLite(clip(s.text, ui.thinkingChars)) + '</div>' +
        '</div>'
      );
    }

    if (s.kind === 'tool') {
      const t = s.tool || {};
      const st = t.status || 'ok';
      const args = ui.showArgs && t.argsText ? esc(clip(t.argsText.replace(/\s+/g, ' '), ui.argsChars)) : '';
      const ms = st === 'running' ? '运行中…' : fmtDur(s.durationMs);
      let res = '';
      if (ui.showResults && t.resultText) {
        const body = clip(t.resultText, ui.resultChars);
        res = '<div class="tresult">' + esc(body) + (t.resultText.length > ui.resultChars && ui.resultChars > 0 ? '\n…' : '') + '</div>';
      }
      return (
        '<div class="step st-tool' + active + '" data-step="' + s.index + '">' +
        '  <div class="tool-row"><span class="tdot ' + esc(st) + '"></span>' +
        '    <span class="tname">' + esc(t.name || 'tool') + '</span>' +
        '    <span class="targs">' + args + '</span>' +
        '    <span class="tms">' + ms + '</span></div>' +
        res +
        '</div>'
      );
    }

    if (s.kind === 'reply') {
      return '<div class="step st-reply' + active + '" data-step="' + s.index + '">' + mdLite(s.text) + '</div>';
    }
    return '<div class="step st-note' + active + '" data-step="' + s.index + '">' + esc(s.text) + '</div>';
  }

  const CONV_WINDOW = 350;

  function renderConv() {
    const el = state.els.conv;
    const tr = state.trace;
    if (!el || !tr) return;

    const only = ui.onlyCurrentTurn && ui.onlyTurn != null;
    const prevTop = el.scrollTop;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 90;

    const vc = visibleCount(ui.t);
    const current = ui.t >= state.total - 0.5 ? -1 : vc - 1;
    const activeIdx = ui.selected >= 0 ? ui.selected : current;

    // 先把「此刻该出现的条目」按顺序摊平：用户气泡 + 步骤
    const items = [];
    for (const turn of tr.turns) {
      if (only && turn.index !== ui.onlyTurn) continue;
      const showUser = !!turn.user && (only || ui.t >= turn.rel || !turn.steps.length);
      if (showUser) items.push({ kind: 'user', turn });
      for (const s of turn.steps) {
        if (!only && s.rel > ui.t) break;
        items.push({ kind: 'step', step: s });
      }
    }

    // 超长会话只渲染最近一段，避免一次性塞几千个节点；选中项永远在窗口内
    let start = 0;
    const clipped = !only && !state.expandAll && items.length > CONV_WINDOW;
    if (clipped) {
      start = items.length - CONV_WINDOW;
      if (ui.selected >= 0) {
        const selPos = items.findIndex((it) => it.kind === 'step' && it.step.index === ui.selected);
        if (selPos >= 0 && selPos < start) start = Math.max(0, selPos - 12);
      }
    }

    let html = '';
    if (start > 0) {
      const hidden = items.slice(0, start).filter((it) => it.kind === 'step').length;
      html +=
        '<button class="conv-more" data-action="expand-all">↑ 前面还有 ' + hidden + ' 步已折叠（共 ' + items.length + ' 项）· 点击展开全部</button>';
    }
    for (let i = start; i < items.length; i++) {
      const it = items[i];
      html += it.kind === 'user' ? renderUser(it.turn) : renderStep(it.step, activeIdx);
    }

    el.innerHTML = html || '<div class="empty-conv">…还停在开场之前。按 ▶ 从头回放，或拖动下方时间轴定位。</div>';

    if (ui.playing && nearBottom) el.scrollTop = el.scrollHeight;
    else el.scrollTop = prevTop;
  }

  function scrollToStep(index) {
    const el = state.els.conv;
    if (!el) return;
    const node = el.querySelector('[data-step="' + index + '"]');
    if (!node) return;
    const top = node.offsetTop;
    const h = node.offsetHeight;
    if (top < el.scrollTop + 6 || top + h > el.scrollTop + el.clientHeight - 6) {
      el.scrollTop = Math.max(0, top - el.clientHeight / 2 + h / 2);
    }
  }

  // ============================================================
  //  渲染：思考轨迹（右卡）
  // ============================================================
  function sparkSvg(turn) {
    const steps = turn.steps || [];
    const n = steps.length;
    if (!n) return '<div class="tc-empty">这一轮没有步骤</div>';
    const W = 220;
    const H = 56;
    const padX = 9;
    const base = 49;
    const top = 6;
    const pts = steps.map((s, i) => {
      const x = n === 1 ? W / 2 : padX + ((W - padX * 2) * i) / (n - 1);
      return [x, base - levelOf(s) * (base - top), s];
    });
    let d = '';
    for (let i = 0; i < pts.length; i++) {
      d += (i ? ' L ' : 'M ') + pts[i][0].toFixed(1) + ' ' + pts[i][1].toFixed(1);
    }
    const gid = 'sg' + turn.index;
    const dots = pts
      .map(([x, y, s]) => {
        const r = s.index === ui.selected ? 3.2 : 2.4;
        return '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + r + '" fill="' + colorOf(s) + '" stroke="#fff" stroke-width="0.9"/>';
      })
      .join('');
    return (
      '<svg class="tc-spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">' +
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="0">' +
      '<stop offset="0" stop-color="#7c5cfc"/><stop offset="0.55" stop-color="#b765c4"/><stop offset="1" stop-color="#e5484d"/>' +
      '</linearGradient></defs>' +
      '<line x1="' + padX + '" y1="' + (base + 2) + '" x2="' + (W - padX) + '" y2="' + (base + 2) + '" stroke="#edf0f4" stroke-width="1" vector-effect="non-scaling-stroke"/>' +
      '<path d="' + d + '" fill="none" stroke="url(#' + gid + ')" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>' +
      dots +
      '</svg>'
    );
  }

  function turnCardHtml(turn) {
    const chips = [];
    for (const s of turn.steps) {
      if (s.kind === 'thinking') {
        if (ui.showThinking) chips.push('<span class="tchip thinking">思</span>');
      } else if (s.kind === 'tool') {
        chips.push('<span class="tchip tool' + (s.tool && s.tool.ok === false ? ' err' : '') + '">' + esc(s.tool ? s.tool.name : 'tool') + '</span>');
      } else if (s.kind === 'reply') {
        chips.push('<span class="tchip reply">答</span>');
      }
    }
    let chipHtml = chips.slice(0, 14).join('');
    if (chips.length > 14) chipHtml += '<span class="tchip more">+' + (chips.length - 14) + '</span>';
    const active = ui.onlyTurn === turn.index ? ' active' : '';
    return (
      '<div class="turn-card' + active + '" data-turn="' + turn.index + '">' +
      '  <div class="tc-head"><span class="tc-title">第 ' + turn.index + ' 轮' + (turn.user ? '' : ' · 开场') + '</span>' +
      '    <span class="tc-sub">' + turn.counts.steps + ' 步 · ' + fmtDur(turn.durationMs) + '</span></div>' +
      sparkSvg(turn) +
      '  <div class="tc-steps">' + chipHtml + '</div>' +
      '</div>'
    );
  }

  function renderTrace() {
    const el = state.els.turnGrid;
    if (!el || !state.trace) return;
    let turns = state.trace.turns;
    if (ui.onlyCurrentTurn && ui.onlyTurn != null) turns = turns.filter((t) => t.index === ui.onlyTurn);
    el.innerHTML = turns.map(turnCardHtml).join('') || '<div class="tab-empty">没有可展示的轮次。</div>';
  }

  // ============================================================
  //  渲染：左下 tabs
  // ============================================================
  function toolStats() {
    const map = new Map();
    for (const s of state.flat) {
      if (s.kind !== 'tool' || !s.tool) continue;
      const name = s.tool.name || 'tool';
      const o = map.get(name) || { name, count: 0, ms: 0, err: 0 };
      o.count++;
      o.ms += s.durationMs || 0;
      if (s.tool.ok === false) o.err++;
      map.set(name, o);
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || b.ms - a.ms);
  }

  function paramsHtml() {
    const rows = [
      ['thinkingChars', '思考显示字数', 100, 2000, 50],
      ['argsChars', '工具参数截断', 80, 2000, 20],
      ['resultChars', '工具结果截断', 0, 4000, 100],
    ];
    return (
      '<div class="params">' +
      rows
        .map(
          ([key, label, min, max, step]) =>
            '<div class="param-row">' +
            '<div class="pr-top"><span class="pr-label">' + label + '</span><span class="pr-val" id="val-' + key + '">' + ui[key] + '</span></div>' +
            '<input type="range" class="range" data-param="' + key + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + ui[key] + '">' +
            '</div>'
        )
        .join('') +
      '<p class="param-note">只影响展示时的剪裁长度，不改写原始记录；点开任意一步可在「步骤详情」看全文。</p>' +
      '</div>'
    );
  }

  function toolsHtml() {
    const stats = toolStats();
    if (!stats.length) return '<div class="tab-empty">这次会话里还没有工具调用。</div>';
    const totalCount = stats.reduce((a, s) => a + s.count, 0);
    const totalMs = stats.reduce((a, s) => a + s.ms, 0);
    const totalErr = stats.reduce((a, s) => a + s.err, 0);
    const max = Math.max.apply(null, stats.map((s) => s.count));
    return (
      '<div class="tools-sum"><b>' + totalCount + '</b> 次调用 · 共 <b>' + fmtDur(totalMs) + '</b>' +
      (totalErr ? ' · <span class="err">' + totalErr + ' 次失败</span>' : '') + '</div>' +
      '<div class="tools-list">' +
      stats
        .map(
          (s) =>
            '<div class="tool-stat">' +
            '<div class="ts-top"><span class="ts-name">' + esc(s.name) + '</span>' +
            '<span class="ts-n">' + s.count + ' 次 · ' + fmtDur(s.ms) + (s.err ? ' · <span class="err">' + s.err + ' 失败</span>' : '') + '</span></div>' +
            '<div class="ts-bar"><i style="width:' + Math.max(4, Math.round((s.count / max) * 100)) + '%"></i></div>' +
            '</div>'
        )
        .join('') +
      '</div>'
    );
  }

  function detailHtml() {
    const s = state.flat[ui.selected];
    if (!s) {
      return '<div class="tab-empty">点击左侧对话里的任意一步（或右侧轮次卡里的节点），这里显示它的完整原文：思考全文 / 工具参数与结果 / 回复全文。</div>';
    }
    const kindLabel = { thinking: '思考', tool: '工具 · ' + (s.tool ? s.tool.name : ''), reply: '回复', note: '备注' }[s.kind] || s.kind;
    const okLabel = s.kind === 'tool' ? (s.tool.status === 'running' ? '运行中' : s.tool.ok === false ? '失败' : '成功') : '';
    const meta =
      '#' + s.n + ' · 第 ' + s.turnIndex + ' 轮 · 耗时 ' + fmtDur(s.durationMs) +
      (s.chars ? ' · ' + fmtNum(s.chars) + ' 字' : '') +
      (okLabel ? ' · ' + okLabel : '');

    let body;
    if (s.kind === 'tool') {
      const t = s.tool;
      body =
        '<div class="dt-sec">参数</div><pre class="dt-pre">' + esc(t.argsText || '（无）') + '</pre>' +
        '<div class="dt-sec">结果' + (t.resultText ? '<span>' + fmtNum(t.resultChars) + ' 字</span>' : '') + '</div>' +
        '<pre class="dt-pre">' + esc(t.status === 'running' ? '（尚未返回）' : t.resultText || '（无输出）') + '</pre>';
    } else {
      body = '<pre class="dt-pre">' + esc(s.text) + '</pre>';
    }
    return (
      '<div class="detail">' +
      '<div class="dt-head"><span class="dt-kind ' + s.kind + '">' + esc(kindLabel) + '</span><span class="dt-meta">' + esc(meta) + '</span></div>' +
      body +
      '</div>'
    );
  }

  function renderTabs() {
    if (!state.trace) return;
    const tabs = state.els.tabs;
    if (tabs) {
      $$('.tab', tabs).forEach((b) => b.classList.toggle('active', b.dataset.tab === ui.tab));
    }
    const body = state.els.tabBody;
    if (!body) return;
    if (ui.tab === 'tools') body.innerHTML = toolsHtml();
    else if (ui.tab === 'detail') body.innerHTML = detailHtml();
    else body.innerHTML = paramsHtml();
  }

  // ============================================================
  //  渲染：右下产出
  // ============================================================
  function lastReply() {
    for (let i = state.flat.length - 1; i >= 0; i--) {
      if (state.flat[i].kind === 'reply') return state.flat[i];
    }
    return null;
  }

  function renderOutput() {
    if (!state.trace) return;
    const el = state.els.outputBox;
    const sub = state.els.outputSub;
    if (sub) sub.textContent = state.trace.session.counts.turns + ' 轮 · ' + state.trace.session.counts.steps + ' 步 · 最后回复';
    if (!el) return;
    const last = lastReply();
    el.innerHTML = last
      ? mdLite(clip(last.text, 900)) + (last.text.length > 900 ? ' …' : '')
      : '<span class="muted">这次会话还没有最终文字回复（可能仍在进行中）。</span>';
  }

  // ============================================================
  //  波形 / 游标 / 时钟
  // ============================================================
  function rrPath(g, x, y, w, h, r) {
    g.beginPath();
    if (typeof g.roundRect === 'function') {
      g.roundRect(x, y, w, h, r);
      return;
    }
    r = Math.min(r, w / 2, h / 2);
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function drawWave() {
    const cv = state.els.wave;
    if (!cv || !cv.parentElement) return;
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(240, cv.parentElement.clientWidth || 320);
    const h = 56;
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (cv.width !== pw || cv.height !== ph) {
      cv.width = pw;
      cv.height = ph;
    }
    const g = cv.getContext('2d');
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const flat = state.flat;
    if (!flat.length) return;
    const total = state.total || 1;
    for (const s of flat) {
      const x0 = (s.rel / total) * w;
      const x1 = ((s.rel + s.dur) / total) * w;
      const bw = Math.max(2, x1 - x0 - 1);
      let bh;
      if (s.kind === 'thinking') bh = 16 + Math.min(24, Math.log2(1 + (s.chars || 0) / 60) * 5);
      else if (s.kind === 'tool') bh = 20 + Math.min(20, Math.log2(1 + (s.durationMs || 0) / 400) * 3.4);
      else if (s.kind === 'reply') bh = 28;
      else bh = 10;
      bh = Math.min(44, bh);
      const y = h - 6 - bh;
      g.globalAlpha = s.rel <= ui.t + 0.001 ? 1 : 0.2;
      g.fillStyle = colorOf(s);
      rrPath(g, x0, y, bw, bh, Math.min(3, bw / 2));
      g.fill();
    }
    g.globalAlpha = 1;
  }

  function drawMarker() {
    const m = state.els.marker;
    const wrap = state.els.waveWrap;
    if (!m || !wrap) return;
    const w = wrap.clientWidth || 0;
    const ratio = state.total > 0 ? Math.max(0, Math.min(1, ui.t / state.total)) : 0;
    m.style.left = Math.round(ratio * w) + 'px';
  }

  function updateClock() {
    const el = state.els;
    if (el.clockNow) el.clockNow.textContent = fmtClock(ui.t);
    if (el.clockTotal) el.clockTotal.textContent = fmtClock(state.total);
    if (el.convCounter) {
      const n = state.flat.length;
      if (!n) {
        el.convCounter.textContent = '无步骤';
      } else if (ui.onlyCurrentTurn && ui.onlyTurn != null) {
        const t = state.turnByIndex.get(ui.onlyTurn);
        el.convCounter.textContent = '只看第 ' + ui.onlyTurn + ' 轮 · ' + (t ? t.steps.length : 0) + ' 步';
      } else {
        const vc = visibleCount(ui.t);
        if (vc >= n) {
          el.convCounter.textContent = '全部 ' + n + ' 步 · 回放完成';
        } else {
          const cur = state.flat[Math.max(0, vc - 1)];
          el.convCounter.textContent = (cur ? '第 ' + cur.turnIndex + ' 轮' : '') + ' · ' + vc + '/' + n + ' 步' + (ui.playing ? ' · 播放中' : '');
        }
      }
    }
  }

  function updatePlayBtn() {
    if (state.els.playBtn) state.els.playBtn.textContent = ui.playing ? '⏸' : '▶';
  }

  // ============================================================
  //  回放引擎
  // ============================================================
  let rafId = 0;
  let lastTs = 0;

  function startTick() {
    if (rafId) return;
    lastTs = 0;
    rafId = requestAnimationFrame(tick);
  }
  function stopTick() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    lastTs = 0;
  }

  function tick(ts) {
    if (!ui.playing) {
      rafId = 0;
      return;
    }
    if (!lastTs) lastTs = ts;
    const dt = Math.min(150, ts - lastTs);
    lastTs = ts;

    let t = ui.t + dt * ui.speed;
    const total = state.total;
    if (t >= total) {
      t = total;
      ui.playing = false;
    }
    ui.t = t;

    const vc = visibleCount(t);
    if (vc !== state.visCount && (ts - state.lastConvTs > 70 || !ui.playing)) {
      state.visCount = vc;
      state.lastConvTs = ts;
      renderConv();
    }
    updateClock();
    drawMarker();
    const bucket = Math.floor(t / 150);
    if (bucket !== state.waveBucket) {
      state.waveBucket = bucket;
      drawWave();
    }

    if (ui.playing) {
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = 0;
      if (visibleCount(ui.t) !== state.visCount) {
        state.visCount = visibleCount(ui.t);
        renderConv();
      }
      updatePlayBtn();
      updateClock();
    }
  }

  function togglePlay() {
    if (!state.flat.length) return;
    if (!ui.playing && ui.t >= state.total - 1) {
      ui.selected = -1;
      ui.t = 0;
      state.visCount = 0;
      state.waveBucket = -1;
      renderConv();
      renderTabs();
      drawWave();
      drawMarker();
    }
    ui.playing = !ui.playing;
    if (ui.playing) {
      // 在「只看这一轮」状态下按播放 = 从这一轮的开头回放，并退出只看模式
      if (ui.onlyCurrentTurn && ui.onlyTurn != null) {
        const turn = state.turnByIndex.get(ui.onlyTurn);
        ui.onlyCurrentTurn = false;
        syncOnlyCheckbox();
        if (turn) {
          ui.t = Math.min(state.total, turn.rel);
          state.visCount = visibleCount(ui.t);
          state.waveBucket = -1;
        }
        ui.selected = -1;
        renderConv();
        renderTrace();
        renderTabs();
        drawWave();
        drawMarker();
      } else if (ui.selected >= 0 && ui.tab !== 'detail') {
        ui.selected = -1;
        renderConv();
        renderTabs();
      }
      startTick();
    } else {
      stopTick();
    }
    updatePlayBtn();
    updateClock();
  }

  function setTime(t) {
    ui.t = Math.max(0, Math.min(state.total, t));
    state.visCount = visibleCount(ui.t);
    state.waveBucket = -1;
    renderConv();
    updateClock();
    drawWave();
    drawMarker();
  }

  function rewind() {
    stopTick();
    ui.playing = false;
    ui.selected = -1;
    ui.t = 0;
    state.visCount = visibleCount(0);
    state.waveBucket = -1;
    renderConv();
    renderTabs();
    updateClock();
    drawWave();
    drawMarker();
    updatePlayBtn();
  }

  function jumpToStep(index) {
    const s = state.flat[index];
    if (!s) return;
    stopTick();
    ui.playing = false;
    ui.selected = index;
    ui.t = Math.min(state.total, s.rel + s.dur);
    ui.tab = 'detail';
    state.visCount = visibleCount(ui.t);
    state.waveBucket = -1;
    renderConv();
    renderTabs();
    updateClock();
    drawWave();
    drawMarker();
    updatePlayBtn();
    scrollToStep(index);
  }

  function selectStep(index) {
    const s = state.flat[index];
    if (!s) return;
    stopTick();
    ui.playing = false;
    // 已经在详情里看这一步 → 再点一次取消选中；否则（包括从别的 tab 点过来）都进入详情
    if (ui.selected === index && ui.tab === 'detail') {
      ui.selected = -1;
      renderConv();
      renderTabs();
      updatePlayBtn();
      return;
    }
    const end = Math.min(state.total, s.rel + s.dur);
    if (ui.t < end) ui.t = end;
    ui.selected = index;
    ui.tab = 'detail';
    state.visCount = visibleCount(ui.t);
    state.waveBucket = -1;
    renderConv();
    renderTabs();
    updateClock();
    drawWave();
    drawMarker();
    updatePlayBtn();
    scrollToStep(index);
  }

  function stepTo(dir) {
    const n = state.flat.length;
    if (!n) return;
    let next;
    if (ui.selected >= 0) next = ui.selected + dir;
    else next = visibleCount(ui.t) - 1 + dir;
    next = Math.max(0, Math.min(n - 1, next));
    jumpToStep(next);
  }

  function syncOnlyCheckbox() {
    const cb = document.getElementById('chk-only');
    if (cb) cb.checked = ui.onlyCurrentTurn;
  }

  function selectTurn(index) {
    const tr = state.turnByIndex.get(index);
    if (!tr) return;
    stopTick();
    ui.playing = false;
    if (ui.onlyTurn === index) {
      ui.onlyTurn = null;
      ui.onlyCurrentTurn = false;
    } else {
      // 点一轮 = 只看这一轮
      ui.onlyTurn = index;
      ui.onlyCurrentTurn = true;
      ui.selected = -1;
      ui.t = Math.min(state.total, tr.rel + tr.dur);
    }
    state.visCount = visibleCount(ui.t);
    state.waveBucket = -1;
    syncOnlyCheckbox();
    renderConv();
    renderTrace();
    renderTabs();
    updateClock();
    drawWave();
    drawMarker();
    updatePlayBtn();
  }

  // ============================================================
  //  进度 / 错误
  // ============================================================
  function showProgress(stage) {
    let veil = document.getElementById('progress-veil');
    if (!veil) {
      veil = document.createElement('div');
      veil.id = 'progress-veil';
      veil.className = 'progress-veil';
      document.body.appendChild(veil);
    }
    const s = Math.max(0, Math.min(4, stage));
    const pct = PG_PCT[s];
    veil.innerHTML =
      '<div class="progress-card">' +
      '  <div class="pg-title">正在解析会话 <span class="pg-pct">' + pct + '%</span></div>' +
      '  <div class="pg-bar"><i style="width:' + pct + '%"></i></div>' +
      '  <ol class="pg-steps">' +
      PG_LABELS.map((lb, i) => '    <li class="' + (i < s ? 'done' : i === s ? 'active' : '') + '">' + lb + '</li>').join('') +
      '  </ol>' +
      '</div>';
  }
  function hideProgress() {
    const v = document.getElementById('progress-veil');
    if (v) v.remove();
  }

  function renderError(msg) {
    state.view = 'session';
    app.innerHTML =
      topbarHtml() +
      '<main class="home">' +
      '  <section class="card err-card">' +
      '    <h2>打不开这个会话</h2>' +
      '    <p>' + esc(msg || '未知错误') + '</p>' +
      '    <button class="btn" id="btn-switch">返回会话列表</button>' +
      '  </section>' +
      '</main>';
  }

  // ============================================================
  //  打开会话 / 实时跟随
  // ============================================================
  function closeWatch() {
    if (state.es) {
      try {
        state.es.close();
      } catch (e) {}
      state.es = null;
    }
  }

  function setLiveBadge(on, text) {
    const b = document.getElementById('live-badge');
    if (!b) return;
    b.className = 'live ' + (on ? 'on' : 'off');
    b.textContent = text || (on ? '实时跟随' : '已结束');
  }

  function connectWatch(id) {
    if (OFFLINE || typeof EventSource === 'undefined') return;
    closeWatch();
    const es = new EventSource('/api/watch/' + encodeURIComponent(id));
    state.es = es;
    es.onopen = () => setLiveBadge(true, '实时跟随');
    es.onerror = () => setLiveBadge(false, '连接断开 · 重连中');
    es.addEventListener('rev', async (e) => {
      let rev = '';
      try {
        rev = (JSON.parse(e.data) || {}).rev || '';
      } catch (err) {}
      if (!rev || rev === ui.liveRev) return;
      const first = !ui.liveRev;
      ui.liveRev = rev;
      if (first) {
        setLiveBadge(true, '实时跟随');
        return;
      }
      scheduleSync(id);
    });
  }

  // 正在跑的会话写入很频繁：合并成 ~1s 一次，播放中推迟，避免打断阅读
  function scheduleSync(id) {
    clearTimeout(state.syncTimer);
    state.syncTimer = setTimeout(() => flushSync(id), 900);
  }

  async function flushSync(id) {
    if (state.view !== 'session' || !state.trace || state.trace.session.id !== id) return;
    if (ui.playing) {
      state.syncTimer = setTimeout(() => flushSync(id), 1500);
      return;
    }
    try {
      const r = await fetch('/api/trace/' + encodeURIComponent(id), { cache: 'no-store' });
      if (!r.ok) return;
      const tr = await r.json();
      applyTraceUpdate(tr);
    } catch (err) {}
  }

  function applyTraceUpdate(tr) {
    if (!state.trace || !tr || !tr.session || tr.session.id !== state.trace.session.id) return;
    const conv = state.els.conv;
    const nearBottom = conv ? conv.scrollHeight - conv.scrollTop - conv.clientHeight < 90 : true;
    const prevTop = conv ? conv.scrollTop : 0;
    const oldTotal = state.total;
    const atEnd = ui.t >= oldTotal - 30;
    const selected = ui.selected;
    applyTrace(tr);
    if (!state.flat[selected]) ui.selected = -1;
    ui.t = atEnd ? state.total : Math.min(ui.t, state.total);
    ui.live = true;
    renderSession();
    if (state.els.conv) {
      state.els.conv.scrollTop = atEnd && nearBottom ? state.els.conv.scrollHeight : prevTop;
    }
    const now = Date.now();
    if (now - (state.lastSyncToast || 0) > 15000) {
      state.lastSyncToast = now;
      toast('已同步最新内容');
    }
  }

  async function openSession(id) {
    closeWatch();
    state.view = 'session';
    resetUiForTrace();
    showProgress(0);

    try {
      if (OFFLINE) {
        await sleep(70);
        showProgress(1);
        await sleep(110);
        showProgress(2);
        const tr = window.__TRACE__;
        await sleep(110);
        showProgress(3);
        if (!tr) throw new Error('离线文件里没有内嵌数据');
        applyTrace(tr);
        ui.t = state.total;
        renderSession();
        showProgress(4);
        await sleep(90);
        hideProgress();
        document.title = tr.session.title + ' · 思考回放';
        return;
      }

      const p = fetch('/api/trace/' + encodeURIComponent(id), { cache: 'no-store' });
      await sleep(90);
      showProgress(1);
      const res = await p;
      if (!res.ok) throw new Error(res.status === 404 ? '找不到这个会话（可能已被清理或移动）' : '加载失败（HTTP ' + res.status + '）');
      await sleep(90);
      showProgress(2);
      const tr = await res.json();
      await sleep(90);
      showProgress(3);
      applyTrace(tr);
      ui.t = state.total;
      state.view = 'session';
      renderSession();
      showProgress(4);
      await sleep(80);
      hideProgress();
      document.title = tr.session.title + ' · 思考回放';
      connectWatch(id);
    } catch (err) {
      hideProgress();
      renderError((err && err.message) || String(err));
    }
  }

  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    if (h.indexOf('s/') === 0) {
      const id = decodeURIComponent(h.slice(2));
      openSession(id);
    } else {
      closeWatch();
      state.view = 'home';
      loadHome();
    }
  }

  // ============================================================
  //  导出：Markdown / PNG / 离线 HTML
  // ============================================================
  function fileBase(ext) {
    const id = (state.trace && state.trace.session.id) || 'trace';
    const short = String(id).replace(/[^a-zA-Z0-9_-]+/g, '-').slice(-24);
    return 'think-replay-' + short + '.' + ext;
  }

  function triggerDownload(url, name) {
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function buildMarkdown() {
    const tr = state.trace;
    const s = tr.session;
    const c = s.counts;
    const out = [];
    out.push('# ' + s.title, '');
    out.push('> 来源：' + agentName(s.source) + (s.model ? ' · ' + s.model : '') + ' · ' + fmtDate(s.startedAt) + ' · 跨度 ' + fmtDur(s.durationMs));
    out.push('> 规模：' + c.turns + ' 轮 · ' + c.steps + ' 步（思考 ' + c.thinking + ' · 工具 ' + c.tools + ' · 回复 ' + c.replies + '）', '');
    for (const turn of tr.turns) {
      out.push('## 第 ' + turn.index + ' 轮' + (turn.user ? '' : ' · 开场') + '（' + turn.counts.steps + ' 步 · ' + fmtDur(turn.durationMs) + '）', '');
      if (turn.user) {
        out.push('**你**：' + oneL(turn.user.text, 1500), '');
        if (turn.user.hasInjected) out.push('（系统注入 ' + fmtNum(turn.user.injectedChars) + ' 字，已折叠）', '');
      }
      for (const st of turn.steps) {
        if (st.kind === 'thinking') {
          out.push('- 思考（' + fmtDur(st.durationMs) + '）：' + oneL(st.text, 1000));
        } else if (st.kind === 'tool') {
          const mark = st.tool.ok === false ? '✗' : st.tool.status === 'running' ? '…' : '✓';
          out.push('- 工具 `' + st.tool.name + '` ' + mark + ' ' + fmtDur(st.durationMs) + '：`' + oneL(String(st.tool.argsText).replace(/\s+/g, ' '), 200) + '`');
        } else if (st.kind === 'reply') {
          out.push('', oneL(st.text, 4000), '');
        } else {
          out.push('- ' + oneL(st.text, 300));
        }
      }
      out.push('');
    }
    out.push('<!-- generated by think-replay -->');
    return out.join('\n');
  }

  function toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 1900);
  }

  async function copyMd() {
    const md = buildMarkdown();
    try {
      await navigator.clipboard.writeText(md);
      toast('已复制 Markdown');
      return;
    } catch (err) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = md;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      toast(ok ? '已复制 Markdown' : '复制失败');
    } catch (err) {
      toast('复制失败');
    }
  }

  function downloadMd() {
    const blob = new Blob([buildMarkdown()], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, fileBase('md'));
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    toast('已导出 Markdown');
  }

  function exportHtml() {
    if (OFFLINE || !state.trace) return;
    location.href = '/api/export/' + encodeURIComponent(state.trace.session.id);
    setTimeout(() => toast('已开始下载离线 HTML · 单文件，断网可打开'), 260);
  }

  function exportPng() {
    const tr = state.trace;
    if (!tr) return;
    const turns = tr.turns;
    const W = 1280;
    const PAD = 44;
    const GAP = 18;
    const COLS = 2;
    const ROW_H = 126;
    const colW = (W - PAD * 2 - GAP * (COLS - 1)) / COLS;
    const rows = Math.max(1, Math.ceil(turns.length / COLS));
    const H = 118 + rows * ROW_H + 26;
    const scale = 2;

    const cv = document.createElement('canvas');
    cv.width = W * scale;
    cv.height = H * scale;
    const g = cv.getContext('2d');
    if (!g) {
      toast('PNG 导出失败');
      return;
    }
    g.scale(scale, scale);

    const F = '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif';
    const FM = '"Cascadia Code", Consolas, "Courier New", monospace';

    g.fillStyle = '#f3f5f8';
    g.fillRect(0, 0, W, H);

    // logo
    g.fillStyle = '#e5484d';
    rrPath(g, PAD, 38, 34, 34, 10);
    g.fill();
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2.6;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(PAD + 8, 60);
    g.bezierCurveTo(PAD + 13, 46, PAD + 17, 46, PAD + 21, 55);
    g.bezierCurveTo(PAD + 24, 63, PAD + 28, 62, PAD + 31, 51);
    g.stroke();

    // 标题
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    g.fillStyle = '#16181d';
    g.font = '700 24px ' + F;
    g.fillText('思考回放', PAD + 48, 59);
    g.font = '600 18px ' + F;
    g.fillStyle = '#3b4453';
    g.fillText(oneL(tr.session.title, 44), PAD + 156, 58);

    // meta
    const c = tr.session.counts;
    const meta =
      agentName(tr.session.source) + (tr.session.model ? ' · ' + tr.session.model : '') +
      ' · ' + c.turns + ' 轮 · ' + c.steps + ' 步 · 思考 ' + c.thinking + ' · 工具 ' + c.tools + ' · 回复 ' + c.replies +
      ' · 跨度 ' + fmtDur(tr.session.durationMs) + ' · ' + fmtDate(tr.session.startedAt);
    g.font = '400 12.5px ' + F;
    g.fillStyle = '#7a8494';
    g.fillText(oneL(meta, 118), PAD + 2, 88);

    g.strokeStyle = '#e2e6ee';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(PAD, 104);
    g.lineTo(W - PAD, 104);
    g.stroke();

    // 每轮一张卡片
    turns.forEach((turn, idx) => {
      const col = idx % COLS;
      const row = Math.floor(idx / COLS);
      const x = PAD + col * (colW + GAP);
      const y = 118 + row * ROW_H;
      const ch = ROW_H - 14;

      g.fillStyle = '#ffffff';
      g.strokeStyle = '#e5e9f0';
      g.lineWidth = 1;
      rrPath(g, x, y, colW, ch, 13);
      g.fill();
      g.stroke();

      g.fillStyle = '#16181d';
      g.font = '700 13.5px ' + F;
      g.textAlign = 'left';
      g.fillText('第 ' + turn.index + ' 轮' + (turn.user ? '' : ' · 开场'), x + 15, y + 24);
      g.fillStyle = '#8b94a3';
      g.font = '400 11.5px ' + F;
      g.textAlign = 'right';
      g.fillText(turn.counts.steps + ' 步 · ' + fmtDur(turn.durationMs), x + colW - 15, y + 24);
      g.textAlign = 'left';

      const steps = turn.steps || [];
      const n = steps.length;
      const sx = x + 15;
      const sy = y + 34;
      const sw = colW - 30;
      const sh = ch - 46;
      if (!n) return;

      const pts = steps.map((s, i) => {
        const px = sx + (n === 1 ? sw / 2 : sw * (i / (n - 1)));
        const py = sy + sh - levelOf(s) * sh;
        return [px, py, s];
      });

      g.strokeStyle = '#edf0f4';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(sx, sy + sh + 1);
      g.lineTo(sx + sw, sy + sh + 1);
      g.stroke();

      const grad = g.createLinearGradient(sx, 0, sx + sw, 0);
      grad.addColorStop(0, '#7c5cfc');
      grad.addColorStop(0.55, '#b765c4');
      grad.addColorStop(1, '#e5484d');
      g.strokeStyle = grad;
      g.lineWidth = 1.8;
      g.lineJoin = 'round';
      g.lineCap = 'round';
      g.beginPath();
      pts.forEach(([px, py], i) => {
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      });
      g.stroke();

      pts.forEach(([px, py, s]) => {
        g.beginPath();
        g.arc(px, py, 2.5, 0, Math.PI * 2);
        g.fillStyle = colorOf(s);
        g.fill();
        g.strokeStyle = '#ffffff';
        g.lineWidth = 1;
        g.stroke();
      });
    });

    // footer
    g.fillStyle = '#9aa3b2';
    g.font = '400 11.5px ' + F;
    g.textAlign = 'left';
    g.fillText('由 think-replay 在本机生成 · 数据不出本机', PAD, H - 20);
    g.font = '400 11.5px ' + FM;
    g.textAlign = 'right';
    g.fillText(new Date().toLocaleString(), W - PAD, H - 20);
    g.textAlign = 'left';

    if (cv.toBlob) {
      cv.toBlob((blob) => {
        if (!blob) {
          toast('PNG 导出失败');
          return;
        }
        const url = URL.createObjectURL(blob);
        triggerDownload(url, fileBase('png'));
        setTimeout(() => URL.revokeObjectURL(url), 3000);
        toast('已导出轨迹 PNG');
      }, 'image/png');
    } else {
      const url = cv.toDataURL('image/png');
      triggerDownload(url, fileBase('png'));
      toast('已导出轨迹 PNG');
    }
  }

  // ============================================================
  //  事件绑定（全部委托在 app 上，重建 DOM 不需要重新绑）
  // ============================================================
  function openHelp() {
    const dlg = document.getElementById('help-dialog');
    if (!dlg) return;
    if (dlg.showModal) dlg.showModal();
    else dlg.setAttribute('open', '');
  }

  function onSeekPointer(e) {
    const wrap = state.els.waveWrap;
    if (!wrap || !state.total) return;
    const rect = wrap.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setTime(ratio * state.total);
  }

  function bindEvents() {
    app.addEventListener('click', (e) => {
      const t = e.target;
      if (!t || !t.closest) return;
      const hit = (sel) => t.closest(sel);

      if (hit('#btn-brand')) {
        if (!OFFLINE) location.hash = '#/';
        return;
      }
      if (hit('#btn-refresh')) {
        loadHome();
        return;
      }
      const card = hit('.session-card');
      if (card) {
        location.hash = '#/s/' + encodeURIComponent(card.dataset.id);
        return;
      }

      if (hit('#btn-play')) return togglePlay();
      if (hit('#btn-rewind')) return rewind();
      if (hit('#btn-prev')) return stepTo(-1);
      if (hit('#btn-next')) return stepTo(1);
      if (hit('#btn-switch')) {
        location.hash = '#/';
        return;
      }
      if (hit('#btn-export-html') || hit('#btn-export-html-top')) return exportHtml();
      if (hit('#btn-copy-md')) return copyMd();
      if (hit('#btn-export-md')) return downloadMd();
      if (hit('#btn-export-png')) return exportPng();

      const tab = hit('.tab');
      if (tab) {
        ui.tab = tab.dataset.tab;
        renderTabs();
        return;
      }
      const turnCard = hit('.turn-card');
      if (turnCard) {
        selectTurn(Number(turnCard.dataset.turn));
        return;
      }
      const more = hit('[data-action="expand-all"]');
      if (more) {
        state.expandAll = true;
        renderConv();
        return;
      }
      const stepEl = hit('[data-step]');
      if (stepEl) {
        selectStep(Number(stepEl.dataset.step));
        return;
      }
    });

    app.addEventListener('change', (e) => {
      const t = e.target;
      if (!t || !t.id) return;
      switch (t.id) {
        case 'speed-select':
          ui.speed = Number(t.value) || 1;
          break;
        case 'chk-thinking':
          ui.showThinking = t.checked;
          renderConv();
          renderTrace();
          break;
        case 'chk-args':
          ui.showArgs = t.checked;
          renderConv();
          break;
        case 'chk-results':
          ui.showResults = t.checked;
          renderConv();
          break;
        case 'chk-inject':
          ui.hideInjected = t.checked;
          renderConv();
          break;
        case 'chk-only':
          ui.onlyCurrentTurn = t.checked;
          if (ui.onlyCurrentTurn && ui.onlyTurn == null) {
            const tr = state.trace;
            ui.onlyTurn = tr && tr.turns.length ? tr.turns[tr.turns.length - 1].index : null;
          }
          renderConv();
          renderTrace();
          updateClock();
          break;
        default:
          break;
      }
    });

    app.addEventListener('input', (e) => {
      const t = e.target;
      if (!t) return;
      if (t.id === 'home-search') {
        state.filter = t.value;
        renderSessionList();
        return;
      }
      const p = t.dataset && t.dataset.param;
      if (p) {
        ui[p] = Number(t.value);
        const v = document.getElementById('val-' + p);
        if (v) v.textContent = t.value;
        renderConv();
        updateClock();
      }
    });

    // 键盘：Enter 打开首页会话卡
    app.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target && e.target.classList && e.target.classList.contains('session-card')) {
        location.hash = '#/s/' + encodeURIComponent(e.target.dataset.id);
      }
    });

    // 时间轴拖动定位
    const waveWrap = () => state.els.waveWrap;
    let dragging = false;
    app.addEventListener('pointerdown', (e) => {
      const w = waveWrap();
      if (w && (e.target === w || e.target === state.els.wave || e.target === state.els.marker)) {
        dragging = true;
        stopTick();
        ui.playing = false;
        updatePlayBtn();
        try {
          w.setPointerCapture(e.pointerId);
        } catch (err) {}
        onSeekPointer(e);
      }
    });
    app.addEventListener('pointermove', (e) => {
      if (dragging) onSeekPointer(e);
    });
    const endDrag = () => {
      dragging = false;
    };
    app.addEventListener('pointerup', endDrag);
    app.addEventListener('pointercancel', endDrag);

    // 使用说明弹窗
    const dlg = document.getElementById('help-dialog');
    document.addEventListener('click', (e) => {
      if (e.target && e.target.closest && e.target.closest('#btn-help')) openHelp();
    });
    if (dlg) {
      dlg.addEventListener('click', (e) => {
        if (e.target === dlg) dlg.close();
      });
      const closeBtn = $('#help-close', dlg);
      if (closeBtn) closeBtn.addEventListener('click', () => dlg.close());
    }

    // 快捷键
    document.addEventListener('keydown', (e) => {
      if (state.view !== 'session' || !state.trace) return;
      const d = document.getElementById('help-dialog');
      if (d && d.open) return;
      const tag = (e.target && e.target.tagName) || '';
      if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepTo(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepTo(-1);
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        rewind();
      }
    });

    window.addEventListener('resize', () => {
      if (state.view === 'session' && state.trace) {
        drawWave();
        drawMarker();
      }
    });

    window.addEventListener('hashchange', route);
  }

  // ============================================================
  //  启动
  // ============================================================
  function init() {
    bindEvents();
    if (OFFLINE && window.__TRACE__) {
      state.view = 'session';
      resetUiForTrace();
      applyTrace(window.__TRACE__);
      ui.t = state.total;
      renderSession();
      document.title = window.__TRACE__.session.title + ' · 思考回放';
      return;
    }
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
