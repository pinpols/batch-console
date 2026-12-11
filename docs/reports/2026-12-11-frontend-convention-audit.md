# 2026-12-11 前端代码规约全量审查

- **审查基线**：`origin/main` `8ff9e85fc`（审查期间主工作树位于其他在研分支，未使用其未提交改动）。
- **审查方式**：只读。独立 worktree 运行现有门禁 + 全量 AST/文本扫描 + 高信号候选人工复核；未修改业务代码。
- **结论**：机器可判门禁全部通过，未发现安全红线（无真实 `v-html`、无生产 `console.log`、无组件内自建 axios、无生产 `any`）。主要问题是**数据结构和事实源重复**，集中在状态映射、注册表查找、路由/权限字面量和历史类型定义。

## 1. 覆盖与证据

| 证据 | 结果 |
|---|---|
| 生产源码扫描 | 777 个（341 Vue + 436 TS，排除测试/生成类型） |
| 测试文件（未逐文件规约复核） | 469 个 |
| `lint:check` | 0 error，2 warning（`src/locales/palette.test.ts` 测试内 `any`） |
| `check:architecture` | PASS，782 个源文件 |
| `check:maintainability` / `check:ui-complexity` | PASS，无新增超限 |
| `check:css-tokens` | PASS，379 个样式/组件文件 |
| `check:ui-antipatterns` | PASS，342 个 Vue 文件 |
| `check:comments` / `check:i18n` | PASS，5539 条注释 / 7739 个词条 |
| 全量三层嵌套调用扫描 | 0 个生产表达式（`check:readability-calls` 仅检查增量，本次另做了全量复核） |
| 类型与权限字面量 | `as unknown as` 11 处；非空断言 4 处；`@ts-ignore` 2 处（均带原因） |

门禁通过只代表已覆盖的机械规则；以下为人工复核发现，不代表门禁失效。

## 2. 数据结构与类型事实

### F1（P1）12 个手写实体类型已无任何引用

`src/types/index.ts` 中以下导出在 `src` 内除定义文件外**零引用**：

| 行 | 类型 | 行 | 类型 |
|---|---|---|---|
| 16 | `ApiResponse` | 180 | `JobInstance` |
| 55 | `MenuItem` | 211 | `JobPartition` |
| 107 | `FileRecord` | 226 | `WorkflowRun` |
| 124 | `FileGroupArrival` | 241 | `ExecutionLog` |
| 135 | `JobDefinition` | 257 | `WorkerRegistry` |
| 270 | `DispatchChannel` | 279 | `TenantQuotaPolicy` |

这些模型与 `src/types/api.generated.ts` 的 `Console*Response` 重复，已无消费方。建议确认非对外发布类型后删除；如需保留只读示例，移入测试 fixture 或文档，不继续维护两套实体结构。

### F2（P1）Worker 状态类型与后端契约漂移

- 手写：`src/types/index.ts:255` → `WorkerStatus = 'ONLINE' | 'DRAINING' | 'OFFLINE'`
- 后端生成：`src/types/api.generated.ts:7545` → `'ONLINE' | 'OFFLINE' | 'DRAINING' | 'DECOMMISSIONED'`
- 中央色表 `src/constants/status.ts:76` 按旧三值定义，`DECOMMISSIONED` 无映射；`WorkerFingerprintBoard.vue:347` 只能本地补一套。
- 建议：补 `DECOMMISSIONED` 并增加契约测试（枚举值集合对照生成类型），避免新增状态继续漏配。

### F3（P1）数组当注册表，热点路径存在重复线性查找

| 位置 | 现状 | 影响 |
|---|---|---|
| `src/components/common/statusTagResolve.ts:192-199` | 每次状态渲染遍历 `metaKeys` 并在组内 `find` | 大表格中每个单元格 O(组 × 选项) |
| `src/views/workflow/designer/WorkflowDesigner.vue:575-576` | 复制选中节点时对每个 id 执行 `store.nodes.find` | 多选复制 O(n²) |
| `src/views-mobile/MWorkflowViewer.vue:203-210` | `nodes.forEach` 内对 `detail.nodes.find` | 节点数多时 O(n²) |
| `src/views/workflow/WorkflowMermaidViewer.vue:459-470` | 每个节点运行记录内 `find`/`filter` 同一数组 | 运行记录增长后 O(n²) |

建议在数据源变化时构建一次 `Map`/`Set` 缓存（如 `nodeById`、`metaByGroup`、`nodeRunLatestByCode`），保持现有展示顺序和求值时机。

### F4（P2）14 个状态色表使用开放字典

`src/constants/status.ts` 中 `approvalStatusColor:108`、`outboxPublishStatusColor:118`、`alertSeverityColor:139`、`alertStatusColor:148`、`operationResultColor:170`、`configStatusColor:180`、`tenantStatusColor:190`、`executionModeColor:241`、`taskStatusColor:294`、`triggerRequestStatusColor:308`、`fileDispatchStatusColor:321`、`fileReceiptStatusColor:330`、`aiPromptDecisionColor:338` 等仍为 `Record<string, StatusTagType>`。
存在别名/历史值的表可保留 `Enum | Alias` 联合；无别名的表应改用有限联合键，让漏配和拼写错误在类型层暴露。

