# 组件展示与调试实现与验证记录

2026-12-22 · 独立工作树 `batch-console-component-showcase`（分支 `feature/component-showcase`，基线 `a5344ea16` / #535）。对应第二批 FE-UX04（⑧），接收 ③ A5、⑤ 请求/异常状态、⑥ 固定数据与截图、⑦ 键盘与动效验证结果。**不修改现有 UI 和交互；不加入生产导航或生产包；不引入第二套业务组件；不发起真实写请求或携带真实业务数据。**

## 1. 交付物

| 交付           | 路径                                                 | 说明                                                                                 |
| -------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 独立开发入口   | `showcase.html`                                      | 仅支持 `/showcase.html`，由根 Vite 直接提供；不在 `index.html`、路由或侧边导航中出现 |
| 展示页实现     | `src/showcase/`                                      | `main.ts` + 视图/样例组件 + `showcaseData.ts` + `showcase.css`；全部为开发入口专用   |
| 固定数据与盘点 | `src/showcase/showcaseData.ts`                       | 数据版本 `2026-12-22.v1`；AT01–AT06 盘点、状态矩阵、5 个场景 ID、移交约定与探针定义  |
| 生产隔离测试   | `src/showcase/showcaseBoundary.test.ts`              | 3 项 Vitest 断言：盘点/场景完整、生产入口零引用、`src` 其他目录零依赖 showcase       |
| 可复现验证脚本 | `scripts/local/showcase-verify.mjs`                  | 自动启动/复用 dev server，Playwright Chromium 执行 78 项断言并输出证据/截图          |
| 证据与截图     | `docs/reports/assets/component-showcase-2026-12-22/` | `evidence.json` + 8 张对照截图                                                       |
| 权威工作安排   | `docs/engineering/component-showcase.md`             | 原始安排、实施顺序与当前落地状态                                                     |

### 可复现入口

```bash
npm run dev -- --host 127.0.0.1
# 访问 http://127.0.0.1:5173/showcase.html（以 Vite 实际端口为准）
# 可选参数固定初态：?theme=dark&locale=en-US&density=compact

# 无头验证并生成证据与截图
node scripts/local/showcase-verify.mjs --output-dir=docs/reports/assets/component-showcase-2026-12-22
```

展示页不依赖登录或后端。生产 `useAppStore` 在展示页初始化时会调用 `localStorage.setItem`，展示页通过 `showcase.html` 内联脚本将 `localStorage/sessionStorage` 替换为空操作隔离 `IsolatedStorage`（读取恒 `null`、写入丢弃），因此展示页内 `localStorage.length = 0`，也不会触碰浏览器真实业务偏好或会话标记；实测验证上下文的 `storageState().origins` 与 cookies 均为 0。展示页的元数据查询由 `QueryClient` 预置，页面交互全程无 `/api/` 请求。

展示页壳层标题与调试说明为开发文案，不写入生产 locale；被展示控件的标题、状态、按钮与提示均走生产 `t()` 词条，语言切换即时生效（如审批页签切为 `General approvals`）。

## 2. AT01–AT06 盘点与样例

盘点表在页面 `[data-testid="showcase-inventory"]` 与 `showcaseData.ts` 中逐项列明实现路径、关键 Token、调用方、端侧差异和保留项。示例与状态如下：

