# 前端工程成熟度路线图

本文用于把大厂前端 / Node 工程经验落到 `batch-console` 的长期治理入口。它不是阶段性审计报告,也不替代现有 CI、发布和测试文档;它只回答三个问题:

- 后台控制台前端要成熟到什么程度才适合持续上线。
- 哪些能力必须自动化拦截,哪些必须真实环境验收。
- 后续优化应该按什么优先级推进。

## 成熟度目标

| 维度 | 当前口径 | 目标口径 |
|---|---|---|
| API 契约 | 后端 OpenAPI + 前端生成类型 + `gen:api:check` | 后端字段、权限、错误码、前端映射和测试 fixture 同步变更 |
| UI 体系 | 设计 Token、共享控件（AT01–AT06）、`ProTable`/`RowActions`、`FormDrawer`/`FormDialog`、统一空态与移动端范式已落地；组件展示与视觉/无障碍基线已建立 | 列表页、筛选栏、空态、危险操作、详情抽屉和 TraceId 展示全部组件化 |
| 权限体验 | 四角色菜单 / 路由 / 按钮持续收敛 | 菜单、按钮、空态、降级页、接口错误提示全部由同一权限模型驱动 |
| 真实验收 | staging-gate 承担 Playwright 真环境验收；本地确定性/Jitter/长稳/回滚演练边界分明 | 角色 x 核心流程 x 租户切换 x 降级场景形成固定矩阵 |
| 运行时一致性 | Node 24、Docker、Nginx、版本接口已治理 | 本地、CI、容器、staging 对 Node/npm/浏览器/环境变量无隐式差异 |
| 文档与证据 | README、runbook、user-guide 分层；`check:docs-freshness` 守护索引与状态一致性 | 每个上线阻断项都有文档入口、命令入口和当前证据边界 |

> 2026-12-23 复核更新：UI 体系与文档口径已按1–10治理结果同步；真实后端、真机/PWA、目标 Staging 与隔离环境回滚仍以各专项方案/报告边界为准，不代表已验收。

## 工程化借鉴清单

以下内容作为后续前端治理和评审的固定口径,避免 UI、测试和运行时要求散落在聊天或一次性报告中。

| 领域 | 借鉴做法 | 本项目落点 |
|---|---|---|
| 组件库治理 | 列表页筛选、空态、表格操作、详情抽屉、实时监控条、危险操作确认、TraceId 展示和权限降级页统一组件化 | 新页面优先复用 `components/` 与设计 token,重复实现必须有明确理由 |
| 信息密度分级 | 总览看指标和异常入口,运维页看状态段和表格,分析页图表优先,配置页强调差异预览和发布记录,高危操作向导化 | 不让搜索框、输入框和说明文字挤占主体列表;高级筛选默认折叠 |
| 权限驱动 UI | 菜单、路由、按钮、空态和错误提示基于同一权限模型 | 前端只负责可见性和解释,后端仍是最终授权边界 |
| 门禁分层 | PR 快门禁、变更/低频 Full Gate、真实验收三层分工 | `verify:local` 不替代真实后端验收;staging-gate 承担真实浏览器链路 |
| 工具链锁定 | Node、npm、Playwright 浏览器、OpenAPI 生成器和 Docker 入口锁定 | 换机器可复现优先于“本机能跑”;版本入口见 [`runtime-versions.md`](./runtime-versions.md) |
| 小 PR 与影响清单 | 功能、治理、文档、依赖、CI 尽量拆开;每次明确影响面 | PR 需要说明 API、权限、路由/菜单、脚本、文档和用户可见变化 |
| 文档和代码绑定 | 文档不是说明书,而是和 CI、脚本、角色矩阵、故障排查绑定 | 文档变更必须通过 `check:docs`,索引/状态由 `check:docs-freshness` 守护,上线准入文档由 `check:go-live-readiness` 守护 |

## P0: 上线准入必须稳定

1. **前后端契约链不可漂移**
   - 后端 OpenAPI 是 API 权威源。
   - `src/types/api.generated.ts` 只允许生成,不允许手改。
   - 修改 `src/api/**`、权限载荷、错误码或枚举映射时,同步更新单测、mock、fixture 和用户可见文案。

2. **四角色权限闭环**
   - 正式角色只保留 `ROLE_ADMIN`、`ROLE_AUDITOR`、`ROLE_TENANT_ADMIN`、`ROLE_TENANT_USER`。
   - 菜单、页面、按钮、空态、降级页和接口 403 提示必须描述同一套能力边界。
   - 前端只做可用性和提示,最终授权以后端为准。

