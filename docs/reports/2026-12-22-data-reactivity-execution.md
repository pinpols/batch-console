# 全局数据响应式治理执行记录

2026-12-22 · 分支 `fix/data-reactivity-governance`，基线 `origin/main` `8a1d12f48`。按[全局数据响应式治理方案](../engineering/data-reactivity-governance.md)执行 D0–D5 的本地实现与复验；所有改动保留在工作区，未提交、未创建 PR。红线为保留现有 UI 和交互，仅修正 FE-DATA-01 / FE-DATA-02 两个已证实问题。真实双租户环境、浏览器截图与请求逐项对照尚未执行，统一标为**待联验**。

## 一、缺陷整改

| 编号       | 变更                                                                                                                                                                                                                                                              | 永久回归证据                                                                                                                                                          | 本地结果   | 真实环境           |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------------ |
| FE-DATA-01 | `FileList.vue` 切租户使用同一当前租户快照生成列表、汇总、业务类型查询；同步租户筛选、重置游标历史并回第一页；列表/汇总/业务类型各自独立 `useTenantRequestScope`；旧请求迟到成功/失败不覆盖新租户结果；无当前租户不发请求                                          | `src/views/file-center/FileList.arrival.test.ts` 新增 6 个用例：A 第二页切 B、A→B→A、无租户、迟到成功、迟到失败，连同原有 Trace/今日/治理刷新共 8 个用例              | 8/8 通过   | 待联验             |
| FE-DATA-02 | `usePagination.ts` 分离 `cursor` / `nextCursor` / `prevCursors`（历史栈含首页 `null`）；`applyResponse` 只更新下一页与元数据；`nextPage` 前进前保存当前游标并清空未响应的 `nextCursor`；`prevPage` 弹栈并回填离开页游标；失败保留原位置与历史可重试；页码模式不变 | `src/composables/usePagination.test.ts` 覆盖 `null→B→C→B→null`、首尾越界、返回后可再前进、重复响应不自动翻页、失败保留与重试、查询重置/切租户、修改条数、页码模式不变 | 13/13 通过 | 工具级通过，待联验 |

## 二、公共层与试点

新增/组合 `src/composables/`：

- `useLatestListLoad`：每个独立数据源持有请求版本，组合 `useTenantRequestScope` 与 `useListLoadState`；支持 `tenantScoped:false`（平台级仅校验版本与组件生命周期）、`rethrow`、`onError`；失效且无后继请求时释放 loading。对应 `useLatestListLoad.test.ts`。
- `usePagedList`：分离编辑查询与生效快照，统一提交、重置、页码/条数与加载守卫；对应 `usePagedList.test.ts`。
- `useCursorList`：基于 D1 `usePagination` 管理游标、下一页元数据与历史；对应 `useCursorList.test.ts`。
- `useLocalList`：本地列表切片与条数/页码状态，不触发远端请求；对应 `useLocalList.test.ts`。
- `useTenantReload` 入参类型放宽为 `() => unknown`，兼容返回 `Promise<boolean>` 的列表加载函数，运行时语义不变。

D2 试点：`GeneralApprovalsTab`、`CatchUpApprovalsTab` 接入 `usePagedList`（分别保留原 `rethrow` 与 `rethrow:false`/失败态）；`TenantList`、`UserAccountList` 接入 `usePagedList(tenantScoped:false)`，保留平台级无租户行为。试点及公共层回归：8 个文件 / 39 个用例通过（`usePagination`、`useLatestListLoad`、`usePagedList`、`useCursorList`、`useLocalList`、`useTenantReload`、`useTenantRequestScope`、`FileList.arrival`）。

## 三、D3 分类迁移

| 模式       | 页面                                                                                         | 保留行为                                                                   |
| ---------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 游标       | `FileList`、`AiAuditList`                                                                    | 原有筛选、查询快照、前后翻页、失败清行/提示、`ProTable` 游标控件与条数偏好 |
| 服务端页码 | `OperationAuditList`、`AuditList`、`JobStepInstanceList`、`ExecutionLog`                     | 原查询参数映射、重置、翻页、条数、错误展示/重试                            |
| 本地分页   | `ApiKeyList`、`TriggerList`、`SystemParameterList`、`ArrivalGroupList`、`ChannelReceiptsTab` | 原过滤提交时机、排序列、页内切片、权限与操作；翻页仅本页切片不新增请求     |

