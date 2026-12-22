# 桌面端数据响应式与列表复用审查

2026-12-21，基于 `8a1d12f48` 及当前工作区。仅审查前端，未改业务代码。**红线为保留现有 UI 和交互**，包括搜索触发时机、翻页、选择、操作权限、刷新和错误重试。下列建议尚未实施。

## 结论

数据变化后界面联动、服务端变化后自动刷新、窗口变化后调整表格高度是三件事。桌面端已共享部分数据逻辑，分页、筛选生效、旧请求失效和刷新之间的衔接仍由多处页面维护。

- `/ops/summary` 已由 `ops/composables/useOpsSummary.ts` 统一组织，汇总、图表、扩展、调度各有请求作用域，使用 `useTenantReload(load)`。业务日时间表和扩展面板仍有自己的请求序号。页面缩放由 `useFitDashboardScale` 单独负责。
- `src/components/table/ProTable.vue` 统一分页控件、每页条数偏好和容器高度测量。窗口缩放不会统一改写每页条数或触发重新取数。应保留用户选定的每页条数。
- 作业定义和 Worker 管理分别复用 `useJobDefinitionsPaged`、`useWorkers`。元数据查询、执行进度快照也有专用封装。直接调用 `useSseAutoReload` 的有作业实例、工作流运行、告警、发件箱、我的 Worker、Worker 管理、工作流定义。其他页面可能通过子组件订阅、轮询或手动刷新，无法据此认定全站实时同步。

## 优先处理的两个问题

1. **文件列表切租户时保留旧查询参数**。在 `file-center/FileList.vue` 中，筛选初始化保存租户，列表和汇总优先读筛选值，约第 1190 行切租户回调只重置页码。复用 FileList.arrival 测试桩做临时组件验证，租户 A 到第二页再切 B，实际页码为 1，列表和汇总仍传 A，游标仍为 next-A。建议切换时同步租户、清空当前和历史游标，再刷新列表与汇总，补测 A 的迟到响应不能覆盖 B。仅复现组件调用参数，未验证真实请求头、服务端授权或数据返回。
2. **公共游标工具回退错误**。直接运行 `src/composables/usePagination.ts` 的 cursor 模式，首页游标为 null，首页响应给出 B，进入第二页后响应给出 C，再返回上一页得到 B，预期 null。applyResponse 提前覆盖当前值，nextPage 将下一页值压入历史。建议分开保存当前和下一页游标，增加往返、末页和重置测试。桌面视图未发现直接调用，不能归为线上页面故障。

## 页面级重复实现与建议

| 优先次序 | 页面或组件 | 可以共享的逻辑与保留边界 |
| --- | --- | --- |
| 1 | 文件列表 FileList、AI 审计 AiAuditList | 两处维护游标历史和前后翻页。先修工具，再对齐筛选和租户切换时的重置规则 |
| 2 | 通用审批 GeneralApprovalsTab、补跑审批 CatchUpApprovalsTab | 已复用租户重载和请求作用域，可共用页码、总数、加载与错误处理。保留审批操作、批量选择和权限条件 |
| 2 | 租户 TenantList、用户账号 UserAccountList | 已复用加载状态，各自维护生效查询、请求序号、翻页和重试。平台级列表保留原有数据范围 |
| 2 | 操作审计 OperationAuditList、文件审计 AuditList、作业步骤 JobStepInstanceList | 服务端页码查询和加载状态可统一，查询参数映射留在页面 |
| 3 | API 密钥、触发器、系统参数、到达组 | 已共用 toPageResult，本地过滤、页码及切片衔接仍分散，适合单独复用本地分页 |
| 3 | 死信、重试、渠道回执、执行日志、通知渠道 | DeadLettersTab 自管加载和序号，RetriesTab 同时有序号和请求作用域，NotificationChannelsTab 自行监听。回执本地切片、执行日志服务端分页，应按数据来源分别处理 |
| 保留独立编排 | 文件流水线观测、作业定义详情、作业实例详情、工作流运行详情、运维总览 | 多个请求并行或推送与 HTTP 竞争，复用单条请求的失效判断，保留各面板独立刷新和快照版本判断 |

建议先用两个审批 Tab 验证普通服务端分页复用。验收覆盖搜索与重置、切页、每页条数偏好、快速连续查询、切租户、卸载后回包、失败重试，核对请求次数及原有选择行为。共用加载状态本身不能防止旧响应写入。

## 直接调用清单

