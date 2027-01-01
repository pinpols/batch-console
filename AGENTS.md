# batch-console Frontend Agent Guide

批量调度系统前端控制台，使用 Vue 3、TypeScript、Element Plus、Pinia、vue-i18n 和 TanStack Query。桌面页面位于 `src/views/`，移动页面位于 `src/views-mobile/`；API 类型由配对后端 OpenAPI 生成。

> **维护规则**：本文件只保留不能从代码推断的约束、高频红线和权威文档入口。细节应维护在对应 `docs/` 文档中。
>
> 修改本文件既有规范时，同步更新 [`docs/changelog.md`](docs/changelog.md)（日期倒序）。功能、缺陷、运维变更写入对应文档，不把临时任务说明塞进本文件。
>
> 配对后端约定见 [`../batch-platform/AGENTS.md`](../batch-platform/AGENTS.md)。

多阶段、跨仓/跨模块、跨轮次或高风险任务，按配对后端 Skill 指南维护原始目标、范围、验收、决定、进度与下一步，并在关键里程碑对照当前 diff/证据做只读纠偏；不得因上下文变长自行改目标或扩展文件/操作范围。

改造方案、架构/系统评审、治理审查、整改计划和验收结论必须主动记录到对应权威文档，不等用户逐次提醒；前端文档类型按 `docs/README.md` 与 `docs/engineering/agent-skills-guide.md` 导航，双仓通用归档规则见配对后端 `docs/standards/document-governance.md`。优先更新已有方案、工程规范、审计/报告或台账；短小日常修改不新建文档。评估和评审记录发现与建议，不自动授权实施。

编辑前检查当前分支、暂存/未暂存/未跟踪文件和差异，保留已有改动，不做无关清理或覆盖。

## 前端设计与验收的八项核心原则

设计、开发、评审和验收菜单、页面及业务操作时，以用户完成一项任务的全过程为单位，逐项核对以下原则。验收时说明未通过或尚未验证的环节。

1. **入口唯一，联动充分**。同一业务动作只维护一套办理流程。菜单、搜索、告警和关联详情可从多处引导用户直达，带上目标对象和必要条件。合并重复入口时保留快捷操作与双向跳转，返回时恢复原任务和筛选条件。
2. **职责清晰，边界明确**。明确每个页面管理的对象、允许的操作和影响范围，区分本次运行与后续计划。关联对象展示摘要并链接到其维护位置，避免多处独立修改。
3. **操作一致，形成习惯**。同一动作在不同入口和终端使用一致的名称、权限规则、校验、确认和结果反馈。复用表单与执行逻辑，保留必要的角色和设备差异。
4. **结果可查，全程可追**。提交后提供本次操作的回执和结果入口。异步操作保留请求与执行实例的关联。失败时指向对应记录、原因和处理入口，结果未知时先核实再重试。
5. **默认简单，渐进展开**。提供清晰的主操作和安全的默认值，优先展示完成常用任务所需的信息，按需展开高级配置。影响范围、风险和生效条件须在提交前可见。
6. **状态清晰，反馈及时**。让用户看清当前租户、对象、有效筛选和数据时效。区分加载中、无数据、结果不完整、无权限与加载失败，区分已受理、执行中、成功、失败与结果未知。
7. **安全可控，允许反悔**。保护未保存的输入，防止重复提交和跨对象误操作。可恢复的操作提供撤销或恢复路径，不可逆或高风险操作在确认前说明目标、范围和后果。
8. **面向任务，减少打扰**。围绕用户目标组织信息和下一步操作，减少重复搜索、复制标识、重复录入和无必要的确认。后台刷新保留输入、选中项和阅读位置，避免打断当前任务。**上下文连续，切换自然**：切换工作环境（租户）时保留用户当前任务、适用筛选和操作习惯，隔离原环境的业务数据与对象；系统主动恢复合理的工作位置，仅在存在风险时要求用户确认。

## 文档查找与更新

