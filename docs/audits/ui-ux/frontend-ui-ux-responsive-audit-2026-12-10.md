# 前端桌面端 UI/UX、配色质感、图表、JSON 与表格列深度审查及修复报告（2026-12-10）

> 审查范围：`batch-console` 桌面端全局设计令牌、壳层导航、弹窗/抽屉/表单编辑器、二级页面、全站图表（ECharts 及趋势视图）、JSON 查看/编辑/对比组件、115 张桌面端数据表，以及笔记本（`1280×720` / `1366×768` / `1440×900`）与大屏（`1920×1080` / `2560×1440` / `3440×1440`）响应式适配。
>
> **范围边界**：按用户明确要求（“移动端暂时不要动”），本次未修改 `src/layout-mobile/**` 与 `src/views-mobile/**`，并完整保留工作区既有移动端未提交改动。
>
> **评估与实施边界**：正文第 1–6 节（含经用户明确授权后全面落地的首页 A1–A5 / B1–B3 / C1–C3 跨仓可视化能力）均已完成本地代码实施与对应验证；移动端继续保持未修改。

## 1. 系统性根因与全局配色/质感/动效修复

| 维度 | 发现的根因 | 已实施修复 |
| --- | --- | --- |
| 语义层级与表面层次塌陷 | `element-override.css` 曾将 `--el-fill-color-light` 映射为与卡片底色相同的纯白，导致表头、次级面板与卡片表面融成一片；全站散落多处历史 `#1677ff`/`#909399`/`rgba(0,0,0,...)` 混色。 | 在 `src/styles/tokens-handoff.css` 建立明暗双主题四级文字阶梯（确保次级与占位文字在凹陷底/白卡/暗卡上均达 WCAG AA ≥ 4.5:1）、引入 `--surface-recessed` 与 `--syntax-*` 令牌、统一 `--motion-duration-*` / `cubic-bezier(0.22, 1, 0.36, 1)` 缓出曲线；深色主/语义按钮收敛为宝石色阶并匹配高对比前景字。 |
| 主题切换与交互过渡生硬 | Light↔Dark View Transition 交叉淡入淡出存在中段亮度塌陷；按钮保留塑料渐变与双层阴影且内外质感割裂；表格行悬停过渡挂在 `tr` 上导致固定列出现透明接缝；多处斜向渐变背景阻断 `background-color` 悬停过渡。 | `src/styles/app.css` 改为静态旧视图 + 280ms 单向新视图淡入；`element-override.css` 剥离塑料渐变、将行悬停过渡迁至 `td.el-table__cell` 并补齐不透明固定列悬停底 `--table-row-hover-bg-opaque`；移除 `.el-input-group` 双像素接缝、平缓下拉项悬停态、为浅底 `.el-tag` 增加微描边。 |
| 顶栏、标签栏与控件一致性 | 顶栏租户选择器存在框套框（外框 + 内层 Select 边框）；深色头像蓝底白字对比度不足；`LayoutTabs` 残留旧蓝光晕与未过渡按钮；`<el-tooltip>` 包裹按钮时拦截 `Enter`/`Space`。 | `LayoutHeader.css` 统一顶栏所有状态胶囊到同一 `--surface-recessed` 凹陷底面、内层选择框去边框并由外层承载聚焦环、头像改用 `--button-primary-bg`/`--button-primary-text`；补齐按钮 Tooltip `:trigger-keys="[]"` 与 `LayoutTabs` 丝滑过渡。 |
| 二级页面与表单编辑器打磨 | 多处页面使用 `border-left` 导致圆角卡片左角被挤压；`JobDefinitionWizard` 顶置表单纯开关项标签贴顶；`ConfigSyncTab` 环境胶囊继承表单项 `32px` 行高拉成高椭圆；`MaintenanceSettings` 在 2K 屏偏左留白；`AlertList` 在 `detailJson` 为空时触发渲染崩溃。 | 将左侧强调条统一重构为圆角 `::before` 竖条（`OnboardingCenter`、`JobDefinitionWizard`、`ConfigSyncTab`、`MaintenanceSettings`、`AlertList`）；修复顶置表单开关标签垂直居中、`ConfigSyncTab` 环境胶囊行高、`MaintenanceSettings` 2K 居中、`DateRangePresetPicker` 2K 宽度与 `alertResourceTarget.ts` 空值防御。 |

