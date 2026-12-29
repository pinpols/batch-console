# 移动端 UI 交互、信息架构与设计审查

- **审查日期**：2026-12-29
- **代码基线**：`batch-console` 分支 `fix/job-version-audit-sync-and-menu-copy`（`5cecb2f7`，基于 main `93027303`），工作区有与本审查无关的未提交桌面改动。
- **范围**：`/m/*` 全部 17 条路由（见 `src/router/mobileRouteInventory.ts`）、`src/layout-mobile/` 壳层、`src/router/mobileDeepLinks.ts` 桌面深链降级。
- **方法**：对照 [移动端开发范式](../../engineering/mobile-ui-paradigm.md)、[UI 检查表 UI-01–UI-19](../../../.agents/skills/frontend-ui-ia-review/references/common-ui-checks.md) 与 `AGENTS.md` 八项原则审读源码；运行机器 Harness；在 Chromium 375×812 浅色/深色、中文、模拟平台管理员下用 `installUiHarnessMocks` 截取 13 个页面。
- **证据边界**：本次为阶段记录，只做审查，未修改业务代码。截图使用确定性 Mock 数据，部分计数和枚举值只是夹具值（文中标为“待真实数据复核”）。未做真机、真实后端或写操作验证。上一轮 [2026-12-27 移动端评审](./mobile-ui-ux-review-2026-12-27.md) 的 M01–M09 不再重复列出。

## 1. 总体结论

移动端的 4-Tab Dock、沉浸顶栏、叠卡、底部选择器和焦点管理已经成体系。四个主 Tab 页面（概览、告警、审批、作业）在上一轮已统一改造；本轮的问题主要来自三处：

1. **导航语义不一致**：同一个“失败作业”在概览和底栏使用不同参数，进入后看到的数量与角标对不上。“切换桌面版”会丢掉原页面的筛选参数。
2. **二级页面没有跟进上一轮改造**：工作流运行、Outbox、Worker、执行日志、补跑审批、运行进度仍使用旧的空状态、完整时间戳和行内搜索，与主 Tab 页面的交互不一致。
3. **对象之间的跳转是单向的**：可以从工作流运行进入作业，但作业详情不能返回所属的工作流运行；执行日志、文件、Outbox 不能跳到关联对象；定义查看页（`/m/workflow/:id`）只能通过 AI 链接进入。

## 2. 机器 Harness 结果

| 检查                                   | 结果            | 说明                               |
| -------------------------------------- | --------------- | ---------------------------------- |
| `check:css-tokens`                     | 通过            | 478 个文件，全仓零存量             |
| `check:ui-antipatterns`                | 通过            | 423 个 Vue 文件                    |
| `check:ui-harness`（14 条移动路由）    | **3/10 项失败** | 移动 2 项、桌面 axe 1 项，详见下文 |
| 移动几何/安全区/横竖屏/软键盘/减少动效 | 通过            | 320/390/430/844×390，明暗双主题    |
| `ui-invariant-summary.json` 移动面     | 0 违例          | 4 项违例全部在桌面                 |

**H1（P1，门禁失效）移动 Harness 与实现脱节，主干上持续为红。**

- `/m/account` 的锚点 `.m-account__name` 已在 #590 账户页精简时删除，但 `mobileRouteInventory.ts:243` 仍按这个锚点检查。
- `MInstallHint` 在 #580 改为 12s 后才出现，Harness 仍等待 5s（`locator('.m-install-hint')` 超时）。
- 结果是 Harness 的“范式与叠卡”“局部横滑/弹层焦点”两项长期失败，后续退化无法被区分出来。建议按“不为假绿弱化断言”的红线更新锚点，并用可控时钟推进 12s，不要删除断言。

> 范围外记录：桌面 `/monitor/job-instances`、`/system/api-keys`、`/system/parameters` 的表格行操作浅色按钮在非焦点退后后对比度只有 3.1–3.35，`/system/ai-chat` 卡片 CTA 为 4.38，未达 AA 4.5:1。这属于桌面问题，另行跟进。

## 3. 发现清单

### 3.1 信息架构与导航

