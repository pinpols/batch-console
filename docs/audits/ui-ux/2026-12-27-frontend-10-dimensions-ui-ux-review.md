# 前端 10 维度 UI/UX 审查与双端优化整改方案

- **审查日期**：2026-12-27
- **代码基线**：`batch-console` `main` `ded3d937`（`fix(ui): fit SystemStatus and MaintenanceSettings in single screen and harden responsive gate (#592)`）；审查期间处于共享工作区，存在并行会话的未提交改动且审查过程中发生过换批（曾观测到 `monitor/` 与 `styles/app.css` 改动，随后变为 `diagnosis/`、`observability/TraceDiagnostic.*` 与新增 `aiTroubleshootEligibility.*`），非本轮改动、未触碰；文中行号与计数以审查当时的工作树快照为准，合入前应基于最终基线复核
- **审查口径**：10 个审查维度（用户确认），对齐 `.agents/skills/frontend-ui-ia-review/references/common-ui-checks.md` 的 UI-01–UI-19
- **审查范围**：桌面 `src/views/`（208 个 `.vue`、177 个样式块、约 1.74 万行样式）、`src/components/`、`src/styles/` 全局样式；移动 `src/views-mobile/`（16 个 `.vue`、11586 行）与 `src/layout-mobile/` 壳层；运行时令牌 `src/styles/tokens-handoff.css`、移动令牌 `src/layout-mobile/styles/mobile-tokens.css`
- **目标**：在既有 2026-11-03「时刻表方向」与 2026-12-25「磨砂浅底降噪」体系内，向「高级、克制、美观」收敛层级、密度、色彩与动效；不推翻重做、不引入平行 token 体系
- **状态**：**只出审查发现与整改方案，未修改任何业务代码**；文中所有建议均为提案，可见 UI 变更须按 `docs/engineering/ui-ux-governance.md` 第 2 节提交改前/改后对照并经用户确认后再实施

---

## 1. 执行摘要

### 1.1 结论

当前控制台已具备完整的设计令牌、双层（桌面/移动）组件壳层与较成熟的静态门禁，**视觉基调本身是成立的**：时刻表方向 + 磨砂浅底降噪已经统一了主操作、分页、页签、弹层与移动卡片。本轮审查发现的主要问题不是「风格不对」，而是三类：

1. **运行时层有真实缺陷未收口**：静态门禁全绿，但无头浏览器巡检仍有 2 类业务/无障碍缺陷——浅色主题 4 个路由 axe WCAG AA 对比度不达标（根因是行内按钮 `opacity: 0.72` 与 AI 卡片 CTA `opacity: 0.85` 把已经合规的 `--color-primary-text` 压到 4.5:1 以下），以及 `/ops/summary?tab=daily-timetable` 在 1280×720 下运行时段被相邻时段遮挡。
2. **门禁与实现漂移**：`/m/files` 与搜索吸顶用例仍引用已删除的 `.m-arrival-strip`、`.m-search-wrap`，导致 3 个用例失败（其中搜索用例空等 180s），并留下死样式与失效路由清单选择器。
3. **「高级克制」的量化空间明确**：全局 3 份样式表散落大量未走 token 的阴影字面量（48 处）、桌面 52 + 移动 18 处 `font-weight: 700`、59 处 550/650 非标准字重、1039 处硬编码 `px` 字号、移动端 85 处裸圆角 `px` 对 27 处圆角 token、71 处 `!important`；节日氛围层默认开启、全年 13 个节日自动触发 Canvas 粒子（桌面 24–48 / 移动 12–22 粒）与礼花。

### 1.2 当前质量基线（本轮实际执行）

| 命令 | 结果 | 说明 |
| --- | --- | --- |
| `npm run check:css-tokens` | 通过 | 扫描 460 个样式/组件文件（638 个已注册变量），零存量违规 |
| `npm run check:ui-antipatterns` | 通过 | 扫描 409 个 Vue 文件，零存量违规（含移动端禁桌面重型容器、禁原生 `<select>`、禁第 5 主 Tab 等规则） |
| `npm run check:table-widths` | 通过 | 362 个组件、119 张桌面表格，零列宽违规 |
| `npm run check:ui-harness`（representative，26 路由） | **4 failed / 6 passed**，5.7 分钟 | 失败项见 1.3；另一次 7.4 分钟运行复现 3 项失败与 1 条 invariant |
| `ui-harness --grep "OpsSummary 七视图"` | 稳定失败 | zh-CN 与 en-US 各 1 条 `dashboard-control-hit-covered`，两次运行一致 |

### 1.3 Harness 失败项与根因定位

| 用例 | 失败信息 | 根因 | 归属 |
| --- | --- | --- | --- |
| `e2e/ui-invariant-harness.spec.ts:808` 移动端权限落点巡检 | `/m/files mobile-route-content-missing: 页面正文锚点不可见: .m-arrival-strip` | `MFileList.vue`（#577 重构）已改为 `.m-tabs` + `.m-quick-filters`，选择器残留于 `e2e/ui-invariant-harness.spec.ts:872` 与 `src/router/mobileRouteInventory.ts:191` | 测试/清单漂移（非业务回归） |
| `e2e/ui-invariant-harness.spec.ts:1041` 移动端搜索吸顶复核 | `locator('.m-search-wrap input')` 等待 180s 超时 | `MAlerts.vue` 已改为直接渲染 `<MSearchBar>`（根类 `.m-searchbar`），`.m-search-wrap` 仅剩自身死样式（`MAlerts.vue:907`）与 `mobile-common.css:1550/1554` 死规则；harness `1126/1137/1138` 仍引用旧类 | 测试/清单漂移 + 死样式 |
| `e2e/ui-invariant-harness.spec.ts:1636` OpsSummary 七视图 | `/ops/summary?tab=daily-timetable [1280x720/zh-CN & en-US] dashboard-control-hit-covered: 1 个看板控件中心被遮挡: timetable__segment tone-running is-live` | `OpsSummary.vue:621-624` 在 `max-width: 1439px` 给绝对定位的 `.timetable__segment` 加 `min-width: 24px; min-height: 24px`，而 `BusinessDayTimetable.css:392` 的时段框原本是 `left/width` 百分比定位且最小宽度按 `MIN_SEGMENT_PERCENT = 0.35`（`src/utils/timetable.ts:7,151`）。宽度被撑大后与后绘制兄弟时段重叠；DOM 顺序靠后的时段盖住 `is-live` 时段中心点 | **真实缺陷**（1280×720 命中遮挡） |
| `e2e/ui-invariant-harness.spec.ts:2061` 浅色 axe WCAG 2.0 AA | 4 个路由 serious：`/monitor/job-instances` 3.11:1、`/system/ai-chat` 4.38:1、`/system/api-keys` 3.35:1、`/system/parameters` 3.35:1 | 见 P1-01 对比度测算 | **真实缺陷**（无障碍对比度） |

### 1.4 视觉噪音与规格量化

| 指标 | `app.css` | `element-override.css` | `mobile-common.css` |
| --- | --- | --- | --- |
| `box-shadow` 声明 / 其中未走 token 的字面量（含 `none`） | 49 / 13 | 52 / 15 | 52 / 20 |
| `!important` 次数 | 50 | 69 | 71 |
| `backdrop-filter` 次数 | 4 | 12 | 12 |
| `@keyframes` 去重数（全仓 55） | 8 | 2 | 3 |

其他：桌面视图与组件硬编码 `font-size: Npx` 696 处、全局样式 58 处、移动 240 处；其中 11px 出现在 50 个文件、11.5px 出现在 55 个文件；`font-weight: 700` 桌面 52 处、移动 18 处；`550/650` 桌面 25/34 处（移动 0）；移动端裸圆角 `px` 85 处（10px 19 次、14px 5 次、18px 6 次、22px 2 次等）对圆角 token 使用 27 处。

### 1.5 「高级、克制、美观」的收敛原则

不新增视觉体系，只在现有令牌和基线上做四件事：

1. **层级收敛**：壳层（顶栏/侧栏/底栏/浮层）承担磨砂与阴影；内容区为实体卡片 + 1px 描边；数据区使用中性色，强调色只留给主操作、当前激活态与状态语义。全局阴影从 48 处字面量收敛回 `--shadow-card / --shadow-sm / --shadow-pop / --shadow-surface*` 四档（暗色另有四档同名变量）。
2. **密度收敛**：保持双轴流体令牌与 `1280×720` 首屏容量，不通过缩小字号换空间；「克制」体现为减少重复描边/多层阴影/多层磨砂，而非增加留白。
3. **色彩收敛**：状态色只表达状态；分类用中性标签；所有浅底禁忌用 `opacity` 叠灰（`design-tokens.md` L4 明确禁止），降噪用 `color-mix` 派生背景而非整体降透明度。
4. **动效收敛**：保留既有 `--motion-duration-*` 与 240ms 折叠曲线；氛围层、无限循环动效按「用户可关闭、减少动态效果下静默」治理。

