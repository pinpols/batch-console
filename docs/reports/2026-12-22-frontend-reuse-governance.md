# 前端公共能力抽取治理实施与验证记录

2026-12-22 · 工作树分支 `fix/frontend-reuse-governance`，基线 `main` `8a1d12f48`。本轮按[前端公共能力抽取审查与整改方案](../engineering/frontend-reuse-governance.md)实施 A0–A3，红线为不修改 UI 和交互；同日按 §3.4 补充实施 A5（AT01–AT06）。真实后端、权限、离线登录恢复和移动端剪贴板验收不在本地单测/Mock 证据范围内，留待 A4。

## A0 复核与范围

- 仅基于 `main` 新建工作树实施，未接管主工作区其他未提交改动。
- 先复扫候选调用方与边界：纯计算进 `src/utils/`，带生命周期状态进 `src/composables/`，跨端重复视觉结构使用共享 scoped CSS；没有新增全局万能工具、全局状态或表格抽象。
- 公共层未导入页面层；共享 CSS 沿用仓库已有的 `<style scoped src="...">` 模式，保留各组件作用域。
- 对不能在不动 UI/交互前提下证明等价的规则保留原实现，并在下文逐项登记。

## A1 纯函数与复制

| 编号 | 处理                                                                                                                                                           | 文件                                                                                                                                                      | 验证                                                                                                                                                  |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| F03  | 试点抽取查询值读取 `readQueryText`：数组取首项、字符串裁剪、缺失返回空串                                                                                       | `src/utils/queryValue.ts`；`OperationAuditList.vue`、`TraceDiagnostic.vue`、`ExecutionLogsTab.vue`                                                        | `queryValue.test.ts` 覆盖字符串/数组/空值；`TraceDiagnostic.test.ts` 覆盖初始化和路由数组值同步                                                       |
| F01  | 抽取 `isSelfApprovalBlocked`，显式传审批类型、申请人和身份对象，保留 `username ?? userId` 回退顺序                                                             | `src/utils/approvalPermission.ts`；`GeneralApprovalsTab.vue`、`MApprovals.vue`                                                                            | `approvalPermission.test.ts` 覆盖本人、他人、缺失身份、空字符串回退顺序、非自助审批；既有审批上下文测试通过                                           |
| F02  | 新增原生写入 `writeClipboardText` 与共享降级 `copyText`；`useCopy`、`CopyButton` 复用降级；`ErrorBoundary`、`JsonSyncPanel` 只复用原生写入以保持原本无降级行为 | `src/utils/clipboard.ts`、`src/composables/useCopy.ts`、`CopyButton.vue`、`ErrorBoundary.vue`、`JsonSyncPanel.vue`                                        | `clipboard.test.ts` 覆盖 API 缺失/拒绝、降级 false/抛错与节点清理；`useCopy.test.ts`、`CopyButton.test.ts` 覆盖空值、提示、埋点、计时器和降级失败反馈 |

> F02 保留项：`src/utils/errorToast.ts`、`src/layout/composables/useHeaderLogic.ts`、`src/layout/DefaultLayout.vue`、`src/components/table/SavedFiltersMenu.vue` 仍有独立的复制调用或错误提示降级实现，因其提示/埋点契约与 `copyText` 不同，本轮未纳入 F02，登记为后续复用候选。
| F04  | 抽取 `sanitizeMermaidId` 到工作流共享工具                                                                                                                      | `src/utils/mermaidId.ts`；`WorkflowMiniDag.vue`、`WorkflowMermaidViewer.vue`                                                                              | `mermaidId.test.ts` 对中文、标点、数字开头、下划线和空串做精确输出对照；既有 DAG/渲染测试通过                                                         |
| F05  | `parseMs` 从 `timetable.ts` 导出复用，保留 `Date.parse` 与无效值返回 `null`                                                                                    | `src/utils/timetable.ts`、`src/views/monitor/stepTimeline.ts`                                                                                             | `timetable.test.ts` 覆盖时间戳 0、时区偏移和无效日期；既有 `stepTimeline.test.ts` 通过                                                                |
| F06  | `useLocale` 增加 `toggleLocale()` 返回新语言，四个入口各自保留提示                                                                                             | `src/composables/useLocale.ts`；`useShellKeyboardActions.ts`、`LayoutHeader.vue`、`MobileAppBar.vue`、`Login.vue`                                         | `useLocale.test.ts` 覆盖切换、持久化、同语言不重复写入；入口测试通过且未增加额外提示/调用                                                             |
| F07  | `readActiveTenantIdOrNull` 显式封装读取失败返回 `null`，普通读取仍抛错；`optionalText` 移入 `utils/text`                                                       | `src/utils/tenantContext.ts`、`src/utils/text.ts`；`useJobBundleRecovery.ts`、`TenantCopyConfigDialog.vue`、`FileTemplateList.vue`、`queueConfigForms.ts` | `tenantContext.integration.test.ts` 覆盖读取失败与普通抛出；`text.test.ts`、模板校验/队列校验/配置恢复测试通过                                        |

