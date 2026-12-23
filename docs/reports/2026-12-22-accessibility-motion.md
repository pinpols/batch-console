# 无障碍与动效（⑦）复核与独立验证记录

2026-12-22 · 独立工作树 `batch-console-accessibility-motion`（分支 `fix/accessibility-motion`），基线 `main` `8a1d12f48`。对应前端工作树安排 ⑦：FE-UX03、FE-UX06、EX02、FE-K02、FE-K04、FE-K05；按前端 `docs/engineering/ui-ux-governance.md` 与 `docs/engineering/keyboard-shortcuts.md` 的第一批边界取证。**保持现有 UI 风格、布局、颜色、动效和交互不变**：复核后已回退未获明确确认的侧栏减少动效生产样式改动，本轮只保留独立验证断言、现状复现证据和 EX02 待决策方案。其余对象（图表 canvas、真实输入法、读屏、真实浏览器缩放/真机手势）不把 Mock/单测当作真实验收。

**复核结论**：此前试验性修改 `SidebarStatusPill.vue` 属于减少动态效果下的可见动效变化，按方案须经用户明确确认才能实施；该改动超出本树“独立断言、取证与验证”的边界，已回退。当前分支生产代码与基线一致，仅含独立测试、报告和证据资产；未改变 UI、交互、样式或动效。

## 1. EX02 复核与候选方案（未实施）

**现状（基线 `8a1d12f48`）**：`SidebarStatusPill.vue` 的状态选择器 `.sidebar-status__dot.is-normal::after`、`.is-read-only::after` 等（0,3,0）高于文件末尾 `@media (prefers-reduced-motion: reduce)` 中的 `.sidebar-status__dot::after`（0,2,0）；`animation: none` 被覆盖，`prefers-reduced-motion: reduce` 时状态点仍运行 `sidebar-status-pulse`。

**候选方案与边界（未实施）**：仅建议评估在 `SidebarStatusPill.vue` 既有 `@media (prefers-reduced-motion: reduce)` 块中补全普通/只读/管理员旁路/降级/维护/中断状态对应的 `::after` 选择器；该改动属于减少动态效果下的可见动效变化，方案要求经用户明确确认后才可按批准范围实施。当前分支生产代码保持基线，`scheduled`/`unknown` 本就无脉冲；静态圆环、颜色、布局和 `aria-label` 未改。

**现状与候选方案实验对照（候选未落盘/未提交）**：

- 当前分支基线复现：`assets/accessibility-motion-2026-12-22/before.json`；候选方案实验测量：`after.json`（候选选择器仅在临时实验树测量，未合入本分支，不作为当前实现结论）。
- 侧栏区静态截图：`before-normal-*-motion.png`、`after-normal-*-motion.png`、`before-maintenance-*-motion.png`、`after-maintenance-*-motion.png`（目录 `assets/accessibility-motion-2026-12-22/`；截图只作状态点静态呈现对照，动画存在与否以计算样式/运行中动画计数为准）

| 状态 | 正常动效（基线=当前） | 减少动态效果（当前基线，EX02 缺陷） | 减少动态效果（候选实验，未实施） |
| --- | --- | --- | --- |
| `normal` | `sidebar-status-pulse`，3.4s，infinite，点动画 1 | 仍为 `sidebar-status-pulse`，3.4s，点动画 1（缺陷，当前仍保留） | `none`，0s，点动画 0；静态圆环保留 |
| `scheduled` | 无动画 | 无动画 | 无动画 |
| `degraded` | `sidebar-status-pulse`，2s，infinite，点动画 1 | 仍运行 2s（缺陷，当前仍保留） | `none`，点动画 0 |
| `maintenance` | `sidebar-status-pulse`，1.6s，infinite，点动画 1 | 仍运行 1.6s（缺陷，当前仍保留） | `none`，点动画 0 |
| `read-only` | `sidebar-status-pulse`，2s，infinite，点动画 1 | 仍运行 2s（缺陷，当前仍保留） | `none`，点动画 0 |
| `admin-bypass` | `sidebar-status-pulse`，2s，infinite，点动画 1 | 仍运行 2s（缺陷，当前仍保留） | `none`，点动画 0 |
| `outage` | `sidebar-status-pulse`，1.6s，infinite，点动画 1 | 仍运行 1.6s（缺陷，当前仍保留） | `none`，点动画 0 |

