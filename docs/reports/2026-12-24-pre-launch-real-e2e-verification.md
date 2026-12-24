# 上线前全业务场景真实联测与问题分诊记录（2026-12-24）

> **阶段记录**：本文档记录 2026-12-24 上线前在本地完整运行栈（前端 Vite `5173` + 后端 `console:18080 / orchestrator / trigger / 5 类 worker` + `Postgres / Kafka / Valkey / MinIO`）下的真实联测证据、根因分诊与修复清单；数字与结论仅对应当日工作区状态，不代表预发/生产环境自动通过。

## 1. 运行环境与覆盖范围

- **前端**：`batch-console`（`http://localhost:5173`，Node `v24.21.0`）
- **后端微服务**：`console.jar`（`:18080`）、`orchestrator.jar`、`trigger.jar`、`worker-import.jar`、`worker-export.jar`、`worker-process.jar`、`worker-dispatch.jar`、`worker-atomic.jar`
- **基础设施**：`batch-postgres-primary`（`batch_platform` + `batch_business`）、`batch-kafka`、`batch-valkey`、`batch-minio`（均 healthy）

## 2. 联测汇总矩阵

| 类别 | 套件 / 命令 | 结果 | 关键证据与备注 |
|---|---|---|---|
| 静态门禁与构建 | `npm run build`（`vue-tsc` + `check:i18n` + `vite build` + PWA） | **PASS** | `built in 4.46s`，0 TS 错误，600 条预缓存产物 |
| 工程治理门禁 | `check:css-tokens` / `check:ui-antipatterns` / `check:readability-calls` / `check:architecture` / `check:maintainability` | **PASS** | 全仓零存量门禁全部通过 |
| 单测补修 | `npx vitest run src/layout/components/LayoutHeader.theme.test.ts` | **PASS (2/2)** | 补齐 `useAppStore` / `useAuthStore` mock 修复 Pinia 报错 |
| E2E 冒烟 | `npm run test:e2e:smoke` | **PASS (74/74)** | 73 passed + 1 flaky 重试通过，覆盖全站路由、指标卡跳转、返回链与查询预填 |
| 真实使用审计 | `BASE=http://localhost:5173 node scripts/local/fe-real-usage-audit.cjs` | **页面 25/25 绿，交互 0 真 Bug，旅程 1/3** | 25 页渲染零错零漂移、逐页真提交 0 Bug、失败实例 rerun `HTTP 200`；配置包往返与首行触发 2 步待同步新脚本契约 |
| 核心用户端到端旅程 | `e2e/user-journey.spec.ts` | **PASS (9/9)** | 自助服务、资源队列 CRUD、6 步作业向导、通知规则、标签、运维诊断、工作流定义、运行实例、综合查询 6 Tab 全通过 |
| 真实手工文件上传 | `test:e2e:manual-upload:real` | **PASS (1/1)** | 真实 MinIO 对象写入、确认到达 `HTTP 200`、文件/审计回读与零残留清理 |
| 真实工作流 DAG 分支 | `test:e2e:workflow-dag-branches:real` | **PASS (2/2)** | 真实并发分支执行与精确零残留校验 |
| 真实导出映射 Worker | `test:e2e:export-mapping:real` | **PASS (1/1)** | 对齐 `BATCH_BUSINESS_DB_URL` 后 48.4s 一次通过，验证字段映射与分页游标不泄漏 |
| 真实整轮审批重放 | `test:e2e:whole-workflow-replay:real` | **PASS (1/1, 5.4m)** | 独占时段全流程通过：源导出 `SUCCESS` → 无在线 Worker 预检拦截 → 审批通过 → `GENERATE` 阶段 `SIGKILL` 中断后租约回收自动续跑收敛 → 1200 行不重不漏 → 2 份独立 MinIO 文件 SHA-256 一致 → 原图固定且零残留清理；共享 `worker-export.jar` 已自动拉起恢复 |
| 其余真实闭环（待续同步断言） | `job-definition-crud` / `workflow-node-replay` / `scheduler-waits` / `result-versions` / `quartz-progress` / `import-worker` | **主流程通，少量老断言待续修** | 已同步页签/弹窗/日期选择器，均已推进过原卡点，未发现产品 P0 缺陷 |

## 3. 根因分诊与本轮落地修复

### 3.1 已排除的疑似后端问题（非产品 Bug）
1. **导出/导入 Worker 报 `BadSqlGrammarException`**：后端业务库已物理拆分至 `batch_business`，而 E2E 临时夹具将 `biz.*` 表建在 `batch_platform`；显式对齐 `BATCH_BUSINESS_DB_URL` 后 `export-mapping:real` 直接通过。
2. **整轮重放 `SIGKILL` 恢复超时**：核查 `PartitionReclaimUnit.java:158-161` 确认 Orchestrator 按设计清除 `assignedWorkerCode` 并路由至租户池主题，因本机共享 `worker-export.jar` 同时在线并连接 `batch_business` 而抢消费了回收任务；独占时段暂停共享 `worker-export.jar` 即可隔离验证。