## A2 组件逻辑

| 编号 | 处理                                                                                                             | 保留边界                                                                                                                                        | 验证                                                                                                                                               |
| ---- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| C01  | 新增 `useFormOverlayController`，共用自动脏检测、关闭确认、`beforeClose`、取消、提交守卫、打开聚焦与关闭焦点恢复 | 不引入 `useDirtyForm` 的新监听或租户钩子；FormDialog/FormDrawer 保留原组件和选择器                                                              | `FormDialog.test.ts`、`FormDrawer.test.ts` 增加未保存确认拒绝/确认、附加 `beforeClose` 判断；既有保存中、取消、只读和插槽测试通过                  |
| C02  | 新增 `useSystemStatusPage`：状态展示映射、离线轮询、恢复目标解析、登录恢复；两端页面共用                         | 保留桌面 loading/muted 展示、移动端 `isOfflineEmpty` 判定、各自回跳目标（桌面原路径、移动仅 `/m/` 否则 `/m/ops/summary`）、各自路由名和登出顺序 | `useSystemStatusPage.test.ts` 覆盖展示分组/色调/文案、轮询启停与重复 ensure、401 恢复/非 401/已登录恢复与调用顺序；`SystemStatusPage.test.ts` 通过 |
| C03  | 新增 `dispatchDiagnosisAction`，统一分派导航/提示并保留缺失目标不派发                                            | 三张卡片的内容、权限、图标、事件签名不变                                                                                                        | `aiDiagnosisAction.test.ts` 覆盖每次只派发一次、参数翻译、缺失目标/提示 key；三张卡片既有测试通过                                                  |
| C04  | 新增 `createInspectorDraftFlush` 与 `usePlusAppendDrag`（含 5px 判定）                                           | 四个节点表单字段/校验/连线/撤销独立；三节点只共享点击与拖拽判断                                                                                 | `inspectorDraftFlush.test.ts`、`usePlusAppendDrag.test.ts`；`GatewayNodeForm.test.ts`、`JobNodeForm.test.ts`、`WorkflowDesigner.test.ts` 通过      |
| C05  | 新增 `useMobileSearchToggle`，可选 `keyword` 分支保留“关闭清空”和“关闭保留”两组语义                              | 不新增 watcher 或查询；关闭先清关键词再收起，打开后 `nextTick` 聚焦                                                                             | `useMobileSearchToggle.test.ts` 覆盖两组行为；五个移动页面相关测试通过                                                                             |

## A3 样式复用

