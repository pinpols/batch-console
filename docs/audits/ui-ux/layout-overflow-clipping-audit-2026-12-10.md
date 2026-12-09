# 全站桌面页面文字遮挡、横纵滚动条与空态实测排查（2026-12-10）

## 1. 审查范围与实测基线

- **目标**：在补齐本地演示数据后，逐一排查全站桌面页面与子标签页是否存在文字遮挡/截断、外层或表格横向滚动条、以及首屏不合理纵向滚动条（含双重滚动条与分页掉出首屏）。
- **运行环境**：
  - 前端：`http://127.0.0.1:5173`（分支 `fix/tabs-flyout-and-config-sync` 当前工作区）
  - 后端：`http://127.0.0.1:18439` + 本地 PostgreSQL `batch_platform`（租户 `ta`）
  - 角色与语言：`config-admin`（`ROLE_ADMIN`），`zh-CN`，暗色模式截屏复核
  - 视口：`1280×720`（典型笔记本）与 `1440×900`（标准桌面）
- **覆盖分母**：**91 个**桌面路由及 Hub 子标签页（覆盖工作台、作业编排、文件管理、调度资源、运行监控、告警投递、平台管理全 7 组；0 报错、0 异常跳转）。

## 2. 总体结论

- **已达标项**：
  - 外层整页 / 非表格横向滚动条：**0 处**。
  - 表头多行折行（`th .cell` 高度 > 36px）：**0 处**。
  - 顶部标签栏与右侧动作区重叠碰撞：**0 处**。
  - 已重构的 `治理 · 租户配额`（`QuotaPanel.vue`）在双视口下 6 张卡片均 **0 横滚、0 纵滚、0 挤压**。
- **仍存在的问题**：
  - **P0 文字遮挡 / 截断 / 双重纵滚**：**5 处**（均已通过实时 DOM 检测 + 1280×720 暗色截图实证）。
  - **P1 首屏外层纵向滚动条**：**25 页**（其中 13 页 > 200px，12 页仅 19–140px 微溢；10 页导致分页条掉出 720px 首屏）。
  - **P2 表格横向滚动条**：**29 张表**（其中 10 张在 1280 与 1440 双视口下均有 81–867px 横滚，19 张仅在 1280 笔记本有 8–137px 轻度横滚）。

## 3. P0：文字遮挡、截断与双重滚动条（5 处）

