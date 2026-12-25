// WorkBuddy 系列适配器
// 数据源（两个产品的 JSONL 记录格式一致，共用一个工厂，只换 id / 名称 / 根目录）：
//   WorkBuddy     ~/.workbuddy/projects/<工作区转义名>/<会话id>.jsonl
//   WorkBuddy AI  ~/.workbuddy-ai/projects/<工作区转义名>/<会话id>.jsonl
// 职责只有两件事：列出会话（listSessions）* 读出归一事件（readSession）。
// 所有轮次/统计/回放轴逻辑都在 core，不在这里。

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { splitUserText, oneLine } from '../core/text.mjs';

function readFileLines(file) {
  return fs.readFileSync(file, 'utf8').split(/\r?\n/);
}

function userText(d) {
  const c = d.content;
  if (typeof c === 'string') return c;
  if (!Array.isArray(c)) return '';
  return c
    .filter((p) => p && typeof p.text === 'string')
    .map((p) => p.text)
    .join('\n');
}

function assistantText(d) {
  const c = d.content;
  if (typeof c === 'string') return c;
  if (!Array.isArray(c)) return '';
  return c
    .filter((p) => p && typeof p.text === 'string')
    .map((p) => p.text)
    .join('\n\n');
}

function reasoningText(d) {
  const raw = Array.isArray(d.rawContent) && d.rawContent.length ? d.rawContent : d.content;
  if (typeof raw === 'string') return raw;
  if (!Array.isArray(raw)) return '';
  return raw
    .map((p) => (typeof p === 'string' ? p : p && (p.text || p.thinking || p.reasoning) ? (p.text || p.thinking || p.reasoning) : ''))
    .filter(Boolean)
    .join('\n\n');
}

function outputText(o) {
  if (o == null) return '';
  if (typeof o === 'string') return o;
  if (Array.isArray(o)) return o.map(outputText).filter(Boolean).join('\n');
  if (typeof o === 'object') {
    if (typeof o.text === 'string') return o.text;
    try {
      return JSON.stringify(o);
    } catch {
      return String(o);
    }
  }
  return String(o);
}

function modelOf(d) {
  const pd = d.providerData || {};
  return pd.requestModelName || pd.requestModelId || pd.model || '';
}

// 首页摘要用：哪些工具会改文件（用于卡片上显示「改了 N 个文件」）
const FILE_WRITE_TOOLS = new Set(['write', 'edit', 'multiedit', 'notebookedit', 'create_file', 'write_file', 'edit_file', 'str_replace_editor', 'apply_patch']);
const ARG_PATH_KEYS = ['file_path', 'filePath', 'path', 'file', 'target_file', 'notebook_path'];

function changedPathOfCall(raw) {
  if (raw == null) return '';
  let a = raw;
  if (typeof raw === 'string') {
    const t = raw.trim();
    if (!t || t[0] !== '{') return '';
    try {
      a = JSON.parse(t);
    } catch {
      return '';
    }
  }
  if (!a || typeof a !== 'object') return '';
  for (const k of ARG_PATH_KEYS) if (typeof a[k] === 'string' && a[k].trim()) return a[k].trim();
  return '';
}

function resultLooksFailed(status, output) {
  if (/error|fail|denied/i.test(String(status || ''))) return true;
  const text = output && typeof output === 'object' && typeof output.text === 'string' ? output.text : typeof output === 'string' ? output : '';
  const m = /Exit Code:\s*(-?\d+)/i.exec(text);
  return !!m && Number(m[1]) !== 0;
}

/**
 * 用同一套解析逻辑创建适配器实例。
 * @param {{ id: string, name: string, envVar: string, defaultRoot: string }} opts
 */
/**
 * 判断一条 user 角色消息是不是 Agent 内部注入（不是用户真正发的提问）：
 *   - <task-notification>  后台任务完成/失败通知（会触发 Agent 自动续跑）
 *   - <cb_summary>         上下文压缩后的摘要（续接前文）
 * 返回 'task' | 'summary' | ''（空串 = 真正的用户消息）。
 */
