# 移动端 UI、信息架构与交互开发范式

本规范沉淀自 `batch-console` 移动端三轮连续治理与落地实践（信息架构精简、FEUI 打磨与无障碍收敛、卡片视觉美化与物理叠放交互，对应 PR `#432`–`#434`、`#441`–`#443`），作为后续 `/m/*` 页面新增、改版与评审的**长期权威开发范式**。

相关前置规范：

- 设计 Token 与主题基线：[设计 Token 治理](./design-tokens.md)
- 移动端刷新与共享状态：[移动端数据刷新策略](./mobile-refresh-strategy.md)
- 桌面与通用交互约定：[控制台交互约定](./ui-interaction-conventions.md)
- 样式权威源：`src/layout-mobile/styles/mobile-tokens.css`、`src/layout-mobile/styles/mobile-common.css`

---

## 1. 信息架构与全局壳层范式

### 1.1 导航层级与 4-Tab 底部 Dock

- **底部悬浮胶囊 Dock（`MobileTabBar.vue`）固定收敛为 4 个高频值班主 Tab**：`概览 (/m)`、`告警 (/m/alerts)`、`审批 (/m/approvals)`、`任务 (/m/jobs)`。不随意扩增第 5 个主 Tab。
- **高频二级入口从概览页承接**：工作流运行（`/m/workflow-runs`）、文件到达（`/m/files`）、执行日志（`/m/logs`）作为概览快捷入口；Worker 节点合并为紧凑的「Worker 节点健康条」；Outbox 下沉为次级入口并展示重试状态计数。
- **个人偏好分层（对齐 #590 产品决定）**：主题、语言与通知设置统一收归右上角头像快捷抽屉（`MobileAppBar.vue`），支持随处一键切换；展示时区与安全因素/会话管理收归「我的账户」（`/m/account`）。
- **搜索入口与明确例外**：主列表与高频二级列表（作业、告警、审批、工作流运行、文件、Worker、Outbox）统一通过 `useRegisterMobileTopSearch` 将搜索收进顶栏图标；执行日志页（`/m/logs`）因「按 Trace ID 精准检索」为核心首要任务，允许保留常驻 Trace 输入栏作为登记例外。
- **独立移动端页面禁止套壳桌面重组件**：如工作流运行进度页（`MWorkflowRunProgress.vue`）采用移动端原生时间线与节点详情弹层，不直接内嵌桌面端 DAG 画布或宽表。

### 1.2 视口、顶栏与深浅模式

- **沉浸式透明顶栏（`MobileAppBar.vue`）**：首屏不压白条，页面滚动时渐显毛玻璃底；二级页统一左上角返回胶囊与右上角液态玻璃操作胶囊（搜索图标 + 账号头像）。
- **全面屏安全区通铺（`MobileLayout.vue`）**：移动端布局固定通铺物理视口，在挂载时锁定 `html` / `body` 背景色消除 iOS 底部安全区黑边；页面内容区保持 `clamp(12px, 3.5vw, 16px)` 水平边距与足够底部留白（`calc(92px + env(safe-area-inset-bottom, 0px))`），底部悬浮 Dock 下方叠加柔和渐变背景遮罩并提高毛玻璃不透明度与模糊度，避免滚动内容透字干扰导航可读性。
- **状态栏主题色随明暗切换**：`index.html` 的 `<meta name="theme-color">` 按 `prefers-color-scheme: light / dark` 拆分为两条，保证 PWA / 移动端浏览器状态栏与页面主题一致。

### 1.3 底部 TabBar 与筛选徽章语义

| 位置                   | 展示形式与语义约束                                                                                                                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 概览 Tab               | 仅在有待关注汇总时显示 `6px` 轻状态点，不再重复展示 `99+` 数字徽章（避免与告警 Tab 重复制造焦虑）                                                                                                      |
| 告警 Tab               | 显示未处理告警数，超过 99 截断为 `99+`，使用危险色语义                                                                                                                                                 |
| 审批 Tab               | 显示待审批数，使用警告色语义                                                                                                                                                                           |
| 任务 Tab               | 存在失败/部分失败作业时显示失败数（危险色）并直达 `/m/jobs?statuses=FAILED,PARTIAL_FAILED`；无失败但存在 SLA 违约时显示 SLA 违约数（警告色）并直达 `/m/jobs?slaBreached=1`；角标数字与落点口径严格一致 |
| 页内状态分段 `.m-tabs` | 每个状态胶囊内嵌轻量数字徽章（`m-tab__badge--danger / warning / info / success`），超过 99 显示 `99+`；小屏横向可滚动，禁止溢出挤压                                                                    |

