# 桌面响应式治理落地记录（2026-12-21）

> 对应方案：[桌面控制台全局响应式适配治理方案](../engineering/responsive-layout-governance.md)
> 前序复核：[桌面响应式治理方案复核](2026-12-21-responsive-plan-review.md)
> R5 入口矩阵：[桌面响应式治理 R5 全站入口复核矩阵](2026-12-21-desktop-responsive-acceptance-matrix.md)
> 证据边界：本轮验证以无后端 Mock UI Harness、静态门禁和定向/全量 Vitest 为主；未执行真实后端业务验收，真实后端列在 R5 矩阵中统一标记为“未验证”。

## 1. R0 基线与 Harness 扩展

- `e2e/ui-invariant-harness.spec.ts` 新增不变量与稳定性等待：
  - 等待 `.el-loading-mask` 退场后再采集布局，减少异步加载瞬时误判（`waitPageSettled`）；
  - 实际激活页签内容可见且非空（`active-tab-empty`）；
  - 工具区可见控件中心命中自身或子节点（`control-hit-covered`）；
  - 日期筛选时区提示越出字段或与相邻标签重叠（`date-range-hint-overflow` / `date-range-hint-overlap`）；
  - 原子节点 JSON 预览被 flex 压缩到不可读高度（`json-preview-squeezed`）；
  - 已启用一屏表高的标准列表分页条超出首屏（`pager-out-of-viewport`）；
  - 可横向滚动的 ProTable 表体缺少 `role="region"` / `tabindex="0"`（`table-scroll-region-missing`）；
  - 看板局部缩放低于 0.85 下限（`dashboard-zoom-below-floor`）及看板可交互控件命中区小于 24×24（`dashboard-target-too-small`）。
- 新增 R4 代表性页面矩阵测试：`/ops/summary?tab=daily`、`/approvals?tab=general`、`/config/tenant-package`、`/system/event-catalog`、`/workers/management`、`/reports`、`/system/settings?tab=atomic-task-types`，覆盖中英文 × 浅深色 × 舒适紧凑全部 8 组组合，并轮换 768×768、1366×768、1440×900 视口。
- `e2e/support/ui-harness-mocks.ts` 补齐原子节点 schema、操作审计分页（15 行）、配置发布、触发器与 AI 治理摘要响应，保证全量路由 Harness 不被兜底分页对象污染；夹具包含 15 行作业实例（含超长实例号/作业编码/中文名称与混合状态）、15 行操作审计（含超长聚合 ID/操作人/链路 ID 与失败态）、2 个租户、4+ 审批与告警/移动夹具。
- `playwright.ui-harness.config.cjs` 全量模式超时调整为 600s，覆盖全部 119 个桌面/子功能入口 × 两档视口、R4 全组合矩阵与移动端巡检。

## 2. R1 优先缺陷

- **原子节点 JSON 预览**（`AtomicTaskTypeCenter.vue`）：右栏子项禁止 flex 收缩，JSON 预览保底高度 120px，超出由右栏自然滚动；Harness 在 768/1366/1440 与全量路由检查预览高度。
- **日期筛选宽度与换行**（`DateRangePresetPicker.vue`、`ListPageQueryBar.vue`、`tokens-handoff.css`）：
  - 容器查询移到外层 `.dr-preset-shell`，修复原先把 `.dr-preset` 同时作为容器和换行目标导致 `flex-wrap` 不生效的问题；
  - 日期范围 + 时区提示最小宽度按 `92 + 192 + 18 + 2 × 4 = 310px` 校正，含时间范围按 `92 + 276 + 18 + 2 × 4 = 394px` 校正；隐藏预设下拉时使用扣除选择器与一段间距后的范围 Token；
  - 未改动 `.query-size-range` 使用的 `--query-size-range-w`。