---

## 2. 证据与边界

### 2.1 已执行的验证

- 静态门禁：`check:css-tokens`、`check:ui-antipatterns`、`check:table-widths`（结果见 1.2）。
- 无头浏览器巡检：`npm run check:ui-harness`（representative 模式、Chromium、无后端 Mock，26 路由，覆盖桌面 1280×720 与移动 390×844，默认浅色为主）；`OpsSummary 七视图` 用例单独复跑 1 次确认稳定失败。
- 源码级核查：令牌与变量、组件用法统计、主题覆盖块、`prefers-reduced-motion` 覆盖、触控尺寸、弹层/空态组件使用、死选择器与重复样式。
- 对比度测算：按 WCAG 2.x 相对亮度公式对 `--color-primary-text` 及 4 套主色预设做浅/深色与 `opacity: 0.72/0.85` 叠加测算，与 axe 报出的值（3.11/4.38/3.35）一致。

### 2.2 未验证范围（明确不作为已通过结论）

- 未执行真实后端/真实权限/写入链路验收；harness 为 Mock。
- 未执行 `npm run test:e2e:visual` 截图基线对比，未记录 1440×900 / 1920×1080 新差异。
- 未执行深色主题 axe 抽检；harness axe 用例只覆盖浅色。
- 未执行 iOS/Android 真机、软键盘、横屏、安全区、读屏与 200% 缩放实测。
- 未对 `1920×1080`、`1366×768`、`768×768` 做本轮新截图（历史依据见 `docs/audits/ui-ux/` 既有报告，仅作背景，不作为新通过证据）。
- 未验证完整业务流程中的加载/失败/陈旧/重连状态（需真实后端或受控 Mock 场景）。

---

## 3. 十个维度审查与整改方案

优先级定义：**P1** 真实缺陷或阻断门禁/无障碍达标；**P2** 跨页视觉/体验偏差、规范偏离且影响面广；**P3** 局部清理、结构收敛或可选优化。每项含定位、证据、影响、建议、验证方式。

### 维度 1：信息层级、导航与页面骨架（UI-01 / UI-02）

**结论**：桌面信息架构由 `PageHeader`（59 个文件）、`ListPageQueryBar`（75）、`ProTable`（62）、`SplitDetailInspector`（44）、`FormDrawer`（57）、`DetailDrawer`（53）、`DataState`（53）共同承担，层级主干清晰；移动端 4-Tab Dock 固定为总览/告警/审批/作业（`MobileTabBar.vue:71-95`），未越红线。主要问题是**壳层与遗留实现漂移**，以及一套图标库残留两个文件。

| ID | 优先级 | 端 | 位置 | 现状证据 | 影响 | 建议改法 | 验证方式 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| D1-01 | P2 | 移动 | `src/layout-mobile/styles/mobile-common.css:1546-1568`、`src/views-mobile/MAlerts.vue:907-916` | `.m-search-wrap` / `.m-search-drawer` 无任何模板使用（渲染计数 0），仅剩死样式与 `:has()` 吸顶偏移规则 | 搜索吸顶偏移规则失真，后续维护者容易照旧类名写新页，且导致 D10-01 用例超时 | 删除 `.m-search-wrap` / `.m-search-drawer` 死样式；以 `.m-searchbar` 与 `.m-page:has(.m-searchbar)` 作为唯一吸顶口径，更新 harness 与 `mobileRouteInventory` | 全局 grep 死类为 0；`check:ui-harness` 移动搜索用例通过 |
| D1-02 | P3 | 桌面/移动 | `src/components/diagnosis/JobInstanceDiagnosisPanel.vue` 等 2 个文件 | 全仓 258 处 `@lucide/vue` 引用，仍有 2 处 `@element-plus/icons-vue`，其中 1 个文件两库混用 | 线宽、尺寸、语义命名与其余界面不一致，细节不统一 | 统一迁移到 `@lucide/vue`，保持既有图标语义；若确需 Element 图标保留单点豁免注释 | grep 引用清零；相关页面截图复核 |

### 维度 2：对齐、间距、圆角与阴影规格（UI-02 / UI-12）

**结论**：间距与字号已由双轴流体令牌（`--space-*`、`--font-size-*`、`--table-*-py`）统一，`1280×720` 与 `1440×900` 的表格密度可维持。真正的规格漂移集中在**阴影、圆角和 `!important`**：桌面全局样式与移动壳层存在多套肉眼近似但不一致的阴影字面量，移动端圆角散落在 5 档令牌之外的 10/11/14/18/22px，形成「卡片各圆各的、阴影各深各浅」的噪声。

| ID | 优先级 | 端 | 位置 | 现状证据 | 影响 | 建议改法 | 验证方式 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| D2-01 | P2 | 桌面 | `src/styles/app.css`、`src/styles/element-override.css` | 全局阴影字面量 13+15 处（去重 8+13 种），如 `0 1px 2px rgb(19 34 50 / 7%)`、`0 1px 3px rgb(15 23 42 / 9%)`、`0 1px 2px rgb(0 0 0 / 24%)`、`0 20px 60px rgb(0 0 0 / 16%)`；而令牌仅 `--shadow-card/sm/pop/surface/surface-hover` 五档 | 同类卡片/浮层阴影深浅不一，暗色下出现偏重或偏轻；每加一个页面就多一种近似值 | 将字面量按语义归并到现有 5 档；确需抽屉/模态大阴影时在 `tokens-handoff.css` 定义 `--shadow-overlay`（明暗各一）并统一 `element-override.css` 浮层引用；不改变 1440×900 可感知基线 | `check:css-tokens`；明暗主题对比截图；`test:e2e:visual` 人工复核差异 |
| D2-02 | P2 | 移动 | `src/layout-mobile/styles/mobile-common.css`、`src/views-mobile/*.vue` | 移动圆角令牌为 `sm 8 / md 12 / lg 16 / xl 20 / pill 999`（`mobile-tokens.css:59-63`）；裸值：10px×19、14px×6、18px×6、22px×2、11px×2、9px×2、7px×2、6px×2 等，token 使用仅 27 处；壳层还有 `border-radius: 18px !important` 的提示条 | 卡片、提示条、按钮圆角不在同一尺度，磨砂层次显得琐碎 | 10→`--m-radius-md`（或引入统一 `--m-radius-xs: 6px` 后 6/7px 归并）；14→`lg`；18/22→`xl`；对 action sheet / 提示条改用 `lg`/`xl` 并去掉 `!important`（或改用更高特异性的作用域选择器） | 静态 grep 裸圆角 px 归零；移动 390×844 截图复核 |
| D2-03 | P3 | 移动 | `src/layout-mobile/styles/mobile-common.css:1948-1960,2106-2118,2168-2180` 等 | 移动全局 `!important` 71 处，覆盖 Element 弹层/消息/选择器；存在 `color-mix(white 88%)` + 固定 `rgb(255 255 255 / 78%)` 边框的浅色硬编码（暗色另写一套） | 维护成本高，暗色/自定义主题易漏；同时绕开令牌 | 按「先提升选择器特异性、再最小范围保留 `!important`」收敛；把白色叠层改成语义令牌 `color-mix(in srgb, var(--color-bg-card) ...)`，避免 `white` 字面量 | `check:css-tokens`；浅/暗主题对比 |
| D2-04 | P3 | 桌面 | `tokens-handoff.css:632` | 紧凑密度覆盖 `--radius-content: 10px` 与常规 `12px`，属于有意变体（不是漂移） | 无 | 保留现状，并在 `design-tokens.md` 已有说明基础上无需新增规则 | 不适用 |

### 维度 3：色彩、令牌与控件降噪（UI-02 / UI-12）

**结论**：这是本轮**最需要优先修复**的维度。降噪基线（`design-tokens.md`「控件色彩降噪与视觉克制基线」）方向正确，但实现上用 `opacity` 做「非焦点行退后」，叠加在 `.is-plain` 的软色文字上，直接把达标的 `--color-primary-text`（浅色 6.13:1）压到 3.1–3.4:1，违反同文档「`--color-*-text` 明暗双主题均须 ≥ 4.5:1」与 L4「禁止用 opacity 叠灰」。此外，图表色板未跟随主色预设、暗色覆盖存在缺口。

