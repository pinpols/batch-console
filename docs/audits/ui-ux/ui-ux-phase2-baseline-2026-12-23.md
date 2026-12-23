# 控制台 UI/UX 第二阶段首轮基线（2026-12-23）

2026-12-23 · 基线 `origin/main` `557a94c93`（#544 已合并）及决策分支补记 `43f1ba2e8`。对应 [UI/UX 第二阶段方案](../../engineering/ui-ux-governance.md#5-第二阶段决策记录) 的确认范围：**只取证、建基线、补登记，不修改 UI/交互**。本轮为本地确定性 Mock / Chromium 首轮基线，非真实后端、非真机验收。

> **第二轮补充见第 5 节**（2026-12-23 同日晚些时候）：补齐三条任务点击链与 P-01～P-07 改前/改后对照；并校正首轮取证脚本的两处 Mock 缺口（同名夹具日期与告警覆盖），首轮 8 张截图保留为历史记录，不再作为有数据基线。

## 1. 环境与证据

| 项 | 内容 |
| --- | --- |
| 启动方式 | 当前工作树本机 Vite dev server `http://127.0.0.1:5291`（独立端口，未复用其他工作树服务） |
| 浏览器 | Playwright Chromium，无头 |
| 视口 / 主题 / 语言 | 1280×720 / 浅色 / zh-CN |
| 角色 / 租户 | `ui-harness-admin`（Mock 管理账号）/ `ta` |
| 数据来源 | `installUiHarnessMocks(..., { mobileFixtures: true })` + `installApprovalVisualFixture`；告警与执行日志用例内补充确定性 Mock；全部为本地模拟数据 |
| 原始记录 | [`assets/ui-ux-phase2-2026-12-23/baseline.json`](./assets/ui-ux-phase2-2026-12-23/baseline.json) |
| 截图 | `assets/ui-ux-phase2-2026-12-23/` 下 8 张当前版本截图（清单见各任务） |

## 2. 三条核心任务

本轮采用**按任务步骤顺序打开路由 + 页面就绪后截图/量测**的首轮基线；未完成全链路鼠标点击串联、请求次数、焦点顺序与耗时记录，未在真实后端执行写入或审批。这些未验项保留在下一轮。

### 2.1 值班排障

路径：运营总览（今日运行）→ 告警事件 → 作业运行 → 作业实例详情（fixture `1001`）→ 执行日志。

| 步骤 | 路由 | 页面就绪观察 | 页面级溢出 | 截图 |
| --- | --- | --- | --- | --- |
| 1 | `/ops/summary?tab=daily` | 今日运行视图渲染；页签、KPI 与运行区可见 | html X/Y = 0 / 0 | `task1-1-ops-summary-daily.png` |
| 2 | `/observability/alerts` | 告警事件列表（卡片流；Mock 两条 OPEN 告警）加载 | 0 / 0 | `task1-2-alerts.png` |
| 3 | `/monitor/job-instances` | 作业运行列表加载，共 2 行 Mock 实例 | 0 / 0 | `task1-3-job-instances.png` |
| 4 | `/monitor/job-instances/1001` | 实例详情路由打开（fixture `1001`） | 0 / 0 | `task1-4-job-instance-detail.png` |
| 5 | `/observability/queries?tab=executionLogs` | 执行日志页签加载，1 条 Mock 日志 | 0 / 0 | `task1-5-execution-logs.png` |

**本轮发现（不改 UI，待后续提案/评审）**：

- 当运营概览返回完整的确定性摘要（`pendingApprovals=3`、`openAlerts=120`、`criticalAlerts=2`、`failedJobs=1`、`slaBreaches=1` 等）时，切到「我的待办 / attention」页签，`.fit-dashboard-viewport` 在 1280×720 下 `scrollHeight - clientHeight = 40px`（中文），页面外层无溢出；截图 `finding-ops-attention-rich.png`。
- 现有代表性 Harness 的 attention 用例走默认空摘要，未覆盖该有数据布局；本条作为阶段二首轮发现，不在本轮修复。需在后续提案中复核卡片列数/基线高度与一屏回退规则，并补有数据夹具与英文/多视口量测。