- **文件列表分页**（`FileList.vue`）：显式启用 ProTable `auto-fill-height`，15 行游标分页留在首屏。
- **操作审计**（`OperationAuditList.vue`）：筛选输入框恢复可读宽度并允许筛选栏整组换行；表格列宽收敛并启用一屏表高，移除过窄的时间筛选覆盖。

## 3. R2 全局布局

- `useResponsive` 清理过期 1440 注释，明确 `isCompact` 与 `SIDEBAR_AUTOCOLLAPSE_W = 1024` 一致。
- `tokens-handoff.css` 新增 `@media (max-width: 1439px)` 收紧侧栏左右留白、菜单间距、顶栏间距、搜索/租户宽度、工具按钮与输入内边距；1440×900 参照基线不命中该媒体查询，保持既有 Token 结果。

## 4. R3 列表公共规则

- **RowActions**（`RowActions.vue`、`rowActions.ts`）：分组规则抽为共享纯函数，真实渲染与列宽估算复用同一分组结果；全部 RowActions 调用方（通用审批、文件列表、作业定义、文件模板、分区、执行日志、死信、账号、租户、通知 Webhook/渠道/规则、配置密钥、API Key、系统参数、工作流定义、分片目录、租户分片）按当前语言与可出现的权限/操作组合计算操作列宽并设置固定预算，避免逐行测量与翻页跳宽。文件列表按当前角色实际 3 项平铺或 5 项折叠组合分别计算。
- **COL_WIDTH**（`tableColumns.ts`）：按交互约定校准 `DATE`（120）、`ACTION_1`（112）、`ACTION_2`（176）、`ACTION_3`（212）、`ACTION_4`（272）档位；首批表格（操作审计、文件列表、作业实例、工作流运行、作业定义、通用/补跑审批、调度队列、流水线分发）迁移固定列语义到 `COL_WIDTH`。
- **ProTable**（`ProTable.vue`、`proTableLayout.ts`）：
  - 抽出页码/游标共用的分页条占位与最小可用高度计算；
  - 观察分页条尺寸，分页或数据变化后重算表高；
  - 横向滚动表体自动补充 `role="region"`、`tabindex="0"` 与本地化 `aria-label`，滚动消失时移除。
- **一屏表高覆盖**：首批标准列表与独立列表页启用 `auto-fill-height`；带 `embedded` 属性的审计/用量/分片/租户分片/到达组等组件使用 `:auto-fill-height="!embedded"`，保持嵌入表默认行为。
- **列宽收敛**：操作审计、作业定义、作业实例、工作流运行、通用审批、调度队列、流水线分发列宽按 1280 基准收敛；`check:table-widths` 全仓零违规。
- **宽表例外**：允许仅表体横滚的入口与说明见 R5 入口矩阵备注列，滚动容器均通过 `table-scroll-region-missing` 检查。首批表格的弹性列/例外核对如下：