---

## 2. 卡片视觉层级、排版与空间密度范式

移动端屏幕空间宝贵，所有列表卡片必须遵循**「不拥挤、不浪费、主次清晰、克制去噪」**原则。

### 2.1 卡片结构与标题排版

标准卡片结构由上至下分为 4 层，无内容时不留空容器（如 `.m-card__actions:empty { display: none; }`）：

1. **顶行（`.m-card__row` / `.m-alert-card__top`）**：对齐 PagerDuty / Datadog / Grafana IRM 值班卡片范式，首行在 1 秒内传达「级别/状态 + 来源服务或主对象 + 相对时间」，普通业务卡片使用实体抬升表面（`--ios-bg-elevated`）与 `16px` 圆角，磨砂玻璃集中用于顶栏、底部 Dock、吸顶页签、顶部通知横幅与底部操作抽屉，避免卡片叠磨砂和胶囊套胶囊。
2. **主标题与副行（`.m-card__title` / `.m-card__sub`）**：主标题最多 2 行清晰摘要；副行仅承载补充编码、单号或服务来源。**禁止主副标题重复展示相同文本**；枚举值一律经 `useEnumLabel` 或领域词条解析为当前语言标签，禁止裸露大写下划线英文枚举（如 `WORKFLOW_DEFINITION_INVALID`、`WORKFLOW_RUN_TERMINAL`、`WAITING_DEPENDENCY`）。
3. **语义左侧色条**：通过 `chipToCardTone()` 映射为 `m-card--tone-danger / warning / info / success`。禁止在已有状态色条的卡片外再叠加重复的绿色/彩色装饰边。
4. **元信息区（`.m-card__meta` / `.m-run-meta`）**：
   - 采用对称紧凑 2 列对齐网格，左右相邻单元格之间用柔和竖向分隔线（`border-left`）明确区分，避免左右行数失衡；
   - 较长字段（如工作流「当前节点」、文件「链路 ID」）必须独占整行通栏展示，避免在窄列内截断成不可读残片或把 Trace ID 折成参差两行；
   - 时间戳、数量、耗时等数字统一 `font-variant-numeric: tabular-nums`；
   - 卡片内 Trace ID 统一左对齐紧凑等宽字号（`11.5px`）+ 右侧轻量复制/跳日志图标，常规长度单行全量可见不省略，极窄屏（320px）安全折行不溢出，点击可一键复制完整值。

### 2.2 卡片底部操作栏（`.m-card__actions`）

- **右对齐易触操作区**：卡片底部常用操作按钮统一右对齐，触控高度至少 `40px`（独立主按钮 `44px`），圆角 `12px`，避免过小按钮误触与胶囊套胶囊；低频或破坏性次要操作（如静默、关闭、终止、重跑）优先收入底部操作菜单（`presentActionMenu`）并保留二次确认。
- **按钮语义分级**：
  - 实心主按钮（`.m-btn--primary`）只给唯一推荐主动作（如批准、重试、恢复）；
  - 浅底语义按钮（`.m-btn--plain-primary / success / warning / danger`）用于次要或破坏性操作（如静默、排空、驳回、终止、强制下线、关闭）；
  - 按钮内图标统一 `15px`–`16px` 线性图标，与文案保持 `5px` 间距。

### 2.3 去噪与垂向留白控制

- **批量应急条（`.m-batch-bar`）**：用于告警批量确认、审批批量通过等场景，采用极轻内联工具条（透明底、无厚重边框、`26px` 轻胶囊按钮），不与下方核心业务卡片抢视觉层级。
- **同类折叠条（`.m-group-toggle`）**：告警同源指纹折叠条采用居中轻量中性胶囊（`28px` 高度），不铺满整行。
- **紧凑垂向间距**：卡片内空态（`.m-card .m-empty`）、列表底部加载区（`.m-load-more` / `.m-infinite`）保持克制内边距，不出现大块空白浪费。
- **概览页 KPI 与状态排列**：KPI / 状态按业务关注优先级语义排序，网格严格 4 列对齐（如文件到达快览条、工作流进度 4 项统计）。

