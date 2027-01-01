# 变更记录(Agent 规范条款变化)

> 本文件只记录 **Agent 指南规范条款本身** 的变化(项目结构 / 构建命令 / 架构约束 / 编码红线 / i18n / 测试范围等文档自身内容变动)。
>
> Feature 完成、bug 修复、运维操作、临时数据动作等项目演进信息**不要**写到这里 —— 那些以 git commit + PR 描述 + 对应模块文档(`docs/engineering/*.md` / `docs/runbook/*.md` / `docs/reports/*.md`)为权威记录。
>
> 按日期倒序,使用绝对日期(`YYYY-MM-DD`)。

### 2027-01-01

- **浮层分组视觉基线、满高表格抽屉与底栏按钮三层防线对齐**：
  - 在 [`docs/engineering/ui-interaction-conventions.md`](engineering/ui-interaction-conventions.md) 明确桌面端四类浮层视觉与高度基准：短申请表单统一用居中 `FormDialog` 自适应高度、单表格查看抽屉统一用 `DetailDrawer` 语义档位（`sm`/`md`/`lg`/`xl`）+ `fill-body` 撑满剩余高度（窄屏 `<= 640px` / 短视口 `<= 540px` 自动回退自然纵滚），所有浮层操作按钮统一锚定在 `#footer`（左侧 `.overlay-footer-extra` 放辅助说明/跳转/重置，右侧固定次操作在左、主操作在右，统一默认高度 `--control-height-md`）。
  - 在 `scripts/lib/ui-antipatterns-guard.mjs` 新增两项全仓零存量守卫：`overlay-footer-small-button`（拦截浮层 `#footer` 按钮混用 `size="small"`，例外 `overlay-footer-size-ok:`）与 `overlay-body-form-panel`（拦截在 `FormDialog` / `FormDrawer` / `DetailDrawer` 正文内嵌套 `.form-panel` 灰卡片框，例外 `overlay-form-panel-ok:`），同步补齐 `scripts/tests/ui-antipatterns.test.mjs`、[`AGENTS.md`](../AGENTS.md)、[frontend-ui-ia-review](../.agents/skills/frontend-ui-ia-review/SKILL.md) 与 [`docs/runbook/ci.md`](runbook/ci.md)。

### 2026-12-31

- **桌面端三层纵向间距分组与移动端三层 AI 入口三层防线对齐**：
  - 在 [`docs/engineering/ui-interaction-conventions.md`](engineering/ui-interaction-conventions.md) 集中登记「桌面端三层纵向间距分组（外层画布级 `8px` / 工作区顶栏边界 / 卡片内区块级 `var(--page-block-gap)`）」唯一事实源，与 [`docs/engineering/mobile-ui-paradigm.md`](engineering/mobile-ui-paradigm.md) §2.4 移动端三层 AI 入口分级呼应；不散落重复文档。
  - 在 `scripts/lib/ui-antipatterns-guard.mjs` 新增两项全仓零存量守卫：`custom-query-bar-margin-bottom`（拦截桌面视图/组件对 `.query-form` / `.ops-filter-toolbar` / `.*-query` 覆写非零且非 `var(--page-block-gap)` 的下边距，例外 `query-gap-ok:`）与 `mobile-card-inline-ai-btn`（拦截移动端页面平铺非 `mobile-pill` 形态的 `<AiTroubleshootButton>`，例外 `mobile-ai-btn-ok:`），同步补齐 `scripts/tests/ui-antipatterns.test.mjs`、[`AGENTS.md`](../AGENTS.md) 与 [frontend-ui-ia-review](../.agents/skills/frontend-ui-ia-review/SKILL.md)。
- **轻量防回归门禁补充（零误报/不硬拦）**：
  - 在 `scripts/lib/css-tokens-guard.mjs` 新增 `hover-scrollbar-color-jitter` 拦截 `:hover/:focus` 块内声明 `scrollbar-color`（防 Chromium 121+ 禁用 `::-webkit-scrollbar` 引发整页宽度跳动，自动放行 Firefox `@supports not selector(::-webkit-scrollbar)` 回退与 `scrollbar-color-ok:` 豁免），同步补齐 `scripts/tests/css-tokens.test.mjs`。
  - 在 `scripts/check-table-widths.mjs` 新增表头/内容对齐错位（`header-align !== align`）阻断检查，并对非选择/展开/序号/开关列的 `align="center"` 输出非阻断提醒（不硬拦构建），同步补齐 `scripts/tests/table-widths.test.mjs`。
- **UI 与交互细节规范条款补充**：
  - 在 [`docs/engineering/ui-interaction-conventions.md`](engineering/ui-interaction-conventions.md) 与 [`docs/engineering/datetime-contract.md`](engineering/datetime-contract.md) 同步沉淀本轮交互打磨基线：图表空态默认隐藏空坐标轴消除残轴、指标对比胶囊三态分层（微图标/持平退后/无数据去胶囊）、一次性密钥弹窗默认遮罩与单行一体式控件、全局危险确认弹窗左置标题微图标与危险红按钮保护、轻元数据列表去冗余详情抽屉与行内轻改名、桌面顶栏三档渐进收缩（`<=1240px`/`<=1060px`/`<=880px`）与窄屏用户菜单兜底入口，以及桌面表格列对齐规范（Header follows cell：文本/状态/时间/操作左对齐、数值右对齐、仅选择/展开/序号/纯开关列居中）。
- **时间展示统一格式化三层防线加固**：
  - 在 `scripts/lib/ui-antipatterns-guard.mjs` 新增全仓零存量规则 `raw-datetime-in-template`，拦截模板插值、`:title` 悬停提示与无 `formatter`/slot 的裸 `<el-table-column prop="...At" />` 直接输出原始后端时间戳字段（例外须注明 `raw-datetime-ok:`），同步补齐 `scripts/tests/ui-antipatterns.test.mjs` 正反例、[`AGENTS.md`](../AGENTS.md) 与 [frontend-ui-ia-review](../.agents/skills/frontend-ui-ia-review/SKILL.md)。
- **统一内容舞台原语与切页视觉连续性三层防线加固**：
  - 在 `src/styles/app.css` 沉淀 `.workspace-stage`（含 `--center` / `__body` / `__pager`）非表格内容舞台公共原语，确立桌面端「外层 `.workspace-card` 恒定满屏高 + 内层封闭圆角 `1px` 内容舞台 + 左/右/底三边等距 `12px` 留白」黄金视觉基线。
  - 在 `scripts/lib/ui-antipatterns-guard.mjs` 新增两项全仓零存量守卫：`tabs-content-extra-chrome`（禁止页面样式为 `.el-tabs__content` 添加 `border` 或非零 `padding`）与 `workspace-card-auto-height-shrink`（禁止将 `.workspace-card` 覆写为 `flex: 0 0 auto` 收缩高度导致切页跳动），同步补齐 `scripts/tests/ui-antipatterns.test.mjs`。
  - 在 `e2e/ui-invariant-harness.spec.ts` 扩展 29 条代表桌面路由，新增 `tabs-content-extra-border`、`tabs-content-edge-misaligned`、`workspace-unframed-empty-state` 与 `workspace-card-height-drop` 四项运行时连续性不变量；同步更新 [`AGENTS.md`](../AGENTS.md) 与 [frontend-ui-ia-review](../.agents/skills/frontend-ui-ia-review/SKILL.md)。