| 入口                                            | 横滚原因                                                     | 最窄支持宽度 | 末列访问方式                                                   | 复核证据                                 |
| ----------------------------------------------- | ------------------------------------------------------------ | -----------: | -------------------------------------------------------------- | ---------------------------------------- |
| `/scheduler/snapshot` 资源队列                  | 队列指标列多且需保留固定操作列                               |       1280px | 表体横滚 + 固定操作列，滚动容器 `role="region"`/`tabindex="0"` | 全量 Mock Harness + `check:table-widths` |
| `/observability/audit?tab=operation` 操作审计   | 时间/动作/聚合/操作人/结果/链路/参数/错误多列                |       1280px | 表体横滚，末列错误信息与固定时间列可达                         | 全量 Mock Harness + 列宽收敛             |
| `/files/pipeline-obs?tab=steps` 流水线步骤      | 步骤状态/重试/进度/时间窗/错误/耗时并列                      |       1280px | 表体横滚，错误与耗时末列可达                                   | 全量 Mock Harness                        |
| `/files/pipeline-obs?tab=dispatches` 流水线分发 | 投递确认/外部请求/错误/分发窗口并列                          |       1280px | 表体横滚，末列分发窗口可达                                     | 全量 Mock Harness                        |
| `/files/pipeline-obs?tab=errors` 流水线错误     | 错误码/阶段/错误信息/跳过动作/时间并列                       |       1280px | 表体横滚，末列时间可达                                         | 全量 Mock Harness                        |
| `/jobs/definitions` 作业定义                    | 编码/名称/类型/Worker/队列/调度/操作并列，默认隐藏低频列     |       1280px | 表体横滚 + 固定操作列                                          | 全量 Mock Harness + `check:table-widths` |
| `/monitor/workflow-runs` 工作流运行             | 运行 ID/流程/状态/节点/业务日/开始/耗时/操作并列             |       1280px | 表体横滚 + 固定操作列                                          | 全量 Mock Harness + `check:table-widths` |
| `/monitor/job-instances` 作业实例               | 作业编码/业务日/状态/触发/开始/耗时/操作并列，低频列默认隐藏 |       1280px | 表体横滚 + 固定操作列，`jobCode` 为弹性主体列                  | 全量 Mock Harness + `check:table-widths` |

> 弹性列说明：首批默认展示少于 2 个 `min-width` 的表格（如作业实例默认仅 `jobCode`，链路列默认隐藏）保留原因是固定状态/时间/操作列需稳定宽度；其余弹性列由隐藏列或详情页承载，不将固定语义列改为任意伸缩。

## 5. R4 看板与特殊容器

- 从 `OpsSummary.vue` 提取公共 `.fit-dashboard` 样式层（`src/styles/fit-dashboard.css`）与缩放计算组合函数（`src/composables/useFitDashboardScale.ts`），看板只提供基准宽高。
- 局部缩放系数按 `min(1, 可用宽/基准宽, 可用高/基准高)` 计算，并受最小系数 0.85、缩放后辅助文字 ≥11px、可交互命中区 ≥24×24 换算下限约束；任一条件不满足时关闭局部缩放（`zoom: 1`）并由 `.fit-dashboard-viewport` 自然滚动回退，打印不继承缩放。
- 控制面板看板子树（`OpsSummary` 及 daily/trend/dist 子组件）内低于 12px 的辅助文字统一提升至 12px，并在 `.fit-dashboard` 作用域将 `--font-size-xs` 下限提升到 12px；以 12px 作为基准最小字号换算 11px 可读下限（有效最小缩放约 0.9167），保证缩放后实际显示字号不低于 11px。该字号提升仅限看板子树，未扩散到 `OpsDiagnostic` 等非看板页面；属于方案第 22 行红线要求的已登记例外，后续评审如否决则回退字号并回退自然滚动。
- 抽屉正文补充 `flex: 1 1 auto; min-height: 0`，配合既有弹窗/抽屉最大高度与正文滚动边界保护标题和底栏；`JsonPreview` 最大高度收敛为 `min(480px, 55dvh)`。
- R4 代表页面在 768×768、1366×768（英文暗色紧凑）、1440×900 下通过 Harness 不变量巡检。

## 6. R5 全站复核

- 生成 [桌面响应式治理 R5 全站入口复核矩阵](2026-12-21-desktop-responsive-acceptance-matrix.md)，覆盖 119 个入口，逐项标明 Mock 全量巡检、R4 矩阵、真实后端与宽表例外状态。
- `npm run check:ui-harness:full` 覆盖全部入口与移动端路由；真实后端业务验收与未覆盖的语言/主题/密度/浏览器缩放组合在矩阵中保持“未验证”，不冒充已验收。

## 7. 本轮验证

