# 前端 Form 与 Table 交互范式深度评估报告（2026-12-07）

> **审查范围**：`src/views/` 全量桌面视图（共 177 个 `.vue` 文件，其中 **81 处**使用表格、**62 处**使用非筛选表单）。
> **评估目标**：识别「强行用 Table 展示非二维台账数据」和「强行用大 Form 承载结构化/可视/微调操作」的页面，给出更贴合业务心智的替代组件与改造优先级。
> **性质**：本报告为架构与体验评审记录，记录发现与建议，不自动授权实施。

## 12 月 7 日复核结论

**部分成立。** 下文保留初评记录，排期以本节复核为准。最值得优先验证的是节假日多日期录入。原文的全量覆盖、P0 定级和投入收益排序缺少相应证据。

**范围与口径。** 复核基于 `main` 的 `bfaaf911f` 及当时工作区中的未提交改动。递归清点 `src/views/**/*.vue` 得到 181 个文件，包含页面、页签、抽屉和子组件。按 Vue 模板元素统计，80 个文件直接声明了 115 个 `ProTable` 或 `el-table`；计入原生 `table` 后是 82 个文件、117 处。59 个文件直接声明了 70 个 `el-form`，其中包含筛选表单。原文没有给出“62 处非筛选表单”的分类清单。以上是源码统计；本次逐项核查了重点建议，没有逐路由操作、测量首屏或采集操作耗时。

| 初评议题 | 复核结论与排期依据 |
| --- | --- |
| 日历与时间窗 | [批次日](../../../src/views/scheduler/BatchDayList.vue)默认打开月历，可切换表格；[窗口编辑器](../../../src/views/governance/GovernanceWindowEditor.vue)已有支持跨日的单窗口 24 小时预览。可单独评估多窗口重叠对照。[节假日维护](../../../src/views/governance/QueueConfig.vue)确实一次只选一天，[前端调用](../../../src/api/governance.ts)把单条记录封装为数组，后端支持批量导入。先验证同一日历下、同类型日期的一次录入；法定假日预设还需明确地区、年份、调休与已有日期冲突的处理方式。 |
| 文件流水线、队列与 Worker | [文件流水线](../../../src/views/file-center/FilePipelineObservability.vue)的 40 个列声明分属运行、步骤、投递、错误四表，各 6、13、13、8 列，选中运行已有右侧阶段详情。[调度队列](../../../src/views/scheduler/components/SchedulerQueueTable.vue)已有分区容量进度条；[租户日进度](../../../src/views/ops/components/TenantDailyProgress.vue)已有图表与数字明细，完成率高也不等于容量告警。[Worker 指纹](../../../src/views/ops/WorkerFingerprintBoard.vue)已有构建版本及 SDK 分组卡、占比和主版本标记。剩余可验证的是能否从异常版本快速定位实例。 |
| 长表单与 JSON | [作业创建向导](../../../src/views/job/JobDefinitionWizard.vue)按步骤加载字段，[文件模板](../../../src/views/file-center/FileTemplateList.vue)默认收起高级格式选项，[批次日重放](../../../src/views/ops/BatchDayReplay.vue)含多份表单、条件字段和折叠区。源码字段总数不能代表首次打开时可见的输入框数。[JSON 输入组件](../../../src/components/common/JsonTextareaInput.vue)编辑时已有语法反馈，对业务键名的约束需另看对应结构定义。 |
| 系统参数、审计与配置差异 | [系统参数](../../../src/views/system/SystemParameterList.vue)确为键、值、操作三列，编辑时键只读，可试行单值就地编辑并保留多行值、校验及写冻结保护。按前缀分组的收益取决于实际键分布。[执行日志](../../../src/views/observability/components/ExecutionLogsTab.vue)已有分栏检视；[配置变更记录](../../../src/views/system/components/ConfigChangeLogsTab.vue)展示摘要 JSON，当前列表契约未保证两份完整版本快照。逐字段差异须先取得可比较的版本。 |

**优先顺序。** 先验证节假日批量录入，再用实际参数样本试点行内编辑。大批量排障、分片泳道、凭证卡片和规则命中模拟需补充典型数据规模、任务频次或接口依据后再排期。运行实例、文件、审批等需要筛选和横向比较的台账可继续使用表格。

---

## 一、总体判断

当前控制台已完成基础视觉与工程基线收口（`ProTable`、`FormDrawer`、`FormDialog`、`ActiveFilterBar`、`useRouteTab`），但在**信息表达范式**上仍存在明显的「CRUD 惯性」——几乎所有列表都默认套表格、所有配置都默认套竖排表单。