| 控件        | 直接引用的实际控件 / 样式                                                              | 展示状态                                                                              | 保留项                                                                             |
| ----------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| AT01 按钮   | `ElButton`、`RowActions`、手机 `.m-btn`                                                | 主/次/危险/plain/loading/禁用/图标/链接、长英文文案、行操作禁用原因、手机主/危险/禁用 | `RowActions` 分组和禁用原因、手机 40px 触控按钮语义不复刻                          |
| AT02 下拉框 | `ElSelect`、`MetaSelect`、`MPickerSheet`、手机 `el-select` 禁用/加载态                 | 默认、清空、可搜索、禁用、加载、长选项、空选项、底部 Picker 搜索无结果/过滤/选择/关闭 | `TenantSelect` 远端搜索与 `MPickerSheet` 底部交互不替换                            |
| AT03 输入框 | `ElInput`、`ElDatePicker`、`TraceIdInput`、`MSearchBar`                                | 默认、禁用、校验错误、长文本域、日期、Trace 长值、手机搜索栏                          | `TraceIdInput` 用 `:go-to="false"` 保留输入/粘贴行为但禁止离页；不改变真实路由行为 |
| AT04 Tab    | `ElTabs`（`pill-tabs` / `sub-tabs-underline`）、`StatusSegment`、手机 `.m-tabs`        | 一级胶囊、二级下划线、StatusSegment 方向键焦点跟随、手机徽标页签                      | 页面层级、状态分段与手机局部横滑语义保留                                           |
| AT05 圆角   | Token 类样本、`StatusTag`、手机 `.m-chip`                                              | `--radius-pill/button/control/content` 与 `--m-radius-pill` 对照                      | 圆点/图形等非胶囊场景不改                                                          |
| AT06 分割线 | `LiveMonitorBar`、共享 `.toolbar-divider`、`.section-divider`、`.subview-leading__sep` | 12px strong、14/16/18px 上下文高度、分组标题分隔                                      | 12/14/16/18px 上下文差异保留                                                       |

通用状态样例 `ShowcaseStates.vue` 复用 `EmptyState` / `ListEmptyState` / `ElSkeleton`，覆盖空态、筛选无结果（带重置）、异常重试、加载中与长文案；长文案通过 Tooltip（`:trigger-keys="[]"`）和 `title` 提供完整内容。

### 计算样式探针（1280×720，浅色 zh-CN 舒适密度）

| 探针                             | 计算值                                                                              |
| -------------------------------- | ----------------------------------------------------------------------------------- |
| 按钮 `.el-button`                | height `30px` / border-radius `8px` / font-size `12.5px` / padding-inline `9.216px` |
| 下拉 `.el-select__wrapper`       | height `30px` / border-radius `8px` / font-size `13px`                              |
| 输入 `.el-input__wrapper`        | height `30px` / border-radius `8px` / font-size `12.5px`                            |
| 页签 `.pill-tabs .el-tabs__item` | height `30px` / font-size `12.5px` / border-radius `8px`                            |
| 胶囊 `StatusTag`                 | border-radius `999px` / height `20px`                                               |
| 分割线 `LiveMonitorBar`          | width `1px` / height `12px` / background-color `rgb(206, 215, 226)`                 |
| 分割线 `ListPageQueryBar`        | width `1px` / height `16px` / background-color `rgb(229, 235, 241)`                 |
| 手机按钮 `.m-btn`                | height `40px` / border-radius `999px` / font-size `13.5px`                          |

探针在明暗、语言、密度切换后重新测量；完整值见证据 JSON。

## 3. 业务组合与 ⑥/⑩/⑨ 交接

五个业务场景使用与 ⑥ 相同的场景标识，固定数据对齐 `batch-console-visual-regression` 的 `visual-fixtures.ts`，不发起写请求：

| 场景 ID                         | 固定数据 / 交互覆盖                                                                                                                                                                     |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `approval-actions`              | 固定 4 行：本人待审 `APR-SELF-0001`（通过禁用并带原因）、他人待审 `APR-OTHER-0002`、已通过 `APR-OTHER-0003`、只读 `APR-RO-0004`（通过/拒绝禁用，仅详情可点）；部分失败 Alert 与重试计数 |
| `approval-query-bar`            | `ListPageQueryBar + StatusSegment + MetaSelect`；固定 `PENDING`、`SELF_SERVICE`、`APR-2026`；加载切换、搜索/重置/刷新仅更新本页事件                                                     |
| `job-progress-bars`             | 固定分区 2/4（50%）与任务 2/3（67%），状态数对齐 `jobProgressVisualSnapshot`；`LiveStatusBadge` 与部分失败重试计数                                                                      |
| `danger-confirm-revoke-api-key` | 固定目标 `ops-service-key-1`，复用 `confirmDanger`；展示不可恢复后果，取消后焦点归还触发按钮，确认仅更新演示结果                                                                        |
| `mobile-approvals-wallet-stack` | 三张固定 `APPROVED` 卡片对齐 `mobileWalletVisualRows`；折叠/展开、`aria-expanded`、`inert`/`aria-hidden` 与 Enter/Space 键盘切换                                                        |

