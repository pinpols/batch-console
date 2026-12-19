#!/usr/bin/env bash
# 用途：构建前后端统一 VitePress 站点。
# 用法：bash scripts/docs-build.sh。
# =========================================================
# docs-build.sh — 构建前后端统一 VitePress 站点
#
# 用法:
#   scripts/docs-build.sh                 # 前后端文档只构建一次
#   BACKEND_DOCS_ROOT=/path/to/docs scripts/docs-build.sh
#
# 注:聚合源目录为构建产物，本地使用 build → preview。
# =========================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/docs-lib.sh
source "$SCRIPT_DIR/docs-lib.sh"
cd "$DOCS_ROOT_DIR"

if [[ $# -ne 0 ]]; then
  echo "ERROR: docs-build.sh 不接受站点参数；请直接运行 npm run docs:build" >&2
  exit 2
fi

NPM_BIN="${NPM:-npm}"
echo "▶ 文档分卷完整性回归"
"$NPM_BIN" run test:docs-publication
echo "▶ docs:prepare(只读汇入前后端文档)"
"$NPM_BIN" run docs:prepare
echo "▶ 构建租户公开使用指南产物（base=/docs/）:$DOCS_DIR"
DOCS_BUILD_SCOPE=public "$DOCS_ROOT_DIR/node_modules/.bin/vitepress" build "$DOCS_DIR"
echo "▶ 构建平台内部文档产物（base=/docs/internal/）:$DOCS_DIR"
DOCS_BUILD_SCOPE=internal "$DOCS_ROOT_DIR/node_modules/.bin/vitepress" build "$DOCS_DIR"
rm -rf "$DOCS_DIR/.vitepress/dist/internal"
mv "$DOCS_DIR/.vitepress/dist-internal" "$DOCS_DIR/.vitepress/dist/internal"
"$NPM_BIN" run docs:size
node "$DOCS_ROOT_DIR/scripts/check-docs-isolation.mjs"
echo "✓ 双产物隔离文档站构建完成"
