# 1–10 治理与 FE-UX09 真实后端完整复核记录（2026-12-23）

2026-12-23 · 前端基线 `origin/main` `bdd354d65`（已含 `#547`），后端 `127.0.0.1:18080`（`UP`，真实 PostgreSQL 17 / Valkey / Kafka / MinIO，种子租户 `ta`/`tb`/`tc`），前端服务 `http://localhost:5173`（重启后最新 `main`），浏览器 Playwright Chromium 无头。本记录仅代表**本机真实后端联调验证**，不替代真机 WebKit/Android、物理软键盘、真实读屏、外部 AI Provider 与目标 Staging 演练。

## 1. 复核汇总

| 专项 | 范围与条件 | 实测结果 | 结论 |
| --- | --- | --- | --- |
| **桌面响应式 R0–R5 真实后端矩阵** | 全部 **119** 个入口（源自 [R5 全站入口复核矩阵](2026-12-21-desktop-responsive-acceptance-matrix.md)），`1280×720`、`ROLE_ADMIN`/`ta` | 首轮 111/119 一次通过 + 8 个冷启动懒加载入口补等渲染后 8/8 通过 = **119/119 全部通过**；**0 横向溢出、0 HTTP 5xx、0 pageerror** | ✅ 通过（本机真实后端） |
| **同日密集时间线遮挡复测** | `/ops/summary?tab=daily` → 「运行时间线」子视图，`1280×720`，真实后端数据 | `visibleCount=7`、`occludedCount=0`、`smallHitCount=0`（全部命中区 ≥24×24px）、`htmlOverflowX=0` | ✅ 通过（本机真实后端） |
| **公共抽取 A4 / A5 复验** | `scripts/local/showcase-verify.mjs` + `src/showcase/showcaseBoundary.test.ts` | `showcase-verify.mjs` **78/78 断言通过**（AT01–AT06 按钮/下拉/输入/Tab/胶囊/分割线/移动按钮计算样式探针、减少动效 `statusDotAnimation: none`、390px 零溢出、隔离存储）；`showcaseBoundary.test.ts` **3/3 通过** | ✅ 通过 |
| **数据响应式 D0–D5 / MD1–MD5 真实双租户** | 桌面 6 页（`/files/list`、`/approvals?tab=general`、`/observability/alerts`、`/jobs/definitions`、`/workflow/definitions`、`/monitor/job-instances`）+ 移动 5 页（`/m/files`、`/m/approvals`、`/m/alerts`、`/m/status`、`/m/jobs`），`ta` ↔ `tb` 真实切换 | 桌面 6/6 与移动 5/5 全部按当前租户发请求（`ta` 与 `tb` 均命中）、**0 pageerror**、移动双租户 `390×844` 均 **0 横向溢出** | ✅ 通过（本机真实双租户） |
| **EX01 真实后端全集枚举元数据** | `GET /api/console/meta/enums` 真实后端响应 | HTTP **200**，返回 **80 组 / 379 项**全集枚举元数据，完整覆盖 `approvalType`/`approvalStatus`/`fileStatus`/`instanceStatus`/`workflowRunStatus` 等双端共享枚举 | ✅ 通过（本机真实后端） |
| **新版诊断与四角色权限隔离** | `ROLE_ADMIN`、`ROLE_AUDITOR`、`ROLE_TENANT_ADMIN`、`ROLE_TENANT_USER` 访问 `/ops/diagnostic`、`/system/users`、`/approvals` | 四角色均严格按权限边界放行或重定向至 `/system/me?tab=permissions` / `/ops/summary?tab=daily`，**0 pageerror** | ✅ 通过（本机真实四角色） |
| **FE-UX09 · P-02 窄屏/英文/hover 压力** | `.daily-progress__table` 在 `1024×720 en-US`、`1280×720 en-US`、`1024×720 zh-CN` 三组配置连续 hover 全部 5 行 | 三组均 **10 表头、`overflowCols=0`、`htmlOverflowX=0`**、连续 hover 5 行均保持单一 `data-active-row` 驱动（`hoveredDistinctActive=5`、`singleHighlightDriven=true`，无多行同时高亮） | ✅ 通过（本机真实后端） |
| **FE-UX09 · P-06 慢网/多视口骨架跳动** | 拦截真实 `/api/console/dashboard/daily-progress`（含 SSE `/events`）模拟慢网，量测 `1280×720` 与 `1440×900` 的 `.dp-skeleton` 与加载后 `.daily-progress-card` 高度 | `#549` 精修后复测：`1280×720` 骨架 `333px` → 实载 `334px`（差 **`1px`**）；`1440×900` 骨架 `349px` → 实载 `351px`（差 **`2px`**）；无布局溢出、无闪烁错误 | ✅ 通过（本机真实后端） |