- **⑥ 交接**：使用上述入口与场景 ID；数据版本 `2026-12-22.v1`；截图存于本报告资产目录；基线比较由 ⑥ 维护，截图差异不得通过 `--update-snapshots` 自动刷新接受。
- **⑩ 交接**：默认浅色 / `zh-CN` / 舒适密度；主题、语言、密度为当前展示页可变项；不可覆盖 Token/控件尺寸与语义、场景 ID、固定夹具、真实业务数据禁用规则。展示页不读写真实用户偏好。
- **⑨ 生产包核对**：`npm run build` 通过；`find dist -iname '*showcase*'` 无结果；`dist` 内无 `showcase.html`、`SHOWCASE_DATA_VERSION`、`ComponentShowcase` 或场景标识字符串；`dist/index.html` 仍只引用常规入口资源，`dist/sw.js` 无 showcase 预缓存项。
- **⑦ 交互/动效核对**：StatusSegment 的 ArrowRight 同时更新值并把焦点移到「已通过」按钮，`:focus-visible` 轮廓为 `solid 2px` + 2px offset；RowActions 禁用按钮点击不增加事件计数；危险确认取消后焦点回到 `danger-open`；减少动态效果下实时状态点与运行中标签动画均为 `none`。

## 4. 验证记录

### 4.1 自动化验证脚本

`node scripts/local/showcase-verify.mjs --output-dir=docs/reports/assets/component-showcase-2026-12-22`：

- **78 / 78 断言通过**（桌面 1280×720、URL 参数 1440×900、手机 390×844、减少动态效果 4 个上下文）。
- 全部上下文结束后统一断言无控制台 warning/error、无页面异常、无 `/api/` 请求；`storageState().origins = 0`、cookies = 0；`localStorage.constructor.name = IsolatedStorage`、`length = 0`、`getItem('batch-console:theme') = null`。
- 语言切换后同时断言一级页签与手机页签文案更新；手机叠卡展开标签与生产 `mobile.approvals.target`（审批对象）一致。
- 事件计数样例：`row-action:detail=1`、`select:change=1`、`picker:select:JOB_RERUN=1`、`tabs:primary:change=1`、`segment:APPROVED=1`、`approval:retry-partial=1`、`query:search=1`、`progress:retry=1`、`danger:open=2`、`danger:cancel=1`、`danger:confirmed=1`、`wallet:APR-WALLET-0001:toggle=2` 等（完整值见 `evidence.json`）。
- 390×844 视口：`document.scrollWidth = 390`、无横向滚动；移动端舞台宽度 `302px`。
- 减少动态效果：`prefers-reduced-motion` 为 true，`.live-status-badge__dot` 与运行中 `.status-tag__dot` 的 `animationName` 均为 `none`；Element Plus 的 loading spinner（`rotating`）与骨架（`el-skeleton-loading`）仍运行，登记为既有框架加载指示器边界，未改生产组件。

### 4.2 静态与单测门禁

