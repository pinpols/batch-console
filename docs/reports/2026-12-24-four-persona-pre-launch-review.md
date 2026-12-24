# 上线前四视角（开发 / 运维 / 用户 / 运营）前端深度体验与缺口审查（2026-12-24）

> **审查性质**：只读深度评估与改进建议（**不自动授权实施**），基于 2026-12-24 `main` 工作区代码与实测证据，面向下周正式上线前的风险识别与后续版本规划。

---

## 一、总评

当前控制台的工程底座（Token 规范、安全防线、权限体系、并发写保护、真实后端闭环与多端适配）已经达到准生产级标准，**无阻断下周上线的功能性 P0 缺陷**。真正影响上线后“好用、顺手、可持续演进”的痛点集中在四类：

1. **信息架构偏重（134 条路由）**，相似排障入口概念重叠；
2. **业务用户与技术术语间存在心智断层**（作业 vs 工作流、默认停用、403 静默重定向）；
3. **运营导出与跨租户全局视角受限**（500 条同步导出截断、单租户视角、固定 7 日趋势）；
4. **10 个核心业务页面逼近 1200 行维护红线 + E2E 缺乏稳定 `data-testid` 契约**。

---

## 二、四视角逐项深度发现

### 1. 运维 / SRE 视角（值班排障、止血、高风险操作）

| 痛点 | 代码/实测证据 | 影响 | 建议 |
|---|---|---|---|
| **排障入口概念重叠** | 侧栏与路由（`src/constants/navigation.ts`）同时存在「作业运行」「工作流运行」「综合查询」「链路诊断」「运维诊断」「调度快照（内嵌依赖等待）」「批次日管理（内嵌重放与版本）」 | 新值班员出故障时容易迷路，不知道先点「综合查询」「链路诊断」还是「运维诊断」 | 在命令面板与页面副标题明确“什么时候来这里”，并把高频排障统一收敛到「控制面板 → 我的待办」一键直达 |
| **缺「一键排障上下文快照」** | `WorkflowRunDetail.vue`、`JobInstanceDetail.vue`、`TraceDiagnostic.vue` 分别展示 DAG、分片、日志、告警 | 事故拉群协同时需人工截多张图、手动拼 Run ID / TraceId / 报错码 / 租户 / 业务日 | 在运行详情页顶栏增加「复制排障摘要」（Markdown 格式含租户、业务日、Run ID、失败节点、报错码、TraceId 与直达链接） |
| **复杂批次缺时间轴复盘视角** | 当前 `WorkflowExecutionFlowDag.vue` 已补齐「关键路径 + 运行流光脉冲」，但仍偏静态拓扑 | 几十个节点并发跑完后，难直观看到某时间窗内并发撞车与排队等待分布 | 上线后二期补「执行时间轴 / 甘特图回放条」（纯前端基于 `startedAt/finishedAt` 实现，零后端改动） |
| **预检阻塞缺“下一步止血入口”** | `WorkflowRunDetail.vue` 重放预检已展示友好中文原因（如「当前租户没有在线 Worker」） | 运维看到阻塞后仍需手动找侧栏去 Worker 管理/文件页处理 | 在阻塞原因旁附可点击跳转芯片（如「去查看 Worker 状态 →」） |

---

### 2. 日常业务用户 / 租户管理员视角（新建作业、日常操作）

| 痛点 | 代码/实测证据 | 影响 | 建议 |
|---|---|---|---|
| **新建作业默认停用后的续接断层** | `src/views/job/JobDefinitionWizard.vue:526` 默认 `enabled: false`，提交后跳转 `/jobs/definitions?jobCode=...` | 新手建完作业以为会自动跑，或跳回列表后还要再找按钮点「启用」 | 创建成功 toast 或高亮行提供顺手按钮「立即启用」/「前往配置工作流」 |
| **“作业”与“工作流”双层概念门槛** | 向导第 2 步提示「为新建的单作业工作流设置初始调度计划」，列表「手动触发」实际调 `/workflow-definitions/{id}/trigger` | 业务用户容易困惑“我明明建的是作业，为什么到处提示工作流和随包配置？” | 在向导首屏与触发弹窗用一句通俗提示解释二者关系；工程术语（`Outbox`、`Watermark`、`Bundle JSON`）补悬浮白话解释，`Cron` 旁常驻中文语义预览 |
| **403 无权限体验偏“静默消失”** | `src/router/index.ts` 与各页按角色隐藏或直接重定向，无独立 403 引导页 | 同事分享深链时点开直接弹回首页，用户误以为是页面坏了 | 增加轻量无权限态卡片：明确告知所需角色、当前角色，并提供「前往自助服务申请」入口 |

---

### 3. 运营 / 业务管理视角（报表、SLA、全局盘点）

