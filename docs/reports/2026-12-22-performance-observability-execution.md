# 性能、长稳与可观测性执行记录（2026-12-22）

2026-12-22 · 分支 `feature/performance-observability`，基线 `origin/main` `d4fa53c74`（①–⑦ 集成后的当前基线）。按 [前端可观测性方案第六节/第八节](../engineering/frontend-observability.md#八-⑨-性能与可靠性工作安排)执行 FE-UX07、EX04、FE-UX05。红线：**不修改现有 UI、交互、布局、颜色与业务语义**；新增采集不记录原始搜索词、单据内容、租户标识或认证信息，采集失败不阻塞业务。未执行真实部署、生产故障注入、真实回滚、真实后端与真机/PWA 演练，相关项均保留为待联验。

## 一、任务性能与看板口径

### 1. 任务性能采集

- 新增 `src/utils/taskPerformance.ts`，复用 `src/utils/logger.ts` 的 `logRoute` / telemetry 通道，不新增后端接口或本地存储。遥测关闭时全部 no-op；所有入口 try/catch，采集异常不影响页面与请求。
- 事件名固定为 `task-perf:<task>:<phase>`，字段仅允许 `kind`、`metricVersion`、`task`、`phase`、`outcome`、`durationMs`、`appVersion`、`appGitSha`、`deviceClass`、`networkType`、`route`。`route` 去除 query/hash，数字/编码与动态详情标识归一为 `:id`；阶段句柄绑定发起路径，路由切换后的迟到响应不能占用新路径的阶段；`vite.config.ts` 通过 `__APP_GIT_SHA__` 注入构建提交标识。
- 三条任务路径：
  - 审批：`/approvals`（桌面列表/详情抽屉）、`/m/approvals`（手机列表），搜索起点由 `useListFilterFeedback.runSearch` 标记，列表完成由 `useLatestListLoad` 归因。
  - 文件到达：`/files/list`（桌面列表/详情抽屉）、`/m/files`（手机列表与无限列表首批数据）。
  - 排障：`/monitor/job-instances`、`/monitor/job-instances/:id`、`/monitor/workflow-runs/:id`、`/m/jobs`、`/m/jobs/:id`；详情数据可操作时完成 `detail-actionable`。
- 断线恢复：`useSseAutoReload` 与 `useProgressSnapshot` 从失联开始计时，重连并补拉触发 `disconnect-resync` 成功；退避重试耗尽或鉴权拒绝记录失败；主动切换租户、禁用订阅、KeepAlive 失活或卸载时取消待完成阶段，避免残留阶段串到下一条任务。
- 采样与预算：开发环境全量，生产 25% 抽样；会话事件上限 120；待完成阶段 TTL 120 秒、最多 12 个。仅保存固定枚举字段。
- 汇总脚本 `scripts/report-task-performance.mjs`：按任务、阶段、版本、提交、设备、网络、路由输出样本数、成功/失败数、失败率、min/p50/p95/max；支持 `--baseline` 按同任务/阶段/设备/网络/路由输出差值。校验器拒绝任何固定字段之外的业务/敏感字段，并拒绝带 query 或数字标识的 `route`。正反例见 `scripts/tests/task-performance-report.test.mjs`。

### 2. 看板口径核验（FE-UX05 / D08）

沿用⑤记录与后端 `ConsoleDashboardQueryService` 口径核对，不在本树擅改计算或 UI：

- 后端 `trendWindow(7)` 为 `[today - 6, today + 1)`，即 7 个业务日；`rollingWindow(7)` 为 `[today - 7, today + 1)`，即 8 个业务日。
- 前端导出请求 `ReportExportHub.vue` 传 `days=7`；趋势柱来自 `dailyTrend`（7 日），SLA/汇总指标来自滚动窗口（8 日）。这属于既有后端语义，需业务方确认严格 7 日或显式标注滚动周期；未修改。
- 待补证据：仅第 8 日有样本的跨日真实数据对账、SLA 无样本/环比/断线下钻在真实后端的最终确认。确定性 Mock 仅验证前端展示路径与资源/故障行为，不替代真实数据验收。

## 二、长稳、资源释放与任务基线

### 1. 浏览器确定性用例

`playwright.reliability.config.cjs` 使用固定浏览器、固定本地 dev/preview 与 `e2e/support/ui-harness-mocks.ts`，不连接真实后端。`e2e/support/resource-tracker.ts` 统计活跃 interval/timeout、window/document 监听、Observer、EventSource、rAF 与 `peakEventSources`；`e2e/support/performance-evidence.ts` 保存生命周期证据 JSON。

| 用例 | 覆盖 | 结果 |
| --- | --- | --- |
| `performance-lifecycle.spec.ts` 路由 KeepAlive | 预热后 3 轮文件/实例/审批切换，静置 1 秒 | 计时器/监听/观察器/SSE 不增长，静置请求 0，`peakEventSources=1` |
| `performance-lifecycle.spec.ts` 详情抽屉 | 预热后 6 轮开关，DOM 节点与资源对照 | DOM 2063 → 2063，活跃资源回到基线 |
| `performance-lifecycle.spec.ts` 手机可见性 | 390×844 下隐藏/恢复与 3 轮前后台切换 | 隐藏时计时器暂停、恢复后回到原值且不重复 |
| `performance-stream-recovery.spec.ts` SSE | 首次断流→退避换票重连→`ready` 补拉；SPA 离开实时页 | `peakEventSources=1`、卸载后 `activeEventSources=0`，离开后无新增换票/流请求 |
| `performance-tasks.spec.ts` 桌面/手机 | 三条任务的首批数据、搜索、详情；开关遥测；隐私断言 | 桌面 9 个阶段 + 手机 3 个阶段事件，固定字段，无密钥/租户字段泄漏 |

本次本地样本（Mock/dev，单次运行，**不作为性能预算或生产基线**）：版本 `1.0.0`，提交 `d4fa53c743c321be33e6a172d18c7213ca4e1b23`，设备 `desktop/mobile`，网络 `4g`，12 个任务阶段事件。示例 p50：审批桌面 first-data 812ms / search-result 53ms / detail 24ms；文件桌面 first-data 584ms / search 9ms / detail 14ms；排障桌面 first-data 530ms / search 20ms / detail 489ms；手机审批 first-data 336ms、文件 294ms、作业详情 348ms。数值仅反映本次本地 dev server 与 Mock 响应，真实基线须在目标环境同设备/同数据规模重复采集。

### 2. 未完成的长稳项

- 未做 Chrome DevTools/Heap Snapshot 堆曲线与 detached DOM 专门剖析；当前以确定性资源计数、DOM 节点和请求量判定，避免用单次堆大小误判泄漏。
- 未执行真实后端、真机、iOS/Android 前后台切换与 PWA 冷/热缓存长稳；`PERF_SOAK=1` 已在用例中提供加长轮次与证据输出，待在定时 CI/目标环境积累基线与趋势。
- 本轮未修改视觉回归用例和截图基线；既有审批/列表等浏览器回归仍需在完整套件中复跑确认。

## 三、故障注入与错误恢复

`e2e/performance-fault-injection.spec.ts` 确定性覆盖：

1. **503 连续失败**：幂等 GET 最多自动重试 2 次（1 次原始 + 2 次重试），耗尽后停止；手动重试恢复列表。
2. **乱序搜索响应**：连续两次搜索中旧响应延迟返回，旧结果不覆盖最新结果。
3. **动态分块失败**：路由懒加载分块首次失败自动重载一次，恢复后进入目标页且不反复刷新。
4. **样式分块失败**：首次样式资源失败由 `public/app-bootstrap.js` 单次启动恢复重载，恢复后页面可用；已挂载或存储不可用时不会循环刷新。
5. **断网**：网络错误只做有界自动重试，耗尽后显示错误态；恢复后手动重试成功。
6. **瞬时网络抖动**：首次请求失败，自动重试一次恢复，无重复请求。
7. **部分失败**：状态计数接口 503 且重试有界，主列表仍展示，不白屏以计数失败替代主数据。
8. **旧分块 SPA HTML 回退**：服务端把缺失 chunk 作为 HTML 返回时，`router/errorHandler.ts` 识别模块 MIME 失败并单次重载，恢复目标页。

其他校验：

- `interceptorRetry.test.ts` 固定 `RETRY_MAX=2`、仅幂等 GET 对网络错误/429/502/503/504 重试，POST/PUT/PATCH/DELETE 及未知结果永不自动重放；退避范围有界。
- `errorHandler.test.ts` 覆盖 `Loading chunk`、动态 import、模块 MIME 失败、CSS 预加载失败（`Unable to preload CSS`）与无关错误。
- 复用⑤的超时/读写并发/部分成功单测与 `useLatestListLoad`/`useListFilterFeedback` 请求守卫；本树未修改业务写入语义与幂等头部逻辑。

## 四、发布兼容、版本与回滚核对

### 1. 静态制品检查

新增 `scripts/check-release-compatibility.mjs` 与 `scripts/tests/release-compatibility.test.mjs`、`scripts/tests/startup-asset-recovery.test.mjs`：

- 校验 `dist/version.json` 的 `version`、`gitSha`、`builtAt`，支持 `--expected-version` / `--expected-sha`；CI 构建后运行。
- 校验 `dist/index.html` 全部同源 script/link 资源存在，并确认 `app-bootstrap.js` 入口存在。
- 校验 `dist/sw.js` 的 `precacheAndRoute` 条目、`importScripts` 与 Workbox 依赖模块均存在于制品；当前构建实测预缓存 587 项全部存在。
- 校验 `nginx/default.conf.template`：`index.html`、`version.json` 使用 `no-cache, no-store, must-revalidate`；指纹静态资源 `immutable`；`/icons/`、`manifest.webmanifest` 与 SPA 回退/`sw.js` 入口 `no-cache`。
- 支持 `--previous <old-dist>` 同时校验当前与回滚目标，目标缺失或与当前 `gitSha` 相同即失败；正反例覆盖版本错配、入口资源缺失、预缓存缺失、缓存策略回退、重复回滚目标。自定义 `--dist` 目录默认只做结构校验，避免回滚旧版本时被当前 `package.json` 版本号误拦，显式 `--expected-version/--expected-sha` 可再次绑定目标。
- `public/app-bootstrap.js` 增加启动期资源失败一次性重载（15 秒窗口 + sessionStorage 节流），已挂载后不触发；`startup-asset-recovery.test.mjs` 覆盖单次重载、已挂载、非目标标签、存储拒绝场景。

### 2. 待运维在隔离环境完成的发布/回滚演练

以下不在本计划执行范围，未运行，不得以静态脚本或 Mock 结果代替：

- 旧标签页与 PWA 保留，按旧版→新版→旧版演练冷启动、热缓存、旧分块、离线恢复、旧客户端访问新接口。
- 记录并核对前后端版本、镜像 digest、HTML 与指纹资源缓存头、Service Worker 版本、登录态、路由及三条核心任务。
- 核对无白屏、刷新循环、版本错配、重复提交或无法回滚；实际发布后只读核对线上版本与关键页面。
- 当前脚本只校验本地制品与静态配置，不替代 `STAGING`/生产部署、回滚或真实浏览器验收。

## 五、门禁与文档同步

- `package.json`：新增 `test:e2e:reliability`、`test:performance:unit`、`check:release-compat`、`test:release-compat`、`report:task-performance`、`test:task-performance-report`。
- `scripts/local/preflight-changed.mjs`：任务性能/可靠性/发布兼容相关文件变化分别触发定向单测、报告正反例、发布兼容正反例。
- `scripts/verify-governance.sh` 与 `scripts/ci.sh`：纳入定向单测/正反例；`verify:local` 构建后执行 `check:release-compat`。
- `.github/workflows/pr-gate.yml` 与 `.github/workflows/full-ci-gate.yml`：构建后执行发布兼容校验，安装 Chromium 运行 `test:e2e:reliability` 与任务性能报告；full gate 定时档设置 `PERF_SOAK=1`，上传 `frontend-performance-evidence-<sha>`（90 天）。
- 约束与 Skill：`AGENTS.md`、`.agents/skills/frontend-testing-ci/SKILL.md`、`.agents/skills/frontend-deploy-runtime/SKILL.md`；运行手册：`docs/runbook/ci.md`、`observability.md`、`release-promotion.md`、`rollback.md`；方案进度回填 `docs/engineering/frontend-observability.md` 第八节。

## 六、本次本地验证记录

环境：本工作树 dev server `http://127.0.0.1:5200` + 固定 Mock；Node/npm 锁文件环境；无真实后端、无浏览器真机、无真实部署。以下为本轮实际执行结果：

- `npm run typecheck`：通过。
- `npm run lint:check`：通过（0 warning）。
- `npm run check:comments`、`npm run check:docs`、`npm run check:test-fixture-sources`、`npm run check:workflows`：通过。
- 定向 Vitest（10 个文件：taskPerformance、taskPerformance integration、sseTaskPerformance integration、logger、useLatestListLoad、useListFilterFeedback、useSseAutoReload、useInfiniteList、interceptorRetry、errorHandler）：93 项通过；`test:performance:unit` 5 文件 29 项通过。
- Node 门禁正反例（task-performance-report、release-compatibility、startup-asset-recovery）：10 项通过。
- `npx playwright test --config playwright.reliability.config.cjs`（`E2E_BASE_URL=http://127.0.0.1:5200`）：14 项通过（故障 8、长稳 3、SSE 1、任务 2）。
- `node scripts/report-task-performance.mjs --input test-results/task-performance ...`：生成 12 条阶段汇总与 Markdown 报告（本地证据，非预算）。
- `npm run build` + `npm run check:release-compat -- --out test-results/release-compat.json`：通过。构建版本 `1.0.0`、提交 `2cff41df0815d4d1aacc87f265db7bf5f01fbf85`、入口引用 39 项、预缓存 587 项；`htmlSha256=c2e773e7bcc52380670b3cd7683a97ae6d37b7236089c59b4f6d20811bbaf8de`、`swSha256=8ade8a5ba42adf2b1404487a3a5bb08175125e6a0659bd4cf55bfcfb8989b786`。
- 视觉回归定向复核：`playwright.visual.config.cjs --grep "审批操作列固定状态"` 通过（未更新基线）。
- `npm run verify:governance`：通过（含新增任务性能定向单测、报告正反例、发布兼容正反例）；`BE_OPENAPI_PATH=<配对后端 console-api.openapi.yaml> npm run preflight:changed:all`：27/27 通过（默认未设置该变量时仅 `FE_API_DRIFT` 因本工作树无同级 `file-batch-system` 目录而无法定位输入）。
- `PERF_SOAK=1` 定向运行 `performance-lifecycle.spec.ts`：3 项通过（路由 8 轮、抽屉 12 轮、手机可见性 8 轮，`test-results/soak-evidence/` 记录 `soak=true`）。
- 未执行：`npm run verify:local` 全量（仅运行治理与定向验证）、远程 PR/Full CI、定时任务多轮趋势积累、真实后端/隔离环境/真机/PWA 验收。上述未运行项不能视为通过。

## 七、复核修复记录

复核阶段补修了以下边界问题并复跑回归：

- **跨路由迟到阶段归属**：任务阶段句柄增加发起路径校验，`useLatestListLoad`、`useInfiniteList`、移动列表、详情页与详情抽屉在发起时固定路径，避免 KeepAlive/路由切换后的旧响应消耗新路由同名阶段；补充 `taskPerformance.test.ts` 与 `taskPerformance.integration.test.ts` 回归。
- **SSE 主动关闭残留**：`useSseAutoReload` 在租户范围切换、撤权、停用、KeepAlive 失活与卸载时取消未完成的 `disconnect-resync` 阶段，重连鉴权拒绝按失败收口；`useProgressSnapshot` 重试达到阈值后只记录一次失败并在清理时取消待完成阶段。补充 `sseTaskPerformance.integration.test.ts` 回归。
- **CSS 预加载失败恢复**：路由错误处理补充 `Unable to preload CSS` 单次重载识别与单测。
- **旧版本制品回滚核对**：`check-release-compat` 对自定义 `--dist` 不再默认用当前 `package.json` 版本号误拦旧制品，仍支持显式 `--expected-version/--expected-sha` 绑定。
- **搜索失败残留阶段**：`useListFilterFeedback.runSearch` 在搜索回调抛错时同样取消待完成的 `search-result` 阶段，避免用户随后普通刷新被误归因为本次搜索耗时；`useListFilterFeedback.test.ts` 补齐抛错、返回 `false` 与成功三条断言（新增用例在修复前失败、修复后通过），定向 10 文件 93 项回归通过。

## 八、剩余边界与交接

- 交⑩：任务性能事件字段、`performance-tasks.spec.ts` 场景与 `task-performance-summary.md` 样例；默认体验性能基线与 UI/UX 评审另行确认，不在本树改版。
- 交发布负责人/运维：`release-compat.json` 制品清单、`check:release-compat`、`release-promotion.md`/`rollback.md` 的隔离演练清单、长稳/性能证据 artifact 保存与趋势对比方法。
- 待业务确认：D08 七日/八日口径、真实第 8 日样本；待 CI 实际运行：新增门禁的远程触发与失败反馈；待环境验收：真实后端、真机/PWA、弱网、隔离环境旧版→新版→旧版与回滚。