- **三层防线 UI 守卫与 CI 不变量巡检加固**：
  - 在 `scripts/check-ui-antipatterns.mjs` 扩展 `.css` 文件扫描，并在 `scripts/lib/ui-antipatterns-guard.mjs` 新增 3 项全仓零存量规则：`deep-card-body-padding-descendant`（禁止无直接子代 `>` 的后代 `:deep(.el-card__body)` 清零内边距或覆写 `SectionCard`/`MetricCard`）、`hardcoded-viewport-height-calc`（禁止桌面视图/组件硬编码固定 `height: ...calc(100vh|100dvh - ...)` 忽略动态顶栏）与 `vue-query-raw-is-pending`（禁止视图层直接将 TanStack Query 原始 `isPending` 绑定为加载/禁用态而不叠加租户/`enabled` 守卫），同步补齐 `scripts/tests/ui-antipatterns.test.mjs` 正反例。
  - 在 `e2e/ui-invariant-harness.spec.ts` 与 `e2e/support/ui-harness-mocks.ts` 补齐代表桌面路由（`/jobs/definitions`、`/workers/management?tab=fingerprints`、`/config/management?tab=sync`、`/system/settings?tab=maintenance`、`/governance/windows`）、卡片内边距/容器裁切/原生滚动条槽宽不变量及 `1280×720`/`820×900` 无租户 + `NoTenantBanner` 专项巡检，并将 `FE_UI_HARNESS`（`UI_HARNESS_USE_PREVIEW=1 npm run check:ui-harness`）接入 `.github/workflows/pr-gate.yml` 与 `.github/workflows/full-ci-gate.yml` 的 Reliability 分片 2 及分片输入指纹清单（`scripts/ci/compute-pr-shard-hash.mjs`）；同步更新 [`AGENTS.md`](../AGENTS.md)、`docs/runbook/ci.md`、`docs/engineering/ui-interaction-conventions.md`、`docs/testing/README.md` 与前端技能文档。

### 2026-12-30

- **前端测试、数据流与 UI 审查技能定点增强（`GOV-SKILL-1230-01` FE-02）**：
  - [frontend-testing-ci](../.agents/skills/frontend-testing-ci/SKILL.md)：新增「写操作闭环断言与功能映射维护」口径，明确写操作四段式断言（目标上下文→请求载荷/幂等键→服务端持久状态/权威回读→刷新一致）、取消无写入与回读失败禁弹成功提示等反例、页面入口/权限/字段变化触发的功能→用例映射维护规则，以及五层证据边界（单测/受控模拟、无后端桌面、无后端窄屏/移动视口、真实后端、真机缺席明示）。
  - [frontend-state-data-flow](../.agents/skills/frontend-state-data-flow/SKILL.md)：补充多维上下文读请求归属校验、`watch(..., { immediate: true })` 前置 `ref` 声明防首帧 TDZ 规则，以及写后权威回读失败禁止弹出成功提示的约束。
  - [frontend-ui-ia-review](../.agents/skills/frontend-ui-ia-review/SKILL.md)：补充窄屏抽屉与二次确认弹层的滚动/降列/按钮入屏可达性核对、桌面窄屏 vs 移动路由 vs 真机分层记录，以及视觉基线只读防篡改口径。

### 2026-12-29

- **规范门禁漏洞修复与三层防线加固**：
  - 修复 `eslint.config.js` 本地读取 `src/types/auto-imports.d.ts` 导致的本地/CI `no-undef` 漂移，去重 `no-restricted-syntax` 规则块，并新增生产代码硬写 `localStorage`/`sessionStorage` 字符串键名拦截（强制走 `STORAGE_KEYS`）。
  - 在 `scripts/lib/ui-antipatterns-guard.mjs` 与 `scripts/lib/css-tokens-guard.mjs` 统一强制豁免注释原因 ≥ 3 字符；补齐桌面顶栏/查询条/工作区主操作栏禁混用 `size="small"`（`desktop-primary-bar-small-button`）、表格行 `.table-actions` 漏 `size="small"`（`desktop-table-action-non-small-button`）、模板属性裸中文、内联 `style` 硬写 `#hex`（`inline-style-hardcoded-color`）、源码 emoji（`emoji-in-source`）与页面样式硬写 `.el-button` 固定高度（`el-button-fixed-height-override`）全仓零存量守卫，同步修复 `form-control-fixed-max-width` 规则行号偏移与 `preflight-changed.mjs` 脚本触发范围。

### 2026-12-28

- 在 [AGENTS.md](../AGENTS.md) 第 8 项核心原则中补充「上下文连续，切换自然」要求：切换租户工作环境时保留用户当前任务、适用筛选与操作习惯，隔离原租户对象上下文并自动恢复合理落点，仅在存在风险时要求确认。
- 在 [AGENTS.md](../AGENTS.md) 中明确前端设计与验收的八项核心原则。统一办理流程并保留多处联动引导，明确职责边界、操作一致性与结果追踪，同时要求默认简单、状态清晰、操作安全可恢复、围绕用户任务减少打扰。

### 2026-12-27

- **明确「禁止为测试假绿破坏业务」红线**：在 [`AGENTS.md`](../AGENTS.md) 测试边界中新增硬性约束，要求测试失败时先区分真实业务/契约缺陷与旧测试未适配已确认的新版交互，禁止通过回退正常业务功能、放宽校验、删减需求或弱化断言来换取测试通过。

### 2026-12-26

- **移动端防桌面组件硬塞与结构性质量门禁（三层防线对齐）**：在 `scripts/lib/ui-antipatterns-guard.mjs` 新增 5 条全仓零存量移动端规则：`mobile-desktop-view-vue-import`（禁止直接导入桌面 `@/views/**/*.vue`）、`mobile-desktop-heavy-widget`（禁止嵌入 `el-table` / `SectionCard` 等桌面重型容器）、`mobile-view-single-root`（路由页顶层必须单一稳定根节点防止 `<Transition>+<KeepAlive>` 切页叠影）、`mobile-teleport-to-body`（禁止脱离 `.mobile-layout` 作用域导致移动端 Token 丢失，支持 `mobile-teleport-ok` 豁免）与 `mobile-tabs-position-override`（禁止覆盖 `.m-tabs` 吸顶悬浮），同步更新 [`AGENTS.md`](../AGENTS.md) 与单测 `scripts/tests/ui-antipatterns.test.mjs`。
- **登录主按钮统一纳入磨砂浅底降噪基线**：移除 `AGENTS.md`、`docs/engineering/design-tokens.md`、`docs/engineering/ui-interaction-conventions.md` 与 `common-ui-checks.md` 对 `.login-submit` 的实心豁免，桌面与移动登录按钮统一沿用 `color-mix` 磨砂浅底（浅色 17% / 暗色 20%）。
- **折叠动效 Token、Tooltip 方位矩阵、智能右键菜单与 Skill 检查表同步**：
  - [设计 Token 治理](engineering/design-tokens.md)补充统一面板折叠动效令牌（`--motion-collapse-duration` / `--motion-collapse-ease`）与暗色 `.el-popper` 边框增强口径；
  - [控制台交互约定](engineering/ui-interaction-conventions.md)补充「全局智能右键菜单与划词问 Otto」、`JsonPreview` 根节点与 `<= 10` 项第一层容器智能展开、同页状态高亮/双形态诊断工作台口径及共享入口登记；
  - [UI 常见问题检查表](../.agents/skills/frontend-ui-ia-review/references/common-ui-checks.md)同步 `UI-05`（表单输入对齐、`controls-position="right"` 与 `el-descriptions` 标签列）与 `UI-06`（Tooltip 方位矩阵与暗色描边），闭合表单与提示规范三层防线。

### 2026-12-25