说明：`before.json` 来自基线 `8a1d12f48`（当前分支生产代码与其一致）；`after.json` 来自同一台机器临时应用候选选择器的实验树，只用于提案对照，候选未合入。固定路由夹具覆盖系统状态/维护接口，非真实后端响应。

## 2. 新增回归测试

新增 `e2e/accessibility-motion.spec.ts`（Playwright Chromium，无后端 `installUiHarnessMocks` 夹具，`storageState` 清空，`serviceWorkers: block`），共 21 项（15 通过 + 6 项待决策 `test.fixme` 跳过，不计通过）：

- **EX02 正常基线（7 项通过）**：normal、scheduled、degraded、maintenance、read-only、admin-bypass、outage 在正常动效下保留原动画名/时长/无限循环；scheduled 在减少动效下无脉冲。**EX02 待决策（6 项 `test.fixme` 不执行）**：动态状态在减少动态效果下应关闭脉冲并保留静态圆环；该断言待用户明确确认后启用，当前生产代码未修改。待决策断言已按要求登记隔离声明（`issue=todo-master-FE-UX03-EX02 owner=@pinpols expires=2027-01-31`），到期前需由用户确认后实施或撤销。
- **FE-UX03（3 项通过）**：`/approvals`、`/ops/summary?tab=daily`、`/monitor/job-instances` 在 `reducedMotion: reduce` 下确认媒体查询命中，断言除已登记 EX02 侧栏状态点外无运行中 CSS 动画；未将 EX02 缺陷算作通过。
- **K02（1 项）**：`/system/parameters` 打开“新增参数”表单并填入脏值，点取消触发 `ElMessageBox`；确认框打开时连续派发两次 Ctrl/⌘+Enter 全局事件，断言底层 `PUT /api/console/system-parameters` 写入数为 0，确认框与表单仍存在；取消确认后确认框关闭且表单保留。
- **K04（2 项）**：
  - `/monitor/job-instances` 模拟 42 条数据：ArrowDown 将真实 DOM 焦点同步到第 1/2 行并维护唯一 `current-row`/`data-kb-active=true`；按 `]` 仅触发当前分页条的 `pageNo=2` 请求。
  - `/files/list` 文件名链接有可达名称，Enter 打开详情抽屉，Esc 关闭后焦点归还链接，且 `:focus-visible` 计算轮廓为 `solid 2px`。
- **FE-UX06（1 项）**：`/approvals` 在 125%（1093×614）与 200%（683×384）等效 CSS 视口下，前者保留桌面壳层、后者进入 `/m/approvals` 移动壳层，均无整页横向溢出并可见内容。此为此工作树的 Mock/Chromium 等效视口检查，不是真实浏览器缩放/系统字体放大/读屏验收。
- **K05（1 项）**：在 `/system/parameters` 局部按钮监听 `preventDefault()` 后派发 Alt+T，主题偏好不变（已消费事件不进入全局分派）；移除局部阻断后派发 Alt+T，主题偏好由 `light` 变为 `system`；再派发 `repeat: true` 的 Alt+T，偏好不变（长按重复不连发）。

## 3. 既有测试与人工边界

- 定向 Vitest：`npx vitest run src/composables/useKeyboardShortcuts.test.ts src/views/workflow/designer/WorkflowDesigner.test.ts src/components/common/FormDialog.test.ts src/components/common/FormDrawer.test.ts src/layout/sidebarOperationalStatus.test.ts` → **5 文件、56 项通过**（覆盖 K02 确认框/下拉阻断、K04 双表/排序/行消失/焦点归还、K05 defaultPrevented/长按与设计器 Esc 逐层退出单测）。
- `E2E_BASE_URL=http://127.0.0.1:5176 E2E_SKIP_GLOBAL_SETUP=1 npx playwright test e2e/accessibility-motion.spec.ts --project=chromium --workers=1 --retries=0` → **15 项通过、6 项 EX02 待决策 `test.fixme` 跳过**（不计通过）。
- `E2E_BASE_URL=http://127.0.0.1:5176 E2E_SKIP_GLOBAL_SETUP=1 npx playwright test e2e/mobile-accessibility.spec.ts --project=chromium --workers=1 --retries=0` → **15 项通过**（移动键盘焦点、叠卡复制完整 Trace、工作流节点全屏键盘路径、断线快照、筛选按钮 aria、320px 触控可达等；Mock）。
- `E2E_BASE_URL=http://127.0.0.1:5176 E2E_SKIP_GLOBAL_SETUP=1 npx playwright test e2e/mobile-smoke.spec.ts --project=chromium --workers=1 --retries=0` → **9 项通过**（移动 9 个主入口可打开；Mock）。
- `E2E_BASE_URL=http://127.0.0.1:5176 E2E_SKIP_GLOBAL_SETUP=1 npx playwright test e2e/theme-control.spec.ts --project=chromium --workers=1 --retries=0` → **2 项通过**（明暗主题键盘循环、提示与持久化）。
- `E2E_BASE_URL=http://127.0.0.1:5176 npm run check:ui-harness` → **3 项通过**（桌面多视口/暗色、移动范式/叠卡、axe-core 代表路由；无后端 Mock，仅巡检基线，不替代真实验收）。
- `E2E_BASE_URL=http://127.0.0.1:5176 E2E_SKIP_GLOBAL_SETUP=1 npx playwright test e2e/keyboard-flow.spec.ts ...` **未通过/未纳入**：缺少 `e2e/.auth/user.json`（该沿用 E2E 需真实认证存储状态），不是本分支缺陷；未伪造通过。其核心焦点/Esc/命令面板路径由本报告新增用例与既有单测覆盖。

