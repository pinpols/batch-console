# 工作树治理规范与 Skill 沉淀记录（1–10）

2026-12-23 · 基线 `origin/main` `87a30d507`（#539，已含 #535–#538 的 1–10 集成与主线落地复核）。本文记录两批工作：把 1–10 工作树形成的长期约束回填到规范文档与 Agent Skill；修正历史/过时设计、UI、交互文档并新增文档新鲜度门禁与 1–10 测试 Harness 文档地图。**不修改业务代码、UI 或交互。**

## 1. 沉淀范围与映射

1–10 的原始方案、日期报告继续作为证据与回退依据；本轮把仍适用的长期规则收口到 `docs/engineering/` 原文、`.agents/skills/`、`AGENTS.md` 与 `docs/changelog.md`，避免规则只留在带日期报告中。

| 编号 | 工作树主题 | 证据入口 | 长期规范落点 | Skill 落点 |
| --- | --- | --- | --- | --- |
| 1 | 桌面响应式 R0–R5 / 移动 MR1–MR3 | [响应式落地记录](2026-12-21-desktop-responsive-implementation.md)、[R5 矩阵](2026-12-21-desktop-responsive-acceptance-matrix.md)、[移动验证](2026-12-22-mobile-responsive-verification.md) | [responsive-layout-governance](../engineering/responsive-layout-governance.md) 新增「长期规范摘要」：红线、公共层归属、`.fit-dashboard` 缩放下限（0.85/11px/24px）、列宽与横滚、一屏边界、验证入口 | `frontend-ui-ia-review`、`frontend-testing-ci`、`frontend-engineering-governance` |
| 2 | 数据响应式 D0–D5 / MD1–MD5 | [数据响应式方案](../engineering/data-reactivity-governance.md)、[执行记录](2026-12-22-data-reactivity-execution.md) | [data-reactivity-governance](../engineering/data-reactivity-governance.md) 新增「长期共享入口与规则」：单一加载入口、读写保护边界、游标快照、缓存/SSE、KeepAlive 与移动端 | `frontend-state-data-flow`、`frontend-quality-review` |
| 3 | 公共能力抽取 A0–A5 / AT01–AT06 / MA1–MA7 | [公共能力抽取方案](../engineering/frontend-reuse-governance.md)、[实施记录](2026-12-22-frontend-reuse-governance.md) | [frontend-reuse-governance](../engineering/frontend-reuse-governance.md) 新增「长期复用边界」：先查后用、等价才抽、基础控件与原子样式、验收与回退、样例守卫 | `frontend-engineering-governance`、`frontend-ui-ia-review` |
| 4 | 三树/多树集成与冲突复核 | [三树复核](2026-12-22-three-worktree-review.md)、[主线落地复核](2026-12-23-worktree-mainline-landing-review.md) | 无独立长期规则；按各专项原文 + `git-pr-workflow`、文档治理规则执行 | `git-pr-workflow`、`frontend-docs-release-governance` |
| 5 | 交互可靠性 H02/H13/H08–H10/H15、EX01 | [交互可靠性记录](2026-12-22-interaction-reliability-execution.md)、[集成复核](2026-12-22-ux-worktrees-567-integration.md) | [ui-interaction-conventions](../engineering/ui-interaction-conventions.md) 新增「写入并发、互斥与结果确认」「枚举、状态与文案解析」：按目标加锁、单笔/批量互斥、提交前复核、快照提交与 `finally` 释放、未知结果不重放；枚举解析顺序 | `frontend-state-data-flow`、`frontend-quality-review`、`frontend-i18n-accessibility` |
| 6 | 视觉回归基线、详情返回路径 | [视觉基线记录](2026-12-22-visual-regression-baseline.md)、[集成复核](2026-12-22-ux-worktrees-567-integration.md) | 视觉基线细则见[测试体系](../testing/README.md) §4.9 与交互状态约定；本轮在 `frontend-testing-ci` 明确固定状态清单、禁止自动更新、缺样本/入口失效区分与空 `storageState` | `frontend-testing-ci`、`frontend-ui-ia-review` |
| 7 | 无障碍与减少动态效果 | [无障碍与动效记录](2026-12-22-accessibility-motion.md) | [ui-interaction-conventions](../engineering/ui-interaction-conventions.md) 新增「动效与减少动态效果」；EX02 保留为待决策例外，不改生产样式 | `frontend-i18n-accessibility`、`frontend-ui-ia-review`、`frontend-testing-ci` |
| 8 | 组件展示与调试入口 | [组件展示方案](../engineering/component-showcase.md)、[实现记录](2026-12-22-component-showcase.md) | [component-showcase](../engineering/component-showcase.md) 新增「长期隔离与维护约束」：仅开发入口、复用真实控件/Token、数据与存储隔离、样例与负例守卫、交接边界 | `frontend-ui-ia-review`、`frontend-engineering-governance` |
| 9 | 性能可观测性与可靠性、发布兼容 | [可观测性方案](../engineering/frontend-observability.md) §八、[执行记录](2026-12-22-performance-observability-execution.md) | [frontend-observability](../engineering/frontend-observability.md) 新增「长期采集与回归约束」：固定字段白名单、采样/隐私/非阻塞、阶段路由绑定、报告校验、可靠性边界与三层门禁对齐 | `frontend-testing-ci`、`frontend-deploy-runtime`、`frontend-engineering-governance` |
| 10 | 个性化偏好、租户筛选隔离与重置 | [个性化方案](../engineering/personalization.md)、[执行记录](2026-12-22-personalization.md) | [personalization](../engineering/personalization.md) 新增「长期规则」；[ui-interaction-conventions](../engineering/ui-interaction-conventions.md)「浏览器本地状态与草稿持久化」已有原文由 #538 更新 | `frontend-state-data-flow`、`frontend-engineering-governance` |