| 编号 | 处理                                                                                                                                                                                                             | 保留依据                                                                                                                                                                                                              |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S01  | 逐变量比对 `tokens.css` 与 `tokens-handoff.css` 的选择器、主题、密度与覆盖顺序；删除 `tokens.css` 中与 `tokens-handoff.css` 后续同选择器覆盖或与 `:root` 默认值等价的 230 条重复声明（`:root` 138、`html.dark` 83、紧凑 9），并清理失效注释 | 保留 `tokens-handoff.css` 未定义的 42 条基础补充、4 条深色补充与 5 条紧凑覆盖；`--color-stage-*` 等设计色板当前无 src 消费方但保留登记；用脚本在明暗 × 紧凑 × 4 主色 × 矮屏共 32 个上下文对比，所有变量最终值差异为 0 |
| S02  | 删除 10 个组件/全局文件中重复的 `.sr-only` 本地声明，统一使用 `app.css`；AI 专属 `.ai-panel__sr`、`.bubble__meta-sr` 语义类保留                                                                                  | 已核对 scoped 规则与页面其他选择器的覆盖关系；对 `.diag-harness__kb-code`、`.diag-harness__code-sub`、按钮图标 `:deep` 等高权重规则逐一比对，最终计算属性不变                                                         |
| S03  | 新增 `src/components/ai/aiPickerTrigger.css`，三个选择器的带标签触发器与 hover 通过共享 scoped CSS 复用                                                                                                          | 三个组件保留原选择器、内容、限制、事件与 DOM；共享文件以 scoped 方式被各组件引用，未扩大作用域                                                                                                                        |
| S04  | 新增 `src/components/common/banner-base.css`，共用横幅外层、图标容器、文案行与移动端折行基础样式                                                                                                                 | 严重程度、按钮尺寸、关闭/倒计时/消失策略仍留在各组件；NoTenant/Password 的 CTA 与 Degradation 的操作区差异未合并                                                                                                      |
| S05  | 扫描并复核 130 组跨文件 CSS 声明序列（含单行截断、flex 行、圆点、分隔线等）                                                                                                                                      | 固定 `8px`/`12px` 与流体 `--space-sm`/`--font-size-xs` 不等价；多数重复为不同语义局部布局，新增公共类会改变 scoped 权重/选择器或需改模板，按红线保留原值，不新增视觉档位                                              |

## 文档与索引

- 将方案文档及索引登记到 `docs/README.md`、`docs/engineering/README.md`，并同步说明 `tokens.css` 的补充层角色到 `docs/engineering/design-tokens.md`。
- 方案原文中的未提交并行方案链接改为文字引用，避免基于 `main` 的工作树出现死链；数据响应式方案由对应工作线单独维护。
- 根 `CHANGELOG.md` 补充不改变 UI/交互的公共能力治理说明。

## 验证证据

最终验证记录（2026-12-22，工作树 `fix/frontend-reuse-governance`）：

- `npm run verify:local` 首次完整运行：lint、typecheck、i18n、API drift、编码、注释、架构、环境变量、可维护性、调用现场可读性及正反例、基线扩张、fixture 事实来源、类型检查范围正反例、测试报告汇总、UI 复杂度、CSS Token（含正反例）、UI 反模式（含正反例）、workflow、shell、脚本元数据、gitleaks 扫描范围、测试隔离、flaky/diff 覆盖率、上线准入、SBOM/许可证、Vitest 单测与覆盖率（522 个文件、2909 个用例通过）、Vite 生产构建、bundle 体积预算、npm audit 均通过；当时仅 `check:docs`、`check:changelog` 因本报告与 CHANGELOG 尚未落盘失败。补齐文档后，`verify:local` 静态门禁复跑至 `check:changelog` 全部通过；无并发单独执行 `npm run test:unit` 再次 522 个文件、2909 个用例全部通过。第二次整链运行在并行 Playwright 巡检负载下出现个别用例超时并被 600s 外层超时中止，未计为通过。
- `npm run check:docs`、`npm run check:changelog`：补齐本文与根 `CHANGELOG.md` 后通过。
- Token 等价脚本：32 个主题/密度/主色/矮屏上下文，`tokens.css` 清理前后最终变量值 0 差异。
- 针对性测试：F01–F07、C01–C05、S02–S04 相关测试与新增测试全部通过；完整 Vitest 覆盖率运行见上。
- `npm run check:ui-harness`：3 个用例通过（桌面多视口/主题、移动端范式、axe-core 抽检），`playwright-report/ui-invariant-summary.json` 记录 `routesChecked=25`、`violationCount=0`；仅代表 Mock 巡检。
- `npm run test:e2e:visual`：失败，登录页截图差异 40720 像素（4%）。在同一机器对未修改的 `main` 工作区运行结果完全相同（40720 像素，actual 截图 SHA256 同为 `d9f3620f...71c3e`），属于既有基线/渲染环境漂移，不是本轮引入；未更新截图基线，留待 A4 在目标平台核对。
- 真实环境未验项：真实后端审批权限、离线登录恢复、移动端剪贴板、真实浏览器 1280×720 / 1440×900 / 1920×1080 / 390×844 × 明暗 × 中英文 × 三档密度的完整视觉对照。现有 Mock 巡检/登录视觉基线不能替代这些证据。