| ID | 优先级 | 端 | 位置 | 现状证据 | 影响 | 建议改法 | 验证方式 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **D3-01 / P1-01** | **P1** | 桌面（浅色为主） | `src/styles/app.css:2813-2834`（行内按钮 `opacity: 0.72`）、`src/styles/element-override.css:935-938`（`.is-plain` 软色文字）、`src/components/ai/AiWelcomeStarters.vue:865-872`（`.ai-deck-card__cta { opacity: 0.85 }`） | axe 报 4 路由 serious：`/monitor/job-instances` 3.11:1（`#6d8abb` on `#eef2f9`，`.table-actions .is-plain.el-button--primary.el-button--small` 6 节点）、`/system/ai-chat` 4.38:1（`#5879b1` on `#fff`，`.ai-deck-card__cta` 1 节点）、`/system/api-keys` 与 `/system/parameters` 3.35:1（`#728dbd` on `#fff`，`.row-actions .el-button--primary.is-plain` 12+8 节点）。测算：`#3b61a3` 白底 6.13:1；×0.72 → `#728dbd` 3.35:1，叠在 `#eef2f9` → `#6d8abb` 3.12:1；×0.85 → `#5879b1` 4.39:1。4 套主色预设浅色 ×0.72 全部低于 4.5（blue 3.35/3.12、teal 3.76/3.54、violet 4.01/3.73、berry 4.43/4.15）；暗色 0.72 仍达标（blue 5.09） | 浅色主题下表格主操作与 AI 入口文字不达 WCAG AA，违反 `design-tokens.md` 硬约束；已导致门禁失败 | **不要把 opacity 用在文字按钮上**。行内退后改为只降背景/边框强度或使用新的语义令牌（例如默认态采用更低 `color-mix` 比例的软底、文字保持 `--color-*-text` 不透明），或仅对深色主题启用 opacity；`.ai-deck-card__cta` 去掉 `opacity: 0.85`，改用完整 `--color-primary-text`，hover 时以位移/下划线反馈。需同步复核 `.cell-empty`/`.text-placeholder` 等是否也有 opacity 叠灰 | `npm run check:ui-harness` axe 用例归零；对 4 主色预设×明暗×白底/凹陷底做对比度脚本复核 ≥4.5:1；`test:e2e:visual` 人工确认 1440×900 视觉差异并记录 |
| D3-02 | P2 | 桌面 | `src/charts/echarts.ts:34-54`、`src/views/ops/components/PlatformTenantOverview.vue:459-461`、`src/views/ops/components/TenantDailyProgress.vue:578-579` | `OPS_CHART_COLORS` / `OPS_CHART_COLORS_DARK` 是写死十六进制色板，`useChartTheme.ts` 只按明/暗切换，不读取 `data-accent` 主色预设；`PlatformTenantOverview` 按 `isDark` 手写 `#e6edf7/#1f2937/#a7b5c7/#64748b/#2f3d50/#e2e8f0`；`TenantDailyProgress` 手写 `rgba(148,163,184,...)` / `rgba(15,23,42,...)` | 切换青/紫/莓红主色预设后，页面按钮与图表仍为蓝色系，主题不统一；图表文字色在令牌调整后不同步；属于 UI-12「主题切换图表未跟随」 | 图表色板改为从当前主题语义变量解析（如 `getComputedStyle(document.documentElement).getPropertyValue('--color-primary')` 派生，状态色读取 `--color-success/warning/danger` 实际值），并监听主色预设/主题变化；手写文字色改用 `--color-text-primary/secondary/border` 解析结果。注意图表色饱和度豁免规则不变 | 在 4 主色 × 明暗切换下抓取图表配置快照；`useChartTheme` 单测 |
| D3-03 | P2 | 移动/桌面 | `src/views-mobile/MJobInstances.vue:1095`、`MWorkers.vue:637`、`MWorkflowViewer.vue:299,323`；桌面 `PlatformTenantOverview`、`TenantDailyProgress`、`StatusTag.vue:74`、`ExecutionFlowNode.vue:503`、`ShortcutPeekOverlay.vue:470`、`DisplayTypographyCard.vue:271`、`src/components/ai/AiAssistantLauncher.global.css`（55 处 rgba） | 移动 13 个视图/壳层文件含硬编码 `rgba/hex`；`mobile-common.css` 有 59 个 `html.dark` 覆盖块，但 `MJobInstances`/`MWorkers`/`MWorkflowViewer` 自身硬编码色无暗色覆盖；桌面 10 个文件用裸色且无暗色覆盖（部分为 `var(--token, #hex)` 兜底或 `color-mix` 中的白色） | 暗色下局部出现浅色浮层/阴影/分隔线偏亮；换主题时个别区域不跟随 | 逐一判断「兜底 fallback 被使用」「硬编码叠色」还是「图表数据色」：可令牌化的改为语义令牌 + `color-mix`；确实作为兜底的移除 fallback（令牌全仓已定义）；AI launcher 的 55 处 rgba 收敛为 6–8 个语义变量并补暗色 | 明暗主题各截图；`check:css-tokens`；grep 裸色清单下降 |
| D3-04 | P3 | 桌面 | `src/styles/app.css` 与 `element-override.css` 的 `.is-plain` / `.is-link` / `.is-text` 颜色链路 | `--button-soft-text` 由语义前缀选择器映射到各 `--button-*-soft-text`，链路完整；本次缺陷仅来自 D3-01 的 opacity | 链路本身无需重构 | 保留；如做 D3-01 令牌化，可新增 `--table-row-action-dim-bg` 一类语义变量，但必须在 `tokens-handoff.css` 明暗各定义一次 | 代码复核 |

### 维度 4：排版、字阶与长文本（UI-10 / UI-12）

**结论**：四层语义排版（L1–L4）与双轴流体字号令牌已在 `design-tokens.md` 定义清楚，表格/详情/表单分层有自动规则。实际代码仍大量用固定 `px` 字号和超配字重，冲淡了层级对比：真正需要「高级克制」的排版是**字重降档、字号走令牌**，而不是再把字调小。

| ID | 优先级 | 端 | 位置 | 现状证据 | 影响 | 建议改法 | 验证方式 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| D4-01 | P2 | 桌面/移动 | 全仓样式（示例：`src/views/system/MaintenanceSettings.vue:440`、`MyAccount.vue:532`、`AlertRoutingPanel.vue:579`、`src/views/workflow/designer/**` 多处、`src/views-mobile/**` 18 处） | `font-weight: 700` 桌面 52 处、移动 18 处；`550` 25 处、`650` 34 处（如 `TenantPackageImportWizard.css:300`、`SchedulerSnapshot.vue:1026`、`UsageSummary.vue:497`、`SystemStatusPage.css:397/572`、`MyAccount.vue:567/854`、`AiChat.css:296/386/410/765`、`ConfigSyncTab.css:583`） | 违反 `design-tokens.md`「克制 700，仅 KPI 大数与登录主标语」；非 Retina 屏易糊边；550/650 在部分中文字体下回退到 500/600 或 700，跨平台不一致 | 分批梳理：700 只保留 KPI 主值与登录主标语，其余改 600；550→500、650→600；优先处理 `system/`、`workflow/designer/` 与移动壳层。属于可见视觉变化，需按 `ui-ux-governance.md` 提交改前/改后截图对照 | grep 清单归零；截图对比记录 |
| D4-02 | P2 | 桌面/移动 | 50 个文件含 `font-size: 11px`、55 个文件含 `font-size: 11.5px`；如 `src/styles/app.css`、`src/layout/components/LayoutHeader.css`、`src/layout-mobile/MSearchBar.vue`、`src/views-mobile/M*` 等 | 硬编码 `px` 字号共 1039 处（桌面视图 696、全局 58、移动 240）；`<12px` 中 11px 桌面 58 / 移动 29，11.5px 桌面 101 / 移动 28。`design-tokens.md` 明确「禁止硬编码 10px/11px 中文小字，次级副文案/徽标/时间统一用 `var(--font-size-xs)`」。唯一 8.5px 位于 `TemplateDagPreview.vue:257`，已带 `/* font-size-micro-ok: 模板库缩略图 SVG 微缩徽章 */` 豁免 | 流体字号失效（小屏文字不随视口缩放）、跨页同角色字号不一，且无法被 `check:css-tokens` 拦截（门禁下限是 <11px，不限制 11/11.5px 字面量） | 新增长期收敛：把 L3/L4 场景的 11/11.5px 改为 `var(--font-size-xs)`；如要阻止回潮，可在 `check-css-tokens` 变更行规则增加 `11px/11.5px` 字面量告警并同步三层防线（AGENTS、Skill、pre-commit、CI 与 runbook 文档），不留只在文档的规则 | 变更行扫描结果；移动 320/375 与桌面 1280 截图复核 |
| D4-03 | P3 | 桌面/移动 | `src/views/workflow/designer/templates/TemplateDagPreview.vue:257` | 8.5px 已豁免，属 SVG 缩略徽章 | 无 | 保留现状 | 不适用 |