| 页面 / 入口 | 源码位置 | 实测现象（1280×720 实证） | 根因 | 建议修复 |
| --- | --- | --- | --- | --- |
| 变更与同步 · 密钥 (`/config/management?tab=secrets`) | `src/views/system/components/ConfigSecretsTab.vue#L56` | `密钥` 列把 `secretRef` 与中文 `secretName` **紧贴拼在同一行并截断**（如 `secret://ta/db/replica-readonly报表只读库连接`）；`生效止` 被右侧固定 `操作` 列硬切（`2027-02-08 00:!`）；整表横滚 `+867px`（1440 下仍 `+733px`） | 组件使用了 `<div class="cell-stack">` 但未在 `<style scoped>` 中定义纵向堆叠样式；且 13 列中存在 4 个独立 `174px` 时间列 | 在公共样式或组件中补齐 `.cell-stack` 纵向布局；将「生效起/止」与「轮换起/止」分别合并为 2 行堆叠列，收窄冗余列宽 |
| 调度快照 · 历史 (`/scheduler/snapshot?tab=history`) | `src/views/scheduler/SchedulerSnapshot.vue#L406` | `策略 / 组` 列第 3 行 `配额重置策略: SLIDING_WINDO'` 末字母被**硬截断无省略号**；每行 3 行高导致 15 条记录拉出 `+568px` 纵滚，分页条掉出首屏 `+536px` | 单元格宽度偏窄且未设 `text-overflow: ellipsis`；3 行卡片式单元格放大了 15 行总高 | 策略/组与重置策略改为 2 行紧凑排布并补全省略号与 tooltip；历史明细表支持定高容器或默认更紧凑行高 |
| 文件列表 (`/files/list`) | `src/views/file-center/FileList.vue#L70` | `业务类型` 下拉框把「全部业务类型」截断为「全部业务...」（`dx: +12px`）；1280 宽下 5 项筛选 + 4 个右侧按钮折成两行，把底部 `TablePagerBar` 挤出 720px 首屏（`bodyV: +65px`） | `bizType` 选框使用 `query-w-120`，且筛选区未压缩次级项宽度导致操作按钮换行 | 将 `bizType` 调宽至 `query-w-140` 并适度收紧 `fileName`/`traceId` 宽度，使 1280 下筛选条保持单行 |
| 通知 · Kafka Topics (`/system/notifications?tab=eventCatalog&catalogTab=topics`) | `src/views/observability/EventCatalog.vue#L670-L677` | 1280×720 下出现**内外双重纵向滚动条**：左侧 `.catalog-list__body` 内滚 `+278px`，同时外层 `.layout-main__body` 纵滚 `+141px` | `.catalog-list__body` 写死 `max-height: 40rem`（640px），叠加顶栏与双层 Tab 后超过 720px | 改为视口自适应高度 `max-height: clamp(20rem, calc(100dvh - 17rem), 38rem)` |
| 治理 · 租户配额 (`/governance/quota`) | `src/views/governance/QuotaPanel.vue` | 搜索框 placeholder「搜索策略编码或描...」末字略被输入框右缘裁切（约 8–10px）；卡片区本身 0 滚 0 截断 | 关键字输入宽度偏窄 | 适度加宽关键字输入框（约 +24px） |

## 4. P1：外层纵向滚动条与分页掉出首屏（25 页）

### 4.1 轻度纵滚（19–140px，基本仅 1280×720 溢出，投入产出最高）

| 页面 | 1280×720 `bodyV` | 1440×900 `bodyV` | 分页是否掉出首屏 | 主要原因 |
| --- | --- | --- | --- | --- |
| 配置批量导入 (`/config/tenant-package`) | `+139px` | `0px` | 否 | 步骤条 + 拖拽区留白偏高 |
| 调度快照 · 持久化等待 (`/scheduler/snapshot?tab=waits&waitTab=persistent`) | `+96px` | `+60px` | 1280 `+41px` | 双层 Tab + 15 行表格总高略超 |
| 文件列表 (`/files/list`) | `+65px` | `+3px` | 是（被挤出） | 筛选条操作按钮在 1280 折行（见 P0） |
| 调度快照 · 跨日历等待 / 作业依赖等待 | `+57px` | `0px` | 否 | 双层 Tab + 筛选工具条总高偏高 |
| Worker · 列表 (`/workers/management?tab=workers`) | `+57px` | `0px` | 1280 `+25px` | 顶部常驻 2 条全宽 `<el-alert>`（离线提示 + 共享池提示）占去约 90px |
| 通知 · 订阅规则 / Webhook (`/system/notifications?tab=rules\|webhooks`) | `+45px` | `0px` | 1280 `+13px` | 顶部常驻 `.notification-scope-alert` 精确多占 45px |
| 审计中心 · 文件审计 / 操作审计 (`/observability/audit`) | `+31px` / `+17px` | `+29px` / `+22px` | 否 | 15 行高 + 查询栏间距略超 1 屏 |
| 平台设置 · 租户分片 / 到达组治理 / 流水线观测 · 步骤 | `+21px` / `+19px` / `+19px` | `0px` | 否 | 1280 高度临界微溢 |

### 4.2 重度纵滚（>200px，多区块/图表/卡片堆叠型页面）