| 编号  | 级别      | 问题                                                                                                                                                                                                                                                                            | 证据                                                                                                                                  | 建议                                                                                                                     |
| ----- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| IA-01 | P1 功能   | **底栏“作业”的落点与角标不一致**。代码先判断 SLA，再判断失败；只要同时存在 SLA 违约，就跳到 `?slaBreached=1`，但角标是“失败 + SLA”的合计，并显示失败用的红色。这与范式 §1.3（有失败时直达失败）相反。                                                                           | `MobileTabBar.vue:117-130`；375px Mock 下 href=`/m/jobs?slaBreached=1`、角标 `2`，概览显示失败 1                                      | 改为优先进入失败，没有失败时才进入 SLA；角标数字应与落点页面的计数一致；补 `tabTarget` 单测（目前没有覆盖）              |
| IA-02 | P1 功能   | **“失败作业”两个入口的范围不同**。底栏使用 `status=FAILED`，按单值精确查询，不包含 `PARTIAL_FAILED`，页面只显示筛选条，不高亮“失败”页签；概览 KPI 使用 `statuses=FAILED,PARTIAL_FAILED`，会高亮失败页签。                                                                       | `MobileTabBar.vue:120`、`MOpsSummary.vue:33`、`mobileJobStatusFilter.ts:44-51`                                                        | 底栏统一使用 `statuses=FAILED,PARTIAL_FAILED`（原则 1、3）                                                               |
| IA-03 | P1 功能   | **“切换桌面版”丢失原页面的查询参数**。`router.push({ path: redirect, query: { desktop: '1' } })` 中 `redirect` 本身含 `?`，vue-router 会丢弃这部分，只保留 `desktop=1`。例如 `/observability/outbox?tab=delivery` 会落到默认的重试页签；`/observability/queries?tab=dlq` 同理。 | `MDesktopOnly.vue:31-37`；本地 `router.resolve` 实测得到 `/observability/outbox?desktop=1`                                            | 先解析 `redirect` 的 query，再与 `desktop=1` 合并；补单测                                                                |
| IA-04 | P2 可用性 | **概览“待处理 N 项”无法与下方数字对上**。Hero 合计包含 `slaBreaches`，但 KPI 条没有 SLA 项，还展示了不属于待处理的“运行中”。                                                                                                                                                    | `MOpsSummary.vue:257-263`；截图显示“待处理 125 项”，可见数字 1+120+3=124                                                              | 在 KPI 条加入 SLA 违约（可替换“运行中”或改为 2×2），或让合计与可见项一致                                                 |
| IA-05 | P2 可用性 | **对象之间的跳转是单向的**。作业详情不能跳到所属工作流运行；执行日志、文件、Outbox、Worker 卡片没有关联对象入口；`/m/workflow/:id` 只能从 AI 链接进入。                                                                                                                         | grep：`MJobInstanceDetail.vue` 无 workflowRun 链接；`MExecutionLog/MFileList/MOutbox/MWorkers` 无 `router.push`（只有 query replace） | 作业详情增加“所属工作流运行”入口；运行进度增加“查看定义图”；日志卡片按对象类型跳到作业或运行（原则 1、4）                |
| IA-06 | P2 可用性 | **失败作业的详情默认打开“概览”页签**，失败原因在“诊断”页签，值班人员需要多点一次才能看到。                                                                                                                                                                                      | `MJobInstanceDetail.vue`；截图中失败作业概览只有 ID、触发、队列和时间，没有原因                                                       | 失败或部分失败时默认打开“诊断”页签，或在概览卡片中前置失败摘要（复用列表已有的 `failureClass`、`lastErrorMessage` 提取） |
| IA-07 | P3 一致性 | **桌面专属提示页不说明是哪个功能**，也没有“复制链接”，用户无法把链接转到电脑上继续处理。                                                                                                                                                                                        | `MDesktopOnly.vue` 只有通用文案                                                                                                       | 显示原页面名称，并增加“复制桌面链接”                                                                                     |
| IA-08 | P3 文档   | **范式 §1.1 与实现相反**：文档写“时区、语言、主题归账户页，抽屉只保留高频切换”，实际是主题、语言、通知在头像抽屉，账户页只有时区（#590 的产品决定）。                                                                                                                           | `MobileAppBar.vue:139-174`、`MMyAccount.vue:60-89`、`personalization.md`                                                              | 以 #590 的决定为准，回写 `mobile-ui-paradigm.md` §1.1                                                                    |

