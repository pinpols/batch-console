# 移动端 UI / 交互审查报告（2026-12-02）

- **审查范围**：`src/layout-mobile/`（7 个组件 + `MActionSheet.ts` + `mobile-common.css`）、`src/views-mobile/`（12 个页面 + `MCatchUpPanel.vue`）及 `src/router/index.ts` 移动深链映射。
- **审查方式**：源码与样式静态审查，并结合 2026-09-27 ～ 2026-11-22 已有 UI/IA/验收文档中的移动端意见逐项核销；本轮未执行真机/浏览器截图实测。
- **状态**：M01 ～ M10 及移动端现代视觉重设计（A+B 融合：Linear 极简任务流 + Stripe 首页值班简报 Hero + 悬浮毛玻璃胶囊 Dock + 横向筛选胶囊 + 左侧语义状态色条 + 底部抽屉账号面板）已于 2026-12-02 在当前工作树完成源码落地与单测/静态门禁验证，待 390×844 浅/深色真机或浏览器实测复核。

---

## 一、已有意见现状核销

| 来源 | 原意见 | 当前源码核实状态 | 剩余事项 |
| --- | --- | --- | --- |
| [产品信息架构整改方案](../../engineering/product-ia-remediation-plan-2026-11-06.md)（P9） | 移动端审批缺少补跑分段、`/approvals?tab=catch-up` 深链不识 `tab`、普通审批重复展示 `CATCH_UP` | **已合入**（`MApprovals.vue` 已接 `el-segmented` + `MCatchUpPanel`，`MOBILE_DEEPLINK_MAP` 已映射 `tab=catch-up`，服务端已按 `excludeApprovalTypes=CATCH_UP` 过滤） | 目标环境含真实 `CATCH_UP` 单据的回归验收 |
| [界面与菜单调整验收台账](../../backlog/frontend-ui-acceptance-2026-11-02.md)（2026-11-07 列表空态） | 移动端区分默认空态与筛选空态，保持 `.m-empty` 短文字 | **已合入**（`MWorkers`、`MAlerts`、`MOutbox`、`MFileList`、`MApprovals`、`MJobInstances` 均已区分） | 无需重复改造 |
| [界面与菜单调整验收台账](../../backlog/frontend-ui-acceptance-2026-11-02.md)（2026-11-04 决策） | 渠道结果无需独立移动页，保留转到 `/m/files` | **已关闭** | 维持现状 |
| [前端界面审查](frontend-interface-review-2026-11-01/README.md)（U11 / 刷新与搜索） | 首页补充每日进度、Workflow 运行页与定义页语义分离、搜索弹窗 640px 裁切 | **大部分已合入**（`MTenantDailyProgress.vue` 已挂入 `MOpsSummary.vue`；`MWorkflowRunProgress.vue` 已拆出；`mobile-common.css` 已将 `.command-palette` 限宽 `96vw`） | 首页与新旧卡片视觉割裂、触屏端无入口唤起 `CommandPalette`（见下文 M02、M04） |
| [界面与菜单调整验收台账](../../backlog/frontend-ui-acceptance-2026-11-02.md)（2026-11-22 验收） | 待处理角标对比度不足（axe `color-contrast`） | **移动端仍有同类硬编码低对比色**（`MobileTabBar.vue` 角标 `#ff3b30`、选中态 `#007aff`、`MActionSheet` 暗色按钮） | 纳入下文 M03 一并整改 |

---

## 二、本轮审查新发现与合并清单

### P1 — 明显影响交互流转、视觉一致性或可访问性

