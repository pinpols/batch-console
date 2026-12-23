# ⑧ 组件展示与调试工作安排

2026-12-22 · 工作树 `feature/component-showcase`，基线 `a5344ea16`（#535）。**状态：已在独立开发入口落地，待与各工作线联验。** 原始范围、红线与验收口径保持不变；实施与验证证据见[组件展示与调试实现与验证记录](../reports/2026-12-22-component-showcase.md)。**不修改现有 UI 和交互**。本方案不授权发布、改版或更新截图基线。

## 范围与依赖

第二批 FE-UX04，分支 `feature/component-showcase`。接收③ [A5 控件清单](./frontend-reuse-governance.md)、⑤ 请求与异常状态、⑥ 固定数据和截图、⑦ 键盘与动效验证。先盘点现有开发入口和测试夹具，再决定展示方式。不得把演示页加入生产导航，或引入另一套业务组件。

## 实施顺序

| 步骤       | 交付与判定                                                                                                                                                                   |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 盘点     | AT01–AT06 逐项列出按钮、下拉框、输入框、Tab、圆角和分割线的实现路径、[Token](./design-tokens.md)、调用方及桌面和手机差异。注明应保留的端侧变体。                             |
| 2 样例     | 直接引用实际控件，以隔离数据展示默认、悬停、聚焦、禁用、加载、空态、异常、长文案。按适用性组合明暗、中英文、密度、键盘和触控。样式类记录计算值，交互组件记录触发与事件次数。 |
| 3 业务组合 | 查询栏、审批操作列、危险确认、进度条和手机叠卡使用⑥相同场景标识。覆盖只读、本人申请、部分失败与重试。禁止发真实写请求或携带真实业务数据。                                    |
| 4 移交     | 将可复现入口、组件状态、数据版本、对照截图及保留理由交⑥；将默认值、可变项、不可覆盖项交⑩。⑨核对生产包未引入演示资源。                                                        |

## 防退化检查

复用 `check:css-tokens`、`check:ui-antipatterns`、`check:architecture`、⑥ 视觉和⑦ 键盘测试。对照合法变体与缺失禁用态、焦点丢失、Token 漂移样本。共享控件变更复跑关联页面，禁止用自动刷新截图消除差异。回退时移除样例和开发入口，业务运行时不能依赖样例目录。

## 交付与回退

- 开始前记录实际基线、依赖提交、受影响文件及桌面和手机样本。共享代码由一方维护，其他树消费同一实现。
- PR 附通过与应失败样本、实际命令、CI 结果、截图或日志、未验范围及回退方法。新增门禁同步约束、专项 Skill、预检、CI 和[运行手册](../runbook/ci.md)，验证失败确实阻断。未接入或未运行不计通过。
- 合入后在实际合并版本复测，失败回原编号处理。FE-UX09 复用证据，涉及可见效果或交互变化须单独提交前后对照并经用户明确确认。

## 落地入口与隔离（2026-12-22）

- **开发入口**：根目录 `showcase.html` + `src/showcase/main.ts`。本地执行 `npm run dev -- --host 127.0.0.1` 后访问 `http://127.0.0.1:5173/showcase.html`（端口以实际输出为准），无需登录或后端。
- **可复现参数**：`?theme=dark|light&locale=zh-CN|en-US&density=compact|comfortable` 固定展示初态；默认浅色、中文、舒适密度。页面顶部按钮仅切换当前展示页 DOM。
- **生产隔离**：未修改 `index.html`、`src/main.ts`、`src/router/index.ts`、`src/App.vue` 或侧边导航；`showcase.html` 未被 Vite 生产构建入口引用。构建后实测 `dist` 不含 showcase 文件、字符串或预缓存项。
- **运行隔离**：元数据查询由 `QueryClient.setQueryData(['console-meta', 'enums'])` 预置；`showcase.html` 以空操作隔离 `Storage` 替换 `localStorage/sessionStorage`（读取恒 `null`、写入丢弃），阻断生产 store / composable 触碰真实业务偏好与会话数据；页面内 `localStorage.length = 0`，不调用业务 API，不发起写请求。
- **不修改生产 UI**：样例直接复用 `ElButton`、`MetaSelect`、`ElInput`、`ElDatePicker`、`TraceIdInput`、`ElTabs`、`StatusSegment`、`StatusTag`、`RowActions`、`ListPageQueryBar`、`ElProgress`、`LiveStatusBadge`、`confirmDanger`、`useWalletStack`、`MPickerSheet`、`MSearchBar`、`EmptyState`、`ListEmptyState` 及现有 `.m-*` 样式。
- **浏览器存储说明**：生产 `useAppStore` 在展示页初始化时仍会调用 `localStorage.setItem`，但展示页隔离 `Storage` 丢弃写入，页面内 `localStorage.length = 0`；浏览器上下文 `storageState().origins` 与 cookies 均为 0。
- **文案边界**：展示页壳层标题与调试说明为开发文案，不写入生产 locale；被展示控件的标题、状态、按钮与提示均走生产 `t()` 词条，语言切换即时生效。