- 定向 Vitest：`DateRangePresetPicker.test.ts`、`rowActionsGrouping.test.ts`、`RowActions.test.ts`、`proTableLayout.test.ts`、`ListPageQueryBar.test.ts`、`OpsSummary.home.test.ts`、`useFitDashboardScale.test.ts`、`FileList.arrival.test.ts`、`SchedulerQueueTable.test.ts` 等通过。
- `npm run check:ui-harness`：4 项通过（默认桌面/移动/R4 矩阵/axe）。
- `npm run check:ui-harness:full`：4 项通过（全量入口 Mock 巡检、R4 矩阵、移动端与 axe）。
- `npm run test:unit`：513 个测试文件、2875 项测试通过。
- `npm run check:table-widths`、`npm run check:css-tokens`、`npm run check:ui-antipatterns`、`npm run typecheck`、`npm run preflight:changed` 通过。

## 8. 1440×900 基线例外

- 日期预设/含时间筛选的最小宽度按方案公式从 `296px/360px` 上调到 `310px/394px`，用于消除时区提示与相邻标签重叠；该调整属于方案明确要求的修复，已在 R1/R3 记录。
- 看板内低于 12px 的辅助文字提升至 12px，用于满足缩放后 ≥11px 的可读性下限；除上述两项外，1440×900 下其余壳层/组件 Token 与交互未变。

## 9. 剩余边界

- 本轮未连接真实后端执行全链路验收，Harness 结论不代表真实业务闭环。
- 768×768、浏览器 125%/150%/200% 缩放、中英文/浅深色/舒适紧凑的剩余页面组合仍按 R5 矩阵保持未验证，需后续真实浏览器/人工红线截图补齐。
- 宽表例外依据为 Mock Harness 与列宽门禁，真实数据长文本下仍需按 R5 逐页复核末列可达性。


## 10. 深度复核修正（2026-12-22）

按方案红线再次逐文件复核并修正越界/缺陷：

- **1440×900 基线保持**：回退 `OpsDiagnostic.css` 的 5 处非看板字号改动；将看板交互控件最小命中区与单 Tab 模式操作区换行规则限定到 `≤1439px`；`tokens-handoff.css` 的 `≤1439px` 媒体查询全部保持原 Token 上下限与上限，仅收紧流体中段；`--query-dr-preset-w` / `--query-dr-datetime-w` 保持原中段与上限（仅按方案上调下限 310/394px）；修正隐藏预设宽度注释。
- **看板字号例外范围**：辅助文字提升仅保留在控制面板看板子树（`OpsSummary` 及 daily/trend/dist 子组件），不再触及 `OpsDiagnostic` 等非看板页面；作为满足缩放后可读性 ≥11px 的已登记例外保留，如后续评审否决则回退字号并回退自然滚动。
- **RowActions 预算**：文件列表按当前角色实际 3 项平铺或 5 项折叠组合计算宽度，避免英文只读角色估算不足。
- **ProTable**：区分分页条未挂载与已挂载但 `v-show` 隐藏，隐藏时不扣 44px 占位；列显隐/语言变化后同步横向滚动区域语义；卸载清理 rAF。
- **测试夹具与文档**：操作审计 Mock `params` 改为契约要求的 JSON 字符串；移除本分支不存在的桌面数据审查报告断链；修正方案过期“待实施”字样与 `/observability/audit` 默认 operation 页签宽表例外说明。
- **手机端 MR1**：`FULL_MOBILE_ROUTES` 扩至 15 页面 + 2 重定向（17 项），补最终 URL/查询参数、空正文与 `.mobile-tab-bar .mobile-tab` 4 主 Tab 及独立离线状态断言；未改动移动端 UI/交互。

复核后验证：