### 2.4 移动端 AI 三层入口范式（对标 PagerDuty / Datadog / Apple HIG）

移动端屏幕窄，**禁止在每个列表卡片底栏平铺独立 AI 圆形图标按钮**（会导致一屏重复出现多个孤立圆钮、挤占拇指操作区、降低视觉层级）。全站移动端统一遵循三层入口分工：

1. **全局入口（顶栏常驻）**：`MobileAppBar.vue` 右上角 `<AiAssistantLauncher mobile />` 作为全站统一入口，点击拉起原生底部 Sheet，展示基于当前租户实时运行信号生成的层叠速问卡（仅 1 张卡时隐藏底部分页点；无租户级离线/排空执行器时不展示误导性的 `0/0` 执行器卡）。
2. **详情页入口（异常态轻胶囊）**：在核心排障详情页（`MWorkflowRunProgress.vue`、`MJobInstanceDetail.vue`）头部操作区，**仅当实例处于异常/失败/超时态时**展示 `28px` 轻胶囊 `AiTroubleshootButton`（`variant="mobile-pill"`），自动携带对象 ID、上下文与精准提示词；唤起移动端 Sheet 后立即聚焦并自适应撑高输入框。
3. **列表项入口（收敛至「更多」菜单）**：告警列表（`MAlerts.vue`）等需要单条速问的场景，统一将「问 AI 排障」收进底栏「更多」`MActionSheet` 菜单中，不在卡片底栏平铺孤立 AI 圆钮；无 `traceId` 时使用无链路占位词条，杜绝拼出 `（链路 —）`。AI 回复中的业务实体链接（`extractAiMessageEntityLinks`）在移动端一律映射为 `/m/*` 路由，不误跳桌面页。

---

## 3. 物理叠放抽文件范式（方案 A — Apple Wallet）

针对高频运维列表中大量**非异常、非警告、非运行中**的已完结/健康记录，统一采用 **Apple Wallet 露顶檐物理叠放**范式，兼顾空间效率与随时翻阅体验。

### 3.1 权威实现入口

- **分组与展开状态**：`src/views-mobile/composables/useWalletStack.ts`
- **共享视觉与动效样式**：`src/layout-mobile/styles/mobile-common.css`（`.m-wallet-stack`、`.m-wallet-card*`）

### 3.2 触发边界（何时叠放、何时不叠放）

- **必须叠放**：连续 `>= 2` 张判定为「安静态」的卡片自动合并为一个 `.m-wallet-stack` 组。
- **禁止叠放**（始终保持原样独立展开）：
  - 异常/失败/驳回/离线态（`FAILED`、`ERROR`、`REJECTED`、`TERMINATED`、`CANCELLED`、`EXHAUSTED`、`OFFLINE`）；
  - 警告/待处理/运行中/排空/暂停态（`RUNNING`、`PENDING`、`PAUSED`、`WAITING`、`CREATED`、`DRAINING`）；
  - 孤立的单张安静卡片（数量 `< 2` 不构成叠放组）。
- **已接入页面与安静态判定基线**：
  - 作业实例（`MJobInstances.vue`）：`SUCCESS` / `COMPLETED` / `SKIPPED`
  - 工作流运行（`MWorkflowRuns.vue`）：`SUCCESS` / `COMPLETED`
  - 审批单（`MApprovals.vue`）：`APPROVED` / `EXECUTED`
  - 执行日志（`MExecutionLog.vue`）：`SUCCESS` / `SUCCEEDED` / `OK`
  - Outbox 发件箱（`MOutbox.vue`）：`SUCCESS`
  - 文件到达（`MFileList.vue`）：`fileStatusColor === 'success'`（如 `LOADED` 等）
  - Worker 节点（`MWorkers.vue`）：`ONLINE`
- **例外**：告警列表（`MAlerts.vue`）以同源指纹聚合为主，保持按指纹分组的同类叠卡逻辑；概览、详情、进度时间线、流程图和个人设置页不适用。

### 3.3 视觉层次与 3D 物理翻开动效规范

为避免叠放效果退化为“普通列表/表单行”，必须保留以下视觉与动效特征：