- 本仓“去哪找、写到哪里”先查 `docs/README.md`；系统与跨仓改动的同步范围查 [配对后端文档路由](../batch-platform/docs/standards/document-routing-guide.md)。本仓目录继续遵循前端索引，不复制后端文件夹布局。
- 长期 UI/架构/接口/操作说明维护原文，阶段方案在原文件更新范围和状态，执行日志追加批次，每轮审计/验收另存日期记录。系统行为或契约变化必须同步实际受影响资产，不能只追加修复报告。
- 文档索引与状态保持新鲜：`docs/engineering/*.md`、`docs/reports/*.md`、`docs/audits/ui-ux` 顶层文档必须登记到对应索引；索引行不得写“待实施/实施中/进行中”而链接文档已记录完成；历史审计与台账须保留日期和“历史/阶段记录”说明。变更后运行 `npm run check:docs-freshness`，修改检查逻辑时运行 `npm run test:docs-freshness`。
- 使用 `frontend-docs-release-governance` 维护前端资料；后端系统/数据库/API 资产留在后端权威位置，前端引用并同步生成类型与调用方，避免双份规范漂移。

## Skills

**每项任务开始前，必须先查阅 [`Agent Skill 使用指南`](docs/engineering/agent-skills-guide.md)，按任务选择一个最匹配的总控和必要的专项 Skill。请求命中某个 Skill 的适用范围时，必须读取并遵循对应完整 `SKILL.md`，不能只凭技能名称或本索引执行；用户明确点名的 Skill 必须使用。不要机械加载全部 Skill；没有匹配 Skill 时遵循本文件和权威项目文档，不强行套用无关流程。Skill 提供工作方法，不扩大用户对写入、部署或 Git/外部状态变更的授权。**

技能目录如下，具体选择和组合见指南：

- **前端任务总入口**：`frontend-governance-entry`，统一收口 1–10 长期规范索引、任务路由、测试 Harness 与门禁/验收边界；先路由到对应专项，明确双仓周期/全域仍走 `cross-repo-governance-review`。
- **双仓周期治理**：`cross-repo-governance-review`，用于月度/季度治理、全量深扫、规范防退化、代码腐化、发布前复核和事故后复盘，固定覆盖前后端 20 个领域。
- **前端Bug与综合质量审查**：`frontend-quality-review`，负责代码Bug/变更和跨领域结论，分别记录功能缺陷、可用性/可访问性、规范偏差及建议。
- **UI、交互与视觉专项**：`frontend-ui-ia-review`，维护页面任务、布局美观、组件一致性及常见交互问题的检查方法；纯UI任务直接使用，不另建入口。
- **前端工程与规约治理**：`frontend-engineering-governance`，负责架构、可读性/规约和门禁/供应链；Bug和UI证据按需复用既有专项。
- **开发与运维入口**：本地前端构建/容器联调使用 `frontend-deploy-runtime`、`frontend-testing-ci`；共享开发环境操作参考配对后端 `developer-workflow`，平台运行态分析使用后端严格只读的 `operations-analysis`。

**前端专项：**

- `frontend-ui-ia-review`：页面设计、信息架构、导航、数据密集视图、表单和移动适配。
- `frontend-i18n-accessibility`：用户文案、i18n、ARIA、键盘和安全 HTML 渲染。
- `frontend-api-contract`：API、OpenAPI 生成类型、认证和权限契约。
- `frontend-state-data-flow`：Vue/Pinia/TanStack Query、租户切换、分页、轮询和异步状态。
- `frontend-import-template-governance`：配置包、Excel 模板、导入导出和相关测试数据。
- `frontend-testing-ci`：单测、Playwright、前端门禁及验证策略。
- `frontend-engineering-governance`：架构、依赖、环境变量、SBOM、许可证和治理检查。
- `frontend-deploy-runtime`：Docker、Nginx、运行时配置、PWA 和部署。
- `frontend-docs-release-governance`：README、文档索引、变更记录和发布文档。

- **交付流程**：`git-pr-workflow`，用于分支、PR、连续交付链、远端 head 核验和清理。

仓库约定和配对后端契约优先于通用技能建议。技能负责流程，不取代代码、测试和 CI 的实际证据。
详细选择树、组合示例和调用方式见 [`docs/engineering/agent-skills-guide.md`](docs/engineering/agent-skills-guide.md)。

## 配对后端

- 仓库：`../batch-platform`；REST API 位于 `batch-console-api`，数据库结构和迁移位于 `db`。
- 验证后端行为时直接检查对应 Controller、DTO、权限配置和 OpenAPI，不根据前端猜测契约。
- 后端指南：[`../batch-platform/AGENTS.md`](../batch-platform/AGENTS.md)。