## 回退点

- 纯函数与组合逻辑按模块独立回退：恢复领域内原实现并删除对应共享文件即可，互不耦合。
- 样式抽取通过独立 CSS 文件与 `<style scoped src>` 接入；如目标环境发现视觉差异，移除对应组件的共享 style 引用并恢复原声明即可回退，不改变其他组件。
- Token 清理仅涉及 `tokens.css` 中被覆盖的重复声明，回退 `src/styles/tokens.css` 即可恢复原定义顺序。

## 手机端整改补充（2026-12-22）

在 A0–A3 基础上按方案「手机端整改｜公共组件、样式与工具方法」补齐 MA1–MA7；红线仍为不修改 UI 和交互。工作树实现、主分支合入与真机验收分别记录，未复制第二份同名函数，也未覆盖主仓独立的审批提示变更。

| 编号 | 处理与文件                                                                                                                                                                                                                                                                           | 保留 / 验证                                                                                                                                                                                                          |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MA1  | `MApprovals.vue` 继续使用 F01；`MCatchUpPanel.vue` 改用 `usePermission().canAccess('OPERATOR')`，保留 `useWriteAvailability` 与独立批量/单笔流程                                                                                                                                     | 新增 permission 切换隐藏操作测试；既有补跑状态、租户竞态、维护冻结与写入锁测试通过；不替代后端授权                                                                                                                   |
| MA2  | `MExecutionLog.vue` 使用 `readQueryText(route.query.traceId)` 并补数组/裁剪/路由同步测试；`MWorkflowViewer.vue` 使用 `useEnumLabel({ emptyText: '?' })`；`useMobileShare.ts` 原生复制改用 `writeClipboardText` 并补失败提示测试；移动列表直接调用 `fmtDatetime`，移除重复 `fmt` 包装 | 保留复制成功/失败提示、埋点、分享降级、Trace 完整展示与时区；一维字符串、数组、空值和长 Trace 测试通过                                                                                                               |
| MA3  | `MSystemStatus.vue` 复用 `useSystemStatusPage` 的展示、轮询、恢复目标与登录恢复；新增 `MSystemStatus.test.ts` 验证离线面板和仅允许 `/m/` 回跳及恢复清理 query                                                                                                                        | 保留独立离线页、`useTenantSwitch`/`useTenantReload`/`useTenantRequestScope`、写操作取消独立逻辑；`MobileNotificationSetting.test.ts` 订阅/撤销/设备绑定测试通过，不执行真实推送                                      |
| MA4  | `MWorkflowViewer.vue` 的 `sanitize` 并入 `sanitizeMermaidId`，补充中文/数字前缀节点映射与点击测试；新增 `mobileJobStatus.ts` 统一作业列表/详情状态语义色并测试；新增 `mobileJobTarget.test.ts`                                                                                       | 保留移动图全屏详情、返回、键盘路径和 `mobileCardTone` 移动专属类名；桌面类名未传入移动                                                                                                                               |
| MA5  | `MWorkflowRuns.vue` 接入 `useMobileSearchToggle`（关闭保留关键词），新增 `MWorkflowRuns.search.test.ts` 验证焦点、关闭释放与重开保留关键词；其余列表接入既有共享能力                                                                                                                 | 五个来源页面继续区分关闭清空与保留关键词；使用共享 `useMobileTopSearch`/`MSearchBar`/`mobileSearchUtils`/`MPickerSheet`/`MSkeleton`/`MPullRefresh`/`useWalletStack`；叠卡正文 `inert` 与 `aria-hidden` 保留          |
| MA6  | 复核 `mobile-tokens.css`、`mobile-common.css` 与 `MobileLayout`/`MobileAppBar`/`MobileTabBar`/`MInstallHint`/`MobileNotificationSetting`；更新 Token 权威源注释，复用全局 `.sr-only` 与横幅基础样式                                                                                  | 安全区、触控尺寸、移动字阶、卡片、动效、底栏和玻璃材质保留移动 Token；未批量用桌面间距替换移动常量；CSS Token/UI 反模式门禁与 UI Harness 通过                                                                        |
| MA7  | 新增 `mobileFocus.ts` 共用焦点捕获与连接态归还，`useMobileDialogFocus`、`MActionSheet` 接入；补充重复打开、作用域停止、焦点归还与监听清理测试；`MPickerSheet` 保持既有不自动聚焦行为并补重复打开清空搜索/Esc 关闭测试；`useMobileShare` 复用原生剪贴板写入                           | `MobileAppBar` 账号面板与 `MWorkflowViewer` 节点详情继续共用 `useMobileDialogFocus`；`useMobileSheetGesture` 仅 AI 底部 Sheet 保留；`MActionSheet` 确认顺序、Esc、并发替换与焦点归还保持；触摸与系统授权仍需真机确认 |