1. **大圆角顶檐与锋利高光棱**：每张卡片顶部采用 `18px` 大圆角、明显顶部白高光边（亮暗模式分别调优），左侧状态色条上下内缩 `13px` 避免顶破圆角。
2. **3D 景深宽度阶梯与明暗差**：叠放组前 3 张未展开卡片按 `calc(100% - 14px)` → `-8px` → `-3px` → `100%` 渐宽，偶数卡附带轻微表面明暗差，一眼呈现卡包纵深。
3. **深压叠与强向上投影**：相邻叠卡 `margin-top: -20px` 向上覆盖上一张卡下半截，并投射双层向上阴影压暗被遮挡区域；末张卡保持全宽与完整底部圆角。
4. **柔和 3D 物理翻开过渡**：
   - 禁止在折叠正文上使用 `v-if` 瞬间硬撑开；统一使用 `.m-wallet-card__collapse`（CSS Grid `grid-template-rows: 0fr -> 1fr`）+ `.m-wallet-card__collapse-inner`（`transform-origin: top center`，`rotateX(-12deg) translateY(-8px) scale(0.985)` → `rotateX(0) translateY(0) scale(1)`），配合 `0.38s`–`0.4s cubic-bezier(0.22, 1, 0.36, 1)` 柔和减速曲线；
   - `.m-wallet-stack` 设置 `perspective: 1100px`；
   - 展开卡片恢复全宽、上下拉开缝隙、亮起主题蓝微光边框，并解除下一张卡的负边距；
   - 切换筛选、搜索、下拉刷新或切租户时，调用 `collapseAll()` 重置展开态。
5. **交互与键盘无障碍**：
   - 带详情页的列表（作业、工作流）：点击折叠卡柔和翻开，再次点击进入详情页；
   - 无独立详情页的列表（审批、日志、Outbox、文件、Worker）：点击顶檐柔和翻开/收起，正文区 `@click.stop` 防止点击复制或操作按钮时误收起；
   - 折叠态正文容器必须绑定 `:aria-hidden="!isExpanded"` 与 `:inert="!isExpanded"`，防止不可见按钮捕获键盘焦点；同时保留展开卡片内部的键盘可达性与 Enter/Space 操作。

---

## 4. 搜索、筛选、加载与反馈交互范式

### 4.1 统一搜索与筛选控件

- **顶栏折叠搜索**：列表页搜索默认收进顶栏液态玻璃放大镜图标，经 `useRegisterMobileTopSearch` 注册并展开 `MSearchBar.vue`；支持前端防抖或确认提交（遵循 `mobileSearchUtils.ts`），输入框、清除图标、选择器触发器（`MPickerSheet.vue`）统一高度、圆角与背景层次。
- **下拉选择器**：移动端不渲染原生丑陋 `<select>` 或桌面下拉框，统一使用底部弹出式 `MPickerSheet.vue`；打开时聚焦弹层面板（不自动聚焦搜索框），关闭或选择后归还焦点到触发控件，Tab 在弹层内循环。
- **分页与加载更多**：列表底部「加载更多」统一采用紧凑圆形图标按钮（`.m-load-more__icon-btn`，`ChevronsDown` / 加载中 `Loader2` 旋转，附完整 `aria-label` 与 `title`），替代占空间的宽条文本按钮。

### 4.2 顶部磨砂通知与推送设置

- **顶部 iOS 磨砂横幅**：在 `html:has(.mobile-layout)` 作用域内，统一将 `ElMessage` 与 `ElNotification` 呈现为顶部悬浮毛玻璃横幅，避免默认 Element Plus 弹窗遮挡操作或风格割裂。
- **Web Push 通知设置（`MobileNotificationSetting.vue` + `useWebPush.ts`）**：
  - 状态胶囊统一为紧凑两字/短语状态（`开启` / `关闭` / `已拒绝` / `不可用`）+ 底部轻量说明条；
  - 区分 iOS 需添加到主屏幕、浏览器权限拒绝与 Service Worker 未就绪三种不可用场景；
  - 按租户和账号记忆设备绑定，取消订阅仅解除当前租户绑定，不直接抹除设备级 PushSubscription。
- **可定位链接分享（`useMobileShare.ts`）**：运行进度与排障详情支持复制或调用系统分享带定位参数的链接。
- **相对时间与完整时间切换（`MRelativeTime.vue`）**：移动端列表默认展示相对时间（如「3 分钟前」「昨天 18:30」），点击可切换查看完整日期时间，节省横向空间并保留排障精度。
- **统一空态与错误恢复（`MEmptyState.vue`）**：列表空态与加载失败态优先给出图标、原因说明与 44px 下一步操作按钮（如清除筛选、刷新、切换分组），避免大面积空白。
- **PWA 安装引导（`MInstallHint.vue`）**：延迟至首屏稳定浏览后（12s）再展示，提供「不再提示」长期关闭与临时关闭两种退出方式，关闭触控区 ≥ `40px`。