### 维度 5：表格、数据可视化与行操作（UI-03 / UI-04 / UI-11）

**结论**：表格静态列宽治理有效（119 张桌面表零违规），分页统一走 `TablePagerBar`（裸 `<el-pagination>` 为 0），行内操作已有统一降噪意图（但对比度实现需按 D3-01 修正）。本轮真实缺陷集中在 `/ops/summary` 时刻表 1280×720 命中遮挡；结构上还有 31 个 `<el-table>` 文件未走 `ProTable`、两套行操作包装类并存。

| ID | 优先级 | 端 | 位置 | 现状证据 | 影响 | 建议改法 | 验证方式 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **D5-01 / P1-02** | **P1** | 桌面 | `src/views/ops/OpsSummary.vue:621-624`、`src/views/ops/components/BusinessDayTimetable.css:392-430`、`src/utils/timetable.ts:7,151` | Harness `dashboard-control-hit-covered`：`/ops/summary?tab=daily-timetable` `[1280x720/zh-CN]` 与 `[en-US]` 各 1 条，`timetable__segment tone-running is-live` 中心被遮挡；`--grep "OpsSummary 七视图"` 复跑稳定复现。`@media (max-width:1439px)` 对绝对定位时段加 `min-width: 24px`，窄时段被撑宽后与后绘制兄弟时段重叠，后绘制覆盖中心；`.is-live` 未设提升层级 | 1280×720 笔记本上运行中时段无法点击命中，属于看板核心交互缺陷 | 删除 `.timetable__segment` 的 `min-width: 24px` 覆盖，改用不改变盒模型的命中扩展（例如 `.timetable__segment::before { content:''; position:absolute; inset:-8px -6px; }` 或同等的透明热区，且不拦截相邻时段）；为 `.timetable__segment:hover/:focus-visible/.is-live` 设置 `z-index`；若命中热区仍重叠，则对窄时段采用间距聚合/最小视觉宽度但保留独立 key，避免互盖。1440×900 基线不得改变 | 复跑 `OpsSummary 七视图` 用例归零；在 1280×720 与 1440×900 下人工点击最窄运行时段与相邻时段，确认命中当前对象；`test:e2e:visual` 人工复核 |
| D5-02 | P3 | 桌面 | 45 个文件用 `workspace-card`、62 个文件用 `ProTable`、80 个文件用 `<el-table>`，其中 31 个 `<el-table>` 文件未使用 `ProTable`（如 `JobInstanceDetail.vue`、`PartitionView.vue`、`WorkflowRunDetail.vue`、`TraceDiagnostic.vue`、各类 tabs 组件） | 同一「列表/表格」形态有直接 `el-table` 与共享 `ProTable` 两条路径 | 表格内边距、空态、toolbar、固定列悬停底色等跨页一致性依赖手写，容易漂移 | 只对新/改页面要求使用 `ProTable`；存量不在本轮大规模迁移，按「有实际缺陷或样式漂移时顺手收敛」处理；将 31 个未使用文件登记为技术债清单，不扩大本轮范围 | 新页面评审检查项；存量计数按季度回看 |
| D5-03 | P3 | 桌面 | `.table-actions`（23 处）与 `.row-actions`（`api-keys`、`parameters` 等 system 页） | 同为行内操作容器却有两套类名与间距，D3-01 中 axe 分别定位到 `.table-actions` 与 `.row-actions` | 样式规则、降噪、焦点态需写两遍；本次对比度缺陷也只覆盖到 `.table-actions` 的显式规则，`.row-actions`  sufferers 同一全局 `el-button` opacity 规则 | 统一到共享 `RowActions` 组件（或至少统一为一个类名），保留 ≤3 平铺、>3 折叠「更多」；同时修复 D3-01 | grep 类名统一；相关页面 axe 与截图 |

### 维度 6：状态、空态、加载与错误恢复（UI-08 / UI-09）

**结论**：移动端已有统一的 `MEmptyState.vue`（图标 + 原因 + 44px 下一步动作）与 `MSkeleton`，但**实际采用率不足**：16 个移动页面只有 4 个使用 `MEmptyState`，其余仍在用旧 `.m-empty` 单行文字或加载文字；桌面端则同时存在 `EmptyState`（61 文件）、`DataState`（14）、`ListEmptyState`（18）三套组件。加载/错误/陈旧状态的运行时行为本轮未验证，需后续受控场景补证。

| ID | 优先级 | 端 | 位置 | 现状证据 | 影响 | 建议改法 | 验证方式 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| D6-01 | P2 | 移动 | `src/views-mobile/`：仅 `MAlerts`、`MApprovals`、`MFileList`、`MJobInstances` 使用 `MEmptyState`；`MExecutionLog`、`MJobInstanceDetail`、`MOpsSummary`、`MOutbox`、`MWorkers`、`MWorkflowRunProgress`、`MWorkflowRuns`、`MWorkflowViewer` 用 `.m-empty`；`MMyAccount`、`MSystemStatus`、`MTenantDailyProgress`、`MDesktopOnly` 无空态组件 | `mobile-ui-paradigm.md` 要求「列表空态与加载失败态优先给出图标、原因说明与 44px 下一步操作按钮（`MEmptyState.vue`）」；当前多数页面仍退化为一行文字，空数据时大面积空白、无恢复动作 | 分批迁移到 `MEmptyState`：优先告警/作业/文件之外的列表与看板（`MWorkflowRuns`、`MOutbox`、`MOpsSummary`、`MWorkers`、`MExecutionLog`），错误态统一 `tone="error"` + 重试按钮；`MEmptyState` 已存在的页面保持 | 移动 390×844/375×667 空态与错误态截图；`check:ui-antipatterns`；组件使用计数 |
| D6-02 | P3 | 移动 | `MMyAccount.vue`、`MSystemStatus.vue`、`MTenantDailyProgress.vue` | 13/16 页面使用 `MSkeleton`；这 3 页无骨架屏（`MSystemStatus` 仅条件文本、`MTenantDailyProgress` 用 `common.loading` 文本、`MMyAccount` 无首屏加载） | 慢网首屏出现空白或文字跳动，和其余页面「先骨架后内容」不一致 | 为系统状态与租户日进度补 `MSkeleton` 列表；账户页若依赖会话同步，至少给出加载占位而非空白 | 429/慢网模拟截图（DevTools 节流，不写后端） |
| D6-03 | P3 | 桌面 | `src/views/` 同时存在 `EmptyState` 61、`ListEmptyState` 18、`DataState` 14 | 三套空态/状态组件职责重叠 | 同类空态在视觉和文案结构上可能不一致，新页面选择困难 | 在 `docs/engineering/` 现有说明中明确三者边界（若已有说明则按现约定执行）；不强制合并组件，避免大面积回归 | 文档核对；抽样页面截图 |
| D6-04 | 验证缺口 | 桌面/移动 | — | 本轮未模拟慢、空、失败、重连、部分依赖失败与陈旧数据 | 无法据此宣称错误/陈旧恢复达标 | 按 `ui-ux-governance.md` 第 4 节，用受控 Mock 或真实环境补三条任务链的状态样本；不纳入本轮视觉改动 | 后续验收记录 |

### 维度 7：弹层、抽屉与浮层（UI-06）

**结论**：浮层基线已在 `element-override.css` 统一（抽屉 `>=960px` 四周 12px 留边 + `--radius-content` + 遮罩轻雾/暗色 54%），`FormDrawer`/`DetailDrawer`/`FormDialog` 使用广泛（57/53/54 文件）。仍有 13 个桌面视图直接写 `<el-dialog>`、1 个直接写 `<el-drawer>`，其中部分是确认/帮助类，不都该强套表单组件，但需逐项判定并登记例外。

