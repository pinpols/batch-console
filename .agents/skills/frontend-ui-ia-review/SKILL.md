---
name: frontend-ui-ia-review
description: 审查或优化控制台UI、交互、美观与视觉一致性、信息架构、导航、表格/表单/设计器、窄屏和移动可用性时使用。具体交互与视觉检查由本技能维护，跨领域Bug与安全结论由frontend-quality-review汇总。
---

# UI、交互与视觉审查

## 定位与来源

批量调度控制台以任务清楚、信息可扫描、操作可追踪为目标。桌面承载主要操作，移动端保留轻量查看/应急场景；根据现有产品定位评估层级、密度、留白与视觉一致性。

- 桌面端设计与交互以 [design token](../../../docs/engineering/design-tokens.md)、[交互约定](../../../docs/engineering/ui-interaction-conventions.md)、[页面命名与导航归属](../../../docs/engineering/page-naming-convention.md)、[日期时间契约](../../../docs/engineering/datetime-contract.md)、[枚举元数据覆盖](../../../docs/engineering/meta-enum-coverage.md)、[浏览器支持策略](../../../docs/engineering/browser-support.md)、现有 Element Plus/共享组件及页面任务为准。运行时 token 来源是 `src/styles/tokens-handoff.css`，`design/` 历史交付稿不自动成为当前规范。
- 响应式、数据响应式、公共能力复用与个性化分别以 [响应式治理方案](../../../docs/engineering/responsive-layout-governance.md)、[数据响应式治理方案](../../../docs/engineering/data-reactivity-governance.md)、[公共能力抽取方案](../../../docs/engineering/frontend-reuse-governance.md)、[个性化定制](../../../docs/engineering/personalization.md) 为准；组件状态样例与隔离规则见[组件展示](../../../docs/engineering/component-showcase.md)（仅开发入口 `/showcase.html`，不进入生产导航或构建产物）。
- 移动端 `/m/*` 设计与交互以 [移动端开发范式](../../../docs/engineering/mobile-ui-paradigm.md)、[移动端数据刷新策略](../../../docs/engineering/mobile-refresh-strategy.md) 及 `src/layout-mobile/styles/mobile-tokens.css`、`mobile-common.css` 为准；禁止在 `/m/*` 中直接套壳桌面重型 DAG 画布或宽表。
- 涉及专项界面时按需读取对应权威文档：AI 助手界面读 [AI 助手前端设计](../../../docs/engineering/ai-assistant-frontend.md)、[AI 流式交互](../../../docs/engineering/ai-chat-streaming.md) 与 [AI 图片对话](../../../docs/engineering/ai-image-conversation.md)；维护模式与写冻结态读 [Console 维护与降级](../../../docs/engineering/maintenance-degradation.md)。
- 完整常见问题及反例见[UI与交互检查表](references/common-ui-checks.md)（含桌面 `UI-01`–`UI-18` 与移动端 `UI-19`）。按页面和改动选择适用项；全站任务先固定页面/流程分母，不能用少量截图宣称全站完成。
- 本技能维护UI/交互/视觉的具体检查与落地口径；代码级Bug或跨领域审查使用 `frontend-quality-review`，纯代码规约/门禁使用 `frontend-engineering-governance`，文案/语义可访问性使用 `frontend-i18n-accessibility`，异步与契约按需进入各专项。共享证据，不重复跑同一页面。

## 新建与改造页面落地顺序

