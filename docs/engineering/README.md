# 工程文档索引

长期规则和当前能力维护稳定入口；阶段方案保留原始基线日期和当前状态。历史执行数字及验证结论见日期记录。

## 协作、规则与资料维护

| 文档                                                            | 用途                                                           |
| --------------------------------------------------------------- | -------------------------------------------------------------- |
| [前端 Agent Skill 使用指南](./agent-skills-guide.md)            | 选择、组合和验收 Agent Skill                                   |
| [前端 Agent Skills 与批次日验收派工单](./agent-harness-plan.md) | 技能对照、批次日桌面与移动端验证，双仓汇总见 GOV-SKILL-1230-01 |
| [前端文档治理](./document-governance.md)                        | 文档职责、生命周期、日期与归档                                 |
| [前端脚本与 Skill 路由](./script-skill-routing.md)              | 脚本角色、Skill 主责、全量盘点与操作边界                       |
| [前端工程成熟度路线图](./engineering-maturity-roadmap.md)       | 工程成熟度及目标环境缺口                                       |
| [前端约定与 CI 守卫周期复核](./convention-drift-review.md)      | 约定、防退化与人工复核                                         |
| [前端生产部署门禁与运行时优化方案](./production-deploy-gates-and-optimization-plan.md) | FE-REL-1231：仓内核心实现与门禁已随 PR #614 落地（容器冒烟、Nginx 加固、Compose 只读隔离与 Provenance/SBOM），余 Staging 同 Digest 晋级与目标环境验收（联动后端 STG-01–06） |

## 当前前端能力与契约

| 文档                                                                                 | 用途                                              |
| ------------------------------------------------------------------------------------ | ------------------------------------------------- |
| [Console AI 助手前端设计与验收边界](./ai-assistant-frontend.md)                      | AI 助手当前实现与契约                             |
| [Console AI 助手前端综合设计（2026-12-12 基线）](./ai-frontend-design-2026-12-12.md) | 入口、会话状态、SSE、上下文诊断、分享、权限与缺口 |
| [AI 对话流式交互](./ai-chat-streaming.md)                                            | AI SSE、取消与保留边界                            |
| [AI 图片对话与回答复制](./ai-image-conversation.md)                                  | 图片消息当前行为与接口                            |
| [Console 使用率统计](./console-usage-statistics.md)                                  | 使用率页面、埋点和证据边界                        |
| [Console 维护与降级](./maintenance-degradation.md)                                   | 维护与降级当前行为及环境验收                      |
| [控制台筛选下拉与后端元数据](./meta-enum-coverage.md)                                | 枚举注册表、前端消费与回退                        |
| [日期时间契约](./datetime-contract.md)                                               | 时间点、业务日期与展示时区                        |
| [前端可观测性方案](./frontend-observability.md)                                      | 浏览器观测、错误与关联边界                        |

## 页面与代码约束

| 文档                                                                              | 用途                                                                                                        |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| [前端代码可读性治理](./code-readability-governance.md)                            | 嵌套调用、参数状态、事实源与抽象边界                                                                        |
| [前端注释语言治理](./comment-language-governance.md)                              | 中文说明、技术标识与注释守卫                                                                                |
| [字符编码治理](./encoding-governance.md)                                          | UTF-8、外部文件与编码门禁                                                                                   |
| [页面命名与导航归属约定](./page-naming-convention.md)                             | 业务域、路由、页面与导航映射                                                                                |
| [控制台交互约定](./ui-interaction-conventions.md)                                 | 页面和交互约定                                                                                              |
| [动效体验、零跳变与无阻塞刷新治理规范](./motion-and-layout-stability.md)          | macOS/iOS 动效曲线、切页零白闪、CLS 治理与极速刷新零阻塞反馈规范（已实施）                                  |
| [桌面端键盘快捷键规范](./keyboard-shortcuts.md)                                   | 全局 Toggle 快捷键、列表/详情/设计器/AI 键位矩阵、输入态守卫与速查弹窗约定                                  |
| [个性化定制评审与实施](./personalization.md)                                      | ⑩ 已实施本机偏好底座、租户隔离筛选与重置；租户策略/跨端同步待决策                                           |
| [全年 13 个节日氛围与轻特效前后端设计方案](./chinese-festival-atmosphere.md)      | 全年 13 个传统/法定/国际节日自动识别、六项 UI/交互/动效打磨规格、双端零入侵挂载与前后端全站总开关（已实施） |
| [控制台 UI/UX 第二阶段评审与治理方案](./ui-ux-governance.md)                      | 14 个评审维度、三条核心任务、前后对照与用户确认边界（2026-12-23 已确认第二阶段只取证/建基线，暂不改版）     |
| [设计 Token 治理](./design-tokens.md)                                             | 运行时设计 Token                                                                                            |
| [控制台视觉重设计：时刻表方向](./console-visual-redesign-timetable-2026-11-03.md) | 2026-11-03 选定的色板、字号、首页时刻轨道与分期实施记录（第一期及后续批次已落地）                           |
| [全局数据响应式治理方案](./data-reactivity-governance.md)                         | 桌面数据治理、手机端刷新与租户切换整改、共享入口与双端验收边界                                              |
| [前端公共能力抽取审查与整改方案](./frontend-reuse-governance.md)                  | Token、CSS、组件、组合函数及工具方法的复用边界、整改顺序与等价验收（已实施，待复验）                        |
| [组件展示与调试工作安排](./component-showcase.md)                                 | ⑧ 已落地：控件盘点、样例矩阵、业务组合、双端回归与交接（仅开发入口）                                        |
| [桌面控制台全局响应式适配治理方案](./responsive-layout-governance.md)             | 全局布局、公共组件抽取、分批迁移与小屏验收（R0–R5 已落地，真实后端与剩余矩阵待验证）                        |
| [移动端 UI、信息架构与交互开发范式](./mobile-ui-paradigm.md)                      | `/m/*` 导航壳层、卡片密度、物理叠放抽文件、JSON 展示与无障碍范式                                            |
| [移动端数据刷新策略](./mobile-refresh-strategy.md)                                | 移动端刷新与共享状态                                                                                        |
| [浏览器支持策略](./browser-support.md)                                            | 浏览器支持边界                                                                                              |

