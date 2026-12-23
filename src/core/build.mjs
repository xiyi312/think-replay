// 核心：把「适配器产出的归一事件流」构建成统一的 Trace 模型。
// 这里不出现任何平台的字段名 —— 换 Agent 只需要换 adapter，本文件不动。

import { splitUserText, clipText, oneLine } from './text.mjs';

export const TRACE_VERSION = 1;

/** 回放轴参数：单步最短/最长占用（毫秒）以及真实空档的压缩上限 */
export const MIN_PLAY_DUR = 150;
export const MAX_PLAY_DUR = 12000;

/**
 * 统一事件（RawEvent）—— adapter 需要产出的唯一契约：
 *   { at: number, kind: 'user'|'internal'|'thinking'|'assistant_text'|'tool_call'|'tool_result'|'note',
 *     text?: string,
 *     subtype?: 'task'|'summary'|'other',   // 仅 internal：Agent 内部事件（后台任务通知 / 上下文摘要…）
 *     tool?: { callId?: string, name?: string, args?: any, result?: string, status?: string, ok?: boolean } }
 */

function normalizeArgs(raw) {
  if (raw == null) return { args: null, argsText: '' };
  if (typeof raw === 'string') {
    const s = raw.trim();
    if (!s) return { args: null, argsText: '' };
    try {
      const parsed = JSON.parse(s);
      return { args: parsed, argsText: JSON.stringify(parsed, null, 2) };
    } catch {
      return { args: null, argsText: raw };
    }
  }
  try {
    return { args: raw, argsText: JSON.stringify(raw, null, 2) };
  } catch {
    return { args: null, argsText: String(raw) };
  }
}

function countSteps(steps) {
  const c = { steps: steps.length, thinking: 0, tools: 0, replies: 0, notes: 0, internal: 0, chars: 0 };
  for (const s of steps) {
    if (s.kind === 'thinking') c.thinking++;
    else if (s.kind === 'tool') c.tools++;
    else if (s.kind === 'reply') c.replies++;
    else if (s.kind === 'note') c.notes++;
    else if (s.kind === 'internal') c.internal++;
    c.chars += s.chars || 0;
    if (s.tool) c.chars += (s.tool.argsChars || 0) + (s.tool.resultChars || 0);
  }
  return c;
}

/**
 * @param {{ session?: object, events?: Array<object>, source?: string }} input
 */