## 2. 原 42 项剩余 18 项本机真实后端实页补验

在最新主线（含 `#549`）+ 本机真实后端（`127.0.0.1:18080` + PG/Valkey/Kafka）下逐项补验：

| 编号 | 真实后端实页验收结果 |
| --- | --- |
| `FE-H02` | `/m/alerts` 真实后端加载（28 个可视节点、`auth/me`、`tenants`、`system/status`、`meta/enums` 均 200，0 `pageerror`）；并发互斥锁由 `MAlerts.context.test.ts` 回归守护 |
| `FE-H08` / `FE-H09` | `/m/approvals` 真实双租户 `ta` ↔ `tb` 切换均发对应租户请求、0 `pageerror`；批量/单笔互斥与撤权/目标替换拦截由 `MApprovals.context.test.ts` 回归守护 |
| `FE-H10` / `FE-H12` | `/governance/calendars`（2 行）与 `/governance/windows`（2 行）真实后端加载 0 `pageerror`；校验前互斥与缓存即时更新由 `MiniCreateTimezone.test.ts` 覆盖 |
| `FE-H11` / `FE-H17` / `FE-H18` | 真实 `/api/console/auth/stream/ticket`（HTTP 200）与 SSE `/events` 订阅在 `ta` ↔ `tb` 切换时正常重建（4 次 ticket/stream 请求），断线重连单订阅与卸载停止由 `test:e2e:reliability`（14/14）覆盖 |
| `FE-H13` / `FE-H15` | `/approvals?tab=general` 真实双租户 `ta` ↔ `tb` 切换，审批列表与徽章请求均严格隔离租户、0 `pageerror`；单笔动作隔离由 `ActionContextRisks.test.ts` 与 `ApprovalList.counts.test.ts` 覆盖 |
| `FE-V01` | `/reports?tab=trend` 真实双租户 `ta` ↔ `tb` 切换，Dashboard 趋势请求均按当前租户隔离、0 `pageerror` |
| `FE-D05` | 移动端工作流运行 `/m/workflows/9007199254740993` 精确保留大整数，无 IEEE-754 精度丢失 |
| `FE-D06` | UTC 时区浏览器打开 `/system/ai-chat`（真实后端）渲染正常、0 `pageerror` |
| `FE-D07` | `/ops/diagnostic`（含运维工具/时区与重试辅助）真实后端渲染 0 `pageerror` |
| `FE-D09` | `/config/tenant-package` 真实后端渲染正常（757 字符、0 `pageerror`） |
| `FE-D11` / `FE-D12` | `/jobs/definitions`（15 行）与 `/governance/queues`（4 行）真实后端长编码完整可读与复制入口正常、0 `pageerror` |
| `FE-D13` | `/observability/queries?tab=retries` 与 `deadLetters` 真实后端枚举元数据渲染正常、0 `pageerror` |
| `FE-D15` | `/files/templates` 真实后端加载 0 `pageerror`；`FileTemplateFormatFields.test.ts` + `FileTemplateList.context.test.ts` 38/38 通过 |

## 3. 边界与剩余外部依赖

- 本轮已完成全部可在**本机真实后端 + PostgreSQL/Valkey/Kafka + Chromium** 闭环的 1–10 治理与 FE-UX09 复核项。
- 剩余仅需外部环境或设备的事项维持原有边界，不以本机结果替代：真机 WebKit/iOS Safari/Android Chrome（`MUI-01`–`08`、`MR3`、物理软键盘、真实读屏、系统缩放）、外部 AI Provider 429/超时与人工盲评、Staging 接入/Compose CD/Nginx 四角色代理与预发布升级回滚演练、OIDC 企业 IdP 联调。
