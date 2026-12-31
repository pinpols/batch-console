### Fixed

- **无租户态空态、报错与无限骨架屏修复**：
  - `QueueConfig.vue` 与 `QuotaPanel.vue` 为全部租户作用域查询补齐 `hasTenant` 与 `useTenantRequestScope()` 守卫及租户清空同步重置，消除无租户切页签/刷新时误发接口导致的红色报错横幅，改为满高居中选租户引导空态；
  - `JobDefinitionList.vue` 修复 TanStack Query v5 `enabled=false` 时 `isPending` 恒为 `true` 导致的无限骨架屏与大块留白，并全仓巡检补齐 `BatchDayList.vue` 与 `AiSharedConversation.vue` 无租户守卫；
  - `SchedulerSnapshot.vue` 将无租户/加载/错误/受限态统一收口至满高 `.workspace-card` 并保留 6 页签导航栏，消除顶部多余空隙、底部大块灰白空洞及窄屏 `en-US` 页签横滑截断。
- **Worker 版本 KPI 卡片内边距、窄屏断行与覆层滚动条修复**：
  - 将 `WorkerFingerprintBoard.vue`、`SectionCard.vue`、`MetricCard.vue` 与 `MaintenanceSettings.vue` 等外层卡片样式收窄为直接子代 `:deep(> .el-card__body)`，修复内嵌 4 张 KPI 卡片内边距被清零与右缘裁切；补齐 `.wfb__metrics` `<= 1120px` 2 列 / `<= 640px` 1 列响应式断行与 `WorkerManagement.vue` 工具栏宽操作位适配；
  - `ConfigManagement.vue`、`ConfigSyncTab.css` 与 `DefaultLayout.vue` 移除硬编码 `calc(100dvh - 160px)` 改为桌面 flex 高度链与 `<= 1080px` 堆叠展开，`MaintenanceSettings.vue` 压缩双横幅下的垂直节奏，`app.css` 显式隐藏 `.app-overlay-scrollbar` 原生滚动条槽宽，消除右缘双滚动条与 `NoTenantBanner` 下的底栏按钮裁切。

### Changed

- **三层防线 UI 静态守卫与 CI 不变量巡检加固**：
  - `check:ui-antipatterns` 扩展 `.css` 扫描并新增 3 项全仓零存量规则：`deep-card-body-padding-descendant`、`hardcoded-viewport-height-calc` 与 `vue-query-raw-is-pending`（附正反例单测）；
  - `e2e/ui-invariant-harness.spec.ts` 补齐 5 条代表桌面路由、卡片内边距/容器裁切/原生滚动条槽宽不变量及 `1280×720`/`820×900` 无租户 + `NoTenantBanner` 专项巡检，并将 `FE_UI_HARNESS`（`UI_HARNESS_USE_PREVIEW=1`）接入 `pr-gate` 与 `full-ci-gate` 的 Reliability 分片 2，同步更新 `AGENTS.md`、CI/测试文档与前端技能。