值得肯定的现有优秀范例（已跳出纯表格/纯表单思维，可作为站内标杆）：
- `EventCatalog.vue`：提供「探索工作台（左列表 + 右详情）」与表格双视图切换。
- `WorkerManagement.vue`：用状态卡片网格替代传统节点列表。
- `ConfigReleaseList.vue`：用发布时间线表达版本演进。
- `BusinessDayTimetable.vue`：用横向时刻轨道表达当日作业运行分布。
- `ExecutionLogsTab.vue`：采用 `SplitDetailInspector` 左右分栏检视日志详情。

---

## 二、不适合用 Table 展示的 8 类场景

| 优先级 | 场景类型 | 典型页面 | 当前痛点 | 更好的展示形式与组件 |
| --- | --- | --- | --- | --- |
| **P0** | **时间窗与日历规则** | `QueueConfig.vue`（29 列）、`BatchDayList.vue`（14 列） | 把「02:00–06:00 跨日窗口」和「全年节假日」摊成表格，人脑无法感知窗口重叠、空档或月度排布 | **24 小时时间带（Time-Band Track）**直观展示批次窗口覆盖与重叠；**月视图日历网格（Month Calendar Grid）**展示批次日状态与节假日 |
| **P0** | **键值对系统参数** | `SystemParameterList.vue`（仅 3 列：键/值/操作） | 仅 2 列数据却套完整分页表格 + 弹窗编辑，扫读效率低且缺乏按模块分组 | **分组属性清单（Grouped Key-Value Settings）+ 行内点击即编辑（Inline Edit）**，按前缀（`batch.*` / `alert.*`）分组折叠 |
| **P0** | **高密度日志与变更审计** | `ExecutionLog.vue`、`AuditList.vue`、`OperationAuditList.vue`、`ConfigChangeLogsTab.vue` | 等高表格行强制截断 `errorMessage` / JSON，排查需逐行点开；配置变更看不出前后差异 | **紧凑日志流（Log Stream Feed）**：左缘语义色条 + 等宽时间戳 + 级别徽章 + 行内展开结构化载荷；`ConfigChangeLogsTab` 增加 **Before/After Diff 对比视图** |
| **P1** | **多阶段流水线观测** | `FilePipelineObservability.vue`（40 列） | 单页堆叠 40 列维度，横向滚动重，难以一眼看出文件卡在哪个阶段 | **紧凑主行 + 水平阶段进度条（Stage Stepper：接收 → 校验 → 导入 → 处理 → 投递）+ 右侧固定详情检视** |
| **P1** | **拓扑与归属映射** | `TenantPlacementList.vue`、`ShardCatalogList.vue`、`AlertRoutingPanel.vue` | 将「分片 → 租户」「事件 → 规则 → 渠道」的关联关系拍扁成重复字符串行，看不出热点与断链 | **分片泳道卡片（Shard Swimlane Cards）**（每分片一卡，内嵌租户标签与负载水位）；路由规则改为 **流向卡片（Trigger → Condition → Target）** |
| **P1** | **集群指纹漂移对比** | `WorkerFingerprintBoard.vue`（6 列） | 下方按 Worker 逐行平铺，几十台节点时淹没真正漂移的少数实例 | **按指纹版本分组的集群卡片（Grouped Drift Cards）**：主流一致版本默认折叠汇总，漂移版本默认展开并高亮差异字段 |
| **P2** | **凭证与密钥台账** | `ApiKeyList.vue`、`ConfigSecretsTab.vue` | 条目少（通常 3–15 条），宽表显空旷，且「即将过期 / 最后使用 / 作用域」权重不突出 | **紧凑凭证列表项（Compact Credential Rows）**（参考 GitHub Tokens / Stripe Keys）：名称 + 掩码前缀 + 过期倒计时徽章 + 一键轮换/吊销 |
| **P2** | **水位与进度指标表** | `SchedulerQueueTable.vue`、`TenantDailyProgress.vue` | 纯数字列展示「已用/上限」「完成/总数」，阈值风险不直观 | 保留轻量列表结构，但将比值列替换为 **内嵌水位条（Bullet / Progress Bar）+ 阈值变色（>80% 琥珀、>95% 红）** |

---

## 三、不适合用传统 Form 承载的 6 类场景