| 页面 | 1280×720 `bodyV` | 1440×900 `bodyV` | 主要原因 |
| --- | --- | --- | --- |
| 平台设置 · 原子节点 (`/system/settings?tab=atomic-task-types`) | `+1151px` | `+1409px` | 顶部运行态面板 + 说明条 + 参数 Schema 长表整页平铺 |
| 运维诊断 (`/ops/diagnostic`) | `+587px` | `+380px` | 7 张诊断卡片默认全部展开 15+ 行原始键值（且长 key 截断），建议默认折叠为摘要态、点击展开详情 |
| 调度快照 · 历史 (`/scheduler/snapshot?tab=history`) | `+568px` | `+316px` | 3 行超高单元格 × 15 行（见 P0） |
| 批次日窗口详情 (`/scheduler/batch-days/2026-12-09?calendarCode=default_calendar`) | `+491px` | `+433px` | 详情摘要 + 时间带 + 关联作业列表纵向堆叠（详情页可接受，可优化间距） |
| 作业实例分片 (`/monitor/job-instances/177252?tab=partitions`) | `+391px` | `+1132px` | 实例详情摘要卡 + 分片表纵向叠加 |
| 使用统计 (`/observability/usage?tab=usage`) | `+389px` | `+338px` | 筛选 + 3 指标栏 + ECharts 趋势图 + 15 行明细表同屏堆叠，分页掉出 `+322px` |
| 容量画像 (`/observability/usage?tab=capacity`) | `+336px` | `+296px` | 4 MetricCard + 双图表 + 明细表同屏堆叠 |
| 流水线观测 · 流水线 (`/files/pipeline-obs?tab=pipelines`) | `+333px` | `+289px` | 左表 15 行 + 右侧 sticky 详情栏 |
| 工作流运行详情 (`/monitor/workflow-runs/703390`) | `+320px` | `+162px` | 执行进度图 + 基础信息 + 节点表（详情页合理纵滚，可微压间距） |
| 告警列表 (`/observability/alerts`) | `+306px` | `+151px` | 卡片流每页 15 条 + 顶部筛选与分组条，分页掉出 `+273px` |
| 发布管理 (`/config/releases`) | `+283px` | `+133px` | 左侧时间线卡片流 6 项 + 顶部筛选，分页掉出 |
| 平台设置 · 维护设置 (`/system/settings?tab=maintenance`) | `+217px` | `+92px` | 状态头 + 3 段表单卡片纵向堆叠 |
| 治理 · 批次窗口 (`/governance/windows`) | `+203px` | `+76px` | 24 小时重叠对照时间线 + 窗口列表同屏堆叠，分页掉出 `+171px` |

## 5. P2：表格横向滚动条（29 张表）

### 5.1 双视口（1280 与 1440）均有明显横滚（10 张，优先优化列组合与宽度）

| 页面 | 列数 | 1280×720 横溢 | 1440×900 横溢 | 典型冗宽来源 |
| --- | --- | --- | --- | --- |
| 变更与同步 · 密钥 | 13 | `+867px` | `+733px` | 4 个独立 174px 时间列 + 原因/创建人 |
| 流水线观测 · 分发 | 13 | `+721px` | `+587px` | 文件/通道/状态/重试/多时间/回执等 13 列平铺 |
| 流水线观测 · 步骤 | 13 | `+685px` | `+551px` | 13 列步骤监控字段平铺，缺列显示配置 |
| 作业实例分片 | 13 | `+618px` | `+482px` | 13 列分片范围/进度/Worker/多时间列 |
| 通知 · 终态通知 | 9 | `+481px` | `+347px` | `terminalEventKey(240)` + `errorMessage(220)` + `actions(220)` + `deliveryStatus(180)` + `eventType(180)` 过宽 |
| 调度快照 · 策略 | 14 | `+471px` | `+337px` | 14 列配额上限/突发/组共享平铺 |
| 调度快照 · 持久化等待 | 13 | `+437px` | `+303px` | 3 个独立时间列 + `requestId`/`traceId` 同屏 |
| 调度快照 · 队列 | 12 | `+253px` | `+119px` | 12 列并发/突发/窗口到期平铺 |
| API Key (`/system/api-keys`) | 8 | `+235px` | `+101px` | 仅 8 列却横溢 `+235px`，各列固定 `min-width` 偏宽 |
| 审计中心 · 操作审计 | 9 | `+215px` | `+81px` | 仅 9 列，时间(174)+动作(176)+操作人(172)+Trace(168) 偏宽 |

