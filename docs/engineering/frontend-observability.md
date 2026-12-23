# 前端可观测性方案

## 整体架构

前端可观测性分两层（`telemetry.ts` 已并入 `logger.ts`，当前实现以代码为准）。本地日志与埋点由 `VITE_TELEMETRY_ENABLED=true` 或用户本地开关显式启用；本地开关 `off` 优先关闭。关闭时不采集、不建缓冲和定时器。Sentry 仅在配置 DSN 后初始化：

```mermaid
%%{init: {"flowchart":{"curve":"linear","nodeSpacing":32,"rankSpacing":48},"sequence":{"mirrorActors":false}}}%%
flowchart LR
  UI["页面与用户交互"]
  subgraph TELEMETRY["遥测启用后"]
    LOG["logger.ts<br/>500 条环形缓冲"]
    LOCAL["localStorage"]
    SESSION{"会话已就绪？"}
    LOG --> LOCAL
    LOG --> SESSION
  end
  UI --> LOG
  SESSION -->|"是，批量发送"| API["Console Telemetry API"]
  API --> PIPE["结构化日志管道<br/>stdout / OTLP / Loki"]
  UI -. "配置 Sentry DSN 后" .-> SENTRY["sentry.ts"]
  SENTRY --> SERVER["Sentry / GlitchTip"]
```

| 层级 | 定位 | 存储 | 实现 |
|------|------|------|------|
| 前端日志 + 埋点 | 本地排障兜底；可选发送到后端日志管道 | localStorage + 结构化应用日志 | `src/utils/logger.ts` |
| Sentry 错误监控 | JS 异常、白屏、性能追踪 | Sentry Server | `src/utils/sentry.ts` |

---

## 一、本地操作日志（logger）

启用后提供离线可用的环形缓冲区日志，本地记录不依赖后端，用于用户侧排障；向后端批量发送还要求会话已就绪。

### 核心文件

`src/utils/logger.ts`

### 存储

- **运行时**：模块级变量 `buffer: LogEntry[]`，环形缓冲区，上限 500 条
- **持久化**：`localStorage`，key 为 `batch-console-oplog`

```json
{
  "seq": 42,
  "entries": [
    {
      "id": 1,
      "ts": "2026-04-10T08:00:00.000Z",
      "type": "route",
      "level": "info",
      "name": "页面切换：首页",
      "page": "/ops/summary",
      "props": { "from": "/login" }
    }
  ]
}
```

- 每 10 秒落盘一次 + 页面关闭前落盘
- localStorage 写满时自动缩容到 200 条；数据损坏时静默重置

### 日志分类

| 类别 | 级别 | 采集位置 | 说明 |
|------|------|----------|------|
| `route` | info | `src/router/index.ts` afterEach | 路由切换 |
| `click` | info | `v-track-click` 指令 | 按钮/操作点击 |
| `api` | info / error | `src/api/interceptors.ts` | API 请求结果 |
| `error` | error | `src/main.ts` 全局错误处理 | Vue 异常、window.error、unhandledrejection |

### 查询与导出

```ts
import { queryLogs, exportLogsAsJson, clearLogs } from '@/utils/logger'

queryLogs({ type: 'error', keyword: '/api/job', since: '2026-04-10' })
const json = exportLogsAsJson()  // 导出 JSON 供排障下载
clearLogs()                       // 清空本地日志
```

### 数据结构

```ts
type LogType = 'route' | 'click' | 'api' | 'error'
type LogLevel = 'info' | 'warn' | 'error'

interface LogEntry {
  id: number
  ts: string
  type: LogType
  level: LogLevel
  name: string
  page: string
  props?: Record<string, unknown>
}
```

---

## 二、行为埋点 SDK（telemetry）

批量上报用户行为到后端，用于功能使用率分析、访问统计。

### 核心文件

`src/utils/logger.ts`(2026-05-15 起 telemetry 与 logger 合并)

### 设计