- **全站表单输入与展示对齐规范及静态门禁（三层防线对齐）**：
  - 移除 `src/styles/element-override.css` 中对单值 `.el-date-editor` 施加的 `max-width: 322px` 截断，并将弹窗/抽屉的表单控件 `width: 100%` 规则扩展至全部独立 `.el-form--label-top:not(.el-form--inline)` 表单（覆盖 `el-select`、`el-date-editor`、`el-input-number`、`el-cascader`、`el-autocomplete`、`el-tree-select`）；统一 `.el-input-number.is-controls-right` 与 `.el-textarea__inner` 左侧 `--input-px` 对齐及数值左对齐，并将 `.el-descriptions.is-bordered .el-descriptions__table` 全局升级为 `width: 100%; table-layout: fixed`；同步清理 `JobMonitoringFields.vue` 3 处缺 `controls-position="right"` 与 `UserRole.vue` 私自覆写 `:label-width="104"`；
  - 在 `scripts/lib/css-tokens-guard.mjs` 新增全仓零存量规则 `form-control-fixed-max-width`，在 `scripts/lib/ui-antipatterns-guard.mjs` 新增 `form-control-fixed-width-in-vertical-form`、`input-number-missing-controls-right`、`descriptions-label-width-override` 三项全仓零存量规则并补齐正反例单测（`scripts/tests/css-tokens.test.mjs`、`scripts/tests/ui-antipatterns.test.mjs`）；同步更新 [`AGENTS.md`](../AGENTS.md) 与 [控制台交互约定](engineering/ui-interaction-conventions.md)。
- **主面板容器间距全局 Token 收口、Tab 底线门禁与查询栏单行溢出 Popover（三层防线对齐）**：
  - 在 `scripts/lib/ui-antipatterns-guard.mjs` 新增全仓零存量规则 `custom-tab-header-border`（阻断桌面业务视图私自给 `.el-tabs__header` 加 `border-bottom`，支持 `/* tab-header-border-ok: 原因 */` 显式豁免），并在 `scripts/local/verify-responsive-chrome.mjs` 增补 `.query-form` 间距 `5px~11px` 与 `.pill-tabs > .el-tabs__header` 零底线像素断言；
  - 统一 `src/styles/app.css`（`.pill-tabs`、`.embedded-tab-pane`、`.query-form + *` 防双倍叠加）与 `ProTable.vue` 工具栏间距至 `--page-block-gap` / `--workspace-bar-my-bottom`，并在 `ListPageQueryBar.vue` 实现方案 A（窄屏溢出筛选项自动收进「更多筛选」Popover 保持单行）；同步更新 [`AGENTS.md`](../AGENTS.md)。