- `npm run check:ui-harness`（针对本工作树独立 Vite 实例）：4 项通过，默认桌面/移动/R4 矩阵/axe 零违规。
- `npm run check:ui-harness:full`：4 项通过（119 桌面入口全量 Mock 巡检、17 项移动路由、R4 矩阵与 axe）。
- `npx playwright test e2e/mobile-accessibility.spec.ts --project=chromium`（Mock API）：15 项通过。
- `npm run verify:local`：全部通过；513 个测试文件 / 2875 个用例通过，lint、typecheck、i18n、API drift、架构/可读性/可维护性/UI 复杂度、治理门禁、构建、bundle 预算与 npm audit 均通过。
- 仍未验项：真实后端业务联调、真实设备/PWA 离线/软键盘/横竖屏/大字体、以及 768×768 与 125%/150%/200% 浏览器缩放的人工红线截图矩阵。

## 11. 三树合并前总览滚动、审批列与冲突复核（2026-12-22）

依据主目录[三树合并前复核](../../docs/reports/2026-12-22-three-worktree-review.md)（布局树基 `137b69f1e`），在 Chromium 中文/英文浅色 Mock、1280×720 下复测并整改。仅调整空间分配、断点与命中区下限，不修改颜色、字体档位、组件外观或交互流程。

### 总览七视图

| 视图 | 整改前纵向溢出（zh-CN） | 整改后 zh/en 溢出 | 说明 |
| --- | ---: | ---: | --- |
| 计划与执行 | 27px | 0 / 0 | 脉搏条、5 阶段漏斗与洞察区在 1280 宽保持紧凑单行/双列 |
| 运行时间线 | 0px | 0 / 0 | 当前业务日多泳道不重叠 Mock + ≤1439px 片段命中区下限 24px；旧跨日模拟数据下仍有 2 个按钮中心被遮挡，真实密集数据待验 |
| 交接诊断 | 0px | 0 / 0 | 固定工作区一屏 |
| 我的待办 | 0px | 0 / 0 | 无外层滚动 |
| 运行趋势 | 237px | 0 / 0 | 容器断点 1100→1040，恢复 3+2 两行栅格 |
| 状态分布 | 326px | 0 / 0 | 容器断点 1100→1040，恢复 4×2 栅格 + 单行队列卡 |
| SLA 与用量 | 166px | 0 / 0 | 容器断点 1100→1040，恢复 2 行 5 卡栅格 |

- 改造 `OpsTrendPanel.vue`、`OpsDistPanel.vue`、`OpsExtraPanel.vue`、`OpsQueueSaturationCard.vue`、`IntakeDigestWarningBar.vue`、`TenantDailyProgress.css`（1100→1040px）与 `OpsDailyPulseBar.vue`、`OpsDailyInsights.vue`（1080→1040px）。1280×720 容器宽约 1072px，收紧后与 1366/1440 使用同一紧凑栅格；1440×900 容器宽仍 >1100px，既有断点与视觉基线不变。
- `OpsSummary.vue` 在既有 `≤1439px` 媒体查询中为 `.timetable__segment` 增加 `min-width: 24px; min-height: 24px`，满足看板交互命中区下限且不影响 1440×900。
- Harness 新增：`dashboard-viewport-overflow-y/x` 不变量；`OpsSummary 七视图 1280×720 一屏与祖先滚动复核`（中英文逐项激活七视图，检查 `.fit-dashboard-viewport`、文档及祖先滚动、激活面板正文、图表舞台高度 ≥90px、看板控件中心命中）。
- `e2e/support/ui-harness-mocks.ts` 增加按请求 `bizDate` 生成的多泳道、时间段不重叠作业实例夹具，使当前业务日 Mock 不再出现旧夹具跨日堆叠的假重叠；旧跨日模拟数据下运行时间线仍有 2 个按钮中心被遮挡，真实密集数据场景待验，未修改 UI/交互。

### 审批操作列复验