### 手机端验证补充

- 定向测试：`mobileJobStatus`、`mobileJobTarget`、`mobileFocus`、`MPickerSheet`、`MWorkflowRuns` 搜索、`MSystemStatus`、`MExecutionLog` 搜索、`MWorkflowViewer` 上下文、`useMobileDialogFocus`、`MActionSheet`、`useMobileShare`、`MCatchUpPanel`、`MApprovals`/`MWorkers`/`MAlerts`/`MFileList`/`MOutbox`/`MJobInstances`/`MJobInstanceDetail`、`MobileNotificationSetting`/`MobileTabBar` 等移动相关测试全部通过。
- 静态门禁：`npm run typecheck`、`npm run lint:check`、`check:css-tokens`、`check:ui-antipatterns`、`check:architecture`、`check:readability-calls`、`check:ui-complexity`、`check:maintainability`、`check:comments` 通过；`npm run build:fast` 通过。
- 全量单测：`npm run test:unit` 通过，528 个测试文件、2923 个用例全部通过（含本次新增移动端测试）。
- 文档与巡检：`npm run check:docs`、`npm run check:changelog` 通过；`npm run check:ui-harness` 3 个用例通过（Mock 巡检，`routesChecked=25`、`violationCount=0`）。
- 未验项：真机触摸手势、系统原生分享/剪贴板授权、真实 Web Push 订阅撤销、布局方案 15 页与数据方案 MD1–MD5 的联合真实验收、以及移动端 390×844 完整视觉矩阵仍待目标环境完成；本轮不把 Mock 巡检或单测当作真机验收。


## A5 基础控件与原子样式治理补充（2026-12-22）

依据[基础控件和样式复用粒度复核](2026-12-22-control-style-reuse.md)与方案 §3.4 实施 AT01–AT06；默认定义、局部覆盖、调用页面和前后计算样式均按审查时点对照，红线仍为不修改 UI 和交互。未新增全局万能工具、全局状态或表格抽象；公共样式继续由 `src/styles/` 与移动共享样式维护，公共层未导入页面层。技术细节与前后证据统一记录在[样式等价证据 JSON](assets/control-style-reuse-2026-12-22/style-equivalence-evidence.json) 与[对照截图目录](assets/control-style-reuse-2026-12-22/)。

