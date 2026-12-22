# 业务状态视觉回归基线与详情返回路径补验

2026-12-22 · 独立工作树 `batch-console-visual-regression`（分支 `fix/visual-regression-governance`，基线 `ba571bab4`）。对应 FE-UX01、EX03 与 #531 测试补项。**仅补充测试、固定夹具、截图基线与复核记录，不修改 UI、交互、文案、权限或数据请求逻辑。**

## 1. 固定状态基线

运行入口：`npm run test:e2e:visual`（配置 `playwright.visual.config.cjs`，规格 `e2e/visual-regression.spec.ts`，基线位于 `e2e/visual-regression.spec.ts-snapshots/`）。所有业务状态使用确定性 Mock API、固定中文/浅色、禁用截图动画；失败时保留差异截图，CI 不自动更新基线。

| 状态       | 入口与视口                                          | 固定夹具 / 断言                                                                            | 基线文件                                                                                                                |
| ---------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| 审批操作列 | `/approvals?tab=general`，1280×720，浅色 zh-CN      | 三条审批：本人待审（通过禁用并带原因）、他人待审（通过可用）、已通过终态；断言待审按钮禁用 | `approval-actions-light-zh.png`（1026×449）                                                                             |
| 审批查询栏 | 同上，查询区                                        | 状态选中“待审批”，关键字固定 `APR-2026`，搜索按钮退出 loading 后截图                       | `approval-query-bar-light-zh.png`（1026×77）                                                                            |
| 作业进度条 | `/monitor/job-instances/1001`，1280×720，浅色 zh-CN | 固定进度快照：分区 2/4（50%）、任务 2/3（67%），两处 `el-progress` 与实时状态文案同时断言  | `job-progress-bars-light-zh.png`（1072×422）                                                                            |
| 危险确认   | `/system/api-keys`，1280×720，浅色 zh-CN            | 吊销固定密钥 `ops-service-key-1`，不可恢复确认框展示后果、不可恢复提示与危险确认按钮       | `danger-confirm-revoke-api-key-light-zh.png`（432×222）                                                                 |
| 手机叠卡   | `/m/approvals`，390×844，浅色 zh-CN                 | 三张已通过安静卡片形成叠卡；折叠态三张 `aria-expanded=false`，点首张卡顶栏展开后记录展开态 | `mobile-approvals-wallet-stack-collapsed-zh.png`（370×155）、`mobile-approvals-wallet-stack-expanded-zh.png`（370×304） |
| 登录入口   | `/login`，1440×900，暗色 zh-CN                      | 保留既有入口断言；本次按当前基线刷新截图，差异复核见 §4                                    | `login-dark-zh.png`（1440×900）                                                                                         |

辅助夹具集中在 `e2e/support/visual-fixtures.ts`：固定审批行、移动叠卡行、作业进度快照与仅用于视觉快照的流状态桩；不改变生产代码的 SSE/进度逻辑。

## 2. #531 四个详情返回用例

`e2e/cross-navigation.spec.ts` 的 `back button navigation` 先通过 `e2e/support/return-path-fixtures.ts` 预置固定样本；缺数据与入口失效分别处理：

- 缺样本：列表渲染空态时以 `test.skip(true, '<样本名>: 列表缺少固定样本行，跳过返回路径断言')` 明确跳过并输出原因。
- 入口失效：已有样本行但找不到详情入口时直接断言失败，不再静默 `return`。
- 实际路径：列表等待样本行 → 点击当前页面真实入口（作业实例使用行内“详情”按钮；工作流运行、批次日窗口、步骤分片使用对应 `cell-link`）→ 断言详情 URL 与详情标题可见 → 点击全局返回箭头 → 断言回到原列表路径。

固定样本覆盖 `Job Instance`、`Workflow Run`、`Batch Day Window`、`Job Step Instance` 及其详情/执行进度读取。首轮严格校验曾复现“列表有行但使用旧 `instanceNo` 链接导致入口选择器缺失”的失败，确认入口失效会失败；改用现行行内“详情”按钮后 4 项全部通过；集成复核为该 `describe` 显式设置空 `storageState` 与 `serviceWorkers: 'block'`，不再依赖默认登录存储文件。

## 3. 验证记录

- `E2E_BASE_URL=http://127.0.0.1:5199 E2E_SKIP_GLOBAL_SETUP=1 npx playwright test --config playwright.visual.config.cjs`：6 项通过（登录 + 5 项业务状态）；新增 5 项单独连续复跑两次均通过，无截图差异。
- `e2e/cross-navigation.spec.ts --grep "back button navigation" --project=chromium --workers=1`（空 storageState，由固定 Mock 提供登录态与样本）：4 项通过。
- `npm run verify:governance`（含 `lint:check`、`typecheck`、`check:docs`、`check:comments` 等）通过。
- 真实后端、真实双租户、真实权限与写入、真机/PWA/弱网、跨操作系统字体渲染未在本轮验证。

## 4. 差异复核记录与更新规则

- **新增基线**：5 项业务状态基线由固定 Mock 生成，逐张核对截图内容与预期状态一致（审批三态操作列、查询栏选中/输入态、50%/67% 进度条、不可恢复吊销确认、手机三卡折叠/展开）。
- **既有登录基线刷新**：旧基线来自 `f05b0e04c`（2026-11-05），与当前集成基线 `ba571bab4` 存在已合入的界面差异：登录页左右分栏位置与比例、品牌副标题、浅/深主题切换入口、主视觉插画尺寸、说明文案折行、表单宽度与底部版权位置。人工对照 expected、actual 与 diff 后确认差异均来自当前已合入界面（本轮未改 UI），仅对登录基线执行定向 `--update-snapshots` 刷新并记录于此。
- **禁止自动批准**：PR/Full/Staging 门禁只运行 `npm run test:e2e:visual` 比较，不传 `--update-snapshots`。截图差异必须人工复核并在此类记录中说明原因、影响状态与回退点后，才可按目标环境执行定向更新；不得以删除断言、放宽阈值或自动改写基线消除差异。

## 5. 剩余边界

- 基线截图在本地 Chromium（macOS）生成；目标 Staging 若使用不同操作系统/字体渲染环境，需在目标环境复核并记录差异来源，确认后再决定是否按目标环境刷新。
- 视觉回归只覆盖上述固定 Mock 状态，不替代真实后端业务联验、权限矩阵、真实密集数据、真机手势/软键盘或 PWA 恢复验收。

## 2026-12-22 防退化门禁补充

以下为[工作树后续交付要求](https://github.com/pinpols/file-batch-system/blob/main/docs/plans/todo-master.md#前端可靠性与防退化门禁)，不改变前述测试结论。**不修改 UI 和交互**，新增阻断项待接入验证。

- 公共 CSS、Token、组件及布局变动须追踪受影响入口。复用 `test:e2e:visual`、`check:ui-harness`、`check:ui-harness:full` 及 #531 返回路径测试，按变更范围运行桌面和手机对照。审批操作列、查询栏、进度、危险确认、叠卡与总览七视图核对激活状态、祖先滚动、遮挡、命中和返回目标。
- 用正常与故意遮挡、入口缺失的隔离样本验证门禁。固定环境与夹具，保留前后截图、差异图和断言执行数。必测场景跳过不得签收，禁止自动接受差异。与⑦共享样本，向⑧⑩提供可复用状态。
- 在 #535 合入基线上核对实际差异，补提交前与 CI 触发记录、正反例结果、失败证据和复测。未运行或跳过单列，不计为通过。
