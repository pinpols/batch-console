# 交互可靠性与体验一致性整改记录（2026-12-22）

2026-12-22 · 分支 `fix/interaction-reliability-governance`，基线 `origin/main` `a5344ea16`（集成 #535）。按[前端工作树执行安排](https://github.com/pinpols/file-batch-system/blob/main/docs/plans/todo-master.md#前端工作树执行安排)第⑤批执行 FE-UX02 / EX01，先补 H02、H13 并发保护，再验收 H08–H10、H15，并核对 D08 七日口径。红线为**不修改 UI 与交互**，所有改动仅涉及并发保护、枚举文案解析顺序、测试与验证资料。真实浏览器、真实后端与真机联验未执行，标注为**待联验**。

## 一、并发保护与验收

| 编号 | 范围与实现 | 永久回归 |
| --- | --- | --- |
| FE-H02 | `MAlerts.vue` 单笔关闭/静默/确认按 `tenantId::alertId` 互斥：在途时按钮禁用且函数入口二次拒绝；批量与单笔互斥（单笔在途禁用批量、批量确认/提交期间禁用单笔）；失败/取消在 `finally` 释放锁，旧请求不覆盖当前租户状态。`useTenantRequestScope.begin(key)` 支持按单笔动作独立追踪，后一告警动作不会作废前一动作的成功反馈与刷新。 | `MAlerts.context.test.ts` 新增单笔在途重复点击仅 1 次调用并保留成功提示/刷新、单笔在途禁止批量交叠、失败释放锁后允许重试。 |
| FE-H13 | `GeneralApprovalsTab.vue` 采用按 `tenantId::approvalNo` 独立的单笔令牌锁与按动作 key 隔离的 `useTenantRequestScope`；不同审批单并发确认/取消不再互相作废 `changed`、刷新和成功反馈；租户、操作者或目标状态变化仍会作废旧动作。单笔与批量动作互斥，批量确认前即锁定并在 `finally` 按持有令牌释放。 | `ActionContextRisks.test.ts` 新增不同审批单 A 通过与 B 拒绝确认取消并发场景，A 成功保留 `changed` 与刷新；保留原有重复点击同单、租户切换、批量提交与拦截回归。 |
| FE-H08 | 核验 `MApprovals.vue` 单笔/批量共享 `activeActionToken`，批量确认在途单笔拒绝被拦截，批量失败/完成后按钮与单笔入口恢复。 | `MApprovals.context.test.ts` 新增批量在途单笔拦截后恢复、单笔确认在途批量拦截、批量失败释放锁三组回归。 |
| FE-H09 | 核验 `MApprovals.vue` 批量确认后重验租户/账号/权限/写冻结/目标编号与申请人；撤权或目标被 C 替换时取消并保持不自动改投。 | `MApprovals.context.test.ts` 新增撤权取消且恢复权限后按钮可用、目标替换为 C 时不提交旧目标。 |
| FE-H10 | 核验 `CalendarMiniCreateDrawer.vue`、`WindowMiniCreateDrawer.vue` 校验前提交互斥、保存期禁用输入、锁定已提交编码快照、失败释放锁后可关闭重开再提交。 | `MiniCreateTimezone.test.ts` 参数化覆盖日历与窗口：在途重复提交仅 1 次 API、成功事件回填已提交快照 `AAA` 而非后续编辑 `BBB`、失败释放后可重新提交。 |
| FE-H15 | 核验 `ApprovalList.vue` 两项页签计数独立 `useTenantRequestScope`：切租户同步清空并拒绝旧租户迟到结果，子表 `@changed` 后重新拉取两项计数。 | `ApprovalList.counts.test.ts` 新增旧租户 47 迟到不覆盖 B 的 2/4、子表变更同步刷新两项计数；保留普通页签排除补跑。 |

`useTenantRequestScope` 增加可选的 `begin(key)` 独立作用域：未传 key 的现有调用保持“整组最新请求生效”语义，传 key 时同一 key 后发仍作废旧请求、不同 key 互不作废，同时继续受租户切换、A→B→A、组件销毁保护。对应 `useTenantRequestScope.test.ts` 新增 3 项测试。

## 二、EX01 / FE-UX02 双端审批枚举一致

