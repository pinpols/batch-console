# 桌面控制台 UI、交互、多视口适应与文字展示深度审查与整改记录

- 日期：2026-12-10
- 范围：桌面端壳层（`src/layout/`）、全局样式与设计 Token（`src/styles/`）、共享表格/表单/输入组件（`src/components/`）、桌面业务视图（`src/views/`）与国际化文案（`src/locales/zh-CN.ts`）；移动端 `src/views-mobile/`、`src/layout-mobile/` 保持不动。
- 审查方法：源码静态扫描 + Playwright Chromium 真实多视口巡检（`1920×1080`、`1440×900`、`1280×800`、`1024×768`、`820×900`，覆盖 32 个桌面路由、浅色/深色主题与中英文切换），区分确认缺陷、规范偏差与视觉/文案优化。

## 1. 确认问题与根因

| 编号 | 类别 | 症状与影响 | 根因定位 | 状态 |
| --- | --- | --- | --- | --- |
| D-01 | 窄屏自适应 / 可用性 | 半屏桌面（`<= 900px`，如 `820×900`）顶栏面包屑/当前页标题、前进后退按钮及 `⌘K` 命令面板入口整块消失，右侧工具图标被 `space-between` 拉散 | `LayoutHeader.vue` 在 `@media (max-width: 900px)` 对 `.layout-header__left` 与 `.header-search` 设 `display: none`，且未对面包屑做单行省略；`DefaultLayout.vue` 在 `<= 720px` 残留旧浮卡边距 | 已修复 |
| D-02 | 顶栏视觉 / 遮挡 | 所有视口下通知铃铛 `99+` 徽标与右侧 `中 EN` 切换按钮重叠（实测重叠 2px）且顶部贴边，易压住铃铛主体 | `NotificationCenter.vue` 徽标偏移与右侧间距不足 | 已修复 |
| D-03 | 深色主题 / 视觉漂移 | 深色模式下二级下划线页签（`PlatformSettingsHub > 基础配置`、`LineageEvidence`）错误继承一级 `pill-tabs` 深底圆角框与阴影；表格出现暗灰斑马纹噪点 | `app.css` 中 `html.dark .pill-tabs .el-tabs__nav-wrap` 等选择器未限定直接子级 `> .el-tabs__header`；`element-override.css` 存在冲突的 `!important` 斑马纹覆盖；`--color-primary-soft`、`--color-danger-soft` 等 9 个语义 token 未定义 | 已修复 |
| D-04 | 响应式 / 布局 Bug | `/observability/queries` 等含 `SplitDetailInspector` 的工作区在 `1280×800`、`1024×768`、`820×900` 发生水平溢出（`scrollW=1137 > clientW=949`），且主从并排网格被压成纵向堆叠；`AuditList` 右侧列在 `1280px` 截断 | `app.css` 撑高链对 `.split-inspector:has(.el-table)` 误覆写 `display: flex`，且撑高链 flex 容器缺少 `min-width: 0; max-width: 100%`；`ObservabilityQueryTabs` 快捷输入框写死 `320px`；`AuditList` 固定列宽偏松 | 已修复 |
| D-05 | 文字展示 / 截断冲突 | 64 处 `<el-table-column show-overflow-tooltip>` 与 `<CopyableText>` 同时使用导致双省略号与查看眼睛图标裁切；`OperationAuditList` 操作人+角色列出现双重 `...`；58 处 `DatetimeColumn`（124–168px）截断秒级时间（`2026-11-24 00:58...`） | `show-overflow-tooltip` 与 `CopyableText` 内置溢出展开冲突；`DatetimeColumn` 默认宽度 160px 不足以容纳等宽 `YYYY-MM-DD HH:mm:ss`；`OperationAuditList` 操作人列未用弹性容器分离主文本与角色后缀 | 已修复 |
| D-06 | 筛选输入 / 文案 | `TraceIdInput` 在 140/150px 档位下被前后图标挤剩 27–45px 导致 placeholder 截断；多处筛选 placeholder 过长（`全部操作结果`、`输入完整操作动作...`、`审批单号、申请人...`）；`SchedulerSnapshot` 残留 `策略(policies)`、`队列(queues)`、`复制 Code`、`tenantId`/`fileId` 等混排英文，且空 `fairShareGroup` 渲染空白标签胶囊 | `ListPageQueryBar` 未为带前后图标的 `TraceIdInput` 保底最小流体宽度；部分 `zh-CN` 词条冗余或混排；`SchedulerSnapshot`/`SchedulerQueueTable` 缺少 `v-if="row.fairShareGroup"` 判空 | 已修复 |
| D-07 | 可访问性 / 详情窄屏 | 顶栏 `.page-meta__info`、`.header-search`、`.username--clickable`、`.icon-button` 存在 `outline: none` 削弱键盘焦点环；3–4 列详情描述表（`WorkflowRunDetail`、`JobDefinitionDetail`、`JobInstanceDetail`、`LineageEvidence`）在中窄屏（`<= 1024px`）未降列；`BatchDayReplay` 二/三号页签徽标类与表格类未统一 | 局部样式覆盖了全局 `:focus-visible` 焦点环；详情页未结合 `useResponsive().isCompact` 阶梯降列 | 已修复 |

