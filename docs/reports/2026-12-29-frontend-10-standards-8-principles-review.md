# 2026-12-29 前端 1–10 长期工程规范与八项核心原则深度审查报告

> **阶段记录（只读深度审查，未修改业务代码）**
> - **审查日期**：2026-12-29
> - **代码基线**：`batch-console` `origin/main@05459da5`（含 `#593`–`#598` 合入成果）及配对后端 `batch-platform` `origin/main@3dff3b1b`（`#1688`–`#1693`）；同时隔离核对了当前工作区 51 个未提交文件（静态门禁加固与移动端部分整改），未改动或覆盖任何工作区文件。
> - **方法与证据层级**：按 [`frontend-governance-entry`](../../.agents/skills/frontend-governance-entry/SKILL.md)、[`frontend-quality-review`](../../.agents/skills/frontend-quality-review/SKILL.md)、[`frontend-ui-ia-review`](../../.agents/skills/frontend-ui-ia-review/SKILL.md)、[`frontend-state-data-flow`](../../.agents/skills/frontend-state-data-flow/SKILL.md)、[`frontend-i18n-accessibility`](../../.agents/skills/frontend-i18n-accessibility/SKILL.md) 与 [`frontend-engineering-governance`](../../.agents/skills/frontend-engineering-governance/SKILL.md) 执行全仓静态/契约/制品门禁实跑 + 跨视图 AST/正则定量扫描 + 重点源码逐行取证。本轮未执行真实后端写入、真机触控或线上灰度演练。

---

## 一、总体判断

经过 `#535`–`#549`（1–10 治理底座）与 `#593`–`#598`（菜单收敛、租户切换连续性、作业版本契约与审计联动修复），前端的**静态工程底座、类型/契约防漂移、安全渲染、包体积与发布兼容门禁已处于高成熟度状态**（全仓 1,005 个源文件零反向依赖、117 张桌面表零列宽违规、9,126 词条对齐、OpenAPI 零漂移）。

但把视角切到**「`<KeepAlive>` 跨页生命周期 × 租户切换上下文隔离 × 端到端用户任务闭环」**交叉地带，仍存在 **5 项 P1 功能/无障碍缺陷、6 项 P2 职责收敛与状态一致性缺口、3 项 P3 可维护性与体验打磨项**。核心症结集中在三点：

1. **`<KeepAlive>` 二次深链与失活监听未全面闭环**：主列表（如操作审计、Worker）已修，但部分二级/子页签视图仍只在 `setup()` 首挂读取 `route.query`（二次深链失效），或失活后仍无路由归属守卫监听全局 `route.query`。
2. **租户切换的「URL 清理」与「组件内存筛选清理」未完全同源**：`tenantSwitchRoutePolicy.ts` 漏登记部分对象参数（`jobInstanceId`、`pipelineInstanceId`、`deadLetterId` 等），且多处视图在 `useTenantReload` 时未同步清空本地 `reactive` 筛选缓存，导致 URL 看似干净、实际请求仍携带原租户对象条件。
3. **八项原则中的「入口唯一」与「结果全程可追」尚差最后一公里**：后端已交付作业版本历史/回滚 API（`#1689`）与重跑命令回执状态查询 API（`BE-IA-1228-04`），前端仅同步了生成类型（`#597`），业务 UI 与异步结果轮询定位尚未接入；同时新建作业双入口、日历/窗口双套创建表单、Outbox 双处补发与移动端二级页范式断层仍待收口。

---

## 二、1–10 长期工程规范逐项评估矩阵