## 四、D4 迁移与复核

迁移到公共列表/请求守卫的页面：

- 服务端页码：`GeneralApprovalsTab`、`CatchUpApprovalsTab`、`TenantList`、`UserAccountList`、`OperationAuditList`、`AuditList`、`JobStepInstanceList`、`ExecutionLog`、`JobInstanceList`、`WorkflowRunList`、`AlertList`、`DeadLettersTab`、`RetriesTab`、`JobMonitoringPolicies`、`PartitionView`、`ExecutionLogsTab`、`ConfigSyncLogsTab`。
- 游标：`FileList`、`AiAuditList`。
- 本地分页 / 最新请求守卫：`ApiKeyList`、`TriggerList`、`SystemParameterList`、`ArrivalGroupList`、`ChannelReceiptsTab`、`NotificationChannelsTab`、`NotificationDeliveryLogsTab`、`NotificationRulesTab`、`NotificationTerminalDeliveriesTab`、`NotificationWebhooksTab`、`SelfServiceFailedJobsTab`、`SelfServiceMyAuditsTab`、`SelfServiceNotifSubsTab`、`TagSearchTab`、`MyWorkers`、`WorkerManagement`（Worker 与渠道两个列表；Worker 列表仍复用 `useWorkers` 缓存查询）、`FileTemplateList`（模板列表与渠道列表分别持有请求版本，保留登录会话/编辑器作用域守卫、点击提交分页快照）、`UsageSummary`、`ShardCatalogList`、`TenantPlacementList`、`ConfigReleaseList`、`ConfigSecretsTab`、`ConfigChangeLogsTab`、`TagResourceTab`。

保留独立编排及原因（均未改变页面模板、样式、筛选触发、翻页/条数偏好、选择、权限、写操作确认与错误文案）：

- **运维总览/扩展面板**：`src/views/ops/composables/useOpsSummary.ts`、`OpsDailyInsights.vue`、`OpsDiagnostic.vue`、`BusinessDayTimetable.vue`、`SchedulerSnapshot.vue`、`DependencyWaitPanel.vue`。汇总、图表、扩展开关、调度与文件统计各自并行请求或接收推送，需要独立快照版本/面板状态；`SchedulerSnapshot`/`DependencyWaitPanel` 同页多表格共享快照但分别维护本地分页。
- **业务日时间表**：`BatchDayList.vue`、`BatchDayWindow.vue`、`BusinessDayTimetable.vue`、`BatchDayGovernanceDrawer.vue`。日历/表格/回放视图复用不同查询参数，单页/窗口存在多请求与持久等待分页；保留独立编排。
- **文件流水线**：`FilePipelineObservability.vue` 及子表格 `FilePipelineDispatchesTable.vue`、`FilePipelineErrorsTable.vue`。文件当前页、步骤、派发与错误面板并行刷新，并含推送快照竞争（`fileSummaryPushRevision`），不共享请求序号。
- **作业/工作流详情与向导**：`JobInstanceDetail.vue`、`WorkflowRunDetail.vue`、`JobDefinitionDetail.vue`、`JobDefinitionWizard.vue`、`JobDefinitionList.vue`（复用 `useJobDefinitionsPaged` TanStack 查询，租户进入 `queryKey`，保留上一页数据）、`WorkflowDesigner.vue` 及相关设计器/抽屉。详情多面板（主信息/步骤/节点/诊断/关联运行/表单）并行或推送更新；写操作与表单租户守卫保留独立作用域。
- **配置同步与自助表单**：`ConfigSyncTab.vue`（导出/预览/导入/结果五个独立作用域与写链路）、`ConfigReleaseList.vue` 的详情/依赖/差异/创建/操作作用域、`ConfigSecretsTab.vue` 的详情/操作作用域、`SelfServiceQuotaTab.vue`、`SelfServiceQuotaChangeTab.vue`、`SelfServiceRerunTab.vue`、`SelfServiceCompensationTab.vue`、`SelfServiceTriggerPauseTab.vue`、`TenantPackageImportWizard.vue`。属表单/导入写流程或详情面板，不套读请求版本；提交与确认保留原租户/用户/权限守卫。
- **详情诊断与导出**：`TraceDiagnostic.vue`、`LineageEvidence.vue`、`ReportExportHub.vue`、`ApprovalList.vue`（仅审批计数查询）、`NotificationRoutePreview.vue`、`JobMonitoringPolicies.vue` 抽屉编辑、`TagResourceTab.vue` 写操作、`ExecutionLogsTab.vue` 详情抽屉、`ConfigSyncTab.vue` 等；其中详情/预览请求不替代列表分页，保留原作用域与错误文案。`ExecutionLogsTab`、`JobMonitoringPolicies`、`PartitionView`、`TagResourceTab` 的列表读取已迁移公共层，详情/写作用域仍保留。
- **发件箱**：`OutboxList.vue` 保留原 `useTenantRequestScope` 独立编排。列表响应须先提交，随后才请求并提交统计；统计失败保留列表并进入错误态。公共组合函数的单一提交时机无法等价表达该两阶段顺序，故按方案“保留独立实现并写明原因”登记，未改变原请求与展示时序。
- **共享组件与移动端**：`EventCatalog.vue`、`WorkerFingerprintBoard.vue`、`CustomTaskTypeList.vue`、`CapacityProfile.vue`、`AssetFreshnessPolicies.vue`、`ResultVersionGovernancePanel.vue`、AI 对话/设计器/布局组件沿用已有查询/作用域封装；`src/views-mobile`、`src/layout-mobile` 未改界面与流程，仅共享 `useTenantReload` 的类型放宽兼容。