## 2. 主要变更位置

- 壳层与通知徽标：`src/layout/components/LayoutHeader.vue`、`src/layout/components/NotificationCenter.vue`、`src/layout/DefaultLayout.vue`
- 设计 Token 与全局样式：`src/styles/tokens-handoff.css`、`src/styles/app.css`、`src/styles/element-override.css`、`src/components/job/JobExecutionPanel.vue`、`src/views/login/Login.vue`
- 共享组件：`src/components/common/DatetimeColumn.vue`、`src/components/common/TraceIdInput.vue`、`src/components/table/ListPageQueryBar.vue`、`src/components/table/StatusSegment.vue`
- 业务视图与国际化：`src/views/observability/ObservabilityQueryTabs.vue`、`src/views/observability/OperationAuditList.vue`、`src/views/observability/AuditList.vue`、`src/views/observability/LineageEvidence.vue`、`src/views/scheduler/SchedulerSnapshot.vue`、`src/views/scheduler/components/SchedulerQueueTable.vue`、`src/views/ops/BatchDayReplay.vue`、`src/views/monitor/WorkflowRunDetail.vue`、`src/views/job/JobDefinitionDetail.vue`、`src/views/monitor/JobInstanceDetail.vue`、38 个含 `CopyableText`/窄 `DatetimeColumn` 的桌面视图文件与 `src/locales/zh-CN.ts`。

## 3. 验证证据

- 静态与构建门禁：
  - `npm run check:i18n`：7087 个中英文词条键完全对齐，0 问题。
  - `npm run typecheck`：`vue-tsc` 与 `tsc` 均 0 错误。
  - `npx eslint`（核心改动文件）：0 错误 0 警告。
  - `npm run check:encoding`（2055 文件）与 `npm run check:comments`（5195 注释）：通过。
  - `npm run build:fast`（Vite 生产构建 + PWA 产物）：通过。
  - `git status --short src/views-mobile/ src/layout-mobile/`：输出为空，确认移动端未改动。
- 单元测试：
  - `npx vitest run` 覆盖 `LayoutHeader.theme`、`LayoutHeader.userMenu`、`ListPageQueryBar`、`ProTable.empty`、`StatusSegment`、`CopyableText`、`DatetimeText`、`SplitDetailInspector`、`RowActions`、`LineageEvidence`：10 文件 / 54 用例全部通过。
- Playwright Chromium 真实多视口复验（本地 `http://localhost:5173`，管理员账号，`ta` 租户）：
  - 整改前：67 组路由×视口×主题巡检检出 `BADGE_OVERLAP_LANG`（全视口）、`HEADER_LEFT_HIDDEN`/`HEADER_SEARCH_HIDDEN`（`820×900`）、`WORKSPACE_CARD_OVERFLOW`（`1280/1024/820`）、`DARK_SUB_TABS_LEAKED_BG`（暗黑模式）、`DATETIME_TRUNCATED`、`PLACEHOLDER_CLIPPED`、`COPYABLE_INSIDE_OVERFLOW_TOOLTIP`。
  - 整改后复验（含 `820×900`、`1024×768`、`1280×800`、`1440×900`、`1920×1080`、深色模式及 `en-US` 抽检）：上述 7 类问题全部清零，截图目检顶栏、三段式工作区、表格列宽与暗黑二级页签表现一致。
- 未覆盖范围：未对 `/m/*` 移动端页面及需要特殊后端造数的独立向导提交链路做全流程实测；仅执行了桌面端静态门禁、核心单测与 Chromium 多视口巡检。