| 命令                                                                                                   | 结果                                                                   |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| `npm run typecheck`                                                                                    | 通过                                                                   |
| `npm run lint:check`                                                                                   | 通过（0 warning）                                                      |
| `npm run check:i18n`                                                                                   | 通过（8424 keys aligned，0 缺失静态引用；新增展示页无缺失 key）        |
| `npm run check:css-tokens`                                                                             | 通过（424 文件，618 个 CSS 变量，全仓零存量）                          |
| `npm run check:ui-antipatterns`                                                                        | 通过（378 个 Vue 文件）                                                |
| `npm run check:architecture`                                                                           | 通过（908 个源文件）                                                   |
| `npm run check:maintainability` / `check:readability-calls` / `check:comments` / `check:ui-complexity` | 通过                                                                   |
| `npm run test:unit`                                                                                    | 540 文件 / 2998 用例全部通过（含新增 `showcaseBoundary.test.ts` 3 项） |
| `npm run build`                                                                                        | 通过；产物无 showcase 资源                                             |
| `npm run check:test-fixture-sources`                                                                   | 通过                                                                   |

### 4.3 负例验证（确认失败确实阻断）

- **Token 漂移**：临时在 `src/showcase/showcase.css` 追加 `.showcase-token-drift-negative { color: #ff0000; }`，`npm run check:css-tokens` 退出码 1，定位 `raw-hex-color`；随后恢复并复跑通过。
- **移动端/键盘反模式**：临时新增 `src/views-mobile/__ShowcaseNegative.vue`，包含原生 `<select>`、缺少 `:inert`/`:aria-hidden` 的 `.m-wallet-card__collapse`、缺少 `:trigger-keys` 的 Tooltip 按钮；`npm run check:ui-antipatterns` 退出码 1，同时报 3 条规则 `mobile-native-select`、`mobile-wallet-missing-inert`、`tooltip-button-missing-trigger-keys`；随后删除并复跑通过。
- **禁用/焦点/窗口行为**：验证脚本断言本人审批通过禁用且点击不触发事件、只读行仅保留详情、RowActions 禁用不计数、StatusSegment 键盘焦点跟随、危险确认取消焦点归还、减少动态效果关闭状态动画。
- **未改动的既有行为**：`MPickerSheet` 关闭后焦点回到 `body` 是现有组件行为，本轮按红线不修改交互，留待⑦/后续交互批次；`MPickerSheet` 验证覆盖打开、搜索空态、过滤、选择关闭，不宣称 Esc 关闭。

### 4.4 截图与证据资产

目录 `docs/reports/assets/component-showcase-2026-12-22/`：

- [showcase-controls-light-zh-1280x720.png](assets/component-showcase-2026-12-22/showcase-controls-light-zh-1280x720.png)
- [showcase-states-light-zh-1280x720.png](assets/component-showcase-2026-12-22/showcase-states-light-zh-1280x720.png)
- [showcase-business-light-zh-1280x720.png](assets/component-showcase-2026-12-22/showcase-business-light-zh-1280x720.png)
- [showcase-handoff-light-zh-1280x720.png](assets/component-showcase-2026-12-22/showcase-handoff-light-zh-1280x720.png)
- [showcase-controls-dark-en-compact-1440x900.png](assets/component-showcase-2026-12-22/showcase-controls-dark-en-compact-1440x900.png)
- [danger-confirm-revoke-api-key-light-zh.png](assets/component-showcase-2026-12-22/danger-confirm-revoke-api-key-light-zh.png)
- [mobile-approvals-wallet-stack-collapsed-zh.png](assets/component-showcase-2026-12-22/mobile-approvals-wallet-stack-collapsed-zh.png)
- [mobile-approvals-wallet-stack-expanded-zh.png](assets/component-showcase-2026-12-22/mobile-approvals-wallet-stack-expanded-zh.png)
- [evidence.json](assets/component-showcase-2026-12-22/evidence.json)

截图仅为本轮人工复核与⑥交接证据，不是视觉回归基线；未运行截图自动刷新或 `--update-snapshots`。

## 5. 红线核对与未验范围

