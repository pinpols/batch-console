# 前端可观测性运行手册

## 启用条件

- `VITE_SENTRY_DSN` 只通过受控构建环境注入；DSN 为空时 Sentry 关闭。
- 遥测默认关闭；构建期 `VITE_TELEMETRY_ENABLED=true` 或当前浏览器的受控本地开关 `on` 可以启用，本地 `off` 优先关闭。开关与键名由 `src/utils/logger.ts` 和 `STORAGE_KEYS.telemetry` 维护。上报端点由 `VITE_TELEMETRY_ENDPOINT` 指定；未设置时使用 `/api/console/telemetry/events`。关闭时不采集、不缓冲、不创建定时器；发送还要求当前会话就绪。
- 发布版本以 `/version.json` 的 `version` 和 `gitSha` 为准，Sentry release 必须与其关联。

## 数据边界

不得采集密码、token、Secret、完整请求体或用户上传文件内容。租户、路由、TraceId 和错误码只按排障所需保留；采样率、保留期和访问权限由运维负责人批准。

## 任务性能指标

`src/utils/taskPerformance.ts` 通过现有 `logger.ts` 通道记录三条业务任务的端到端阶段，复用 `logRoute` 与 telemetry 批量上报，不新增后端接口或存储。事件名为 `task-perf:<task>:<phase>`，`props.kind=task-performance`、`props.metricVersion=1`。

| 字段 | 说明 |
| --- | --- |
| `task` | `troubleshoot` / `approval` / `file-arrival` |
| `phase` | `first-data`、`search-result`、`detail-actionable`、`disconnect-resync` |
| `outcome` | `success` / `failure` |
| `durationMs` | 阶段耗时，范围 0–3,600,000ms |
| `appVersion` / `appGitSha` | 构建版本号与提交标识，用于同环境基线对照 |
| `deviceClass` / `networkType` | `desktop` / `mobile`；`slow-2g` / `2g` / `3g` / `4g` / `unknown` |
| `route` | 仅保留路由骨架，移除 query/hash 与动态路径标识为 `:id` |

采集边界：
- 开发环境全量采集，生产按 25% 抽样；单会话最多 120 条，待完成阶段 TTL 120s、最多 12 个。
- 遥测关闭时全部 no-op；所有采集路径用 try/catch 包裹，失败不得阻塞业务。固定字段之外不得附带搜索词、单据内容（文件名/载荷）、租户标识、认证信息或任意业务字段。
- 列表加载完成归因：存在待完成 `search-result` 时优先归因搜索，否则归因 `first-data`；失败请求记录 `failure`。阶段句柄绑定发起路径，路由切换后的迟到响应不得消耗新路径阶段。详情页/详情抽屉在数据可操作时完成 `detail-actionable`；SSE/进度断线到重新同步记录 `disconnect-resync`，重试耗尽或鉴权拒绝记 `failure`，主动切换范围/停用/失活/卸载时取消待完成阶段。
- `scripts/report-task-performance.mjs` 汇总时再次对固定字段做严格校验，遇到额外字段直接失败；按版本、提交、设备、网络、路由输出样本数、失败率、p50/p95，并可读入基线目录输出差值。事件与报告写入 CI 测试 artifact（`task-performance*` 与 `reliability-evidence*`），基线对照不等于单次硬阈值，环境波动预算须经同环境重复校准后再设置。

报告命令示例：

```bash
npm run report:task-performance -- --input build/ci-test-reports/task-performance --out build/ci-test-reports/task-performance-summary.json --markdown build/ci-test-reports/task-performance-summary.md
# 追加 --baseline <上一版本 events 目录> 生成同维度差值对照
```

## 告警建议

按版本观察白屏、未捕获异常、API 5xx/网络失败、LCP/INP/CLS 和登录失败突增。告警必须链接到前端事故手册，并能定位版本、路由和 TraceId。没有 sourcemap 或 release 对齐时不得将堆栈视为可定位证据。任务性能指标建议按 `appVersion/appGitSha`、`deviceClass`、`networkType`、`task/phase` 检查失败率与 p50/p95 漂移，先观察趋势并记录样本量；采集异常或失败率抬升时先核对遥测开关、样本量与业务是否受影响，不得仅凭单次耗时波动阻断发布。
