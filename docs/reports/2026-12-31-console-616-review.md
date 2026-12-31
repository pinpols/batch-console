# 前端增量审查 · 2026-12-31

阶段记录。基线 #615（9139dfd3）至 #616（7ace26b2）、#617 分支 dac41548 和审查期间由暂存转为本地提交 7461aefc 的 103 个文件，去重共 234 个文件。按变更清单定位，重点抽查 CI、代理、表格、原子任务、API Key、工具箱和 JSON 展示。建议修正以下问题并补回归，未实施业务修复。

## P2 发现

1. #616，scripts/check-diff-coverage.mjs 第 153–179、263–289 行。以 src/utils/operationsToolkit.ts 第 143 行构造单行差异并传入空覆盖率对象，computeDiffCoverage 返回 total=0、percent=100、passed=true。多行赋值只标记第 142 行声明起点。建议识别初始化表达式的执行行，为仅修改续行的情况补测试。
2. #617，src/components/table/installGlobalTableOverflow.ts 第 182、200 行。表格根节点冒泡监听晚于 Element Plus 的 tr 点击。工作流定义抽屉第 147 行绑定打开运行，长运行编号被标记截断后点击会先打开运行再请求浮层。已用 DOM 验证冒泡顺序，未做浏览器页面复现。建议在捕获阶段限定处理截断文本，验证其他列仍能跳转。
3. 7461aefc，src/views/system/ApiKeyList.vue 第 608–640 行。提交 A 后编辑 B，A 回包无条件取消当前编辑，丢失 B 草稿。按租户、对象和编辑会话匹配后再清理，补延迟响应测试。
4. 7461aefc，src/components/tools/TimezoneConverterPanel.vue 第 167、197 行。纽约 2026-11-01 的 05:30Z 和 06:30Z 均转为 01:30:00，反算无法同时正确。保留粘贴的绝对时间直接转换，手动编辑后才按本地时间解析。
5. #617，src/components/common/RawJsonDisclosure.vue 第 106–145 行。字符串输入先解析再序列化，复制作业默认参数时大整数会变成带引号的字符串。已核对 json-bigint 行为。原文复制应直接使用传入字符串，预览单独格式化。

## 验证边界

变更涉及的 Vitest 20 文件 129 项通过。脚本测试 94 项中 93 项通过，真实 Nginx 测试因 OrbStack Docker 套接字拒绝访问失败。类型、OpenAPI 漂移、语言包、UI 反模式、CSS 令牌检查通过。暂存区在审查中变化，以上为分阶段结果。未验证完整 CI、容器启动、真实后端、桌面与移动浏览器、真机、各角色和明暗主题。八项原则中操作一致性、状态反馈、输入保护和任务连续性有上述缺口，其余未做全链路验收。

## 2026-12-31 第二轮复核

远端 #616 已合并，#617 打开且 head 为 dac41548。7461aefc 只在本地。以下编号沿用本报告正文。共六项 P2，其中一项为已有门禁缺口，五项为功能问题。

- 第 1 项归因修正。#615 对无覆盖记录的文件直接跳过。#616 已改善该情况，但仍漏算续行。以同一个文件、空覆盖对象、70% 阈值分别模拟仅改第 142 和 143 行，前者 0/1 未通过，后者 0/0 折算 100% 通过。这是构造的单行差异，不能推断实际 PR 覆盖率为 100%。
- 第 2 项使用真实 Element Plus 表格和全局插件，在 jsdom 模拟单元格可用宽度 80、内容宽度 145。单击一次后浮层可见且行点击计数为 1。未验证真实浏览器页面导航。
- 第 3 项模拟两个 API Key，延迟 A 的 PATCH 返回，输入 B 的草稿后释放 A，B 的输入框消失。
- 第 4 项调用实际转换函数，两次均得到 06:30Z，第一项偏晚一小时。
- 第 5 项挂载 RawJsonDisclosure，拦截复制参数，确认 9007199254740993 从数字变成字符串。TextInspectCard.vue 第 174–178 行在原文模式使用 formattedJson，存在同类问题。
- 新增第 6 项。剪贴板失败反馈错误。模拟 copyText 返回 false，RawJsonDisclosure.vue 第 145 行仍展示成功图标。静态追踪发现 AtomicTaskTypeCenter.vue 第 611 行也忽略布尔值并提示成功，TextInspectCard.vue 第 178 行未等 useCopy 返回就显示成功图标，可能与失败提示同时出现。应在返回 true 后才显示成功，失败时保留内容供手动复制。

