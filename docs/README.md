# 前端文档索引

系统与跨端改动的“查找、原文维护、阶段推进、增量记录”见 [配对后端文档路由](https://github.com/pinpols/batch-platform/blob/main/docs/standards/document-routing-guide.md)；前端具体归属仍按下列本仓索引执行。

本文档是 `batch-console` 的文档入口。所有文档按「权威设计 / 阶段报告 / 归档材料」分层维护:长期规则只放一处,阶段性结论保留日期,过时材料归档参考。

## 当前待办统一索引

> 前后端开放事项、执行顺序和验收状态统一维护在[前后端当前待办唯一总表](https://github.com/pinpols/batch-platform/blob/main/docs/plans/todo-master.md#当前执行顺序)。下列专题保留复现步骤、验收条件和历史证据。

- [前端 42 项复核本机清账归档（隐蔽缺陷 / 日期与编码 / 键盘交互）](https://github.com/pinpols/batch-platform/blob/main/docs/archive/plans/todo-master-fe-42-closure-2026-12-23.md) · [隐蔽缺陷复核依据](reports/2026-12-20-hidden-bug-review.md) · [日期编码复核依据](reports/2026-12-20-datetime-code-review.md) · [键盘复核依据](audits/ui-ux/keyboard-review-2026-12-20.md)
- [专题验收台账索引](backlog/README.md)：[界面与菜单调整台账](backlog/frontend-ui-acceptance-2026-11-02.md)（历史验收记录） · [AI、使用率与服务降级验收](backlog/ai-and-usage-statistics-todo-2026-09-29.md) · [批量开户环境验收](backlog/bulk-user-provisioning.md)
- [产品信息架构整改](engineering/product-ia-remediation-plan-2026-11-06.md) · [Workflow 实施方案](engineering/workflow-job-pipeline-unification-plan-2026-10-14.md) · [能力承接矩阵](engineering/backend-capability-alignment-plan-2026-10-25.md#关闭矩阵)
- [Compose CD 目标环境验收](runbook/compose-cd-roadmap.md#目标环境待验收) · [上线准入清单](runbook/go-live-readiness-checklist.md)

## 产品使用指南

| 文档                                                | 关注角色                       | 用途                                       |
| --------------------------------------------------- | ------------------------------ | ------------------------------------------ |
| [**使用指南首页**](./user-guide/README.md)          | 全部角色                       | 按角色与任务选择操作手册                   |
| [角色与权限](./user-guide/roles-and-access.md)      | 全部角色、账号管理员           | 四类正式角色、前端能力档与权限排查         |
| [角色与页面矩阵](./user-guide/role-page-matrix.md)  | 全部角色、验收人员             | 四类角色对应的页面、入口和验收方法         |
| [快速入门](./user-guide/getting-started.md)         | 全部角色                       | 登录、租户、导航、语言、主题与密码提示     |
| [登录与账号安全](./user-guide/login-and-account-security.md) | 全部角色、平台管理员           | 多方式登录架构、TOTP/Passkey、可信设备与 OIDC 绑定 |
| [作业与流程](./user-guide/jobs-and-workflows.md)    | 租户管理员、平台管理员         | 作业、Workflow、Pipeline 配置与验证        |
| [运行与审批](./user-guide/runs-and-approvals.md)    | 运维值班、管理员、审计员       | 运行查询、重试、取消、审批与批次日重放     |
| [文件与配置导入](./user-guide/files-and-imports.md) | 租户管理员、平台管理员         | 渠道、模板、租户配置包与 JSON 同步         |
| [可观测性与排障](./user-guide/observability.md)     | 运维值班、审计员、管理员       | 告警、Outbox、Trace、审计与诊断            |
| [运维工具](./user-guide/operations-tools.md)        | 全部角色                       | 时区、Cron 与本地文件样本辅助检查          |
| [AI 助手使用指南](./user-guide/ai-assistant.md)     | 全部角色可读                   | 提问、诊断失败作业、上下文、分享与使用限制 |
| [平台治理](./user-guide/platform-governance.md)     | 平台管理员、租户管理员、审计员 | 账号、Worker、日历、队列、配额、密钥和分片 |
| [常见问题](./user-guide/troubleshooting.md)         | 全部角色                       | 空数据、权限、HTTP 错误、语言和主题问题    |

## 项目结构与权威设计

| 文档                                                                                   | 用途                                                              |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| [作业与工作流联动、系统 Pipeline 前端实施方案](engineering/workflow-job-pipeline-unification-plan-2026-10-14.md) | 两个定义菜单联动、系统 Pipeline 只读展示、统一整体运行与兼容迁移；本地主体已落地，剩余目标环境验收 |
| [产品信息架构整改方案](engineering/product-ia-remediation-plan-2026-11-06.md) | 重复入口合并、隐藏入口归位、自助服务与移动端审批整改；批次 1–4 已合入，剩余目标环境发布验收 |
| [前端架构索引](./architecture/README.md) / [项目结构图](./architecture/project-structure.md) | 顶层 + src 子目录 + 关键 composable + npm script |
| [前端方案设计说明书 V3](https://github.com/pinpols/batch-console/blob/main/docs/archive/early-proposals/frontend-design-v3-2026-03-28.md) | 前端总体方案:业务域 / 路由 / 页面职责 / 组件分层 / 联调边界       |
| [设计 Token 治理](./engineering/design-tokens.md)                                       | 运行时 token 权威源；根目录 `design/` 是不发布到文档站的本地只读参考 |
| [全局数据响应式治理方案](./engineering/data-reactivity-governance.md)                   | 桌面数据治理、手机端刷新与租户切换整改、双端验收 |
| [控制台 UI/UX 第二阶段评审与治理方案](./engineering/ui-ux-governance.md) | 14 个评审维度、三条核心任务、前后对照与用户确认边界（2026-12-23 已确认第二阶段只取证/建基线，暂不改版） |
| [前端公共能力抽取审查与整改方案](./engineering/frontend-reuse-governance.md) | Token、CSS、组件、组合函数及工具方法的复用边界、整改顺序与等价验收（已实施，待复验） |
| [组件展示与调试工作安排](./engineering/component-showcase.md) | ⑧ 已落地：控件盘点、样例矩阵、业务组合、双端回归与交接（仅开发入口） |
| [桌面控制台全局响应式适配治理方案](./engineering/responsive-layout-governance.md) | 全局布局、公共组件抽取、分批迁移与小屏验收（R0–R5 已落地，真实后端与剩余矩阵待验证） |
| [控制台视觉重设计：时刻表方向](engineering/console-visual-redesign-timetable-2026-11-03.md) | 2026-11-03 选定的色板、字号、首页时刻轨道与分期范围；第一期及后续批次已落地（见实施记录） |
| [控制台交互约定](./engineering/ui-interaction-conventions.md)                             | 筛选提交时机、状态分段、列表操作、日历、图表空态、JSON、提示和国际化 |
| [动效体验、零跳变与无阻塞刷新治理规范](./engineering/motion-and-layout-stability.md)       | macOS/iOS 全局浮层/弹层动效、切页零白闪、CLS 治理与极速刷新零阻塞视觉确认（已实施） |
| [个性化定制评审与实施](./engineering/personalization.md) | ⑩ 已实施本机偏好底座、租户隔离筛选与重置；租户策略/跨端同步待决策 |
| [全年 13 个节日氛围与轻特效前后端设计方案](./engineering/chinese-festival-atmosphere.md) | 全年 13 个传统/法定/国际节日自动识别、六项 UI/交互/动效打磨规格、双端零入侵挂载与前后端全站总开关（已实施） |
| [桌面端键盘快捷键规范](./engineering/keyboard-shortcuts.md)                               | 全局 Toggle 快捷键、列表/详情/设计器/AI 键位矩阵、输入态守卫与速查弹窗约定 |
| [移动端 UI、信息架构与交互开发范式](./engineering/mobile-ui-paradigm.md)                   | `/m/*` 4-Tab 导航、卡片排版密度、物理叠放抽文件、通知横幅与无障碍规范 |
| [wrapper 迁移记录](engineering/fe-wrapper-migration-plan-2026-06-02.md)                         | 已完成批次、剩余边界与后续迁移规则                                  |
| [页面命名约定](./engineering/page-naming-convention.md)                                | URL / 代码目录 / 侧边栏分组三者一致规则                           |
| [前端工程成熟度路线图](./engineering/engineering-maturity-roadmap.md)                  | 大厂工程实践对齐、上线准入、UI 治理和验收证据分层                 |
| [Agent Skill 使用指南](./engineering/agent-skills-guide.md)                           | 前后端治理总控、前端专项和 PR 交付 Skill 的选择与调用             |
| [文档治理](./engineering/document-governance.md)                                      | 当前文档、阶段报告、日期命名、历史归档与文档 Skill 路由           |
| [前端可观测性方案](engineering/frontend-observability.md)                                  | 操作日志 / 行为埋点 / Sentry / 错误追踪                           |
| [Console AI 助手前端实施方案](engineering/ai-assistant-frontend.md) | 全局入口、页面上下文、会话 UI、移动端与前后端契约                 |
| [Console AI 助手前端综合设计](./engineering/ai-frontend-design-2026-12-12.md) | 2026-12-12 基线的入口、状态、SSE、诊断、分享与缺口 |
| [AI 对话流式交互](./engineering/ai-chat-streaming.md)                       | SSE 协议、停止生成、文本附件及数据保留边界                        |
| [AI 图片对话与回答复制方案](engineering/ai-image-conversation.md) | 截图粘贴、图片历史、模型能力、附件治理与复制验收                 |
| [AI、使用率与降级交付记录](./backlog/ai-and-usage-statistics-todo-2026-09-29.md)             | AI、使用率与降级交付状态、联测证据和暂缓/不做边界                         |
| [运行时与依赖版本](./engineering/runtime-versions.md)                                  | Node 运行约束、锁文件和后端权威支持矩阵                           |
| [CI 依赖治理](./engineering/ci-dependency-governance.md)                              | Action、Runner、Artifact、分批升级、验证与回滚规则                 |
| [前端生产部署门禁与运行时优化方案](./engineering/production-deploy-gates-and-optimization-plan.md) | FE-REL-1231：仓内核心实现与门禁已随 PR #614 落地，余 Staging 同 Digest 晋级与目标环境验收（联动后端 STG-01–06） |
| [CI 覆盖矩阵与治理声明](./governance/README.md)                                       | PR/Full Gate 覆盖差异矩阵、Ruleset 必需检查名与关键业务回归登记    |
| [约定与 CI 周期复核](./engineering/convention-drift-review.md)                        | 前端工程和产品约定的人工/AI 复扫；核对 CI 漏扫、误拦和目标环境证据 |
| [环境变量治理](./engineering/environment-variables.md)                                 | 构建期配置、敏感性和 owner                                        |
| [注释语言治理](./engineering/comment-language-governance.md)                           | 中文解释性注释、技术标识豁免与本地/CI 门禁                        |
| [浏览器支持策略](./engineering/browser-support.md)                                     | 桌面/移动支持范围与跨浏览器验收                                   |
| [设计 Token 治理](./engineering/design-tokens.md)                                      | 运行时 token 权威源与视觉变更规则                                 |
| [合规与依赖声明索引](./compliance/README.md) / [第三方软件声明](./compliance/THIRD-PARTY-LICENSES.md) | 前端 npm 依赖许可证摘要;SBOM 见同目录 `sbom.json` |
| [meta-enum 覆盖清单](./engineering/meta-enum-coverage.md)                              | 后端枚举元数据 → 筛选项 / 状态标签覆盖                            |
| [移动端刷新策略](./engineering/mobile-refresh-strategy.md)                             | `/m/*` 下拉 / 自动刷新设计                                        |
| [统一文档站](./engineering/unified-documentation-site.md)                              | 当前 VitePress 单站构建、路径、部署与权限边界                     |
| [API 文档说明](./api/README.md)                                                        | 指向后端权威 OpenAPI / Protocol,前端不维护副本                    |

## 运维 / QA

| 文档                                            | 用途                                                                                  |
| ----------------------------------------------- | ------------------------------------------------------------------------------------- |
| [**前端测试体系**](./testing/README.md)         | ★ 测试分层 / 可复用 helper / 可复制测试案例模板 / 运行 / CI 门禁 / 常见坑(写测试先读) |
| [界面与菜单调整验收台账](./backlog/frontend-ui-acceptance-2026-11-02.md) | 本地修改与用户待验项目、证据和已知边界；列表空态逐页状态在同文「列表空态对齐」 |
| [运维 / QA 索引](./runbook/README.md)           | CI / dev-workflow / rollback / 联测计划与报告入口                                     |
| [审计资料索引](./audits/README.md)              | UI / UX / 可用性审计证据与截图                                                        |
| [QA 文档索引](./qa/README.md)                    | 当前测试指南与已关闭 campaign 的适用边界                                                |
| [部署手册索引](./deploy/README.md) / [Docker + Nginx](./deploy/docker-nginx.md) | 容器化部署与生产 Nginx 入口 |
| [部署:裸 Linux + Nginx](./deploy/linux-nginx.md) | 原生 Nginx、静态制品、HTTPS、发布与回滚                                                |
| [发布晋级](./runbook/release-promotion.md)      | staging 验收、不可变镜像晋级和发布阻断                                                |
| [上线准入清单](./runbook/go-live-readiness-checklist.md) | PR 门禁、真实环境验收、UI 交互准入和发布运行时证据                         |
| [前端事故处理](./runbook/frontend-incident.md)  | 白屏、静态资源、API、缓存与 CSP 故障处置                                              |
| [可观测性运行手册](./runbook/observability.md)  | Sentry、遥测、采样和告警边界                                                          |
| [GitHub 安全告警治理](./runbook/security-alert-governance.md) | 告警分类、修复边界、误报依据与合并后确认 |
| [批量账号开户环境验收](./backlog/bulk-user-provisioning.md) | 已交付功能的真实后端并发、审计检索与安全验收边界 |
| [Compose CD 路线图](./runbook/compose-cd-roadmap.md) | 规划中的统一 release set 自动晋级；不是当前已落地部署流程 |

## 阶段性报告(reports/)

按时间倒序,反映**当时**的实现状态;长期规则看 `engineering/` 与 `../AGENTS.md`。

| 日期       | 报告                                                                      | 关注点                              |
| ---------- | ------------------------------------------------------------------------- | ----------------------------------- |
| 2026-12-29 | [前端 1–10 长期工程规范与八项核心原则深度审查](./reports/2026-12-29-frontend-10-standards-8-principles-review.md) | 10 项规范与 8 项原则逐项评级、KeepAlive 二次深链与切租户筛选残留、表格对比度、版本/重跑回执闭环与四批整改路线（只读阶段记录） |
| 2026-12-29 | [双仓七个 PR 合入复核](./reports/2026-12-29-paired-pr-review.md) | 作业编辑与回滚、冻结版本、V405、租户切换和 CI 验收边界 |
| 2026-12-23 | [1–10 治理与 FE-UX09 真实后端完整复核记录](./reports/2026-12-23-real-backend-governance-verification.md) | 真实后端 18080+PG 下的 R5 119/119 入口矩阵、时间线零遮挡、A4/A5、双端双租户、EX01 全集枚举、四角色隔离与 P-02/P-06 实测 |
| 2026-12-23 | [工作树治理规范与 Skill 沉淀记录（1–10）](./reports/2026-12-23-worktree-governance-norms-sedimentation.md) | 1–10 长期规则回填规范文档、Agent Skill 与 AGENTS；保留 EX02/D08 等待决策项 |
| 2026-12-23 | [工作树改动主线落地复核（1–10）](./reports/2026-12-23-worktree-mainline-landing-review.md) | 1–10 合入 #535–#538 的逐树核对、残留/冲突判定与未验边界 |
| 2026-12-23 | [本地待验证、待决策与后端依赖清单](./reports/2026-12-23-pending-verification-decisions-backend.md) | 本地可验未跑、待决策、后端与目标环境依赖；含优先级、验证命令、负责维度与验收边界 |
| 2026-12-22 | [移动端响应式布局整改与联验](./reports/2026-12-22-mobile-responsive-verification.md) | 全量移动入口/权限/离线巡检、壳层多视口与横滑/弹层/横幅复核、前后截图与真机例外 |
| 2026-12-22 | [企业运维控制台前端体验对标与差距复核](./reports/2026-12-22-frontend-experience-benchmark.md) | 双端 UI、动效、交互、任务链路、组件与质量验证的缺口及取证边界 |
| 2026-12-22 | [个性化定制与前端全局联合验收执行记录](./reports/2026-12-22-personalization.md) | ⑩ 偏好作用域、租户筛选迁移与重置、账户页入口及⑤–⑩本地联合验收结果 |
| 2026-12-22 | [⑧⑨ 组件展示与性能可观测性工作树集成复核](./reports/2026-12-22-ux-worktrees-89-integration.md) | ⑧⑨ 合入 #536 基线、复核修复、展示页隔离与可靠性验证及待联验项 |
| 2026-12-22 | [性能、长稳与可观测性执行记录](./reports/2026-12-22-performance-observability-execution.md) | 任务性能采集/报告、长稳资源释放、故障注入、发布兼容脚本与门禁接入；待真实环境验收 |
| 2026-12-22 | [交互可靠性、视觉基线与无障碍动效工作树集成复核](./reports/2026-12-22-ux-worktrees-567-integration.md) | ⑤⑥⑦ 合入 #535 基线、复核修复、门禁与本地验证结果及剩余风险 |
| 2026-12-22 | [业务状态视觉回归基线与详情返回路径补验](./reports/2026-12-22-visual-regression-baseline.md) | FE-UX01/EX03 固定状态截图基线、#531 返回路径固定样本与差异复核规则 |
| 2026-12-22 | [无障碍与动效（⑦）复核与独立验证记录](./reports/2026-12-22-accessibility-motion.md) | EX02 现状复现与待决策方案、正常/减少动效断言、键盘焦点/缩放等效视口与 K02/K04/K05 验证 |
| 2026-12-21 | [桌面响应式治理落地记录](./reports/2026-12-21-desktop-responsive-implementation.md) | R0–R5 实施：Harness 不变量、壳层收紧、列宽预算、FitDashboard 公共层与验证边界 |
| 2026-12-21 | [R5 全站入口复核矩阵](./reports/2026-12-21-desktop-responsive-acceptance-matrix.md) | 119 个入口的 Mock 巡检、R4 矩阵、真实后端与宽表例外状态 |
| 2026-12-21 | [桌面响应式治理方案复核](./reports/2026-12-21-responsive-plan-review.md) | 方案基线、缩放可读性、红线口径、日期预设换行与验收证据缺口 |
| 2026-12-20 | [前端隐蔽缺陷复核](./reports/2026-12-20-hidden-bug-review.md) | 租户、分页、缓存、重复提交、轮询、审批目标、权限与断网重连 |
| 2026-12-20 | [日期时间、业务编码与字符编码复核](./reports/2026-12-20-datetime-code-review.md) | 跨时区筛选、审计导出、移动编码搜索及共享工具复用 |
| 2026-12-18 | [前端表单 UI 审查与 P1/P2 治理记录](./reports/2026-12-18-frontend-form-ui-audit.md) | 全仓 74 个非行内表单与移动端表单审查：多列折行留白、折叠节横向溢出、只读抽屉承载表单、整页报错防遮挡与外壳收口 |
| 2026-12-18 | [前端字体版权与合规审查报告](./reports/2026-12-18-frontend-font-compliance-audit.md) | 打包字体许可证（OFL-1.1）、CSP/CDN、SVG 导出与 `Microsoft YaHei` 合规排查 |
| 2026-12-12 | [AI 助手前后端设计与实现审查](./reports/2026-12-12-ai-design-review.md)  | 推荐卡/技能/拦截词配置分层、死代码、附件误杀、对象引用契约与分享审计 |
| 2026-12-11 | [前端代码规约全量审查](./reports/2026-12-11-frontend-convention-audit.md) | 数据结构、状态规则重复、常量事实源与大文件治理建议 |
| 2026-10-25 | [文档归档与 Skill 路由复核](./reports/2026-10-25-document-governance-and-skill-routing.md) | 前端文档分类、日期命名与脚本技能入口 |
| 2026-05-23 | [code-change 影响范围](https://github.com/pinpols/batch-console/blob/main/docs/archive/reports/frontend-code-change-upgrade-scope-2026-05-23.md) | 升级影响范围评估                    |
| 2026-05-23 | [依赖升级评估](https://github.com/pinpols/batch-console/blob/main/docs/archive/reports/frontend-dependency-upgrade-evaluation-2026-05-23.md)     | npm / Vite / TS 升级评估            |
| 2026-05-19 | [前后端文档整理与深扫](https://github.com/pinpols/batch-console/blob/main/docs/archive/reports/frontend-backend-document-review-2026-05-19.md)  | 契约漂移 / Job Bundle / 分页 / 门禁 |
| 2026-05-16 | [Prod readiness](https://github.com/pinpols/batch-console/blob/main/docs/archive/reports/frontend-prod-readiness-2026-05-16.md)                  | 上线就绪盘点                        |
| 2026-05-16 | [Backlog cleanup](https://github.com/pinpols/batch-console/blob/main/docs/archive/reports/frontend-backlog-cleanup-2026-05-16.md)                | backlog 清理                        |
| 2026-05-16 | [Deep scan v2](https://github.com/pinpols/batch-console/blob/main/docs/archive/reports/frontend-deep-scan-v2-2026-05-16.md)                      | 第二轮全方位深扫                    |
| 2026-05-15 | [Deep scan v1](https://github.com/pinpols/batch-console/blob/main/docs/archive/reports/frontend-deep-scan-v1-2026-05-15.md)                      | 第一轮全方位深扫                    |
| 2026-05-14 | [UI audit](https://github.com/pinpols/batch-console/blob/main/docs/archive/reports/frontend-ui-audit-2026-05-14.md)                              | UI 视觉一致性审计                   |

> 4 月报告(2026-04-\*)已归档到 `archive/`,2026-05-13 IA 重构 / 2026-04-22 UI audit 也已归档。

完整日期化清单见[阶段报告索引](./reports/README.md)。已完成的实施清单和一次性验收快照不再留在 `backlog/`。

真实环境 CD 验证留痕保存在被文档站排除的 `docs/verifications/`，仅作历史证据；当前发布流程见[发布晋级](./runbook/release-promotion.md)和[上线准入清单](./runbook/go-live-readiness-checklist.md)。

## 归档材料(archive/)

只保留历史上下文,不作为日常开发入口。包含:

- 4 月旧报告(系统分析 / e2e / 分页迁移 / 审查清单 / 未完成项 / 优化清单 / 作业编排 bug)
- 2026-04-22 Console UI/UX audit / 2026-05-13 IA 重构(已落地)
- 2026-05-21 / 2026-05-23 FE acceptance 报告(历史)
- 2026-06-22 E2E 剩余失败根因快照及历史 LOC 统计
- 2026-04-01 多步骤对话落地指南(早期 AI 协作)
- 2026-05 QA 归档：[D 档测试方案](https://github.com/pinpols/batch-console/blob/main/docs/archive/qa-2026-05/runbook/fe-qa-d-tier-plan.md)和[测试报告](https://github.com/pinpols/batch-console/blob/main/docs/archive/qa-2026-05/runbook/fe-qa-d-tier-report.md)。旧密码方案及废弃文档站提案见仓库归档。
- 2026-07 视觉原型与已完成重设计计划

## 常见任务入口

- **了解项目现状**:[architecture/project-structure.md](./architecture/project-structure.md) → 根 [AGENTS.md](../AGENTS.md)
- **新增页面**:[engineering/page-naming-convention.md](./engineering/page-naming-convention.md) → `src/router/index.ts` → `src/constants/pageMeta.ts` → `src/constants/navigation.ts` → `src/locales/`
- **联调接口**:[api/README.md](./api/README.md) → 后端 `../batch-platform/docs/api/console-api.openapi.yaml` → `npm run gen:api`
- **排查契约漂移**:后端 `python3 scripts/ci/check-console-openapi-paths.py` → 前端 `npm run gen:api:check`
- **改列表页**:`src/components/table/ProTable.vue` / `ListPageQueryBar.vue`
- **跨仓协作规则**:根 [AGENTS.md](../AGENTS.md)
- **选择 Agent Skill**:[engineering/agent-skills-guide.md](./engineering/agent-skills-guide.md) → 根 [AGENTS.md](../AGENTS.md)

## 全量治理证据

文档与脚本职责、归档和操作边界见[脚本与 Skill 路由](engineering/script-skill-routing.md)；本轮逐文件覆盖表及检查限制见[2026-10-25 复核记录](reports/2026-10-25-document-governance-and-skill-routing.md)。

## 维护规则

> AGENTS.md 规范条款本身的变化(结构 / 构建 / 架构约束 / 编码红线 / i18n / 测试范围)记在 [`changelog.md`](./changelog.md),日期倒序。

- 长期工程规则放 `engineering/`,视觉重设计资产放根 `../design/`,避免散落到报告。
- 阶段性报告放 `reports/`,文件名 `YYYY-MM-DD-` 前缀。
- `backlog/` 只保留尚未完成且有明确验收条件的事项；已交付实施和日期快照移入 `reports/`，失效方案移入 `archive/`。
- 已失效流程放 `archive/`,顶部说明当前适用性。
- 新增 / 移动 / 归档文档时同步更新本索引。
- 涉及接口 / 路由 / 导航 / 测试策略的文档变更,应同时核对代码中的权威入口,避免再次漂移。