| ID | 优先级 | 端 | 位置 | 现状证据 | 影响 | 建议改法 | 验证方式 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| D7-01 | P2 | 桌面 | 13 个 `<el-dialog>` 文件：`FileAuditDialog.vue`、`JobInstanceList.vue`、`TenantList.vue`、`UserBatchProvisioningDialog.vue`、`NotificationWebhooksTab.vue`、`AccountSecurityFactorsManager.vue`、`MyAccount.vue`、`ApiKeyList.vue`、`ShortcutHelpButton.vue`、`TemplateLibrary.vue`、`WorkflowDefinitionList.vue`、`JobBundlePrefillDialog.vue`、`OpsDiagnostic.vue`；裸 `<el-drawer>` 1 处 | 裸弹层缺少统一的 footer 主次、窄屏换行、焦点进入/归还与 dismiss 策略，需逐页手写，易与 `FormDialog`/`FormDrawer` 行为分叉 | 表单/编辑类改为 `FormDialog` 或 `FormDrawer`；纯确认/帮助/预览类保留 `el-dialog` 但登记「为什么不用共享组件」，并统一 footer 对齐、宽度档位（现有字面量 440/460/480/580/760px 收口到 3 档）与关闭行为 | 逐文件核对；弹层键盘 Esc/焦点归还抽检；`check:ui-harness` 相关用例 |
| D7-02 | P3 | 桌面/移动 | 移动 `MPickerSheet.vue`、`MActionSheet.ts`、`MobileNotificationSetting.vue`；桌面 `ShortcutPeekOverlay.vue`、`CommandPalette.vue` | 移动已有底部菜单/选择器范式与焦点归还 hook；桌面全局浮层结构存在多处自建遮罩与 z-index | 新浮层可能重复造轮子或层级打架 | 新增浮层优先复用现有组件；对自建遮罩的 55 处硬编码阴影随 D2-01 统一到 `--shadow-pop`/`--shadow-overlay` | 代码评审；截图 |

### 维度 8：焦点、键盘、对比度与无障碍（UI-14 / UI-12）

**结论**：焦点环守卫有效——`outline: none` 全仓 33 处中，`MPickerSheet.vue:312` 与 `MSearchBar.vue:151` 有 `/* focus-ring-override: 原因 */` 并由外层 `:focus-within`/`.m-searchbar--focused` 呈现，`QuickPalette.vue:264-267` 在同规则块内提供 `border-color + box-shadow` 替代环，因此 `check:css-tokens` 通过；`@keyframes` 55 个全部在文件级有 `prefers-reduced-motion` 退场（0 个缺失）。主要缺口是 D3-01 的对比度缺陷，以及**深色主题没有 axe 抽检**。

| ID | 优先级 | 端 | 位置 | 现状证据 | 影响 | 建议改法 | 验证方式 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| D8-01 | P1 | 桌面 | 同 D3-01（`app.css:2816`、`element-override.css:938`、`AiWelcomeStarters.vue:872`） | axe 浅色 4 路由 4 类 serious 违规（3.11/4.38/3.35/3.35） | 无障碍门禁失败，浅色主操作用户阅读困难 | 见 D3-01 | 见 D3-01 |
| D8-02 | P2 | 桌面/移动 | `e2e/ui-invariant-harness.spec.ts:2061` 起的 axe 抽检 | 用例标题为「核心页面 axe-core WCAG 2.0 AA 无障碍抽检（浅色）」，仅覆盖浅色；暗色主题虽有 `--color-*-text` 校准，但无自动门禁验证 | 暗色 placeholder/次级文字/嵌套页签若回退不会被发现（`design-tokens.md` 明确要求双主题 ≥4.5:1） | 增加暗色主题 axe 抽检（至少 4 个当前失败路由 + 代表性列表/详情/移动卡片页），样本从既有路由清单复用；门禁扩展需按三层防线同步规则与 runbook | 新用例在修复后通过；正反例验证（故意注入低对比 token 应失败） |
| D8-03 | 验证缺口 | 桌面/移动 | — | 未做实际键盘走查、读屏、200% 缩放、中文输入法/语言切换校验 | 不能宣称键盘与缩放达标 | 在批次 B/C 验收时按 `common-ui-checks.md` UI-14 手工走查并记录浏览器与版本 | 手工验收记录 |

### 维度 9：动效、节日氛围与视觉噪音（UI-09 / UI-12）

**结论**：动效基础设施克制且合规：无限循环动效 61 处（排除 `m-infinite` 命名）均有文件级 `prefers-reduced-motion` 退场守卫，`@media (prefers-reduced-motion: reduce)` 覆盖 94 个文件，弹层遮罩在减少动态效果下关闭模糊（`app.css:2985`）。**与「高级克制」张力最大的是节日氛围层**：默认开启、13 个节日全年自动触发 Canvas 粒子与礼花，桌面 24–48 粒、移动 12–22 粒，且 `isAutomatedBrowser()` 在自动化环境下返回 false（`useFestivalAtmosphere.ts:31-33,171`），意味着**现有门禁从未看到过它的真实效果**。

| ID | 优先级 | 端 | 位置 | 现状证据 | 影响 | 建议改法 | 验证方式 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| D9-01 | P2（需产品决策） | 桌面/移动 | `src/composables/useFestivalAtmosphere.ts:20-24,46-49,171`、`src/App.vue:8`、`src/components/common/FestiveOverlay.vue`、`src/utils/chineseFestivals.ts`（13 节日，`desktopCount` 24–48、`mobileCount` 12–22）、`LayoutHeader.vue:185`、`MobileAppBar.vue:65` | 服务端默认 `{ enabled: true }`，本地默认 `readLocalEnabled() === true`；满足节假日日期时全站挂载全屏 Canvas 粒子 + `canvas-confetti` 礼花；`data-festive-tint` 默认关（仅 `=== '1'` 开启）；移动顶栏与桌面顶栏同时显示节日徽标 | 与「高级、克制」目标存在直接张力；粒子叠在数据看板/表格上会分散注意力，且对低端移动设备增加渲染开销；自动化门禁跳过氛围层，质量保障看不到它 | 提供给用户选择的 3 个方案（见第 6 节）：保留默认但降密度/降时长、改为仅登录页与空态展示、或默认关闭由用户主动开启。无论选哪种，都在 `prefers-reduced-motion` 下静默（已有），并在开启时限制为一次性入场而非持续循环 | 关闭节日的常规页面与模拟节日日期（`?festival=` 预览参数）双截图；真机帧率/耗电人工抽测 |
| D9-02 | P3 | 桌面/移动 | `app.css` 50 + `element-override.css` 69 + `mobile-common.css` 71 处 `!important`；`backdrop-filter` 分布 | 磨砂主要落在顶栏/底栏/吸顶页签/弹层（符合移动范式「磨砂集中在壳层」），但 `mobile-common.css:1948/2106/2168` 等消息/提示/底部菜单使用 `18/20px` 圆角 + `!important` + `white 88%` 硬编码 | 与令牌体系重复、后续主题调整成本高；圆角 18/20 与 D2-02 重叠 | 与 D2-02/D2-03 合并处理：`!important` 能降则降；消息与弹层圆角归并到 `--m-radius-lg/xl`；不改变现有视觉节奏 | 静态计数下降；截图对比 |
| D9-03 | 验证缺口 | 桌面/移动 | — | 未在 1440×900 与移动真机观察过渡、叠卡、页面切换 | 不能宣称动效体验通过 | 后续按 `ui-ux-governance.md` 第 4 节做减少动态效果 vs 正常模式对照记录 | 后续验收记录 |

### 维度 10：移动端 `/m/*` 适配与触控（UI-13 / UI-19）

**结论**：移动端的结构性红线守得住：无第 5 主 Tab、无原生 `<select>`（全仓 0）、`src/views-mobile` 与 `src/layout-mobile` 中无 `el-table/el-dialog/el-drawer/el-card` 重型容器（`check:ui-antipatterns` 零违规）。问题集中在**壳层触控尺寸普遍低于 40/44px 范式下限**且硬编码了 28–36px 而非消费 `--m-touch-min: 40px` / `--m-touch-primary: 44px`（`mobile-tokens.css:76` 附近定义），以及前述空态/骨架/圆角/条目漂移。