四个临时 Vitest 反例均触发预期的缺陷断言，其中原文复制用例同时验证类型与失败反馈。已清理临时文件。建议将反例纳入修复回归。未修改业务代码，上一轮容器与真实环境验证限制仍适用。

## 2026-12-31 第三轮全量深扫与容器/浏览器/跨仓实测补充

本轮在不修改任何业务源码的前提下，补齐了前两轮未覆盖的 **234 个变更文件逐域深扫**、**配对后端 `../batch-platform` 契约联查**、**真实 Docker Nginx + 14 条 SSE 无缓冲回归**、**Chromium 无后端 UI 不变量与 axe 巡检**、**生产构建与 9 项 Bundle 体积预算**，以及 **视觉回归基线只读对比**。

### 一、对前两轮 6 项 P2 的独立复核与扩面修正

1. **#1（`#616` `scripts/check-diff-coverage.mjs:153-179, 263-289`）确认**：`collectExecutableLines` 仅对声明首行调用 `markStartLine`，未命中 `coverage-final.json` 的核心文件若只改动多行初始化续行会漏计。补充实测：对今晚实际变更运行关联单测后，`computeDiffCoverage` 实测为 `63/74 = 85.14% >= 70%`（通过）。
2. **#2（`#617` 表格长文本点击与行点击冲突）确认并扩面**：除 `installGlobalTableOverflow.ts:182, 200` 冒泡晚于 `<tr @row-click>` 外，`src/components/common/TableTextCell.vue:25, 157-164` 的 `hasHiddenStructuredDetail` 包含恒真项 `entries.length > 0 || items.length > 0`，导致即使单元格内键值已 100% 展示无隐藏字段也强制启用 `@click.stop`，在 `ExecutionLogsTab.vue:73,129` 与 `DeadLettersTab.vue:100,144` 等 `SplitDetailInspector` 主从表中点击主摘要列只弹气泡、不切换右侧检查器选中行。
3. **#3（`7461aefc` `ApiKeyList.vue:607-647` 行内重命名竞态）确认并扩面**：除跨行编辑被无条件 `cancelRename()` 抹除草稿外，请求在途期间若列表刷新替换 `allRows.value`，闭包 `row.keyName = nextName` 写入脱离对象会导致“提示成功但表格仍显旧名”，且 `:640` `catch` 未核对 `tenant.tenantId === targetTenantId`，切租户后迟到失败仍误弹报错。
4. **#4（`#617` + `7461aefc` `TimezoneConverterPanel.vue` 时区换算）确认并扩面**：除秋令回拨重复墙上时间偏差 1 小时外，`7461aefc` 将 `dstBadge` 词条改为「夏令时 / DST」后，`:77` 仍仅判断 `v-if="row.offsetVariesThisYear"` 而漏判 `&& row.higherSeasonalOffset`（`operationsToolkit.ts:81`），导致冬季时间（如 `2026-12-31T13:08:59Z`）下纽约（`-05:00`）、伦敦（`+00:00`）被误标橙色「夏令时 / DST」；且粘贴 ISO 时间后切换 `sourceTimezone` 会使顶部保留的原 ISO 字符串与底部重算的 UTC 时刻自相矛盾。
5. **#5（`#617` `RawJsonDisclosure.vue:106-145` / `TextInspectCard.vue:174-178` 原文复制改写大整数类型）确认**：同时若传入字符串 `"null"`，`RawJsonDisclosure` 解析为 `null` 后 `hasPayload` 为 `false` 会将整个组件静默隐藏。
6. **#6（剪贴板失败仍提示成功）确认并扩面至 5 处组件**：除 `RawJsonDisclosure.vue:145`、`AtomicTaskTypeCenter.vue:611`、`TextInspectCard.vue:178` 外，`src/components/common/CopyableText.vue:274-281`（`void copyText(...)` 后同步置 `justCopied = true`）与 `src/components/tools/OttokLauncherButton.vue:225-235`（裸调 `navigator.clipboard.writeText` 未走 `copyText` HTTP 降级）同样存在该问题；`RawJsonDisclosure.test.ts:9` 将 `copyText` mock 为 `Promise<undefined>` 掩盖了契约差异。