## AT01–AT06 盘点与样例覆盖

完整盘点表在展示页 `[data-testid="showcase-inventory"]` 与 `src/showcase/showcaseData.ts`，包含实现路径、关键 Token、代表调用方、桌面/手机差异与保留项。本轮只展示不改造，保留项如下：

- **AT01 按钮**：保留 `RowActions` 分组与禁用原因、图标/链接/危险按钮，以及手机 `.m-btn` 触控高度、圆角和按压反馈；不合并两类端侧按钮尺寸。
- **AT02 下拉框**：保留 `MetaSelect` 枚举解析、`TenantSelect` 远端搜索语义、`el-dropdown` 菜单与手机 `MPickerSheet` 底部选择器；`MPickerSheet` 已接入焦点进入/关闭归还（2026-12-23 决策），展示页复用同一组件，焦点行为以组件回归与最新展示页验证为准。
- **AT03 输入框**：保留 `TraceIdInput` 粘贴/回车直达（展示页传 `go-to=false` 防离页）、`JsonTextareaInput` 校验与 `MSearchBar` 输入处理。
- **AT04 Tab**：保留一级 `pill-tabs`、二级 `sub-tabs-underline`、`StatusSegment` 方向键导航与手机 `.m-tabs` 横滑/徽标语义。
- **AT05 圆角**：保留 `--radius-*` 与 `--m-radius-*` 双端 Token、Teleport 回退及圆点/头像/进度条等非胶囊场景。
- **AT06 分割线**：保留 12px `LiveMonitorBar`、14px `FloatingBulkBar`、16px `ListPageQueryBar`、18px `OpsFilterToolbar` 的上下文高度、颜色和边距，不合并为同一条线。

样例覆盖默认、悬停、键盘焦点、禁用、加载、空态、异常、长文案、明暗、中英文、密度与手机触控展示；`src/showcase/ShowcaseStates.vue` 补充 `EmptyState` / `ListEmptyState` / 骨架 / 长文案。样式计算值探针与交互事件计数在同一页面可见并可由验证脚本读取。

## 业务组合与移交

业务组合使用与 ⑥ 一致的场景标识，固定数据对齐 ⑥ 夹具，不发起真实请求：

| 场景 ID                         | 展示状态                                                         | 固定数据 / 行为                                                                       |
| ------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `approval-actions`              | 本人待审、他人待审、已通过终态、只读、部分失败与重试             | 对齐 `approvalActionVisualRows`；本人通过禁用并带原因，只读行仅可查看详情，重试仅计数 |
| `approval-query-bar`            | 状态选中、类型筛选、关键字、加载、重置、刷新                     | `ListPageQueryBar + StatusSegment + MetaSelect`，固定 `PENDING` / `APR-2026`          |
| `job-progress-bars`             | 分区 2/4（50%）、任务 2/3（67%）、部分失败可重试                 | `ElProgress + LiveStatusBadge`，固定数值对齐 `jobProgressVisualSnapshot`              |
| `danger-confirm-revoke-api-key` | 不可恢复后果、取消、确认                                         | 复用 `confirmDanger`，固定 `ops-service-key-1`，确认后仅更新展示结果                  |
| `mobile-approvals-wallet-stack` | 三张已通过卡片折叠、展开首张、`inert`/`aria-hidden`、Enter/Space | `useWalletStack` + `.m-wallet-card`，对齐 `mobileWalletVisualRows`                    |