- **桌面控件色彩降噪与表格行操作视觉克制基线（三层防线对齐）**：
  - [设计 Token 治理](engineering/design-tokens.md#控件色彩降噪与视觉克制基线) 新增「控件色彩降噪与视觉克制基线」，固化全站 `.el-button--primary`/`--success`/`--warning`、分页当前页与 `.el-radio-button.is-active` 的全局 `color-mix` 磨砂浅底规范（浅色 13%~14% / 暗色 18%~20%，浮层底部主按钮 17% + `font-weight: 600`）、表格行内操作非焦点 `opacity: 0.72` 退后与悬停/选中/聚焦亮出规则，并明确图表数据可视化、`.el-button--danger` 与 `.login-submit` 的豁免边界；
  - 在 `scripts/lib/css-tokens-guard.mjs` 新增全仓零存量规则 `solid-accent-button-block`（阻断桌面业务/组件/布局手写实心主/成功/警告色块配反白文字，支持 `/* solid-accent-ok: 原因 */` 显式豁免）并补齐正反例单测（`scripts/tests/css-tokens.test.mjs`）；
  - 同步更新 [控制台交互约定](engineering/ui-interaction-conventions.md)、[`AGENTS.md`](../AGENTS.md) 与 [UI 常见问题检查表](../.agents/skills/frontend-ui-ia-review/references/common-ui-checks.md)（`UI-02` / `UI-03`）。

### 2026-12-24

- **前端 UI/UX/i18n 静态门禁缺口补齐（三层防线对齐）**：
  - 在 `scripts/lib/css-tokens-guard.mjs` 新增 `font-size-below-min`（阻断 `0 < font-size < 11px`，清零全仓 31 处存量）与 `infinite-animation-without-reduced-motion`（阻断缺少 `prefers-reduced-motion: reduce` 退场的循环动效，修复 3 处存量）；
  - 在 `scripts/lib/ui-antipatterns-guard.mjs` 新增 `raw-chinese-in-template`（阻断业务模板裸写中文漏走 `t()`）；
  - 将现成未接入总控的 `npm run check:table-widths`（119 张表格列宽预算）接入 `scripts/verify-governance.sh` 与 `scripts/local/preflight-changed.mjs`；补齐正反例单测并同步 [`AGENTS.md`](../AGENTS.md)。

### 2026-12-23

- **EX02 规范残留口径清理与真实后端复核沉淀**：同步移除 [`AGENTS.md`](../AGENTS.md) 及 `frontend-governance-entry`、`frontend-i18n-accessibility`、`frontend-ui-ia-review` Skill 中“EX02 为待决策例外 / `test.fixme` 隔离”的旧备注（已于 `#544` 正式实施关闭）；新增 [2026-12-23 真实后端完整复核记录](reports/2026-12-23-real-backend-governance-verification.md) 并登记至文档索引。
- 2026-12-23：`fix/uiux-phase2-baseline-gaps` 补齐 `usage-summary` 确定性 Mock 使全量 UI Harness 本地 10/10 通过；新增第二阶段基线第 5 节与 `assets/ui-ux-phase2-round2-2026-12-23/`，记录三任务 Mock 点击链、P-01～P-07 改前/改后对照、文件 KPI 深链未筛选等发现；P-02/P-06 局部待补，未改 UI/交互。
- **第二阶段 UI/UX 决策与个性化服务端范围**：[UI/UX 第二阶段方案](engineering/ui-ux-governance.md)第 5 节记录用户确认“只取证、建基线、暂不改版”，补登记已合入的运营总览 P-01～P-07（已实施、对照待补），并修正 EX01/EX02 本地已整改状态与本地/真实环境基线分层；[个性化定制](engineering/personalization.md)记录 ⑩ 服务端契约/租户策略/跨端同步暂缓、不新增后端 API；同步待决策清单与文档索引。[决策清单](reports/2026-12-23-pending-verification-decisions-backend.md#2026-12-23-第二批决策36)
- **EX02 动效降级、MPickerSheet 焦点与租户列表规范更新**：[交互约定](engineering/ui-interaction-conventions.md)关闭 EX02 待决策例外并记录移动底部选择器焦点进入/归还；[移动端范式](engineering/mobile-ui-paradigm.md)补充 `MPickerSheet` 焦点约定；[个性化](engineering/personalization.md)记录多标签页同步暂缓决策；[数据响应式治理](engineering/data-reactivity-governance.md)记录 `WorkflowDefinitionList`/`JobDefinitionList` 移除 `filters.tenantId` 覆盖并取当前租户快照；[响应式治理](engineering/responsive-layout-governance.md)记录 Outbox 320px 焦点环修复与 Harness 回归；[组件展示](engineering/component-showcase.md)同步 `MPickerSheet` 焦点行为。详见[待决策清单实施记录](reports/2026-12-23-pending-verification-decisions-backend.md#2026-12-23-决策落盘与实施)。
- **文档索引与状态新鲜度门禁（三层对齐）**：新增 `scripts/check-docs-freshness.mjs`、`scripts/lib/docs-freshness.mjs` 与正反例 `scripts/tests/docs-freshness.test.mjs`（`npm run check:docs-freshness` / `npm run test:docs-freshness`），检查 `docs/engineering/*.md`、`docs/reports/*.md`、`docs/audits/ui-ux` 顶层文档索引覆盖，以及索引行“待实施/实施中/进行中”等状态描述与链接文档完成状态的矛盾。接入 `scripts/local/preflight-changed.mjs`（文档或检查脚本变更）、`scripts/verify-governance.sh`、`.github/workflows/pr-gate.yml` 纯文档路径与 Full CI，并同步 [`docs/runbook/ci.md`](runbook/ci.md)、[`docs/testing/README.md`](testing/README.md)、[`docs/engineering/document-governance.md`](engineering/document-governance.md)、[`docs/engineering/convention-drift-review.md`](engineering/convention-drift-review.md)、[`docs/engineering/script-skill-routing.md`](engineering/script-skill-routing.md) 与 `frontend-docs-release-governance` / `frontend-engineering-governance` / `frontend-testing-ci` Skill；[`AGENTS.md`](../AGENTS.md) 增补文档新鲜度约束。
- **过时设计/UI/交互文档清理**：修正响应式与产品 IA 整改的“待实施”、时刻表视觉重设计“第一期实施中”、键盘快捷键阶段状态、桌面 UI 抽屉复验状态与工程成熟度“当前口径”等过期描述；补齐数据响应式、键盘快捷键、视觉重设计、UI 密度方案与 3 份审计/1 份交付记录索引；为历史审计与 2026-11 验收台账补充“历史/阶段记录”说明，并同步 `docs/testing/README.md` 1–10 测试 Harness 地图。
- **1–10 长期规范与 Skill 沉淀**：把工作树治理形成的长期约束回填到权威原文、Agent Skill 与 `AGENTS.md`：
  - [交互约定](engineering/ui-interaction-conventions.md)新增「写入并发、互斥与结果确认」「枚举、状态与文案解析」「动效与减少动态效果」：按 `tenantId::对象标识` 加锁、单笔/批量互斥、提交前复核、快照提交与 `finally` 释放、未知结果不重放；枚举解析顺序固定为 i18n → `metaEnums` → 原始值且双端一致；`prefers-reduced-motion` 停止循环/位移动效并保留静态状态（EX02 侧栏状态点保留为待决策例外，不改生产样式）。
  - [响应式治理](engineering/responsive-layout-governance.md)新增长期规范摘要（红线、公共层归属、`.fit-dashboard` `0.85`/`11px`/`24px` 下限与回退、`COL_WIDTH` + 2–3 弹性列 + 横滚容器、一屏与移动边界）；[数据响应式治理](engineering/data-reactivity-governance.md)新增长期共享入口与规则（单一加载入口、读写保护边界、游标快照、缓存/SSE、`useAutoRefresh`/KeepAlive 与移动端）。
  - [公共能力抽取](engineering/frontend-reuse-governance.md)新增长期复用边界；[组件展示](engineering/component-showcase.md)新增长期隔离与维护约束；[前端可观测性](engineering/frontend-observability.md)新增任务性能固定字段、采样/隐私/非阻塞、阶段路由绑定、报告校验与可靠性回归边界；[个性化定制](engineering/personalization.md)新增长期规则（作用域、`safeStorage`、旧键迁移、重置保留、四层继承）。
  - [`AGENTS.md`](../AGENTS.md) 增补并发写与读保护、枚举解析、长期规范与视觉红线，以及视觉基线禁止自动更新与 `quarantine` 隔离声明；同步更新 `frontend-state-data-flow`、`frontend-quality-review`、`frontend-ui-ia-review`、`frontend-testing-ci`、`frontend-i18n-accessibility`、`frontend-engineering-governance`、`frontend-docs-release-governance` Skill。完整记录见 [2026-12-23 规范与 Skill 沉淀记录](reports/2026-12-23-worktree-governance-norms-sedimentation.md)。
- **前端任务总入口 Skill**：新增 `frontend-governance-entry`（`SKILL.md` 与 `agents/openai.yaml`），统一收口 1–10 长期规范索引、任务路由、测试 Harness 与门禁/验收边界，按任务分发专项 Skill；明确双仓周期/全域仍走 `cross-repo-governance-review`，单点专项可直接使用对应专项。同步登记 [`AGENTS.md`](../AGENTS.md)、[Agent Skill 使用指南](engineering/agent-skills-guide.md)、[脚本与 Skill 路由](engineering/script-skill-routing.md) 与 `cross-repo-governance-review` 前端职责入口。

### 2026-12-22

- **个性化偏好作用域与重置约定**：[交互约定](engineering/ui-interaction-conventions.md)补充浏览器展示/页面布局偏好与租户 + 用户 + 页面已保存筛选的作用域、旧格式迁移、重置与数据保留边界；[个性化定制评审与实施](engineering/personalization.md)记录四层解析、双端账户页入口与未决策项。
- **性能与可靠性门禁三层对齐**：[`AGENTS.md`](../AGENTS.md) 增补任务性能采集固定字段、采样/隐私/非阻塞红线与可靠性命令；测试 Skill 与部署 Skill 同步 `test:e2e:reliability`、`check:release-compat`、报告校验与隔离环境演练边界；`preflight:changed`、`verify-governance.sh`、`ci.sh`、PR/Full CI 与 [`docs/runbook/ci.md`](runbook/ci.md) 同步接入发布兼容校验、无后端确定性可靠性回归及定时长稳证据 artifact；[`docs/runbook/observability.md`](runbook/observability.md)、[`release-promotion.md`](runbook/release-promotion.md) 与 [`rollback.md`](runbook/rollback.md) 补充任务性能字段/报告命令与回滚制品核对边界。

### 2026-12-20

- **表格列宽门禁、四层语义排版与控制台更新日志发布流程固化**：
  - [设计 Token 治理](engineering/design-tokens.md)新增「四层语义排版与视觉层级」（L1 锚点 / L2 正文 / L3 辅助 / L4 占位，禁止 `opacity` 文本叠灰与硬编码 `11px` 中文小字）；[控制台交互约定](engineering/ui-interaction-conventions.md)补充 `COL_WIDTH` 固定列 `width` 与主体列 `min-width` 规则；`scripts/lib/ui-antipatterns-guard.mjs` 新增全仓零存量规则 `fixed-column-misuses-min-width` 并同步更新 [UI 审查 Skill](../.agents/skills/frontend-ui-ia-review/SKILL.md)。
  - [前端发布晋级](runbook/release-promotion.md)与 [文档与发布治理 Skill](../.agents/skills/frontend-docs-release-governance/SKILL.md) 固化控制台「更新日志（What's New）」发布流程：通过 `npm run release:note -- --version=X.Y.Z` 生成本地 `src/releases/vX.Y.Z.md` 草稿（`draft: true`），人工审阅去草稿态并随同版本 Release PR 合入。

### 2026-12-11

- **编码规约、审查 Skill 与全仓零存量门禁三层闭环对齐**：
  - `AGENTS.md`「不可违约约束」补齐并与自动化门禁 1:1 对齐：明确类型安全与零告警（禁 `any` / `@ts-ignore` / `@ts-nocheck` / 生产 `!.`、`--max-warnings=0`）、非 `src/api/**` 禁运行时导入 `axios`、禁构造/读取 `Authorization` 请求头、禁未净化 `innerHTML` 与 `outerHTML`/`insertAdjacentHTML`/`document.write`、业务视图禁裸 `JSON.parse`（统一 `safeParseJson`/`parseJsonSafe`）、全仓禁裸 `#hex` / 无替代焦点环 `outline: none` / 漏 `:trigger-keys="[]"`、架构层 0 反向依赖例外、单文件 1200 行（≥1080 行预警）与语言包 4800 行拆分上限，并确立编码—检查—门禁三层同步原则。
  - 全仓存量清零后，将 `check:css-tokens`、`check:ui-antipatterns` 与 `check:readability-calls` 默认升级为全仓零存量模式；`eslint.config.js` 与 `lint:check` 固化零 warning、零 `any`、零 `@ts-ignore`、生产零 `!.`、全仓安全 DOM 写入及 HttpOnly Cookie 认证红线；`scripts/local/preflight-changed.mjs` 补齐 `check:ui-complexity`；同步更新 `frontend-engineering-governance`、`frontend-i18n-accessibility`、`frontend-testing-ci` Skill 与 `docs/runbook/ci.md`。

### 2026-12-10

- **桌面与移动端 UI、交互、流体 Token 与审查 Skill 全链路补强（基于 PR #442–#443、#447–#452）**：
  - `AGENTS.md`「样式与组件」并列接入桌面 [控制台交互约定](engineering/ui-interaction-conventions.md) 入口，与设计 Token 和移动端范式保持对等。
  - [控制台交互约定](engineering/ui-interaction-conventions.md)新增「页面工作区、页头与多视口滚动」「三级导航直达与链路回跳」并扩充「字段与列宽」「浮层、抽屉与详情承载范式」「图表与数据空态」「JSON 与结构化内容」「操作前置条件」及共享入口：固化 `.workspace-card` 三段式与撑高链 `min-width: 0`（不覆写 `SplitDetailInspector`）、单行紧凑 `PageHeader` 与 `pageHeaderHubContext`、半屏顶栏保底与 `<= 1024px` 详情降列、`1280×720` 默认约 1020px 列预算/分页入屏/防双重纵滚与窄屏刻意横滚容器（`role="region" tabindex="0"` + `min-width`）、`:has(.row-actions)` 免裁切、`<KeepAlive>` 离页遮罩清理、`commandSubEntries.ts` 三级直达与键盘可访问侧栏浮层、`TraceReturnBar` 诊断回跳、`FormSection` `collapsible`/`v-show` 长表单渐进披露、批量多日录入/行内编辑/24h 重叠轨道/双视图/临期倒计时/悬停聚焦预测预览等范式选型、响应式图表主题与量级分轴/真实分母约束、`JsonPreview` 大整数 `safeParseJson`/深层展开/单框 click 弹层/`JsonTextareaInput` 拖放防穿透、Diff 节点+边完整性、EP 2.7+ `el-select` 聚焦、校验文案动态 getter、按钮 Tooltip `:trigger-keys="[]"` 及禁止 `show-overflow-tooltip` 与 `CopyableText` 叠用。
  - [设计 Token 治理](engineering/design-tokens.md)补充双轴流体排版/间距/浮层/表距令牌（`clamp(..., min(vw, dvh), ...)`）与 2K/超宽屏 `--form-readable-max-w` 行宽上限、四级文字对比度与 `--surface-recessed`/`--syntax-*` 表面层次、单向 280ms View Transition 动效、圆角 `::before` 强调条、表格 `td` 悬停不透明固定列底色、`color-mix` 派生软色令牌、深色 `.pill-tabs > .el-tabs__header` 直接子级作用域约束与 `:focus-visible` 焦点环完整性。
  - [页面命名与导航归属约定](engineering/page-naming-convention.md)的 PR 自检清单补入 Hub 子页签登记 `commandSubEntries.ts` 与 `useRouteTab` 同步项，并修正移动端 4 主 Tab 口径漂移；[UI/UX 审计索引](audits/ui-ux/README.md)补登 `form-table-paradigm-review-2026-12-07.md`。
  - 全面补强 [UI 审查 Skill](../.agents/skills/frontend-ui-ia-review/SKILL.md)（补齐桌面命名/时间契约/枚举元数据/浏览器支持/AI 与维护降级路由、移动端范式与刷新策略入口，以及桌面/移动新建与改造落地顺序）、[UI 常见问题检查表](../.agents/skills/frontend-ui-ia-review/references/common-ui-checks.md)（新增 `UI-19` 移动端 `/m/*` 范式与 Apple Wallet 叠放检查）、[i18n 与可访问性 Skill](../.agents/skills/frontend-i18n-accessibility/SKILL.md)（补齐移动端 `mobile.*` 词条、`useEnumLabel`、`useMobileDialogFocus`、`inert`/`aria-hidden` 与减动效）、[状态与数据流 Skill](../.agents/skills/frontend-state-data-flow/SKILL.md)（补齐看板长表契约与响应式图表主题、移动端 `HOT/WARM/COLD` 刷新、`MPullRefresh`、`collapseAll()` 与按租户 Web Push 解绑）及[测试与 CI Skill](../.agents/skills/frontend-testing-ci/SKILL.md)（补齐异步子模块单测卸载竞态、笔记本至 2K 多视口证据边界与移动端定向单测/无障碍 E2E 入口）。
  - **防腐化 UI 门禁与无后端不变量巡检 Harness 落地**：
    - 新增静态门禁 `npm run check:css-tokens` / `test:css-tokens`（全量校验未定义项目 Token、深色 `.pill-tabs` 后代泄漏与 `--el-fill-color-light` 表面塌陷；增量拦截新增裸 `#hex` 与无替代焦点环 `outline: none`）与 `npm run check:ui-antipatterns` / `test:ui-antipatterns`（全量拦截 `show-overflow-tooltip` + `CopyableText` 叠用、业务裸 `<el-pagination>`、移动端原生 `<select>` / 桌面 DAG 嵌入 / 叠卡缺失 `:inert` 与 `:aria-hidden`；增量拦截 `<el-tooltip>` 按钮漏 `:trigger-keys` 与业务视图原生 `JSON.parse`），均已接入 `scripts/local/preflight-changed.mjs` 与 `scripts/verify-governance.sh`。
    - 新增无后端多视口 DOM 几何、主题与无障碍巡检 Harness（`playwright.ui-harness.config.cjs`、`e2e/support/ui-harness-mocks.ts`、`e2e/ui-invariant-harness.spec.ts`，入口 `npm run check:ui-harness` / `check:ui-harness:full`，支持 `UI_HARNESS_ROUTES` 增量过滤并输出 `playwright-report/ui-invariant-summary.json`），同步更新 `docs/engineering/script-skill-routing.md`、`docs/engineering/convention-drift-review.md`、`docs/runbook/ci.md` 与 UI/工程/测试 Skill 的执行入口。

### 2026-12-06

- **移动端开发范式**：新增长期规范 [移动端 UI、信息架构与交互开发范式](engineering/mobile-ui-paradigm.md)，并在 `AGENTS.md`、`docs/README.md`、`docs/engineering/README.md` 登记权威入口；沉淀 4-Tab 壳层与徽章语义、卡片密度与底部紧凑胶囊操作栏、Apple Wallet 方案 A 物理叠放抽文件（`useWalletStack` + 3D 翻开过渡）、顶栏折叠搜索/磨砂通知/Web Push 绑定、JSON 折叠预览及移动端无障碍自查清单。

### 2026-12-04

- **联合上线验收**：[前端上线准入](runbook/go-live-readiness-checklist.md)接入联合签收，补充同版制品、四角色两租户、真机及跨版本运行证据。

- **开放事项索引**：前端任务标记收敛到配对后端的统一待办索引。前端各专项维护验收条件与按日期留存的结果。

### 2026-11-29

- **浮层、抽屉与详情承载范式**：[控制台交互约定](engineering/ui-interaction-conventions.md#浮层抽屉与详情承载范式)将“表单与编辑抽屉”扩展为按任务语境分流的完整范式，新增共享入口 `FormDialog`（居中短表单）、`WorkspaceDialog`（两栏预演工作台）与 `SplitDetailInspector`（高频只读无遮罩主从检查器，窄屏回落 `DetailDrawer`），明确禁止抽屉叠抽屉与各页手写重复壳组件；[设计 Token 治理](engineering/design-tokens.md#浮层与抽屉视觉基线)同步确立宽屏悬浮圆角抽屉、浅灰头尾/纯白正文层次、轻雾遮罩与圆角关闭按钮视觉基线，方案与分流清单记录于[抽屉视觉优化与形态分流方案](engineering/drawer-ux-and-visual-plan-2026-11-29.md)。

### 2026-11-10

- **当前待办索引**：文档入口补上产品信息架构整改方案。该方案的 P7-4、P9-4 改为已合入，批次 1–3 与两项产品决定仍开放；状态以配对后端 `todo-master.md` 为准。

### 2026-11-07

- **列表空态**：交互约定新增「列表空态」。主列表空态留在表体内，使用图标和一句说明；只有筛选无结果时显示重置；可新建的主列表用本页说明，日志和明细用通用「暂无数据」；详情小表、向导和抽屉保持短文案。审查记录与逐页状态见[列表空态审查](audits/ui-ux/list-empty-state-review-2026-11-07.md)和[界面台账](backlog/frontend-ui-acceptance-2026-11-02.md#列表空态对齐2026-11-07)。

### 2026-11-04

- **Element Plus 样式顺序**：设计 Token 文档新增“Element Plus 样式加载顺序”，规定 `ElementPlusResolver` 保持 `importStyle: false`，避免按需样式覆盖全局主题。
- **编辑入口收敛**：交互约定补“一个对象一个编辑入口”细则：有详情页的对象列表不再开查看抽屉；工作流调度与时限告警只在“工作流设置”编辑。
- **次要筛选入口**：共享实现入口登记 `ListPageQueryBar` 的 `advanced` 插槽，主筛选超过一行时把次要条件收进“更多筛选”。
- **表单与编辑抽屉**：交互约定新增“表单与编辑抽屉”一节，新增/编辑统一使用 `FormDrawer`（三档宽度、保存中禁止关闭）与 `FormSection` 分节，对话框只承载短确认/触发；`frontend-ui-ia-review` UI-05 检查项同步。
- **操作前置条件**：交互约定新增“操作前置条件”一节，用户触发的新增/导入/触发不得在无租户或维护期静默返回，统一经 `useTenantRequirement` / `useWriteAvailability` 提示；禁用按钮必须说明原因。记录时刻表重设计第二期整改计划并完成批次 1。

### 2026-11-03

- **控制台视觉重设计（时刻表方向）第一期**：按[重设计方案](engineering/console-visual-redesign-timetable-2026-11-03.md)更新运行时 token（色板、14px 正文与 26px 页标题、Barlow 字体）、Element Plus 派生色映射、墨蓝侧栏与状态胶囊；首页新增业务日时刻轨道与“需要你处理”清单，工作流运行列表显示工作流名称与耗时。
- **当前待办统一索引**：前端界面、批量开户、AI/使用率、维护降级、Workflow、OIDC 和发布验收的开放事项并入配对后端 `todo-master.md` 统一索引；`docs/README.md` 只保留指向该索引及前端原文台账的链接，统一从该索引查看开放事项。

### 2026-11-01

- **真实验收夹具超时恢复**：测试 Skill 补充准备事务提交后调用超时的收尾方法，按本例 SQL 会话等待、随机身份与密码哈希恢复数字账号；故障注入覆盖租户、凭据及附属角色提交后超时，不代替真实 Worker 验收。

- **真实四角色进度与导航验收方法**：测试 Skill 明确同一真实 Worker 运行的角色、菜单、进度API、DAG和SSE分别取证，专属一次性数据库中的认证审计／日用量聚合与夹具业务表清理分别回读，最终销毁隔离环境；不把测试发现或业务表计数描述为全库真实验收通过。

### 2026-10-26

- **CI结果输出契约**：与配对后端统一通过/不通过/跳过/报告/忽略、参数错误和失败汇总格式；结果字段单行编码，旧失败原因以诊断保留，日志及GitHub摘要一致。保持原阻断、模式控制与required check边界；契约及复验入口见[CI手册](runbook/ci.md#门禁结果格式)。

- **Skill界面与按需参考**：补齐现行前端Skill的中文显示名、短说明及新增文件的默认调用提示，保留已有调用策略与依赖。运行进度真实验收详细方法无损移至测试Skill的references，入口说明适用场景；短Skill继续引用权威文档，不机械创建目录或复制个人偏好。

- **超长证据发布复核**：文档治理Skill补入只拆生成副本、完整块／字节／锚点保留及构建失败边界；保留HTML禁用与既有体积预算，发布或主题变更需实际复验旧链接和分卷导航，不以编译通过代替页面可用。

- **DISPATCH恢复验收方法**：测试Skill补入真实NAS适配器、真实对象透传限速、部分临时文件和最终发布的区别；进程中断后先保持未知结果阻断，核实目标未发布后经不同申请／审批身份恢复，逐项核对字节、sidecar、回执与授权消费，不放宽重投围栏。

- **PROCESS双库真实验收方法**：测试Skill要求独立平台／业务库、正式WAP表结构和完整strict RLS表策略；不修改共享角色、不禁用启动检查。仅在实际COMMIT查询及暂存可见后中断本例Worker，分别核对记录／金额、跨租户哨兵、旧新尝试、页面推送及双库清理。

- **整轮重放与EXPORT恢复方法**：测试Skill补充真实能力注册、审批身份、原版本冻结、独立产物和checkpoint对账；隔离数据库之外还要隔离Worker临时文件目录。延迟SQL先核对真实分页计划，收尾等待源查询退出；共享SQL参数变化检查全部调用方并复验既有入口。

- **混合日程统计验收方法**：测试Skill与夹具说明补入真实多定义、双日历、CRON／FIXED_RATE、独立覆盖水位和日期切换；控制Workflow计数不冒充Job/Task数量。定时清理覆盖全部保存定义，首次引导通过页面关闭后再留截图，不硬编码身份版本键。

- **真实业务DAG分支验收方法**：测试Skill区分控制节点与实际Job并行，按冻结节点与持久Job ID核对关联，分步放行外部响应验证ALL等待，分别保留条件跳过、失败处理和根失败。首次Kafka分区分配与Worker注册分开判断，失败收尾覆盖后续到达请求，多Job按全部保存定义ID回读／清理。

- **重放与运行位置验收方法**：测试Skill补充未知结果拒绝／已知失败审批重放的分层证据、既有明细展开、Controller权限、原运行保留与全租户表清理；状态Skill明确执行位置来自冻结节点集合，不能把根运行结束游标当作已执行END。

- **前端Skill职责与UI检查补强**：复用现有质量、工程治理、UI、i18n与测试入口，明确Bug/规约/可用性/视觉建议的证据边界；UI专项增加[常见问题与复核表](../.agents/skills/frontend-ui-ia-review/references/common-ui-checks.md)，涵盖布局一致性、表单/表格/弹层、状态反馈、长文本、中英文/主题/窄屏、键盘、图表及真实业务对账。前端双仓入口引用配对后端权威总控，不重复维护20域清单；[复核记录](audits/frontend-skill-boundaries-and-ui-review-2026-10-26.md)区分方法更新与实际页面验收。

- **真实文件阶段与Worker恢复方法**：测试Skill、脚本路由和runtime-progress夹具说明补充对象文件/BUNDLE_IMPORT、业务RLS、保存子进程句柄、租约回收、checkpoint、阶段旧尝试及业务唯一行的证据边界；修正人工上传绑定Workflow已实现后的测试入口说明。

### 2026-10-25

- **前端文档与脚本全量补查**：按 WDI 当前 Git 文件集建立逐文件覆盖和 Skill 主责路由；修正现行用户/运维资料与 Cookie、Workflow、系统 Pipeline 的漂移，日期化归档旧设计和 QA 结果，隔离退役写脚本及常驻分支同步脚本，移除 Git hook 隐式创建 PR。历史证据、静态检查和真实环境验收分开记录。
- **文档生命周期与 Skill 路由**：归档历史 Phase 1 联调清单、E2E 根因快照和 dated LOC 快照；统一当前文档治理入口、索引和文档检查脚本路由。产品行为变更留在根 `CHANGELOG.md`，不重复记录在本文件。

### 2026-10-24

- **文档查找与更新路由**：AGENTS 与前端文档 Skill 统一引用本仓索引和配对后端路由指南，区分长期资产维护原文、阶段方案更新、日志追加和每轮日期记录；系统变化按实际影响同步原资产，前端不复制后端权威契约。
- **后端文档迁移引用同步**：修正配对后端目录收敛后的文档链接；本仓目录布局保持现有职责。

### 2026-10-16

- **前后端 Skill 中文显示名**：为两仓全部项目 Skill 补齐中文 `display_name` 与 `short_description`，保留英文规范名用于 `$skill` 调用，并在两仓指南说明中文自然语言匹配边界。
- **前端 Agent 工程规则对照补齐**：对照后端基线补充前端编辑前保留工作区差异、行为改动测试先行及测试层级原则，并在 Skill 指南中明确前端与共享开发环境、只读运维分析的组合路由和禁止副作用边界。
- **改造方案、评审与治理结论留档规则**：明确 Agent 应主动更新前端权威方案、工程规范、审计/报告、Backlog 或验收记录，不依赖用户逐次提醒；评估建议与实施授权分开。
- **长任务检查点与防偏航**：前端 `AGENTS.md` 增加跨轮次和高风险任务的目标、范围、验收、进度记录及只读检查点要求，共用详细流程以配对后端 Skill 指南为准。
- **AGENTS 强化 Skill 调用规则**：要求前端任务先查 Skill 指南，命中适用范围时读取并遵循完整 `SKILL.md`，选择一个总控和必要专项；明确用户点名 Skill 的使用要求，以及 Skill 不扩展操作授权。
- **前后端 Skill 职责与授权统一**：前端指南引用后端共用的任务阶段与授权协议；同步双仓周期治理总控中的三类整改台账、分维度优先级和完整调度语义矩阵；补充后端 Java 测试治理入口、开发/只读运维入口及前端功能、Bug、Issue、多 PR 交付边界。

### 2026-10-13

- **前后端联合版本自动准备**：前端提供同步版本清单/lockfile/Changelog 的脚本，移除独立 release-please 工作流，改由配对后端统一创建同版本 Release PR；发布与部署仍需人工审核和 staging 验收。

- **前后端周期治理 skill 总控**——新增 `cross-repo-governance-review`，将月度增量、季度存量、发布前、事故后和首次全量基线统一到固定 20 域覆盖矩阵；新增 Agent Skill 使用指南，明确双仓治理、前端综合审查、专项技能、组合示例和 PR 交付边界，避免门禁绿灯替代业务语义、目标环境与守卫有效性复核。
- **前后端联合版本约定**——正式版与 RC 在两个仓库使用相同 SemVer；普通 PR 只累计 `[Unreleased]`，不逐 PR 递增版本。联合 Release PR 按发布周期最高变更级别确定版本，并以固定前后端 SHA、镜像 digest 和真实 staging 验收作为 tag 与生产晋级依据。
- **代码可读性治理**——新增嵌套方法调用、语义中间变量、判别联合、多个 `null` 参数、字符串事实源和设计抽象边界的落地规范；新增调用现场 AST 候选门禁，仅阻断 PR 中新增/修改的深层嵌套实参与返回表达式，避免按括号数量机械整改。

### 2026-10-10

- **测试 fixture 与配置来源约定**——在 `docs/testing/README.md` 固化平台事实来源、共享 helper 与契约独立预期的边界；新增 `check:test-fixture-sources` 守护重复持久化键和内联 localStorage 桩，并接入增量预检、PR/Full Gate；`AGENTS.md` 增加简要入口。
- **前端门禁失败边界说明**——在 CI runbook 逐项区分增量预检的快速失败、PR/Full Gate 与本地完整门禁的失败汇总，以及文档构建和真实环境验收的依赖阻断边界。

### 2026-10-09

- **前端 Agent 指南与质量审查**——新增 `frontend-quality-review`，将 UI/交互、代码可读性/维护性、可访问性与浏览器安全纳入有证据边界的审查流程，并路由到既有专项技能；同时收敛 `AGENTS.md` 的重复测试/编码细则，保留高频约束和权威文档入口。参考 Vue、Carbon、W3C 和 OWASP 官方指南，继续遵循本仓库 design token、Element Plus、OpenAPI、HttpOnly Cookie 和安全渲染约束。
- **发布环境门禁补强**——staging gate 增加部署安全响应头检查及 Chromium、Firefox、WebKit、Pixel 5 的标记路由冒烟；完整业务 E2E 与 axe 基线仍在 Chromium 运行，浏览器覆盖边界在支持策略中明确记录。

### 2026-10-07

- **文档预检分层**——普通文档变更在提交前只执行链接、路径和上线准入检查；文档桥接、站点配置或构建脚本变化才触发本地完整文档构建，统一文档 CI 保留构建兜底，降低日常提交等待时间。
- **连续 PR 交付治理**——新增 `git-pr-workflow` skill；创建分支或 PR 前只从同一交付链核实前置 PR，记录 head/base/OID，未合并时使用 stacked PR，前置合并后收口 base 与平台 diff，并在汇总本地改动时只转移尚未交付的补丁。
- **GitHub 安全告警治理**——固化真实缺陷、误报与证据缺口的分类、修复边界和合并后 main 扫描确认;后续守护采用报告优先与基线增量阻断,不以绿色 workflow 代替告警关闭证据。

### 2026-10-03

- **前端工程化借鉴清单固化**——工程成熟度路线图补充组件库治理、信息密度分级、权限驱动 UI、门禁分层、工具链锁定、小 PR 影响清单和文档代码绑定，作为后续 UI/工程治理 PR 的长期评审口径。
- **前端工程成熟度入口**——新增工程成熟度路线图和上线准入清单，将 API 契约、四角色权限、真实环境验收、UI 统一、发布运行时和证据留存收敛为长期治理入口，避免把单次 UI 审查或本地模拟测试误写成上线通过。
- **上线准入文档门禁**——新增 `check:go-live-readiness`，在文档变更预检和治理检查中确认上线准入清单、工程成熟度路线图及索引覆盖关键治理口径，防止准入文档漂移成孤立说明。

### 2026-10-01

- **统一文档站发布过滤**——前后端分别通过 `docs/.docsignore` 排除已被替代且无现行依赖的历史页、技术试验、测试数据、规模统计和一次性验证证据；规则只接受相对 `docs/` 的路径前缀，现行设计、治理和可追溯证据继续发布。
- **当前待办与历史记录分层**——AI 文档对齐已落地的 SSE、服务端取消、会话恢复和权限证据，仅保留来源引用、真实 provider 故障和真机验收缺口；Phase 1 BE CRUD 清单明确降为历史记录，避免已修问题继续伪装成当前待办。
- **注释语言治理落地**——手写前端代码的业务意图、异常处理、测试场景和维护说明统一使用中文；API 路径、类型字段、命令、代码示例和工具指令保留原文。新增 `check:comments` 并接入变更预检、本地治理、PR Gate 与 Full Gate。

### 2026-09-30

- **认证与维护边界收口**——明确前端只使用后端下发的 HttpOnly Cookie，不再描述兼容 Authorization 注入；维护期间所有业务写请求由统一拦截器保护，后端 503 保持最终裁决权。
- **CI 依赖治理规则落地**——新增 Action、Runner、Artifact 的版本基线、分批升级、完整门禁、合并后确认和回滚规范；明确 npm 主版本与 CI 基础设施不得混合升级，并记录 Ubuntu 26.04 与 Artifact v7/v8 的本轮验证边界。

### 2026-09-27

- **GitHub 项目主页对齐**——README 采用与配对后端一致的定位、门禁徽章、快速导航和能力概览结构，并明确前端只承担控制面交互、不越过调度与执行职责边界。
- **工程治理技能固化**——新增 `frontend-engineering-governance`，明确 staged 预检、无后端完整门禁和真实环境验收三层入口；同步测试、文档、部署技能对 staging、环境登记、SBOM、归档和证据边界的约束。
- **本地治理入口收口**——`verify:local` 承担无后端完整门禁；真实业务验收由 `fe-acceptance.sh` 承担，后端、preview 或真实审计不可用时明确失败。
- **变更预检与历史文档归档**——`preflight:changed:all` 只读取实际工作区变更，并按范围执行架构、环境、workflow、文档、合规和 Changelog 检查；2026-07 重设计计划及已完成的国际化清单移入归档。
- **工程治理门禁补齐**——新增架构边界、环境变量、文档链接、维护性、workflow 安全和 SBOM 漂移检查；文档检查在单仓 CI 中识别配对后端的受控同级路径；`AGENTS.md` 的 CI 与部署入口同步当前工作流。
- **发布约束收紧**——staging 验收改为 fail-closed，版本标签只晋级同 commit 的不可变镜像；生产文档构建缺少后端权威源时直接失败。

### 2026-09-26

- **Agent 指南权威入口迁移**——`AGENTS.md` 从兼容入口升级为通用 Agent 权威指南；移除旧的工具专属指南文件和专属技能目录，避免规范口径继续绑定单一工具。
- **`.agents/skills/` 新建前端工程技能**——提取 8 类高频工作流：API 契约、状态数据流、UI/IA、i18n/可访问性、导入模板、测试 CI、部署运行时、文档发布治理；`AGENTS.md` 新增技能索引。

### 2026-06-23

- **AGENTS.md §分支用途 改写**——前端常驻分支从「`main` + `dev` 两条常驻」收敛为 **唯一常驻 `main`**,与配对后端 `batch-platform` 单 main 模型对齐。`dev` 已并入 main 并删除(本地+远程);此后所有改动从 `main` 开 `feature/`·`fix/` → PR → `main`,合后即删(`deleteBranchOnMerge` 已开)。背景:`dev → main` 发布 PR 合并会被 auto-delete 误删常驻 dev,单 main 模型免此坑。

### 2026-06-16

- **AGENTS.md §分支用途 改写**——前端常驻分支从「main + 部署分支 `feature/docker-deploy`」改为 **`main` + `dev` 两条常驻**。部署文件(docker-compose / nginx / deploy.ps1 / sync-main / build-image·deploy workflow)**并入 main**(部署是产品一部分,与后端 main 同理),原 `feature/docker-deploy` 删除;`scripts/deploy.ps1` + `scripts/local/sync-main.ps1` 已 fold 进 main。日常 feature/fix 从 `dev` 开 → PR `dev`,发布 `dev → main`。

### 2026-05-22

- **AGENTS.md §CI 新增**(同日)— 3 workflow 表 + 关键决策(e2e 只 staging 跑)+ 指针 `docs/runbook/ci.md`。
- **`docs/runbook/ci.md` 新建**(195 行)— FE CI / CD 完整文档:3 workflow 详情(pr-gate 7 步 / full-ci 4 job / staging 2 job)+ 关键决策(锁住)+ Secrets 配置表 + 守护脚本↔workflow 覆盖矩阵 + 常见故障排查表。
- **CI 扩 3 个 workflow 对齐 BE**(原 `ci.yml` 单 workflow → `pr-gate.yml` + `full-ci-gate.yml` + `staging-gate.yml`):
  - `pr-gate.yml`(改名原 ci.yml + 补 `check:i18n` + `npm audit --omit=dev --audit-level=high`)— PR 必过门禁,~7-10 min
  - `full-ci-gate.yml` 新建 — main push / nightly cron(02:00 UTC = 10:00 Asia/Shanghai)/ 手动,4 个并行 job:static-and-unit / docker-and-scan(Trivy CRITICAL 拒) / lighthouse(perf 0.8 / a11y 0.9)/ security-audit(全量 npm audit critical 拒),~20-30 min
  - `staging-gate.yml` 新建 — tag `v*` / 手动,Playwright 82 specs against staging URL + Lighthouse against staging,~15-25 min
  - `.github/lighthouse-budget.json` 阈值统一管理(perf 0.8 / a11y 0.9 / SEO 0.8 / CLS 0.1 / LCP 2.5s)
  - **关键决策**:Playwright e2e 不在 PR / nightly 跑(CI 起 BE 太脆,业界 Vercel/Netlify 也是 deploy-time 跑),只 staging 真环境跑;e2e fail block deploy 不 block merge

### 2026-05-21

- **AGENTS.md §测试约定 新增**:扫 46 个 `*.test.ts` 后归纳已成事实的统一项 + 锁住(避免后续偏移):Vitest 唯一框架 / 同目录 `*.test.ts` / `describe` 用被测对象短名(`jobApi` 不是 `xxx API`) / 禁 `should` 前缀 / mock 顶层 `vi.mock` + `vi.mocked` / DOM 时 `@vitest-environment jsdom` / SFC 测试受 element-plus 阻塞优先抽 util。同时把上轮新加的 3 个 `describe('xxx API', ...)`(triggers/approvals/tenants)改成 `xxxApi` 跟 `jobApi`/`instanceApi` 对齐。

### 2026-05-20

- **Agent 指南新建**(107 行):FE 之前只有轻量入口,不同 Agent 的默认加载入口不一致 → 进项目无规范,反复违反 i18n / API 客户端 / 类型生成等约定。按 BE Agent 指南同样结构组织,首次落地:
  - §项目概览(Vue 3 + TS + Element Plus + Pinia + vue-i18n + TanStack Query;桌面 + 移动双端)
  - §配对后端仓库(从 AGENTS.md 迁移,路径 / 子模块 / 联调约定)
  - §构建 / 测试(12 个 npm script 表 —— 原 AGENTS.md 缺失关键运行命令)
  - §目录结构(src/ 一级目录注释)
  - §架构硬约束(5 条:api.generated.ts 禁手改 / 统一 client.ts / useTenantReload / v-safe-html / HttpOnly cookie)
  - §i18n(必走 t() / zh + en 1:1 / check:i18n CI)
  - §移动端测试范围(不写自动化测试 + 何时补测 —— 原 AGENTS.md 完整保留)
  - §Vue/TS 编码细则 quick-ref(10 条最常被违 + 4 条红线)
  - §后端 OpenAPI 同步(gen:api → check:i18n → gen:api:check 三步)
  - §桌面 vs 移动(路由 / 共享 / 设备分流 / iOS HIG)
- **AGENTS.md 收敛为权威入口**:统一承载通用 Agent 入口和项目规范。
- **docs/changelog.md 新建本文件**:对齐 BE 仓库 `batch-platform/docs/changelog.md` 模式,后续 AGENTS.md 条款变化在此追加。