## 4. 验证命令与静态门禁

- `npm run typecheck`、`npm run lint:check`、`npm run build:fast`、`npm run check:css-tokens`（414 个文件/616 个变量）、`npm run check:ui-antipatterns`（372 个 Vue）、`npm run check:maintainability`、`npm run check:architecture`、`npm run check:readability-calls`、`npm run check:i18n`（8423 keys）、`npm run check:comments`、`npm run check:test-fixture-sources`、`npm run check:docs`、`npm run check:changelog`、`npm run check:encoding`、`git diff --check`：通过。
- `npm run test:unit`：最终单跑 **510 个测试文件、2866 个用例全部通过**（首次单跑 `src/router/routeInventory.test.ts` 出现 1 项 5 秒超时，其余 2865 项通过；单独重跑该文件 13/13 通过后完整复跑全绿）。

## 5. 未验证项与回退点

- **未验证**：真实 iOS/Android 真机与 WebKit、真实软键盘/输入法、真实读屏（VoiceOver/TalkBack/NVDA）、系统级字体放大和真实浏览器 125%/200% 缩放；图表非空态的 canvas 动画、后台标签页切换与快速中断的业务流程需在目标环境/真实数据下复核。MR3 真机记录仍由布局工作树保留，本工作树不重复改写。
- **回退点**：本轮无生产源码改动，仅新增独立测试、报告与证据资产；删除 `e2e/accessibility-motion.spec.ts` 或报告即可回退验证交付。EX02 候选修复尚未实施，必须等用户明确确认范围后才能改 `SidebarStatusPill.vue` 并启用对应 `test.fixme` 断言；未获批时保留现状与失败样本，不扩大改动。

## 2026-12-22 防退化门禁补充

以下为[工作树后续交付要求](https://github.com/pinpols/file-batch-system/blob/main/docs/plans/todo-master.md#前端可靠性与防退化门禁)，不改变前述测试结论。**不修改 UI 和交互**，新增阻断项待接入验证。

- 复用 `e2e/accessibility-motion.spec.ts` 和⑥的页面状态，比较正常与减少动态效果。覆盖侧栏、图表、浮层和手机手势，验证快速中断、隐藏、失活、恢复及卸载。键盘操作不重复提交，焦点应归还，隐藏层不可操作。
- PR 验证正常焦点顺序与故意破坏焦点、降级后仍循环等反例。保留动画名、运行状态、焦点路径与失败记录。将计时器、监听和观察器清理场景交⑨复测。真实读屏、缩放、软键盘与设备切后台另列联验。
- 在 #535 合入基线上核对实际差异，补提交前与 CI 触发记录、正反例结果、失败证据和复测。未运行或跳过单列，不计为通过。


## 2026-12-23 EX02 决策与实施

按用户 2026-12-23 决策，已在修复分支实施最小修复：`SidebarStatusPill.vue` 在 `@media (prefers-reduced-motion: reduce)` 中按状态选择器关闭全部脉冲，保留静态圆点与外环，正常模式时长/外观不变；`e2e/accessibility-motion.spec.ts` 将 6 项 `test.fixme` 改为正式断言并移除隔离声明，FE-UX03 核心入口断言扩展为运行动画为空。本地 Chromium 复跑该规格 21/21 通过；EX02 不再作为待决策例外，真实设备/读屏边界仍按原未验项保留。