| 优先级 | 场景类型 | 典型页面 | 当前痛点 | 更好的交互形式与组件 |
| --- | --- | --- | --- | --- |
| **P0** | **超长配置大表单（15–26 项）** | `JobConfigBasicForm.vue`（26 项）、`JobDefinitionList.vue`（17 项）、`FileTemplateList.vue`（17 项）、`BatchDayReplay.vue`（25 项） | 打开抽屉直面 20+ 输入框产生认知窒息，高频必填项被低频高级参数淹没 | **场景预设模板（Presets）+ 核心必填 4–6 项置顶 + 可折叠「高级配置」手风琴**，或左侧锚点分节导航 |
| **P0** | **手写 JSON 大文本框** | `TenantInitConfigDialog.vue`（`specJson`）、`ConfigSyncTab.vue`、部分通知渠道扩展配置 | 手写 JSON 极易拼错键名或漏逗号，提交后才报错 | **可视化键值/Schema 构建器 + 可选「JSON 源码视图」切换**（默认表单引导，专家可切源码粘贴） |
| **P0** | **节假日逐条弹窗录入** | `QueueConfig.vue`（`holidayForm`）、`GovernanceCalendarEditor.vue` | 维护全年 11 天节假日需反复开关 11 次弹窗 | **多选月历面板（Multi-Date Calendar Picker）+ 法定节假日预设一键导入**，点选即增删 |
| **P1** | **If-Then 条件路由规则** | `AlertRoutingPanel.vue`（14 项）、`NotificationRulesTab.vue` | 竖排平铺表单难以直观阅读条件组合逻辑，易配出冲突或漏命中规则 | **自然语言式规则条（Condition Builder：`当 [级别] [等于] [严重] → 投递 [渠道]`）** + 右侧实时命中模拟 |
| **P1** | **单字段微调 / 二元开关弹窗** | `SystemParameterList.vue`（单值修改）、`WorkflowDefinitionList.vue`（活跃运行上限）、`MaintenanceSettings.vue` | 仅改一个数字或开关却弹整张表单框，操作路径冗余 | **行内 Popover 微调器（Inline Popover / Click-to-Edit）** 或 **带二次确认的设置开关行（Setting Toggle Card）** |
| **P2** | **手填编码的排障补救表单** | `SelfServiceRerunTab.vue`、`SelfServiceCompensationTab.vue`、`DeadLettersTab.vue` | 让用户手输 `jobCode` / `bizDate` / `sourceId` 容易填错 | **上下文带入的命令确认面板（Command Action Sheet）**：顶部锁定目标实体摘要卡，用户仅填「操作原因」即提交 |

---

## 四、应继续坚持 Table / Form 的场景（避免过度设计）

以下场景本身就是高基数二维台账或简洁明确的单次录入，**Table / 短 FormDialog 是最优解，不应为了「炫技」改卡片或可视化**：

- **保留 Table**：`JobInstanceList`、`WorkflowRunList`、`JobStepInstanceList`、`PartitionView`、`FileList`、`ArrivalGroupList`、`GeneralApprovalsTab`、`CatchUpApprovalsTab`、`OutboxList`、`UserAccountList`、`TenantList`（多维筛选、排序、批量勾选、分页导出）。
- **保留 Form**：`Login`、`MyAccount`（改密）、`WorkflowTriggerDialog`、`DependencyCreateDialog`、`CalendarMiniCreateDrawer`、`WindowMiniCreateDrawer`（2–5 字段，边界清晰）。

---

## 五、分阶段改造建议（按 ROI 排序）

1. **第一批（投入小、体感跃升最大）**：
   - `SystemParameterList` → 分组 Key-Value + 行内编辑（砍掉单值弹窗）。
   - `QueueConfig` 批次窗口 & 节假日 → 24h 时间带预览 + 多选月历录入。
   - `SchedulerQueueTable` / `TenantDailyProgress` → 比值列升级为内嵌水位进度条。
2. **第二批（显著降低运维排查与配置心智负担）**：
   - `JobConfigBasicForm` / `FileTemplateList` → 高级参数默认折叠 + 常用场景预设。
   - `ConfigChangeLogsTab` / `ExecutionLogsTab` → 紧凑日志流 + Before/After Diff 对比。
   - `WorkerFingerprintBoard` → 按版本分组的漂移卡片（主版本折叠、漂移高亮展开）。
3. **第三批（体验锦上添花）**：
   - `TenantPlacementList` / `AlertRoutingPanel` → 分片泳道卡片与自然语言规则条。
   - `ApiKeyList` / `ConfigSecretsTab` → 紧凑凭证卡片视图。