### 5.2 仅 1280×720 轻度横滚（1440 下无横滚，19 张，微调 `width`/`min-width` 即可归零）

- **100–137px**：`审批中心 · 通用审批` (+137px, 8列)、`治理 · 业务日历` (+125px, 7列)、`文件渠道` (+113px, 10列)、`调度快照 · 跨日历等待` (+111px, 10列)、`综合查询 · 死信队列` (+111px, 9列)、`工作流定义` (+107px, 9列)、`工作流运行` (+102px, 9列)。
- **35–93px**：`告警策略 · 作业监控` (+93px, 7列)、`作业定义` (+83px, 7列)、`调度快照 · 历史` (+81px, 10列)、`综合查询 · 渠道回执` (+77px, 8列)、`到达组治理` (+65px, 9列)、`批次日重放 / 历史重放` (+57px, 8列)、`综合查询 · 重试记录` (+47px, 9列)、`作业运行` (+35px, 9列)。
- **≤20px（几乎肉眼难察、改几像素即消）**：`Worker · 自定义任务类型` (+17px, 7列)、`文件模板` (+15px, 9列)、`使用统计` (+11px, 8列)、`告警路由` (+8px, 9列)。

## 6. 造数后剩余空态说明（9 处，均非遗漏）

- **按需输入查询类（5 处，设计如此）**：`Trace 诊断`（需输入 traceId）、`平台设置 · 标签管理`（需选资源类型+编码）、`平台设置 · 标签搜索`（需输入标签键）、`批次日重放 · 结果版本`（需输入业务键查询）、`通知 · 事件类型`（右侧 Schema 未登记提示）。
- **受后台实时调度线程动态维护（3 处）**：
  - `Worker · 指纹看板` 与 `调度快照 · Workers`：本地仅平台共享池 `default-tenant` 运行真实 Worker 进程，`ta` 静态节点在更新心跳约 60 秒后会被运行中的协调器自动回收为 `OFFLINE`。
  - `调度快照 · 跨日历等待`：已造入 4 条 `calendar_dependency_wait`，因 `ta` 未配置阻塞级 `calendar_dependency`，在线协调器自动将 `WAITING` 推进为 `OPENED`；将顶部状态筛选从「等待中」切换为「全部/已放行」即可看到 4 条记录。
- **单实例样本特征（1 处）**：`作业实例分片`（`/monitor/job-instances/177252?tab=partitions`）所抽样实例 `177252` 无分片记录。

## 7. 实施与复测对比（Before / After，2026-12-10）

已完成全部三批整改（P0 文字遮挡/截断/双重纵滚 + P1 轻重度外层纵滚与分页出屏 + P2 全部表格横滚收口），并在本地 `1280×720` 与 `1440×900` 双视口下对全部 **91 个**路由与子标签页完成了 Playwright 复测与暗色截屏抽检。

### 7.1 指标对比（91 页 × 双视口实测）

