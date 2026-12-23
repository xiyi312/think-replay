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
    '\nthink-replay 需要 Node.js ' + MIN_MAJOR + ' 或更高版本\n' +
      '  当前 node：' + process.version + '    ' + process.execPath + '\n' +
      '  已在本机查找其它 node，没有找到满足要求的版本。\n\n' +
      '可以这样解决：\n' +
      '  1) 安装 Node.js 20 / 22：https://nodejs.org/\n' +
      '  2) 或设置环境变量 THINK_REPLAY_NODE 指向已有的新版 node 可执行文件\n' +
      '  3) 若本机已经装过新版，把它的目录放到 PATH 更靠前的位置即可被自动发现\n\n'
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