- **环形 buffer**:本地 500 条 + localStorage 兜底,刷新不丢
- **批量上报**:每 15 秒 POST `/api/console/telemetry/events`,单批 50 条
- **总开关**：默认关闭；构建时设置 `VITE_TELEMETRY_ENABLED=true`，或运行期设置 `localStorage['batch-console-telemetry']='on'` 临时打开排障
- **页面关闭**：`visibilitychange` + `beforeunload` 使用 `fetch(..., { keepalive: true })` 尝试发送，不保证浏览器卸载期间必达
- **失败处理**：成功后推进游标；4xx 丢弃当前批次；5xx/网络失败保留游标并在下一轮重试，始终不影响业务操作
- **持久化边界**：前端只保留最多 500 条本地记录；后端接收后写结构化应用日志，不写独立 telemetry 数据库表

### 上报端点

`POST /api/console/telemetry/events`

### Payload 格式

```json
{
  "app": "batch-console",
  "sessionId": "1712736000000-a1b2c3",
  "events": [
    {
      "type": "route",
      "name": "首页",
      "ts": "2026-04-10T08:00:00.000Z",
      "page": "/ops/summary",
      "props": { "from": "/login" }
    },
    {
      "type": "click",
      "name": "触发 Job",
      "ts": "2026-04-10T08:00:05.000Z",
      "page": "/job/list",
      "props": { "jobId": 123 }
    }
  ]
}
```

### 事件类型

| type | 采集点 | 说明 |
|------|--------|------|
| `route` | router afterEach | 页面访问 |
| `click` | v-track-click 指令 | 按钮/操作点击 |
| `api` | interceptors 成功响应 | API 调用（含耗时） |
| `error` | interceptors 错误响应或全局异常 | API 错误、Vue/window/Promise 异常 |

### 手动调用

```ts
import { logRoute, logClick, logApi, logError } from '@/utils/logger'

logRoute('页面切换：首页', { path: '/ops/summary' })
logClick('触发 Job', { jobId: 123 })
logApi('GET /api/jobs', 'info', { status: 200, durationMs: 120 })
logError('导出报表失败', { format: 'xlsx' })
```

### 环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `VITE_TELEMETRY_ENDPOINT` | 上报端点 | `/api/console/telemetry/events` |
| `VITE_TELEMETRY_ENABLED` | 是否启用 | `false` |

---

## 三、Sentry 错误监控

专业错误监控，自动采集 JS 异常、性能数据，支持 Source Map 还原。

### 核心文件

`src/utils/sentry.ts`

### 特点

- **按需加载**：DSN 为空时不加载 SDK，零 bundle 开销（动态 import）
- **浏览器追踪**：集成 `browserTracingIntegration`，自动关联路由
- **噪音过滤**：忽略 ResizeObserver、chunk 加载失败等无意义异常
- **租户标签**：自动附加 `tenantId` tag，便于按租户筛选
- **采样率**：生产 0.2，开发 1.0

### 环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `VITE_SENTRY_DSN` | Sentry DSN 地址 | 空（不启用） |

### 部署步骤

1. 安装依赖：`npm install @sentry/vue`
2. 在 `.env.production` 中填入 `VITE_SENTRY_DSN=https://xxx@sentry.example.com/1`
3. CI 中上传 Source Map：`sentry-cli sourcemaps upload dist/`

---

## 四、采集点一览

所有埋点统一进入 `logger.ts`：启用时写入本地日志，并按批次上报后端结构化日志；关闭时不写入、不启动定时器。

| 采集点 | 文件 | 本地日志 | Telemetry | Sentry |
|--------|------|----------|-----------|--------|
| 路由切换 | `src/router/index.ts` | `logRoute` | `/api/console/telemetry/events` | 自动（Sentry 开启时） |
| 按钮点击 | `src/directives/trackClick.ts` | `logClick` | `/api/console/telemetry/events` | - |
| API 成功 | `src/api/interceptors.ts` | `logApi(info)` | `/api/console/telemetry/events` | - |
| API 失败 | `src/api/interceptors.ts` | `logApi(error)` | `/api/console/telemetry/events` | - |
| Vue/window/Promise 异常 | `src/main.ts` | `logError` | `/api/console/telemetry/events` | 自动（Sentry 开启时） |

