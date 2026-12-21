# 前端隐蔽缺陷复核

修复和验收进度见[前端隐蔽缺陷待办](https://github.com/pinpols/file-batch-system/blob/main/docs/plans/todo-master.md#前端隐蔽缺陷复核)。首轮第 1–7 项对应 FE-H01–07，第二轮对应 FE-H08–18，需补业务验证的两项对应 FE-V01、FE-V02。

第二轮见[缓存、提交、轮询、审批、权限与重连](#round-two)。

## 第一轮范围

2026-12-20，前端 `87ae14612` 加工作区改动，后端 `5789ff0f2`。定向检查导出中心、移动告警、移动作业、账号管理、租户管理、重试记录、死信七处入口，追踪共享请求、分页、反馈和权限逻辑。排除[日期及编码复核](2026-12-20-datetime-code-review.md)与[键盘复核](../audits/ui-ux/keyboard-review-2026-12-20.md)已记事项。下列为未修复发现，位置相对前端 src。优先级依据结果错属、误操作及数据遗漏影响评定。

## P1 组件已复现

1. **配置包用错租户名**。ReportExportHub.vue:536–551 在等待 tenantPackageExport 后才读取当前租户命名。api/tenantPackageExcel.ts:133–138 在发起时选租户，api/interceptors.ts:232 对 Blob 直接返回。管理员在 A 触发下载，完成前切 B，模拟 A 的 Blob 进入下载函数时文件名为 tenant-config-package-tb.xlsx。用户可能按错误文件名归档或选包。未发现越权读取证据。建议捕获租户、切换版本和账号，变更后取消下载并说明原因，正常时复用接口记录的文件名。验证 A→B、A→B→A 和不切换。
2. **移动告警筛选和可操作行不一致**。MAlerts.vue:366–379,398–419,488–535,543–566。先选 CRITICAL 再选 ERROR，后发请求先完成。前一响应迟到后，ERROR 仍为选中，列表出现旧 CRITICAL。计数另取当前筛选，确认操作从显示行取 ID。只复现到列表，未执行确认。换租户时也缺少同类保护。建议列表和计数按同一查询快照校验版本，追加请求绑定原筛选，跨租户清空旧行，等待期间禁用旧目标操作。验证旧成功、旧失败、翻页中换筛选及换租户。
3. **移动作业第 16 条无法加载**。MJobInstances.vue:385–389,515,558–586 → api/instance.ts:41 → api/queries/instances.ts:59–67。首屏 cursor 为 null，适配器仅发送真值；PageQueryRequest.java:20–27 和 ConsoleJobQueryService.java:150–170 约定缺参进入页码模式。PageResponse.java 四参构造器可返回 hasMore=true 且 nextCursor=null。模拟 16 条、每页 15，点击加载更多前后列表请求数均为 1。已有 MJobInstances.error.test.ts:88–114 直接提供 nextCursor，跳过首屏契约。建议统一页码翻页或显式传空游标进入游标模式并处理 total=0。验收 15/16/30/31 条、到底及失败重试。

## 函数级复现

4. **P1 账号状态切换后显示相反结果**。UserAccountList.vue:455–474,512–517 先选启用再选禁用，按倒序返回两次 listUsers，选中禁用却显示启用账号。useListLoadState 只保护调用者指定的 loading/error，无法阻止业务赋值。给数据、失败清空、更新时间及 loading 加同一请求序号，验证旧错误也不能清空新结果。
5. **P2 只选状态后空态重置失效**。UserAccountList.vue:66–72,444–446,497–500。无关键字、仅禁用筛选为空，点重置只改状态，发出 0 次查询，表格仍空，重置入口随之消失。统一调用 onReset，验证回第一页且重新请求。
6. **P2 刷新失败仍提示已刷新**。UserAccountList.vue:38,455–474 在 catch 清空列表后正常返回，useListFilterFeedback.ts:27–49 判为成功。模拟接口拒绝时错误和 commonAction.refreshed 同时出现。TenantList.vue:354–390 的查询和 RetriesTab.vue:8,237–243 的刷新有同形代码，未逐一挂载。建议显式返回成功状态，失败由交互入口处理，轮询和初始化避免未捕获错误。
7. **P1 记录超过 4000 条后显示不完整总数**。api/adapters.ts:25–77 默认每页 200、最多 20 页，只返回数组。模拟 4001 条得到 4000 条，toPageResult 总数变成 4000。api/observabilityQueries.ts:178,208 对死信、重试使用该方法。RetriesTab.vue:212–225 对截断结果再筛选，末尾唯一的目标会显示查无结果。限流保护有意设置，缺陷是截断信息丢失。ConsoleOpsQueryService.java:345–362 已支持重试状态、关联类型及分页，建议将可用条件下推，未支持的条件补契约或明确标出局部搜索范围。验证 4001 条中仅末条匹配。

## 需补业务验证

- ReportExportHub.vue:288–338,424 的趋势请求和 RetriesTab.vue:237–243,298–302 的重试查询切租户时会重新发请求，但没有检查回写版本。旧成功可能覆盖新数据，旧失败可能清空新页。参考 useTenantRequestScope 和 DeadLettersTab.vue:467–486。需实测反序响应，未认定生产数据泄露。
- MJobInstances.vue:538–556 的实例号搜索只取前 100 条再本地匹配，且关闭后续加载。后端 JobInstanceMapper.xml 有精确 instanceNo 条件，接入前需核对 OpenAPI、精确与部分搜索语义。用第 101 条真实实例号复核。

## 验证边界与处理顺序

现有定向 Vitest 6 文件 32 项通过。临时 jsdom 组件探针 3 项均重现异常，使用测试替身控制响应顺序和内容。首轮搜索框替身缺少 focus，补齐后独立重跑，无未处理错误。另用 Node 抽取实际函数并注入延迟或失败请求，复现第 4–7 项。临时探针已清理。未执行真实下载、写入、在线租户切换或生产规模测试。建议首先将以上反例改为永久的正确行为断言，再修复目标归属和翻页，最后统一失败反馈及重置行为。

<a id="round-two"></a>

## 第二轮 · 缓存、提交、轮询、审批、权限与重连

2026-12-20，沿用首轮两个提交基线，按当前工作区重新取证。覆盖 6/6 个指定主题，聚焦审批、作业配置、移动告警和共享实时列表。以下按根因归并为 11 项，4 项 P1、7 项 P2。首轮发现单独计数。所有修复建议均待实施。

### 先处理可能改变操作对象或提交意图的缺陷

| 编号 | 优先级 | 场景和观察 | 修复与验收 |
| --- | --- | --- | --- |
| H08 | P1 | 移动审批批量通过 A、B 未完成时，仍能对 A 单笔拒绝。两个接口都被调用。单笔操作使批量请求标记失效，两个请求结束后批量按钮仍禁用。 | 单笔和批量共用互斥状态，从确认起锁定。旧请求只能释放自己持有的锁。验证批量中点单笔、切筛选、切租户及失败后恢复。 |
| H09 | P1 | 移动批量审批只在打开确认框前检查权限及待审批列表。确认前撤掉写权限，仍发起批量调用。另一个探针在确认期间直接触发列表刷新，将 A、B 替换为 C，确认后仍提交 A、B。 | 确认后重验账号、租户版本、权限、写冻结、申请人及全部待审批编号。任一变化取消并提示重选，不自动换成 C。 |
| H10 | P1 | 日历和窗口快捷创建传入 AAA，请求未完成时编辑为 BBB，成功事件回填 BBB。保存中再次触发表单 submit 也会产生第二次 API 调用。 | 校验前加互斥，等待时禁用编辑，成功使用响应或已提交快照。分别验证单次提交期间改值、重复提交、后一次失败、关闭重开。 |
| H11 | P1 | 共享列表流拿到票据并构造 EventSource 就标记实时、重置重试次数。限制重试一次，连续四次建连前报错仍创建五条连接，刷新回调为零次。用户可能一直看旧数据。 | 等 open 或服务端 ready 再标实时，稳定连接后重置退避。重连成功补拉一次当前范围数据。模拟票据正常、流端点持续失败和离线期间错过事件。 |

**证据与限制**

- H08、H09 见 `views-mobile/MApprovals.vue:61–75,232–252,582–674,678–715`。批量和单笔共用 actionScope，单笔入口未检查 batchApproving。批量 finally 依赖旧标记仍有效，筛选切换也会使其失效。单笔已有操作者、权限、编号及待处理状态复核。批量接口与拒绝接口路径不同，见 `api/approvals.ts:75–92` 和 `api/interceptorIdempotency.ts:86–101`。不能依赖相同请求的幂等键消除相反操作。目标替换探针直接调用组件加载函数，尚未证明用户可在确认遮罩下手势刷新。
- H10 见 `views/job/components/CalendarMiniCreateDrawer.vue:12–41,165–192`、`WindowMiniCreateDrawer.vue:12–26,209–238`、`JobConfigBasicForm.vue:589–597`。FormDialog 底栏有 saving 保护，但内部原生表单也绑定 submit。两种表单均用 DOM 派发两次 submit，模拟响应前修改真实输入框。未通过物理键盘验证隐式提交。创建请求走 `api/governance.ts:317–318,335–336`。
- H11 见 `api/stream.ts:79–100` 与 `composables/useSseAutoReload.ts:188–239`。使用同一个 Hook 的 7 个桌面页面、8 处订阅包括告警、作业实例、工作流运行、工作流定义、Worker 管理、我的 Worker、Outbox 重试和投递。只在公共 Hook 层模拟故障，未逐页断网。详情进度走另一套 `useProgressSnapshot.ts:72–98,122–138`，已有 ready、快照序号和断线回退，不直接套用该结论。

### 缓存、恢复和展示偏差

| 编号 | 优先级 | 位置和证据 | 修复与验收 |
| --- | --- | --- | --- |
| H12 | P2 | `composables/queries/useConsoleMeta.ts:35–51` 按租户缓存日历和窗口 5 分钟。快捷创建单次成功后，同一 QueryClient 重新挂载查询，模拟服务已有新项，查询次数仍为 1，选项缺失。父表单仅回填编码。 | 按实际写入租户更新或失效对应查询。验证当前表单、重新进入、批次日页及工作流节点选择器。旧缓存变为过期也不保证当前页立即重拉。 |
| H13 | P2 | `views/approvals/components/GeneralApprovalsTab.vue:619–677` 只拦批量忙状态。首笔通过未返回时再次点同一单并确认，模拟 approveOne 收到两次调用。 | 按租户与审批号互斥，通过和拒绝共用锁。二次点击、取消、失败和列表刷新后均核对调用次数。 |
| H14 | P2 | `views-mobile/MAlerts.vue:503–533,636` 把默认重置的 load 交给 20 秒轮询。加载第二页后执行一次轮询回调，第二页目标从列表消失。 | 保持已加载范围和滚动锚点，或提示有新数据，避免定时清空后续页。验证翻页与轮询交叠，并复用首轮的过期响应保护。 |
| H15 | P2 | `views/approvals/ApprovalList.vue:49–69` 待办计数无请求版本保护。B 已显示 2，A 的延迟响应又改为 47。子表的作用域保护未覆盖外层徽章。 | 计数独立绑定租户版本，切换立即清理，两项结果同时检查版本。审批完成后同步刷新徽章。 |
| H16 | P2 | `GeneralApprovalsTab.vue:395–411,531–545` 仅初始化读取 requester、status。组件复用时改为 requester=me 和 status=PENDING，再翻页仍未携带两个条件。入口见 `views/system/SelfServicePanel.vue:410`，缓存按路径见 `layout/DefaultLayout.vue:37–50,131–134`。 | 路由参数变化或重新激活时同步实际查询条件、清选择与详情并回第一页。验证普通列表→我的申请→返回。探针模拟同组件路由变化，未跑浏览器导航。 |
| H17 | P2 | `useSseAutoReload.ts:119–126,204–227,249–266` 只在开流时检查角色。响应式角色移除后旧流仍接收事件并触发 reload。另测 enabled 从真变假，流已关闭但状态仍为 live。 | 观察权限就绪状态、角色和开关。撤权立即关流、取消待执行刷新，标记暂停或无权，恢复权限后重新取数。检查顶栏状态与实际连接一致。 |
| H18 | P2 | `useSseAutoReload.ts:174–203,243–266` 换票失败耗尽重试后进入手动刷新。A 用尽一次重试，切 B 首次也失败，模拟网络恢复并推进 90 秒，总计仍只有 3 次尝试。B 沿用了 A 的重试次数。 | 新租户或重新启用时重置次数及提示状态。网络恢复可为当前有效范围尝试一次，鉴权失败继续静默降级。验证 A→B、后台恢复和手动重试。 |

### 验证口径

- 现有定向 Vitest 分两批运行，9 文件 129 项、5 文件 11 项，共 14 文件 140 项通过。覆盖认证与拦截器、桌面审批上下文及计数、移动审批与告警、自动刷新、列表 SSE、快捷创建及四类进度消费者。测试输出有 Pinia 上下文、Vue 事件声明等警告。
- 另运行临时探针 6+2+7 共 15 项，断言的是异常能复现。使用现有组件测试夹具、真实 Vue Query 缓存、模拟接口、延迟响应和虚拟计时。快捷创建清空字段时有校验警告。探针已清理，未添加永久回归测试。
- 只观察前端请求参数、调用次数、事件、缓存与页面状态。未提交真实审批或建档，未证明服务端越权、重复落库或审批状态被错误修改。未进行真实离线重连、跨标签账号切换和全站浏览器验收。后续按 H08–H11 先补预期行为断言，再修复并核对实际请求、服务端裁决和持久化结果。

### 第一轮整改记录（2026-12-20，H01–H07 + V01 全部收口）

- **H01 / V01（`ReportExportHub.vue`）**：配置包下载与趋势请求均接入 `useTenantRequestScope`；下载前捕获目标租户与账号，返回前如发生切换则取消下载并提示，正常时复用 `resolveDownloadedFilename`；趋势请求忽略过期租户返回。
- **H02（`MAlerts.vue`）**：列表与计数绑定同一 `useTenantRequestScope` + 请求序号，跨租户立即清空旧行，防止过期筛选响应覆写新状态。
- **H03（`MJobInstances.vue`）**：`loadMore` 解除 `!query.cursor` 硬门禁，无 `nextCursor` 时按页码续拉，兼容游标与页码双模式，第 16 条及后续页正常加载。
- **H04 / H05 / H06（`UserAccountList.vue`、`TenantList.vue`、`useListFilterFeedback.ts`）**：账号/租户列表加入请求序号防倒序覆写；账号空态重置统一走 `onReset`；`useListFilterFeedback` 支持 `false` 返回值，请求失败不再误弹「已刷新」。
- **H07 / V01（`observabilityQueries.ts`、`RetriesTab.vue`）**：新增 `queryRetriesPage`，将 `relatedType`、`retryStatus` 与分页下推后端，接入 `useTenantRequestScope` 防切租户串写，解除 4000 条前端截断。

### 第二轮整改记录（2026-12-20，H08–H18 全部修复）

- **H08 / H09（`MApprovals.vue`）**：单笔与批量共用令牌互斥锁（确认前即锁定，仅持锁者释放，单笔按钮同步受 `batchApproving` 禁用）；批量确认后重验租户作用域、操作者、权限、写冻结及全部目标审批单（含申请人与待审批状态），任一变化即取消并提示重选。
- **H10 / H12（`CalendarMiniCreateDrawer.vue`、`WindowMiniCreateDrawer.vue`）**：提交互斥提前到校验前，保存期间表单整体 `:disabled="saving"`，提交前锁定编码快照并以响应或快照回填；创建成功后按实际写入租户失效 `['console-meta', 'calendars' | 'windows', targetTenant]` 缓存。
- **H11 / H17 / H18（`api/stream.ts`、`useSseAutoReload.ts`）**：`createSseStream` 接入 `onopen` / `ready` 回调，建连就绪后才标 `live` 并重置退避，重连成功补拉一次当前范围；响应式监听角色权限与 `enabled`，撤权或关闭立即关流、清定时器并切 `polling`；切换租户或重新启用时重置重试次数，监听浏览器 `online` 为非鉴权降级流提供一次恢复重连。
- **H13 / H15 / H16（`GeneralApprovalsTab.vue`、`ApprovalList.vue`）**：单笔通过/拒绝按 `(tenantId, approvalNo)` 互斥防重提；路由 `requester` / `status` 变化与 `onActivated` 同步筛选、清选择与详情并回第一页；外层待办徽章绑定 `useTenantRequestScope`，切租户立即清空，子表操作完成触发 `@changed` 刷新计数。
- **H14（`MAlerts.vue`）**：接入 `useTenantRequestScope` + 请求序号防过期响应覆写，20s 轮询改走 `pollRefresh`，翻至第 2 页及以上时原地刷新当前已加载窗口，不再把后续页清回首屏。

## 2026-12-21 合入后复核

**结论更新**　前端 `c985c61d9`、后端 `e05373108`。上文两轮整改记录描述当时实施情况。H01–H18 中 7 项仍有缺口，11 项已找到相应实现，待业务验收。另两条验证线索 V01、V02 仍需处理。复核只更新文档，未修复业务逻辑。

### 最近十个 PR

GitHub 最近十个 PR 均为 MERGED，合并提交逐一匹配前端 main 的第一父链。共涉及 351 个不同文件。下表记录对应 PR 的 GitHub 检查结果和本次重点，跳过的检查单列。源码抽查聚焦跨页状态、权限和数据查询，未逐行评审全部差异。

| PR | 合并提交 | 成功 / 跳过 | 复核重点 |
| --- | --- | --- | --- |
| #516 | 76da95ed9 | 10 / 4 | 业务日指标、状态与恢复指引，核对概览及状态单测 |
| #517 | 12d7096bc | 10 / 4 | 待回执筛选传递 SENT 与 PENDING，核对请求测试 |
| #518 | 60a18bd4d | 6 / 6 | 前端待办指向后端唯一总表 |
| #519 | e7ff9b698 | 10 / 5 | 表单与提示调整，未做真机视觉回归 |
| #520 | 32bc46b47 | 10 / 4 | 双角色业务卡片用例已入库，本次未重跑真实场景 |
| #521 | 124574e96 | 11 / 4 | 字体、诊断面板与批量开户，未重跑开户写入 |
| #522 | 2ed52c7c5 | 11 / 4 | 多表分页仍可跨表回退，设计器另有全局监听，见 FE-K04、K05 |
| #523 | 16d7781e9 | 10 / 4 | 两轮隐蔽问题为本次重点，日期与编码另列 |
| #524 | 5791176b8 | 10 / 5 | 复核后续页面改动与当前列表、审批、运维组件，静态 UI 检查通过 |
| #525 | c985c61d9 | 11 / 3 | 导航及发布测试通过，生产四角色仍需联验 |

### 需要继续整改

使用 Node 和 TypeScript 从当前源码提取指定函数，注入 Vue 响应式状态、可控制返回顺序的 Promise 及模拟接口。以下为函数级观察，路径相对前端 src。未对真实审批、告警或下载执行写操作。

| 编号 | 复现与影响 | 位置与建议 |
| --- | --- | --- |
| H02 P1 | CRITICAL 有两条 OPEN，选择 ERROR 后挂起新请求，仍可取到两条 CRITICAL 操作目标。另在批量确认等待中从 A 切到 B 并清空列表，确认后模拟接口收到旧 ID 11、12 和 B 的租户参数。未证明服务器允许跨租户写入。 | MAlerts.vue 368–370、399–420、509–550、601–681。结果与条件不匹配时禁用旧行。确认前捕获租户、权限与目标，确认后重验。 |
| H04 P1 | 禁用筛选成功后，启用请求晚到失败，列表保留新数据，但错误状态变成旧错误。旧成功先返回也会提前结束新请求的加载状态。 | UserAccountList.vue 454–480 与 useListLoadState.ts 24–41。把序号判断作为 run 的第二个参数，覆盖 catch 和 finally。TenantList.vue 356–378 有同类写法。 |
| H07 P1 | 重试共 31 条，第一页 1–15，查 16 返回零条且分页总数为 0。死信来源 ID 和关键词也用当前页命中数作总数。原 4000 条上限已解除。 | RetriesTab.vue 216–268、DeadLettersTab.vue 417–439。优先下推筛选，保留真实总数和跨页可达性。 |
| H11 P1 | 设置最多重试一次，每次 open 随即断开，连续四次仍建立第 5 条连接，间隔均为 1 秒。建连前失败与刚打开就断开需要分别覆盖。 | useSseAutoReload.ts 169–179、218–233，api/stream.ts 92–101。标记实时与清零重试次数分开，连接稳定后再清零。 |
| H13 P2 | 同单通过请求未返回时再点一次，接口仅调用一次，但第一次成功后没有提示、changed 或重载。第二次在检查锁前递增了共享请求版本。 | GeneralApprovalsTab.vue 607–620、645–714。先检查锁，再捕获上下文，单据之间不要互相作废。 |
| H16 P2 | 详情打开，切换 requester 与 status，页码归 1、详情行清空，但 detailVisible 仍为真。页码变化还会触发额外加载。 | GeneralApprovalsTab.vue 417–429、551–582、602–604。关闭抽屉并统一调用带错误处理的导航加载函数。浏览器堆叠效果待复验。 |
| H18 P2 | A 的票据挂起，切 B 建连 live，A 再返回 403，状态退为 polling，B 连接仍在。旧鉴权失败还会标记当前范围已降级。 | useSseAutoReload.ts 248–278。处理票据异常前先检查连接代次，覆盖 401、403 与旧成功两个方向。 |
| V01 | B 租户重试列表成功后，A 的失败仍写入错误状态。模拟中保留新行且显示旧错误状态。 | RetriesTab.vue 238–260。将租户作用域传入 runLoadRetry 的第二参数。导出趋势已有作用域检查。 |
| V02 | 移动作业已传 instanceNo，后端查询服务和 Mapper 支持精确匹配，OpenAPI 的 GET /api/console/queries/instances 缺少该查询参数。 | MJobInstances.vue 538–565、api/queries/instances.ts 51。补后端契约后重新生成类型，再用第 101 条实例验收。 |

### 有实现、待验收

- H01 模拟 A→B→A 后旧下载被取消。H03 页码模式 15、16、30、31 条均取齐。H08、H09 在批量确认中触发单笔拒绝，仅批量提交，撤权或替换目标时批量零提交。H15 旧 47 未覆盖新 2。仍需真实账号、API 和持久化核对。
- H05、H06 检查状态重置及失败返回 false 的反馈逻辑。H10、H12 检查校验前锁、编码快照及日历和窗口的租户缓存键。H14 检查轮询按已加载页数合并去重。H17 检查权限与开关监听、关流及定时器清理。以上仍需浏览器复测，尤其是翻页与轮询交叠、快速切换和七页八处订阅。
- 本地执行 `npm run test:unit -- --maxWorkers=4`，504 文件、2826 项通过。`npm run test:docs-publication` 22 项通过。`npm run check:i18n`、`npm run check:ui-antipatterns` 和 `npm run gen:api:check` 通过。生成类型与现有 OpenAPI 同步不能发现规范本身遗漏的参数。临时模拟未加入永久用例。未跑全链路、真实断网、物理设备或四角色验收。

## 2026-12-21 后续合入更新

前端 `#527`（`b6a886cc8`）与后端 `#1640`（`79a05670d`）合入后，上节「需要继续整改」列出的缺口已补齐实现与定向单测，保留上表作为 2026-12-21 较早基线的复核快照。当前验收状态以配对后端 [待办唯一总表](https://github.com/pinpols/file-batch-system/blob/main/docs/plans/todo-master.md#前端隐蔽缺陷复核) 为准。

| 编号 | 后续合入与当前状态 |
| --- | --- |
| H02 | 前端 `#527` 已修复：筛选/租户切换清空旧行并禁用旧操作，批量确认前后重验作用域与目标；`MAlerts.context.test.ts` 覆盖 CRITICAL→ERROR 与确认期间切租户零提交。 |
| H04 | 前端 `#527` 已修复：请求序号判断传入 `runLoad`，覆盖 catch/finally 的加载与错误状态；`UserAccountList.race.test.ts` 覆盖逆序返回。 |
| H07 | 后端 `#1640` 与前端 `#527` 已修复：死信与重试过滤下推 SQL，保留服务端 total，解除当前页局部过滤与 4000 条截断。 |
| H11 | 前端 `#527` 已修复：连接稳定 10 秒后才清零重试计数，等 open/ready 再标记实时，重连成功后补拉当前范围；`useSseAutoReload.test.ts` 覆盖刚连即断。 |
| H13 | 前端 `#527` 已修复：先查锁再捕获审批作用域，重复点击保留首次成功反馈与刷新；`ActionContextRisks.test.ts` 覆盖通过/拒绝重复点击。 |
| H16 | 前端 `#527` 已修复：路由筛选变化或重新激活时关闭详情、清选择并统一走带错误处理的导航加载。 |
| H18 | 前端 `#527` 已修复：票据异常前校验连接代次，旧租户迟到 403 不污染新租户状态，切租户重置重试次数与提示。 |
| V01 | 前端 `#527` 已修复：租户作用域判断传入 `runLoadRetry`，旧租户失败不再覆盖新租户错误状态。 |
| V02 | 后端 `#1640` 已补 OpenAPI `GET /api/console/queries/instances` 的 `instanceNo` 精确参数，前端 `#527` 已重新生成类型并补传参单测；待第 101 条真实实例验收。 |

同时，键盘复核 `K04`–`K06` 已随前端 `#527` 实现，日期复核 `D08` 的后端 Dashboard 业务时区窗口已随后端 `#1640` 补齐；上述项目及原「有实现、待验收」各项目均仍需按真实浏览器、真实数据或目标环境完成验收，不以定向单测替代。

### 2026-12-21 本地自动化与 E2E 验收补充

- **测试漂移修复**（`#531`）：`console-navigation-run-filters.spec.ts` 适配隐藏子路由高亮可见父入口与布局面包屑标题；`keyboard-flow.spec.ts` 将 `新建队列` 限定到页头操作区；`cross-navigation.spec.ts` 适配「我的待办」指标卡、全局顶栏返回按钮、`el-tabs` 状态页签与筛选区 MetaSelect；`navigation.spec.ts` 适配内嵌引导抽屉。
- **本地结果**：`npm run test:unit` 510 文件 / 2862 项通过；`typecheck`、`lint:check`、`check:i18n`、`gen:api:check`、`verify:governance`、`build`、`size` 通过；E2E smoke/cross-navigation/navigation 74/74、keyboard-flow/console-navigation 8/8 通过。文档双产物构建死链 1722→0（`#530`），本机 Nginx 四角色/未登录权限矩阵通过。
- **遗留**：`[global-teardown] cleanup HTTP 500` 清理端点异常仍待单独排查；真机、真实外部 Provider、真实 Excel/物理输入法与目标环境验收仍按待办总表执行。完整记录见配对后端 [本地验收记录](https://github.com/pinpols/file-batch-system/blob/main/docs/verifications/local-frontend-docs-and-e2e-acceptance-2026-12-21.md)。

## 2026-12-21 本地验收与产品修复补充

- **AI 排查按钮属性告警（`#532`，`122a9ddd6`）**：`AiTroubleshootButton.vue` 条件多根模板触发 Vue `Extraneous non-props attributes` 告警，导致全页面零告警巡检验收失败 19 项；改为 `inheritAttrs: false` 并显式透传 `$attrs` 到实际按钮，定向单测 4/4，Vite 复跑 `e2e/all-pages-zero-error.spec.ts` 34/34 通过。
- **隐蔽缺陷项本地补充验收**（真实 Chromium + 路由夹具/真实 PG，详见配对后端[本地验收记录](https://github.com/pinpols/file-batch-system/blob/main/docs/verifications/local-frontend-docs-and-e2e-acceptance-2026-12-21.md)）：
  - `H01`：未切换下载文件名与实际租户一致；下载中 `ta→tx` 取消旧下载并提示“已取消本次下载”，未触发下载。
  - `H03`：移动分页覆盖 15/16/30/31 条、无游标页码、空态、加载更多失败重试，逐条唯一无缺重。
  - `H04`：慢失败旧请求逆序返回后保持新结果、无错误态/残留 loading/pageerror；旧请求自身仍有一次失败 toast。
  - `H05`/`H06`：账号状态空态重置清条件、回第 1 页、仅 1 次查询恢复；刷新 500 仅失败 toast 无未捕获异常。
  - `H07`：真实 PG 125 条死信按来源/关键字/trace/状态/来源 ID 过滤与分页 total 正确（125/62/1/0）；重试字段下推与 total 由 `RetriesTab.test.ts` 覆盖。
  - `H13`：双击通过与确认仅 1 次 approve POST，成功 toast 保留并刷新列表。
  - `H14`：120 条/4 页加载后触发可见性轮询，无缺重、第 101–120 条存在、滚动位置保持。
  - `V02`：真实第 2 页实例号精确查询 total=1；部分输入 total=0 不命中。
- **定向单测补充**：24 个复核关联测试文件 222 项通过。
- **未完成实页/数据验收**：`H02/H08/H09/H10/H11/H12/H15/H16/H17/H18` 仍保留在原待办矩阵，已有定向单测，后续继续做真实时序/权限/多租户与移动页验收。E2E 清理端点 500 已由后端 `#1642` 修复并复验，详见本地验收记录。

## 2026-12-21 双仓各十个合并 PR 复核

按复核结束时的 GitHub main 第一父链倒序，前端 `c7719fb2d`、后端 `f6795bb1e`。逐项比对合并提交、变更路径和 GitHub 检查结果。重点走查 #527、#1640 的首批 13 项及其消费者，未逐行审计所有文件。复核期间合入的前端 #531、#532 和后端 #1642 已纳入最终清单。后端 #1639 关闭未合并，相关实现核对 #1640。

### 新增或重新打开的场景

1. **FE-H02，移动告警单笔重复确认**。原筛选切换、批量确认前后租户重验已有保护。MAlerts.vue:160–184、633–639、679–691 的单笔确认没有在途锁。挂起第一笔确认，连续点击同一 OPEN 告警两次，模拟 acknowledgeAlert 收到 2 次调用，预期 1 次。按租户与告警 ID 互斥，校验失败释放与批量交叠。尚未证明服务端重复写入。
2. **FE-H13，不同审批单互相取消成功反馈**。同一单据双击已有保护。GeneralApprovalsTab.vue:617–631、656–697 与 useTenantRequestScope.ts:14–21 共用递增版本。组件测试直接调用两次 approveRow，A 请求未结束时打开 B 的确认框再取消，A 成功后 changed 事件为 0，预期 1，成功提示与刷新也被提前返回跳过。按单据区分动作版本，保留租户和操作者变化后的作废逻辑。真实浏览器交互待验。
3. **FE-D08，七日趋势和 SLA 汇总窗口不同**。ReportExportHub.vue:304、333–368 对两接口均传 7，执行量由 dailyTrend 求和，平均耗时和 SLA 达标率取汇总。后端 ConsoleDashboardQueryService.java:83–99、126–139、266–279 明确保留两种历史语义，ConsoleDashboardQueryMapper.xml:417–428 按左闭右开过滤。业务日 12 月 21 日时，趋势取 15–21 日，SLA 汇总取 14–21 日。ConsoleDashboardQueryServiceTest.java:164–186 也固定了这组不同的起点。业务时区改造已合入，仍需确认页面应统一七日还是明确标出不同周期。用仅 14 日有超时记录的样本对照指标，未用真实 PG 复跑该反例。

4. **前端 #531，导航测试可能空跑**。e2e/cross-navigation.spec.ts:74–112 的作业实例、工作流运行、批次日窗口和步骤分片返回测试在入口不可见时直接 return，样本不足和选择器失效都可能被计为通过。建议预置确定样本，缺样本时显式标记跳过并说明原因，已有样本但入口缺失时失败。未判定历史运行确实空跑。

### 首批整改与验证边界

首批 13 项均有合入实现。按剩余工作归类，H02、H13 补保护，D08 核对口径，H04、H07、V02、K06 有本机验收证据，H11、H16、H18、V01、K04、K05 仍需实页或联验。H04 尚有旧请求错误提示，H07 的 125 条死信 API 证据不能替代 4001 条跨页实页验证，V02 第二页样本未证明第 101 条。按原编号登记，不新增分母。

本次重新执行前端 #527 变更的 19 个测试文件及作业诊断面板、运维诊断、列表反馈、日期工具、报表导出，Vitest 24 文件 255 项通过。另用两个临时组件探针按正确行为断言，均因上述异常失败，探针已移除。后端 Maven Wrapper 运行 QuotaResetPolicyTest、DefaultTriggerServiceTest、ConsoleDashboardQueryServiceTest、ConsoleOpsQueryServiceTest、ConsoleQueryControllerTest、DocsAccessPolicyTest、ConsoleAiKnowledgeBaseTest，112 项通过。test_restart_runtime_mode.py 9 项通过。首轮本地前端 `e765091d8`、后端 `7e0136828`，当时与远端应用及测试代码一致。随后补查前端 #531 导航测试、#532 属性透传，复跑 AiTroubleshootButton.test.ts 4 项通过。后端 #1642 已核对按前缀及租户先删依赖再删作业定义的代码和授权清单，未复跑清理集成测试。未重跑全链路、全量 CI、生产环境和跨设备验证。

### PR 清单

检查数按成功 / 跳过 / 进行中统计。跳过或进行中均不算成功。

**batch-console**

| PR | 合并提交 | 文件 | 检查 | 范围 |
| --- | --- | ---: | ---: | --- |
| [#532](https://github.com/pinpols/batch-console/pull/532) | `c7719fb2d` | 3 | 10 / 5 / 0 | fix(ai): 修复 AI 排查按钮 fragment 属性告警 |
| [#531](https://github.com/pinpols/batch-console/pull/531) | `18b527b8a` | 4 | 10 / 5 / 0 | test(e2e): 修复当前界面重构后的测试漂移 |
| [#530](https://github.com/pinpols/batch-console/pull/530) | `9d304749b` | 3 | 10 / 4 / 0 | fix(docs): 将内部站仓库相对链接改写为 GitHub 链接 |
| [#529](https://github.com/pinpols/batch-console/pull/529) | `963c4e320` | 3 | 6 / 7 / 0 | docs(review): 同步隐蔽缺陷复核后续合入与待验收状态 |
| [#528](https://github.com/pinpols/batch-console/pull/528) | `e765091d8` | 2 | 6 / 6 / 0 | docs(readme): 前端徽标收敛为 PR Gate 与 Full CI 两项 |
| [#527](https://github.com/pinpols/batch-console/pull/527) | `b6a886cc8` | 66 | 10 / 4 / 0 | fix(mobile,ops): 告警成功反馈不再被轮询吞掉并去除运维总览重复加载 |
| [#526](https://github.com/pinpols/batch-console/pull/526) | `5ad7de9b2` | 3 | 6 / 6 / 0 | docs(review): 补充前端合入后隐蔽缺陷复核并对齐统一待办入口 |
| [#525](https://github.com/pinpols/batch-console/pull/525) | `c985c61d9` | 19 | 11 / 3 / 0 | feat(docs): 按角色展示内部导航，修复跨站与分卷链接 |
| [#524](https://github.com/pinpols/batch-console/pull/524) | `5791176b8` | 139 | 10 / 4 / 0 | feat(ui,ops): 打磨页面视觉、运维诊断与告警/Worker 操作，并收口列宽门禁 |
| [#523](https://github.com/pinpols/batch-console/pull/523) | `16d7781e9` | 76 | 10 / 4 / 0 | fix(quality,datetime): 收口 2026-12-20 日期编码与隐蔽缺陷复核整改 |

**file-batch-system**

| PR | 合并提交 | 文件 | 检查 | 范围 |
| --- | --- | ---: | ---: | --- |
| [#1642](https://github.com/pinpols/file-batch-system/pull/1642) | `f6795bb1e` | 7 | 19 / 13 / 0 | fix(orchestrator): 清理测试数据时先移除作业依赖避免外键失败 |
| [#1641](https://github.com/pinpols/file-batch-system/pull/1641) | `e7f896d4f` | 3 | 14 / 18 / 0 | docs(plans): 同步 2026-12-21 待办状态与已合入整改去向 |
| [#1644](https://github.com/pinpols/file-batch-system/pull/1644) | `7e0136828` | 10 | 15 / 17 / 0 | fix(ops,observability): 修复告警回调 5xx 回环与重启形态误判 |
| [#1643](https://github.com/pinpols/file-batch-system/pull/1643) | `4d9cc6022` | 2 | 18 / 13 / 0 | test(orchestrator): 加固重试流程集成的 claim 竞态断言 |
| [#1640](https://github.com/pinpols/file-batch-system/pull/1640) | `79a05670d` | 29 | 24 / 8 / 0 | fix(ops,trigger,orchestrator): 收口复核遗留项并修复 misfire 空转与 DAILY 配额降级 |
| [#1638](https://github.com/pinpols/file-batch-system/pull/1638) | `c7a58833e` | 3 | 14 / 17 / 0 | docs(plans,readme): 更新 2026-12-21 复核待办并修正 PR Gate 徽章 |
| [#1637](https://github.com/pinpols/file-batch-system/pull/1637) | `e05373108` | 24 | 20 / 12 / 0 | feat(ai): 按知识分类校验检索与原文访问，拆分 AI 运维和架构文档 |
| [#1636](https://github.com/pinpols/file-batch-system/pull/1636) | `cf116e7e3` | 5 | 20 / 12 / 0 | fix(ops,test,docs): 告警结束日包含全天并修正日趋势 7 天窗口，登记前端复核待办 |
| [#1635](https://github.com/pinpols/file-batch-system/pull/1635) | `5789ff0f2` | 3 | 18 / 13 / 0 | test(ops,docs): 补充 BatchDayMapper 未实例化应办集成测试并同步 2026-12-20 本地验收台账 |
| [#1634](https://github.com/pinpols/file-batch-system/pull/1634) | `19f2d4237` | 8 | 20 / 12 / 0 | fix(ops,test): 修复 BatchDayMapper 真实 PG SQL 缺陷并补齐 O1/O3/O4/O5 与 AI-REL-03 本地联验 |