| 编号 | 问题 | 源码依据 | 用户影响与建议 |
| --- | --- | --- | --- |
| **M01** | **作业详情点「查看日志 / Trace」跳出移动布局落入桌面页** | `src/views-mobile/MJobInstanceDetail.vue:72,104` 直接 `$router.push('/observability/trace')`；`src/router/index.ts:45-95` `MOBILE_DEEPLINK_MAP` 未映射 `/observability/trace` | 手机端点击后直接渲染桌面 `DefaultLayout` + 宽表格。建议改跳 `/m/logs?traceId=...`（或为 `/observability/trace` 补移动深链映射），保持值班链路闭环在 `/m/*` 内。 |
| **M02** | **顶栏账号菜单缺少「我的账户 / 改密」「切桌面版」和触屏「快捷搜索」入口** | `src/layout-mobile/MobileAppBar.vue:22-131`；`src/layout-mobile/MobileLayout.vue:19-23,119-127` | 桌面端 IA 批次 1 已补「我的账户」解决找不到改密的问题，移动端仍缺失；`MobileLayout` 已挂载 `CommandPalette` 并绑定 `⌘K`，但触屏设备无触发按钮。建议在 `MobileAppBar` 增加搜索图标按钮（唤起 `CommandPalette`），并在账号面板补「我的账户」与「切换桌面版」入口；同时把租户行图标从 `<User />` 改为更贴合租户的图标。 |
| **M03** | **底栏 Tab 与 ActionSheet 存在硬编码低对比色、暗色模式失配及图标语义跳变** | `src/layout-mobile/MobileTabBar.vue:38-48,199,232-256`；`src/layout-mobile/styles/mobile-common.css:1054-1075` | 1) 底栏角标硬编码 `#ff3b30` 配白字（对比度 ~3.74:1，低于 AA 4.5:1），应改用已调优的 `var(--ios-red)`（`#b42318`）；选中态硬编码 `#007aff` 未随暗色切到 `var(--ios-blue)`（`#5aa7ff`）。2) `MobileTabBar` 中作业 Tab 未选中用 `SlidersHorizontal`、选中变成 `Monitor`，Worker Tab 未选中用 `Coins`（硬币）、选中变成 `Cpu`，切换态隐喻突变；告警/概览的 `icon` 与 `iconFilled` 实际为同一图标。3) `MActionSheet` 按钮硬编码 `#007aff`/`#ff3b30` 且无 `html.dark` 覆盖。 |
| **M04** | **移动端混用两套视觉体系，首页同屏卡片风格割裂** | `src/layout-mobile/styles/mobile-common.css:15-63`（`--ios-*` 无边框阴影卡）vs `src/views-mobile/MTenantDailyProgress.vue:83-89`、`MOpsSummary.vue:233-247`、`MDesktopOnly.vue:50-59`（`--color-bg-card` + `1px` 实线边框） | `MOpsSummary` 首屏上、中、下三段分别呈现「描边扁平卡 → iOS 无边阴影卡 → 描边扁平卡」；且每日进度 + 8 张指标卡占满首屏，把文件/补跑/Outbox 快捷入口推至折叠线以下。建议统一移动端卡片基础类（`.m-card`），将 `--ios-*` 逐步映射回 `design-tokens.md` 的权威语义 token，并精简首页指标密度（如 Worker 三态合并为一卡展示）。 |
| **M05** | **`mobile-common.css` 存在未限定作用域的全局样式泄漏** | `src/layout-mobile/styles/mobile-common.css:759-781`（裸 `.el-select-dropdown` + `!important`） | 未包在 `.mobile-layout` 或移动端媒体查询内，加载移动端样式后会全局覆盖桌面端下拉框圆角、阴影与行高。建议限定到移动端媒体查询或专用 `popper-class`。 |
| **M06** | **关键触控热区低于 44×44px 且缺少 `prefers-reduced-motion` 适配** | `mobile-common.css:160-173`（`.m-page__title-action` 32×32）、`:421-428`（`.m-btn` 38px）、`:802-808`（`.m-tab` 32px）；`MobileAppBar.vue:348-355`（36×36）；`MobileLayout.vue:204-210`（关闭键 28×28）及 `238-275` 页面过渡动画 | 不满足移动端最小触控热区建议（44×44px），在单手操作和小屏设备上易误触；`MobileLayout` 推入/弹出滑屏与 `.m-btn` 扫光动画均未响应 `prefers-reduced-motion: reduce`。建议统一热区至 ≥44px（或扩展透明点击区域），并补全减少动态效果媒体查询。 |