## 2. 高频红线与 Skill 同步

- `AGENTS.md`「不可违约约束」新增并发写与读保护、枚举解析、长期规范与视觉红线；「测试边界」新增视觉基线禁止自动更新与 `quarantine` 隔离声明。
- `frontend-state-data-flow` 增补请求作用域、游标快照、缓存/SSE/KeepAlive、写入互斥、枚举解析与偏好作用域。
- `frontend-quality-review` 增补并发写、租户作用域、枚举解析与视觉证据复核维度。
- `frontend-ui-ia-review` 增补长期规范入口、视觉/响应式红线、状态/动效覆盖、`check:table-widths` 与展示页入口。
- `frontend-testing-ci` 增补固定业务状态视觉基线、禁止自动更新、独立用例空 `storageState`/`serviceWorkers: 'block'`、`quarantine` 规则。
- `frontend-i18n-accessibility` 增补枚举解析顺序与 `prefers-reduced-motion` 降级（含 EX02 待决策边界）。
- `frontend-engineering-governance` 增补长期规范路由、三层防线、红线与复用边界、样例守卫。
- `frontend-docs-release-governance` 增补治理成果回填与三层对齐检查。

## 3. 明确保留的未决策与未验边界

- **EX02**：侧栏状态点在 `prefers-reduced-motion: reduce` 下仍运行 `sidebar-status-pulse`，6 项 `test.fixme` 继续隔离；规范已写明目标行为与待决策状态，未经用户明确确认不改生产样式。
- **D08**：后端 `trendWindow(7)` 为 7 个业务日、`rollingWindow(7)` 为 8 个业务日，页面口径待业务方确认；本轮未改接口或展示。
- **⑩ 后续**：租户策略下发、用户偏好服务端同步与多标签页实时同步未实施，需配对后端契约与产品确认。
- **真实环境**：本轮仅文档与 Skill 变更；真实后端联调、四角色双租户、真机/PWA、弱网长稳、目标 Staging 与隔离环境升级/回滚演练仍未验收，相关证据只能由目标环境补齐。
- **不属于规范条款**：本轮未新增或收紧静态门禁，不涉及 CI 阻断变更；`check:*` 结果仅证明文档结构与链接可解析。

## 4. 验证记录

- `npm run check:docs`：通过（文档链接、索引与绝对路径检查）。
- `npm run check:docs-freshness`：通过（检查 4 个索引文件、145 条文档链接及工程/报告/审计索引覆盖）。
- `npm run test:docs-freshness`：通过（6 项正反例）。
- `npm run check:comments`、`npm run check:test-fixture-sources`（786 个测试文件）、`npm run check:workflows`（20 项）、`git diff --check`：通过。
- 说明：本轮新增 `package.json` 脚本并同步根 `CHANGELOG.md`；`npm run check:changelog` 的本地工作区结果仍受既有未提交源码改动影响，相关条目随对应 PR 处理。规范与 Skill 口径变化记录在 [`docs/changelog.md`](../changelog.md)。
- 本轮未运行 `verify:local`、`test:e2e:visual` 或真实环境验收：变更不涉及业务代码、e2e 测试实现或真实环境。