- `GeneralApprovalsTab.vue` 的审批类型、动作类型、目标类型（列表与详情抽屉的动作列）统一改用 `useEnumLabel({ emptyText: '', metaEnums })`，与移动端 `MApprovals.vue` 共用解析顺序：**i18n 词条 → 后端元数据标签（`useConsoleMetaEnumsQuery`）→ 原始值**，不改写真实提交值。
- 修复同一审批单（如 `approvalType=TENANT_CONFIG`、`actionType=CREATE`、`targetType=TENANT`）桌面显示原始/截断编码而移动端显示元数据标签的不一致；语言切换通过共享 i18n 响应式解析。
- `ActionContextRisks.test.ts` 新增已知词条、仅元数据、完全未知三类输入对照及元数据标签回退断言。
- 未修改界面布局、列宽、按钮文案或交互流程；枚举词条本身未新增硬编码翻译。

## 三、D08 七日口径核对（待业务方确认 / 交⑨复核）

核对基线包括后端 `file-batch-system` `ConsoleDashboardQueryService.java`（`rollingWindow` / `trendWindow`）与前端 `ReportExportHub.vue`：

- 两处前端请求均传 `days = 7`。
- 后端 `trendWindow(7)` 为 `[today - 6, today + 1)`，即**今天及前 6 日，共 7 个业务日**；`jobStats.dailyTrend`、`slaCompliance.dailyTrend` 使用该窗口。
- 后端 `rollingWindow(7)` 为 `[today - 7, today + 1)`，即**今天及前 7 日，共 8 个业务日**；`jobStats.byStatus/total`、`slaCompliance` 的 `onTime/totalWithSla/avgDurationSeconds` 使用该窗口。
- 前端导出中心的 7 日柱状图来自 `dailyTrend`（7 日），KPI 中的平均耗时与 SLA 达标率来自汇总字段（8 日滚动窗口），属于既有后端语义，未在本次擅自更改。
- **结论/后续**：需业务方确认是统一为严格 7 日，还是保留 SLA 滚动 8 日并在页面明确标注周期；本次按“不修改 UI/交互”红线不改变显示与接口参数，记录为待决策。已交⑨性能与体验可观测性工作树按相同时间窗核对 SLA 无样本、分页/断线快照与下钻表现；核验时需使用仅第 8 日有样本的数据对账。

## 四、验证

- 定向 Vitest：`useTenantRequestScope.test.ts`（7 项）、`ActionContextRisks.test.ts`（36 项）、`ApprovalList.counts.test.ts`（3 项）、`MAlerts.context.test.ts`（6 项）、`MApprovals.context.test.ts`（13 项）、`MiniCreateTimezone.test.ts`（12 项），合计 77 项通过。
- `npm run typecheck` 通过；ESLint 定向检查 `--max-warnings=0` 通过。
- 未执行：真实浏览器、真实后端双租户审批写入与并发联验、真机/PWA/弱网、D08 真实跨日第 8 日样本对账。

## 五、剩余事项

- FE-UX02 的告警→日志→返回上下文、切租户/部分失败/重试结果需要在真实浏览器与真实后端中继续验收；本次仅覆盖并修复并发与枚举解析问题。
- EX01 的真实枚举元数据覆盖（后端实际枚举全集）待联验；当前 Mock/组件测试覆盖了元数据回退顺序。
- D08 口径等待业务方决策；⑨在获得决策后复核数据可视化口径。

## 2026-12-22 防退化门禁补充

以下为[工作树后续交付要求](https://github.com/pinpols/file-batch-system/blob/main/docs/plans/todo-master.md#前端可靠性与防退化门禁)，不改变前述测试结论。**不修改 UI 和交互**，新增阻断项待接入验证。

- 在现有 MAlerts、MApprovals、审批计数与租户请求作用域测试上，对照正常单次操作，模拟双击、超时、乱序、旧租户迟到、撤权和部分失败。断言请求次数、目标 ID、租户版本、锁归属、徽章与列表一致，异常后可继续操作。超时未知结果先核实，不自动重放成功项。
- PR 定向回归应捕获重复写入、旧响应回写、旧请求解新锁和未处理拒绝。保留正常与故障两组样本，将请求序列交⑨用于弱网、重连及长稳复测。
- 在 #535 合入基线上核对实际差异，补提交前与 CI 触发记录、正反例结果、失败证据和复测。未运行或跳过单列，不计为通过。