3. **关键流程真环境可验收**
   - 登录、租户切换、作业定义、Workflow 编排/触发、系统 Pipeline 只读阶段、工作流与作业运行、审批、配置导入、Outbox、告警、文件到达和账号治理必须能在 staging 复跑。
   - Playwright 本地模拟接口不能声明为真实业务验收。
   - 真实验收结果写入 runbook 或阶段报告,不能只保留终端输出。

4. **发布入口不可含糊**
   - PR 快门禁、Full Gate、staging-gate 和 build-image 各自职责清楚。
   - `latest` 只作开发便利,环境晋级必须使用 `sha-*` 或 digest。
   - `/version.json` 的 gitSha 必须能和发布镜像对齐。

## P1: 运维型 UI 一致性

1. **数据密集页面统一结构**
   - 状态段、筛选栏、右侧操作、实时监控条、列表主体和分页使用固定层级。
   - 输入框和搜索框不得挤占主体列表高度;默认折叠高级筛选。
   - 行内操作统一小号 outline 或低强调文字按钮,危险操作显式二次确认。

2. **空态与异常态统一**
   - 空态使用统一组件,包含主文案、辅助说明和可选动作。
   - 403 / 404 / 移动端不支持 / 下游降级 / 维护中使用固定降级页,不得静默跳首页。
   - 错误提示展示 TraceId 时,应便于复制和定位,避免把技术细节塞满主流程。

3. **复杂页面工具台化**
   - 配置导入、配置同步、设计器、文件观测等复杂页要有固定底栏、步骤状态和差异预览。
   - JSON / Excel / 文件选择等高风险输入必须有校验、预览和撤销边界。
   - 页面级说明只放必要上下文,不写“使用说明式”大段文字。

4. **视觉 token 收敛**
   - 颜色、圆角、间距、阴影和字体只走 design token。
   - 浅色 / 暗色主题均需检查主要状态色、禁用态、边框和 hover 过渡。
   - 运维后台优先安静、密集、可扫描,避免营销化大卡片和单一色系。

## P2: 工程维护成本下降

1. **页面复杂度治理**
   - 超大 Vue 文件优先拆 composable、局部组件和配置表,不做无收益抽象。
   - 页面改动同时关注 i18n 行数、固定 px、裸颜色、表格片段数量和弹层数量。

2. **验收证据结构化**
   - UI 审查、真实联测、e2e 失败复跑、视觉回归都要记录验证范围和未覆盖项。
   - 不把“代表页面通过”描述成“全页面验收通过”。

3. **本地一键复现**
   - 保持 `verify:local`、`preflight:changed` 和真实联测脚本的职责分层。
   - 换机器时 Node/npm、Playwright 浏览器、后端 OpenAPI 来源和环境变量应能按文档恢复。

## PR 变更影响清单

每个前端 PR 至少判断一次:

- 是否改 API 调用、生成类型、错误映射、权限 payload 或 mock / fixture。
- 是否改路由、菜单、页面可见性、四角色能力、移动端降级或空态提示。
- 是否改用户可见文案、i18n key、时间/时区、TraceId 展示或错误提示。
- 是否改列表页信息密度、筛选栏、表格行操作、弹窗、抽屉或危险操作确认。
- 是否改 Node/npm、Playwright、Docker/Nginx、环境变量、CI workflow 或文档构建。
- 是否需要补 Vitest、Playwright、视觉一致性、真实后端验收或用户文档。

## 不做边界

- 前端不实现后端权限绕过、调度决策、执行状态裁决或数据修复。
- 前端不把 Playwright route mock 当作真实后端验收。
- 前端不为兼容旧角色或旧认证方式保留隐藏分支。
- 前端不单独维护后端 OpenAPI 的副本。

## 入口

- CI 与发布: [`../runbook/ci.md`](../runbook/ci.md)、[`../runbook/release-promotion.md`](../runbook/release-promotion.md)
- 上线准入: [`../runbook/go-live-readiness-checklist.md`](../runbook/go-live-readiness-checklist.md)
- 测试体系: [`../testing/README.md`](../testing/README.md)
- 设计 token: [`./design-tokens.md`](./design-tokens.md)
- 权限与角色: [`../user-guide/roles-and-access.md`](../user-guide/roles-and-access.md)


## 后端能力承接复核（2026-10-25）

当前具体问题、责任与关闭条件统一见[WDI 前后端能力承接核查](../audits/frontend-backend-capability-alignment-2026-10-25.md)及[17项实施矩阵](backend-capability-alignment-plan-2026-10-25.md)。Atomic 只读门控的可用/降级模式已通过本地真实 Worker/Console 与四角色验收；readiness/容量等待的真实服务回读、其他页面角色链路、Worker故障恢复、文件Pipeline和Quartz计划仍按矩阵验收，不重复维护状态。