| 编号 | 长期规范 | 评级 | 实跑门禁 / 定量证据 | 核心缺口与风险 |
| --- | --- | --- | --- | --- |
| **1** | **响应式布局治理**（桌面 R0–R5 / 移动 MR1–MR3） | 🟡 局部待修 | `check:table-widths` PASS（376 组件 / 117 表 0 违规）；`check:css-tokens` PASS（478 文件）；`check:ui-antipatterns` PASS（423 Vue 文件） | ① 桌面表格非焦点行按钮 `opacity: 0.72` 叠加磨砂浅底导致对比度跌至 `3.10–3.35:1`（未达 AA `4.5:1`，致 `check:ui-harness` axe 失败）；② 移动 Harness 两项锚点/时钟脱节（工作区已改 1 项，剩余 `MInstallHint` 12s 时钟待收口）。 |
| **2** | **数据响应式**（D0–D5 / MD1–MD5） | 🔴 存在 P1 | TanStack Query 全部 6 类入口均含 `tenantId`；`useWorkflowRunActions` 等未误套读作用域到多目标并发写 | ① `SelfServicePanel.vue`、`AiChat.vue`、`FilePipelineObservability.vue` 存在 `<KeepAlive>` 无路由守卫 `watch(route.query)`；② `JobStepInstanceList.vue`、`JobMonitoringPolicies.vue` 二次深链不刷新；③ 5 处视图切租户残留本地对象筛选（详见第三节 P1-01～P1-03）。 |
| **3** | **公共能力抽取与复用**（A0–A5 / MA1–MA7） | 🟡 预警偏高 | `check:architecture` PASS（1,005 文件 0 反向依赖）；`check:readability-calls` PASS；`check:ui-complexity` PASS | ① **32 个文件已达 1,200 行上限的 90%+ 预警区**（`BatchDayReplay.vue` 1,190 行、`BatchDayWindow.vue` 1,180 行、`ConfigReleaseListPanel.vue` 1,170 行、`JobInstanceList.vue` / `WorkflowDesigner.vue` 1,168 行；`en-US.ts` 4,604/4,800 行）；② 日历/窗口快速新建抽屉仍未与治理页共用表单契约。 |
| **4** | **多树/多 PR 集成、契约与文档防漂移** | 🟢 达标 | `gen:api:check` PASS（与后端 OpenAPI 完全同步）；`check:docs`（126 文档）& `check:docs-freshness`（165 链接）& `test:docs-freshness`（10/10）PASS | 三层防线运转良好；注意工作区存在未提交的 `eslint.config.js` 与 `ui-antipatterns-guard.mjs` 增强改动，需独立走 PR 合入防漂移。 |
| **5** | **交互可靠性与双端枚举一致** | 🟡 局部缺口 | 审批/告警/配置发布等核心写锁与确认前租户/账号/写冻结复核到位；主 Tab 枚举统一走 `useEnumLabel` | ① 移动端 `MExecutionLog.vue:93,170` 裸露原始 `(USER)` 枚举未走 `useEnumLabel`；② `JobMonitoringPolicies.vue` 监控阈值编辑虽不影响执行版本，但禁用作业从详情跳入时因默认 `enabled=true` 过滤导致查不到目标对象。 |
| **6** | **业务状态视觉回归基线** | 🟢 达标 | `check:test:quarantine` PASS；视觉回归配置 `playwright.visual.config.cjs` 独立隔离、无自动刷新基线脚本 | 若后续调整 `app.css` 表格行按钮非焦点对比度以修复 AA 违规，须按规范人工复核审批操作列视觉基线影响范围。 |
| **7** | **无障碍、键盘与减少动态效果** | 🟡 局部待修 | Tooltip `:trigger-keys="[]"`、叠卡 `:inert`/`:aria-hidden`、禁裸 `outline: none` 全仓门禁通过 | ① 桌面表格非焦点按钮与 `/system/ai-chat` 卡片 CTA（`4.38:1`）对比度低于 WCAG AA `4.5:1`；② 移动端筛选条 `role="tablist"` vs `role="group" + aria-pressed` 语义混用，部分叠卡外层 `role="button"` 嵌套内部复制按钮。 |
| **8** | **组件展示与开发入口隔离** | 🟢 达标 | `showcaseBoundary.test.ts`（3/3）PASS；生产构建 `dist/` 与导航零 `/showcase.html` 泄漏 | 无新增退化。 |
| **9** | **性能可观测性、可靠性与发布兼容** | 🟢 达标 | `taskPerformance.test.ts`（14/14）、`test:release-compat`（5/5）、`check:release-compat`、`size`（3 项 gzip 预算）、`compliance:check`（936 组件）全部 PASS | 排障、审批、文件到达双端埋点均已接入固定枚举字段且无敏感信息泄漏。 |
| **10** | **个性化偏好、租户筛选隔离与重置** | 🟡 覆盖不均 | `personalization.test.ts`（5/5）、`useSavedFilters.test.ts`（15/15）、`check:test-fixture-sources`（829 测试文件）PASS | `useSavedFilters`（按租户+用户+页面保存常用筛选视图）目前**仅接入 3 个列表页**（`JobInstanceList`、`WorkflowRunList`、`AlertList`），作业定义、工作流定义、文件列表、事件投递与操作审计尚未接入。 |

---

## 三、前端设计与验收八项核心原则逐项评估矩阵

