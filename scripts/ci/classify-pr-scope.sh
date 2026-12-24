#!/usr/bin/env bash
# 用途：判定 PR 变更范围与按需门禁路由，供 PR 门禁与 Full CI 复用。
# 用法：由 workflow 调用；读取 EVENT_NAME/BASE_SHA/HEAD_SHA，向 $GITHUB_OUTPUT 写入路由布尔值。
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
exec node "${SCRIPT_DIR}/classify-pr-scope.mjs"
