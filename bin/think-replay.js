#!/usr/bin/env node
/*
 * think-replay 启动器（CommonJS，语法兼容到 Node 10）。
 *
 * 为什么需要它：Windows 上不少人 PATH 里排在前面的 node 是老版本（比如 v10），
 * 直接执行 ESM 入口会抛出 "SyntaxError: Unexpected identifier"。
 * 这里先看当前 node 够不够新（>= 18）：
 *   - 够新：直接用它运行真正的入口 bin/think-replay.mjs
 *   - 太老：在本机找一个 >= 18 的 node（环境变量 THINK_REPLAY_NODE、PATH、常见安装位置），
 *           用它来运行入口；找不到才给出清楚的中文提示
 */
'use strict';

var fs = require('fs');
var path = require('path');
var cp = require('child_process');

var MIN_MAJOR = 18;
var IS_WIN = process.platform === 'win32';
var ROOT = path.resolve(__dirname, '..');
var ENTRY = path.join(ROOT, 'bin', 'think-replay.mjs');

function majorOf(ver) {
  var m = /^v?(\d+)/.exec(String(ver || '').trim());
  return m ? parseInt(m[1], 10) : 0;
}

function nodeVersion(exe) {
  try {
    var r = cp.spawnSync(exe, ['-v'], { encoding: 'utf8', timeout: 4000, windowsHide: true });
    if (r.error || r.status !== 0) return '';
    return String(r.stdout || r.stderr || '').trim();
  } catch (e) {
    return '';
  }
}

function pathDirs() {
  var keys = Object.keys(process.env).filter(function (k) {
    return k.toLowerCase() === 'path';
  });
  var raw = (keys.length && process.env[keys[0]]) || '';
  return raw
    .split(IS_WIN ? ';' : ':')
    .map(function (s) {
      return s.replace(/^"|"$/g, '').trim();
    })
    .filter(Boolean);
}

function verCmpDesc(a, b) {
  var pa = String(a).split(/[.\-_]/);
  var pb = String(b).split(/[.\-_]/);
  for (var i = 0; i < Math.max(pa.length, pb.length); i++) {
    var na = parseInt(pa[i], 10) || 0;
    var nb = parseInt(pb[i], 10) || 0;
    if (nb !== na) return nb - na;
  }
  return 0;
}

// WorkBuddy / WorkBuddy AI 安装后自带的 Node 运行时（用户没装 Node.js 也能直接用）
// 布局：<home>/.workbuddy/binaries/node/versions/<版本>/node.exe （Windows）
//                             <版本>/bin/node 或 <版本>/node （macOS / Linux）
// 注意：versions 下的 current 是一个文本小文件（内容是版本号），不是目录，这里只收真实子目录。
function workbuddyNodeCandidates() {
  var home = process.env.USERPROFILE || process.env.HOME || '';
  if (!home) {
    try { home = require('os').homedir(); } catch (e) { home = ''; }
  }
  if (!home) return [];
  var out = [];
  ['.workbuddy', '.workbuddy-ai'].forEach(function (appDir) {
    var versionsDir = path.join(home, appDir, 'binaries', 'node', 'versions');
    var subs = [];
    try {
      subs = fs.readdirSync(versionsDir).filter(function (name) {
        try { return fs.statSync(path.join(versionsDir, name)).isDirectory(); } catch (e) { return false; }
      });
    } catch (e) {
      subs = [];
    }
    subs.sort(verCmpDesc);
    subs.forEach(function (name) {
      var dir = path.join(versionsDir, name);
      if (IS_WIN) {
        out.push(path.join(dir, 'node.exe'));
      } else {
        out.push(path.join(dir, 'bin', 'node'));
        out.push(path.join(dir, 'node'));
      }
    });
  });
  return out;
}