既有行为保留与待评审项：

- `WorkflowDefinitionList.vue` 的 `filters.tenantId` 在切租户时原本不更新；本次按红线保持其覆盖语义（请求仍取 `filters.tenantId || tenant.tenantId`），未借迁移修正，单独登记待评审。
- `JobDefinitionList.vue` 仍通过 `filters.tenantId` 覆盖 `useJobDefinitionsPaged` 的租户参数，同样保持原行为待评审。
- 保留页面中 `useTenantRequestScope` 的写操作/详情/面板作用域未迁移到列表公共层；公共层未反向依赖页面。

## 五、验证与门禁

- 公共层与缺陷定向测试：8 个文件 / 39 个用例通过（`usePagination`、`useLatestListLoad`、`usePagedList`、`useCursorList`、`useLocalList`、`useTenantReload`、`useTenantRequestScope`、`FileList.arrival`）。
- 全量单测：`npm run test:unit` 通过，**519 个文件 / 2921 个用例全部通过**（`EXIT:0`）。桌面阶段首次并行运行曾出现 1 次 `ApiKeyList.scopeHint.test.ts` 5s 超时，单独重跑 3/3 通过；加入手机端整改后最终全量复跑全绿。
- 手机端及共享刷新/列表套件：**33 个文件 / 160 个用例通过**（详见第七节）。
- 静态与治理门禁：`npm run lint:check`（全仓 `--max-warnings=0`）通过；`npm run typecheck` 通过；变更与新增文件 Prettier 检查通过；`npm run check:i18n` 通过（8423 keys aligned）；`npm run verify:governance` 全部门禁通过（FE_CHANGELOG / GATE_COLLECTION_SUMMARY 均通过，`check:docs` 109 文档通过）。`check:maintainability` 通过（`FileList.vue` 1197/1200、`MSystemStatus.vue` 1181/1200，均在 1200 行限制内）。
- 未执行：真实后端双租户联验、真实浏览器 1280×720 / 1440×900 / 1920×1080 截图与请求对照、Playwright E2E、真实设备/前后台/弱网/断网切换/推送联验（待联验）。

## 六、结论与下一步

- 两项缺陷、公共层复用、D3/D4 同类列表迁移与手机端 MD1–MD5 已完成本地实现与回归；定向测试、全量单测、类型检查、lint 与治理门禁均通过，真实环境与 UI 截图对照待联验。
- 未发现需要变更 UI 的改动；模板差异仅为等价绑定/格式化。保留独立编排的页面已列明原因；手机端保持原有追加、刷新节奏、选中与提示行为。
- 下一步：在真实双租户环境核对 FE-DATA-01 参数/返回范围、FE-DATA-02 前后游标栈；补充各页面与移动端前后台/弱网/推送/断网切换/设备截图对照；评审上述 `filters.tenantId` 既有行为是否另案整改；合并前按 `git-pr-workflow` 授权后提交与建 PR。

