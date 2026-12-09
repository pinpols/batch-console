# Apple HIG 交互与可用性审查与整改记录（2026-12-09）

> 依据 Apple Human Interface Guidelines（导航层级、渐进披露、键盘可访问性、列表空态反馈）对桌面控制台进行源码审查，并同步落盘 P0/P1 整改项。

## 1. 审查结论与整改清单

| 优先级 | 维度 | 涉及文件 | 原始问题 | 整改结果 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **P0** | 键盘可访问性（侧栏三级浮层） | `src/layout/LayoutSidebar.vue` | Hub 菜单项的三级悬浮子菜单仅支持 `trigger="hover"`，键盘 Tab 聚焦无法展开、无法按 Esc 收起，且缺少 `aria-haspopup` / `aria-expanded` / `role="menu"` 语义 | 改为受控 `:visible`（保留 120ms 悬浮展开与 140ms 移出宽限），新增键盘 `focus` / `ArrowRight` 展开、`blur` / `Esc` 收起，补齐 `aria-haspopup="menu"`、`aria-expanded`、`role="menu"` 与 `role="menuitem"` | 已完成 |
| **P0** | 键盘可访问性（非按钮点击元素） | `src/views/system/SystemParameterList.vue`、`src/views/system/TenantList.vue` | 行内编辑触发区（`span.param-value-display__text`）与租户快捷切换编码（`span.tl-code`）仅绑定 `@click`，无键盘焦点与 Enter/Space 触发（另核查 `JobDefinitionDrawer.vue` 背景遮罩已标 `aria-hidden="true"` 且支持 Esc 与关闭按钮，无需改动） | `SystemParameterList` 为可编辑值补充 `role="button"`、`tabindex="0"`、`Enter`/`Space` 触发及 `:focus-visible` 焦点环；`TenantList` 将 `.tl-code` 改为原生 `<button type="button">` 并保留当前租户 `disabled` 态与焦点环 | 已完成 |
| **P1** | 列表空态与筛选重置 | `src/views/system/components/TagSearchTab.vue`、`src/views/system/components/SelfServiceMyRequests.vue` | `TagSearchTab` 检索无结果（`variant="filter-empty"`）缺少一键重置操作；`SelfServiceMyRequests` 裸 `<el-table>` 缺少 `<template #empty>` 引导（另核查 `OutboxList.vue` 已有 `filter-empty` + 重置按钮，`SelfServiceNotifSubsTab.vue` 无筛选条且已有 `EmptyState`） | `TagSearchTab` 复用统一 `onResetTagSearch` 在筛选空态 `#action` 提供重置按钮；`SelfServiceMyRequests` 补充 `EmptyState` 空态插槽 | 已完成 |
| **P1** | 长表单渐进披露 | `src/views/job/components/JobConfigBasicForm.vue`、`src/views/job/JobDefinitionList.vue` | 作业定义编辑抽屉一次平铺基本/资源/重试/业务参数 4 个分组约 20 项字段，首屏认知负荷高 | 新增 `collapsibleAdvanced` 属性并在 `JobDefinitionList` 编辑抽屉启用：核心基本信息常驻首屏，执行资源与策略、重试与超时、业务参数 3 个高阶分组默认折叠，头部展示配置摘要且保留 DOM 挂载以保证表单校验完整；切换作业时自动重置折叠态；向导单步模式保持平铺不变 | 已完成 |
| **P1** | 全仓基线与长表单渐进披露二期清零 | `FormSection.vue`、`GovernanceQueueEditor.vue`、`GovernanceWindowEditor.vue`、`AlertRoutingPanel.vue`、`DesignerEdge.vue`、`StepTimelineStrip.vue`、`AiChat.vue`、`JobRelatedFilesTab.vue`、`JobNodeForm.vue`、`BatchDayReplay.vue`、7 处 `FormDialog` 视图、8 处表格空态视图 | 全仓扫描剩余 1 处非按钮画布徽章点击、2 处样式硬编码 `#hex`、3 处裸 `<el-pagination>`、7 处裸提交型 `<el-dialog>` 表单、3 处长表单高阶可选节未折叠、以及若干独立面板/详情页签表格缺少 `EmptyState` | `FormSection` 原生扩展 `collapsible` / `defaultOpen` / `summary` 并在队列路由、窗口行为、告警分组与节流策略 3 处启用；`DesignerEdge` 禁用徽章改为 `<button type="button">`；2 处 `#hex` 替换语义写法；3 处裸分页全部收口到 `TablePagerBar`；7 处提交型 `<el-dialog>` 全部迁入 `FormDialog`；为 `PartitionView`（含筛选重置）、`BatchDayReplay`、`ResultVersionGovernancePanel`、`TenantDailyProgress`、`AtomicRuntimePanel`、`NotificationWebhooksTab`、`JobDefinitionDetail`、`OidcIdentityBindingsDrawer` 补齐 `EmptyState` | 已完成 |

## 2. 自动化测试与门禁验证

- 新增单测：
  - `src/layout/LayoutSidebar.subgroups.test.ts`：覆盖 Hub 浮层 `aria-haspopup="menu"`、键盘 `focus` 展开与 `Escape` 关闭。
  - `src/views/job/components/JobConfigBasicForm.contract.test.ts`：覆盖 `collapsibleAdvanced` 默认折叠与按需展开切换。
- 门禁验证：见对应 PR 提交前检查结果（Vitest、`typecheck`、`check:i18n`、`check:maintainability`、`check:ui-complexity`、`lint:check`、`check:docs`）。