function candList() {
  var list = [];
  function add(p) {
    if (p) list.push(path.resolve(String(p).replace(/^"|"$/g, '')));
  }

  if (process.env.THINK_REPLAY_NODE) add(process.env.THINK_REPLAY_NODE);

  // PATH 里所有叫 node 的可执行文件（跳过当前这个）
  var names = IS_WIN ? ['node.exe'] : ['node'];
  pathDirs().forEach(function (d) {
    names.forEach(function (n) {
      add(path.join(d, n));
    });
  });

  // WorkBuddy / WorkBuddy AI 自带的 Node 运行时（面向没装开发环境的普通用户）
  workbuddyNodeCandidates().forEach(add);

  if (IS_WIN) {
    if (process.env.NVM_SYMLINK) add(path.join(process.env.NVM_SYMLINK, 'node.exe'));
    if (process.env.NVM_HOME) add(path.join(process.env.NVM_HOME, 'node.exe'));
    if (process.env.LOCALAPPDATA) add(path.join(process.env.LOCALAPPDATA, 'Programs', 'nodejs', 'node.exe'));
    if (process.env.ProgramFiles) add(path.join(process.env.ProgramFiles, 'nodejs', 'node.exe'));
  } else {
    add('/usr/local/bin/node');
    add('/opt/homebrew/bin/node');
    add('/usr/bin/node');
    var home = process.env.HOME || '';
    if (home) {
      ['~/.volta/bin/node', '~/.fnm/aliases/default/bin/node', '~/.asdf/shims/node', '~/.local/bin/node'].forEach(function (p) {
        add(p.replace(/^~/, home));
      });
      try {
        var nvm = path.join(home, '.nvm', 'versions', 'node');
        fs.readdirSync(nvm).forEach(function (v) {
          add(path.join(nvm, v, 'bin', 'node'));
        });
      } catch (e) {}
    }
  }

  // 去重、排除自己、只留存在的文件
  var seen = {};
  var self = String(process.execPath || '').toLowerCase();
  return list.filter(function (p) {
    var k = IS_WIN ? p.toLowerCase() : p;
    if (seen[k]) return false;
    seen[k] = true;
    if (k === self) return false;
    try {
      return fs.statSync(p).isFile();
    } catch (e) {
      return false;
    }
  });
}

function findModernNode() {
  var cands = candList();
  for (var i = 0; i < cands.length; i++) {
    var v = nodeVersion(cands[i]);
    if (majorOf(v) >= MIN_MAJOR) return { exe: cands[i], version: v };
  }
  return null;
}

function fail() {
  process.stderr.write(
    '\n没有找到可用的 Node.js ' + MIN_MAJOR + '+ 运行环境。\n' +
      '  当前命令行里的 node 是：' + process.version + '（' + process.execPath + '）\n' +
      '  已搜索 PATH、常见安装目录以及 WorkBuddy / WorkBuddy AI 自带的运行环境，均未找到 Node.js ' + MIN_MAJOR + '+。\n\n' +
      '按下面任一种方式处理后再启动即可：\n' +
      '  1) 如果你装了 WorkBuddy：先正常打开一次 WorkBuddy（让它把内置运行环境准备完整），再双击启动脚本\n' +
      '  2) 去 https://nodejs.org/ 下载 LTS 版（20 或 22，一路「下一步」默认安装即可），装完重新双击启动脚本\n' +
      '  3) 若新版 node 装在特殊位置，可设置环境变量 THINK_REPLAY_NODE 指向它的完整路径\n\n'
  );
  process.exit(1);
}

function run(nodeExe) {
  var args = process.argv.slice(2);
  var r;
  if (args[0] === 'test') {
    // 内部用：让 npm test 在老 node 下也能跑起来
    r = cp.spawnSync(nodeExe, ['--test'], { cwd: ROOT, stdio: 'inherit' });
  } else {
    r = cp.spawnSync(nodeExe, [ENTRY].concat(args), { cwd: process.cwd(), stdio: 'inherit' });
  }
  if (r.error) {
    process.stderr.write('启动失败：' + (r.error.message || r.error) + '\n');
    process.exit(1);
  }
  process.exit(typeof r.status === 'number' ? r.status : r.signal ? 1 : 0);
}

if (majorOf(process.versions.node) >= MIN_MAJOR) {
  run(process.execPath);
} else {
  var modern = findModernNode();
  if (!modern) fail();
  run(modern.exe);
}