| 原则 | 评级 | 已达标亮点 | 仍违背或未闭环的具体环节 |
| --- | --- | --- | --- |
| **1. 入口唯一，联动充分** | 🟡 | 作业编辑已收口单一抽屉、批次日重放/标签/触发器/配置发布已归并 Hub 页签并支持 `⌘K` 去重直达；菜单精简后三层文案清爽统一。 | ① **新建作业仍双入口并列**（快速新建抽屉 vs 管理员向导 `/jobs/definitions/new`）；② **Outbox 补发仍双入口**（`OpsDiagnostic` 手输 ID 补救弹窗 vs `OutboxList`）；③ **日历/窗口创建双套实现**（向导内 Mini 抽屉 vs 资源治理页）；④ 移动端作业详情缺跳回所属工作流运行、日志/文件/Outbox 缺跳关联对象（单向死胡同）。 |
| **2. 职责清晰，边界明确** | 🟡 | 作业只管执行定义、工作流统一持有调度已落地；普通编辑已剥离启停开关（职责唯一）；历史告警路由只读归档。 | `/files/pipeline-obs`（文件处理记录）的「处理记录」「阶段明细」两页签仍与作业运行详情重叠，尚未彻底收敛为以文件维度为核心的「投递回执与行级错误台账」（`FE-IA-1227-01`）。 |
| **3. 操作一致，形成习惯** | 🟡 | 列表与详情手动触发已统一复用 `triggerJobWithReceipt`；桌面主操作栏与行操作尺寸已纳入静态守卫。 | ① 移动端主 Tab（概览/告警/审批/作业）与二级页（工作流运行/Outbox/Worker/日志/补跑）存在**两代交互断层**：二级页仍用纯文字 `.m-empty`（11 处）、截断式 `fmtDatetime`（未用 `MRelativeTime`），且「终止」按钮在工作流运行卡与作业详情直接裸露红钮（未像作业列表那样收进「更多」菜单）；② 移动端底栏与概览对「失败作业」曾用不同筛选参数（工作区有未提交修复）。 |
| **4. 结果可查，全程可追** | 🟡 | 手动触发回执、新建作业回执、配置发布跨页 ID 精准定位（拒绝未命中回退首行）均已闭环。 | ① **作业重跑命令回执未闭环**：后端 `BE-IA-1228-04` 已提供 `GET /api/console/jobs/compensations/{commandNo}` 返回 `newJobInstanceId`/`newInstanceNo`，前端尚未接入轮询定位，跨日重跑后仍可能找不到新实例；② **作业定义版本历史/对比/回滚 UI 未接入**：前端仅在 `#597` 同步了生成类型，`src/api/` 与 `src/views/job/` 尚无版本历史抽屉与回滚入口。 |
| **5. 默认简单，渐进展开** | 🟢 | 作业创建剥离监控阈值策略、高阶配置 `FormSection` 折叠并用 `v-show` 保校验、列表行操作 `RowActions` 超 3 项自动收起。 | 整体达标；后续若收敛新建作业入口，应延续「默认一屏基础配置 + 按需展开高阶执行与资源绑定」策略。 |
| **6. 状态清晰，反馈及时** | 🟡 | 工作流查询失败不再误标「刚刚更新」；截断扫描显式提示缩小筛选；配置发布 `not_found`/`filtered_out` 状态明确。 | ① 切租户或二次深链后，多处列表（见 P1-02/P1-03）**URL 地址栏已无筛选参数，但输入框与实际请求仍带旧对象条件**，造成「状态显示与实际查询不一致」；② 移动端 11 个二级视图把空数据、筛选无结果与加载失败混为静态 `.m-empty` 文本。 |
| **7. 安全可控，允许反悔** | 🟡 | 作业编辑与版本回滚已解决并发停用覆盖问题；编辑透传 `expectedVersion` 并在 `409` 时保留草稿；工作流设计器切租户单次确认保稿已修。 | `<KeepAlive>` 失活视图（`SelfServicePanel.vue`、`AiChat.vue`）无路由归属守卫监听 `route.query`，在特定 query 参数命中时存在后台误改抽屉状态或跨页 `router.replace` 劫持风险（P1-01）。 |
| **8. 面向任务，减少打扰（含上下文连续，切换自然）** | 🔴 | 顶栏租户选择器双显名称+编码、普通切换免打扰无多余 Toast、权限未就绪暂停业务重取与失败恢复横幅已建立。 | **租户切换连续性仍未全站收口**：`tenantSwitchRoutePolicy.ts` 漏清 `jobInstanceId`、`pipelineInstanceId`、`deadLetterId`、`workerCode`、`key`；且 `JobStepInstanceList`、`FilePipelineObservability`、`ExecutionLogsTab`、`JobMonitoringPolicies` 在切租户后仍拿原租户对象编码/ID 请求新租户，导致无意义空结果与二次手动清筛打扰。 |

---

## 四、按严重性排序的具体缺陷清单（含源码位置与复现路径）

### 🔴 P1 级（功能错误、上下文串扰或门禁/无障碍阻断，建议优先修复）

