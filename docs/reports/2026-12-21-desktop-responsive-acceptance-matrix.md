# 桌面响应式治理 R5 全站入口复核矩阵（2026-12-21）

> 证据边界：Mock 全量巡检通过无后端 `check:ui-harness:full` 执行；R4 矩阵覆盖中英文 × 浅深色 × 舒适紧凑全部 8 组组合，并轮换 768×768、1366×768、1440×900 视口。**2026-12-23 本机真实后端补验**：全部 119 个入口已在 `1280×720`、`ROLE_ADMIN`/`ta` 真实后端（18080+PG）下完成巡检（119/119 通过，0 横向溢出、0 HTTP 5xx、0 pageerror），同日运行时间线实测 7 节点 0 遮挡、0 小命中区；详见 [2026-12-23 真实后端完整复核记录](2026-12-23-real-backend-governance-verification.md)。下表保留 2026-12-21 原始矩阵快照。

| 入口 | Mock 全量巡检（1280×720 暗色 + 820×900 浅色） | R4 矩阵（768/1366/1440） | 真实后端 | 备注 |
| --- | --- | --- | --- | --- |
| `/approvals` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/approvals?tab=catch-up` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/approvals?tab=general` | 通过（Mock） | 通过（Mock） | 通过（2026-12-23 本机真实后端） | 2026-12-22 操作列复验：中英文 212/272px 预算、本人待审禁用原因与详情/拒绝/通过可达性（Mock，未提交真实审批） |
| `/config/management` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/config/management?tab=logs` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/config/management?tab=secrets` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/config/management?tab=sync` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/config/management?tab=syncLogs` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/config/releases` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/config/tenant-package` | 通过（Mock） | 通过（Mock） | 通过（2026-12-23 本机真实后端） | — |
| `/files/arrival-groups` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/files/channels` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/files/list` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/files/pipeline-obs` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/files/pipeline-obs?tab=dispatches` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | 允许仅表体横滚；滚动容器具备 role="region"/tabindex="0"，末列可达 |
| `/files/pipeline-obs?tab=errors` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | 允许仅表体横滚；滚动容器具备 role="region"/tabindex="0"，末列可达 |
| `/files/pipeline-obs?tab=pipelines` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/files/pipeline-obs?tab=steps` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | 允许仅表体横滚；滚动容器具备 role="region"/tabindex="0"，末列可达 |
| `/files/templates` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/governance/calendars` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/governance/queues` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/governance/quota` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/governance/windows` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/jobs/definitions` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | 允许仅表体横滚；滚动容器具备 role="region"/tabindex="0"，末列可达 |
| `/jobs/definitions/new` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/monitor/job-instances` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | 允许仅表体横滚；滚动容器具备 role="region"/tabindex="0"，末列可达 |
| `/monitor/job-steps` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/monitor/workflow-runs` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | 允许仅表体横滚；滚动容器具备 role="region"/tabindex="0"，末列可达 |
| `/observability/alert-routings` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/observability/alerts` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/observability/audit` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | 默认激活 operation 页签，允许仅表体横滚；滚动容器具备 role="region"/tabindex="0"，末列可达 |
| `/observability/audit?tab=ai` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/observability/audit?tab=file` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/observability/audit?tab=operation` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | 允许仅表体横滚；滚动容器具备 role="region"/tabindex="0"，末列可达 |
| `/observability/job-monitoring-policies` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/observability/job-monitoring-policies?tab=freshness` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/observability/job-monitoring-policies?tab=job-monitoring` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/observability/lineage` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/observability/lineage?tab=evidence` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/observability/lineage?tab=readiness` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/observability/outbox` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/observability/outbox?tab=delivery` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/observability/outbox?tab=retry` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/observability/queries` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/observability/queries?tab=channelReceipts` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/observability/queries?tab=deadLetters` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/observability/queries?tab=executionLogs` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/observability/queries?tab=retries` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/observability/trace` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/observability/usage` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/observability/usage?tab=capacity` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/observability/usage?tab=usage` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/ops/batch-day-replay` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/ops/batch-day-replay?tab=operations` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/ops/batch-day-replay?tab=versions` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/ops/diagnostic` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/ops/diagnostic?section=forensic` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/ops/shard-catalog` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/ops/summary` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | 2026-12-22 七视图 1280×720 中英文一屏复验通过，无外层滚动 |
| `/ops/summary?tab=attention` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | 2026-12-22 七视图复验通过 |
| `/ops/summary?tab=daily` | 通过（Mock） | 通过（Mock） | 通过（2026-12-23 本机真实后端） | 2026-12-22 计划与执行/运行时间线/交接诊断三子视图（当前业务日多泳道 Mock）复验通过；时刻轨道 ≤1439px 命中区 ≥24px；旧跨日模拟数据下仍有 2 个按钮中心被遮挡，真实密集数据待验 |
| `/ops/summary?tab=dist` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | 2026-12-22 七视图复验通过 |
| `/ops/summary?tab=extra` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | 2026-12-22 七视图复验通过 |
| `/ops/summary?tab=trend` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | 2026-12-22 七视图复验通过 |
| `/reports` | 通过（Mock） | 通过（Mock） | 通过（2026-12-23 本机真实后端） | — |
| `/reports?tab=exports` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/reports?tab=trend` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/scheduler/batch-days` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/scheduler/batch-days?tab=calendar` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/scheduler/batch-days?tab=replay` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/scheduler/batch-days?tab=table` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/scheduler/snapshot` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | 允许仅表体横滚；滚动容器具备 role="region"/tabindex="0"，末列可达 |
| `/scheduler/snapshot?tab=history` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/scheduler/snapshot?tab=policies` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/scheduler/snapshot?tab=queues` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/scheduler/snapshot?tab=waits` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/scheduler/snapshot?tab=waits&waitTab=calendar` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/scheduler/snapshot?tab=waits&waitTab=graph` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/scheduler/snapshot?tab=waits&waitTab=job` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/scheduler/snapshot?tab=waits&waitTab=persistent` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/scheduler/snapshot?tab=workers` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/self-service` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/ai-chat` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/api-keys` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/atomic-task-types` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/me` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/me?tab=permissions` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/notifications` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/notifications?tab=channels` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/notifications?tab=deliveryLogs` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/notifications?tab=eventCatalog` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/notifications?tab=eventCatalog&catalogTab=eventTypes` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/notifications?tab=eventCatalog&catalogTab=topics` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/notifications?tab=routePreview` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/notifications?tab=rules` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/notifications?tab=terminalDeliveries` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/notifications?tab=webhooks` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/parameters` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/settings` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/settings?tab=atomic-task-types` | 通过（Mock） | 通过（Mock） | 通过（2026-12-23 本机真实后端） | — |
| `/system/settings?tab=general&section=parameters` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/settings?tab=general&section=shard-catalog` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/settings?tab=general&section=shard-placements` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/settings?tab=general&section=tags` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/settings?tab=general&section=tags&tagTab=search` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/settings?tab=maintenance` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/status` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/tags` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/tags?tab=resource` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/tags?tab=search` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/tenants` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/triggers` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/system/user-accounts` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/workers/management` | 通过（Mock） | 通过（Mock） | 通过（2026-12-23 本机真实后端） | — |
| `/workers/management?tab=customTaskTypes` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/workers/management?tab=fingerprints` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/workers/management?tab=workers` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/workflow/definitions` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |
| `/workflow/designer` | 通过（Mock） | 未验证 | 通过（2026-12-23 本机真实后端） | — |

> 说明：Mock 巡检覆盖几何溢出、激活页签、控件命中、日期提示碰撞、JSON 预览压缩、分页出屏、滚动区域语义、看板缩放下限与 axe 抽检；不代表真实后端业务闭环、生产环境或全角色权限验收。
