# 前端表单 UI 审查与 P1/P2 治理记录

- **日期**：2026-12-18
- **基线**：`batch-console@main`（`f007881e8`），独立分支 `fix/form-ui-polish-p1-p2`
- **范围**：全仓 **74 个非行内桌面 `<el-form>`**（弹窗 / 抽屉 / 整页 / 工具面板）与 **1 个移动端原生表单**（`src/views-mobile/MMyAccount.vue`）

## 1. 审查结论摘要

全站表单基础设施已较为规范（统一 `label-position="top"`、浮层内控件自动 100% 撑满、开关项卡片化、零 `el-row` 布局拼凑、零 `check:ui-antipatterns` 违约）。本轮静态全量扫描结合 `1280×720` 真实浏览器几何核验，共收敛并修复 **4 项 P1 布局/溢出缺陷** 与 **3 项 P2 视觉一致性问题**，同时将长期规则回写至 [`docs/engineering/ui-interaction-conventions.md`](../engineering/ui-interaction-conventions.md)。

## 2. P1 修复清单（明显错位 / 留白断层 / 容器溢出）

| 编号 | 问题现象与根因 | 修改文件 | 修复方案 |
| ---- | -------------- | -------- | -------- |
| P1-1 | `FormSection` 双列模式通过 `:last-child:nth-child(odd)` 自动将末尾开关拉满整行；当同节前序存在 `.form-block__full` 整行字段时（如 `NotificationWebhooksTab` 的「事件类型 + Secret + 启用状态」），末尾开关误命中奇偶规则被推到下一行，导致右侧出现半行死白 | `src/components/common/FormSection.vue`<br>`src/views/governance/GovernanceWindowEditor.vue`<br>`src/views/job/JobDefinitionList.vue` | 移除 brittle `:nth-child(odd)` 规则，改为由真正独占整行的开关显式声明 `.form-block__full`（`GovernanceWindowEditor` 启用开关、`JobDefinitionList` 增量模式下的启用开关） |
| P1-2 | 3 处 `FormDrawer` 使用默认 `md` 宽度却内嵌 `:columns="3"`；在 `1280×720` 主流视口下 `md` 抽屉内容宽仅 `551px`，触发 `@container form-block (max-width: 560px)` 折列阈值，造成 3 列折成 2 列并留下孤立半行 | `src/views/system/components/NotificationWebhooksTab.vue`<br>`src/views/governance/QuotaPanel.vue`<br>`src/views/observability/AlertRoutingPanel.vue` | 3 处含 3 列分节的 `FormDrawer` 统一升级为 `size="lg"`；同步移除 `AlertRoutingPanel` 单字段节冗余的 `:columns="2"` |
| P1-3 | 带 `collapsible` 折叠节的抽屉表单出现横向溢出（`scrollWidth > clientWidth`）：`.form-block__toggle` 使用负外边距 `width: calc(100% + 2 * var(--space-sm))` 越出表单右边界 `8px` | `src/components/common/FormSection.vue` | 改为 `width: 100%; margin: calc(var(--space-xs) * -1) 0; padding: var(--space-xs)`，消除所有折叠分节抽屉横向溢出 |
| P1-4 | `BatchDayReplay` 12 字段「区间重跑」提交表单使用只读 `DetailDrawer` 并硬编码 `size="560px"`，且 `type="daterange"` 放在双列半宽格内（可用宽约 `245px`）易裁切起止日期 | `src/components/ops/BatchDayReplay.vue`<br>`src/components/ops/BatchDayReplay.test.ts` | 迁移至 `<FormDrawer size="lg" :saving="rangeSubmitting">` 并给 `fieldDateRange` 补充 `.form-block__full` |

## 3. P2 修复清单（视觉一致性与报错防遮挡）

| 编号 | 问题现象与根因 | 修改文件 | 修复方案 |
| ---- | -------------- | -------- | -------- |
| P2-1 | `TenantFormDialog` 中 `allowSharedWorkerFallback` 在 `<el-form-item>` 内并放 `<el-switch>` 与 `.field-hint`，不满足 `:has(> .el-switch:only-child)`，丢失全站统一开关卡片样式 | `src/views/system/components/TenantFormDialog.vue` | 拆分为外层 `.form-block__full` 包裹纯开关 `<el-form-item>` + 下方 `.field-hint`，恢复统一开关卡片外观 |
| P2-2 | 全局 `.el-form-item__error { position: static }` 仅覆盖弹窗和抽屉，独立整页 `label-position="top"` 表单仍为绝对定位，校验报错会遮挡下方 `.field-hint` | `src/styles/element-override.css` | 将 `.el-form--label-top:not(.el-form--inline) .el-form-item__error` 纳入静态流式报错规则 |
| P2-3 | 少数弹窗/长表单未走统一 `FormDialog` / `FormSection`，以及 1 处冗余行内 `style="width: 100%"` | `src/components/dialogs/DryRunPlanDialog.vue`<br>`src/views/config/ConfigReleaseList.vue`<br>`src/views/config/ConfigReleaseList.test.ts`<br>`src/views/system/components/TenantBatchCreateDialog.vue`<br>`src/views/setup/InitialTenantSetup.vue`<br>`src/views/job/JobDefinitionList.vue` | 2 处裸 `<el-dialog>` 统一改用 `FormDialog`；2 处表单内 `<el-divider>` 改用 `FormSection` 分节；移除 `JobDefinitionList` 冗余行内样式 |

## 4. P3 收口记录（2026-12-19 已完成）

- ✅ `AlertRoutingPanel`「匹配条件」3 字段已调整为 `:columns="3"`（`size="lg"` 抽屉与上方基本信息节一致），3 个短字段同排铺满，消除第 3 项半行留白。
- ✅ `MaintenanceSettings`（3 处 `.mt-hint`）与 `InitialTenantSetup`（2 处 `.initial-setup__hint`）已统一收口为全局 `.field-hint` 并移除冗余自定义样式。

## 5. 验证证据

- **静态与治理门禁**：
  - `npm run lint:check`（`eslint . --ext .vue,.ts,.tsx --max-warnings=0`）：通过，0 warning。
  - `npm run check:css-tokens`：通过（401 个文件，零存量违约）。
  - `npm run check:ui-antipatterns`：通过（359 个 Vue 文件，零存量违约）。
  - `npm run check:i18n`：通过（8185 key 对齐，750 源文件 0 缺失）。
- **组件单元测试**：13 个相关 Vitest 测试文件（含 `FormSection`、`DryRunPlanDialog`、`ConfigReleaseList`、`BatchDayReplay`、`TenantFormDialog`、`TenantBatchCreateDialog`、`InitialTenantSetup`、`NotificationWebhooksTab`、`QuotaPanel`、`AlertRoutingPanel`、`JobDefinitionList` 等）共 **108/108 通过**。
- **真实浏览器几何复验（`1280×720`，本地开发服务）**：
  - `GovernanceQueueEditor` 抽屉：`overflowX` 由修复前 `true` 降为 `false`（`scrollW=551, clientW=551`）。
  - `NotificationWebhooksTab` 抽屉：修复后 `rootW=768, formW=730, overflowX=false`；「接收地址」保持 3 列同排（`名称 235px + URL 483px, y=31`），「订阅与签名」中 `Secret(356px)` 与 `启用状态(356px)` 同排并列底齐，无半行死白。