### F5（P2）共享状态容器用可选字段表达互斥状态

`src/components/common/DataState.vue:60-76` 用 `loading?`、`error?`、`hasData?`、`inline?` 四个可选字段表达 loading/error/empty/data（17 处调用）。
建议新增内部归一化判别联合（如 `kind: 'loading' | 'error' | 'empty' | 'data'`）并在组件内推导，外部 props 保持兼容；后续新页面优先使用判别联合入口。`AiTroubleshootButton` 的 variant/尺寸等属于真实 UI 配置袋，不在此列。

## 3. 变量、常量与事实源

### F6（P1）状态 → 文案/颜色规则重复且已出现语义分叉

| 位置 | 与中央规则的差异 |
|---|---|
| `src/components/heartbeat/HeartbeatProgressPanel.vue:109` | `RUNNING → info`；`constants/status.ts` 为 `primary` |
| `src/views/workflow/WorkflowMermaidViewer.vue:514` | `PARTIAL_FAILED → info`；中央为 `warning` |
| `src/views/ops/AssetFreshnessPolicies.vue:337` | 只处理 `CRITICAL/ERROR/WARN`，`WARNING` 落到 `info`；中央 `alertSeverityColor` 含 `WARNING` |
| `src/components/common/AiObjectReferencePicker.vue:139` | 子串启发式，`RUNNING → warning`；中央为 `primary` |
| `src/views/ops/WorkerFingerprintBoard.vue:347` | 本地 worker 映射，中央表缺 `DECOMMISSIONED` |

建议统一走 `resolveStatusMeta` / `src/constants/status.ts` 的中央表；确属业务自定义状态（补跑结果、时间线 tone 等）改用本地 `Record<Status, Meta>`，不再写 if 链。颜色差异属于用户可见语义，建议一并补表驱动测试（每个枚举值 → 期望 tag type）。

### F7（P2）78 处内联 tone 联合未复用共享类型

`StatusTagType` 已存在于 `src/constants/status.ts`，但仅 6 个文件引用；`'success' | 'warning' | 'danger' | 'info'` 这类联合在 78 处重复声明（如 `reportCatalog.ts:14`、`WorkerFingerprintBoard.vue:347`）。
建议导入 `StatusTagType`；确需缩窄时定义 `type WarningTone = Extract<StatusTagType, 'warning' | 'danger'>` 等少量别名，避免各页各写一套。

### F8（P2）路由标题存在两套事实源

- `src/router/index.ts` 仍有 76 处 `title` 字面量；`src/constants/pageMeta.ts` 维护 65 处中文兜底。
- `applyPageMetaToRoutes` 会用 `pageMetaByPath` 覆盖已知路径，导致 63 条路径标题**重复维护**；其余 13 条只在 router 中。
- 建议：router 内删除与 `pageMetaByPath` 重复的 `title/description`，只保留 `pageMeta` 注入；仅 router 独有的路径补入 `pageMeta`，或为动态详情页定义专用 key。

### F9（P2）权限角色字面量散落

`src/router/index.ts` 仍有 17 处 `'ROLE_ADMIN' | 'ROLE_TENANT_ADMIN' | 'ROLE_AUDITOR'` 字面量，而 `src/constants/role.ts` 已维护 `AUTHORITY_ROLES` 与 `ADMIN_OR_TENANT_ADMIN_ROLES` / `PRIVILEGED_READ_ROLES`。
建议路由 `permissions` 改用常量数组；`auth.hasPermission('ROLE_ADMIN')` 改用 `AUTHORITY_ROLES.ADMIN`。可增加一条低误报守卫：`src/**` 新增行禁止裸 `ROLE_*`（`constants/role.ts` 与测试豁免）。

### F10（P2）高频路由路径重复

跨页跳转仍大量硬编码路径：`/monitor/job-instances` 35 次、`/scheduler/snapshot` 24 次、`/ops/summary` 23 次、`/system/settings` 20 次、`/observability/queries` 20 次。
导航、`pageMeta`、`commandSubEntries` 已各自维护同一批路径。建议只对**高频跨页入口**抽出窄常量（如 `ROUTE_PATHS.JOB_INSTANCES`），避免全站大而全路径表；同一路径的 query 组合（`fromPath`、`tab`）可再抽 helper。

### F11（P2）Worker 离线判定重复

`src/views/worker/workerPresentation.ts:67` 与 `:81` 各定义一次 `['OFFLINE','DECOMMISSIONED'].includes(...)`。
建议提取模块级 `OFFLINE_WORKER_STATUSES`（`Set`）或复用 F2 修正后的中央判定函数；Set 更符合成员判断语义。

