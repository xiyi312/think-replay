#!/bin/bash
# 思考回放 · macOS 双击启动脚本
# 首次双击若被系统提示「无法验证开发者」，请右键点本文件 ->「打开」。
cd "$(dirname "$0")" || exit 1
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"

NODE_EXE=""
for d in "$HOME"/.workbuddy/binaries/node/versions/* "$HOME"/.workbuddy-ai/binaries/node/versions/*; do
  [ -d "$d" ] || continue
  for c in "$d/bin/node" "$d/node"; do
    if [ -x "$c" ] && "$c" -e 'process.exit(Number(process.versions.node.split(".")[0])>=18?0:1)' >/dev/null 2>&1; then
      NODE_EXE="$c"
      break 2
    fi
  done
done

if [ -z "$NODE_EXE" ]; then
  for c in "$(command -v node 2>/dev/null)" /usr/local/bin/node /opt/homebrew/bin/node "$HOME/.volta/bin/node" "$HOME/.fnm/aliases/default/bin/node" "$HOME/.local/bin/node"; do
    [ -n "$c" ] || continue
    if [ -x "$c" ] && "$c" -e 'process.exit(Number(process.versions.node.split(".")[0])>=18?0:1)' >/dev/null 2>&1; then
      NODE_EXE="$c"
      break
    fi
  done
fi

if [ -z "$NODE_EXE" ]; then
  echo ""
  echo "未找到 Node.js 18+ 运行环境。"
  echo "若已安装 WorkBuddy，请先打开一次 WorkBuddy 让它准备内置运行环境；"
  echo "或到 https://nodejs.org/ 下载安装 LTS 版（20 或 22），然后重新双击本文件。"
  echo ""
  read -r -p "按回车键关闭窗口…"
  exit 1
fi

echo "正在启动思考回放… 浏览器会自动打开；使用过程中请不要关闭这个窗口。"
echo ""
"$NODE_EXE" "$(pwd)/bin/think-replay.js" serve "$@"
RC=$?
echo ""
echo "思考回放已退出（退出码 $RC）。"
read -r -p "按回车键关闭窗口…"
exit "$RC"