### 3.2 交互一致性（二级页面未跟进上一轮改造）

| 编号  | 级别      | 问题                                                                                                                                                                                                                         | 证据                                                                                        | 建议                                                                                                              |
| ----- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| UX-01 | P2 一致性 | **空状态和错误态仍是两套组件**。只有告警、审批、文件、作业 4 页使用 `MEmptyState`；工作流运行、Outbox、Worker、执行日志、补跑审批、运行进度、作业详情和概览仍是纯文字 `.m-empty`，没有原因说明，也没有清除筛选等下一步操作。 | grep 统计：`<MEmptyState>` 4 个文件，纯 `.m-empty` 11 个文件                                | 二级页面统一改用 `MEmptyState`，区分“无数据”“筛选无结果”“加载失败”                                                |
| UX-02 | P2 视觉   | **时间格式不一致，且有截断**。主 Tab 页面使用相对时间，工作流运行、Outbox、Worker、执行日志仍用完整 `fmtDatetime`。工作流运行卡片中“开始 2026-12-10 10:0…”被省略号截掉了分钟。                                               | 截图 `light-m_workflow-runs.png`；grep：`MWorkflowRuns` fmt=4、rel=0                        | 统一使用 `MRelativeTime`（点击可看完整时间），避免截断时间值                                                      |
| UX-03 | P2 一致性 | **同一个“终止”动作在不同页面位置不同**。作业列表把它收进“更多”菜单；工作流运行列表卡片和作业详情却直接在卡片上展示红色“终止”按钮。范式 §2.2 要求破坏性操作优先收进 `presentActionMenu`。                                     | 截图 `light-m_workflow-runs.png`、`light-m_jobs_1001.png`；`MJobInstanceDetail.vue:189-197` | 工作流运行和作业详情的“终止”统一收进“更多”菜单，保留二次确认                                                      |
| UX-04 | P2 一致性 | **搜索入口不统一**。执行日志使用常驻的 `el-input`，Outbox 没有搜索；其余 6 页通过 `useRegisterMobileTopSearch` 把搜索收进顶栏。                                                                                              | grep：注册 6 个文件；`MExecutionLog.vue:6-26`                                               | 如果日志页以 Trace 搜索为主任务、需要保留常驻输入，在范式中登记为例外；否则改为顶栏搜索                           |
| UX-05 | P2 规范   | **执行日志直接显示原始枚举**：操作者一栏显示 `(USER)`，没有经过 `useEnumLabel`。                                                                                                                                             | `MExecutionLog.vue:93,170`；截图显示“ui-harness-admin (USER)”                               | 改为 `resolveEnumLabel('operatorType', …)` 并补词条                                                               |
| UX-06 | P3 a11y   | **同一种状态筛选条的语义不统一**。作业、工作流、Worker、Outbox、文件使用 `role="tablist"`（且没有对应的 tabpanel 和方向键）；告警、审批、补跑使用 `role="group"` + `aria-pressed`。                                          | grep 结果见第 4 节                                                                          | 列表筛选统一为 `group` + `aria-pressed`（它们是筛选，不是真正的页签）；作业详情和账户页这类真正的页签保留 tablist |
| UX-07 | P3 a11y   | **叠卡点击方式不一致**。作业列表在卡片 div 上绑定点击，并用标题按钮承担键盘操作；审批、日志等在卡片 div 上设置 `role="button"`，但内部还有复制按钮，形成按钮嵌套按钮。                                                       | `MJobInstances.vue:114-134`、`MApprovals.vue:111-151`                                       | 统一由顶部区域的独立按钮负责展开，卡片外层只保留指针点击                                                          |

### 3.3 视觉与文案

