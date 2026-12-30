### Changed

- **日历与批次窗口表单契约收口（P2-03）**：抽离 `src/composables/governanceResourceFormContract.ts`，统一 `GOVERNANCE_TIMEZONE_OPTIONS` 及业务日历/批次窗口校验规则；`CalendarMiniCreateDrawer`、`WindowMiniCreateDrawer` 与资源治理侧 `GovernanceCalendarEditor`、`GovernanceWindowEditor` 共用同一份时区选项与表单校验契约。
- **已保存筛选视图扩面（P2-06）**：`SavedFiltersMenu.vue` 新增声明式 `:handle` 属性（向后兼容原有 7 项独立回调属性），并将租户/用户隔离的 `useSavedFilters` 扩展至作业定义（`JobDefinitionList`）、工作流定义（`WorkflowDefinitionList`）、文件列表（`FileList`）、Outbox 事件投递（`OutboxList`）与操作审计（`OperationAuditList`）5 个核心列表页。