### 二、本轮新增发现（按阻断级别与归因分层）

#### A. 跨仓交付与视觉回归门禁阻断（推送/合入前必处理）

1. **[P0 跨仓 CI 阻断] `7461aefc` 依赖未推送的配对后端分支，直接推送将触发 `FE_API_DRIFT` 失败**
   - **证据**：`7461aefc` 提交了包含 `PATCH /api/console/api-keys/{id}` 的 `src/types/api.generated.ts` 与 `src/api/apiKeys.ts`，对应本地 `../batch-platform` 分支 `feature/api-key-rename-2026-12-31`（`bbb3b8033`）。该后端分支尚未推送远端/建 PR，且分支名与前端 `feature/console-ui-polish-atomic-json-2026-12-31` 不同；前端推送后 `scripts/ci/resolve-backend-openapi.sh` 同名分支 404 回退 `batch-platform/main`，`gen:api:check` 必败。
   - **处理顺序**：先推送后端分支并建 PR → 在前端 `#617` PR 描述声明 `Paired-Backend-Ref: feature/api-key-rename-2026-12-31`（或 `Paired-Backend-SHA`）→ 后端先合入 `main` 后再合并前端 `#617`。
2. **[P1 视觉基线阻断] `npm run test:e2e:visual` 实测 6/6 未通过（4 项样式改版像素/尺寸变化 + 2 项选择器/夹具失配）**
   - **证据**：`#617` 与 `7461aefc` 调整了 `login.css`、`ListPageQueryBar` 单行高度（`77px → 43px`）、`ProTable` 底边撑高与危险确认框布局/红按钮（`432×222 → 440×218`），导致 `login-dark-zh.png`、`approval-actions-light-zh.png`、`approval-query-bar-light-zh.png`、`danger-confirm-revoke-api-key-light-zh.png` 尺寸与像素变化；另「作业进度条固定状态」（未找到 `.section-card` 标题）与「手机审批叠卡固定状态」（`.m-wallet-card[aria-expanded="false"]` 计数为 `0`）存在 DOM 选择器失配。须按 `AGENTS.md` 区分既有测试失配与本轮已确认 UI 改版，在目标环境人工复核后再处理基线。

#### B. 今晚新增/暴露的 P1 功能、安全与内存缺陷

3. **[P1 功能回归 · `7461aefc`] `AiMermaidBlock.vue:174-186, 218-232` 新增 `softenFlowchartDiamonds` 击穿 `quoteMermaidNodeLabels` 容错重试**
   - `renderDiagram()` 首次渲染前先将单花括号 `{...}` 改写为双花括号六边形 `{{...}}`；当模型输出未加引号且含 `/ : ( ) ?` 的判断节点（如 `B{耗时 > 30s (超时)?}`）首次解析失败时，`catch` 中 `quoteMermaidNodeLabels`（`src/utils/aiMarkdown.ts:212`）仅匹配单层 `{...}`，对 `{{...}}` 失配后直接放弃重试退化为源码展示；且 `softenFlowchartDiamonds` 未跳过双引号内部文本（会篡改 `A["foo{bar}"]`）。
4. **[P1 离屏 DOM 泄漏与幽灵浮层 · `#617`] `GlobalTableTextPopover.vue:2-12, 70-92` 与 `tableTextPopoverBus.ts:51-57` 永不释放 `state.anchor` 且漏绑 `scroll` 监听**
   - `closeGlobalTableTextPopover()` 仅置 `state.visible = false`，生产代码无任何路径将 `state.anchor` 置回 `null`，导致已卸载 `.el-table` 的 `div.cell` 及整棵离屏表格子树被全局单例长期强引用；`onScrollOrResize` 仅绑了 `window.resize` 漏绑捕获阶段 `scroll`，滚动表体或 SSE/轮询原地换页时浮层悬空或飞至 `(0, 0)`。