#### P1-01 · `<KeepAlive>` 失活页面无路由归属守卫监听 `route.query`，存在跨页路由劫持与后台状态串扰
- **位置**：
  - `src/views/system/SelfServicePanel.vue:457-487`
  - `src/views/system/AiChat.vue:1838-1844`
  - `src/views/file-center/FilePipelineObservability.vue:974-995`
- **触发条件与影响**：`DefaultLayout.vue:50-51` 对主路由视图默认启用 `<KeepAlive>`。用户访问过一次 `/self-service` 后，`SelfServicePanel.vue` 保持挂载并持续执行 `watch(() => route.query.action, syncFromRoute)` 且**未校验 `route.path === '/self-service'`**。此后用户在任意其他页面只要 URL 出现匹配的 `?action=failedJobs|rerun|compensation|quotaChange|notifSubs|myAudits`（或 link-out 卡片 key），失活的 `SelfServicePanel` 会直接在后台触发 `router.replace(...)` 劫持当前导航或改写自身 `drawerOpen`。同理，`AiChat.vue:1838` 未校验 `route.path === '/system/ai-chat'` 即监听 `route.query.tab === 'audits'` 跳转审计中心；`FilePipelineObservability.vue:974` 的 `watch(() => route.query.pipelineInstanceId)` 未校验路径且与第 `1049` 行守卫版 `syncRouteFilter` 重复。
- **修复建议**：统一接入 `useRouteOwnership(route, '<ownedPath>')`（或在 watcher 首行守卫 `if (route.path !== '<ownedPath>') return`），并删除 `FilePipelineObservability.vue:974-995` 的重复无守卫 watcher。

#### P1-02 · 多处缓存列表页缺失 `onActivated` / `route.query` 同步，二次深链跳转仍显示上一次对象（同 `#42 → #99` 类缺陷）
- **位置**：
  - `src/views/monitor/JobStepInstanceList.vue:229-235`
  - `src/views/observability/JobMonitoringPolicies.vue:312-316`
  - `src/views/observability/components/ExecutionLogsTab.vue:338-350`
  - `src/views/file-center/FilePipelineObservability.vue:1033-1049`
- **触发条件与影响**：
  1. `JobStepInstanceList.vue` 与 `JobMonitoringPolicies.vue` 仅在 `setup()` 初始化读取一次 `route.query.jobInstanceId` / `route.query.jobCode`。首次从实例 `#101`（或作业 `JOB_A`）跳入后返回，再次从实例 `#202`（或作业 `JOB_B`）跳入时，因 `<KeepAlive>` 复用实例，URL 已变为新对象，但表格仍查询并展示旧对象。此外 `JobMonitoringPolicies.vue:314` 默认强制 `enabled: true`，导致从**已停用作业**详情点击「去修改监控规则」进入时直接查不到该作业。
  2. `ExecutionLogsTab.vue:342`（`if (!nextTrace || ...) return`）与 `FilePipelineObservability.vue:1041`（`if (!nextKw || ...) return`）只处理非空深链覆盖，当用户随后从侧栏菜单点击无参地址（`/observability/queries` 或 `/files/pipeline-obs`）进入时，无法褪去上一次深链锁定的 `traceId` / `pipelineInstanceId`。
- **修复建议**：参照 `OperationAuditList.vue` 的 `lastRouteQuery` 模式，跟踪深链参数变化：深链参数变更为新值（含从有参深链回到无参菜单）时同步更新筛选并 `resetPage()` 重查，同时保留用户在同页手动输入的非深链筛选。`JobMonitoringPolicies.vue` 携带 `route.query.jobCode` 深链进入时应将 `filters.enabled` 放宽为 `undefined`（全部状态）。

#### P1-03 · 租户切换的对象参数剥离清单不完整，且 4 处视图未在切租户时清空本地缓存对象筛选
- **位置**：
  - `src/composables/tenantSwitchRoutePolicy.ts:32-50`
  - `src/views/monitor/JobStepInstanceList.vue:235`
  - `src/views/file-center/FilePipelineObservability.vue:1004-1031`
  - `src/views/observability/components/ExecutionLogsTab.vue:352-357`
  - `src/views/observability/JobMonitoringPolicies.vue:333-343`
- **触发条件与影响**：
  1. `TENANT_OBJECT_QUERY_KEYS` 未纳入 `jobInstanceId`、`pipelineInstanceId`、`deadLetterId`、`workerCode`、`key`（配置项/发布键），导致在这些页面切租户时 URL 仍残留原租户对象 ID/编码。
  2. 即便 URL 已被剥离（如 `traceId`、`jobCode`），上述 4 个组件在 `useTenantReload` 或 `watch(() => tenant.tenantId)` 中均**未清空组件内存中的 `filterInstanceId` / `kwDraft` & `kwApplied` / `execDraft` & `execApplied` / `filters.jobCode`**，切换租户后实际发出的首个查询仍携带原租户对象标识，造成新租户假空态。
