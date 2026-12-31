# 前端脚本索引

脚本必须带 `# 用途：` 与 `# 用法：` 头注释，并由 [check-script-metadata.mjs](check-script-metadata.mjs) 校验本索引与文件一致。

## 门禁与治理

| 脚本                                              | 用途                                               |
| ------------------------------------------------- | -------------------------------------------------- |
| `scripts/check-api-drift.sh`                      | 检查后端 OpenAPI 与前端生成类型是否漂移。          |
| `scripts/check-shell-scripts.sh`                  | 校验 Shell 语法与 ShellCheck 告警。                |
| `scripts/check-shell-portability.mjs`             | 检查 Shell 在 Linux 与 macOS Bash 3.2 下的兼容性。 |
| `scripts/check-script-metadata.mjs`               | 检查脚本头注释与本索引。                           |
| `scripts/check-diff-coverage.mjs`                 | 校验变更新增行的覆盖率门槛。                       |
| `scripts/check-test-quarantine.mjs`               | 阻止静默跳过并要求隔离声明。                       |
| `scripts/check-flaky-results.mjs`                 | 校验 flaky 用例的责任人与到期日。                  |
| `scripts/check-version-alignment.sh`              | 校验前后端运行时版本对齐。                         |
| `scripts/check-container-governance.mjs`          | 校验 Dockerfile OCI 标签、镜像构建透传与 Compose 容器标签规范。 |
| `scripts/check-release-compatibility.mjs`         | 校验构建制品、Service Worker、缓存策略与回滚目标。 |
| `scripts/check-docs-freshness.mjs`                | 检查文档索引覆盖与索引状态描述是否过时。           |
| `scripts/ci.sh`                                   | 本地无后端静态门禁总入口。                         |
| `scripts/ci/check-backend-validation-coverage.sh` | 校验后端验证覆盖证据。                             |
| `scripts/ci/nightly-sim-gate.mjs`                 | 按北京时间调度档关联 nightly 镜像与后端 sim。      |
| `scripts/ci/resolve-backend-openapi.sh`           | 解析配对后端 OpenAPI 契约来源，支持显式配对固定 SHA 与缺失 fail-closed 阻断。 |
| `scripts/ci/check-main-full-gate-health.mjs`      | 检查前端 main 分支 Full CI 漏触发、红灯升级与自动合并止损判定。 |
| `scripts/check-ci-gate-parity.mjs`                | 校验前端 PR Gate 与 Full CI Gate 覆盖差异矩阵与 Ruleset 必需检查名称一致。 |
| `scripts/ci/balance-vitest-shards.mjs`            | 分析 Vitest 分片耗时、P95 预算并基于 LPT 生成均衡分片建议。 |
| `scripts/ci/run-gate.sh`                          | 按分组与模式执行门禁并传播结果。                   |
| `scripts/ci/gitleaks-scan.sh`                     | 在可解析的提交范围内运行 gitleaks。                |
| `scripts/ci/classify-pr-scope.sh`                 | 判定 PR 变更范围与按需门禁路由的 Shell 入口，供 PR 与 Full CI 共用。 |
| `scripts/ci/classify-pr-scope.mjs`                | 按文件路径细粒度分类 PR 变更域并输出按需门禁路由（fail-closed）。 |
| `scripts/ci/classify-pr-labels.mjs`               | 计算 PR 体积（`size/*`）与影响域（`area/*`）标签。 |
| `scripts/ci/check-pr-title.mjs`                   | 校验 PR 标题符合 Conventional Commits 规范。       |
| `scripts/ci/merge-vitest-shards.mjs`              | 合并多片 Vitest 报告与覆盖率并校验全局覆盖率阈值。 |
| `scripts/changelog-assemble.mjs`                  | 将 `changelog.d/*.md` 碎片汇总写入 `CHANGELOG.md`。 |
| `scripts/ci/test-gate-result-collection.sh`       | 门禁结果与聚合模式自测。                           |
| `scripts/ci/smoke-docker-image.sh`                | 前端 Docker 镜像非 root、只读 rootfs、响应头、缓存与缺参 fail-closed 运行态冒烟门禁。 |
| `scripts/verify-governance.sh`                    | 本地治理门禁总入口。                               |

## 开发与文档

| 脚本                    | 用途                                   |
| ----------------------- | -------------------------------------- |
| `scripts/dev-server.sh` | 启动前端开发服务器。                   |
| `scripts/dev-stack.sh`  | 构建文档后由 SPA 同进程提供 `/docs/`。 |
| `scripts/docs-build.sh` | 构建前后端统一 VitePress 站点。        |
| `scripts/docs-lib.sh`   | 统一文档站路径与端口清理。             |
| `scripts/docs-serve.sh` | 启动统一文档站。                       |
| `scripts/kill-fe.sh`    | 终止前端 dev 服务。                    |

## 测试与验收

| 脚本                             | 用途                          |
| -------------------------------- | ----------------------------- |
| `scripts/gen-api-types.sh`       | 从后端 OpenAPI 生成前端类型。 |
| `scripts/local/fe-acceptance.sh` | 前端全链路验收。              |
| `scripts/local/health-check.sh`  | 前端基建健康检查。            |
| `scripts/local/pr-preflight-sync.mjs` | 提 PR 前扫描本仓开放 PR 文件重叠与配对后端契约 PR 冲突预警。 |
| `scripts/local/clean-local-artifacts.mjs` | 安全预览与清理前端（及可选配对后端）未跟踪的测试/缓存/日志残留目录。 |
| `scripts/local/showcase-verify.mjs` | 组件展示页交互/样式探针/隔离/截图验证。 |
| `scripts/local/seed-ui-2page-fixture.sh` | 幂等灌入或清理专用 UI 双页满载验收租户 `ui_audit_2p`。 |
| `scripts/test-e2e.sh`            | 运行 Playwright E2E。         |
| `scripts/test-unit.sh`           | 运行 Vitest 单测。            |
| `scripts/report-task-performance.mjs` | 汇总任务性能分布与基线对照。 |
| `scripts/ci/smoke-docker-image.sh` | 前端 Docker 镜像真实运行态冒烟门禁（只读根文件系统、`uid=10001`、响应头、缓存红线、`404` 语义与缺参 fail-closed）。 |

## 公共库

| 脚本                         | 用途                             |
| ---------------------------- | -------------------------------- |
| `scripts/lib/gate-result.sh` | 门禁状态、分组与结果格式公共库。 |
