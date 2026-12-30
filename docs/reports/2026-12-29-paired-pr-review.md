# 2026-12-29 双仓七个 PR 合入复核

阶段记录。远端 main 为 batch-platform 7f88ab5cc、batch-console 930273033。按 PR 差异及合入源码复核，未修改业务实现。处理进度统一维护在配对后端 docs/plans/todo-master.md。

## 优先处理

1. **P1 回滚覆盖并发停用**。后端 #1689 的 JobDefinitionVersionService.java 第 252 行把读取时的 enabled 写回。JobDefinitionMapper.xml 第 448、457、466–480 行显示启停不变更执行版本。若回滚先读到启用的 v3，运维随后停用，回滚仍可匹配 v3 并恢复启用。回滚 SQL 应只写执行字段。用双事务断言新版本仍停用、描述不被覆盖。
2. **P1 旧表单覆盖新配置**。前端 #597 仅同步类型。src/views/job/jobEditFormRules.ts 第 74–104 行构造的请求未传 expectedVersion，列表与详情均使用该函数。DefaultConsoleJobDefinitionApplicationService.java 第 224、258–260 行缺省采用提交时读到的版本。两人打开 v1，甲保存为 v2 后乙提交旧表单，可能成功覆盖甲。两入口应使用打开时版本，冲突保留输入。启停独立于执行版本，另需防止表单写回未改动的旧状态。
3. **P1 编辑字段未落库**。JobConfigBasicForm.vue 第 345、383 行允许改 DAG 开关及业务类型。请求已传值，但后端 JobExecutionConfigCanonicalizer.java 第 106、110 行沿用旧值，JobDefinitionMapper.xml 第 426–459 行未更新这两列。该存量问题影响新版本准确性。单改任一字段后应验证数据库、详情与历史一致，若不支持修改则应禁改并拒绝请求。
4. **P1 V405 回退保护不足**。后端 #1688 scripts/db/rollback-workflow-single-job-promotion.sql 第 25 行只检查 CREATED、RUNNING，WorkflowRunStatus.java 第 40 行将 PAUSED 也视为可恢复运行态。第 85–90 行直接恢复绑定，未验证升格后的工作流仍仅包含原作业。分别用暂停实例和升格后新增第二作业做反例，预期回退前拒绝并保留原数据。

## 其他发现