### P2 — 细节缺陷、i18n 与语义无障碍

| 编号 | 问题 | 源码依据 | 建议 |
| --- | --- | --- | --- |
| **M07** | **`MActionSheet.ts` 存在中文硬编码兜底、并发打开残留遮罩与键盘无障碍缺失** | `src/layout-mobile/MActionSheet.ts:31-34,73,86,103-119` | 1) `'确定'` / `'取消'` 未走 `i18n.global.t('common.confirm' / 'common.cancel')`，英文界面下缺省参数会露出中文。2) 连续触发 `presentActionSheet` 时只移除了 `activeSheet`，旧 `backdrop` 留在 `body` 且前一个 Promise 永不 settle。3) 虽标 `role="dialog" aria-modal="true"`，但无初始焦点、无 `Escape` 关闭、无 `aria-labelledby`。 |
| **M08** | **页面标题语义层级缺失，及少量中文全角冒号硬编码** | 9 个业务移动页均用 `<div class="m-page__title">` 而无 `<h1>`（仅 `MDesktopOnly.vue` 有 `<h1>`），`MTenantDailyProgress.vue:4` 直接跳 `<h2>`；`MTenantDailyProgress.vue:7,31` 硬编码全角 `：` | 将 `.m-page__title` 改为语义化 `<h1 class="m-page__title">`（重置默认 margin），并将全角冒号收进 i18n 模板或统一分隔符。 |
| **M09** | **`MApprovals` 4 列等宽 Tab 在窄屏易挤占、`MWorkflowViewer` 底部面板缺少无障碍语义** | `src/views-mobile/MApprovals.vue:31-51`（4 列等宽 + 徽章）；`src/views-mobile/MWorkflowViewer.vue:49-74`（`<div class="m-sheet-mask" @click>` 无 `role="dialog"` / `Escape` 关闭） | 英文环境下 4 列等宽 Tab + 徽章在 375px 屏易触发省略号，建议支持横向自适应或更紧凑分段；`MWorkflowViewer` 节点详情 sheet 补齐 `role="dialog"`、`aria-modal="true"` 与键盘关闭。 |
| **M10** | **`MobileLayout` `<keep-alive :key="r.fullPath">` 按完整查询串缓存实例** | `src/layout-mobile/MobileLayout.vue:12-13` | 每次改筛选 query（如 `/m/jobs?status=RUNNING` → `FAILED`）都会新建并缓存独立组件实例，占满 `:max="10"` 后反而把主 Tab 页逐出缓存；且 `MobileTabBar.vue:139,159` 有重复 `position: fixed`。建议按 `r.path` 缓存并响应 `route.query` 变化。 |

---

## 三、建议分批整改顺序

1. **第一批（低风险高收益，建议优先）**：
   - 修复 **M01**（作业详情 Trace/日志跳 `/m/logs`）、**M03**（底栏与 ActionSheet 对比度/暗色/图标）、**M05**（消除 `.el-select-dropdown` 全局泄漏）、**M07**（`MActionSheet.ts` i18n + 遮罩清理 + Esc 关闭）。
2. **第二批（导航完整度与可访问性）**：
   - 修复 **M02**（顶栏补搜索入口、我的账户、切桌面版、租户图标）、**M06**（热区 ≥44px + `prefers-reduced-motion`）、**M08**（`<h1>` 标题语义与冒号）。
3. **第三批（视觉统一与首屏减负）**：
   - 修复 **M04**（统一移动卡片与 `design-tokens.md`、精简 `MOpsSummary` 指标密度）、**M09**、**M10**，并补做 390×844 浅/深色真机或 Playwright 移动端截图回归。
