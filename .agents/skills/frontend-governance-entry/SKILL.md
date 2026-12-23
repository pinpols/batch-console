---
name: frontend-governance-entry
description: 前端任务总入口：开发、审查、整改、测试、文档、部署或交付前先加载，按任务路由到对应专项 Skill，并统一核对 1–10 长期规范、测试 Harness、门禁与验收边界；明确双仓周期/全域治理走 cross-repo-governance-review，单点专项可直接使用对应专项。
---

# 前端治理总入口

## 定位与边界

- 本 Skill 是 `batch-console` 前端任务的总索引与路由，不复制专项检查清单或规范正文；长期规则读取下方权威原文，执行细节进入对应 `SKILL.md`。
- 明确前后端双仓周期、发布前、事故后或全域治理：先用 `cross-repo-governance-review`（20 域矩阵在配对后端权威 Skill）；本 Skill 不替代双仓总控。
- 单点专项任务（仅 UI、仅 API、仅某页面数据流、仅测试或仅文档）可直接进入对应专项，但仍需遵守本页的长期规范索引与验证边界。
- 仓库 `AGENTS.md`、`docs/README.md`、配对后端 OpenAPI/Controller、CI 与当前代码是最终约束；本 Skill 不扩大授权，不自动授权提交、推送、合并、部署、写数据或清理分支。

## 任务路由

| 任务 | 首选 Skill | 说明 |
|---|---|---|
| 前端代码 Bug、普通变更、跨领域综合质量 | `frontend-quality-review` | 结论按功能缺陷、可用性/可访问性、规范偏差与建议分层；按需组合下列专项 |
| 仅 UI、交互、美观、信息架构、页面/移动适配 | `frontend-ui-ia-review` | 先跑无后端 Harness 再进入实页；具体检查见其常见问题表 |
| 文案、i18n、ARIA、键盘、安全 HTML 与焦点 | `frontend-i18n-accessibility` | 与 UI/页面结构任务组合，不重复另一套检查表 |
| 页面状态、租户切换、分页/游标、轮询、SSE/进度 | `frontend-state-data-flow` | 写入并发、请求作用域、枚举解析与偏好作用域同属该专项 |
| Console API、OpenAPI、认证与权限 payload | `frontend-api-contract` | 以后端 Controller/DTO/权限与 OpenAPI 为权威，生成类型不手改 |
| 租户配置包、Excel/模板、导入向导与测试数据 | `frontend-import-template-governance` | 后端 schema 与真实样例为权威 |
| 架构、规约/可读性、依赖、环境变量、SBOM、治理门禁 | `frontend-engineering-governance` | 静态规则、脚本头/索引与三层防线 |
| 单测、Playwright、视觉基线、可靠性与 CI | `frontend-testing-ci` | 先按风险选最小有效层级，再执行对应 Harness/门禁 |
| Docker、Nginx、运行时配置、PWA、制品与回滚 | `frontend-deploy-runtime` | 构建/发布兼容校验不替代隔离环境演练 |
| README、文档索引、Changelog、发布说明与归档 | `frontend-docs-release-governance` | 文档变更跑 `check:docs` 与 `check:docs-freshness` |
| 分支、提交、PR、连续交付链、合并与清理 | `git-pr-workflow` | 交付授权按具体动作判断，不继承历史授权 |
| 前后端双仓周期/发布前/事故后/全域治理 | `cross-repo-governance-review` | 读取配对后端权威总控并核对双方基线 |

不要为“更全面”机械加载全部 Skill；先选总控/专项，再按风险补必要专项，同一基线证据复用。

## 1–10 长期规范与 Harness 索引

1–10 的完整验收证据见文末日期报告；长期约束统一维护在以下权威原文与专项 Skill，不在此复制正文。