export function internalKindOfUserText(raw) {
  let t = String(raw || '');
  let prev;
  do {
    prev = t;
    t = t.replace(/^\s*<system-reminder\b[^>]*>[\s\S]*?<\/system-reminder>\s*/i, '');
  } while (t !== prev && t);
  const m = /^<(task-notification|cb_summary)\b/i.exec(t.trim());
  if (!m) return '';
  return m[1].toLowerCase() === 'task-notification' ? 'task' : 'summary';
}

export function createWorkbuddyAdapter({ id, name, envVar, defaultRoot }) {
  const metaCache = new Map(); // file -> { key, meta }

  function rootDir() {
    return process.env[envVar] || defaultRoot;
  }

  /** 扫描单个文件的元信息（带 mtime+size 缓存） */
  function scanMeta(file, stat) {
    const key = `${stat.mtimeMs}:${stat.size}`;
    const hit = metaCache.get(file);
    if (hit && hit.key === key) return hit.meta;

    let title = '';
    let cwd = '';
    let model = '';
    let startedAt = 0;
    let endedAt = 0;
    let turns = 0;
    let thinking = 0;
    let tools = 0;
    let replies = 0;
    let internal = 0;
    let failed = 0;
    const changedFiles = new Set();
    let firstQuery = '';
    let lastReplyRaw = '';
    let searchBuf = '';

    let lines;
    try {
      lines = readFileLines(file);
    } catch {
      lines = [];
    }

    for (const ln of lines) {
      if (!ln || ln.charCodeAt(0) !== 123 /* { */) continue;
      let d;
      try {
        d = JSON.parse(ln);
      } catch {
        continue;
      }
      const at = Number(d.timestamp) || 0;
      if (at) {
        if (!startedAt || at < startedAt) startedAt = at;
        if (at > endedAt) endedAt = at;
      }
      if (d.cwd && !cwd) cwd = d.cwd;
      if (!model) model = modelOf(d);

      switch (d.type) {
        case 'ai-title':
          if (d.aiTitle) title = String(d.aiTitle);
          break;
        case 'reasoning':
          thinking++;
          break;
        case 'function_call': {
          tools++;
          const nm = String(d.name || '').toLowerCase();
          if (FILE_WRITE_TOOLS.has(nm)) {
            const p = changedPathOfCall(d.arguments);
            if (p) changedFiles.add(p);
          }
          break;
        }
        case 'function_call_result':
          if (resultLooksFailed(d.status, d.output)) failed++;
          break;
        case 'message':
          if (d.role === 'user') {
            const raw = userText(d);
            if (internalKindOfUserText(raw)) {
              internal++;
            } else {
              turns++;
              const q = splitUserText(raw).query;
              if (!firstQuery) firstQuery = q;
              if (searchBuf.length < 4000) searchBuf += ' ' + q.slice(0, 300);
            }
          } else if (d.role === 'assistant') {
            replies++;
            const rt = assistantText(d).trim();
            if (rt && !/^(interrupted by user|user cancelled|canceled)[.!]?$/i.test(rt.trim())) lastReplyRaw = rt;
          }
          break;
        default:
          break;
      }
    }

    const sessionId = path.basename(file, '.jsonl');
    const meta = {
      id: `${id}:${sessionId}`,
      source: id,
      title: oneLine(title || firstQuery || '未命名会话', 80),
      model,
      cwd: cwd || '',
      file,
      previewFirst: oneLine(firstQuery || '', 90),
      previewLast: oneLine(lastReplyRaw.replace(/```[\s\S]*?```/g, ' ').replace(/[#*_`>|\-]+/g, ' '), 110),
      searchText: (searchBuf + ' ' + String(lastReplyRaw).slice(0, 600)).slice(0, 4600),
      startedAt: startedAt || Number(stat.birthtimeMs) || Number(stat.mtimeMs) || 0,
      updatedAt: endedAt || Number(stat.mtimeMs) || 0,
      counts: {
        turns,
        internal,
        steps: thinking + tools + replies + internal,
        thinking,
        tools,
        replies,
        filesChanged: changedFiles.size,
        failed,
      },
    };
    metaCache.set(file, { key, meta });
    return meta;
  }

  function available() {
    try {
      return fs.statSync(rootDir()).isDirectory();
    } catch {
      return false;
    }
  }

  function listSessions() {
    const root = rootDir();
    let entries = [];
    try {
      entries = fs.readdirSync(root, { withFileTypes: true });
    } catch {
      return [];
    }

    const files = [];
    for (const ent of entries) {
      const full = path.join(root, ent.name);
      if (ent.isDirectory()) {
        let inner = [];
        try {
          inner = fs.readdirSync(full);
        } catch {
          continue;
        }
        for (const f of inner) if (f.endsWith('.jsonl')) files.push(path.join(full, f));
      } else if (ent.isFile() && ent.name.endsWith('.jsonl')) {
        files.push(full);
      }
    }

    const out = [];
    for (const f of files) {
      try {
        const st = fs.statSync(f);
        out.push(scanMeta(f, st));
      } catch {
        // 文件可能在扫描瞬间被删除/占用，跳过
      }
    }
    out.sort((a, b) => b.updatedAt - a.updatedAt);
    return out;
  }

  function readSession(meta) {
    let lines;
    try {
      lines = readFileLines(meta.file);
    } catch {
      return [];
    }
    return eventsFromLines(lines);
  }

  function parseText(text) {
    return eventsFromLines(String(text || '').split(/\r?\n/));
  }

  function eventsFromLines(lines) {
    const events = [];
    for (const ln of lines) {
      if (!ln || ln.charCodeAt(0) !== 123) continue;
      let d;
      try {
        d = JSON.parse(ln);
      } catch {
        continue;
      }
      const at = Number(d.timestamp) || 0;

      switch (d.type) {
        case 'message':
          if (d.role === 'user') {
            const t = userText(d);
            if (!t.trim()) break;
            const ik = internalKindOfUserText(t);
            if (ik) events.push({ at, kind: 'internal', subtype: ik, text: t });
            else events.push({ at, kind: 'user', text: t });
          } else if (d.role === 'assistant') {
            const t = assistantText(d);
            if (t.trim()) events.push({ at, kind: 'assistant_text', text: t });
          }
          break;
        case 'reasoning': {
          const t = reasoningText(d);
          if (t.trim()) events.push({ at, kind: 'thinking', text: t });
          break;
        }
        case 'function_call':
          events.push({
            at,
            kind: 'tool_call',
            tool: { callId: d.callId ?? null, name: d.name || 'tool', args: d.arguments },
          });
          break;
        case 'function_call_result':
          events.push({
            at,
            kind: 'tool_result',
            tool: {
              callId: d.callId ?? null,
              name: d.name || 'tool',
              result: outputText(d.output),
              status: d.status || '',
            },
          });
          break;
        default:
          break; // 快照 / 用量 / 标题等记录不进入回放
      }
    }
    return events;
  }

  function watchKey(meta) {
    return meta.file;
  }

  return { id, name, rootDir, available, listSessions, readSession, parseText, watchKey };
}

// —— 两个内置实例 ——
export const workbuddy = createWorkbuddyAdapter({
  id: 'workbuddy',
  name: 'WorkBuddy',
  envVar: 'THINK_REPLAY_WORKBUDDY_DIR',
  defaultRoot: path.join(os.homedir(), '.workbuddy', 'projects'),
});
export const workbuddyAI = createWorkbuddyAdapter({
  id: 'workbuddy-ai',
  name: 'WorkBuddy AI',
  envVar: 'THINK_REPLAY_WORKBUDDY_AI_DIR',
  defaultRoot: path.join(os.homedir(), '.workbuddy-ai', 'projects'),
});

export default workbuddy;

// 兼容旧命名导出（测试 / 文档仍可 `import { available } from './workbuddy.mjs'`）
export const id = workbuddy.id;
export const name = workbuddy.name;
export const rootDir = workbuddy.rootDir;
export const available = workbuddy.available;
export const listSessions = workbuddy.listSessions;
export const readSession = workbuddy.readSession;
export const watchKey = workbuddy.watchKey;