## 分支与交付

- 唯一常驻分支是 `main`；功能、缺陷、测试、文档、CI 和部署改动均从 `main` 建短期分支，经 PR 合入 `main`。
- 分支命名使用 `feature/`、`fix/`、`chore/` 或 `docs/` 前缀。不要另建常驻 `dev` 或部署分支。
- 部署文件属于产品的一部分，与应用代码同在 `main`。
- PR、连续交付链和合并后的 diff 核验按 `git-pr-workflow` 执行；不得把历史授权当作当前合并或删除分支的授权。

## 常用命令

| 命令                                        | 用途                                              |
| ------------------------------------------- | ------------------------------------------------- |
| `npm run dev`                               | 启动 Vite 开发服务器（默认 5173）                 |
| `npm run preflight:changed`                 | 按暂存变更运行提交前检查                          |
| `npm run verify:local`                      | 运行无后端本地门禁，不代表真实业务验收            |
| `npm run test:e2e:reliability`              | 运行无后端确定性性能、长稳与故障注入回归          |
| `npm run check:release-compat`              | 校验构建制品、Service Worker 预缓存与回滚目标兼容 |
| `npm run report:task-performance -- ...`    | 汇总任务性能基线、候选版本与对照报告              |
| `bash scripts/local/fe-acceptance.sh`       | 依赖真实后端的全链路验收                          |
| `npm run gen:api` / `npm run gen:api:check` | 生成或检查前后端 API 类型漂移                     |

测试分层、测试 helper 和案例见 [`docs/testing/README.md`](docs/testing/README.md)；CI 触发、门禁和发布顺序见 [`docs/runbook/ci.md`](docs/runbook/ci.md)。其他命令以 `package.json` 为准。

## 不可违约约束

