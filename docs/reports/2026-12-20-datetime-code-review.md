# 日期时间、业务编码与字符编码复核

修复与验收进度见[日期与编码待办](https://github.com/pinpols/file-batch-system/blob/main/docs/plans/todo-master.md#前端日期与编码复核)（FE-D01–FE-D16）。以下复核结论对应检查时的工作区。

2026-12-20，前端 `87ae14612` 加当前工作区改动，配对后端 `5789ff0f2`。本轮只评审。依据[日期时间契约](../engineering/datetime-contract.md)、[交互约定](../engineering/ui-interaction-conventions.md)及[枚举元数据](../engineering/meta-enum-coverage.md)。

## 范围和现状

扫描 src 下 867 个 .vue 和 .ts 文件，排除 .test.ts、.spec.ts、.d.ts、__tests__ 与 api.generated.ts。各列为匹配文件数，可重叠，不能换算成页面覆盖率。桌面与移动子集不含独立布局和共享组件。

| 范围 | 文件 | 引用 datetime 工具 | DatetimeColumn | DatetimeText | 时间点或范围共享选择器 | CopyableText | useEnumLabel |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| src | 867 | 80 | 38 | 18 | 10 | 95 | 18 |
| views | 294 | 45 | 36 | 13 | 8 | 74 | 6 |
| views-mobile | 20 | 13 | 0 | 0 | 0 | 0 | 10 |

共享链路为 DatetimeColumn → DatetimeText → utils/datetime.ts。DateRangePresetPicker 按日期和时间点分别取业务时区和展示时区。移动端直接调用格式函数也能复用同一逻辑。Cron 明示计算时区、日历月份模型、营业时刻、ISO 日期合法性校验和标注 UTC 的导出时间可保留。以下路径以各仓 src 或模块名为起点。

## P1 查询与导出

1. **告警结束日丢数据（源码确认）**。桌面 AlertList.vue:58–60,578–602、移动 MAlerts.vue:478–494 通过 api/alertsQuery.ts:20–21 传含首尾的日期。后端 OpenAPI:5606–5607,12840–12855 要求包含结束日。ConsoleOpsQueryService.java:498–507 对两端均调用 ConsoleQuerySupport.java:110 的零点解析，AlertEventMapper.xml:53–57,90–94 以 last_seen_at 小于等于该零点过滤。选择同一天仅命中零点，计数、列表及 DefaultConsoleReportExcelExportApplicationService.java:92–99 的告警导出同受影响。建议后端对齐 ConsoleJobQueryService.java:189 的 parseFlexibleInstantEndOfDay，前端继续传原日期。验证当日零点、中午、末微秒及次日零点。
2. **移动快捷日期跟随设备**。layout-mobile/mobileSearchUtils.ts:42–68 → MJobInstances.vue:403–405、MAlerts.vue:478。UTC 设备在 2026-12-19T16:30Z 取今天为 19 日，上海业务日为 20 日。今天、昨天、近七天应从共享业务日期计算，保留 MTenantDailyProgress.vue 已有用法。
3. **两种审计报表漏最后一秒的小数部分**。reportCatalog.ts:64–86、ReportExportHub.vue:519–530 将结束值设为 23:59:59.000，转换失败还回退到 UTC。OperationAuditMapper.xml:65 和 AuditLogMapper.xml:58 使用包含式上界。23:59:59.500 会被排除。复用 datetime.ts:170–177 次日零点减一微秒的规则，抽出任意日期范围转换，非法日期阻止下载。现有 ReportExportHub.test.ts:164–165 只断言 ISO 形状。
4. **移动文件搜索误判作业编码**。后端 ValidResourceCode.java:36 接受字母开头、最长 128 位，移动 mobileSearchUtils.ts:13,36 仅识别至少三位大写形式且无长度上限。MFileList.vue:333–349 将 abc_1、AB 转成 fileName。api/file.ts:66–68 与 FileRecordMapper.xml:47–65 分别走文件名模糊匹配和关联作业精确匹配。建议提供文件名、作业编码、Trace ID 的显式筛选，自动猜测允许纠正，避免把普通文件名全部归为作业编码。
5. **大整数编号无法直达**。mobileSearchUtils.ts:28–33 对 #9007199254740993 返回 null，MJobInstances.vue:517–524、MWorkflowRuns.vue:379–400 会走其它搜索。工作流数字查询还有首 100 条本地匹配限制。建议保留十进制字符串并核对详情查询契约，验证大编号和首屏外记录。

## P2 时间展示和统计

- 四张 AI 卡片直接去掉 Z。AiJobDiagnosisCard.vue:212、AiWorkflowDiagnosisCard.vue:255、AiOpsCapacityCard.vue:235、AiServerDiagnosisCard.vue:129 对上述样本均输出 12-19 16:30:00，上海应为 12-20 00:30:00。统一先转展示时区再缩短。aiMessagePresentation.ts:135–146、aiConversationGroups.ts:22、AiChat.vue:1264 的分组与时间也要用同一展示日界线。
- RetryTimelinePanel.vue:9,65–72、operationsToolkit.ts:171 按设备时区解析、按展示时区输出。UTC 设备输入 10:00，固定延迟 60 秒，上海显示 18:01。TimezoneConverterPanel.vue:83–84 默认钟表与来源时区也可能不一致。建议时间点输入输出同区，显式换算工具按所选来源初始化。
- ReportExportHub.vue:390–402 用设备日期补七天，ConsoleDashboardQueryMapper.xml:282–290 按数据库会话日期聚合并从 current_date 减 days 开始，可能多取一日。统一业务日边界、图表与总数窗口，复核数据库会话时区及首尾日。
- JobBundleRecoveryPanel.vue:7、TenantCopyConfigDialog.vue:163 使用浏览器 toLocaleString，DraftRecoveryBanner.vue:36–38 自取时分。改用 fmtDatetime 或 fmtClockTime。
- JobInstanceList.vue:1048–1064 将 500ms 显示为 0s，共享 fmtDuration 显示 500ms。ReportExportHub.vue:341 和 OpsExtraPanel.vue:314 等另收秒数。统一以毫秒为内部单位，按展示需求指定精度，避免误把秒当毫秒。

## P2 编码与展示

- useFormValidate.ts:143 的通用 code 规则未限制长度。jobDefinitionWizardRules.ts:9、useJobDefinitionEditDrawer.ts:45、fileTemplateValidation.ts:7、CalendarMiniCreateDrawer.vue:110、WindowMiniCreateDrawer.vue:152 重复同一 128 位表达式。建议共享字符规则和长度参数。dependsOnJobCode 的 64 位上限与后端创建 DTO 一致，应单独保留。
- JobDefinitionList.vue:177–190 为链接加复制，CatchUpApprovalsTab.vue:67–87 有权限走链接、无权限才提供复制，SchedulerQueueTable.vue:10 用标签。建议统一长编码完整查看与可选复制，保留导航权限。RetriesTab.vue:103、DeadLettersTab.vue:157 直接显示状态码，建议按 useEnumLabel 提供译名并保留原码回退。未逐个核实元数据是否有译名。
- api/reports.ts:29–41 与 api/tenantPackageExcel.ts:11–25 对同一双文件名响应头分别得到 report.xlsx 和 报表.xlsx。前者取首项，后者优先 UTF-8 filename*。建议共享后者的优先级，补普通名称、空格、非法转义及双字段顺序用例。真实服务是否同时发送两项待验。
- 867 个源文件均可严格 UTF-8 解码，无 BOM 或替换字符。fileTemplateForm.ts:11–12 与 FileTemplateList.vue:767–768 重复默认 UTF-8，表单允许填写来源和目标字符集。aiTextAttachment.ts:25 严格 UTF-8，operationsToolkit.ts:78–99 检查 BOM 和 UTF-16，职责不同。尚未验证实际上传、转码和 Excel 内容。

## 验证

两批定向 Vitest 共 12 文件 83 项通过，gen:api:check 通过。check:i18n 双语 8361 键对齐，静态引用失败，SystemStatusPage.vue:599–602 缺 nav.workerManagement、nav.myWorkers、nav.triggers、nav.opsDiagnostic。Node 在 TZ=UTC 调用移动工具、抽取实际时间函数和文件名解析片段，指定上海展示与业务时区对照。未运行真实浏览器全页面、数据库查询、Excel 下载或线上环境验收。下一步先补 P1 的边界和请求参数回归，再按领域收拢共享实现。

## 整改记录（2026-12-20）

- **P1 全部修复**：
  1. 后端 `ConsoleOpsQueryService.java` 告警查询 `endDate` 改为 `parseFlexibleInstantEndOfDay`（对齐作业实例语义，列表/统计/Excel 导出同步修复），`ConsoleOpsQueryServiceTest` 新增当日末微秒断言并 5/5 通过。
  2. 移动端 `mobileSearchUtils.ts` 快捷日期改为基于 `todayBusinessDate` / `businessDateOffset` / `recentBusinessDateRange` 的平台业务时区计算。
  3. `datetime.ts` 抽出 `dateRangeToIsoInstants`（次日零点减 1 微秒 `.999999Z`，非法日期返回 `null` 阻断下载），`ReportExportHub.vue` 接入替代 `23:59:59` 与 UTC 回退。
  4. 新增 `src/utils/resourceCode.ts` 对齐后端 `ValidResourceCode`（≤128 位、`dependsOnJobCode` 64 位），`MFileList.vue` 增加「自动 / 文件名 / 作业编码 / 链路 ID」显式切换。
  5. `parseNumericIdInput` 保留十进制字符串支持 `>2^53` 雪花 ID，`instanceApi.detail` / `workflowRunDetail` 支持 `number | string`，`MWorkflowRuns.vue` 改直查详情取消首 100 条截断。
  6. `SystemStatusPage.vue` 缺失的 4 个 i18n 引用已无残余，`check:i18n` 全量通过。
- **P2 全部收敛**：
  - 4 张 AI 诊断卡改用 `fmtShortDatetime`；`aiMessagePresentation.ts` / `aiConversationGroups.ts` / `AiChat.vue` 统一走 `displayDayBoundaries` 展示日界线。
  - `operationsToolkit.ts` / `RetryTimelinePanel.vue` / `TimezoneConverterPanel.vue` 统一输入输出同区解析。
  - `ReportExportHub.vue` 7 日趋势补齐改为 `recentBusinessDates`，后端 `ConsoleDashboardQueryMapper.xml` 4 条日趋势 SQL 改为 `greatest(#{days}::int - 1, 0)`。
  - `JobBundleRecoveryPanel.vue` / `TenantCopyConfigDialog.vue` / `DraftRecoveryBanner.vue` 替换 `toLocaleString` 与手工时分为 `fmtDatetime` / `fmtClockTime`。
  - `JobInstanceList.vue` / `ReportExportHub.vue` / `OpsExtraPanel.vue` 统一收敛到 `fmtDuration` / `fmtDurationSeconds`。
  - 6 处重复编码正则收敛到 `src/utils/resourceCode.ts`；`RetriesTab.vue` / `DeadLettersTab.vue` 接入 `useEnumLabel`；`CatchUpApprovalsTab.vue` 统一 `CopyableText`；下载文件名解析收敛到 `src/utils/download.ts`；`DEFAULT_FILE_CHARSET` 抽离复用。
- **整改后验证**：后端 `ConsoleOpsQueryServiceTest` 5/5 通过；前端 `TZ=UTC` 定向 Vitest 6 文件 39 项通过，`check:i18n`、`eslint --max-warnings=0`、`typecheck` 通过。

## 2026-12-21 本地数据与浏览器验收补充

详见配对后端[本地验收记录](https://github.com/pinpols/file-batch-system/blob/main/docs/verifications/local-frontend-docs-and-e2e-acceptance-2026-12-21.md)：

- **FE-D01**：真实 PG 写入零点/中午/末微秒/次日零点 4 行，告警列表与 Excel 均含前 3 条、排除次日零点。
- **FE-D02**：Chromium UTC 设备固定 `2026-12-19T16:30:00Z`，移动作业今天/昨天/近 7 天请求参数分别为 `2026-12-20`、`2026-12-19`、`2026-12-14..2026-12-20`。
- **FE-D03**：真实 PG 文件审计与操作审计导出均包含 `23:59:59.500` 与 `23:59:59.999999`，排除次日零点；非法日期阻断由单测覆盖。
- **FE-D04**：移动文件搜索 `abc_1` 自动 jobCode/切文件名 fileName，128 位 jobCode、129 位 fileName，trace-123 traceId，请求参数一致。
- **FE-D05 / FE-V02**：`#9007199254740993` 详情请求精确无精度丢失；真实第 2 页实例号精确搜索 total=1、部分输入 total=0。
- **FE-D10**：作业运行列表 500ms 实际显示 `500ms`，未显示为 0s。
- **FE-D14**：实测报表与租户配置包响应头为 ASCII `filename` 且共用 `download.ts`；filename* 优先、换序、空格与非法转义由单测覆盖。
- **FE-D16**：`check:i18n` 全量通过；zh/en 系统状态页无 raw key，工具提示覆盖运维诊断、Worker 管理、触发器（我的 Worker 受限分支由翻译键与单测覆盖）。
- **定向单测**：24 个复核关联文件 222 项通过。`D06–D09/D11–D13/D15` 仍保留待进一步实页/上传转码验收，不按通过统计。