## 2. 全站图表（饼/柱/折线/仪表盘）深度优化

| 问题 | 修复位置与内容 |
| --- | --- |
| **Dashboard 契约字段错配（P0）**：`job-stats`、`alert-trend`、`trigger-stats`、`worker-load` 后端返回 OpenAPI 长表结构，旧 `normalizeDashboardBundle` 按旧宽表字段读取，导致趋势图与分布图长期全 0 或空态。 | 重构 `src/api/dashboard.ts` 按 OpenAPI 长表透视聚合（同时兼容旧宽表格式），并在 `src/api/dashboard.test.ts` 补齐契约回归单测。 |
| **暗色主题切换不响应 & 语义色倒置（P0）**：`useOpsSummary` 与 `TenantDailyProgress` 仅一次性读取 DOM `.dark` 类；多页硬编码浅色 `OPS_CHART_COLORS`；`UsageSummary` 未指定系列色导致“失败”渲染为绿色。 | 在基础层 `src/charts/echarts.ts` 集中维护明暗色板与暗色透明 `loadingOptions`，新增响应式 `src/composables/useChartTheme.ts` 统一接入 `useOpsSummary`、`OpsTrendPanel`、`OpsDistPanel`、`OpsExtraPanel`、`TenantDailyProgress`、`CapacityProfile` 与 `UsageSummary`；修正 `UsageSummary` 与 `ReportExportHub` 成功绿/失败红语义色。 |
| **图表视觉质感、占比与阅读体验（P1）**：面积图平涂发灰、堆叠柱中间带圆角凹口、饼环过厚无中心合计、Tooltip 溢出裁切且暗色柱标白描边、1280px 网格边距浪费超 50% 高度、`tenantUsage` 个位数配置与万级运行量共用线性 Y 轴导致压扁。 | 升级 `src/charts/echarts.ts` 与 `src/views/ops/composables/useChartOptions.ts`：毛玻璃 `confine: true` 等宽数字 Tooltip、纵向线性渐变面积填充（`0.22 → 0.01`）、仅最顶非零堆叠段圆角、现代细环（`['56%','78%']` + `padAngle: 3` + 中心合计）、水平色阶 SLA 达标条形图、仪表盘数字色与弧色联动、消除暗色柱标白边；`OpsExtraPanel` 将配置资产拆为顶部 4 枚指标卡 + 活跃量水平条形图；`TenantDailyProgress` 改用富 HTML 数量/占比 Tooltip 并修正 1280px 下 5 阶段卡片单行排布。 |

## 3. JSON 展示、编辑与对比组件重构