## 七、手机端数据响应式（MD1–MD5）

按治理方案“手机端整改｜数据响应式与刷新”执行；红线仍为不改 UI、交互、触发时机、下拉刷新、追加、翻页条数、滚动、反馈与前台刷新频率。

| 编号 | 本地整改                                                                                                                                                                                                                                                                                                      | 永久回归                                                                                                                                                                                                                                                                                              | 请求/行为对照                                                                                                                    |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| MD1  | `MFileList.vue` 汇总改用 `useLatestListLoad` 持有独立租户请求作用域；列表 `fetchPage` 在空租户不请求，切空租户清空列表/汇总并使在途请求失效；失败只清当前请求                                                                                                                                                 | `MFileList.tenant.test.ts`：A 未结束切 B（B=22，A 迟到 11 不覆盖）、A→B→A、同租户下拉乱序与旧失败不清新值、空租户不请求、切空租户清空并丢弃迟到结果、卸载后迟到不写回                                                                                                                                 | 原：A 汇总迟到覆盖 B；整改后：B 保持 22，旧成功/失败均丢弃                                                                       |
| MD2  | `useAutoRefresh.ts` 组合 `active`、文档可见与 `destroyed` 状态，单计时器；`onDeactivated` 停止、`onActivated` 仅恢复计时不立即刷新；`MobileLayout` 全局徽标与维护/调度探测留在布局层；`useInfiniteList` 失活断开观察器、激活恢复且不重复创建、卸载使在途请求失效；`MSystemStatus` 离线轮询随失活/隐藏暂停恢复 | `useAutoRefresh.keepalive.test.ts`（KeepAlive 失活/切回/隐藏）；`MobileKeepAlivePolling.test.ts`（实际 `MWorkers` 与 `MOpsSummary` 切走后 33s 无列表/概览请求，切回无立即刷新且仅单次周期）；`useInfiniteList.test.ts`（失败重试、重复加载、卸载）；`useInfiniteList.keepalive.test.ts`（失活观察器） | 原：Worker 切告警后 33s 仍收到 `queries/workers`，概览切走后重复 `ops/summary`；整改后：失活页 0 周期请求，壳层徽标/维护探测保留 |
| MD3  | `MFileList.vue` `toggleArrivalToday` 清空状态筛选时抑制 `statusFilter` watcher 的重叠重置，同一次筛选只触发一次列表加载；汇总、收叠、搜索与下拉刷新时机不变                                                                                                                                                   | `MFileList.tenant.test.ts`：待处理→今日到达、取消、切回待处理均只请求一次列表且不重查汇总；下拉刷新保留今日到达只请求一次列表与一次汇总                                                                                                                                                               | 原：直接点击两次相同 `pageNo=1,pageSize=15,arrivalToday=true`；整改后：一次                                                      |
| MD4  | `MSystemStatus.vue` 非空租户只由 `useTenantReload` 初始化一次，空租户由 `onMounted` 兜底一次；`loadStatus` 增加请求序号与销毁保护，迟到成功/失败不覆盖新状态；失活后不触发回跳/401 跳转；离线轮询仅在页面激活且文档可见时运行                                                                                 | `MSystemStatus.test.ts`：非空租户 1 次、空租户 1 次、主动强刷 forceRefresh、401 回登录并保留 redirect、旧请求不覆盖新状态、失活后迟到成功/401 不跳转、离线轮询失活后停止                                                                                                                              | 原：状态页每次初始化 2 次页面请求（叠加全局维护检测共 3 次）；整改后：页面 1 次                                                  |
| MD5  | `MWorkflowRuns.vue` 定义缓存与状态计数分别使用 `useTenantRequestScope` 绑定租户/查询版本，计数失败保留旧值且不阻塞主列表；运行 ID 搜索计数仍走详情接口且按最新查询提交                                                                                                                                        | `MWorkflowRuns.race.test.ts`：定义缓存切租户旧 A 不覆盖 B、关键词慢计数不覆盖新计数、租户切换旧计数不覆盖 B、运行 ID 搜索慢响应不覆盖新 ID、计数失败保留旧计数且主列表正常展示                                                                                                                        | 原：`cachedDefs`/`statusTotals` 异步后直写；整改后：各链独立版本保护，计数与主列表互不阻塞                                       |