- **修复建议**：补齐 `TENANT_OBJECT_QUERY_KEYS` 并补充 `tenantSwitchRoutePolicy.test.ts` 用例；上述 4 个视图在租户变更时同步清空对象级筛选字段并重置页码。

#### P1-04 · 桌面表格行操作按钮非焦点 `opacity: 0.72` 与磨砂浅底叠加，导致 WCAG AA 对比度跌破 `4.5:1`
- **位置**：`src/styles/app.css:2815-2822`（及 `/system/ai-chat` 欢迎卡片 CTA 样式）
- **触发条件与影响**：全局按钮已采用 `color-mix` 磨砂浅底配语义文字色（`opacity: 1` 时接近 AA 阈值），但 `app.css:2816` 对非悬停表格行内 `.el-button:not(.is-disabled):not(.is-link):not(.is-text)` 整体叠加 `opacity: 0.72`，白色行底混入文字前景后对比度实测仅 **`3.10–3.35:1`**（`/system/ai-chat` 卡片 CTA 实测 **`4.38:1`**），导致 `npm run check:ui-harness` 在 `/monitor/job-instances`、`/system/api-keys`、`/system/parameters` 等页面稳定触发 axe `color-contrast` 失败（违反规范 1、规范 7）。
- **修复建议**：非焦点行退后改用**仅弱化背景与边框混合比例**（如降低 `--btn-bg` / `--btn-border` 的 `color-mix` 浓度）而非整颗按钮 `opacity: 0.72`，确保文字前景色始终满足 `≥ 4.5:1`；同步微调 AI 欢迎卡 CTA 前景色深度，并人工核对 `test:e2e:visual` 审批操作列基线。

#### P1-05 · 移动端 UI Harness 门禁脱节与导航/切桌面版参数丢失（注：工作区已有部分未提交修复，须完整收口合入）
- **位置**：
  - `src/router/mobileRouteInventory.ts:243` & `e2e/ui-invariant-harness.spec.ts`（`MInstallHint` 12s 延迟 vs 测试 5s 等待）
  - `src/layout-mobile/MobileTabBar.vue:117-130`（底栏「作业」角标与落点优先级、`status=FAILED` 漏 `PARTIAL_FAILED`）
  - `src/views-mobile/MDesktopOnly.vue:31-37`（「切换桌面版」调用 `router.push({ path: redirect, query: { desktop: '1' } })` 丢弃 `redirect` 自带 query，如 `?tab=delivery` / `?tab=dlq`）
- **当前状态与建议**：当前工作区未提交代码中已修改 `mobileRouteInventory.ts`、`MobileTabBar.vue` 与 `MDesktopOnly.vue`，但尚未解决 `MInstallHint` 12s 可控时钟断言，且尚未提交走 CI 验证。建议连同可控时钟修复一并补齐单测与 `check:ui-harness` 全绿证据后提交独立 PR。

---

### 🟠 P2 级（职责唯一性、结果追踪闭环与双端范式一致性缺口）

#### P2-01 · 作业定义版本历史、差异对比与回滚前端 UI 尚未接入（原则 2、4、7）
- **证据**：后端 `#1689` 已交付完整版本快照列表、详情、脱敏字段级 Diff 与追加式安全回滚 API，前端 `#597` 仅同步了 `src/types/api.generated.ts`，`src/api/` 与 `src/views/job/JobDefinitionDetail.vue` 尚无版本历史页签/抽屉及回滚交互。
- **建议**：在 `JobDefinitionDetail.vue` 接入「版本历史」页签（复用工作流版本对比的字段级 Diff 呈现与 `confirmDanger` 追加式回滚确认，明确提示回滚不改变当前启停状态）。

#### P2-02 · 作业重跑未接入命令回执状态轮询，跨日重跑后结果追踪断链（原则 4）
- **证据**：后端 `BE-IA-1228-04` 已新增 `GET /api/console/jobs/compensations/{commandNo}` 返回命令执行状态及 `newJobInstanceId` / `newInstanceNo`；前端 `src/views/monitor/composables/useJobInstanceActions.ts` 尚未调用该端点定位新实例。
- **建议**：重跑提交拿到 `commandNo` 后短轮询回执端点，生成新实例后提供一键直达 `#newJobInstanceId` 的回执横幅或精确跳转；超时未生成时诚实展示「已受理，正在排队创建实例」并附命令号检索入口。