| ID | 优先级 | 端 | 位置 | 现状证据 | 影响 | 建议改法 | 验证方式 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **D10-01 / P1-03** | **P1** | 移动 | `e2e/ui-invariant-harness.spec.ts:872,1126,1137-1138`、`src/router/mobileRouteInventory.ts:191`、`src/layout-mobile/styles/mobile-common.css:1546-1568`、`src/views-mobile/MAlerts.vue:907-916` | `/m/files` 正文锚点选择器 `.m-arrival-strip` 已不存在；搜索用例等待 `.m-search-wrap input` 超时 180s；两处旧类仅剩死样式 | 门禁红且耗时；真实移动端回归被 2 个假失败掩盖 | 与 D1-01 合并：选择器改为 `.m-tabs`（文件页）与 `.m-searchbar`（搜索），或统一加 `data-ui` 稳定锚点；清理 dead CSS；更新路由清单并复跑 | `npm run check:ui-harness` 26 路由全绿（目标 0 failed），耗时不再出现 180s 等待 |
| D10-02 | P2 | 移动 | 壳层交互控件：`MobileAppBar.vue:602-603`（搜索按钮 30×30）、`642-643`（账户按钮 30×30）、`664-665`（头像 28×28）；`MobileLayout.vue:279-282`（28×28）；`MPickerSheet.vue:264-265`（关闭 32×32）；`MSearchBar.vue:147`（输入高度 32）；`MRelativeTime.vue:54`（min-height 32）；`MInstallHint.vue:182`（min-height 32）；`mobile-common.css:148`（`.m-infinite` 28）、`539`（`.m-inline-pill` 36）、`743`（`.m-copy-text` min-height 32）、`1604/1663/2329`（`m-quick-filter` 等 36） | `mobile-ui-paradigm.md` 要求触控高度至少 40px（独立主按钮 44px），关闭触控区 ≥40px；页面已有 `--m-touch-min: 40px` / `--m-touch-primary: 44px` 令牌，但上述控件硬编码 28–36px | 单手操作易误触，尤其顶栏搜索/账户、底部选择器关闭、长 ID 复制热区 | 视觉尺寸保持精致（30px 圆点仍可 30px），用透明扩展热区（`::after`/padding）把可点区域提到 40–44px，并统一改用 `--m-touch-min/primary` 而非字面量；`m-copy-text` 至少 40px；同时对 320px 宽度防止顶栏按钮相互挤压（可在 320 断点略缩间距） | 移动 320×568、375×667、390×844 下测量控件命中矩形/`elementFromPoint` 中心命中；`test:e2e:visual` 人工确认；真机手测 |
| D10-03 | P2 | 移动 | 16 个移动页空/错态覆盖不足（见维度 6 D6-01） | 见 D6-01 | 见 D6-01 | 见 D6-01 | 见 D6-01 |
| D10-04 | P2 | 移动 | `MFileList.vue` 与全站移动圆角（见 D2-02）、`MAlerts` 死样式（D1-01） | 见 D1-01 / D2-02 | 视觉不一致、维护负担 | 见 D1-01 / D2-02 | 见 D1-01 / D2-02 |
| D10-05 | P3 | 移动 | 移动 3 视图硬编码色无暗色覆盖（见 D3-03） | 见 D3-03 | 见 D3-03 | 见 D3-03 | 见 D3-03 |

---

## 4. 总整改清单（按优先级）

| 优先级 | 编号 | 事项 | 端 | 主要证据位置 | 是否为可见视觉变更 |
| --- | --- | --- | --- | --- | --- |
| **P1** | D3-01 / D8-01 | 修复 4 路由 axe 浅色对比度（行内按钮 opacity 0.72、AI CTA opacity 0.85） | 桌面 | `app.css:2816`、`element-override.css:938`、`AiWelcomeStarters.vue:872` | 是（仅弱化态，需基线复核） |
| **P1** | D5-01 | 修复 OpsSummary 时刻表 1280×720 时段中心遮挡 | 桌面 | `OpsSummary.vue:621-624`、`BusinessDayTimetable.css:392` | 轻微（1280 命中区） |
| **P1** | D10-01 / D1-01 | 修复移动选择器漂移 + 清理 `.m-search-wrap`/`.m-search-drawer` 死样式与清单 | 移动/测试 | `ui-invariant-harness.spec.ts:872,1126`、`mobileRouteInventory.ts:191`、`mobile-common.css:1546-1568` | 否（测试与死代码） |
| P2 | D10-02 | 移动壳层触控目标提升至 40–44px 并消费 `--m-touch-*` | 移动 | `MobileAppBar.vue:602/642/664`、`MPickerSheet.vue:264`、`MSearchBar.vue:147` 等 | 是（仅命中区） |
| P2 | D3-02 | 图表色板与主色预设/主题联动，移除手写颜色 | 桌面 | `charts/echarts.ts:34-54`、`PlatformTenantOverview.vue:459-461`、`TenantDailyProgress.vue:578-579` | 是（切换预设时生效） |
| P2 | D3-03 | 清理移动/桌面无暗色覆盖的硬编码色与 AI launcher 55 处 rgba | 双端 | 见 D3-03 | 是（暗色局部） |
| P2 | D6-01 | 移动空/错态迁移到 `MEmptyState`（12 页缺口） | 移动 | `src/views-mobile/*.vue` | 是 |
| P2 | D4-01 | 收敛 `font-weight: 700/650/550` | 双端 | 见 D4-01 清单 | 是 |
| P2 | D4-02 | 11px/11.5px 硬编码字号收敛到 `--font-size-xs`（可加变更行门禁） | 双端 | 50 + 55 文件 | 轻微（跨视口） |
| P2 | D2-01 / D2-02 | 阴影字面量归并到 5 档 token；移动裸圆角归并到 `--m-radius-*` | 双端 | `app.css`、`element-override.css`、`mobile-common.css` | 是（幅度小） |
| P2 | D7-01 | 13 个裸 `el-dialog` / 1 个裸 `el-drawer` 分类收口 | 桌面 | 见 D7-01 清单 | 是（弹层） |
| P2 | D9-01 | 节日氛围层默认策略与粒子密度（需产品决策） | 双端 | `useFestivalAtmosphere.ts`、`chineseFestivals.ts` | 是（节日期间） |
| P2 | D8-02 | 补充暗色主题 axe 抽检用例 | 双端/测试 | `ui-invariant-harness.spec.ts:2061` | 否（测试） |
| P3 | D1-02 | 清除残留 `@element-plus/icons-vue` 引用 | 双端 | `JobInstanceDiagnosisPanel.vue` 等 2 文件 | 否/轻微 |
| P3 | D2-03 / D9-02 | 降低移动 `!important` 与白色硬编码叠层 | 移动 | `mobile-common.css:1948/2106/2168` 等 | 轻微 |
| P3 | D5-02 | 31 个未用 `ProTable` 的 `<el-table>` 登记技术债、新页强制 `ProTable` | 桌面 | 见 D5-02 | 否 |
| P3 | D5-03 | 统一 `.table-actions` / `.row-actions` | 桌面 | system 页与列表页 | 轻微 |
| P3 | D6-02 | 3 个移动页补骨架屏 | 移动 | `MMyAccount`、`MSystemStatus`、`MTenantDailyProgress` | 是（加载瞬间） |
| P3 | D6-03 | 明确三套桌面空态组件边界 | 桌面 | `EmptyState`、`DataState`、`ListEmptyState` | 否 |

---

## 5. 分阶段实施建议（未获确认前不实施）

### 批次 A：门禁转绿与真实缺陷修复（P1）

- **范围**：D3-01 / D8-01、D5-01、D10-01 / D1-01。
- **原则**：不改 1440×900 既有视觉基线；D3-01 的修复以「去掉文字按钮 opacity」为最小改动，若涉及按钮默认态底色微调须先提交改前/改后对照。
- **出口条件**：
  - `npm run check:ui-harness` 26 路由 0 failed（含 axe 与 OpsSummary 七视图）；不再出现 180s 等待。
  - `npm run check:css-tokens`、`check:ui-antipatterns`、`check:table-widths` 保持通过。
  - `npm run test:e2e:visual` 若产生差异，逐张人工复核并记录原因，禁止自动更新基线。
  - 4 套主色预设 × 明/暗对比度脚本复算均 ≥4.5:1。

### 批次 B：视觉收敛（P2，需用户确认可见变更）