### 全量数据分工复核

- **首页与详情**：`MOpsSummary` 继续只轮询概览（30s），`MTenantDailyProgress`/`MWorkflowRunProgress` 复用 `useDailyProgress`/`useWorkflowExecutionProgress`/`useProgressSnapshot`；`MJobInstanceDetail` 的运行详情 5s 与心跳 10s 独立并保留实例/步骤作用域；`MWorkflowViewer` 保留渲染版本保护。现有 `MOpsSummary.context`、`MTenantDailyProgress`、`MWorkflowRunProgress`、`MJobInstanceDetail`、`MWorkflowViewer.context`、`useDailyProgress`、`useWorkflowExecutionProgress` 用例均通过。
- **列表**：`MFileList`、`MWorkflowRuns` 保持 `useInfiniteList` 追加方式并补失败重试/重复加载/卸载/失活观察器用例；`MJobInstances` 游标追加、`MExecutionLog` 30 条与 Trace 深链、`MAlerts` 轮询合并、`MApprovals`/`MCatchUpPanel` 列表与操作分离、`MWorkers`/`MOutbox` 30s 前台节奏与写后刷新均保持原实现与既有用例通过。
- **非列表**：`MMyAccount` 身份/通知状态、`MDesktopOnly` 导航、`MSystemStatus` 按 MD4 处理；`MobileLayout` 壳层徽标 30s 轮询与维护/调度检测仍在布局层运行且不随子页面失活；移动端各页未改 UI/交互。

### 手机端本地验证

- 移动端及共享刷新/列表套件：**33 个文件 / 160 个用例通过**（含新增 MD1–MD5 用例）。
- 新增用例先对整改前代码复跑确认失败（20 个用例中 15 个失败，随后修复转通过）。
- 未执行：真实设备/双租户、前后台切换、弱网、登录恢复、断网切换和真实推送联验（待联验）。

## 八、深度复核修正与最终验证（2026-12-22）

深度复核逐文件对照方案与红线后补充修正如下：

- `FileTemplateList.vue` 恢复点击提交后的分页快照语义，输入筛选词未点搜索时不改变当前列表，翻页/搜索/刷新/切租户仍按原行为同步分页；补永久用例。
- `MFileList.vue` 仅当切换“今日到达”确实清空状态筛选时才折叠叠卡，保留原交互。
- `TagSearchTab.vue` 在必填校验与空租户短路前先失效在途搜索，复用 `useLatestListLoad.invalidate()`；补永久用例。
- `GeneralApprovalsTab.vue` 翻页/刷新/重试继续使用当前筛选输入（与原 `load()` 行为一致）；补永久用例。
- `PartitionView.vue` 实例变为无效时主动失效旧请求；`MSystemStatus.vue` 状态请求校验租户快照，避免切到空租户后旧响应写回；均补永久用例。
- `OutboxList.vue` 保留原独立编排（列表先提交、统计后提交），不套用单一提交时序的公共层，已登记保留原因。
- 清理 `docs/README.md`、`docs/reports/README.md` 与 `mobile-refresh-strategy.md` 的非必要表格/换行格式化噪音，仅保留语义新增；修正 MD5 运行 ID 搜索计数口径说明。

最终验证（工作树 `fix/data-reactivity-governance`）：

- `npm run verify:local`：全部通过；`519` 个测试文件 / `2921` 个用例通过（含本轮新增 6 个永久回归用例），lint、typecheck、i18n、API drift、架构/可读性/可维护性、治理门禁、Vite 构建、bundle 预算与 npm audit 均通过。首次复核复跑曾出现 `NotificationTenantFormFocus.test.ts` 在并行负载下焦点时序失败，单独复跑 5/5 通过，整链复跑全绿。
- 仍未执行：真实双租户联验、真实浏览器截图/请求逐项对照、移动端真机/弱网/前后台/断网切换验收（均保持待联验）。

## 八、三树合并前复核待办整改

依据[三树合并前复核](../reports/2026-12-22-three-worktree-review.md)与治理方案新增待办。**未修改 UI 风格和交互**；本地实现与回归如下。