5. **[P1 遥测采集业务原文风险 · `#617`] `installGlobalTableOverflow.ts:131-138` 将单元格前 60 字业务原文写入 `role="button"` 的 `aria-label`**
   - `src/main.ts:200` 在捕获阶段采集全站 `[role="button"]` 点击并优先读取 `aria-label` 写入 `localStorage` 及上报 `/api/console/telemetry/events`。截断的审批意见、死信报错、AI 提问预览或配置片段点击后会被拼入 `aria-label` 采集上报，违反 `AGENTS.md` 遥测禁采单据原文红线（应与 `TableTextCell.vue:200` 对齐为 `${colTitle}：查看完整内容`）。
6. **[P1 权限与冻结态回归 · `7461aefc`] `MAlerts.vue:141, 154-164, 456-487` 收敛 AI 入口至「更多」后误拦只读角色、维护冻结期与 `ACKED` 告警**
   - 「更多」按钮仍受 `v-if="canMutateConfig && row.status === 'OPEN'"` 与 `:disabled="writesFrozen ..."` 门控，导致：① 有 `AI_ASSISTANT_USE` 但无 `canMutateConfig` 的观察员/审计员彻底失去单条告警 AI 排障入口；② `writesFrozen` 维护期只读 AI 入口被一并禁用；③ 告警点「确认」进入 `ACKED` 后 AI 入口消失（与桌面 `AlertList.vue:218` 不一致）；④ `openMoreActions` 内未按 `canMutateConfig && !writesFrozen` 过滤 `silence` / `close` 写菜单项。
7. **[P1 实时诊断卡矛盾文案 · `7461aefc`] `aiStarterStrategy.ts:161-180` 新增全排空 `onlineWorkers === 0 && drainingWorkers > 0` P0 分支但参数仍传 `{ online: 0, offline: 0 }`**
   - 当执行器全部处于排空态（`online=0, offline=0, draining>0`）时，向用户渲染 **`在线 0 · 离线 0`** P0 危险卡并向 AI 发送“在线 0 台、离线 0 台”的矛盾排障词，违反 `mobile-ui-paradigm.md` §2.4「不展示误导性的 `0/0` 执行器卡」约束。
8. **[P1 非 HTTPS 崩溃与切文件竞态 · `#617`] `FileInspectorPanel.vue:118-147` 与 `operationsToolkit.ts:174-183`**
   - 局域网 `http://<ip>:<port>` 非安全上下文下 `crypto.subtle` 为 `undefined`，点击计算 SHA-256 抛未捕获 `TypeError` 且无 `catch` 提示；大文件算 Hash 期间点击「更换文件」无文件引用/序号校验，旧 Hash 完成后会覆盖新文件的 `checksum`。
9. **[P1 无标题确认框图标压字 · `7461aefc`] `element-override.css:2330-2392`**
   - `.el-message-box__status` 改为 `position: absolute; top: 18px; left: 22px`，仅给 `.el-message-box__header` 增加 `padding-left: 52px`；在仓库 4 处无 `title` 的 `ElMessageBox.confirm`（`SavedFiltersMenu.vue:157`、`GatewayNodeForm.vue:144`、`NodeInspector.vue:66`、`JsonSyncPanel.vue:225`）中 header 高度塌陷，`22×22px` 图标直接叠压在正文首行文字上。
10. **[P1 工具箱同页签二次打开失效 · `#617` + `7461aefc`] `LayoutHeader.vue:628-636` 与 `OperationsToolkitDrawer.vue:62-69`**
    - `toolkitMounted` 常驻后仅 `watch(() => props.initialTab)`；首次 `openOperationsToolkit('file')` → 弹窗内切到 `'cron'` 关闭 → 再次指定 `'file'` 打开时因 prop 未变不触发 `watch`，错误停在 `'cron'`；无参打开亦未清空旧 `toolkitInitialTab`。