## 5. 过时文档清理与文档新鲜度门禁

### 过时文档修正

- `docs/engineering/README.md`：响应式治理与产品 IA 整改状态改为与正文一致；补充数据响应式、键盘快捷键、时刻表视觉重设计、UI 密度方案入口；阶段方案表按在途/已落地更新状态。
- `docs/README.md`、`docs/engineering/keyboard-shortcuts.md`、`console-visual-redesign-timetable-2026-11-03.md`、`drawer-ux-and-visual-plan-2026-11-29.md`、`engineering-maturity-roadmap.md`：修正“第一期实施中”“待实施”“规划待实施”等过期描述；补充 `JobInstanceDetail` 页面级快捷键（`R/L/S/Esc`）登记；标记历史决策段；更新工程成熟度“当前口径”与文档检查说明。
- 历史审计/台账：`docs/audits/ui-ux/frontend-interface-review-2026-11-01/README.md` 阶段标题标注历史说明；`keyboard-review-2026-12-20.md` 标注后续自动化验证承接；`frontend-ui-acceptance-2026-11-02.md` 增补历史说明并在 `docs/README.md` 标注“历史验收记录”；`docs/audits/ui-ux/README.md` 补齐 3 份遗漏审计与 `small-screen-review-2026-12-21`，`docs/reports/README.md` 补齐 `local-delivery-tracking-2026-12-07.md`。

### 文档新鲜度门禁

- 新增 `scripts/check-docs-freshness.mjs`、`scripts/lib/docs-freshness.mjs` 与正反例 `scripts/tests/docs-freshness.test.mjs`：
  - 检查 `docs/engineering/*.md`、`docs/reports/*.md` 与 `docs/audits/ui-ux` 顶层文件/目录是否登记到对应索引；
  - 检查索引链接行处于“待实施/实施中/进行中/未实施/规划待实施/待启动”而链接文档包含“已实施/已落地/已完成/已合入/全部实施”等完成状态时失败（带“待复验/待联验/待验证/剩余/部分/历史”等限定不误报）；
  - 只消费 `git ls-files --cached` 的 tracked 文档，本地未跟踪草稿不进入检查分母。
- 接线：`package.json` 新增 `check:docs-freshness` / `test:docs-freshness`；`scripts/local/preflight-changed.mjs` 在文档或检查脚本变更时运行；`scripts/verify-governance.sh` 与 Full CI 执行门禁及正反例；`.github/workflows/pr-gate.yml` 纯文档路径执行 `check:docs-freshness`；同步 `docs/runbook/ci.md`、`scripts/README.md`、`docs/engineering/script-skill-routing.md`、`document-governance.md`、`convention-drift-review.md`、`engineering-maturity-roadmap.md` 与相关 Skill / `AGENTS.md`。

## 6. 1–10 测试 Harness 与文档 Skill 同步

- `docs/testing/README.md` 新增 §4.11「文档新鲜度与 1–10 测试 Harness 地图」与 `check:docs-freshness` / `test:docs-freshness` 命令入口，列明 §4.9 视觉基线、§4.10 可靠性与 `check:ui-harness`、showcase、personalization、accessibility-motion 等专职 Harness 的命令、证据与 Mock/真实环境边界。
- `frontend-testing-ci` Skill 补文档新鲜度检查与 Harness 地图入口；`frontend-docs-release-governance` Skill 补索引状态规则与 `check:docs-freshness`；`frontend-engineering-governance` Skill 补文档新鲜度门禁；`AGENTS.md` 增补索引/状态新鲜度约束。
- 新增总入口 Skill [frontend-governance-entry](../../.agents/skills/frontend-governance-entry/SKILL.md)：统一索引 1–10 长期规范、任务路由、测试 Harness 与门禁/验收边界，按任务分发专项 Skill；同步 `AGENTS.md`、[Agent Skill 使用指南](../engineering/agent-skills-guide.md)、[脚本与 Skill 路由](../engineering/script-skill-routing.md) 与 `cross-repo-governance-review` 前端职责入口。
- 本轮未改动 `e2e/**` 测试实现、Harness 夹具或截图基线；1–10 已落地的 Harness 通过文档与 Skill 对齐登记，真实环境/真机边界保持不变。