## 五、点击埋点用法

使用 `v-track-click` 指令（同时写入本地日志 + telemetry 上报）：

```vue
<!-- 字符串形式 -->
<el-button v-track-click="'触发 Job'">触发</el-button>

<!-- 对象形式（携带附加数据） -->
<el-button v-track-click="{ action: '审批通过', id: row.id }">通过</el-button>
```

## 六、初始化

在 `src/main.ts` 中完成两类初始化：

```ts
initLogger()                         // 本地日志与可选埋点上报
initSentry({ app, router, dsn })      // 可选 Sentry 错误监控
```

## 七、后端对接

后端已适配前端 Payload 格式（见 OpenAPI `receiveTelemetryEvents`），字段完全一致。

```
POST /api/console/telemetry/events
Content-Type: application/json
Body: TelemetryPayload（见上方 Payload 格式）
```

处理流程：console-api 接收 → 通过 SLF4J/MDC 写结构化应用日志 → 由部署环境配置的 stdout/OTLP/Loki 管道处理。当前没有 Kafka topic、独立 telemetry 表或前端埋点查询页面。

> 前端埋点用于排障和可选的行为观测，不等同于控制台操作审计。需要证明谁在什么时候对哪个租户执行了什么写操作时，应查询 `console_operation_audit`（`/api/console/queries/operation-audits`）；该记录由后端 `@AuditAction` 切面产生，不依赖前端点击埋点。

### 推荐 Grafana 看板维度

- 后端日志平台可按 `frontendPage`、`frontendEventType`、事件名称统计页面访问、点击和错误
- 按 `type=error` 与 `props.status` 统计接口错误率（前提是日志管道保留对应结构化字段）
- 租户维度使用请求上下文和日志 MDC；不要把密码、token、Secret 或完整请求体放入 `props`

## 八、⑨ 性能与可靠性工作安排

2026-12-22 · 建树基线 `a5344ea16`（#535），实施基线 `d4fa53c74`（#536 集成 ⑤⑥⑦）。原排期见[双仓工作树安排](https://github.com/pinpols/file-batch-system/blob/main/docs/plans/todo-master.md#前端工作树执行安排)。**不修改现有 UI 和交互**。方案不授权发布、改版或更新截图基线。

第二批 FE-UX07、EX04、FE-UX05，分支 `feature/performance-observability`。接收⑤请求序列、故障夹具及 D08 业务口径，⑥固定场景、⑦生命周期与设备记录。与⑧并行，复用现有 `src/utils/webVitals.ts`、[运行观测](../runbook/observability.md)与[回滚预案](../runbook/rollback.md)。**2026-12-22 实施更新**：本工作树已完成采集、确定性回归、发布兼容脚本与本地门禁接入，详见文末「实施与本地证据」及[执行记录](../reports/2026-12-22-performance-observability-execution.md)；PR/CI 实际运行、真实后端、真机/PWA 与隔离环境部署/回滚演练尚未执行，不能标记通过。

### 任务与证据