export function buildTrace({ session = {}, events = [], source } = {}) {
  const src = source || session.source || 'unknown';

  const evs = [];
  for (const ev of events) {
    if (ev && typeof ev.kind === 'string') evs.push(ev);
  }
  // 稳定排序（现代 V8 的 sort 是稳定的）：同一毫秒内保持原始行序
  evs.sort((a, b) => (Number(a.at) || 0) - (Number(b.at) || 0));

  const firstAt = evs.length ? (Number(evs[0].at) || 0) : (Number(session.startedAt) || 0);
  const wallStartedAt = Number(session.startedAt) || firstAt;
  let wallEndedAt = firstAt;

  const turns = [];
  const flat = [];
  const pending = new Map(); // callId -> step
  let cur = null;
  let lastAt = firstAt;
  let titleFallback = '';

  const ensureTurn = (at) => {
    if (cur) return cur;
    cur = {
      index: turns.length + 1,
      user: null,
      startedAt: at,
      endedAt: at,
      durationMs: 0,
      rel: 0,
      dur: 0,
      counts: null,
      steps: [],
    };
    turns.push(cur);
    return cur;
  };

  const pushStep = (fields) => {
    const turn = ensureTurn(fields.at);
    const step = {
      index: flat.length,
      n: flat.length + 1,
      turnIndex: turn.index,
      kind: fields.kind,
      at: fields.at,
      endedAt: null,
      durationMs: 0,
      rel: 0,
      dur: 0,
      text: fields.text || '',
      chars: fields.chars || 0,
      internalKind: fields.internalKind || '',
      tool: fields.tool || null,
      // 回放轴长度：tool 结果配对后再重算，其余用真实耗时
      _paired: false,
    };
    turn.steps.push(step);
    flat.push(step);
    return step;
  };

  for (const ev of evs) {
    const at = Number(ev.at) || lastAt || firstAt;
    if (at > lastAt) lastAt = at;
    if (at > wallEndedAt) wallEndedAt = at;

    switch (ev.kind) {
      case 'user': {
        const raw = typeof ev.text === 'string' ? ev.text : '';
        const { query, injected, injectedChars } = splitUserText(raw);
        if (!titleFallback && query) titleFallback = query;
        cur = {
          index: turns.length + 1,
          user: {
            at,
            text: query,
            injected: injected ? clipText(injected, 400) : '',
            injectedChars,
            hasInjected: injectedChars > 0,
          },
          startedAt: at,
          endedAt: at,
          durationMs: 0,
          rel: 0,
          dur: 0,
          counts: null,
          steps: [],
        };
        turns.push(cur);
        break;
      }
      case 'internal': {
        // Agent 内部循环 / 注入（后台任务通知、上下文摘要等）：不开启新的用户轮次，归入当前轮
        const text = String(ev.text || '').trim();
        if (!text) break;
        pushStep({ kind: 'internal', at, text, chars: text.length, internalKind: String(ev.subtype || ev.internalKind || 'other') });
        break;
      }
      case 'thinking': {
        const text = String(ev.text || '').trim();
        if (!text) break;
        pushStep({ kind: 'thinking', at, text, chars: text.length });
        break;
      }
      case 'assistant_text': {
        const text = String(ev.text || '').trim();
        if (!text) break;
        pushStep({ kind: 'reply', at, text, chars: text.length });
        break;
      }
      case 'tool_call': {
        const t = ev.tool || {};
        const { args, argsText } = normalizeArgs(t.args);
        const callId = t.callId != null ? String(t.callId) : null;
        const step = pushStep({
          kind: 'tool',
          at,
          text: '',
          tool: {
            callId,
            name: String(t.name || 'tool'),
            args,
            argsText,
            argsChars: argsText.length,
            resultText: '',
            resultChars: 0,
            status: 'running',
            ok: null,
          },
        });
        if (callId) pending.set(callId, step);
        break;
      }
      case 'tool_result': {
        const t = ev.tool || {};
        const resultText = typeof t.result === 'string' ? t.result : t.result == null ? '' : String(t.result);
        const callId = t.callId != null ? String(t.callId) : null;
        const owner = callId ? pending.get(callId) : null;
        const statusText = String(t.status || '');
        const ok = typeof t.ok === 'boolean' ? t.ok : !/error|fail|denied/i.test(statusText);
        if (owner) {
          pending.delete(callId);
          owner.endedAt = Math.max(owner.at, at);
          owner.durationMs = owner.endedAt - owner.at;
          owner._paired = true;
          owner.tool.resultText = resultText;
          owner.tool.resultChars = resultText.length;
          owner.tool.status = ok ? 'ok' : 'error';
          owner.tool.ok = ok;
        } else {
          // 没有配对调用（异常/截断记录）：单独成一步，别丢信息
          pushStep({
            kind: 'tool',
            at,
            text: '',
            tool: {
              callId,
              name: String(t.name || 'tool'),
              args: null,
              argsText: '',
              argsChars: 0,
              resultText,
              resultChars: resultText.length,
              status: ok ? 'ok' : 'error',
              ok,
            },
          });
        }
        break;
      }
      case 'note': {
        const text = String(ev.text || '').trim();
        if (!text) break;
        pushStep({ kind: 'note', at, text, chars: text.length });
        break;
      }
      default:
        // 未知事件类型直接忽略：核心只认识契约里的六种
        break;
    }
  }

  // 1) 补全每步的真实耗时
  for (let i = 0; i < flat.length; i++) {
    const s = flat[i];
    if (s.endedAt == null) {
      const next = flat[i + 1];
      s.endedAt = next ? Math.max(s.at, next.at) : Math.max(s.at, wallEndedAt);
    }
    s.durationMs = Math.max(0, s.endedAt - s.at);
    if (s.tool) s.tool.durationMs = s.durationMs;
    delete s._paired;
  }

  // 2) 回放轴：每步最少 150ms、最多 12s，串成一条可直接播放的时间线
  let cursor = 0;
  for (const s of flat) {
    s.rel = cursor;
    s.dur = Math.min(MAX_PLAY_DUR, Math.max(MIN_PLAY_DUR, s.durationMs || 0));
    cursor += s.dur;
  }

  // 3) 轮次汇总
  for (const t of turns) {
    if (t.steps.length) {
      const first = t.steps[0];
      const last = t.steps[t.steps.length - 1];
      t.rel = first.rel;
      t.dur = last.rel + last.dur - t.rel;
      t.endedAt = Math.max(t.startedAt, last.endedAt);
    } else {
      t.rel = cursor;
      t.dur = 0;
      t.endedAt = Math.max(t.startedAt, t.user ? t.user.at : t.startedAt);
    }
    t.durationMs = Math.max(0, t.endedAt - t.startedAt);
    t.counts = countSteps(t.steps);
  }
  if (wallEndedAt < wallStartedAt) wallEndedAt = wallStartedAt;

  // 4) 会话汇总
  const counts = countSteps(flat);
  counts.turns = turns.length;
  counts.users = turns.filter((t) => t.user).length;

  const steps = flat.map((s) => ({
    i: s.index,
    turn: s.turnIndex,
    at: s.at,
    rel: s.rel,
    dur: s.dur,
    ms: s.durationMs,
    kind: s.kind,
    internalKind: s.internalKind || undefined,
    chars: s.chars,
    tool: s.tool ? s.tool.name : null,
    ok: s.tool ? s.tool.ok : null,
  }));

  const title = oneLine(session.title || titleFallback || '未命名会话', 80);

  return {
    version: TRACE_VERSION,
    source: src,
    generatedAt: Date.now(),
    session: {
      id: session.id || '',
      title,
      source: src,
      model: session.model || '',
      cwd: session.cwd || '',
      startedAt: wallStartedAt,
      endedAt: wallEndedAt,
      durationMs: Math.max(0, wallEndedAt - wallStartedAt),
      playbackMs: cursor,
      counts,
    },
    turns,
    steps,
  };
}