---

## 5. 结构化数据（JSON）与长标识展示范式

权威组件：`src/components/common/JsonNode.vue`、`src/components/common/JsonPreview.vue`

- **行内折叠预览**：折叠态单行展示键数与前几项键值摘要（如 `{ 2 keys · bizDate: ..., exportFormat: ... }`），既省空间又能扫一眼判断内容。
- **块级缩进与竖向引导线**：展开后子节点采用独立块级缩进容器（`.json-node__children`）+ 左侧柔和竖向层级引导线，长字符串安全折行，杜绝缩进错乱与横向溢出。
- **全行可点击折叠头 + 右上角轻复制按钮**：点击整行标题即可展开/收起，右上角提供轻量化图标复制按钮（复制解码后的完整原文）。
- **错误默认展开**：在执行日志（`MExecutionLog.vue`）等排障视图中，失败/异常记录的摘要默认展开，成功记录默认折叠。
- **完整 Trace ID 复制**：文件与日志卡片支持查看并一键复制完整 Trace ID，并保留「按 Trace ID 排障」直达跳转。

---

## 6. 无障碍、刷新与质量门禁范式

- **弹层焦点归还**：账号抽屉、节点详情弹层、底部确认单（`MActionSheet`）统一通过 `useMobileDialogFocus` 管理焦点进入、Escape 关闭与关闭后归还焦点至触发元素。
- **减动效兼容**：所有过渡与 3D 翻开动效均受 `mobile-common.css` 中 `@media (prefers-reduced-motion: reduce)` 全局降级保护。
- **数据刷新与租户隔离**：遵循 [移动端数据刷新策略](./mobile-refresh-strategy.md)，切租户统一走 `useTenantReload`，切筛选保留旧列表避免骨架屏闪烁，断连后保留快照并提供手动刷新。
- **国际化与安全红线**：所有新增文案双语对齐（`src/locales/mobile.zh-CN.ts` 与 `mobile.en-US.ts`），禁止硬编码中文；禁止 `v-html`；不留 `console.log` 与非必要 emoji。
- **回归验证入口**：
  - 单元测试：`npx vitest run src/layout-mobile/ src/views-mobile/`
  - 无障碍 E2E：`e2e/mobile-accessibility.spec.ts`
  - 静态与构建门禁：`npm run check:i18n`、`npm run lint:check`、`npm run typecheck`、`npm run build:fast`

---

## 7. 新页面与改版自查清单

在新增或改造任何 `/m/*` 页面时，按以下清单逐项核对：

- [ ] **导航归属**：未新增第 5 个底部主 Tab；二级页使用统一返回顶栏，搜索已通过 `useRegisterMobileTopSearch` 收进顶栏图标。
- [ ] **卡片信息密度**：无主副标题重复；无裸露英文枚举；无空 `.m-card__actions` 或无意义空白占位；2 列元信息对齐清晰。
- [ ] **底部按钮一致性**：操作按钮右对齐紧凑胶囊，主次语义分明（实心主按钮唯一，破坏性用 `--plain-danger`）；列表卡不平铺孤立 AI 圆钮，AI 入口遵循「顶栏全局 + 异常详情轻胶囊 + 列表收进更多菜单」三层规范。
- [ ] **物理叠放接入**：若为包含已完结/健康记录的列表页，已接入 `useWalletStack` + `.m-wallet-stack`；异常/警告/运行中及单条记录保持展开；折叠正文使用 `.m-wallet-card__collapse` 3D 翻开并带 `inert` 与 `aria-hidden`。
- [ ] **长内容与 JSON**：结构化负载使用 `JsonNode` / `JsonPreview`，长 ID 使用 `.m-copy-text` 支持一键复制且不撑破屏幕。
- [ ] **明暗模式与无障碍**：同时检查浅色与深色主题下的对比度、叠卡阴影、高光棱、键盘操作与焦点归还。
- [ ] **门禁通过**：`check:i18n`、`lint:check`、`typecheck`、`vitest` 移动端用例及构建全部通过。