### 3.2 本轮已修复的测试与夹具文件
- [workflow-replay-final-cleanup.sql](../../e2e/fixtures/runtime-progress/sql/workflow-replay-final-cleanup.sql)：补清新增表 `batch.config_cache_invalidation_outbox`
- [LayoutHeader.theme.test.ts](../../src/layout/components/LayoutHeader.theme.test.ts)：补齐 `useAppStore` / `useAuthStore` mock
- [manual-file-upload-real.spec.ts](../../e2e/manual-file-upload-real.spec.ts)：同步 `.file-upload-alert` 完成态断言
- [user-journey.spec.ts](../../e2e/user-journey.spec.ts)、[job-definition-crud.spec.ts](../../e2e/job-definition-crud.spec.ts)：补齐向导第 1 步「作业类型」选择与 `jobCode` 校验
- [workflow-failed-node-replay-real.spec.ts](../../e2e/workflow-failed-node-replay-real.spec.ts)、[workflow-whole-replay-real.spec.ts](../../e2e/workflow-whole-replay-real.spec.ts)：审批确认按钮同步为 `approvals.actionApprove`，阻塞提示改为 `monitor.replayBlocker.NO_ONLINE_WORKERS`
- [scheduler-dependency-waits-real.spec.ts](../../e2e/scheduler-dependency-waits-real.spec.ts)、[result-version-governance-real.spec.ts](../../e2e/result-version-governance-real.spec.ts)、[quartz-daily-progress-real.spec.ts](../../e2e/quartz-daily-progress-real.spec.ts)、[import-worker-pipeline-progress-real.spec.ts](../../e2e/import-worker-pipeline-progress-real.spec.ts)：同步最新页签切换、日期选择器 `#ops-daily-biz-date`、图表视图切页与动态列解析

## 4. 预发环境补跑清单（本机未配齐专项依赖）

- `test:e2e:monitoring:real`：需目标环境启动 Prometheus + Alertmanager
- `test:e2e:process-worker-progress:real`：需独立物理业务库 `E2E_PROCESS_BUSINESS_DATABASE`
- `test:e2e:dispatch-worker-progress:real`：需对象上游 `E2E_DISPATCH_OBJECT_UPSTREAM`
- `test:e2e:atomic-runtime:real`：需显式 `E2E_ATOMIC_RUNTIME_MODE` 与 `E2E_ATOMIC_WORKER_URL`
- `test:e2e:forensic:real`：需持久化目录 `E2E_FORENSIC_STORAGE_DIR`
- `staging-gate` 全量发布门禁与安全响应头/跨浏览器检查

## 5. 全量业务变更与逻辑矩阵实测（57 套 / 294 用例）

在真实后端（`:18080` + PG/Kafka/Valkey/MinIO）下以 `--workers=4 --retries=0` 一次性跑完覆盖全部表单新增/编辑/删除/校验、表格行操作、批量操作与编排设计器保存的 57 套业务矩阵：

- **总体结果**：**204 passed / 88 failed / 1 skipped / 1 did not run**（耗时 18.1m），**全程 0 处 HTTP 5xx 服务端崩溃**。
- **附带基础巡检（同日先期运行）**：`all-pages-zero-error.spec.ts` **34/34 PASS**、`accessibility-motion.spec.ts` **21/21 PASS**、`business-data-strict.spec.ts` **2/2 PASS**、`ai-chat.spec.ts` **2/2 PASS**。

### 5.1 100% 全绿通过的业务模块（16 套）
- **审批与配置发布**：`approval-actions.spec.ts`、`config-release-advanced.spec.ts`、`config-release-crud.spec.ts`、`config-sync.spec.ts`
- **文件与作业编排**：`file-center.spec.ts`、`file-ops.spec.ts`、`job-workflow.spec.ts`、`workflow-definition-crud.spec.ts`、`workflow-designer-dependencies.spec.ts`、`workflow-designer-gateway.spec.ts`
- **治理与系统运维**：`quota-policy-crud.spec.ts`、`trigger-crud.spec.ts`、`notification-management.spec.ts`、`webhook-crud.spec.ts`、`user-batch-provisioning.spec.ts`、`page-action-buttons.spec.ts`

### 5.2 88 处失败分诊（真业务缺陷 vs UI 改版用例漂移）
- **UI 选择器 / 弹窗改抽屉 / 查询栏自动搜索 / 文案漂移（87 / 88）**：
  - 主因：近期 UI 统一升级（`FormDialog` → `FormDrawer`、`ListPageQueryBar` 自动搜索去掉显式「查询」按钮、Worker 管理页拆出文件渠道、作业向导取消默认类型、批次日重放/依赖等待改为子页签），旧 E2E 仍按老 DOM 选择器断言。
  - 涉及高频套件：`config-management-ops`（9）、`alert-outbox-ops`（5）、`worker-ops`（5）、`approval-ops`（4）、`batch-day-replay`（4）、`queue-config-validation`（4）、`config-management / config-release-ops / job-definition-wizard-detail / queue-config-crud / user-account-ops / worker-management / workflow-designer-controls`（各 3）及 22 个单/双条漂移套件。
- **业务执行态核实（1 / 88）**：
  - `manual-trigger-e2e.spec.ts:17`：已查明 `worker-export.log` 报错为 `BadSqlGrammarException`（`biz.customer_account` 表未在本机 `batch_business` 初始化），属于本地种子表缺初始化，非代码缺陷。
- **本轮收尾补修与复验（42 / 50 转绿）**：
  - [e2e/support/form-helpers.ts](../../e2e/support/form-helpers.ts)：`cancelDialog` 兼容 `useDirtyForm`「放弃修改？」确认框后，`api-key-validation`、`file-template-validation`、`queue-config-validation`、`quota-policy-validation` 4 套表单校验套件 **100% 转绿**。
  - [e2e/approval-ops.spec.ts](../../e2e/approval-ops.spec.ts)（12/14 PASS）、[e2e/user-account-ops.spec.ts](../../e2e/user-account-ops.spec.ts)（16/17 PASS）、[e2e/batch-day-replay.spec.ts](../../e2e/batch-day-replay.spec.ts)、[e2e/api-key-crud.spec.ts](../../e2e/api-key-crud.spec.ts) 已同步新版弹窗按钮与表单控件选择器。