扫描 `src/views` 的 296 个 Vue 和 TypeScript 文件，排除测试、声明文件。解析 Vue 脚本和 TypeScript 调用表达式，模板去注释后匹配 ProTable。按文件去重，包含子组件和旧文件，不等于路由数量。未计入别名和间接调用，空白项不代表缺陷。

| 直接调用 | 全部 296 个文件 | 其中 37 个直接使用 ProTable 的文件 |
| --- | ---: | ---: |
| useTenantReload | 71 | 30 |
| useTenantRequestScope | 46 | 14 |
| useListLoadState | 16 | 9 |
| useSseAutoReload | 7 | 6 |
| usePagination | 0 | 0 |
| useConsoleQuery | 0 | 0 |
| useRouteFilters | 0 | 0 |

53 个文件有名称以 pageSize 结尾的本地响应式变量，其中 31 个直接使用 ProTable。该指标只定位分散状态，未覆盖 queryApplied.pageSize 这类对象属性。下表路径相对 src/views，顺序对应上表前四项及本地条数变量。

| 文件 | 租户重载 | 请求作用域 | 加载状态 | SSE 重载 | 本地条数 |
| --- | --- | --- | --- | --- | --- |
| approvals/components/CatchUpApprovalsTab.vue | 是 | 是 | — | — | 是 |
| approvals/components/GeneralApprovalsTab.vue | 是 | 是 | — | — | 是 |
| file-center/ArrivalGroupList.vue | 是 | — | — | — | 是 |
| file-center/FileList.vue | 是 | — | — | — | 是 |
| file-center/FilePipelineObservability.vue | 是 | — | — | — | 是 |
| file-center/FileTemplateList.vue | 是 | 是 | — | — | 是 |
| file-center/components/FilePipelineDispatchesTable.vue | — | — | — | — | — |
| file-center/components/FilePipelineErrorsTable.vue | — | — | — | — | — |
| job/JobDefinitionList.vue | 是 | — | — | — | 是 |
| log/ExecutionLog.vue | 是 | — | — | — | 是 |
| monitor/JobInstanceList.vue | 是 | 是 | — | 是 | — |
| monitor/JobStepInstanceList.vue | 是 | — | — | — | 是 |
| monitor/WorkflowRunList.vue | 是 | 是 | — | 是 | 是 |
| observability/AiAuditList.vue | 是 | — | 是 | — | 是 |
| observability/AuditList.vue | 是 | — | — | — | 是 |
| observability/OperationAuditList.vue | 是 | — | — | — | 是 |
| observability/OutboxList.vue | 是 | 是 | — | 是 | 是 |
| observability/UsageSummary.vue | 是 | — | — | — | 是 |
| ops/ShardCatalogList.vue | — | — | — | — | 是 |
| ops/TenantPlacementList.vue | — | — | — | — | 是 |
| scheduler/BatchDayList.vue | 是 | — | — | — | 是 |
| system/ApiKeyList.vue | 是 | — | — | — | 是 |
| system/SystemParameterList.vue | 是 | — | — | — | 是 |
| system/TenantList.vue | — | — | 是 | — | — |
| system/TriggerList.vue | 是 | — | — | — | 是 |
| system/components/NotificationChannelsTab.vue | — | — | 是 | — | 是 |
| system/components/NotificationDeliveryLogsTab.vue | 是 | 是 | 是 | — | 是 |
| system/components/NotificationRulesTab.vue | 是 | 是 | 是 | — | 是 |
| system/components/NotificationTerminalDeliveriesTab.vue | 是 | — | — | — | 是 |
| system/components/NotificationWebhooksTab.vue | 是 | 是 | 是 | — | 是 |
| system/components/SelfServiceFailedJobsTab.vue | 是 | 是 | — | — | — |
| system/components/SelfServiceMyAuditsTab.vue | 是 | 是 | — | — | — |
| system/components/SelfServiceNotifSubsTab.vue | 是 | 是 | — | — | 是 |
| system/components/TagSearchTab.vue | 是 | 是 | 是 | — | 是 |
| worker/MyWorkers.vue | 是 | — | 是 | 是 | 是 |
| worker/WorkerManagement.vue | — | 是 | 是 | 是 | 是 |
| workflow/WorkflowDefinitionList.vue | 是 | — | — | 是 | 是 |

## 验证范围

Vitest 运行 usePagination、useTenantReload、useTenantRequestScope、useListLoadState、useSseAutoReload、useConsoleQuery 六组现有测试，45 项通过。额外的临时文件列表切租户断言失败，复现结果见上。游标回退为独立函数探测。未运行真实后端验收或全站浏览器逐页验证。