| 问题 | 修复位置与内容 |
| --- | --- |
| **树形换行、深层展开失效与 int64 截断（P0）**：`JsonNode` 嵌套对象/数组键名后强制换行；≥ 3 层无法一键全部展开；`JsonPreview` 用原生 `JSON.parse` 截断超 `2^53` 雪花 ID；未转义引号/换行；`app.css` 全局旧 `.json-preview` 规则覆盖间距导致浮动按钮遮挡正文。 | 重构 `src/components/common/JsonNode.vue` 与 `src/components/common/JsonPreview.vue`：键名与子容器折叠触发器同行渲染、空 `{}`/`[]` 单行直显、继承父级全局展开指令彻底修复深层一键展开、接入 `safeParseJson` 与 HTML 实体解码并标识非法 JSON 原文、超 240 字符长字符串支持折叠、新增吸顶轻量工具栏（类型/数量徽标 + 体积 + 树形/原文切换 + 一键展开收起 + 复制及键盘焦点/无障碍播报）；清理 `app.css`、`ConfigReleaseList.css`、`TenantList.vue` 历史覆盖样式；新增 `src/components/common/JsonPreview.test.ts`（4 项用例）。 |
| **弹窗、输入框与 Diff 体验（P1）**：`JsonPreviewPopover` 双重边框且悬停/点击冲突；`JsonTextareaInput` 缺少 `.stop` 导致 `ConfigSyncTab` 双重读文件并绕过校验，缺少格式化/压缩/复制；`WorkflowDesignerDiff` 漏渲染边差异与节点修改详情。 | 统一 `.json-preview-popover` 无双框样式与 `65dvh` 高度上限并改为 `trigger="click"`；`JsonTextareaInput.vue` 增加格式化/压缩/复制、错误描边、`@drop.prevent.stop`、`dragleave` 子节点防抖与清理过期文件名；移除 `ConfigSyncTab.vue` 重复拖放处理；补齐 `WorkflowDesignerDiff.vue` 节点关键字段快照、边差异行及删除态危险色；替换 `MappingDraftAssistant` 只读文本域为 `JsonPreview`，修复 `FileTemplateDetailDrawer`、`WorkflowDefinitionList`、`ExecutionLog`、`FileAuditDialog`、`JobDefinitionDetail`、`AuditList`、`LineageEvidence`、`HeartbeatProgressPanel`、`AiMessageContent` 与 `JsonSyncPanel` 调用瑕疵。 |

## 4. 全站桌面端 Table 列精简、去横向滚动条与消除非超长省略号

- **系统性修复**：在 `src/styles/element-override.css` 为 `:has(.row-actions)` 补齐免裁切规则，避免 `<RowActions>` 在操作列右侧被静默截断；修复 `AlertRoutingPanel` 与 `BatchDayReplay` 两处原样展示未格式化 ISO 时间戳的缺陷；将全站约 40 处偏窄的 `118–152px` 完整时间列与 `70–98px` 日期/状态/枚举列统一放宽至安全宽度（完整时间 `164–168px`、日期 `106px`、状态标签 `92–118px`），并移除短枚举/状态/ID 列上不必要的 `show-overflow-tooltip`。
- **重点精简的高溢出/高截断表格**（目标：在 `1280×720` 笔记本 ~1,020px 表宽下默认无横向滚动条，非必要内部 PK / 详情抽屉重复列不默认展示，相关性强的主次信息采用两行堆叠）：
  - `BatchDayList`（14 列 / 1,684px → 7 列 / ~900px）、`WorkflowRunDetail`（12 列 / 1,532px → 7 列 / ~920px）、`ExecutionLog`（9 列 / 1,254px → 6 列 / ~860px）
  - `DeadLettersTab`（10 列 → 6 列）、`ExecutionLogsTab`（8 列 → 6 列）、`RetriesTab`（9 列 → 5 列）、`ChannelReceiptsTab`（8 列 → 7 列，适配分栏检查器）
  - `JobStepInstanceList`（8 列 → 6 列，去重复跳转操作列）、`LineageEvidence`（动态表按字段类型定宽并默认收敛至 6 列）、`ConfigChangeLogsTab`（11 列 → 7 列）、`ConfigSecretsTab`（10 列 → 6 列）
  - `CalendarDependencyWaitTable`、`PersistentWaitTable`、`JobDependencyWaitTable`（三张依赖等待表去除重复时间与内部列，放宽全部日期与状态）
  - `FileTemplateList`（模板 9→6 列、渠道 10→6 列）、`WorkerManagement` 抽屉表（8→5 列，不再超出 920px 抽屉）、`FileAuditDialog`（8→6 列）、`OidcIdentityBindingsDrawer`（6→4 列）
  - `OutboxList`（重投/投递双表精简）、`PartitionView`、`TriggerList`、`AuditList`、`AlertRoutingPanel`、`ApiKeyList`、`WorkflowRunList`、`JobInstanceList`、`WorkflowDefinitionList`、`OperationAuditList`、`UserAccountList`、`ResultVersionGovernancePanel`、`FileList`、`NotificationTerminalDeliveriesTab`、`BatchDayReplaySessionsTable`、`ArrivalGroupList`、`FilePipelineObservability`、`TenantDailyProgress`、`QueueConfig`、`SchedulerQueueTable`、`SchedulerSnapshot`、`UsageSummary`、`TraceDiagnostic`。