- **范围**：D10-02、D2-01、D2-02、D3-02、D3-03、D4-01、D4-02、D6-01、D7-01。
- **流程**：按 `docs/engineering/ui-ux-governance.md` 第 2 节，先固定基线截图（1440×900 桌面 + 390×844 移动，明暗双主题），对每项提交「定位 / 现状 / 方案 / 对照 / 决策」记录；用户确认后再改。
- **建议顺序**：先触控热区（影响单手操作，视觉几乎无变化）→ 空态统一 → 字重降档 → 阴影/圆角归并 → 图表主题 → 弹层收口。
- **出口条件**：预览基线与拟议效果图人工对照通过；移动 320 宽度无溢出；`check:ui-harness` 与双端视觉基线无未解释差异。

### 批次 C：治理与体验增强（P2/P3）

- **范围**：D8-02（暗色 axe）、D9-01（节日氛围产品决策）、D1-02、D2-03、D5-02、D5-03、D6-02、D6-03、D9-02。
- **出口条件**：新增门禁按三层防线同步（`AGENTS.md` / `docs/coding-conventions.md`、Skill、pre-commit、CI 与 runbook 文档），并有正反例测试。

---

## 6. 需要用户决策的事项

1. **节日氛围层的「克制」取舍（D9-01）**：
   - 方案 A（推荐，改动最小）：保留「默认开启」产品行为，但降低密度与时长——桌面粒子减半、移动仅保留少量静态/缓动点，礼花仅限登录成功等明确瞬间，数据页不持续飘落。
   - 方案 B：默认仅在登录页与空态/欢迎态展示，进入数据页面自动隐藏。
   - 方案 C：默认关闭，由用户在「我的账户/平台设置」主动开启，保持现有预览参数 `?festival=` 供节日验收。
2. **是否授权实施批次 A（P1 修复）**：仅涉及 3 个真实问题与测试/死样式清理，不改变整体风格；是否同意在修复后跑 `test:e2e:visual` 并人工复核差异。
3. **视觉收敛的授权粒度（批次 B）**：是一次性批准整批，还是按「触控热区 → 空态 → 字重 → 阴影/圆角 → 图表 → 弹层」逐项确认改前/改后对照后再实施。
4. **是否收紧静态门禁（D4-02）**：是否同意把 `font-size: 11px/11.5px` 字面量（或 `opacity` 降低文字对比度）纳入变更行静态检查；这需要同步更新 `AGENTS.md`、Skill、pre-commit 与 CI，属于治理规则变更。
5. **工作区未提交改动的归属**：审查时工作区存在并行会话的未提交改动且发生过换批（审查中曾看到 `monitor/`、`styles/app.css` 改动，随后看到 `diagnosis/`、`observability/TraceDiagnostic.*` 与 `src/utils/aiTroubleshootEligibility.*`）；实施本轮修复前需先确认这些会话已收口或转入独立 worktree，避免与本轮改动混淆。按 `shared-worktree-isolation` 原则，本轮只新增/修改了审计文档与索引。

---

## 7. 验证与回归矩阵

| 层级 | 命令 / 方法 | 期望 | 当前状态 |
| --- | --- | --- | --- |
| 静态令牌与样式 | `npm run check:css-tokens` | 通过 | 已通过 |
| 反模式 | `npm run check:ui-antipatterns` | 通过（409 Vue） | 已通过 |
| 表格列宽 | `npm run check:table-widths` | 通过（362 组件/119 表） | 已通过 |
| 无头 UI 不变量 | `npm run check:ui-harness`（representative） | 26 路由 0 failed | **4 failed / 6 passed**，待批次 A 修复 |
| 定向复现 | `node scripts/run-playwright.mjs test --config playwright.ui-harness.config.cjs --grep "OpsSummary 七视图"` | 0 failed | 稳定失败（D5-01） |
| 视觉基线 | `npm run test:e2e:visual` | 人工复核差异，不自动更新 | 本轮未执行 |
| 文档 | `npm run check:docs`、`npm run check:docs-freshness` | 通过 | 本轮写入后执行 |
| 真实环境/真机 | 目标环境 + iOS/Android 真机 | 另行验收 | 未执行 |

---

## 8. 关联文档

- 设计令牌与视觉基线：`docs/engineering/design-tokens.md`
- 控制台 UI/UX 第二阶段治理与证据规则：`docs/engineering/ui-ux-governance.md`
- 移动端开发范式：`docs/engineering/mobile-ui-paradigm.md`
- UI 检查表：`.agents/skills/frontend-ui-ia-review/references/common-ui-checks.md`
- 同日前端移动评审（M01–M06 状态）：`docs/audits/ui-ux/mobile-ui-ux-review-2026-12-27.md`
- 本轮历史基线：`docs/audits/ui-ux/README.md`

## 9. 作业运行与工作流运行详情重构提案（2026-12-27，待评审）

### 9.1 目标与现状

值班人员从告警进入，先判断影响、定位失败对象，再决定是否联系管理员。研发要复现某次尝试并找到对应日志。平台管理员要确认恢复范围与重复写入风险。租户管理员能查看运行并处理获授权的审批。角色边界沿用[运行与审批指南](../../user-guide/runs-and-approvals.md)。

本轮依据前端 a1509017 及当前未提交改动。已在调整的公共头部、作业概览、异常诊断入口继续保留。主要问题是选择和排障上下文分散。

- 作业页 JobInstanceDetail 在 JobExecutionPanel 下另设概览、步骤、分区、心跳、最近运行与诊断等页签。用户从阶段定位到某个分区的某次尝试，需要跨区域找对应记录。
- 工作流页 WorkflowRunDetail 在 WorkflowExecutionPanel 之外维护独立分页节点表。图中 selectedNode 由面板本地持有，父页接收快照，图上选择与表内展开缺少统一定位。
- 保留现有两类详情路由和组件。共享运行身份、状态提示、对象选择、证据展示和返回行为。工作流解释依赖，作业解释数据处理，两者分别设计主体。

### 9.2 开源参考及取舍