| 编号 | 处理与文件 | 保留 / 变体理由 | 桌面与手机样本及验收 |
| --- | --- | --- | --- |
| AT01 按钮 | `src/styles/app.css` 新增 `.button-row--gap .el-button.el-button + .el-button { margin-left: 0 }`；25 个 Vue 文件、31 处实际按钮容器模板加入 `button-row--gap` 并删除局部等价相邻按钮左距规则（含 `RowActions`、`ProPagination`、`AutoDismissBannerActions`、`JsonTextareaInput`、`StepActionFooter`、`OpsFilterToolbar`、`ListPageQueryBar`、各向导/诊断/配置页脚）。另将 `ConfigReleaseList` 的 `.cr-panel__actions`、`ConfigSyncTab` 的 `.sync__foot-secondary`/`.sync__foot--target` 与 `OpsFilterToolbar` 移动宽屏规则纳入等价 `margin-left:0`，清理无消费者规则（`JobInstanceDetail.css` 的 `.action-group`、`WorkerManagement.css` 的 `.wk-tabs--worker-only`），合并 `mobile-common.css` 的重复 `.m-btn` gap 声明并删除 `MApprovals`/`MWorkers` 重复 `.m-load-error .m-btn` 规则 | 手机 `.m-btn` 的语义色、尺寸、卡片/图标按钮、链接按钮与危险操作保留；`UserBatchProvisioningDialog.vue` 的 `.batch-toolbar .el-button` 仅在 `<=600px` 生效，保留未迁移以维持桌面默认间距 | 桌面 `/monitor/job-instances` 搜索/刷新/重置按钮、`/observability/outbox`、`/approvals` 批量/行操作；手机 `/m/outbox`、`/m/approvals`、`/m/workers`。浏览器事件对照：桌面搜索按钮单击产生与基线一致的请求序列；手机 Outbox 失败态重试按钮单击仅发起 1 次请求并恢复列表（`AT01-*` 事件对照为相等） |
| AT02 下拉框 | `src/layout-mobile/styles/mobile-common.css` 将 `.mobile-layout .el-input__wrapper` 与 `.el-select__wrapper` 的基础、暗色、聚焦声明合并为共享规则，select 仅保留 `font-size:14px` 与 `background` transition；`MyAccount.vue`、`Login.vue` 删除与全局 `--radius-input`/`--radius-button` 等价的重复圆角声明 | `MetaSelect`、`TenantSelect`、桌面 `el-dropdown` 与手机 `MPickerSheet` 的选值/操作语义、Teleport 挂载和关闭后焦点保持不变；不强行合并不同弹层行为 | 桌面 `/approvals` 的 `MetaSelect`、`/monitor/job-instances` 的 `jobCode` 下拉、`/observability/outbox` 状态下拉；手机 `/m/files` 状态 PickerSheet、`/m/outbox` 账号面板租户 PickerSheet。浏览器事件对照：键盘 ArrowDown+Enter 选中、清空后请求参数与焦点保持一致；基线/当前 picker 事件结果相等 |
| AT03 输入框 | 同上合并移动输入/下拉共享 wrapper；`MExecutionLog.vue` 合并重复 `.m-trace-search .el-input__wrapper` 块并保留 `!important` 优先级以维持原有覆盖关系；`TenantPackageImportWizard.css` 删除父组件 scoped 无法命中的 `.error-row-editor__label`/`--flagged`/`--more` 重复声明（组件内 scoped 规则保留）；`JsonSyncPanel.vue` 的 `8px` 改用 `var(--radius-control, 8px)` | `TraceIdInput`、`TenantIdInput`、`MSearchBar` 的业务输入处理、IME 组合、Enter、校验、自动填充、清空与焦点均保留；登录/账号页只去掉冗余声明，不改变全局 8px 语义 | 桌面 `/approvals` 关键字输入、手机 `/m/logs` Trace 输入、`/m/jobs` 搜索栏、`/m/approvals` 搜索栏。浏览器事件对照：输入 `trc-e2e-123`/`APR-2026` 回车后请求 query 与基线一致，`/m/logs` 圆角仍为 `999px`；既有输入法/清空单测继续通过 |
| AT04 Tab | `src/styles/app.css` 新增 `.pill-tabs.single-mode > .el-tabs__header { display: none; }`；`FileTemplateList.css`、`QueueConfig.css` 删除局部 Tab 头隐藏规则；`SchedulerSnapshot.vue` 删除冗余 `snapshot-primary-tabs` 内容隐藏规则及模板类；`ObservabilityQueryTabs.vue` 删除与全局 `.pill-tabs .el-tabs__content { padding-top:2px }` 重复的局部规则；`WorkerManagement.css` 删除无消费者 `.wk-tabs--worker-only` | 一级 `pill-tabs`、二级 `sub-tabs-underline`、`detail-tabs` 与移动 `.m-tabs` 分组保留；路由同步、徽标、键盘左右切换和局部横滑逻辑未改 | 桌面 `/approvals`、`/ops/summary?tab=daily`、`/monitor/job-instances/20000` 详情、`/scheduler/snapshot`、`/files/channels`、`/governance/queues`；手机 `/m/outbox`、`/m/approvals`。浏览器事件对照：审批 Tab 点击后 URL 为 `?tab=catch-up`、左右键回到 `?tab=general`、激活项与焦点文本一致；手机 Outbox 点击筛选后激活项与卡片数一致；前后相等 |
| AT05 圆角 | 逐项分类 `999px`：`src/styles/app.css`、`element-override.css` 与桌面组件改为 `var(--radius-pill)`；`src/layout-mobile/**`、`src/views-mobile/**` 改为 `var(--m-radius-pill, 999px)`。额外将移动表单 wrapper/下拉弹层 `12px` 改为 `var(--m-radius-md, 12px)`，`JsonSyncPanel` 的 `8px` 改为 `var(--radius-control, 8px)`。核对 `--radius-pill:999px` 在 `:root`、`--m-radius-pill:999px` 仅在 `.mobile-layout` 定义，Teleport 到 body 的元素保留回退值 | 剩余 106 处直接 `999px` 逐条核对为圆点、圆形头像/图标按钮、进度条轨道/填充、滚动条、骨架占位、强调条、时间线刻度、滑动指示条、图形节点等，保留原语义不强行替换 | 桌面 `/monitor/job-instances`、`/approvals`、`/m/files` 对应圆角计算样式前后一致；手机 `/m/logs` wrapper 为 `42px` 高、`999px` 圆角；Teleport 的 `MPickerSheet` 在 body 下 `--m-radius-pill` 为空、选项 `border-radius:12px`、选项标签 `border-radius:999px` 回退生效；`MobileAppBar`/`FloatingBulkBar` Teleport 场景仍可用根变量或回退值 |
| AT06 分割线 | `src/styles/app.css` 新增 `.toolbar-divider`、`--strong`（`var(--color-border)`）、`--inline`（`display:inline-block;margin:0 2px;flex-shrink:0`）；`LiveMonitorBar`、`FloatingBulkBar`、`ListPageQueryBar`、`OpsFilterToolbar` 模板加入类名，scoped 仅保留各自高度与边距/隐藏规则，保留 `LiveMonitorBar` 12px、`FloatingBulkBar` 14px、`ListPageQueryBar` 16px、`OpsFilterToolbar` 18px | 原边距、颜色、`<=720px` 隐藏与工具栏上下文独立处理；未将分组标题、卡片边框与工具栏分隔线混用 | 桌面 `/monitor/job-instances` 的 `ListPageQueryBar` 竖线 `1×16px`、`rgb(229,235,241)`、`margin:0 2px`，前后一致；隔离挂载四个工具栏组件验证 `LiveMonitorBar` 12px/`FloatingBulkBar` 14px（Teleport 到 body）/`ListPageQueryBar` 16px/`OpsFilterToolbar` 18px，颜色、宽度、边距和几何前后相等；`/observability/outbox`、`/ops/summary` 与移动样本无分隔线回归 |

