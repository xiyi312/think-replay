// 文本小工具：只做纯函数，不依赖任何平台字段

const REMINDER_BLOCK = /<system-reminder\b[^>]*>[\s\S]*?<\/system-reminder>/gi;
const USER_QUERY = /<user_query>([\s\S]*?)<\/user_query>/i;

/**
 * 把一条「用户消息」拆成 真正的提问 与 平台注入的上下文。
 * 兼容 WorkBuddy 的 <user_query> 包装，也兼容裸文本。
 * @param {string} raw
 * @returns {{ query: string, injected: string, injectedChars: number }}
 */
export function splitUserText(raw) {
  const text = typeof raw === 'string' ? raw : '';
  const m = text.match(USER_QUERY);
  if (m) {
    const query = m[1].trim();
    const injected = text.replace(m[0], '').trim();
    return { query, injected, injectedChars: injected.length };
  }
  const stripped = text.replace(REMINDER_BLOCK, '').trim();
  if (stripped !== text.trim()) {
    return { query: stripped, injected: text.trim(), injectedChars: text.trim().length };
  }
  return { query: stripped, injected: '', injectedChars: 0 };
}

/** 压成单行并截断（用于标题 / 摘要） */
export function oneLine(text, max = 120) {
  const s = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  return s.slice(0, Math.max(0, max - 1)).trimEnd() + '…';
}

/** 按字符数截断（用于展示剪裁） */
export function clipText(text, max) {
  const s = String(text == null ? '' : text);
  if (!Number.isFinite(max) || max <= 0 || s.length <= max) return s;
  return s.slice(0, max);
}

/** 记录原始时间：毫秒时间戳 → 本地可读时间（短格式） */
export function fmtDateTime(ms) {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
