# 控制台 UI/UX 第二阶段首轮基线（2026-12-23）

2026-12-23 · 基线 `origin/main` `557a94c93`（#544 已合并）及决策分支补记 `43f1ba2e8`。对应 [UI/UX 第二阶段方案](../../engineering/ui-ux-governance.md#5-第二阶段决策记录) 的确认范围：**只取证、建基线、补登记，不修改 UI/交互**。本轮为本地确定性 Mock / Chromium 首轮基线，非真实后端、非真机验收。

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