- **API 类型**：`src/types/api.generated.ts` 由 `../batch-platform/docs/api/console-api.openapi.yaml` 生成，禁止手改。接口变更先更新后端 OpenAPI，再运行 `npm run gen:api`。
- **API 客户端**：请求统一走 `src/api/client.ts` 导出的客户端方法；除 `src/api/**` 外禁止运行时导入 `axios`（允许 `import type`），禁止在业务层绕过拦截器（ESLint + `check:architecture` 强制拦截）。
- **租户切换**：依赖当前租户的数据加载使用 `useTenantReload(loadFn)`；TanStack Query 将租户标识纳入 `queryKey`。视图层禁止将 TanStack Query 的原始 `isPending` 直接绑定为加载/禁用态而不叠加租户或 `enabled` 守卫（v5 在 `enabled=false` 时 `isPending` 恒为 `true`，会导致无租户态无限骨架屏；由 `check:ui-antipatterns` 全仓强制拦截 `vue-query-raw-is-pending`，确需例外须注明 `query-pending-ok:`）。
- **样式、内容舞台与视口高度守卫**：全站桌面页面以「外层 `.workspace-card` 恒定满屏高 + 内层封闭圆角 `1px` 内容舞台 + 左/右/底三边等距 `12px` 留白」为统一视觉基线；非表格卡片流/空态页统一复用 `src/styles/app.css` 公共原语 `.workspace-stage`（含 `.workspace-stage--center` / `.workspace-stage__body` / `.workspace-stage__pager`），禁止页面在 `.el-tabs__content` 上私自施加 `border` 或非零 `padding`（`tabs-content-extra-chrome`，例外 `tabs-content-chrome-ok:`），禁止覆写 `.workspace-card` 为 `flex: 0 0 auto` 收缩高度导致切页跳动（`workspace-card-auto-height-shrink`，例外 `workspace-card-height-ok:`）。同时禁止无直接子代限定符的后代 `:deep(.el-card__body)` 清零内边距或覆写共享卡片基元（须改用 `:deep(> .el-card__body)` 防止击穿嵌套 `<MetricCard>`/`<el-card>`，`deep-card-body-padding-descendant`，例外 `card-body-padding-ok:`），禁止桌面业务视图/组件硬编码固定 `height: ...calc(100vh|100dvh - ...)`（忽略 `NoTenantBanner` 等动态顶栏导致底栏裁切与双滚动条，须改用 flex 高度链，`hardcoded-viewport-height-calc`，画布/分栏例外 `viewport-calc-ok:`）。上述静态守卫均接入 `check:ui-antipatterns`，并由 `check:ui-harness`（`FE_UI_HARNESS`）在 `pr-gate` 与 `full-ci-gate` 巡检代表路由（含无套框、三边齐平、空态有框、主卡满高连续性、无租户态与卡片/操作栏不裁切不变量）。
- **认证与权限**：认证由后端 HttpOnly Cookie 契约处理；前端不读取或持久化 token、禁止自行构造或读取 `Authorization` 请求头（ESLint 强制拦截）。前端权限只控制体验，后端负责授权裁决。
- **HTML 安全**：禁止 `v-html`、`outerHTML`、`insertAdjacentHTML`、`document.write`；需要呈现 HTML 时使用 `v-safe-html`，手动写入 `innerHTML` 仅允许清空 `''` 或经 `purifyHtml()` 净化（ESLint 强制拦截）。后端返回内容也视为不可信输入。
- **JSON 与大整数安全**：桌面与移动业务视图及 `src/api/**` 客户端（`.vue`/`.ts`）禁止裸用 `JSON.parse`，统一改用 `safeParseJson` / `parseJsonSafe` 保留 `>2^53` 雪花 ID 精度（确无大整数的本地深拷贝须注明 `/* json-parse-safe: 原因 */`，由 `check:ui-antipatterns` 全仓强制拦截；所有门禁豁免注释须附 ≥ 3 字有效原因）。
- **类型安全与零告警**：禁止 `any`、禁止 `@ts-ignore` / `@ts-nocheck`（`@ts-expect-error` 须附 ≥6 字说明）、生产代码禁止非空断言 `!.`；`npm run lint:check` 强制 `--max-warnings=0`。
- **用户文案与语言包**：所有用户可见字符串使用 `t('namespace.key')`；`zh-CN` 与 `en-US` 保持 key 一致（`check:i18n`）。语言包主文件单文件上限 4800 行，大命名空间按领域拆为独立配对 `*.zh-CN.ts` / `*.en-US.ts` 模块。
- **样式、组件与无障碍**：遵循 [`docs/engineering/design-tokens.md`](docs/engineering/design-tokens.md)、桌面交互规范 [`docs/engineering/ui-interaction-conventions.md`](docs/engineering/ui-interaction-conventions.md) 与移动端范式 [`docs/engineering/mobile-ui-paradigm.md`](docs/engineering/mobile-ui-paradigm.md)。桌面端主/成功/警告按钮、分页当前页与分段单选统一沿用 `src/styles/app.css` 全局 `color-mix` 磨砂浅底降噪与表格行操作非焦点退后，禁止页面自定义大面积实心主色/绿/橙色块配反白文字（图表数据可视化与 `.el-button--danger` 显式豁免，确需例外须注明 `/* solid-accent-ok: 原因 */`，由 `check:css-tokens` 强制拦截）。非 Token/图表样式禁止硬编码 `#hex`、禁止无替代焦点环的 `outline: none/0`、禁止正文字号 `< 11px`（微缩缩略图例外须注明 `/* font-size-micro-ok: 原因 */`）、`<el-tooltip>` 包裹按钮须传 `:trigger-keys="[]"`、禁止 `show-overflow-tooltip` 与 `CopyableText` 叠用及业务裸 `<el-pagination>`、禁止桌面业务视图私自给 `.el-tabs__header` 加 `border-bottom` 或对 `.query-form`/`.*-query` 覆写非 `--page-block-gap` 的自定义下边距（三层纵向间距分组以 `docs/engineering/ui-interaction-conventions.md` 为唯一事实源，`custom-query-bar-margin-bottom` 强制拦截，例外 `query-gap-ok:`；`ListPageQueryBar` 在窄屏自动将溢出筛选项收进「更多筛选」Popover 保持单行）、桌面页顶栏/查询条/工作区主操作栏（`PageHeader`、`ListPageQueryBar`、`.workspace-card__bar-right`、`.run-topbar__actions`、`.job-detail-topbar__actions`）与浮层底栏（`#footer`）按钮统一使用默认高度 `--control-height-md`，禁止混用 `size="small"`（浮层底栏由 `overlay-footer-small-button` 拦截，例外 `overlay-footer-size-ok:`）或在页面样式中硬写 `.el-button` 固定像素高度（表格行操作 `.table-actions` 统一 `size="small"`；确需例外须注明 `button-size-ok:` / `button-height-ok:`）、浮层正文禁止再套 `.form-panel` 灰卡片框（`overlay-body-form-panel`，例外 `overlay-form-panel-ok:`），短申请表单统一用居中 `FormDialog`，单表格查看抽屉统一用 `DetailDrawer` 语义档位（`sm`/`md`/`lg`/`xl`）并启用 `fill-body` 撑满剩余高度（小屏/短视口自动回退纵滚）、禁止对表单输入控件设置固定 `max-width` 或在非行内表单内写死 `query-w-120..360`/内联固定宽度（日期/下拉/数字/级联控件在弹窗、抽屉及独立顶置表单内一律 100% 撑满列宽对齐；`<el-input-number>` 统一 `controls-position="right"` 且数值左对齐；`<el-descriptions>` 统一全局 `120px` 标签列与 `table-layout: fixed`，禁止私自覆写 `label-width`）、移动端禁止原生 `<select>` / 桌面 DAG 嵌入 / 直接导入桌面 `@/views/**/*.vue` 或嵌入桌面重型容器（`el-table` / `el-descriptions` / `el-pagination` / `el-tabs` / `el-form` / `SectionCard` / `ListPageQueryBar` / `PageHeader` / `ProTable` / `TablePagerBar` / `EChart`，确需三屏共用须注明 `mobile-desktop-view-ok` / `mobile-desktop-widget-ok`） / 路由页顶层多根节点或 `v-if/v-else` 双组件根 / `<Teleport to="body">` 脱离 `.mobile-layout` 作用域（确需自包含样式须注明 `mobile-teleport-ok`） / 覆盖 `.m-tabs` 吸顶定位 / 列表卡片平铺非 `mobile-pill` 的 `<AiTroubleshootButton>`（`mobile-card-inline-ai-btn`，例外 `mobile-ai-btn-ok:`） / 叠卡漏 `:inert` 与 `:aria-hidden`（`check:css-tokens` 与 `check:ui-antipatterns` 全仓零存量强制拦截）。
- **代码约定与规模预算**：解释性注释用中文；Vue 组件使用 PascalCase，composable 使用 `useXxx`；禁止在 `.vue`/`.ts` 留 `console.log` 或添加 emoji（用户明确要求除外）。基础层零反向依赖页面层（`check:architecture`），生产表达式禁止 3 层嵌套调用（`check:readability-calls` 全仓强制拦截），非语言包单文件上限 1200 行（≥1080 行触发预警，`check:maintainability`）。其余细则见 [`docs/engineering/code-readability-governance.md`](docs/engineering/code-readability-governance.md)。
- **三层防线对齐**：新增或收紧静态规约时，必须同步更新编码约束（`AGENTS.md`）、检查技能（`.agents/skills/`）与自动化门禁/CI（`eslint.config.js`、`scripts/verify-governance.sh`、`scripts/local/preflight-changed.mjs`、`docs/runbook/ci.md`），不留“文档写了但门禁没拦”或“门禁拦了但指南漏写”的断层。
- **列表分页**：默认每页 15 条，选项使用 `[15, 30, 50, 100]`；确有业务差异时应有明确依据。
- **并发写与读保护**：审批、告警、日历窗口、配置等写操作按 `tenantId::对象标识` 加锁，同一目标重复点击与单笔/批量互斥，提交前复核租户、账号、权限、写冻结与目标；锁在 `finally` 释放，超时或结果未知先核实不自动重放，读请求的“最新请求生效”不套用到写操作。细则见 [交互约定](docs/engineering/ui-interaction-conventions.md) 与 [数据响应式治理](docs/engineering/data-reactivity-governance.md)。
- **枚举解析**：前端展示统一走 `useEnumLabel`（i18n 词条 → 后端 `metaEnums` 标签 → 原始值），桌面/移动保持同一顺序；提交、路由与接口继续使用真实枚举值。
- **时间展示统一格式化**：所有后端瞬时时间戳字段展示统一走 `<DatetimeText>` / `<DatetimeColumn>` 或 `src/utils/datetime.ts`（`fmtDatetime` 等），通用摘要组件 `StructuredSummaryList` 自动识别 ISO-8601 Instant 并按当前展示时区格式化；禁止模板插值、`:title` 悬停提示或裸 `<el-table-column prop="...At" />` 直接吐原始 ISO 字符串（`raw-datetime-in-template`，确需例外须注明 `raw-datetime-ok:`，由 `check:ui-antipatterns` 全仓零存量强制拦截）。
- **长期规范与视觉红线**：响应式、数据响应式、公共复用与个性化分别遵循 [响应式治理](docs/engineering/responsive-layout-governance.md)、[数据响应式](docs/engineering/data-reactivity-governance.md)、[公共能力抽取](docs/engineering/frontend-reuse-governance.md)、[个性化](docs/engineering/personalization.md)；`1440×900` 基准视觉不变，不得借治理修改 UI/交互。看板局部缩放（`.fit-dashboard`）系数 ≥ `0.85`、正文/控件文字 ≥ `11px`、可交互命中区 ≥ `24×24` CSS px，否则回退自然纵向滚动。`prefers-reduced-motion` 下循环动效（含侧栏状态点脉冲）须停止并保留静态状态。
- **任务性能采集**：排障、审批、文件到达的耗时/失败率统一经 `src/utils/taskPerformance.ts` 复用 logger/telemetry，仅允许固定枚举字段；禁止记录原始搜索词、单据内容、租户标识或认证信息，采集失败不得阻塞业务；开发全量、生产抽样 25%，会话上限 120 条。发布兼容检查与确定性可靠性回归见 `scripts/check-release-compatibility.mjs`、`playwright.reliability.config.cjs`。