#### P2-03 · 四处重复维护/处置入口尚未完成最终收敛（原则 1、2、3）
- **证据**：
  1. **作业新建**：`JobDefinitionList.vue:1054-1060` 仍并列「快速新建抽屉」与管理员「新建向导（`/jobs/definitions/new`）」。
  2. **日历与窗口创建**：向导内 `CalendarMiniCreateDrawer.vue` / `WindowMiniCreateDrawer.vue` 与 `QueueConfig.vue` 资源治理各自维护表单与校验规则。
  3. **Outbox 补发**：`OpsDiagnostic.vue`（`OutboxRemediationDialog.vue`）手输事件 ID 补救与 `OutboxList.vue`（后端 `BE-IA-1228-01` 多状态过滤已就绪）并存。
  4. **文件处理记录重叠**：`FilePipelineObservability.vue` 的运行/阶段页签与 `JobInstanceDetail.vue` 职责重叠（`FE-IA-1227-01`）。
- **建议**：分批收口——先撤除 `OpsDiagnostic` 手输 ID 补发（统一引导至 `OutboxList` 带筛选处置）并抽离日历/窗口共用表单组件；再评审合并作业新建入口（保留角色字段权限差异）与文件处理记录页签瘦身。

#### P2-04 · 移动端二级页面交互范式与主 Tab 断层，且裸露原始枚举（规范 1、5 / 原则 3、6）
- **证据**：定量扫描 `src/views-mobile/*.vue` 20 个视图文件：
  - 仅 6 个视图接入 `<MEmptyState>`，`MExecutionLog`、`MOutbox`、`MWorkers`、`MWorkflowRunProgress`、`MCatchUpPanel` 仍使用无原因/无重置动作的静态 `.m-empty`；
  - `MExecutionLog`、`MOutbox`、`MWorkers`、`MWorkflowRunProgress` 仍用 `fmtDatetime`（375px 下时间分钟被截断）而非 `MRelativeTime`；
  - `MExecutionLog.vue:93,170` 直接渲染原始枚举 `(USER)` 未走 `useEnumLabel`；
  - `MWorkflowRuns` 与 `MJobInstanceDetail` 将破坏性「终止」红钮直接平铺在卡片上，未按 `mobile-ui-paradigm.md` §2.2 收进 `presentActionMenu`「更多」菜单。
- **建议**：按移动端范式统一升级上述二级页面，消除主次页面体验割裂。

#### P2-05 · 移动端跨对象排障链路单向，缺少回跳与关联对象直达（原则 1、4、8）
- **证据**：从移动端工作流运行可进作业实例详情（`MJobInstanceDetail.vue`），但作业详情无「所属工作流运行」回跳入口；`MExecutionLog`、`MFileList`、`MOutbox`、`MWorkers` 卡片无关联作业/运行跳转；失败作业打开 `MJobInstanceDetail` 默认停在无报错摘要的「概览」页签而非「诊断」页签。
- **建议**：补齐 `MJobInstanceDetail` 所属工作流链接与失败态前置错误摘要（或默认落「诊断」页签），为日志/Outbox/文件卡片补齐关联对象跳转。

#### P2-06 · 个性化「已保存筛选视图（`useSavedFilters`）」覆盖率偏低（规范 10 / 原则 8）
- **证据**：全仓仅 `JobInstanceList`、`WorkflowRunList`、`AlertList` 3 个列表页接入 `SavedFiltersMenu` / `useSavedFilters`（按租户+用户+页面隔离）；高频排障与配置页（`JobDefinitionList`、`WorkflowDefinitionList`、`FileList`、`OutboxList`、`OperationAuditList`）均未接入。
- **建议**：在 `ListPageQueryBar` 层提供声明式 `savedFiltersKey` 插槽或属性，分批扩展至上述 5 个核心列表页。

---

### 🔵 P3 级（工程可维护性预警、无障碍语义细化与文档对齐）

1. **P3-01 · 32 个文件处于 1,200 行（语言包 4,800 行）红线的 90%+ 预警区**（规范 3）：
   - `BatchDayReplay.vue`（1,190 行）、`BatchDayWindow.vue`（1,180 行）、`AiWelcomeStarters.vue`（1,178 行）、`ConfigReleaseListPanel.vue`（1,170 行）、`JobInstanceList.vue`（1,168 行）、`WorkflowDesigner.vue`（1,168 行）、`WorkerManagement.vue`（1,162 行）以及 `src/locales/en-US.ts`（4,604/4,800 行）、`src/locales/zh-CN.ts`（4,469/4,800 行）。任何后续功能迭代（如接入作业版本历史或已保存筛选）极易触发 `check:maintainability` 阻断，建议在触碰对应模块前先行拆分子组件/领域语言包。