- **交 ⑥**：入口见上；数据版本 `2026-12-22.v1`；场景 ID 与固定数据来源见 `showcaseData.ts`；对照截图存于 `docs/reports/assets/component-showcase-2026-12-22/`。视觉回归仍由 ⑥ 维护基线，失败只保留差异，不执行自动刷新接受。
- **交 ⑩**：默认浅色/中文/舒适密度；可变项仅限当前展示页的主题、语言、密度；不可覆盖 Token/控件语义、场景 ID、固定夹具与真实业务数据禁用规则。展示页不读写真实偏好，不进入生产导航。
- **交 ⑨**：构建隔离、构建产物与依赖说明见[实施与验证记录](../reports/2026-12-22-component-showcase.md)；生产包未引入展示入口、脚本或 locale 词条。
- **交 ⑦**：实测方向键切换焦点跟随、焦点环可见、危险确认取消后焦点归还触发按钮；`prefers-reduced-motion: reduce` 下实时状态点与运行中标签动画关闭。Element Plus loading spinner 与骨架动画属于现有框架指示器，保留并登记为边界。

## 防退化与回退

- **已复用门禁**：`check:css-tokens`、`check:ui-antipatterns`、`check:architecture`、`check:maintainability`、`check:readability-calls`、`check:i18n`、`check:comments`、`check:ui-complexity`、`check:test-fixture-sources`、`lint:check`、`typecheck` 与全量 `test:unit`。
- **专用验证**：`src/showcase/showcaseBoundary.test.ts` 守护 AT01–AT06 / 场景 ID / 生产入口不引用 / `src` 其他目录不依赖 showcase；`scripts/local/showcase-verify.mjs` 以无头 Chromium 验证展示页行为、隔离和截图，78 项断言通过。
- **负例阻断**：临时写入硬编码 `#ff0000` 时 `check:css-tokens` 退出码 1；临时加入原生 `<select>`、缺失 `inert/aria-hidden` 叠卡与缺失 `:trigger-keys` 的 Tooltip 按钮时 `check:ui-antipatterns` 退出码 1；临时变更已撤回，未留生产文件。
- **未验边界**：真实后端、真实权限/写入、真机触摸/软键盘、PWA 安装态、跨平台字体渲染未验；`MPickerSheet` 于 2026-12-23 决策后接入打开聚焦与关闭归还（见[交互约定](./ui-interaction-conventions.md)），展示页旧快照不再代表该焦点行为；真实设备边界仍按原记录保留。
- **回退方法**：删除 `showcase.html`、`src/showcase/`、`scripts/local/showcase-verify.mjs`、`src/showcase/showcaseBoundary.test.ts`、本记录与报告资产，并移除文档索引与 CHANGELOG 对应条目即可；生产运行时无任何代码依赖样例目录。

## 长期隔离与维护约束（沉淀）

- **仅开发入口**：`/showcase.html` + `src/showcase/` 只用于组件状态盘点、视觉/键盘/隔离验证与交接；不得出现在 `index.html`、`src/main.ts`、`src/App.vue`、路由或侧栏导航、生产动态导入和构建产物中。`src/showcase/showcaseBoundary.test.ts` 守护静态/动态导入与生产入口引用，`src` 其他目录不得依赖 showcase。
- **复用真实控件与 Token**：样例必须直接引用生产控件（`ElButton`、`RowActions`、`MetaSelect`、`ListPageQueryBar`、`ProTable`、`FormDialog`/`FormDrawer`、`JsonPreview`、`EmptyState`、`MPickerSheet`、`useWalletStack`、`confirmDanger` 等）与现有 Token，不新建第二套组件库或平行样式；同时覆盖默认、悬停、键盘聚焦、禁用、加载、空态、异常与长文案。
- **数据与存储隔离**：展示页不调用真实业务 API、不写真实业务偏好或会话；元数据预置在 QueryClient，`showcase.html` 以空操作隔离 `Storage`，页面内 storage 长度为 0。业务组合使用与视觉基线一致的固定场景 ID 与夹具，不携带真实租户/业务数据。
- **变更同步**：共享控件、Token 或状态语义变化时，补充或更新 AT01–AT06 与 `approval-actions`、`approval-query-bar`、`job-progress-bars`、`danger-confirm-revoke-api-key`、`mobile-approvals-wallet-stack` 样例，并运行 `src/showcase/showcaseBoundary.test.ts` 与 `scripts/local/showcase-verify.mjs`。负例（生产导航引用、硬编码颜色、缺失 `:trigger-keys`/`inert` 等）必须能被门禁拦截；新增阻断规则同步 AGENTS、专项 Skill、预检与 CI 文档。
- **交接与边界**：⑧ 向 ⑥ 提供可复用状态样本、向 ⑩ 提供默认值/可变项/不可覆盖边界、向 ⑨ 提供构建隔离证据；展示页验证（Mock/无后端）不替代真实后端、真机、PWA 或生产发布验收。