- **P2 冻结版本边界**。#1689 正常快照命中测试通过。WaitingPartitionDispatcher.java 第 146–174 行匹配不到实例版本时返回空并回查最新定义，WaitingPartitionDispatchScheduler.java 第 244–249、320–325 行预览同样处理。若父快照与实例版本不符且分片未指定窗口，可能采用最新窗口。需区分无历史快照与已有快照不匹配。未证实正常启动会产生不匹配。
- **P2 租户切换**。#596 的 tenantSwitchRoutePolicy.ts 未清除配置发布 id 和审计 aggregateId。直接执行策略函数，/config/releases?id=42 返回 null（保持原地址），附带 page=2 只删 page。ConfigReleaseListPanel.vue 第 779–815 行仍按旧 ID 定位。应按页面清除对象条件并验证切换后列表与选中项。未发现越权读取证据。
- **P2 主干每日验证**。[运行 52408269855](https://github.com/pinpols/batch-platform/actions/runs/52408269855) 在比较基线 e1edc6823 时失败，未进入模拟。scripts/ci/daily-validation-change-gate.py 第 74、98、129–139 行仅识别旧作业名，且无效提交异常退出。兼容当前作业名并在缺基线时跑全量。该脚本不在 #1690 差异内，不能归因于该 PR。

## 证据边界

七个 PR 均合并，PR 检查未见失败，有跳过项。#1690 合并记录 d03bbc600 与主干 e22d325e8 文件树相同。#1691 修正工作流图与重试日期夹具，#1692 清洗补偿命令日志参数。后端 7f88ab5cc 的 Full CI、SonarQube、CodeQL 成功。前端 #597 合入 SHA 未查到独立主干运行。

本地前端 API 漂移检查、类型检查、25 文件 117 项定向测试通过。后端 6 类 30 项定向测试、2 项自动合并测试、V405/V406 迁移 lint 与结构资产检查通过。工作树另有租户部署工具栏、补偿查询测试与文档改动，未作为 PR 修复证据。未执行实际数据库迁移回退、Quartz 切换、双事务并发及真实双租户浏览器验收。源码反例不代表线上已发生。

## 整改记录（2026-12-29）

上述 4 项 P1、3 项 P2 及作业执行快照公共组件重构（`BE-JOB-1228-01`）均已在本地工作树完成修复与定向自动化回归（尚未提交/推送）：

- 后端 `batch-orchestrator`（60/60）与 `batch-console-api`（6/6）定向单元测试通过；`scripts/ci/tests/test_daily_validation_*.py` 19/19 通过。
- 前端定向 Vitest（`jobEditFormTypes.test.ts`、`tenantSwitchRoutePolicy.test.ts`、`JobBundleContextRisks.test.ts`）、`typecheck`、`check:i18n` 与 ESLint（`--max-warnings=0`）通过。
- 尚未执行真实 PostgreSQL 双事务并发、V405 真实回滚演练、主干 Daily CI 实际运行与双租户浏览器联验。

## 整改后代码复核（2026-12-29 08:12）

以上整改记录保留为阶段证据。本轮针对未提交工作区复核，远端两仓 main 仍为首段基线。回滚专用 SQL 已排除启停字段，V405 已拦截 PAUSED、增加作业及改绑，Daily 已兼容新名称和缺失基线。其余四项需继续处理。

1. **P1 等待分片快照不匹配后仍可放行**。WaitingPartitionDispatcher.java 第 148–171 行在匹配失败时返回 null，第 78–90 行仍调用资源调度和释放。WaitingPartitionDispatchScheduler.java 第 244–245、317–321 行在分片无单独窗口时得到空窗口，DefaultResourceScheduler.java 第 209–213 行允许通过窗口检查。现有 WaitingPartitionDispatcherTest.java 第 353–364 行只断言未读取最新定义。须区分旧实例与匹配失败，后者预览、正式释放均应停止，验证无释放、无投递并可查原因。
2. **P1 导入生成错误版本**。TenantJobDefinitionApplySupport.java 第 302–320 行与 TenantConfigPackageExcelApplyService.java 第 574–633 行更新路径未给维护参数赋 bizType、dagEnabled。JobExecutionConfigCanonicalizer.java 第 106、110 行直接取参数，JobDefinitionMapper.xml 第 429–430 行却保留原列。用当前编译类调用 fromEntity 和 fromMaintenance，原值 BANK、true，维护参数只设描述，实测 hashChanged=true，差异为 BANK → null、true → false。须先统一有效值，验证两种导入只改描述不增版、核心字段变更后快照等于回读。未运行真实导入。
3. **P1 普通编辑仍可撤销停用**。两处编辑已带打开时的执行版本，但 jobEditFormRules.ts 第 105 行始终发 enabled。停用不改变执行版本，普通更新仍写该列。先打开启用作业，另一人停用，再仅修改超时并保存，旧值可覆盖停用。应让未主动修改的状态不参与写入，显式状态变更另做并发校验。
4. **P2 审计筛选残留**。路由清理已补齐，DefaultLayout.vue 第 147–149 行按路径复用页面。OperationAuditList.vue 第 379–399、443–455 行只在初始化读取 aggregateId，路由变化仅同步非空 traceId，租户重载仍提交本地 filters。需验证从发布记录打开审计后切租户，新请求不包含旧 aggregateId、traceId。未做真实浏览器联验。

本轮独立执行前端 5 文件 28 项、后端 66 项和 Daily 变更判断 16 项定向测试，全部通过。未进行真实迁移回退、并发事务或新主干 CI 验收。

## 第二轮补修记录（2026-12-29 08:17）

针对 08:12 复核提出的 3 项 P1 与 1 项 P2 已全部在本地工作树补修并补强回归断言（尚未提交/推送，待再次复核）：

1. **P1-01 快照不匹配彻底拒绝预览与派发**：`JobExecutionSnapshotSupport` 新增 `FrozenJobMatchStatus`（`NO_FROZEN_SNAPSHOT` / `MATCHED` / `VERSION_MISMATCH`）与 `resolveFrozenJob`；`WaitingPartitionDispatcher` 与 `WaitingPartitionDispatchScheduler` 在 `VERSION_MISMATCH` 时直接中止并返回，不再构造空窗口请求或释放分片。`WaitingPartitionDispatcherTest` 补强断言 `resourceScheduler.schedule`、`partitionLifecycleService.releaseForDispatch`、`taskDispatchOutboxService.writeDispatchEvent` 均零调用且 `resolveJobDefinitionForPreview` 返回 `VERSION_MISMATCH`。
2. **P1-02 未传字段与持久值对齐**：`JobExecutionConfigCanonicalizer.fromMaintenance` 对 `bizType`、`dagEnabled` 使用 `Nullables.coalesce(param, existing)`，与 `JobDefinitionMapper.xml` 保持一致；`JobExecutionConfigCanonicalizerTest` 新增反例回归（`bizType=BANK`、`dagEnabled=true`，维护参数仅改描述时不产生差异也不伪增版）。
3. **P1-03 普通编辑与启停彻底解耦**：前端 `jobEditFormRules.ts` 移除普通更新请求中的 `enabled` 字段，后端 `DefaultConsoleJobDefinitionApplicationService.applyUpdateExecutionSettings` 改为 `param.setEnabled(request.getEnabled())`（配合 SQL `coalesce(#{enabled}, enabled)`，未显式传值时绝不写回旧启停状态）；`jobEditFormTypes.test.ts` 与 `JobDefinitionEditDrawer.test.ts` 补强断言更新载荷不含 `enabled`。
4. **P2-01 审计页切租户同步清理缓存筛选**：`OperationAuditList.vue` 在 `useTenantReload` 回调中区分首次挂载与租户切换，切换租户时同步重置本地 `filters.aggregateId`、`filters.traceId` 并 `resetPage()` 再发起新租户请求。

本轮验证：后端 `batch-orchestrator` 60/60 + `batch-console-api` 7/7 通过；前端定向 Vitest 6/6、`typecheck`、`check:i18n`、ESLint（`--max-warnings=0`）通过。真实 PG 并发事务、V405 回滚演练与双租户浏览器联验仍待执行。

## 08:24 工作区复核

远端 main 未变化。本轮复核上次四个反例，三项通过本地定向验证，普通编辑仍阻断。另发现编辑开关和同租户审计联动问题。

- **P1 普通编辑可能整笔失败**。jobEditFormRules.ts 第 105 行省略 enabled，DefaultConsoleJobDefinitionApplicationService.java 第 367 行直接取可空请求值。用 MyBatis XMLLanguageDriver 解析当前 JobDefinitionMapper.xml 第 446–453 行，普通更新绑定 enabled = ? 且值为 null，回滚不绑定。V4__create_definition_tables.sql 第 30 行为 NOT NULL。应在未传时完全省略该列，不得回填旧值。补真实数据库测试，断言他人停用后旧表单只改超时仍保存成功且保持停用。
- **P1 编辑开关仍可操作**。JobDefinitionEditDrawer.vue 第 41–49 行包含 basic，JobConfigBasicForm.vue 第 53–54 行仍双向绑定 enabled，提交却忽略它。即使修好 SQL，用户尝试停用也不会生效。编辑态应只读展示并引导至正式启停操作，保留新建时的初始选择。
- **P2 同租户审计目标未更新**。ConfigReleaseListPanel.vue 第 190–197 行传入发布 ID。AuditCenter.vue 嵌入的 OperationAuditList.vue 第 379–399、443–468 行仅首次加载和切租户读取 aggregateId，重新激活仅同步非空 traceId。用实际筛选、加载、租户监听和路由策略代码配合 Vue 响应式环境、模拟查询函数，首次 ta/42 正确，再从 ta/99 返回并刷新仍请求 ta/42，切换 tb 后两个标识均为空。需按本页路由同步对象类型、对象 ID 和链路，覆盖替换与清空。未做浏览器或真实 HTTP 验证。
- **通过的原反例**。WaitingPartitionDispatcherTest 第 360–364 行断言快照不匹配时无调度、释放和投递，预览返回不匹配，调度器在 preview 前退出。重跑 BANK、DAG 开启、只改描述的 Java 比较，结果为 hashChanged=false、diff=[]。审计页切租户旧标识清理通过上述模拟。

本轮前端 8 文件 114 项、后端编排 60 项和控制台 35 项通过。上述测试未覆盖真实 PostgreSQL 写入、双事务竞争、真实导入与浏览器联验。复核仅更新记录及统一待办。

## 08:39 容器 PostgreSQL 与浏览器复核

复核上轮三个反例，工作区一项通过，两项仍可复现。远端基线未变。此次使用 OrbStack 的 batch-postgres-primary（PostgreSQL 17.11，batch_platform，宿主端口 15432），未切换全局 Docker context。

- **P1 普通编辑保存失败，已在容器复现**。用 MyBatis XMLLanguageDriver 生成当前 JobDefinitionMapper.xml 第 426–463 行两种动态 SQL。从真实表复制列、默认值和约束到会话临时表，显式指定测试 ID，仅替换目标表名并按绑定顺序代入测试参数。对已停用 v2 更新超时至 50 秒，普通更新省略 enabled 时仍写入 NULL，得到 SQLSTATE 23502，列 enabled。回滚专用 SQL 对照更新 1 行，回读 enabled=false、version=3、timeout_seconds=50。事务全部回滚，未写业务表。验收要求普通编辑省略 enabled 后 SQL 不含该赋值，且能保存超时并保持停用。未运行真实 HTTP 保存或双事务竞争。
- **编辑开关通过**。本轮复核期间 JobConfigBasicForm.vue 第 54 行已改为仅非只读身份显示开关。Chromium 1440×900、浅色、模拟管理员，使用同一前端的编辑深链和新建页，编辑抽屉显示作业 PROBE 且启用状态开关 0 个，新建页 1 个。定向 Vitest 5 文件 13 项通过。
- **P2 审计目标错位，已在 Chromium 复现**。使用上述浏览器与 UI Harness 模拟接口，在租户 ta 打开配置发布 42，点击操作审计，首个请求 aggregateId=42。后退选中 99 后再次点击操作审计，地址为 aggregateId=99，未立即发出 99 的查询，点击第 2 页实际请求仍为 aggregateId=42&pageNo=2。OperationAuditList.vue 第 443–468 行需在本页激活及对象参数变化时同步对象类型、对象 ID、链路和页码，避免保留旧对象。验收还应覆盖清空条件与前进后退。

浏览器核对的是前端真实交互与出站请求，响应由夹具返回。数据库验证独立执行，不代表端到端验收。

## 2026-12-30 P1 闭环补强与本地自动化复核

基线：`batch-console` `origin/main`（`d9c30e1d`，已含 `#596`/`#598`/`#599`/`#600`/`#602`/`#603`）。针对本报告遗留的两项前端 P1（`FE-JOB-1229-01`、`FE-IA-1229-01`）完成代码核查、补强与确定性回归：

- **`FE-JOB-1229-01`（作业编辑版本并发保护与启停解耦）**：核实主干已通过 `jobEditFormRules.ts`（省略 `enabled`、透传 `expectedVersion`）与 `JobConfigBasicForm.vue`（编辑态默认 `readonlyIdentity=true` 隐藏可写 `enabled` 开关、新建态保留）落地核心保护；本轮在 `jobEditFormRules.ts` 统一抽离 `isVersionConflictError` 同时识别 HTTP `409` 与 `CONFLICT` / `STATE_CONFLICT` / `VERSION_CONFLICT` 业务码，接入 `JobDefinitionEditDrawer.vue` 与 `useJobDefinitionEditDrawer.ts`，并补齐实挂 `JobConfigBasicForm` 的组件回归（验证编辑态 0 个可写 `enabled` 开关、提交省略 `enabled` 且带打开时 `expectedVersion`、409/冲突时保留草稿且不关闭抽屉）。
- **`FE-IA-1229-01`（配置发布 → 操作审计 KeepAlive 目标同步与切租户清理）**：主干已初步监听 `aggregateId`，本轮为 `OperationAuditList.vue` 补齐 `useRouteOwnership` 守卫、`tenantSwitching`/`tenantSwitchError` 切换期静默保护以及 `reset()` 同步剥离 URL `aggregateId`/`aggregateType`/`traceId`；在 `OperationAuditList.routeSync.test.ts` 新增真实 `<KeepAlive>` + `createRouter(createMemoryHistory)` 回归，逐项验证同租户发布 `42` → 审计 → 发布 `99` → 审计 → 翻第 2 页 → 刷新全程携带 `aggregateId=99`（零旧 `42` 残留）、重置后二次进入发布 `42` 正常回填，以及切租户 `tenant-a → tenant-b` 切换期零旧租户请求且翻页无残留。
- **验证边界**：本轮结论基于本地 Vitest、TypeScript 类型检查、ESLint、i18n 与生产构建；双人并发真实 PostgreSQL/HTTP 保存与真机/Staging 多租户联验仍单独保留为目标环境待验项。

- **#608 契约校验**：前后端分支名不同，自动查找同名分支会回退到后端 main，导致生成类型检查失败。PR 描述需用 `Paired-Backend-SHA` 固定本轮查询契约提交；若后端契约继续调整，须同步更新 SHA 并重新执行 `npm run gen:api:check`。