## 5. 笔记本与 2K/4K 大屏适配

- 全站排版、间距、顶栏/侧栏及控件高度统一走双轴流体 `clamp(...)` 令牌；修正 1280px 笔记本下漏斗卡 3+2 落单、日期预设选择框 2K 下文字截断、登录页与维护设置页在 2K/超宽屏下的视觉居中与行宽控制，以及 720p 下 JSON 弹层与图表画布高度分配。

## 6. 首页（`/ops/summary`）A1–A5 / B1–B3 / C1–C3 可视化全面落地

按用户拍板（“A到C 全部落地”），已完成配对后端 `file-batch-system` 与前端 `batch-console` 的全链路实现与契约同步：

### A 类（复用首页已拉取数据，零额外首屏请求）
1. **A1 · 「今日运行」顶部紧凑运行脉搏条**（`OpsDailyPulseBar.vue`）：首屏展示今日作业运行环、SLA 达标环、Worker 在线/排空/离线分段条、在线槽位水位（C3）与较昨日同比徽标（C2）及可点击异常快捷胶囊。
2. **A2 · 「今日运行 › 运行时间线」24h 并发密度与 SLA 截止标记**（`timetable.ts`、`BusinessDayTimetable.vue`）：与 136px 泳道标签列 1:1 对齐的 24 小时并发柱条（含峰值并发、启动数、失败态着色）及泳道内 SLA 截止竖线/超时态标记。
3. **A3 · 「今日运行」近 7 天作业量与失败率迷你趋势**（`OpsDailyInsights.vue`）：直接复用 `job-stats.dailyTrend`，以堆叠柱 + 失败率右轴折线呈现 7 日基线对照。
4. **A4 · 「状态分布」全量作业状态圆环 & 热节点活跃分片排行**（`opsSummaryCharts.ts`、`OpsDistPanel.vue`）：使用 `job-stats.byStatus` 升级为带中心合计的全量作业状态圆环，并新增 `activePartitionsByWorker` 热节点活跃分片排行。
5. **A5 · 「SLA 与用量」伴随指标卡 & 最慢作业对比图**（`OpsExtraPanel.vue`）：在 SLA 仪表盘右侧补齐 4 项核心伴随指标（按时完成、SLA 违约、SLA 样本数、平均耗时）与较昨日达标率变化徽标，并新增 Top 8 最慢作业（平均 vs 最大耗时）分组对比柱图。

### B 类（接入后端既有调度与文件聚合接口）
1. **B1 · 调度队列饱和度与瓶颈原因卡片**（`OpsQueueSaturationCard.vue`）：接入 `GET /api/console/scheduler/snapshot`，按队列展示作业并发/有效上限、分片饱和度进度条、等待数、最长等待时长与 `bottleneckReason` 语义徽标。
2. **B2 · 亚日级调度并发 vs 有效上限趋势图**（`OpsTrendPanel.vue`、`opsSummaryCharts.ts`）：接入 `GET /api/console/scheduler/snapshot/history`，按时间正序绘制运行作业、有效上限（虚线）与活跃分片曲线。
3. **B3 · 今日文件到达概览卡**（`OpsDailyInsights.vue`）：接入 `fileApi.summary` 异步展示今日到达、待处理、已处理、处理失败 4 项可点击直达指标与状态比例条。