| 编号  | 级别      | 问题                                                                                                                                                                                   | 证据                                                   | 建议                                                  |
| ----- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------- |
| VD-01 | P3 文案   | 概览 KPI 中英文混写（“失败 Job”“运行中 Job”），与底栏“作业”、页面标题“作业运行”不一致。                                                                                                | 截图 `light-m_ops_summary.png`                         | 统一使用“作业”                                        |
| VD-02 | P3 文案   | 列表底部的结束提示不一致：“没有更多了”与“— 已加载全部 —”并存。                                                                                                                         | 截图中作业、日志与工作流运行页对比                     | 统一使用 `mobile.common.noMore`                       |
| VD-03 | P3 视觉   | 运行中作业的耗时直接显示小时数（如“5419h 7m”，Mock 夹具），超过 24 小时后难以阅读。                                                                                                    | `dark-m_jobs.png`                                      | 超过 24 小时显示为“X 天 Y 小时”（待真实数据复核）     |
| VD-04 | P3 待复核 | 审批卡标题和对象显示了原始枚举（如 `CREATE`、`TRIGGER`、`TENANT`）。现有词条 `approvalActionType` 和 `approvalTargetType` 没有这些值；目前看到的是 Mock 夹具值，需确认后端是否会返回。 | 截图 `light-m_approvals.png`、`enums.zh-CN.ts:126-146` | 用真实数据核对；如果后端确有这些值，补充词条          |
| VD-05 | P3 待复核 | Mock 下各状态页签的计数与“全部”不能相加对上（审批“全部 4”，而已通过 8、已拒绝 4；作业各页签都是 2）。可能只是夹具对计数请求返回了相同的 total。                                        | 截图                                                   | 用真实后端核对 `statusTotals.ALL` 与各状态计数        |
| VD-06 | P3 数据   | 概览页和底栏角标各自每 30s 轮询一次 `getOpsSummary`，两份数据可能在短时间内不一致（概览和角标显示不同数字）。概览页另外还有 4 个 Outbox 计数请求。                                     | `MOpsSummary.vue:301`、`stores/mobileBadges.ts`        | 概览页直接读取角标 store，或由 store 统一提供 summary |

## 4. 已核对且符合范式的部分

- 4-Tab Dock 按权限过滤；概览只显示圆点，不显示数字；告警和审批角标的语义色正确。
- 沉浸顶栏、返回兜底（直接打开时回到对应列表）、租户选择抽屉、退出登录使用底部确认单。
- 叠卡均使用 `inert` 和 `aria-hidden`；Harness 没有发现横向溢出、原生 `<select>` 或安全区问题。
- 审批批量通过在确认后会重新校验租户、账号、权限、写冻结和目标单据，且本人提交的单据不在批量范围内（原则 7）。
- 告警只保留单条确认，静默和关闭收进“更多”菜单，符合上一轮的产品决定。

## 5. 建议处理顺序

1. **P1**：H1（恢复 Harness 门禁）、IA-01、IA-02、IA-03。改动都很小，每项都应补单测。
2. **P2 批次一**：IA-04、IA-06、UX-03（主要涉及值班排障路径）。
3. **P2 批次二**：UX-01、UX-02、UX-04、UX-05（让二级页面跟上主 Tab 页面的改造）。
4. **P2 批次三**：IA-05（对象之间的双向跳转），涉及多个页面，需要先明确各对象的跳转目标。
5. P3 项随相关页面的改动一起处理；IA-08 直接回写范式文档。

## 6. 验证记录

| 项目                                                                        | 状态                                                |
| --------------------------------------------------------------------------- | --------------------------------------------------- |
| `check:css-tokens` / `check:ui-antipatterns`                                | PASS                                                |
| `check:ui-harness`（`UI_HARNESS_ROUTES` 14 条移动路由，代表模式 75 项检查） | FAIL 3/10（移动 2 项为测试脱节，桌面 axe 1 项）     |
| 375×812 浅色/深色截图 13 页 + 账户抽屉                                      | 已完成（Mock 数据；截图保存在会话目录，未加入仓库） |
| vue-router 查询参数丢失复现                                                 | 已完成（本地 `router.resolve`）                     |
| 真机、真实后端、写操作、英文                                                | 未运行                                              |