- 新增 Harness 用例 `通用审批操作列本人待审禁用原因与操作可达性复验`，在 1280×720 中英文、Mock 本人 `SELF_SERVICE` 待审行 + 他人待审行下检查：
  - 操作列宽满足 `COL_WIDTH.ACTION_3`（中文 212px）/`COL_WIDTH.ACTION_4`（英文 272px）预算；
  - 详情、通过、拒绝按钮文字不裁切、操作组不溢出、按钮中心可命中；
  - 本人待审“通过”按钮保持原标签并禁用，`title` 为 `approvals.selfApprovalForbidden` 对应文案；
  - 详情抽屉可打开并 Esc 关闭；拒绝确认框可打开并取消；他人待审“通过”确认框可打开并取消。未执行真实审批写入。

### 布局冲突兼容

用 `git merge-file` 对照数据树工作文件与公共抽取树当前工作文件验证：

| 冲突文件 | 处理 |
| --- | --- |
| `src/views/file-center/FileList.vue` | 将 `auto-fill-height` 移至数据树未修改的 props 位置，模拟合并源冲突 0 |
| `src/views/ops/ShardCatalogList.vue` | 将 `auto-fill-height` 与 `rowActions` 导入移出数据树改动上下文，模拟合并源冲突 0 |
| `src/views/ops/components/OpsQueueSaturationCard.vue` | 共享规则行保持基线，文件末尾独立覆盖 12px 字号；`git merge-file` 冲突 0 |
| `src/views/ops/components/OpsDailyPulseBar.vue` | 同上，与公共树圆角改写及相邻字号修改均无冲突 |
| `src/views/ops/components/OpsPeriodComparisonStrip.vue` | 同上，模拟合并冲突 0 |
| `src/views/ops/components/TenantDailyProgress.css` | 2 处共享规则行保持基线，末尾独立覆盖 12px 字号；模拟合并冲突 0 |
| 文档索引 / `CHANGELOG.md` | 与数据/公共树按并集合并 |

截图与边界量测见 [`assets/desktop-responsive-2026-12-22/manifest.json`](assets/desktop-responsive-2026-12-22/manifest.json)：包含总览七视图 1280×720 截图（`ops-01`–`ops-07`）与通用审批中英文操作列截图（`approvals-general-zh-CN.png`、`approvals-general-en-US.png`）。七视图 `.fit-dashboard-viewport` 的 `scrollHeight` 与 `clientHeight` 均为 654px，文档滚动 720/720；审批操作列实测宽 212px（中文）/272px（英文），按钮文字与禁用原因见清单。

### 验证

- `E2E_BASE_URL=http://localhost:5174 UI_HARNESS_SKIP_AXE=1 node scripts/run-playwright.mjs test --config playwright.ui-harness.config.cjs`：6 项通过（桌面多视口、移动、R4 矩阵、OpsSummary 七视图、审批操作列、axe 跳过）。
- `E2E_BASE_URL=http://localhost:5174 UI_HARNESS_FULL=1 node scripts/run-playwright.mjs test --config playwright.ui-harness.config.cjs`：6 项通过（全量桌面入口 1280×720 暗色 + 820×900 浅色、17 项移动路由、R4 多视口/双语/紧凑矩阵、OpsSummary 七视图、通用审批操作列、axe-core 抽检；共 5.8 分钟）。
- 定向 Vitest（`src/views/ops`、`src/views/approvals`、`rowActions*`、`useFitDashboardScale`、`FileList.arrival`）：20 文件 / 141 项通过。
- `npm run test:unit`：513 文件 / 2875 项通过。
- `npm run typecheck`、`npm run lint:check`、`npm run build`、定向 `eslint --max-warnings=0`、`check:table-widths`、`check:css-tokens`、`check:ui-antipatterns`、`check:readability-calls`、`check:maintainability`、`check:test-fixture-sources`、`check:docs`、`check:i18n`、`check:architecture`、`check:comments`、`check:encoding` 通过。
- 仍未验项：真实后端联调与真实审批写入；合并后三树联验；768×768 与 125%/150%/200% 缩放人工截图矩阵；旧跨日模拟数据下运行时间线仍有 2 个按钮中心被遮挡，真实密集/并发重叠数据场景待验。