### A5 验证补充

- 静态与构建门禁：`npm run typecheck`、`npm run lint:check`、`npm run build:fast`、`npm run check:css-tokens`（416 文件/616 变量）、`npm run check:ui-antipatterns`（372 Vue）、`npm run check:maintainability`、`npm run check:architecture`、`npm run check:readability-calls`、`npm run check:docs`、`npm run check:changelog`、`npm run check:i18n`（8423 keys）通过。
- 单测：`npm run test:unit` 通过，528 个测试文件、2923 个用例全部通过；先前 4 个套件失败经定位为 Vitest 5 `fsModuleCache` 缓存旧 `.vue` 转换结果，执行 `npx vitest run --clearCache` 后恢复，未修改业务代码。
- UI/无障碍巡检：`npm run check:ui-harness` 3/3 通过（桌面多视口/主题、移动端范式与叠卡、axe-core 抽检；`routesChecked=25`、`violationCount=0`）；属于无后端 Mock 巡检，不替代真实设备与真实后端验收。
- 同机双服务对照：基线 `bcc13dc3f` 与当前工作树分别在同一机器、固定时钟和 Mock 夹具下运行，覆盖 26 个页面/状态组合（含 1440×900、1280×720 暗色紧凑、1920×1080 英文、390×844 明暗与弹层打开态）。`style-equivalence-evidence.json` 记录：计算样式/盒模型非预期差异 0 项，仅存在预期新增的 `button-row--gap`/`toolbar-divider` 类名差异；9 组浏览器事件对照（按钮单击、下拉键盘/清空、输入回车、Tab 点击/键盘、Teleport PickerSheet）前后相等。26 个对照中 21 个逐像素相同，5 个仅有极微小差异：`/ops/summary` 429 像素（0.0331%，最大通道差 6，位于图表/动态区域），其余 4 个为 2–3 像素（≤0.0002%，最大通道差 1）的抗锯齿/非确定性渲染差异；未通过改截图掩盖差异。
- 对照截图：`docs/reports/assets/control-style-reuse-2026-12-22/` 保存 24 组基线与当前全页 PNG（桌面明/暗/紧凑/英文、移动明/暗、弹层与搜索打开态），并附 `style-equivalence-evidence.json`、`events.json`、`isolated-components.json` 字段来源（后两者内容已并入证据 JSON）。
- 既有基线漂移：`npm run test:e2e:visual` 登录页字节差异仍为既有环境/基线漂移（与 `main` 未修改工作区一致），本轮未更新截图基线；真实后端审批权限、离线登录恢复、移动端剪贴板与目标设备完整视觉矩阵仍未在本轮 Mock/单测中验收。
- 回退点：AT01 移除 `button-row--gap` 公共规则并恢复各组件局部 `el-button + el-button` 规则即可；AT02/AT03 回退 `mobile-common.css` 的合并块及 `MExecutionLog`/`MyAccount`/`Login` 的声明；AT04 回退 `app.css` 的 `.pill-tabs.single-mode` 全局规则并恢复 `FileTemplateList.css`/`QueueConfig.css` 等局部规则；AT05 回退对应 `var(--radius-pill)`/`var(--m-radius-pill, 999px)`/`var(--m-radius-md, 12px)`/`var(--radius-control, 8px)` 为原像素值（全局 Token 定义本身未改）；AT06 移除 `.toolbar-divider` 三个全局规则并恢复四个组件 scoped 声明即可，单项回退互不耦合。

## 深度复核校正（2026-12-22）

- 清理 `docs/README.md`、`docs/engineering/README.md`、`docs/engineering/design-tokens.md` 的整表格式化噪音，仅保留方案/报告索引与 Token 权威源说明的语义新增。
- 校正 S01 记录与 `tokens.css` 注释：230 条删除包含与 `:root` 默认值等价的紧凑声明（如 hover 变量），并非全部被 `tokens-handoff.css` 同选择器覆盖；32 个上下文最终变量值仍为 0 差异。
- 校正 MA3 记录：`MSystemStatus.test.ts` 验证离线面板恢复目标与 `/m/` 回跳、恢复 query 清理，未声称触发真实重试。
- 登记 F02 保留项：`errorToast.ts`、`useHeaderLogic.ts`、`DefaultLayout.vue`、`SavedFiltersMenu.vue` 的复制/降级实现因提示与埋点契约不同未纳入本轮，留作后续复用候选。

复核后执行 `npm run verify:local`（含全量 Vitest 覆盖率、lint、typecheck、i18n、API drift、治理门禁、构建与 bundle 预算）通过；真机/真实后端与目标环境视觉矩阵仍为 A4 待验。