- **未修改现有 UI 和交互**：新增文件仅位于 `showcase.html`、`src/showcase/`、`scripts/local/showcase-verify.mjs`、报告/资产与文档索引；生产源码、路由、样式、权限、文案与请求逻辑零改动。
- **未加入生产导航/生产包**：无路由、无菜单、无 `main.ts` 导入；构建产物核对通过。
- **未引入另一套业务组件**：直接引用的均为生产控件与 Token；展示页仅新增布局壳样式 `.showcase-*`。
- **未发真实写请求/真实业务数据**：固定 ⑥ 夹具，无 API 请求；`confirmDanger` 仅演示确认；无真实提交。
- **未验范围**：真实后端、真实权限/写入、真机触摸/软键盘、PWA 安装态、跨操作系统字体渲染，以及 ⑥/⑦/⑩ 工作树合并后的联合联验；`MPickerSheet` 关闭后的焦点落点保持现状，未修改。

## 6. 复核整改（2026-12-22）

复核发现并修复以下 4 项，随后重跑验证与构建：

1. `src/showcase/ShowcaseControls.vue` 的 `mobileTabs` 改为 `computed`，运行时切换语言后 AT04 手机页签文案同步更新；验证脚本补充断言。
2. `src/showcase/ShowcaseMobileWallet.vue` 的审批目标标签改用生产 `mobile.approvals.target`（`审批对象`），与 `MApprovals.vue` / ⑥ 基线一致；验证脚本补充断言。
3. `scripts/local/showcase-verify.mjs` 将控制台、页面异常与 API 请求断言集中到所有上下文（桌面、URL 参数、390 视口、减少动态效果）结束之后，并为减少动态效果页接入诊断监听。
4. `showcase.html` 的 `MemoryStorage` 改为空操作隔离 `IsolatedStorage`，页面内 `localStorage.length = 0` 且读取恒为空；验证脚本增加条目数与读取断言。
5. `src/showcase/showcaseBoundary.test.ts` 的匹配范围由静态 `from` 导入扩到 `import()` 动态导入、`showcase.html` 链接与 `showcase.css`：临时在 `src/layout/LayoutSidebar.vue` 追加 `<router-link to="/showcase.html">` 与 `import('@/showcase/ShowcaseControls.vue')` 后守卫立即失败，恢复后通过。原正则只匹配 `from`，生产路由常用的 `component: () => import('@/showcase/...')` 与侧栏链接不会被拦截。已知边界：`import.meta.glob` 的文件清单会随转换缓存命中旧结果，本地全新增文件需改动测试文件或清缓存后才纳入扫描；CI 全新检出不受影响。
6. `ShowcaseBusiness.vue` 的 `queryBusy` 切换同时驱动 `refresh-busy`，使查询栏刷新 loading 状态可复现；修正该绑定原先恒为 `false` 的空状态。
7. 删除 `showcase.css` 中未被模板使用的 `.showcase-handoff-list` 死样式。

## 7. 回退点

删除 `showcase.html`、`src/showcase/`、`scripts/local/showcase-verify.mjs`、`src/showcase/showcaseBoundary.test.ts`、`docs/reports/2026-12-22-component-showcase.md` 与 `docs/reports/assets/component-showcase-2026-12-22/`，并移除 `docs/README.md`、`docs/engineering/README.md`、`docs/reports/README.md`、`scripts/README.md`、`CHANGELOG.md` 对应条目即可。生产运行时从未引用样例目录，删除后无需迁移或数据清理。


## 2026-12-23 决策更新：MPickerSheet 焦点管理

按 2026-12-23 决策，`MPickerSheet.vue` 已接入 `useMobileDialogFocus`：打开时捕获触发控件并聚焦弹层面板（不自动聚焦搜索框），Tab 在弹层内循环，Esc/遮罩/选择关闭后归还触发控件；`src/layout-mobile/MPickerSheet.test.ts` 已补打开聚焦与关闭/选择归还回归。上文关于“关闭后焦点回到 body / 不宣称 Esc”为 2026-12-22 时点记录，现已关闭；真实设备与软键盘边界不变。
