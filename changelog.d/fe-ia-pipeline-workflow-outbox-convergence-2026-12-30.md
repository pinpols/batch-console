### Fixed

- **批次日管理初始化时序修复**：`BatchDayList.vue` 将 `loadError` 声明移至 `watch(realCalendarCodes, ..., { immediate: true })` 之前，避免即时触发 `load()` 时访问未初始化引用（TDZ）。

### Changed

- **文件流水线与作业运行双向联跳收口（FE-IA-1227-01）**：`FilePipelineObservability.vue` 流水线主表补齐直达作业运行详情的「关联实例」列，右侧 `SelectedPipelinePanel.vue` 增加带文件/流水线上下文切入「投递回执」/「错误记录」台账的快捷入口，`FilePipelineDispatchesTable.vue` 与 `FilePipelineErrorsTable.vue` 补齐文件与流水线直达链接。
- **工作流运行列表受管单作业归属澄清（FE-IA-1227-02）**：`queryWorkflowDefinitions` 支持 `excludeSystemShell` 选项，桌面 `WorkflowRunList.vue` 与移动 `MWorkflowRuns.vue` 显式保留托管壳定义以补全受管单作业名称并展示「受管单作业」徽标，避免退化为裸 ID。
- **Outbox 多状态服务端分页接通（BE-IA-1228-01）**：`observabilityQueries.ts` 与 `OutboxList.vue` 接入后端 `deliveryStatuses` / `retryStatuses` 逗号多状态服务端过滤，多状态深链不再回退全表客户端分页。
