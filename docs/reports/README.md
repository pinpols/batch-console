# 阶段报告索引

本目录保存一次性审查、实施记录和验收快照。数字和结论只适用于报告日期对应的提交、数据与环境；当前事实以源代码、自动化门禁和现行工程/运行手册为准。

## 2027-01

- [10WH 运行时性能榜单](2027-01-01-10wh.md) — 2027-01-01 阶段记录，含离线构图、时间显示与断连复测。

## 2026-12

- [前端 #616、#617 与暂存改动审查](2026-12-31-console-616-review.md) — 2026-12-31 阶段记录，含增量覆盖率、交互竞态和时间转换。

- [前端 1–10 长期工程规范与八项核心原则深度审查](2026-12-29-frontend-10-standards-8-principles-review.md) — 2026-12-29 只读深度审查阶段记录，逐项评估 1–10 长期规范与八项核心原则，定位 5 项 P1、6 项 P2、3 项 P3 及四批收口顺序。

- [双仓七个 PR 合入复核](2026-12-29-paired-pr-review.md) — 2026-12-29 阶段记录，含作业版本、迁移回退、租户切换和主干验证。

- [文件上传与 PR 门禁复核](2026-12-26-code-engineering-review.md) — 2026-12-26 阶段记录，含续传绑定、暂停时机、缓存输入与测试路由。

- [上线前四视角（开发 / 运维 / 用户 / 运营）前端深度体验与缺口审查](2026-12-24-four-persona-pre-launch-review.md) — 从运维排障、业务用户、运营报表与前端工程四个视角盘点体验断层、信息架构重叠、500条导出截断、跨租户视角缺失及10个濒临1200行红线的核心文件（只读审查与排期建议，未授权实施）。
- [上线前全业务场景真实联测与问题分诊记录](2026-12-24-pre-launch-real-e2e-verification.md) — 本机全套真实运行栈（5173+18080+5类Worker+PG/Kafka/Valkey/MinIO）下的上线前构建、冒烟（74/74）、真实使用审计（25/25页）、核心旅程（9/9）、手工上传/DAG分支/导出映射/整轮审批重放与中断恢复（5.4m PASS）全闭环实测、根因分诊与预发补跑清单（阶段记录）。
- [1–10 治理与 FE-UX09 真实后端完整复核记录](2026-12-23-real-backend-governance-verification.md) — 本机真实后端（18080+PG）下的 R5 119/119 入口矩阵、同日时间线零遮挡、A4/A5（78/78+3/3）、双端双租户 `ta`↔`tb`、EX01 80 组/379 项全集枚举、四角色隔离及 P-02/P-06 实测证据。
- [本地待验证、待决策与后端依赖清单](2026-12-23-pending-verification-decisions-backend.md) — 按“本地可验未跑 / 待决策 / 后端与目标环境依赖”盘点优先级、验证命令、负责维度与验收边界（阶段记录，不代表新增验证通过）。
- [工作树治理规范与 Skill 沉淀记录（1–10）](2026-12-23-worktree-governance-norms-sedimentation.md) — 把 1–10 的长期规则回填到 `docs/engineering/` 原文、Agent Skill 与 `AGENTS.md`：并发写与枚举解析、动效降级、响应式红线、数据响应式规则、复用边界、视觉基线、展示页隔离、性能采集与个性化作用域；保留 EX02/D08 等待决策项。
- [工作树改动主线落地复核（1–10）](2026-12-23-worktree-mainline-landing-review.md) — 1–10 各工作树相对 `origin/main` `a89af54a3`（#538）的落地核对：十棵树内容均已按 #535–#538 合入主线、源树残留/冲突逐项判定、主线门禁结果及真实后端与待决策边界。
- [本地前后端交付跟踪（历史）](local-delivery-tracking-2026-12-07.md) — 2026-12-07 本地未提交内容转 PR 的交付记录与当时验证状态（历史快照，不代表当前待办）。
- [移动端响应式布局整改与联验](2026-12-22-mobile-responsive-verification.md) — MR1 全量路由/权限/离线巡检修正、MR2 壳层多视口与横滑/弹层/横幅复核、MR3 Chromium 等效模拟联验与前后截图边界证据；真机项与 320px Outbox 焦点可见性例外单列。
- [企业运维控制台前端体验对标与差距复核](2026-12-22-frontend-experience-benchmark.md) — 双端 UI、动效、交互、任务链路、组件与质量验证缺口；保留审查时点证据与未验边界。
- [个性化定制与前端全局联合验收执行记录](2026-12-22-personalization.md) — ⑩ 偏好作用域、租户筛选旧格式迁移与重置、账户页双端入口；⑤–⑩ 联合验收结果与未验边界。
- [⑧⑨ 组件展示与性能可观测性工作树集成复核](2026-12-22-ux-worktrees-89-integration.md) — ⑧⑨ 合入 #536 基线的提交归属、复核修复、展示页与可靠性验证结果、未验边界及待决策项。
- [性能、长稳与可观测性执行记录](2026-12-22-performance-observability-execution.md) — 任务性能采集与报告、D08 口径复核、确定性资源释放/SSE 重连、网络/资源故障注入、发布兼容与回滚制品脚本及门禁接入；记录本地验证边界与待联验项。
- [交互可靠性与体验一致性整改记录](2026-12-22-interaction-reliability-execution.md) — H02/H13 并发保护补齐，H08–H10/H15 验收回归，EX01 双端审批枚举解析一致；D08 七日口径待业务确认并交⑨复核；含验证边界。
- [交互可靠性、视觉基线与无障碍动效工作树集成复核](2026-12-22-ux-worktrees-567-integration.md) — ⑤⑥⑦ 合入 `a5344ea16` 的提交归属、复核修复、门禁与本地验证结果、待决策与联验边界。
- [业务状态视觉回归基线与详情返回路径补验](2026-12-22-visual-regression-baseline.md) — FE-UX01/EX03 固定状态截图基线、#531 四个详情返回用例的固定样本与缺样本/入口失效区分、差异复核与更新边界。
- [无障碍与动效（⑦）复核与独立验证记录](2026-12-22-accessibility-motion.md) — EX02 现状复现与候选方案（未实施）、FE-UX03/FE-UX06 与 K02/K04/K05 独立断言及前后计算样式证据。
- [组件展示与调试实现与验证记录](2026-12-22-component-showcase.md) — ⑧ 独立开发入口、AT01–AT06 盘点与样例、⑥同标识业务组合、⑦键盘/动效验证、⑨生产包隔离与负例阻断。
- [三个治理工作树合并前复核](2026-12-22-three-worktree-review.md) — 集成取舍、异常场景及本地验证边界。
- [全局数据响应式治理执行记录](2026-12-22-data-reactivity-execution.md) — FE-DATA-01/02 整改、公共层抽取、D3/D4 迁移与保留原因、本地复验证据与待联验项。
- [桌面数据响应式审查](2026-12-21-desktop-data-flow-review.md) — 全站列表请求、租户切换与分页问题清单及 D0 接入基线。
- [桌面响应式治理落地记录](2026-12-21-desktop-responsive-implementation.md) — R0–R5 实施：Harness 不变量与夹具、日期筛选/原子预览/操作审计修复、R2 壳层收紧、RowActions/COL_WIDTH/ProTable 公共能力、FitDashboard 与浮层边界；记录验证边界。
- [R5 全站入口复核矩阵](2026-12-21-desktop-responsive-acceptance-matrix.md) — 119 个入口逐项标注 Mock 全量巡检、R4 矩阵、真实后端与宽表例外状态。
- [前端公共能力抽取治理实施与验证记录](2026-12-22-frontend-reuse-governance.md) — A0–A3、手机端 MA1–MA7 及 A5 基础控件与原子样式（AT01–AT06）的抽取/保留项、双端样本、截图与事件等价验证。
- [基础控件和样式复用粒度复核](2026-12-22-control-style-reuse.md) — 六类基础控件与样式的公共定义、双端调用和局部覆盖；保留审查时点证据，已由 A5 实施与验证记录承接。
- [桌面响应式治理方案复核](2026-12-21-responsive-plan-review.md) — 静态核对方案基线、Token 公式、公共组件与验收口径，记录 P1/P2 待修订项。
- [前端隐蔽缺陷复核](2026-12-20-hidden-bug-review.md) — 两轮定向审查及 2026-12-21 合入后复核，含 #516–525 检查结果与隐蔽缺陷复现证据。
- [日期时间、业务编码与字符编码复核](2026-12-20-datetime-code-review.md) — 跨时区筛选、审计导出、移动编码搜索及共享工具复用。
- [前端表单 UI 审查与 P1/P2 治理记录](2026-12-18-frontend-form-ui-audit.md) — 全仓 74 个非行内桌面表单与移动端原生表单审查与 P1/P2 修复：修复 `FormSection` 末尾开关误占整行与折叠头横向溢出、升级 3 处 `md + 3列` 抽屉至 `lg`、`BatchDayReplay` 区间提交表单迁入 `FormDrawer` 并拉满日期范围选择器、补齐整页顶置表单静态报错防遮挡与 `FormDialog`/`FormSection` 统一外壳。
- [前端字体版权与合规审查报告](2026-12-18-frontend-font-compliance-audit.md) — 基于 `batch-console@92f3e8891` 的只读审查：核实打包产物仅含 `Barlow` 与 `IBM Plex Mono`（均为 SIL OFL-1.1）、零外部 CDN 与零含字图标；标出 `Microsoft YaHei` 等显式系统字体名合规敏感点与手写 `font-family` 收口建议。
- [AI 助手前后端设计与实现审查](2026-12-12-ai-design-review.md) — 基于 `batch-console@9f7651236` 与 `batch-platform@80d2a92d6` 的只读审查：推荐卡/技能/拦截词配置分散、并行实现死代码、附件误杀、对象引用契约分层与分享审计缺口；给出配置分层和整改优先级。
- [前端代码规约全量审查](2026-12-11-frontend-convention-audit.md) — 基于 origin/main 8ff9e85fc 的只读审查：数据结构与类型事实、状态规则重复、路由/权限/路径常量、大文件与类型逃逸；门禁全绿，建议分批整改。
- [开发环境：本地业务场景与测试用户浏览器记录](2026-12-06-local-business-role-acceptance.md) — 本机联调，不是生产上线验收。租户用户、租户管理员和审计员的登录、菜单、作业与文件列表；接口矩阵在配对后端同日验证记录。

## 2026-11

- [原子节点参数预设 G07 本地复验](2026-11-29-atomic-config-validation.md) — 真实认证浏览器、Shell 列表和 HTTP 映射、内联凭据拒绝、PostgreSQL 回读和精确清理，以及维护冻结组件回归。

## 2026-10

配置复制、作业包及向导的校验、权限、选项、提交和旧响应处置见[前后端Bug审查与验证汇总](https://github.com/pinpols/batch-platform/blob/main/docs/review/frontend-backend-bug-review-2026-10-27.md#frontend-review-record)，保留首红、维护只读反例、配对后端数据完整性与剩余边界；同日续记静态制品错误状态及真实Nginx HTTP回归。

前后端Skill界面元数据及按需参考整理见[2026-10-26复核记录](2026-10-26-skill-metadata-and-references.md)，覆盖现行入口、原方法保留与调用策略边界。

本轮前端代码 Bug、异步竞争和错误操作目标的修复与回归见[2026-10-26 Bug 治理记录](2026-10-26-frontend-bug-remediation.md)，与后端审查和运行验证互链；规约门禁不计入 Bug 成果。

统一站点超长证据分卷、预算与真实导航见[2026-10-26 发布复验](2026-10-26-document-publication-size.md)，保留原始失败、完整性证据和生产未验边界。

真实 IMPORT 对象、阶段推送及进程中断恢复见 [2026-10-26 联调报告](./2026-10-26-import-worker-pipeline-progress.md)，包含业务行、跨租户对象唯一性与清理证据。

PROCESS双库WAP、阶段推送和COMMIT中断恢复见[2026-10-26记录](./2026-10-26-process-worker-pipeline-progress.md)，真实600条业务记录、旧新尝试、页面计数及51项零残留均通过；代表插件范围不外推其他渠道。

DISPATCH真实字节传输、未知结果阻断与核实后的审批恢复见[2026-10-26记录](./2026-10-26-dispatch-worker-pipeline-progress.md)，真实8 MiB传输中断、核实审批恢复及77项零残留通过；同时补齐死信重放的ADMIN权限与确认后范围守卫。

Workflow 实际双作业并行、条件／失败分支、失败节点及整轮审批重放与真实EXPORT中断恢复见 [2026-10-26 联调报告](./2026-10-26-workflow-failed-node-replay.md)，区分源运行、新目标运行与真实 Worker 执行结果。

| 文档                                                                               | 主题                                                                                                           |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| [批次日治理真实联调](./2026-10-25-batch-day-governance.md)                         | 六种治理动作、补扫控制、四角色与丢响应/刷新原键恢复                                                            |
| [Atomic 已保存配置真实联调](./2026-10-26-atomic-saved-config.md)                   | Atomic 参数预设的页面保存/复用、持久化读回和角色权限                                                           |
| [OIDC 身份绑定真实联调](./2026-10-26-oidc-identity-bindings.md)                    | 单租户身份绑定/解绑、冲突、角色、审计和租户隔离                                                                |
| [取证导出真实联调](./2026-10-26-forensic-export.md)                                | 真实认证导出、ZIP/Manifest/SHA-256核对、权限边界与精确清理                                                     |
| [Worker认领任务诊断真实联调](./2026-10-26-worker-claimed-task-diagnostics.md)      | 认领任务白名单摘要、租户隔离、平台诊断角色及真实Worker页面                                                     |
| [人工文件上传真实联调](./2026-10-26-manual-file-upload.md)                         | MinIO内容上传、文件组/业务日/模板绑定、确认后触发唯一Workflow、审计与角色权限                                 |
| [Workflow历史版本真实联调](./2026-10-26-workflow-definition-versions.md)           | v1–v4持久快照、所选版本比较、租户隔离与迟到响应丢弃                                                            |
| [持久等待真实联调](./2026-10-26-persistent-waits.md)                               | PostgreSQL等待记录、Console安全投影、调度快照页、四角色与租户隔离                                              |
| [调度依赖等待真实联调](./2026-10-26-scheduler-dependency-waits.md)                | 跨日历与作业依赖等待、调度快照页、角色边界及手动 SKIP/RELEASE 调度消费                              |
| [敏感操作权限真实联调](./2026-10-26-sensitive-page-permissions.md)                | 配置同步与Workflow运行控制的ADMIN角色门控、直达路由、写冻结与当前运行状态                                      |
| [结果版本治理真实联调](./2026-10-26-result-version-governance.md)                  | 安全元数据投影、提升/归档、操作审计及角色边界                                                                  |
| [Pipeline完整推送与真实传输](./2026-10-25-pipeline-progress-push.md)               | 当前页全快照推送、最新阶段、终态缓存隔离及SQL夹具真实传输边界                                                  |
| [作业阶段与依赖上下文进度](./2026-10-25-job-execution-progress.md)                 | 真实Worker进度、Job暂停恢复、Workflow控制DAG冻结图与终态、Atomic角色门控、租户日统计；保留Quartz和失败恢复边界 |
| [运行图与业务日进度真实联调](./2026-10-25-runtime-progress-integration.md)         | 冻结图、完整快照推送、业务日五层统计及尚未关闭边界                                                             |
| [Quartz计划与租户当日进度真实联调](./2026-10-26-quartz-daily-progress.md) | 单CRON及三定义双日历CRON／FIXED_RATE、覆盖不足、日期切换、实际运行与日统计推送 |
| [文档归档与 Skill 路由复核](./2026-10-25-document-governance-and-skill-routing.md) | 前端文档分类、历史归档、命名与检查脚本的技能路由                                                               |
| [客户端分页迁移完成记录](./client-side-aggregation-pagination-2026-10-01.md)       | 运行态列表从全量聚合迁移到服务端分页                                                                           |

## 2026-09 与 2026-08

早期验收快照索引见 [acceptance/README.md](./acceptance/README.md)。

| 文档                                                            | 主题                                   |
| --------------------------------------------------------------- | -------------------------------------- |
| [前端页面打磨记录](./frontend-page-polish-2026-09-27.md)        | 页面/路由/交互整理及其未覆盖的验收边界 |
| [前端验收 2026-09-01](./acceptance/fe-acceptance-2026-09-01.md) | 当日真实环境联测快照                   |
| [前端验收 2026-08-31](./acceptance/fe-acceptance-2026-08-31.md) | 当日全量门禁和 E2E 快照                |
| [前端验收 2026-08-28](./acceptance/fe-acceptance-2026-08-28.md) | 当日部分验收快照，含明确 SKIP 项       |

## 原始治理执行证据

- [代码可读性治理执行记录（2026-10-13 至 2026-10-24）](code-readability-execution-log-2026-10-13-to-2026-10-24.md)：保留原始批次、扫描计数与边界；现行规则见[代码可读性治理](../engineering/code-readability-governance.md)。

2026-05 早期工程、依赖及发布快照已归入[历史报告](https://github.com/pinpols/batch-console/blob/main/docs/archive/reports/README.md)，不作为当前实施或验收结论。

- [2026-10-26 前端逐文件 Bug 覆盖清单](2026-10-26-frontend-bug-file-coverage.csv)：待审、部分审查、已审与内容摘要；全量盘点不等于语义审查完成。