### 2.2 文件到达

路径：运营总览（今日运行）→ 文件列表。

| 步骤 | 路由 | 页面就绪观察 | 页面级溢出 | 截图 |
| --- | --- | --- | --- | --- |
| 1 | `/ops/summary?tab=daily` | 今日运行视图可见 | 0 / 0 | `task1-1-ops-summary-daily.png` |
| 2 | `/files/list` | 今日到达/待处理/已处理/失败四项汇总与文件列表加载（2 行 Mock 文件） | 0 / 0 | `task2-1-files-list.png` |

未完成：从汇总卡点击进入文件列表的点击链、状态筛选/文件详情/关联作业跳转与返回、请求序列和焦点归还；保留下一轮。

### 2.3 审批处置

路径：`/approvals?tab=general` → 行内「详情」抽屉 → Esc 关闭。

| 步骤 | 观察 | 页面级溢出 | 截图 |
| --- | --- | --- | --- |
| 1 | 通用审批列表加载 3 行固定夹具（本人待审、他人待审、已通过各 1） | 0 / 0 | `task3-1-approvals-list.png` |
| 2 | 点击首行「详情」打开审批详情抽屉；Esc 后抽屉关闭 | 0 / 0 | `task3-2-approval-detail.png` |

未完成：通过/拒绝/批量确认/部分失败的真实写入与审批结果核对；按既定测试数据授权范围在真实后端或目标环境补验（本轮不执行写入）。

## 3. P-01～P-07 已实施变更补登记