11. **[P1 常驻化放大 5Hz 无限重渲染与加载竞态 · `#617` 重构暴露] `AtomicTaskTypeCenter.vue:130, 543-569, 618-632, 739`**
    - `#617` 将原折叠试配表单提升为常驻左栏主工作台后，模板 `:value="getDraftDebounced(currentSchema.taskType)"` 在每次 render 中清理并重启 200ms 定时器写回新对象引用 `draftSnapshots[taskType]`，导致停留该页期间组件以 **5 次/秒永久循环重渲染**；同时 `load()` 首屏固定双发 `atomicTaskConfigsApi.list`、缺少请求序号防连点刷新乱序，且刷新后若旧 `activeType` 不存在会与 `currentSchema` 失步。
12. **[P1 存量改造区遗留写保护缺口 · `#617` 触及模块] `QuotaPanel.vue:115-137` 与 `AlertList.vue:323-335, 458, 567, 620-628`**
    - `QuotaPanel` 迁入 `.workspace-stage` 的卡片 `<el-switch>` 与编辑按钮缺少 `canMutateConfig` 及 `writesFrozen` 守卫（只读角色可触发 `PATCH` 撞 403）；`AlertList` 翻页栏同时在 `@update:page` 与 `watch([page, pageSize])` 双发请求，且 `captureAlertAction` 调用无 key 的 `actionScope.begin()`，跨卡点击会使在途告警 `actingId` 在 `finally` 中无法释放而永久锁死按钮。

#### C. P2/P3 无障碍、动效降级与三层防线文档同步建议

- **无障碍与键盘焦点（P2）**：
  - `AiAssistantLauncher.vue:165-179` 移动端 `.ai-mobile-deck__dots` 设 `aria-hidden="true"` 但内部 `<button>` 未设 `tabindex="-1"`（违反 WCAG `aria-hidden-focus`），且 `AiAssistantLauncher.global.css` 缺少 `@media (prefers-reduced-motion: reduce)`；
  - `GlobalTableTextPopover.vue` 与 `TableTextCell.vue` 浮层 Teleport 至 `body` 后缺少 `CopyableText.vue` 同款 `Tab` 焦点归位与 `focusout` 收起；
  - `LayoutSidebar.vue:32-64` 拆为两个 `.sidebar-toggle` 并切换 `:inert` 后，键盘折叠/展开会丢失焦点回 `body`，且 `ShortcutPeekOverlay.vue:234` `querySelector` 恒命中隐藏的首个按钮导致收起态 `Alt` 透视不显示 `⌘B` 键帽；
  - `AtomicTaskTypeCenter.vue:63-98` JSON 预览 `<el-popover :teleported="false" :width="440">` 在矮卡片/窄屏下易被 `.atc-card { overflow: hidden }` 裁切；手写 `tablist`/`radiogroup` 缺方向键导航与 `tabpanel` 关联；
  - `element-override.css:988, 1016` 与 `LayoutHeader.css:1007, 1055` 的 `:active { transform: scale(...) }` 选择器权重高于各自 `prefers-reduced-motion: reduce` 覆盖规则，`SidebarStatusPill.vue:678` 与 `AiChat.css:79` 漏配 `reduce`；
  - `ApiKeyList.vue:395` `@copy` 未校验选区完整性（拖选部分字符复制也会解锁一次性密钥弹窗关闭按钮），`:809` `.apikey-rename-trigger` 与 `AtomicRuntimePanel.vue:385` `.atomic-runtime__info-btn` 为 `22×22px`（低于 `24×24px` 命中区红线），`MFileList.vue:711` 双图标按钮缩至 `34×34px`（低于移动端 `40px` 标准）；
  - `StructuredSummaryList.vue:129` 超过 `maxItems: 16` 静默截断无“共 N 项”提示；`SchedulerSnapshot.vue:68, 845` 状态未知时回退 `LiveStatusBadge` 的“定时轮询”文案与无轮询事实不符。