| 痛点 | 代码/实测证据 | 影响 | 建议 |
|---|---|---|---|
| **报表导出硬上限 500 条且无截断提示** | `src/views/reports/ReportExportHub.vue:540` 与 `reportCatalog.ts:20` 写死 `pageSize = '500'` 同步下载 | 生产跑批日均数千条记录时，运营拉月度/对账报表会被静默截断，产生数据口径误判 | **上线前（P1）**：导出结果达到 500 条时弹出明确截断提示并引导缩小日期范围；**二期**：接入异步全量导出与定时报表订阅 |
| **缺「跨租户全局总览矩阵」** | 顶部租户选择器一次仅限单租户上下文（`ta` / `tb`） | 平台运营早间巡检“所有租户今天谁没跑完、谁 SLA 亮红灯”必须逐个切租户 | 为平台管理员/运营增加只读「多租户当日达成矩阵」（一屏看所有租户进度条、失败数、截止时间余量） |
| **报表趋势固定近 7 日** | `ReportExportHub.vue` 趋势分析 `TREND_DAYS = 7` 硬编码 | 运营看 14 天 / 30 天 / 月度环比必须跳去用量中心，体验割裂 | 增加 `7d / 14d / 30d` 快捷切换 |

---

### 4. 前端开发 / 工程维护视角（可维护性、测试稳定性）

| 痛点 | 代码/实测证据 | 影响 | 建议 |
|---|---|---|---|
| **10 个核心 SFC 濒临 1200 行门禁悬崖** | 已超线：`AiChat.vue`（1840）、`AiAssistantLauncher.vue`（1677）；濒临 1200 红线：`FileList.vue`（1196）、`WorkflowDefinitionList.vue`（1193）、`BatchDayReplay.vue`（1187）、`BatchDayWindow.vue`（1179）、`JobInstanceList.vue`（1167）、`SchedulerSnapshot.vue`（1155）、`ReportExportHub.vue`（1143）、`WorkerManagement.vue`（1139） | 上线后任意小需求新增 5~10 行就会触发 `check:maintainability` CI 阻断 | 上线后按优先度拆分 `FileList` / `WorkflowDefinitionList` / `BatchDayReplay` / `BatchDayWindow` 的抽屉/弹窗与表格列配置到独立子组件 |
| **E2E 选择器缺稳定 `data-testid` 契约** | 同日 57 套业务矩阵中 87 处失败均为 UI 改版导致的旧文案/DOM class 漂移（如 `.account-keyword`、`td.nth(3)`、`el-dialog`） | 每次 UI 微调都会引发大面积 E2E 假红，降低回归信任度 | 对核心查询栏、表格操作列、弹窗确认按钮建立最小 `data-testid` 契约，分批收敛漂移用例 |
| **主语言包逼近 4800 行上限** | `src/locales/zh-CN.ts`（4163 行）、`src/locales/en-US.ts`（4274 行） | 后续迭代 2~3 个版本即触碰单文件上限 | 将大命名空间（如 `jobDefinitionWizard`、`opsSummary`、`approvals`）按既有拆分模式迁出为独立配对文件 |
| **个别静默吞错残留** | `src/views/governance/QuotaPanel.vue:365,398` 存在 `.catch(() => {})` | 刷新或加载失败时静默无反馈，用户误以为点击无效 | 替换为统一错误提示或日志记录，不静默吞异常 |

---

## 三、建议排期与首轮落地状态（上线前 vs 上线后）

- **下周上线前 3 项低风险优化（已落地并通过 `npm run build` + 全量治理门禁 + 单测复核）**：
  1. [x] 报表导出在分页明细类（`paginated`）触发下载时展示明确 500 条截断提醒（[ReportExportHub.vue](../../src/views/reports/ReportExportHub.vue)）；
  2. [x] 运行详情页顶栏增加「复制排障摘要」一键复制非敏感排障上下文（[troubleshootSummary.ts](../../src/utils/troubleshootSummary.ts)、[WorkflowRunDetail.vue](../../src/views/monitor/WorkflowRunDetail.vue)、[JobInstanceDetail.vue](../../src/views/monitor/JobInstanceDetail.vue)）；
  3. [x] 清掉 [QuotaPanel.vue](../../src/views/governance/QuotaPanel.vue) 2 处静默 `.catch(() => {})` 并接入 `logError`。
- **上线后首个迭代（体验与工程债收口）**：
  1. 拆解 `FileList` / `WorkflowDefinitionList` / `BatchDayReplay` / `BatchDayWindow` 远离 1200 行红线；
  2. 补 403 友好引导页与跨租户当日达成矩阵；
  3. 同步剩余老 E2E 选择器至 `data-testid` 契约。