- **桌面端页面**：先按 `page-naming-convention.md` 选一级域、路由与 `commandSubEntries.ts` 三级直达 → 选标准承载壳（`.workspace-card` 恒定满屏高外卡 + 内层 `.workspace-stage` / 表格一体封闭圆角 `1px` 框 + 三层纵向间距分组〔外层 `8px` / 顶栏边界 / 卡片内 `var(--page-block-gap)`，详见 `ui-interaction-conventions.md`，禁止对查询栏覆写自定义下边距 `custom-query-bar-margin-bottom`〕、`FormDrawer`、`FormDialog`、`WorkspaceDialog`、`DetailDrawer`（语义档位 `sm`/`md`/`lg`/`xl`，单表格查看抽屉加 `fill-body` 撑满高度且小屏/短视口回退纵滚；浮层操作按钮一律放 `#footer` 且默认高度，禁止正文套 `.form-panel` 与底栏 `size="small"`）、`SplitDetailInspector`；禁止在 `.el-tabs__content` 加多余边框/内边距或将 `.workspace-card` 缩成 `flex: 0 0 auto`）→ 复用共享控件与范式（`PageHeader`、`ListPageQueryBar`、`ProTable`、`TablePagerBar`、`RowActions`、`FormSection`、`DatetimeColumn`、`DatetimeText`、`COL_WIDTH`、`JsonPreview`、`useChartTheme`；禁止模板插值、`:title` 或裸表格列直接输出原始后端时间戳字段，由 `raw-datetime-in-template` 强制拦截）→ 按 `design-tokens.md` 核对双轴流体令牌、四层语义排版（L1–L4）、固定列 `width` / 主体列 `min-width` 规则、明暗对比度、键盘焦点环及笔记本/大屏/窄屏滚动边界。
- **移动端 `/m/*` 页面**：遵循 `mobile-ui-paradigm.md` 4-Tab 底部 Dock（不增第 5 主 Tab）与三层 AI 入口分级（禁止列表卡片平铺独立 AI 图标按钮 `mobile-card-inline-ai-btn`）→ 复用沉浸式顶栏、`useRegisterMobileTopSearch`、`MPickerSheet`、4 层卡片与右对齐紧凑胶囊 → 含安静态健康记录的列表接入 `useWalletStack` 3D 物理叠放与 `inert`/`aria-hidden` → 接入 `MPullRefresh`、`useMobileDialogFocus`、`useTenantReload` 与 `mobile.zh-CN/en-US.ts`。
- **视觉与响应式红线**：桌面以 `1440×900` 为视觉基线；固定语义列走 `COL_WIDTH` 固定 `width`，每张表保留 2–3 个 `min-width` 弹性主体列，操作列/列宽预算与 `RowActions` 分组同源计算；看板局部缩放（`.fit-dashboard`）仅限固定看板，系数 ≥ `0.85`、正文/控件文字 ≥ `11px`、可交互命中区 ≥ `24×24` CSS px，不满足或浏览器放大后失效时回退自然纵向滚动；标准列表在 `1280×720` 起优先只滚表体、避免页面与内部双重纵滚，`auto-fill-height` 仅显式开启的独立列表使用。任何修复不得借机改颜色、圆角、字号档位、文案、菜单顺序、按钮语义或信息结构。
- **状态与动效覆盖**：按任务逐项核对首次加载、后台刷新、空、无匹配、无权限、部分失败、超时/结果未知、断线与恢复；同时验证正常与 `prefers-reduced-motion: reduce`（循环/位移动效含侧栏状态点脉冲须停止并保留静态状态，业务结果不依赖动画结束）。

## 审查步骤

0. **先跑机器防腐化 Harness（替代逐页盲翻）**：动手看页面前优先运行 `npm run check:css-tokens`、`npm run check:ui-antipatterns`、`npm run check:table-widths` 与无后端几何/主题/无障碍巡检 `npm run check:ui-harness`（改动单页可用 `UI_HARNESS_ROUTES=/path1,/path2`，全站回归用 `npm run check:ui-harness:full`），直接读取 `playwright-report/ui-invariant-summary.json` 定位溢出、碰撞、表头折行、暗黑泄漏、空胶囊、移动叠卡与 axe 问题，把人工与 AI 精力集中在信息架构、交互心智与真实后端业务闭环上。
1. 明确页面任务、用户角色、租户/对象、路由与深链、关键操作及运行版本；从路由/导航、布局、共享组件追到实际页面。保留现有数据和编辑状态，造数/删除/发送等动作依用户授权。
2. 使用检查表核对正常、加载、空、错、权限、提交中和部分结果等实际适用状态；选择影响最大的主题、语言、密度和视口组合，不机械执行所有组合。
3. 视觉和交互结论优先来自实际页面：保留必要截图/局部图、DOM及computed style、键盘/操作步骤，记录 viewport、缩放、主题、Locale、角色、数据来源和服务/构建身份。仅源码/静态资料评审时标明“待浏览器复核”。
4. 操作沿选中对象、请求目标、服务端结果与页面反馈核对；截图、toast或按钮点击不能证明业务成功。复杂图表/DAG同时检查真实文字、状态、数据缺失与安全渲染。涉及窄屏抽屉与二次确认弹层（如 `390×844` / `768×900`）时，核对内容区可滚动、摘要列自动降列、主/危险操作与确认/取消按钮均入屏且整页无横向溢出，并将**桌面窄屏视口**、**移动端 `/m/*` 路由**与**真机（缺席须明示）**分开记录。
5. 修复后在同角色/视口/主题/数据条件对比；共享组件及token修改追代表调用方及相关窄屏/弹层状态。视觉基线视为只读规格，禁止为消除差异擅自放宽阈值或覆盖基线；视觉变化按现行design token规范执行适用视觉回归，测试入口由 `frontend-testing-ci` 选择。

## 发现与交付

- **功能Bug**：可观察的错误目标、错误状态、数据/权限/提交行为，给出预期、实际、触发和因果证据，交质量审查统一记录。
- **可用性/可访问性问题**：目标操作无法发现、读懂、完成或通过键盘完成，说明用户任务和具体障碍。
- **视觉/一致性问题**：指出与当前token/组件/交互约定的偏差及实际影响；有意设计差异按其依据保留。
- **视觉建议**：纯偏好或尚无规范/任务证据的改进明确为建议，不包装成Bug或强制改造。
- 每项保留页面/组件位置、角色/状态、证据、影响、建议和验证状态；历史截图、axe节点次数、预测分数与未执行场景不能冒充当前验收。