| 可借鉴的设计 | 本系统采用方式 |
| --- | --- |
| [Apache Airflow 的运行视图与任务实例详情](https://airflow.apache.org/docs/apache-airflow/stable/ui.html) | 图、列表都能选中同一对象，打开本次运行的关联作业和日志。保留业务日、租户、分区和提交结果。 |
| [Argo Workflows 对 Retry 与 Resubmit 的区分](https://argo-workflows.readthedocs.io/en/latest/workflow-actions/) | 用动作名称明确对象和范围。本系统的重放申请、执行语义与审批按已有契约处理。 |
| [GitLab 的可折叠作业日志](https://docs.gitlab.com/ci/jobs/job_logs/) | 默认聚焦失败尝试附近的授权日志，按需展开上下文。无片段接口时跳转现有日志查询，带入实际作业 Trace。 |

优先复用现有 Vue 组件、执行图与查询能力，避免引入第二套调度平台。第一期不依赖新增诊断服务。

### 9.3 页面结构和操作路径

桌面宽屏的公共首行显示返回入口、名称、状态、运行 ID、租户、环境和业务日。第二行显示耗时、快照时间与当前最重要的一条结论。低频标识、参数和原始报文按权限收起。主区约占三分之二，右侧只展示选中对象。空间不足时改为单栏，证据紧跟选中项，避免同时出现多层滚动条。

| 运行状态 | 工作流运行详情 | 作业运行详情 |
| --- | --- | --- |
| 执行中 | 并列展示运行、等待、失败数量和最长等待节点。只在有依赖证据时说明阻塞原因，调度游标不代表执行位置。 | 展示当前阶段、各分区进度、最近心跳。无可信总量时显示计数和耗时，省略百分比。 |
| 失败 | 首次进入优先定位失败节点。多个失败可逐项切换，区分直接失败和下游跳过。图与列表共享选择，侧栏展示依赖、关联实例及诊断入口。 | 默认定位当前失败步骤和尝试，列出失败分区、错误信息、检查点和日志入口。历史中断独立展示，避免覆盖后续成功结果。 |
| 成功或其他终态 | 分开统计成功、失败、跳过与其他终态。完成 4/4 不能标为全部成功。图使用本次运行冻结定义，缺失时保留节点表并说明原因。 | 先看结果、耗时及读入、处理、提交实际数量。缺失显示“—”，真实零显示 0。支持对比最近运行，不能由处理量推断已发布。 |

示例采用模拟数据。日终清算 W-7042 的四个节点已结束，其中一个成功、一个失败、两个跳过。首屏选中“账务核对”，点击“查看失败作业”进入 J-2081，直接看到处理阶段分区 07 第二次尝试的金额格式错误。返回后仍选中原节点。若仅有节点失败而无实例关联，就停在节点证据，提示缺少关联，不猜测最近一次同名作业。

手机沿用 MWorkflowRunProgress 与 MJobInstanceDetail。顶部压缩为身份、状态和更新时间，默认展示异常摘要和按状态筛选的节点列表。点开单项查看证据与上下游，再进入作业。保留步骤、诊断及按权限查看报文的入口，不在小屏缩放桌面 DAG。用文字与图标共同表达状态，支持键盘选择、焦点返回和长标识换行。刷新保持阅读位置。

### 9.4 状态、数据与恢复边界

1. 父页持有选中对象。图和表只发出选择事件，共用详情查询。链接按需携带页签、节点运行 ID、阶段、分区和尝试标识，长 ID 保持字符串。已有明确定位优先于默认选择。筛选隐藏或跨页时提示“定位选中项”，不能只凭当前页判定已删除。返回恢复列表条件、页码和滚动位置，不恢复旧确认框。
2. 实时刷新不抢走用户选择。断流保留最后快照并标明时间，低频重查。租户、账号或运行变化时隔离旧响应并清除预览。选中项失效时停止该对象操作，提示重新选择。无权限、无数据、加载失败分别展示。
3. 单作业重试、失败分区重试、失败作业节点重放、整轮重放分别命名。节点操作留在节点详情，整轮操作放运行级菜单。仅平台管理员可提交重放申请。节点重放要求根运行失败、JOB 节点失败且存在有效关联实例，整轮重放要求根运行已终态。
4. 预览展示目标、范围、外部写入风险和审批要求。以服务端预览为准，缺少影响范围时不自行推断。外部结果未知时阻断重放。提交前复核当前租户、账号、权限、维护冻结、对象及最新状态。防重复提交，超时先回查，禁止自动重放。申请受理后展示审批进度，不能提示恢复成功。

### 9.5 实施次序与验收

| 批次 | 改动 | 验收目标 |
| --- | --- | --- |
| 1 | 保留公共头部，补齐状态摘要、失败作业入口、手机异常优先列表和返回定位 | 用成功、运行中、失败三类样本邀请值班人员试用，目标 10 秒内说清运行状态与影响。有明确关联和错误证据的样本，从工作流到作业错误不超过两次点击。 |
| 2 | 统一图表选择，串联阶段、分区、尝试与日志 | 验证多失败、分页过滤、无冻结图、迟到响应、断流和返回。切换同一对象不重复拉取相同详情，刷新不改变阅读目标。 |
| 3 | 按范围整理恢复预览，核对审批回执 | 验证只读、租户管理员、平台管理员，覆盖冻结、切租户、重复点击和外部结果未知。真实隔离环境核对申请、审批、实际新运行和审计记录。 |

桌面检查 1440、1280、820，手机检查 390、375、320 宽度及真机返回与滚动。按两类详情页分别灰度，保留旧页回退入口，回退后继续按原申请编号查询，避免重复提交。

本轮仅为方案和独立模拟原型。Chrome 在 1440、375、320 宽度验证了节点切换、作业下钻、返回、两类预览和只读角色隐藏操作，未发现页面横向溢出。仓库 Mock 巡检的显式路由筛选使用 startsWith('/m')，导致 /monitor/ 也进入手机组，桌面组通过不能证明覆盖。手机组报错包含工作流组件异常边界，需先按 /m/ 精确分组再复测。以上不代表真实运行页面、真机、用户计时或后端闭环通过。

### 9.6 两个运行入口的系统设计复核（2026-12-27，阶段建议）

范围为桌面工作流运行、作业运行及其归属关系。依据前端 a1509017 工作区、后端 ADR-048 与 docs/architecture/core-model.md。按运行快照只读抽样一个本地租户，28 次顶层运行中 22 次受管单作业关联 22 个作业实例，另 6 次关联 18 个实例。Chromium 1440×900 中文浅色管理员模拟数据确认受管记录按普通工作流展示，点击运行 ID 可进入工作流详情。样本不代表生产分布，未执行真实控制操作。

- P2 归属不清。WorkflowRunList.vue 未区分受管运行，JobInstanceList.vue 列表缺少所属编排上下文。保留两个入口和统一调度模型。工作流运行默认聚焦用户编排，作业运行展示所有实际作业并区分独立执行和工作流节点，可追溯所属运行。按启动时 single_job_definition_id 区分受管关系，历史空值需核实，不能按节点数量判断。
- 隐藏受管记录前须保留未生成实例的等待、失败和取消记录的可查入口，以及根运行操作与历史深链。整轮取消、重放与单实例操作分清影响范围，统计分别按顶层运行和实例计数。验证受管启动失败、单节点人工编排、多节点、重试和历史记录，列表与总数须在服务端使用相同条件。仅记录设计建议，未变更功能。

#### 9.6.1 复核结论与实施收口（2026-12-30 · FE-IA-1227-02）

依据后端 `origin/main` 权威契约（ADR-048、`WorkflowRunQueryRequest`、`ConsoleWorkflowRunResponse`、`ConsoleJobInstanceResponse`、`JobExecutionProgressResponse`）与前端当前监控、移动端及批次日视图（`WorkflowRunList.vue`、`WorkflowRunDetail.vue`、`JobInstanceList.vue`、`JobInstanceDetail.vue`、`JobRunProfileRail.vue`、`MWorkflowRuns.vue`、`MJobInstanceDetail.vue`、`BatchDayWindow.vue`、`BatchDayGovernanceDrawer.vue`、`BatchDayReplay.vue`）完成复核，结论如下：

1. **保留双入口与 ADR-048 顶层运行模型，禁止纯前端隐藏受管单作业运行**：
   - 核实后端 `WorkflowRunQueryRequest`（`/api/console/queries/workflow-runs`）目前尚无服务端 `runOrigin` / `excludeManagedSingleJob` 过滤参数。按 §9.6 与 ADR-048 约束（列表与 `total` 须在服务端使用同一条件，且不得隐藏尚无作业实例的启动失败/等待/取消记录），前端不在客户端静默剔除受管运行，确保分页总数准确与异常运行 100% 可查。
2. **明确展示归属与控制边界（本轮已落地前端整改与单测）**：
   - **工作流运行列表与详情（`WorkflowRunList.vue` / `WorkflowRunDetail.vue` / `MWorkflowRuns.vue`）**：严格按定义上的 `singleJobDefinitionId != null`（绝不按节点数量）区分「受管单作业」与「用户编排」，并补齐来源作业定义直达（`/jobs/definitions/:id`）与关联作业实例直达（携带 `fromWorkflowRunId`）。当顶层运行尚无任何 `job_instance`（如启动校验失败、排队等待或启动前取消）时，列表与详情明确呈现「尚无作业实例」状态提示，同时保持整轮取消、终止、暂停/恢复与整轮重放控制可达。
   - **作业运行列表与详情（`JobInstanceList.vue` / `JobInstanceDetail.vue` / `JobRunProfileRail.vue`）**：列表按后端 `rootTriggerType` / `triggerType === 'EVENT'` / 快照 `workflowRunId` 区分工作流节点派发与独立执行，并提供所属工作流运行溯源链接；详情页同时承接 `execution-progress`、路由参数（`fromWorkflowRunId` / `workflowRunId` / `fromNodeCode` / `nodeCode`）及快照兜底的节点溯源信息，回跳父工作流运行自动携带 `nodeCode` 精准定位，并在切换实例或租户时重置旧溯源状态；单实例重试与失败分区重试留在作业实例侧，整轮控制留在工作流运行侧。
   - **批次日视图（`BatchDayWindow.vue` / `BatchDayGovernanceDrawer.vue` / `BatchDayReplay.vue`）**：以日历/业务日维度承载日终窗口、单日治理、区间重放与结果版本治理，分别直达作业实例列表与计划触发记录，与顶层运行/实例监控边界清晰、无双入口冲突。
3. **后续后端可选演进前置条件（明确记录，不在前端伪造）**：
   - 若后续产品需要「工作流运行列表默认仅看用户编排」，须先在配对后端 `WorkflowRunQueryRequest` 增加服务端 `runOrigin`（含保留未生成实例异常记录的策略）过滤与对应 `total` 统计，并视需在 `ConsoleJobInstanceResponse` 投影 `workflowRunId` / `nodeCode`；在后端契约就绪前，当前「显式归属标识 + 全量诚实分页 + 双向溯源」为最终收敛形态。
   - 验证边界：本轮已通过 Vitest 单元/组件回归、TypeScript 类型检查、ESLint、i18n 与构建验证；真实多角色后端与真机联调留待目标环境验收。