### C 类（配对后端新增非破坏性接口与 OpenAPI 同步）
1. **C1 · 真实 15 分钟 / 1 小时分桶趋势**（后端 `GET /api/console/dashboard/realtime-trends`）：基于 PostgreSQL 17 `date_bin` 分桶并在 Java 层补齐连续时间轴、`JobInstanceStatus` 生命周期归类，前端「运行趋势」升级为真实 `1h (15分) / 6h (15分) / 24h (1时)` + `7天 / 14天 / 30天` 六档切换。
2. **C2 · 周期同比增减幅**（后端 `GET /api/console/dashboard/period-comparison`）：对比今日 vs 昨日及近 N 天 vs 前 N 天的作业总量、失败数、告警数与 SLA 达标率百分点差值，接入「今日运行」脉搏条、「运行趋势」顶部对比摘要条（`OpsPeriodComparisonStrip.vue`）及「SLA 与用量」达标率徽标。
3. **C3 · Worker 槽位容量分母与水位汇总**（后端 `GET /api/console/dashboard/worker-load` 非破坏性新增 `workerCapacities` 与 `capacitySummary`）：基于 `batch.worker_registry.current_load / max_concurrent` 提供单节点槽位使用率条形图与在线槽位总体水位汇总（因库表无原生 CPU/内存指标，严格采用真实槽位并发上限作为权威容量分母，不伪造宿主硬件指标）。

### 保留克制边界
- 「我的待办」页签继续保持纯处置流，不塞入大图表打断值班处置；全站不引入 3D / 雷达图等高噪声视觉元素。

## 7. 验证证据与边界

- **后端契约与真实 PostgreSQL 集成验证**（`../file-batch-system`）：`check-console-openapi-paths.py`（445 路由一致）、`check-api-field-naming.py`（camelCase 通过）、`check-openapi-breaking.sh`（`oasdiff` 0 ERR 破坏性变更）、`spotless:apply`、5 个单测/契约测试类 33/33 通过（含 `ConsoleOpenApiFieldContractTest` 全量 DTO↔OpenAPI 校验），以及真实 PostgreSQL 17.11 Testcontainers 集成测试 `ConsoleDashboardSlaMapperIntegrationTest` 2/2 通过（覆盖 `date_bin` 亚日分桶、周期同比与 Worker 槽位容量 SQL）。
- **本地工程门禁与单测**：执行 `npm run gen:api:check`、`npm run verify:local`、`npm run check:docs`、`npm run check:changelog`（覆盖 ESLint、TypeScript 类型检查、7,312 条双语词条对齐、OpenAPI 漂移检查、UTF-8 编码、中文注释、架构边界、环境变量治理、可维护性、调用现场嵌套、UI 复杂度、全部 439 个测试文件 / 2,573+ 项 Vitest 单测、Vite 生产构建、Bundle 体积预算及生产依赖漏洞审计）。
- **多视口浏览器与无障碍复检（隔离预览 + 模拟响应）**：基于生产构建 `vite preview` 与模拟 Console API，在 `1280×720`、`1366×768`、`1440×900`、`1920×1080`、`2560×1440` 五组桌面视口 × 明/暗双主题对 15 个核心与二级页面（含登录、首页 4 个图表页签、作业运行、批次日表格、作业向导、告警、配置同步、租户配置包、队列表单抽屉、维护设置、我的账户、工作流设计器）执行自动化检查与人工逐张视觉核图，核实路由无误跳、整页与顶栏无溢出、表格无横向滚动条、零脚本错误、theme-color 同步及 axe-core WCAG 2.0 AA `critical/serious` 违规清零。
- **证据边界**：上述验证均为无真实后端的本地门禁与模拟响应预览，**不代表**真实后端联调验收、四角色真机回归或生产环境发布验收。