| 检查项 | 整改前（Before） | 整改后（After） | 变化说明 |
| --- | --- | --- | --- |
| 路由异常 / 报错 | 0 | **0** | 91/91 全部正常渲染 |
| P0 文字遮挡 / 截断 / 挤压 | 5 处 | **0 处** | `ConfigSecretsTab` `.cell-stack`、调度历史 `SLIDING_WINDOW` 截断、`FileList` 下拉与单行筛选、`QuotaPanel` 搜索框全清零 |
| 表头多行折行（>36px） | 0 处 | **0 处** | 同时将 `CalendarDependencyWaitTable` / `PersistentWaitTable`「检查次数」列由 `56px` 扩至 `74px`，防止窄屏折行 |
| 筛选栏折行（>54px） | 0 处 | **0 处** | `FileList` 等多条件筛选栏在 1280 下保持单行 |
| 外层 / 非表格横向滚动条 | 0 处 | **0 处** | 全站保持零整页横滚 |
| 双重纵向滚动条 | 2 处（Kafka Topics 等） | **0 处** | `EventCatalog` 改为视口流体 `clamp(18rem, calc(100dvh - 18rem), 38rem)`，`PersistentWaitTable` / `UsageSummary` 精确匹配视口余高 |
| 表格横向滚动条（1280 & 1440） | 29 张表（含 10 张双视口 +81~+867px） | **0 张表** | 全部 29 张表 + 复测补齐的 `UserAccountList`、`ConfigChangeLogsTab`、`ShardCatalogList` 在 1280×720 均验证 `tableH=[]` |
| 列表页分页条掉出 720px 首屏 | 10 页 | **0 页** | 覆盖调度历史、持久化等待、文件列表、流水线（流水线/步骤/分发）、使用统计、告警列表、发布管理、批次窗口、通知规则/Webhook、登录账户 |
| 重度外层纵滚（非详情页） | 10 页（+203~+1151px） | **1 页**（仅 `原子节点` 由 +1151/+1409px 降至 +693/+568px，改为双栏工作台；其余 9 页全部归零） | `运维诊断`（+587→0）、`调度历史`（+568→0）、`使用统计`（+389→0）、`容量画像`（+336→0）、`告警列表`（+306→0）、`发布管理`（+283→0）、`维护设置`（+217→0）、`批次窗口`（+203→0）均在 1280×720 归零；`作业实例详情` / `批次日窗口详情` / `工作流运行详情` 属多区块详情页，保留自然纵向阅读 |

### 7.2 核心代码改动清单

- **全局基线**：
  - `src/styles/app.css`：补齐全局 `.cell-stack` / `.cell-sub` / `.cell-range` / `.cell-range__sub` 纵向堆叠工具类，根除未声明局部样式导致的双行文字粘连。
  - `src/styles/tokens-handoff.css`：收紧 `--table-header-py` 与 `--table-cell-py` 流体区间，消除多页 1280×720 临界 17–31px 纵滚。
  - `src/components/common/DatetimeColumn.vue`：默认列宽由 `174px` 收敛至 `160px`（12px 等宽时间串 `YYYY-MM-DD HH:mm:ss` 含左右内边距完整展示不触发省略号）。
- **P0 与重度多区块页面重构**：
  - `src/views/system/components/ConfigSecretsTab.vue`：生效起/止与轮换起/止分别收口为 2 行堆叠区间列，移除与详情抽屉重复的 `createdAt` 列（横滚 `+867px → 0px`）。
  - `src/views/scheduler/SchedulerSnapshot.vue` & `SchedulerQueueTable.vue`：修复历史策略 `SLIDING_WINDOW` 截断并补齐省略号/tooltip 与视口表高；策略表（14→8 列）与队列表（12→9 列）合并关联指标对。
  - `src/views/ops/OpsDiagnostic.vue` & `OpsDiagnostic.css`：卡片直接展示摘要，将 16 行原始键值明细收纳进可展开 `<details>`，9 张诊断卡在 1280×720 全部一屏可见（`+587px → 0px`）。
  - `src/views/system/MaintenanceSettings.vue`：公告文案与受影响服务改为双列对称排布并收紧分节间距（`+217px → 0px`）。
  - `src/views/system/AtomicTaskTypeCenter.vue` & `components/AtomicRuntimePanel.vue`：执行器门禁改为横向换行标签，任务配置面板改为桌面双栏工作台（左参数/安全门禁，右试用表单/预览/已存配置）。
  - `src/views/observability/UsageSummary.vue` & `src/views/ops/CapacityProfile.vue`：使用统计收紧图表/指标带并给明细表设流体 `max-height`；容量画像宽屏三图同排、覆盖度 JSON 并入折叠面板（均归零）。
  - `src/views/governance/WindowOverlapTimeline.vue` & `QueueConfig.vue`：窗口轨道改为紧凑单行标签 + 视口自适应列表高度（`+203px → 0px`）。
  - `src/views/observability/AlertList.vue` & `src/views/config/ConfigReleaseList.vue`：卡片流与时间线改为内部流体滚动容器，分页条常驻 720px 视口内（均归零）。
  - `src/views/file-center/FileList.vue`、`FilePipelineObservability.vue`、`FilePipelineDispatchesTable.vue`、`SelectedPipelinePanel.vue`、`ArrivalGroupList.vue`：筛选列宽防裁切 + `auto-fill-height` 钉住分页，步骤与分发长表合并关联列并归零横滚。
  - `src/views/observability/EventCatalog.vue`、`src/views/governance/QuotaPanel.vue`、`src/views/system/NotificationManagement.vue`、`src/views/worker/WorkerManagement.css`、`src/views/config/TenantPackageImportWizard.css`、`src/views/scheduler/components/DependencyWaitPanel.vue` & `PersistentWaitTable.vue` & `CalendarDependencyWaitTable.vue`。