## 测试边界

- 移动页面不重复编写自动化测试；业务逻辑由共享模块和桌面测试覆盖。若移动端引入独立业务逻辑或出现移动端专属回归，应为该逻辑/缺陷补针对性测试。
- Playwright 的运行范围和环境以 [`docs/runbook/ci.md`](docs/runbook/ci.md) 与 `playwright.config.cjs` 为准；不要把 mock/fixture 验证描述成真实后端验收。`playwright.reliability.config.cjs` 只跑无后端确定性性能/长稳/故障注入用例，不替代真实后端、真机或隔离环境 PWA/回滚演练。
- 视觉回归基线 `npm run test:e2e:visual` 固定审批操作列、审批查询栏、作业进度条、危险确认、手机叠卡与登录入口；禁止自动更新截图基线，差异须人工复核并记录原因、影响状态与回退点。无条件跳过须按 `quarantine: issue=... owner=@... expires=YYYY-MM-DD` 登记并由 `check:test:quarantine` 守护，隔离项不计通过。
- 写测试前阅读 [`docs/testing/README.md`](docs/testing/README.md)，复用既有 helper 和测试约定。
- 行为变更优先先写能表达用户可观察验收条件的测试，并在可行时确认目标测试先因该行为失败，再实现；按风险选最小有效层级，状态/异步/契约优先组件或真实浏览器路径。文档、格式和纯机械变更不强制测试先行。测试执行范围按用户请求和对应 Skill 决定。
- **严禁为了测试假绿而破坏或削弱业务逻辑与交互设计（红线）**：测试失败时必须先区分「真实业务/契约缺陷」与「旧测试未适配已确认的新版交互」；不得通过回退正常业务功能、放宽校验、删减需求或弱化断言来换取测试通过。
- 测试输入与配置优先复用权威来源和共享 fixture；契约断言保留独立预期值，避免实现与期望同源而漏检漂移。Vitest、Playwright 和 storage-state 脚本中的持久化键、平台服务地址及 localStorage 桩由 `check:test-fixture-sources` 守护。详见 [`docs/testing/README.md` §9.1](docs/testing/README.md#91-测试数据与配置来源)。

## 目录速查

```text
src/api/          REST 客户端与查询适配
src/components/   共用组件和表单助手
src/composables/  跨页面组合逻辑
src/layout/       桌面布局
src/layout-mobile/ 移动布局
src/locales/      中英文词条
src/router/       桌面与移动路由
src/stores/       Pinia 状态
src/styles/       全局样式和 design token
src/types/        手写类型与生成 API 类型
src/views/        桌面页面
src/views-mobile/ 移动页面
```
