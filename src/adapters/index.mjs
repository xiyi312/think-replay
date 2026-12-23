// 适配器注册表。
// 新增一个 Agent：在 src/adapters/ 下新建 <agent>.js，导出符合契约的对象，
// 然后在文件末尾 registerAdapter(...) 一行即可 —— core 与 web 完全不用改。
//
// 适配器契约（最小实现）：
//   id: string                         唯一标识（trace.session.id 的前缀）
//   name: string                       显示名
//   available?(): boolean              当前机器上是否存在该 Agent 的数据
//   listSessions(): SessionMeta[]      { id, source, title, model, cwd, file?, startedAt, updatedAt, counts }
//   readSession(meta): RawEvent[]      RawEvent 见 src/core/build.js 顶部注释
//   watchKey?(meta): string            实时跟随时的文件路径（缺省用 meta.file）

import workbuddy, { workbuddyAI } from './workbuddy.mjs';

const registry = new Map();

export function registerAdapter(adapter) {
  if (!adapter || typeof adapter.id !== 'string' || !adapter.id) {
    throw new Error('adapter 缺少 id');
  }
  if (typeof adapter.listSessions !== 'function' || typeof adapter.readSession !== 'function') {
    throw new Error(`adapter ${adapter.id} 必须实现 listSessions() 与 readSession(meta)`);
  }
  registry.set(adapter.id, adapter);
  return adapter;
}

export function getAdapter(adapterId) {
  return registry.get(adapterId) || null;
}

export function listAdapters() {
  return [...registry.values()];
}

export function adapterAvailable(adapter) {
  try {
    return typeof adapter.available === 'function' ? !!adapter.available() : true;
  } catch {
    return false;
  }
}

// —— 内置适配器 ——
registerAdapter(workbuddy);
registerAdapter(workbuddyAI); // WorkBuddy AI（~/.workbuddy-ai/projects，记录格式与 WorkBuddy 相同）