| 顺序 | 方法 | 判定与交付 |
| --- | --- | --- |
| 1 任务性能 | 对排障、审批、文件到达记录首批有效数据、搜索到结果、详情可操作、断线至重新同步的起止点。按版本、设备、网络、样本量比较耗时分布与失败率。 | 登录页评分不能替代业务任务。复用既有采集，限制采样和字段，禁止记录原始搜索词、单据内容和认证信息。采集失败不得阻塞业务。 |
| 2 看板口径 | 复核 D08 七日起止日、时区、分母、SLA 无样本、环比、断线快照、时间线密集重叠和下钻对象。 | 区分零值、缺失、过期与部分失败。口径未确认先记录差异，禁止擅改计算。真实同日并发与旧跨日模拟分列。 |
| 3 长稳与泄漏 | 在同一构建固定设备和数据规模，记录预热、循环次数、时长及静置回收点。反复开关详情、切租户和路由、缓存页失活、手机前后台、图表销毁及 SSE 重连。 | 对照堆趋势、脱离文档的 DOM、定时器、监听器、观察器、订阅及请求量。区分有界缓存和持续增长。重复订阅、卸载后持续请求须失败。记录性能剖析文件及定位结果。 |
| 4 故障注入 | 复用⑤的超时、乱序、部分失败样本，追加断网、网络抖动、重连、脚本分块及样式加载失败。 | 对照恢复时长、错误、重试次数、租户与结果归属。旧请求不覆盖，不无限重试，不重放未知结果的写操作。失败后回⑤或实际责任模块补回归。 |
| 5 发布兼容与回滚 | 隔离环境保留旧标签页和 PWA，按旧版→新版→旧版演练冷启动、热缓存、旧分块、离线恢复和旧客户端访问新接口。 | 记录前后端版本、镜像摘要、HTML 与指纹资源缓存头、Service Worker 版本。核对登录态、路由和核心任务，白屏、刷新循环、版本错配、重复提交或无法回滚均阻断放行。 |

### 门禁与移交

- PR 跑确定性故障与资源释放用例，验证正常清理通过及重复订阅失败。完整 CI 复跑任务链。定时长稳保存基线、候选版本、对照和趋势，波动指标经同环境重复校准后再设置预算。未经校准禁止用单次堆大小判断泄漏。
- 按[发布流程](../runbook/release-promotion.md)由运维在获授权的隔离环境演练，发布后只读核对实际版本与关键页面。生产不注入故障。本计划不执行部署和回滚。
- 交⑩默认体验性能基线与可重复测试场景，交发布负责人版本、缓存和回滚证据。保留关键失败样本，异常时按既有预案停发，先停用新增采集并复核业务。

### 交付与回退

- 开始前记录实际基线、依赖提交、受影响文件及桌面和手机样本。共享代码由一方维护，其他树消费同一实现。
- PR 附通过与应失败样本、实际命令、CI 结果、截图或日志、未验范围及回退方法。新增门禁同步约束、专项 Skill、预检、CI 和[运行手册](../runbook/ci.md)，验证失败确实阻断。未接入或未运行不计通过。
- 合入后在实际合并版本复测，失败回原编号处理。FE-UX09 复用证据，涉及可见效果或交互变化须单独提交前后对照并经用户明确确认。


### 实施与本地证据（2026-12-22）