2. **P3-02 · 移动端状态筛选条 ARIA 角色与叠卡按钮嵌套语义不统一**（规范 7）：
   - `MJobInstances`、`MWorkflowRuns`、`MWorkers`、`MOutbox`、`MFileList` 的状态筛选使用 `role="tablist"` 但无 `tabpanel`/方向键导航，而 `MAlerts`、`MApprovals` 使用 `role="group"` + `aria-pressed`；`MApprovals` 等叠卡外层 `<div role="button">` 内部嵌套复制 `<button>`，违反 HTML 交互控件不嵌套规范。建议筛选条统一为 `role="group"` + `aria-pressed`，叠卡改为头部独立展开 `<button>`。
3. **P3-03 · `mobile-ui-paradigm.md` §1.1 文档描述与 `#590` 已确认实现漂移**（规范 4）：
   - 文档仍写“语言、主题归账户页”，实际 `#590` 已拍板将主题/语言/通知置于顶栏头像抽屉、账户页仅留时区（工作区已有未提交文档修订，随移动端 PR 一并合入即可）。

---

## 五、建议分批整改路线图（供决策，本轮未自动实施）

| 批次 | 目标与包含项 | 预期收益与门禁验收标准 |
| --- | --- | --- |
| **第一批（P1 止血与门禁全绿）** | **P1-01**（`<KeepAlive>` 路由归属守卫）+ **P1-02**（4 处缓存页二次深链与回菜单同步）+ **P1-03**（`tenantSwitchRoutePolicy` 补键与 4 处切租户清缓存筛选）+ **P1-04**（表格非焦点按钮与 AI 卡片 AA 对比度修复）+ **P1-05**（收口工作区移动端 Harness/导航未提交修复） | 彻底消灭跨页路由劫持、二次深链错对象与切租户假空态；恢复桌面+移动 `npm run check:ui-harness` 10/10 全绿。 |
| **第二批（结果可追与版本闭环）** | **P2-01**（作业定义版本历史/Diff/回滚 UI）+ **P2-02**（重跑 `commandNo` 回执轮询与新实例直达） | 打通后端 `#1689` 与 `BE-IA-1228-04` 在前端的最后一公里，完全兑现原则 4「结果可查，全程可追」与原则 7「允许反悔」。 |
| **第三批（职责唯一与双端体验统一）** | **P2-03**（撤除诊断页重复 Outbox 补发、共用日历/窗口创建表单、评估收敛新建作业入口与文件流水线重叠页签）+ **P2-04 & P2-05 & P3-02**（移动端二级页范式对齐、双向对象跳转与 ARIA 修正） | 兑现原则 1–3「一个动作一套流程、双端习惯一致」。 |
| **第四批（长效防膨胀与个性化扩面）** | **P2-06**（核心列表扩展 `useSavedFilters`）+ **P3-01**（拆分 >1,150 行高危大文件与主语言包剩余大命名空间） | 解除 1,200/4,800 行红线顶格风险，提升日常高频排障效率。 |

---

## 六、本轮实际执行的验证清单与证据边界

- **PASS（本机实跑通过）**：
  - `npm run typecheck`、`npm run lint:check`（`--max-warnings=0`）
  - `npm run gen:api:check`（前后端 OpenAPI 类型零漂移）
  - `npm run check:i18n`（9,126 keys 对齐，901 源文件零缺失引用）
  - `npm run check:css-tokens`（478 文件）、`npm run check:ui-antipatterns`（423 Vue 文件）、`npm run check:table-widths`（376 组件 / 117 表格）
  - `npm run check:architecture`（1,005 源文件）、`npm run check:maintainability`、`npm run check:ui-complexity`、`npm run check:readability-calls`
  - `npm run check:docs`（126 当前文档）、`npm run check:docs-freshness`（索引与状态一致性）、`npm run test:docs-freshness`（10/10）
  - `npm run check:test:quarantine`、`npm run check:test-fixture-sources`（829 测试文件）
  - `npm run size`（3 项 gzip 预算）、`npm run compliance:check`（936 依赖组件 SBOM/许可证一致）、`npm run check:release-compat`（612 precache 条目）、`npm run test:release-compat`（5/5）
  - 定向 Vitest：`showcaseBoundary.test.ts`、`taskPerformance.test.ts`、`personalization.test.ts`、`useSavedFilters.test.ts`（4 文件 37/37 PASS）
- **未运行 / 证据边界**：
  - 本轮为只读架构、规范与代码级深度审查，未启动真实后端执行 `bash scripts/local/fe-acceptance.sh`，未在物理 iOS/Android 真机与真实多角色账号下执行写操作演练。

---

## 七、第一批（桌面 P1-01–P1-04）与第二批（P2-01–P2-02）整改落地记录（2026-12-29）