- **其余宽表列宽统一收口**：`NotificationTerminalDeliveriesTab`、`ApiKeyList`、`OperationAuditList`、`PartitionView`、`UserAccountList`、`ConfigChangeLogsTab`、`ShardCatalogList`，以及 19 张 1280 轻度横滚表（`GeneralApprovalsTab`、`FileTemplateList`、`DeadLettersTab`、`ChannelReceiptsTab`、`RetriesTab`、`JobMonitoringPolicies`、`WorkflowDefinitionList`、`WorkflowRunList`、`JobDefinitionList`、`BatchDayReplaySessionsTable`、`JobInstanceList`、`CustomTaskTypeList`、`AlertRoutingPanel` 等）。

### 7.3 验证证据

- **Playwright 全站复测**：91/91 路由 × `1280×720` & `1440×900`，`ERRORS=0`、`textClips=0`、`wrappedTh=0`、`wrappedFilters=0`、`outerH=0`、`doubleV=0`；补齐最后 4 张表与 `dispatches` 后，16 页抽检（含 `secrets`/`logs`/`shard-catalog`/`dispatches`/`snapshot-history`/`snapshot-persistent`/`files`/`topics`/`rules`/`quota`/`diag`/`usage`/`maintenance`/`alerts`/`windows`）全部录得 `bodyV=0, bodyH=0, tableH=[], pagerBelow=0`。
- **受影响 Vitest 单测**：18 份测试文件、103/103 用例全部通过（含 `OpsDiagnostic`、`CapacityProfile`、`MaintenanceSettings`、`AtomicTaskTypeCenter`、`ApiKeyList`、`NotificationManagement`、`NotificationTerminalDeliveriesTab`、`QuotaPanel`、`QueueConfigWindowPreview`、`AlertList`、`EventCatalog`、`ConfigReleaseList`、`TenantPackageImportWizard`、`FileList`、`FilePipelineObservability`、`DependencyWaitPanel`）。
- **静态、构建与工程门禁**：`npm run build`（`vue-tsc` + `tsc` + `check:i18n` + `vite build` + PWA）全量通过，预览服务（`:5439`）与开发服务（`:5173`）均已更新；改动涉及视图 ESLint 0 errors，`check:i18n`（7,155 对 key 全对齐）、`check:readability-calls`、`check:test-fixture-sources`、`check:architecture`、`check:comments`、`check:encoding` 全部通过。
- **未改动外部并发文件说明**：工作区中并行修改的 `src/layout/components/LayoutHeader.vue`（1344 行，触发全仓 `check:maintainability`/`check:ui-complexity` 1200 行基线提示）与 `src/layout/components/DisplayTimezoneMenu.vue`（CSS 块暂未闭合，待收口后可再执行 `npm run build` 将最后 4 处细节微调一并打入 `dist/`）均非本次改动范围，已按仓库约定保留原样未覆盖。
