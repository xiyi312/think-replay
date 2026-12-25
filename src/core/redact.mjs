// 分享/导出前的「常见密钥打码」：纯本地正则处理，不调用任何外部服务。
// 目的：防止用户在把「导出网页 / 导出 JSON / 导出 Markdown」发给同事时，把对话里粘贴过的 token 一起发出去。
// 只匹配高置信度的密钥形态，尽量避免误伤普通英文单词与代码变量名。

export const REDACT_MARK = '***REDACTED***';

const RULES = [
  // GitHub token（ghp_ / gho_ / ghs_ / ghr_ / ghu_）与 fine-grained PAT
  { re: /\bgh[pousr]_[A-Za-z0-9]{16,}\b/g },
  { re: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g },
  // OpenAI / Anthropic 等 sk- 开头的长密钥
  { re: /\bsk-[A-Za-z0-9_-]{20,}\b/g },
  // AWS Access Key ID / Slack token
  { re: /\bAKIA[0-9A-Z]{16}\b/g },
  { re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g },
  // JWT（eyJ... 三段式）
  { re: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g },
  // Authorization: Bearer xxx / Bearer xxx（保留 Bearer 前缀便于看懂结构）
  { re: /(\bBearer\s+)(?!REDACTED\b)[A-Za-z0-9._~+/=-]{18,}/gi, prefixGroup: 1 },
  // 带引号的键值对： "api_key": "xxxx", "password": 'xxxx', apiKey: "xxxx"
  {
    re: /((?:["']?(?:api[_-]?key|apikey|access[_-]?token|auth[_-]?token|refresh[_-]?token|client[_-]?secret|password|passwd)["']?\s*[:=]\s*["']))([^"'\r\n]{10,})(["'])/gi,
    wrap: (m) => m[1] + REDACT_MARK + m[3],
  },
  // .env / shell 风格： export API_KEY=xxxx 或 PASSWORD=xxxx（不含空格、注释）
  {
    re: /(^|[\s;])((?:export\s+)?(?:API_KEY|APIKEY|ACCESS_TOKEN|AUTH_TOKEN|OPENAI_API_KEY|ANTHROPIC_API_KEY|GITHUB_TOKEN|TOKEN|PASSWORD|SECRET)\s*=\s*)([^\s#"']{12,})/gm,
    wrap: (m) => m[1] + m[2] + REDACT_MARK,
  },
];

/** 对单段文本打码；返回 { text, count } */
export function redactSecrets(input) {
  let text = String(input == null ? '' : input);
  let count = 0;
  for (const rule of RULES) {
    text = text.replace(rule.re, (...args) => {
      // 完整匹配参数：最后一个参数是 offset，倒数第二是 string（若带 groups 则是对象）
      const groups = args[args.length - 1];
      const hasGroups = groups && typeof groups === 'object';
      const m = hasGroups ? args.slice(0, -3) : args.slice(0, -2);
      if (m[0].includes(REDACT_MARK)) return m[0];
      count++;
      if (rule.wrap) return rule.wrap(m);
      if (rule.prefixGroup) return m[rule.prefixGroup] + REDACT_MARK;
      return REDACT_MARK;
    });
  }
  return { text, count };
}

/** 递归打码对象里的所有字符串值（用于 tool.args 等结构化参数） */
export function redactDeep(value, counter) {
  if (typeof value === 'string') {
    const r = redactSecrets(value);
    counter.count += r.count;
    return r.text;
  }
  if (Array.isArray(value)) return value.map((v) => redactDeep(v, counter));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = redactDeep(v, counter);
    return out;
  }
  return value;
}

/** 深拷贝一份 Trace 并打码（不修改原 Trace，界面实时阅读仍是原文） */
export function redactTrace(trace) {
  const counter = { count: 0 };
  if (!trace) return { trace, count: 0 };
  const clone = JSON.parse(JSON.stringify(trace, (key, value) => {
    if (typeof value === 'string') {
      const r = redactSecrets(value);
      if (r.count) counter.count += r.count;
      return r.text;
    }
    return value;
  }));
  // JSON.stringify replacer 已覆盖所有字符串叶子（含 args 内嵌字符串）
  return { trace: clone, count: counter.count };
}