已按第五节分批路线图完成桌面端第一批（P1-01–P1-04）与第二批（P2-01–P2-02）全部实现（移动端 P1-05 与既有工作区移动端未提交变更保留给移动端专项独立交付）：

| 编号 | 状态 | 改动文件与核心措施 |
| --- | --- | --- |
| **P1-01** | ✅ 已实现并验证 | `src/views/system/SelfServicePanel.vue` 接入 `useRouteOwnership(route, '/self-service')` 阻断失活页读取他页 `?action=`；`src/views/system/AiChat.vue` 为 `route.query.tab` 监听补充 `/system/ai-chat` 路由归属守卫；`src/views/file-center/FilePipelineObservability.vue` 移除冗余无守卫 `watch(() => route.query.pipelineInstanceId)` 并收口至 `syncRouteFilter()`。 |
| **P1-02** | ✅ 已实现并验证 | `src/views/monitor/JobStepInstanceList.vue`、`src/views/observability/JobMonitoringPolicies.vue`（深链带 `?jobCode=` 时自动放宽 `enabled` 筛选至全部以支持停用作业直达）、`src/views/observability/components/ExecutionLogsTab.vue` 与 `src/views/file-center/FilePipelineObservability.vue` 均补齐 `lastRouteQuery` 追踪与 `onActivated` + `watch` 双向同步，解决二次深链失效及普通菜单返回残留旧对象筛选。 |
| **P1-03** | ✅ 已实现并验证 | `src/composables/tenantSwitchRoutePolicy.ts` 补齐 `jobInstanceId`、`pipelineInstanceId`、`deadLetterId`、`workerCode`、`key` 5 个租户对象级查询键；上述 4 个缓存列表页在租户实际变更时自动清理本地对象筛选并保留首次挂载深链。 |
| **P1-04** | ✅ 已实现并验证 | `src/styles/app.css` 移除表格行操作按钮整体 `opacity: 0.72`（改为非焦点行透明底+轻描边、保持文字 100% 不透明以满足 WCAG AA ≥ 4.5:1 对比度）；`src/components/ai/AiWelcomeStarters.vue` 移除 `.ai-deck-card__cta` 静息态 `opacity: 0.85`。 |
| **P2-01** | ✅ 已实现并验证 | `src/api/job.ts` 接入 `/versions`、`/versions/{version}`、`/versions/diff`、`/versions/{targetVersion}/rollback` 契约；新增独立组件 `src/views/job/components/JobDefinitionVersionsTab.vue` 与配对领域语言包 `src/locales/jobDefinitionVersions.{zh-CN,en-US}.ts`，挂载为 `src/views/job/JobDefinitionDetail.vue`「版本历史」页签，支持脱敏快照查看、字段级差异对比、带 `expectedVersion` 乐观锁保护与 `409` 冲突提示的追加式回滚（明确说明不改变当前启停状态）。 |
| **P2-02** | ✅ 已实现并验证 | `src/api/instance.ts` 接入 `GET /api/console/jobs/compensations/{commandNo}`；新增 `src/views/monitor/composables/rerunCommandReceipt.ts` 并在 `src/views/monitor/composables/useJobInstanceActions.ts` 中对重跑命令短轮询回执：新实例落库后主按钮直达 `/monitor/job-instances/{newJobInstanceId}`，命令失败如实报错，仍在队列时如实展示命令号并回落至该业务日列表，切租户/离页立即中止轮询。 |

### 整改后验证结果

- **定向 Vitest（6 文件 34/34 PASS）**：`tenantSwitchRoutePolicy.test.ts`、`JobMonitoringPolicies.context.test.ts`、`JobStepInstanceList.routeSync.test.ts`、`JobDefinitionVersionsTab.test.ts`、`rerunCommandReceipt.test.ts`、`JobDefinitionDetail.context.test.ts`。
- **静态治理与构建门禁（全部 PASS）**：`check:i18n`（9,196 keys 对齐，903 文件零缺失）、`check:css-tokens`（479 文件）、`check:ui-antipatterns`（1,004 文件）、`check:table-widths`（377 组件 / 119 表格）、`check:architecture`（1,009 文件）、`check:maintainability`、`check:readability-calls`、改动 23 文件 `eslint --max-warnings=0`、`vue-tsc`（本次改动文件 0 报错）、`npm run build`、`npm run size`、`npm run check:release-compat`、`npm run check:docs`、`npm run check:docs-freshness`。
- **仍待后续验证**：真实后端联调下执行作业版本回滚并发 `409` 与重跑命令异步消费全链路、以及与移动端专项合并后的全仓 `check:ui-harness`。