## 运行、依赖与发布输入

| 文档                                          | 用途                       |
| --------------------------------------------- | -------------------------- |
| [前端环境变量](./environment-variables.md)    | 环境变量与运行时来源       |
| [前端运行时与依赖版本](./runtime-versions.md) | Node 等运行时版本来源      |
| [CI 依赖治理](./ci-dependency-governance.md)  | 依赖、CI 与合规基线        |
| [统一文档站](./unified-documentation-site.md) | 统一文档站、构建与访问权限 |

## 阶段方案与实施记录（含在途/已落地）

| 文档                                                                                                   | 用途                                                                                        |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| [前端生产部署门禁与运行时优化方案](./production-deploy-gates-and-optimization-plan.md)                 | FE-REL-1231：仓内核心实现与门禁已随 PR #614 落地（容器冒烟、Nginx 加固、Compose 只读隔离与 Provenance/SBOM），余 Staging 同 Digest 晋级与目标环境验收（联动后端 STG-01–06） |
| [构建环境升级至 Node 26 LTS](./node26-upgrade-plan.md)                                                 | 2026-12-30 实施：Node 26.15.1 基线、CI/Docker 同步与 FE3 Vite/Vitest 补丁升级，待双仓联验   |
| [作业与工作流联动、系统 Pipeline 前端实施方案](./workflow-job-pipeline-unification-plan-2026-10-14.md) | ImplementationInProgress：Workflow、作业与系统 Pipeline 联动的当前范围、本地进展与验收边界  |
| [FE 手写 Wrapper 到 OpenAPI 类型迁移计划](./fe-wrapper-migration-plan-2026-06-02.md)                   | 迁移状态与剩余范围（2026-10-25 复核，未重跑 API 联调）                                      |
| [产品信息架构整改方案](./product-ia-remediation-plan-2026-11-06.md)                                    | 批次 1–4 已合入（#394/#411/#1482）；剩余目标环境验收与 P9-4 真实 CATCH_UP 回归              |
| [控制台抽屉视觉优化与形态分流方案](./drawer-ux-and-visual-plan-2026-11-29.md)                          | 阶段一/二已完成；长期范式已沉淀至交互约定与 Token，后续裸抽屉收口见 2026-12-06 桌面 UI 核查 |
| [租户配置包 Excel 模板与导入向导体验优化方案](./tenant-package-excel-ux-plan-2026-11-29.md)            | 小而准第一批已实施；高成本延后项待后续样例与兼容性验证                                      |
| [前端审美、交互一致性与信息密度整改方案](./ui-density-and-consistency-plan-2026-11-29.md)              | D1–D9 已全部实施并通过本地静态门禁与单测（2026-11-29）                                      |

- [WDI 前后端能力补齐与真实联调实施计划](backend-capability-alignment-plan-2026-10-25.md)：17项功能、依赖图、运行DAG/步骤进度与租户今日总进度的实施及验收唯一矩阵。
