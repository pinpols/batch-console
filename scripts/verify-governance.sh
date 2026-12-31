#!/usr/bin/env bash
# 用途：本地治理门禁总入口。
# 用法：bash scripts/verify-governance.sh。
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel 2>/dev/null)"
cd "$ROOT"
# shellcheck source=lib/gate-result.sh
source "$ROOT/scripts/lib/gate-result.sh"
export BATCH_GATE_GROUP=governance

owns_collection=0
if [[ "${BATCH_GATE_COLLECT:-0}" != "1" ]]; then
  export BATCH_GATE_COLLECT=1
  export BATCH_GATE_FAILURE_FILE="${TMPDIR:-/tmp}/batch-console-governance-$$.tsv"
  gate_reset_collected
  trap 'rm -f "$BATCH_GATE_FAILURE_FILE"' EXIT
  owns_collection=1
fi

gate_run FE_ENCODING "UTF-8 编码" npm run check:encoding
gate_run FE_COMMENTS "中文解释性注释" npm run check:comments
gate_run FE_ARCHITECTURE "架构边界" npm run check:architecture
gate_run FE_ENV "环境变量治理" npm run check:env
gate_run FE_CONTAINER_GOVERNANCE "容器镜像与 Compose 标签治理" npm run check:container
gate_run FE_MAINTAINABILITY "可维护性" npm run check:maintainability
gate_run FE_READABILITY_CALLS "调用现场深层嵌套" npm run check:readability-calls
gate_run FE_BASELINE_EXPANSION "治理基线扩张审批" npm run check:baseline-expansion
BATCH_GATE_GROUP=testing gate_run FE_TEST_FIXTURE_SOURCES "测试 fixture 事实来源" npm run check:test-fixture-sources
gate_run FE_UI_COMPLEXITY "UI 复杂度预算" npm run check:ui-complexity
gate_run FE_CSS_TOKENS "CSS 设计 Token 与深色作用域" npm run check:css-tokens
gate_run FE_UI_ANTIPATTERNS "桌面与移动 UI 交互反模式" npm run check:ui-antipatterns
gate_run FE_TABLE_WIDTHS "表格列宽预算" npm run check:table-widths
gate_run FE_WORKFLOWS "Workflow 治理" npm run check:workflows
gate_run FE_CI_GATE_PARITY "PR 与 Full Gate 覆盖差异治理" npm run check:ci-parity
gate_run FE_SHELL "Shell 治理" npm run check:shell
gate_run FE_SHELL_PORTABILITY "Shell 跨平台兼容性" npm run check:shell:portability
gate_run FE_SCRIPT_METADATA "脚本头、索引与语言白名单" npm run check:script:metadata
BATCH_GATE_GROUP=testing gate_run FE_TEST_QUARANTINE "测试隔离治理" npm run check:test:quarantine
BATCH_GATE_GROUP=testing gate_run FE_PERFORMANCE_UNIT "任务性能与可靠性定向单测" npm run test:performance:unit
# 自动发现全部 scripts/tests/*.test.mjs（仅排除依赖真实 Docker 的 nginx-routing.test.mjs），防止新增门禁单测漏跑
BATCH_GATE_GROUP=testing gate_run FE_SCRIPT_TESTS "治理与 CI 脚本全量自测（自动发现 scripts/tests/*.test.mjs）" bash -c 'files=(); for f in scripts/tests/*.test.mjs; do [[ "$f" == "scripts/tests/nginx-routing.test.mjs" ]] && continue; files+=("$f"); done; node --test "${files[@]}"'
gate_run FE_DOCS "文档治理" npm run check:docs
gate_run FE_DOCS_FRESHNESS "文档索引与状态新鲜度" npm run check:docs-freshness
gate_run FE_GO_LIVE_READINESS "上线准入文档治理" npm run check:go-live-readiness
gate_run FE_COMPLIANCE "SBOM 与许可证" npm run compliance:check
gate_run FE_CHANGELOG "Changelog 同步" npm run check:changelog

if ((owns_collection == 1)); then
  gate_assert_collected
fi