对应 [UI/UX 第二阶段方案 5.3](../../engineering/ui-ux-governance.md#53-已实施变更补登记)：P-01～P-07 均已在 #533/#535 合入，状态保持 **“已实施、对照待补”**，本轮不关闭。

- 本轮已采集当前版本运营概览截图（`task1-1-ops-summary-daily.png`、`finding-ops-attention-rich.png`）与文件/审批相关截图，可作为后续对照的当前态素材。
- **改前对照截图仍缺**：需在 #533 之前的 `c7719fb2d`（或对应旧构建）用同一数据/视口/语言补拍，并与当前版本按组件与状态逐项对照；本轮未伪造旧版截图、未修改 UI、未更新视觉基线。
- P-05 刷新行为、P-06 骨架加载态需要交互/时序采样；当前截图不足以单独证明，列入下一轮补证。

## 4. 验证边界与下一步

- 本轮证据全部为确定性 Mock / Chromium 本地结果，**不代表**真实后端、真实权限/写入、四角色、真机 WebKit/Android、软键盘、读屏或 PWA 独立模式验收。
- 下一步按确认的 5.4 顺序补齐：
  1. 值班排障：补全点击链、请求/焦点/耗时、有数据 attention 发现复核，并补 P-01～P-07 改前/改后对照截图；
  2. 文件到达：汇总→筛选→记录→关联作业→返回完整点击与返回上下文；
  3. 审批处置：授权测试数据下的详情/确认/批量部分失败，Mock 与真实后端分开记录。
- 证据不足或未运行的项继续保持待补，不标为完成；发现的问题只登记与提案，不直接改版。


## 5. 第二轮补充（2026-12-23 本地 Mock/Chromium）：点击链与 P-01～P-07 对照

环境同第 1 节（`127.0.0.1:5291` 独立 Vite dev server、Playwright Chromium 无头、1280×720、浅色、zh-CN、`ui-harness-admin`/`ta`）；改前对照另从 `git archive c7719fb2d`（#533 之前）在临时目录起独立 dev server（`127.0.0.1:5292`），使用同一套确定性 Mock、视口与语言。全部为本地模拟数据，**非真实后端、非真机验收**。

- 原始点击链记录：[`clickthrough.json`](./assets/ui-ux-phase2-round2-2026-12-23/clickthrough.json)
- 改前/改后记录：[`p-items-before-after.json`](./assets/ui-ux-phase2-round2-2026-12-23/p-items-before-after.json)
- 截图目录：[`assets/ui-ux-phase2-round2-2026-12-23/`](./assets/ui-ux-phase2-round2-2026-12-23/)
- 首轮 Mock 缺口校正：首轮脚本的 `daily-progress` Mock 固定返回 `bizDate: 2026-12-10`，与页面请求日期（`2026-12-23`）不匹配，进度卡实际停留在空态/加载态；本轮按请求回显 `bizDate` 并补充完整 `counts`/`coverage`。告警 Mock 改为任务内最后注册的确定性路由（2 条 OPEN 告警，其中 1 条带 `jobInstanceId=1001`），修复首轮告警列表 0 行与本轮首跑告警 0 行问题。两处均为取证夹具问题，未改生产代码。

### 5.1 三条任务点击链结果（当前版本）

| 任务 | 步骤与实际结果 | 证据 |
| --- | --- | --- |
| 值班排障 | ① 今日运行（有数据摘要 + 已加载每日进度）→ 点击脉搏条「告警 120」→ `/observability/alerts?status=OPEN`（572ms，7 个 API 请求，2 张告警卡）；② 点击「查看作业运行」→ `/monitor/job-instances/1001`（510ms，5 个请求）；③ 详情页「更多 → 执行日志（审计检索）」→ `/observability/trace?traceId=0123456789abcdef0123456789abcdef`（1069ms；真实入口落点为链路诊断页，不是直接到综合查询页签）；④ 直接打开 `/observability/queries?tab=executionLogs`，执行日志表 1 行；所有页面 html 外层溢出 0 | [今日运行](./assets/ui-ux-phase2-round2-2026-12-23/task1-1-ops-summary-daily.png)、[告警列表](./assets/ui-ux-phase2-round2-2026-12-23/task1-2-alerts.png)、[实例详情](./assets/ui-ux-phase2-round2-2026-12-23/task1-3-job-instance-detail.png)、[链路诊断](./assets/ui-ux-phase2-round2-2026-12-23/task1-4-job-logs-trace.png)、[执行日志](./assets/ui-ux-phase2-round2-2026-12-23/task1-5-execution-logs.png) |
| 文件到达 | ① 今日运行点击文件汇总「待处理」→ `/files/list?fileStatus=RECEIVED`（1138ms，7 个请求），**列表中仍有 2 行**（未应用 `fileStatus` 筛选）；② 页内手动点击「待处理」汇总卡 → 473ms 后收窄为 1 行；③ 点击文件名 → 文件详情抽屉 374ms 可见；Esc 关闭后焦点回到文件名链接；④ 通过列设置开启默认隐藏的「链路 ID」列 → 点击 trace 链接到 `/observability/trace?traceId=trc-file-0001` → 浏览器返回仍回到 `/files/list?fileStatus=RECEIVED`，保留 1 行筛选结果 | [概览跳转后（2 行未筛选）](./assets/ui-ux-phase2-round2-2026-12-23/task2-1-files-after-overview-kpi.png)、[手动状态筛选（1 行）](./assets/ui-ux-phase2-round2-2026-12-23/task2-1b-files-manual-status-filter.png)、[详情抽屉](./assets/ui-ux-phase2-round2-2026-12-23/task2-2-file-detail-drawer.png) |
| 审批处置 | ① 通用审批列表 3 行固定夹具（本人待审/他人待审/已通过）；② 点击本人待审行「详情」→ 抽屉 422ms 可见；③ Esc 关闭后焦点回到「详情」按钮；④ 他人待审行「通过」→ 填写 Mock 审批意见 → 确认，发出 1 次 `/approve` 请求并提示「已通过审批 APR-OTHER-0002」（仅 Mock，不代表真实写入/权限结果） | [审批列表](./assets/ui-ux-phase2-round2-2026-12-23/task3-1-approvals-list.png)、[详情抽屉](./assets/ui-ux-phase2-round2-2026-12-23/task3-2-approval-detail.png)、[通过确认](./assets/ui-ux-phase2-round2-2026-12-23/task3-3-approve-dialog.png)、[结果提示](./assets/ui-ux-phase2-round2-2026-12-23/task3-4-approve-result.png) |

**本轮新发现（只登记，不改 UI / 不扩范围）**：

1. **运营概览文件 KPI 跳转未应用筛选**：`OpsDailyInsights.vue` 点击今日到达/待处理/已处理/失败会带 query 跳 `/files`（`arrivalToday=1` 或 `fileStatus=...`），但 `FileList.vue` 只初始化/同步 `fileId` 与 `traceId`，未读取 `fileStatus`/`arrivalToday`；URL 显示筛选条件而列表仍为全量 2 行。页内汇总卡筛选正常。后续提案需统一深链筛选契约并补跨页回归。
2. **文件列表无直接「关联作业」跳转**：默认列为文件名/渠道/业务日/状态/到达时间/操作，`traceId` 默认隐藏，详情抽屉无关联作业入口；本轮仅能通过列设置开启链路列后跳转链路诊断页。任务 2 的「关联作业」环节仍缺直接入口证据，列入后续提案/待验证清单。
3. **1280×720 运营概览 7 日趋势/有数据态触发合法回退**：当前 `.fit-dashboard-viewport` 在 clientHeight=654 时因低于最小可读字号阈值（0.917）触发 `fitFallback=true`（scale=1、zoom=1），内部自然滚动 112px（今日运行）/骨架态 84px；页面外层 `htmlOverflow=0`。首轮记录的 attention 40px 亦属此回退态，不是外层整页溢出；是否调整最小缩放基线需后续提案评审。

### 5.2 P-01～P-07 修改前后对照（同一 Mock、1280×720、中文）

| 编号 | 改前（`c7719fb2d`） | 改后（当前版本） | 判定与证据 |
| --- | --- | --- | --- |
| P-01 | 警告条直接显示原始估算参数 `2m/job (default) · slots=2 · cutoff=23:00 default`；覆盖完整显示整行 `.dp-coverage` 提示条；无在线槽位时仅显示通用「预计超过截止时间，建议立即错峰/扩容并评估开启入口准入反压」 | 警告条只保留可读摘要，估算依据收进信息图标 `aria-label=估算依据：单作业均耗时 2 分钟（默认值） · 在线并发槽位 2 · 截止时间 23:00（默认值）`；覆盖完整收为标题旁胶囊 `覆盖完整 9/9`；无槽位变体直接提示「无在线 Worker 槽位，积压无法消化，请先恢复 Worker 节点」 | 本地对照通过（[改前警告条](./assets/ui-ux-phase2-round2-2026-12-23/p01-before-warning-bar.png) / [改后警告条](./assets/ui-ux-phase2-round2-2026-12-23/p01-after-warning-bar.png)、[改前无槽位](./assets/ui-ux-phase2-round2-2026-12-23/p01-before-no-slots.png) / [改后无槽位](./assets/ui-ux-phase2-round2-2026-12-23/p01-after-no-slots.png)、[改前整屏](./assets/ui-ux-phase2-round2-2026-12-23/p01-before-daily.png) / [改后整屏](./assets/ui-ux-phase2-round2-2026-12-23/p01-after-daily.png)） |
| P-02 | 明细表 992px 宽、10 个表头，`headerOverflow=0`，表头高 18px；常规 hover 采样未复现多行同时高亮 | 同为 992px、10 表头、`headerOverflow=0`、表头高 18px；结构改为 `data-active-row` 单一高亮驱动 | 仅本地结构/截图对照（[改前](./assets/ui-ux-phase2-round2-2026-12-23/p02-before-detail-table.png) / [改后](./assets/ui-ux-phase2-round2-2026-12-23/p02-after-detail-table.png)）；**1280×720 中文样本未复现表头溢出与多行高亮，需更窄视口/英文/hover 压力补证** |
| P-03 | 文件概览卡工具区有 2 个按钮：`刷新` + `前往文件中心`；顶部刷新后无统一结果提示 | 工具区仅剩 `前往文件中心` 胶囊链接（按钮 0、链接 1）；顶部刷新按钮唯一，刷新完成后提示「已刷新」 | 本地对照通过（[改前工具区](./assets/ui-ux-phase2-round2-2026-12-23/p03-p04-before-file-tools.png) / [改后工具区](./assets/ui-ux-phase2-round2-2026-12-23/p03-p04-after-file-tools.png)）；刷新加载态覆盖与失败提示待下一轮 |
| P-04 | 顶栏相关入口为 `related-pages__chip`，文件中心入口为 `el-button is-link`（圆角 8px）；样式混用 | 顶栏相关入口与文件中心入口统一为 `jump-chip`（圆角 999px） | 本地对照通过（[改前顶栏](./assets/ui-ux-phase2-round2-2026-12-23/p04-before-header-links.png) / [改后顶栏](./assets/ui-ux-phase2-round2-2026-12-23/p04-after-header-links.png)、工具区同上） |
| P-05 | 先进入「运行趋势」页签再回「今日运行」可看到 7 日趋势；点击刷新（注入 `job-stats` 503）后趋势清空为「暂无数据」；直接进入今日运行在该版本初始即无趋势 | 直接进入今日运行即可独立加载 7 日趋势；注入 `job-stats` 503 后点击刷新，仍保留原趋势画布，无「暂无数据」 | 本地缺陷对照通过（[改前刷新前](./assets/ui-ux-phase2-round2-2026-12-23/p05-before-pre-refresh-trend.png) / [改前刷新后](./assets/ui-ux-phase2-round2-2026-12-23/p05-before-post-refresh-trend.png)、[改后刷新前](./assets/ui-ux-phase2-round2-2026-12-23/p05-after-pre-refresh-trend.png) / [改后刷新后](./assets/ui-ux-phase2-round2-2026-12-23/p05-after-post-refresh-trend.png)）；真实切租户清空与真实后端失败仍待联验 |
| P-06 | 骨架为通用 `DataState`/`el-skeleton`（`hasStructuredSkeleton=false`），骨架内容高 244px；卡片总高 400px → 加载后 413px（差 13px） | 使用结构化 `dp-skeleton`（5 阶段卡 + 明细面板，`hasStructuredSkeleton=true`），骨架高 348px；卡片总高 348px → 加载后 376px（差 28px） | 结构替代已确认（[改前骨架](./assets/ui-ux-phase2-round2-2026-12-23/p06-before-skeleton.png) / [改后骨架](./assets/ui-ux-phase2-round2-2026-12-23/p06-after-skeleton.png)）；**本样本卡片高度变化 13px→28px，未证明页面跳动减小，需目标环境慢网/多视口复核** |
| P-07 | 无 `.fit-dashboard-viewport`；滚动发生在主区域 `.layout-main__body-wrap.el-scrollbar__wrap`：clientHeight 654 / scrollHeight 800（超出 146px） | 有 `.fit-dashboard-viewport`；clientHeight 654 / scrollHeight 766（内部回退 112px），`fitFallback=true`、`scale=1`、`zoom=1`；页面外层 html 溢出 0 | 外层纵向滚动已收敛到看板内部回退区（[改前](./assets/ui-ux-phase2-round2-2026-12-23/p07-before-1280x720.png) / [改后](./assets/ui-ux-phase2-round2-2026-12-23/p07-after-1280x720.png)）；1440×900、多语言与其余页签待补测 |

### 5.3 证据边界与回填

- 上述全部为**本地确定性 Mock / Chromium** 结果，不替代真实后端双租户/四角色权限、真实审批/告警写入、真实枚举全集、D08 真实第 8 日对账、真实设备 WebKit/Android/软键盘/读屏/PWA 与目标 Staging 字体视觉基线。
- P-01～P-07 状态更新为：**已实施；P-01/P-03/P-04/P-05/P-07 本地 Mock 对照已补；P-02/P-06 存在本地样本未复现或指标未改善的待补项；目标环境对照均待补，均不标为关闭**。
- 三条任务基线现已补齐本地 Mock 点击链；新发现（文件 KPI 深链未筛选、缺少直接关联作业入口、fit 回退以自然滚动承载）只登记为后续提案/待验证项，不在本轮改 UI。