| 项目 | 交付 | 验证与边界 |
| --- | --- | --- |
| 任务性能 | `src/utils/taskPerformance.ts` 复用 logger/telemetry，固定 `task/phase/outcome/durationMs/appVersion/appGitSha/deviceClass/networkType/route`；桌面/手机列表首批数据、搜索、详情可操作与 SSE 断线恢复接线；阶段句柄绑定发起路径防止迟到响应串用新路由阶段；开发全量、生产 25% 抽样、会话 120 上限、遥测关闭 no-op、采集异常不阻塞业务。 | `taskPerformance.test.ts`、`taskPerformance.integration.test.ts`、`performance-tasks.spec.ts`；报告脚本 `scripts/report-task-performance.mjs` 与正反例 `scripts/tests/task-performance-report.test.mjs`。仅本地固定 Mock/开发服务样本，非生产预算。 |
| 看板口径 | 复核 D08：后端 `trendWindow(7)` 为 7 个业务日，`rollingWindow(7)` 为 8 个业务日；前端导出请求 `days=7`，未改口径。2026-12-23 决策保留现有双口径，导出中心趋势页明确标注 7 日趋势与 8 日滚动平均耗时/SLA。 | 记录于[执行记录](../reports/2026-12-22-performance-observability-execution.md)与⑤交接；真实跨日第 8 日样本对账待业务/真实数据确认。 |
| 长稳与泄漏 | `e2e/performance-lifecycle.spec.ts` + `e2e/support/resource-tracker.ts`：固定视口/夹具预热后做路由 KeepAlive、抽屉重复开关、手机前后台与 SSE 单订阅/卸载停流检查；SSE 主动切换/停用/卸载会取消待完成恢复阶段；`PERF_SOAK=1` 加长轮次并输出 `reliability-evidence/` JSON。 | 正常清理全部通过；`performance-stream-recovery.spec.ts` 验证单订阅上限、重连补拉及卸载后停流。无真实堆剖析/真机，定时长稳与趋势需 CI artifact 积累。 |
| 故障注入 | `e2e/performance-fault-injection.spec.ts`：503/断网有界重试与恢复、瞬时抖动、乱序迟到不覆盖、部分计数失败不阻断列表、动态分块失败/HTML 回退均只重载一次、样式失败自动恢复不循环；`errorHandler.test.ts` 覆盖分块错误映射；`interceptorRetry.test.ts` 锁定非 GET/未知结果不自动重放。 | 全部确定性 Mock 通过；超时/部分失败复用⑤单测与夹具，真实弱网/生产不注入。 |
| 发布兼容与回滚 | `scripts/check-release-compatibility.mjs` 校验 `version.json`、HTML 入口、Service Worker 预缓存/Workbox/importScripts、Nginx 缓存策略及可选上一版回滚目标；`startup-asset-recovery.test.mjs` 验证启动期资源失败单次重载、已挂载不刷新、存储异常不循环；`public/app-bootstrap.js` 增加一次性启动恢复。 | 脚本正反例与构建制品校验通过；旧版→新版→旧版冷/热缓存、旧标签页/PWA、离线恢复、旧客户端访问新接口与实际回滚仍需运维在获授权隔离环境演练，未执行。 |
| 门禁接入 | `playwright.reliability.config.cjs`、`npm run test:e2e:reliability`、`check:release-compat`、任务性能报告进入 preflight、`verify-governance.sh`、`ci.sh`、`pr-gate`/`full-ci-gate` 与 CI 运行手册；同步 `AGENTS.md` 与测试/部署 Skill。 | 本地正反例与定向回归通过；实际 GitHub Actions 运行与失败反馈待 PR/CI 验证，新增门禁不提前标记已远程生效。 |

### 长期采集与回归约束（沉淀）

- **任务性能统一入口**：排障、审批、文件到达的耗时与失败率统一经 `src/utils/taskPerformance.ts` 复用 logger/telemetry；只允许固定枚举字段（task/phase/outcome/durationMs/appVersion/appGitSha/deviceClass/networkType/route），禁止记录原始搜索词、单据内容、租户标识或认证信息。采集失败不得阻塞业务；开发全量、生产 25% 抽样、会话上限 120 条、遥测关闭时 no-op。
- **阶段与路由绑定**：阶段句柄绑定发起时的路由/任务路径，迟到响应不得串入新路由阶段；新增任务链路复用同一采集与报告脚本，不得另写埋点字段或绕过 `report-task-performance.mjs` 的字段校验。
- **报告与基线**：使用 `npm run report:task-performance -- --input <事件目录> [--baseline <基线目录>] --out <json> --markdown <md>`；遇到额外业务字段或敏感字段直接失败。单次本地样本不作为生产预算；按版本、设备、网络分组，在定时 CI/目标环境积累趋势并经重复校准后再设阈值。
- **可靠性回归边界**：`test:e2e:reliability`（`playwright.reliability.config.cjs`）只跑无后端确定性任务性能、长稳/资源释放、SSE 断线重连与故障注入；`check:release-compat` 只做静态制品、Service Worker 预缓存与回滚目标兼容校验。真实后端、真机/PWA、隔离环境“旧版→新版→旧版”冷热缓存与回滚演练由运维记录，未执行不得标记通过。
- **门禁三层对齐**：新增或收紧性能/可靠性阻断项时，同步更新 `AGENTS.md`、相关 Skill（测试/部署/状态流）、`scripts/local/preflight-changed.mjs`、`scripts/verify-governance.sh`、PR/Full/Staging Workflow 与[CI 手册](../runbook/ci.md)；先用应拦与应放行样本验证，再宣布生效。