- **三层防线与权威文档漂移（P3）**：
  - **三层防线缺口**：`#617` 与 `7461aefc` 新增 5 项 `check:ui-antipatterns` 规则（#23–#27）、1 项 `check:css-tokens` 规则（`hover-scrollbar-color-jitter`）与 `check:table-widths` 表头对齐检查已同步 `AGENTS.md` 与 `SKILL.md`，但**漏更 `docs/runbook/ci.md:219-220`** 的门禁规则清单；
  - **使用指南与清单漂移**：运维工具改为居中 3 页签弹窗并删除导出命名预览、重试时间线后，`docs/user-guide/operations-tools.md`、`docs/README.md:29`、`docs/user-guide/role-page-matrix.md:33`、`docs/runbook/go-live-readiness-checklist.md:41` 仍保留“右侧抽屉 / 五项能力 / 导出命名预览 / 重试时间线”描述，且 `src/utils/operationsToolkit.ts:185`（`buildRetryTimeline`）与 `src/api/system.ts:156`（`previewFileTemplateName`）已成为无生产调用方的孤立代码；
  - **单文件行数临界预警**：`CapacityProfile.vue` 已达 **`1200/1200` 行**硬上限，`MJobInstanceDetail.vue` **`1199/1200` 行**，`LayoutHeader.vue` **`1196/1200` 行**；`ApiKeyList.vue:536` 表单校验规则未用 `computed` 动态响应语言切换。

### 三、本轮新增实测验证矩阵（区分证据层级）

| 验证项 | 命令 / 范围 | 结果 | 证据层级与边界 |
|---|---|---|---|
| 静态门禁与治理全集 | `lint:check`、`typecheck`（含 `tsconfig.e2e.json`）、`check:i18n`（9306 键）、`check:css-tokens`、`check:ui-antipatterns`、`check:table-widths`、`check:architecture`、`check:maintainability`、`check:readability-calls`、`check:ui-complexity`、`check:comments`、`check:workflows`、`check:ci-parity`、`check:shell`、`check:shell:portability`、`check:script:metadata`、`check:test:quarantine`、`check:test-fixture-sources`、`check:container`、`check:docs`、`check:docs-freshness`、`check:changelog` | **PASS** | 静态源码与治理守卫 |
| OpenAPI 漂移检查 | `npm run gen:api:check`（对照本地 `../batch-platform` `bbb3b8033`） | **PASS（仅本地）** | 远端 `batch-platform` 尚未推送该分支，远端 CI 仍会漂移失败 |
| 治理脚本全量自测 | `scripts/tests/*.test.mjs`（排除 Docker 专项，共 215 项） | **PASS（215/215）** | 门禁正反例单测 |
| 真实 Docker Nginx 与 SSE 反代 | `npm run test:nginx-routing`（`nginx:1.30.7-alpine3.24` 真实容器，含 14 条已注册 SSE 路由首包无缓冲送达与 3 条非流式 `/events`/`/stream` 隔离） | **PASS（22/22）** | 真实 Nginx 容器 + 流式替身（注：`nc -lk` 后台启动与并发连接间建议补端口就绪探针防高负载 CI 抖动） |
| 变更关联 Vitest + 增量覆盖率 | 20 个受影响单测套件（129 项）+ `computeDiffCoverage(origin/main)` | **PASS（129/129，增量覆盖率 85.14%）** | 受控单测（未跑全量 4 分片 Vitest） |
| 生产构建、Bundle 预算与发布兼容 | `npm run build:fast && npm run size && npm run check:release-compat` | **PASS（9/9 预算全过，SW 预缓存 622 项）** | 生产构建静态制品校验 |
| Chromium 多视口 UI 不变量与 axe | `npm run check:ui-harness`（桌面 `1280×720` 暗色 + `820×900` 浅色 29 路由、无租户横幅、移动 `320/390/430/844×390` 明暗/减少动效、R4 英文紧凑、OpsSummary 七视图、axe WCAG 2.0 AA） | **PASS（11/11）** | 无后端 Mock + 真实 Chromium 几何与无障碍巡检 |
| 视觉回归快照基线 | `npm run test:e2e:visual` | **FAIL（0/6）** | 无后端固定夹具 Chromium 截图对比（未更新基线） |
| 真实后端 E2E / 容器整镜像冒烟 / 真机 | `fe-acceptance.sh`、`smoke-docker-image.sh`、物理 iOS/Android 设备 | **未运行** | 需获授权的真实后端环境、完整镜像构建与真机复核 |