| 编号 | 主题 | 长期规范 / 权威原文 | 专项 Skill | Harness / 门禁 |
|---|---|---|---|---|
| 1 | 响应式布局治理（桌面 R0–R5 / 移动 MR1–MR3） | [responsive-layout-governance](../../../docs/engineering/responsive-layout-governance.md)；[design-tokens](../../../docs/engineering/design-tokens.md) | `frontend-ui-ia-review`、`frontend-testing-ci`、`frontend-engineering-governance` | `check:ui-harness` / `:full`、`check:table-widths`、`check:css-tokens`、`check:ui-antipatterns` |
| 2 | 数据响应式（D0–D5 / MD1–MD5） | [data-reactivity-governance](../../../docs/engineering/data-reactivity-governance.md) | `frontend-state-data-flow`、`frontend-quality-review` | 确定性 Vitest/组件回归；`useTenantRequestScope`、`useCursorList` 等单测；真实双租户待联验 |
| 3 | 公共能力抽取与复用（A0–A5 / AT01–AT06 / MA1–MA7） | [frontend-reuse-governance](../../../docs/engineering/frontend-reuse-governance.md) | `frontend-engineering-governance`、`frontend-ui-ia-review` | `check:architecture`、`check:maintainability`、`src/showcase/showcaseBoundary.test.ts`、`scripts/local/showcase-verify.mjs` |
| 4 | 多树/多 PR 集成与冲突复核 | [git-pr-workflow](../git-pr-workflow/SKILL.md)、[文档治理](../../../docs/engineering/document-governance.md)；[主线落地复核](../../../docs/reports/2026-12-23-worktree-mainline-landing-review.md) | `git-pr-workflow`、`frontend-docs-release-governance`、`frontend-testing-ci` | `preflight:changed`、`verify:governance`、受影响定向验证；不重复合并已集成工作树 |
| 5 | 交互可靠性与双端枚举一致（H02/H13/H08–H10/H15、EX01） | [交互约定](../../../docs/engineering/ui-interaction-conventions.md)：写入并发/互斥与枚举解析 | `frontend-state-data-flow`、`frontend-quality-review`、`frontend-i18n-accessibility` | 组件/单元测试（`ActionContextRisks.test.ts`、`MAlerts`/`MApprovals.context.test.ts` 等）；Mock/真实验收分层 |
| 6 | 业务状态视觉回归基线 | [测试体系 §4.9](../../../docs/testing/README.md)；[视觉基线记录](../../../docs/reports/2026-12-22-visual-regression-baseline.md) | `frontend-testing-ci`、`frontend-ui-ia-review` | `test:e2e:visual`（`playwright.visual.config.cjs`）；禁止自动更新截图 |
| 7 | 无障碍、键盘与减少动态效果 | [交互约定](../../../docs/engineering/ui-interaction-conventions.md)：动效与减少动态效果；[keyboard-shortcuts](../../../docs/engineering/keyboard-shortcuts.md)；[mobile-ui-paradigm](../../../docs/engineering/mobile-ui-paradigm.md) | `frontend-i18n-accessibility`、`frontend-ui-ia-review` | `e2e/accessibility-motion.spec.ts`、`e2e/mobile-accessibility.spec.ts`（含 EX02 正式断言 21/21） |
| 8 | 组件展示与开发入口 | [component-showcase](../../../docs/engineering/component-showcase.md) | `frontend-ui-ia-review`、`frontend-engineering-governance` | `/showcase.html`（仅开发入口）；`showcaseBoundary.test.ts`、`showcase-verify.mjs`；生产构建无展示资源 |
| 9 | 性能可观测性、可靠性与发布兼容 | [frontend-observability §八](../../../docs/engineering/frontend-observability.md)；[测试体系 §4.10](../../../docs/testing/README.md) | `frontend-testing-ci`、`frontend-deploy-runtime`、`frontend-engineering-governance` | `test:e2e:reliability`、`report:task-performance`、`check:release-compat`、`test:release-compat` |
| 10 | 个性化偏好、租户筛选隔离与重置 | [personalization](../../../docs/engineering/personalization.md)；[交互约定](../../../docs/engineering/ui-interaction-conventions.md)：浏览器本地状态与草稿持久化 | `frontend-state-data-flow`、`frontend-engineering-governance` | `e2e/personalization.spec.ts`、`useSavedFilters.test.ts`、`personalization.test.ts`；租户策略/跨端同步待决策 |

> 1–10 的通用 Harness 命令、Mock/真实环境边界与新增 ⑨ 文档新鲜度门禁，统一见 [测试体系 §4.11](../../../docs/testing/README.md) 与 [2026-12-23 沉淀记录](../../../docs/reports/2026-12-23-worktree-governance-norms-sedimentation.md)。

## 验证层级与门禁

- **提交前**：按暂存变更运行 `npm run preflight:changed`；`--all` 合并未提交与未跟踪文件。新增/调整静态规则时同步应拦与应放行正反例。
- **无后端本地门禁**：`npm run verify:local`（覆盖静态检查、单测、构建、发布兼容等）；不能替代真实业务验收。
- **专项 Harness**：`check:ui-harness` / `:full`、`test:e2e:visual`、`test:e2e:reliability`、`e2e/accessibility-motion.spec.ts`、`showcase-verify.mjs`、`e2e/personalization.spec.ts`；均为 Mock/本地确定性证据，不冒充真实后端、真机、PWA 或隔离环境回滚演练。
- **文档治理**：`check:docs`（链接/路径）、`check:docs-freshness`（索引覆盖与状态一致性；反例 `test:docs-freshness`）、`check:go-live-readiness`、`check:changelog`；文档站入口变化再跑 `docs:build`。
- **真实环境**：`bash scripts/local/fe-acceptance.sh` 或获授权的 staging/真机验证；缺少后端、preview、凭据或设备时明确记为未运行/待联验，不写成通过。
- 报告区分 `PASS`、`FAIL`、`SKIP`、报告型结果与未运行，并写明角色、数据来源、语言、主题、视口与基线；截图/断言通过不自动证明真实业务成功。

## 三层防线与维护规则

- 新增或收紧静态规则时同步编码约束（`AGENTS.md`）、检查技能（`.agents/skills/`）与自动化门禁/CI（脚本、`scripts/verify-governance.sh`、`scripts/local/preflight-changed.mjs`、[CI 手册](../../../docs/runbook/ci.md)）；未接入或未运行不计通过。
- 新增、删除或重定位 Skill 时同步 [`AGENTS.md`](../../../AGENTS.md)、[Agent Skill 使用指南](../../../docs/engineering/agent-skills-guide.md)、对应索引与 [`docs/changelog.md`](../../../docs/changelog.md)；Machine-checkable 约束进入门禁并覆盖正反例。
- 长期规范与证据分开：规则/状态更新到 `docs/engineering/` 原文或本索引指向的专项 Skill；一次性审查、验收与阶段证据放 `docs/reports/` / `docs/audits/` 并保留日期与边界，不用日期报告替代长期规范，也不在多个入口复制规则。
- 历史方案/审计/台账明确标注历史属性；索引状态不得与链接文档的完成状态矛盾（`check:docs-freshness`）。

## 交付边界

- 评估/审查默认只读；实施、验证、部署、环境写入、数据清理、压测、故障注入、提交/推送/建 PR/合并/删分支均按用户对具体动作的授权判断。
- 证据不足时保留现状与失败记录，不通过删断言、放宽阈值、自动更新截图、扩大基线或隐藏风险换取绿色。
