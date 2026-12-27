### 2026-12-27 监控与工作流详情页重构及综合查询分栏详情修复

- **监控详情三页统一语义 Hero 与按钮减噪**：重构 `JobInstanceDetail.vue`、`WorkflowRunDetail.vue`、`WorkflowMermaidViewer.vue`，引入共用样式 `src/styles/monitor-detail-hero.css`，移除冗长顶栏按钮堆叠与空四层状态条，收敛为「核心操作 + 更多菜单」与单行紧凑元信息带；保留 `JobExecutionPanel` 全宽布局与 E2E 关键操作直达入口。
- **综合查询 `详情` 分栏面板不可见修复**：修复 `src/styles/app.css` 中 `.workspace-card .split-inspector__main:has(.el-table)` 误设 `flex: 1 0 auto` 导致 `SplitDetailInspector` 右侧检查器在宽屏被挤出视口裁切的问题（改回 `flex: 1 1 0%`），恢复执行日志、死信队列、重试记录、渠道回执四页签的详情分栏展示。