### F12（P3）时间常量与页大小存在重复

- 65 处 `setTimeout/setInterval`，`30_000`/`60_000` 在多个模块重复；部分已集中在 `layout-mobile/composables/refreshIntervals.ts`、`api/authCookieLock.ts`。
- `VirtualProTable.vue:124` 硬编码 `[50, 100, 200, 500]`，未复用 `DEFAULT_PAGE_SIZES`，且无注释说明业务例外。
建议仅对同语义的刷新/超时收敛到常量；虚拟表页大小若确为大表专用，补注释或专用常量，避免被误改为标准列表档位。

## 4. 规模与类型逃逸

### F13（P2）大文件接近维护性硬上限

- ≥1000 行：25 个生产文件；≥600 行：78 个。
- 最接近 1200 行硬上限：`WorkerManagement.vue` 1197、`useBatchDayReplay.ts` 1197、`JobDefinitionDetail.vue` 1190、`FileTemplateList.vue` 1185、`JobInstanceDetail.vue` 1172 等。
- 继续加功能会直接触发 `check:maintainability` 或迫使登记基线。建议按业务阶段拆分（如查询/筛选、结果投影、提交编排、展示子表），优先处理后续仍会迭代的页面与 composable。

### F14（P3）类型逃逸集中在数据形状断言

11 处 `as unknown as`，优先复核：
`MJobInstanceDetail.vue:415`（步骤数组）、`ConfigReleaseList.vue:940`（详情 Record）、`EventCatalog.vue:151`（表格行）、`WorkflowDesigner.vue:397/430`（节点/边 attrs）、`ApiKeyList.vue:396`（分页投影）。
建议为这些边界定义窄 view model 或类型守卫；`window` 扩展、Element Plus 实例访问等可保留。
4 处非空断言（`assetFreshnessPolicies.ts:23` 等）可用局部变量收窄替代；2 处 `@ts-ignore`（cronstrue 缺失类型）已有中文原因，属合法保留。

## 5. 合法保留 / 非问题

- `v-html` 3 处命中均为注释或 `safeHtml` 指令说明，无实际原生 `v-html` 使用。
- 无生产 `console.log/debug`；无组件内新建 axios；`localStorage` 直读集中在 store/API 层，`BatchDayWindow` 动态键使用 `storageKeys.batchDayCatchUpRecoveryPrefix` 前缀。
- 单档 `page-sizes` 用于嵌入式明细表，属有意收紧。
- 登录/顶栏语言切换的“中/EN”是语言自称，通常不翻译；如需严格统一可改用 locale 标签 key，但优先级低。
- `OpsExtraPanel.recentRunStatusColor` 使用图表 palette，与 tag 语义不同，属于图表展示层，不强行并入状态 tag 表。

## 6. 建议整改顺序

| 批次 | 内容 | 大致范围 | 验证 |
|---|---|---|---|
| 1 | F1 删除死类型；F2 补 Worker 状态；F3 四处 Map 注册表；F6 统一状态规则 | 约 10 个文件 | typecheck、受影响单测、`check:architecture`、状态表驱动测试 |
| 2 | F4 有限键色表；F5 DataState 判别联合；F7 tone 类型；F8 标题单源；F9 角色常量；F10 高频路径常量；F11 离线判定 | 跨页面小步改 | `preflight:changed`、i18n、相关页面单测 |
| 3 | F12 常量、F13 大文件拆分、F14 类型逃逸 | 按迭代计划 | 对应模块单测 + 可维护性门禁 |

以上为审查建议，未实施，也未创建分支或提交。整改前建议先确认 F1 是否有对外发布/文档引用，以及 F8 的 13 条 router 独有路径是否应纳入 `pageMeta`。

## 7. 覆盖边界

- 未逐行审阅 469 个测试文件的命名/结构规约；测试内 `any` 仅由 ESLint 报告 2 处 warning。
- Vue 模板只做关键字与复杂表达式扫描，未逐页做 UI/交互语义验收（属 `frontend-ui-ia-review` 范围）。
- 状态规则差异为静态映射对照，未在真实浏览器逐状态截图；如需发布级证据，应补真实后端/页面验收。
- 本报告不替代 `verify:local`、真实后端验收或发布前治理。

## 整改状态（2026-12-12）

- 已完成：F1（删除 11 个无消费方类型，`MenuItem` 因 `MenuGroup` 仍在使用保留）、F2、F3、F4、F5、F6、F8（移除 49 处重复路由标题）、F9、F11、F12、F14。
- 部分完成：F10 已为 `/ops/summary`、`/monitor/job-instances`、`/scheduler/snapshot` 建立常量并替换 33 个文件；模板内双引号路径仍保留，后续按页面收口。
- 待专项推进：F7 仍有 67 处内联 tone 联合；F13 仍有 `AiAssistantLauncher.vue`、`AiChat.vue`、`SystemStatusPage.vue` 三个超 1200 行文件，已登记基线与审批，需按组件边界拆分。