### 1. P1 租户数据残留与未处理拒绝（FileList / useCursorList）

- `useCursorList.ts`：租户作用域列表增加同步租户监听，切换（含切到空租户）立即调用 `clear()`：通过 `useLatestListLoad.invalidate()` 失效在途请求并释放 loading，清空行、total、当前/下一页/历史游标、pageNo 与 error；同时暴露 `clear` / `invalidate`。FileList 与 AiAuditList 自动获得切换清理。
- `FileList.vue`：新增同步租户监听，切换时同步 `filters.tenantId`，清空汇总、业务类型选项、详情/审计数据与抽屉、到达组抽屉，避免旧租户内容残留；`useTenantReload` 回调固定当前租户并提交查询快照后返回 `load()` Promise；列表加载使用 `useCursorList` 的 `rethrow:false`，失败写入 `loadError` 供表格错误态和重试，不再产生未处理拒绝。`AiAuditList` 切租户同时清空已选审计与详情抽屉。
- 回归：`FileList.arrival.test.ts` 新增 A→空清空（含在途请求迟到不写回）、A→B 慢响应立即清空、B 失败不保留 A 行/汇总且重试恢复等 5 个用例（文件共 13 项）；`useCursorList.test.ts` 新增租户切换/空租户清空、在途请求失效与错误清理。整改前复跑前 4 个新增 FileList 用例失败并触发未处理 `B list failed` 拒绝，整改后全部通过。
- “A 失败后旧行由 ProTable 仍展示”风险同时因切换时先清空而收敛；真实后端跨租户返回数据仍未验证。

### 2. P2 旧游标与新输入混用（FileList 查询快照）

- `FileList.vue` 区分输入草稿与已提交查询快照：`commitFilters()` 仅在初始化、搜索、重置、汇总卡筛选、路由 Trace 深链与租户重载时调用；翻页、刷新、写后刷新与 ProTable 分页变化沿用已提交快照，绝不再用实时 `filters` 覆盖查询条件。搜索/重置/筛选卡仍先重置游标再加载，搜索触发时机不变。
- 回归：`FileList.arrival.test.ts` 覆盖未提交 Trace 输入不随旧游标发送（下一页保持空 traceId 与旧游标）、提交搜索后重置 `page=1`/`cursor=null` 并按新 traceId 请求、前进失败保留历史与已提交条件、重试成功后回退保持新 traceId；原 FE-DATA-02 前进/回退用例保持通过。

### 3. D5 / MD4 集成复核与本地验证

- MD4 `MSystemStatus` 单次初始化、空租户兜底、请求序号/失活不重跳与离线轮询暂停的本地实现和 7 项回归保留；与公共树 MA3 的展示映射/离线恢复合并冲突仍需合并阶段人工处理并复验。
- 定向回归：`file-center`、`observability`、`useCursorList`、`useTenantReload` 共 **34 个文件 / 189 个用例通过**（含 FileList 13 项）。
- 全量单测最终 **519 个文件 / 2927 个用例通过**；`npm run typecheck`、`npm run lint:check`、Prettier、`npm run verify:governance` 全部通过；真实双租户、弱网、前后台与浏览器截图对照仍待联验。


## 2026-12-23 filters.tenantId 遗留项收口

按 2026-12-23 决策将两页既有 `filters.tenantId` 覆盖行为作为租户隔离缺陷整改：`WorkflowDefinitionList.vue` 移除 query 中 `tenantId` 与覆盖注释，请求只使用 `useLatestListLoad` 的 `ctx.tenantId`，`watch(tenant.tenantId, { flush: 'sync' })` 清空旧行、总数、选择并重置分页；`JobDefinitionList.vue` 移除 `filters.tenantId`/`tenantIdOverride`，租户统一取 `tenant.tenantId`，`useJobDefinitionsPaged` 切租户时不保留旧租户 placeholder 数据并重置页码；`useJobDefinitionEditDrawer` 提交/编辑租户改取当前租户。新增 `WorkflowDefinitionList.tenant.test.ts`、`JobDefinitionList.tenant.test.ts` 覆盖切租户清空旧行、新租户重取与旧响应迟到不写回；真实双租户环境仍待联验。