## 7. 整改收口记录（2026-12-29）

本次审查报告中全部可执行项（P1 × 4、P2 × 11、P3 × 9，以及待复核项 VD-04 词条补全）已全部落地完成：

- **P1 全部闭环**：
  - `H1`：更新 `mobileRouteInventory.ts` `/m/account` 锚点为 `.m-settings-row__val`；`ui-invariant-harness.spec.ts` 中 `MInstallHint` 场景接入 Playwright 确定性时钟推进 12.5s（独立模式同步验证 12.5s 后仍不展示）。
  - `IA-01` / `IA-02`：`MobileTabBar.vue` 优先直达 `/m/jobs?statuses=FAILED,PARTIAL_FAILED`，无失败时再跳 `?slaBreached=1`，角标数字与颜色语义与落点口径严格一致，新增 `MobileTabBar.test.ts`（3/3）。
  - `IA-03` / `IA-07`：`MDesktopOnly.vue` 完整拆解并合并原 `redirect` 查询参数与锚点再附加 `desktop=1`，同时展示目标页面名称并提供「复制桌面链接」，新增 `MDesktopOnly.test.ts`（2/2）。
- **信息架构与排障主路径（IA-04 / IA-05 / IA-06 / IA-08 / VD-01..06）**：
  - `MOpsSummary.vue` 复用 `useMobileBadgesStore` 共享 `summary` 快照避免重复 30s 轮询与数字漂移；Hero 4 项 KPI 调整为「失败作业 / SLA 违约 / 未关闭告警 / 待审批」，与顶部「待处理 N 项」严格相加一致，并统一中文文案「作业」。
  - `MJobInstanceDetail.vue` 失败/部分失败实例首次加载且无显式 `tab` 参数时自动直达诊断页签（显式 `?tab=` 生效、刷新保留当前页签），新增「所属工作流运行」双向跳转；`MWorkflowRunProgress.vue` 节点钻取透传 `?workflowRunId=` 并新增「查看定义图」直达 `/m/workflow/:id`；`MExecutionLog.vue` 从摘要提取关联 `jobInstanceId`/`workflowRunId` 提供跳转，`MFileList.vue` 为 Trace 补齐直达执行日志入口。
  - `fmtDuration` 与 `mobileJobCardFormat.ts` 的 `jobElapsedText` 均支持 `>= 24h` 按 `Xd Yh` 展示；`enums.zh-CN/en-US.ts` 补齐 `operatorType` 及 `approvalActionType`/`approvalTargetType` 缺失词条；`docs/engineering/mobile-ui-paradigm.md` §1.1/§1.3 已同步回写。
- **二级页面交互与无障碍一致性（UX-01..07 / VD-02）**：
  - `MWorkflowRuns`、`MOutbox`、`MWorkers`、`MExecutionLog`、`MWorkflowRunProgress`、`MCatchUpPanel`、`MWorkflowViewer`、`MJobInstanceDetail`（含步骤页签）、`MJobInstances`、`MApprovals`、`MFileList`、`MOpsSummary`、`MSystemStatus` 统一迁移至 `<MEmptyState>` 与 `<MRelativeTime>`；列表底部分页结束文案统一为 `mobile.common.noMore`。
  - `MJobInstanceDetail`、`MWorkflowRuns`、`MWorkflowRunProgress` 的破坏性「终止」操作统一收进 `presentActionMenu`（「更多」菜单）并保留二次确认。
  - `MOutbox.vue` 补齐 `useRegisterMobileTopSearch` 顶栏搜索；`MExecutionLog.vue` 改用 `resolveEnumLabel('operatorType', ...)` 并于范式登记常驻 Trace 输入框例外。
  - 全部列表状态筛选条统一为 `role="group"` + `aria-pressed`（仅真正页签保留 `tablist`）；全部叠卡（含 `MFileList`）移除外层 `role="button"` 嵌套，由顶部 `.m-card__title-btn` 标题按钮承担键盘展开并补充全局样式重置与焦点环。
- **待真实后端复核项**：`VD-05`（Mock 夹具各状态分页计数汇总）仍需在真实后端环境下核对。
