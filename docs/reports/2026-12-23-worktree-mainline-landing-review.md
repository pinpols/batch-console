# 工作树改动主线落地复核（1–10）

2026-12-23 · 只读复核，不修改业务代码、不合并。比较基线 `origin/main` `a89af54a3`（#538），其前序集成为 `4d27c8d60`（#537）、`d4fa53c74`（#536）、`a5344ea16`（#535）。以下路径均相对于本仓与对应工作树。

复核期间主线由 `4d27c8d60` 推进到 `a89af54a3`（#538 合入 ⑩ 个性化定制）；本报告已按最新 `origin/main` 重新比对全部工作树并重跑门禁。

## 结论

- **1–10 的内容均已在主线**：①–④ 经 #535 合入；⑤⑥⑦ 经 #536 合入；⑧⑨ 经 #537 合入；⑩ 经 #538 合入。
- **⑩ 的 30 个改动文件与 `feature/personalization` 工作树逐文件一致**（30 个全部命中主线内容，0 残留、0 冲突、0 仅工作树文件）；主线已包含 `personalization.ts`、`safeStorage.ts`、`useSavedFilters` 租户隔离、`ProTable` 存储命名空间、双端账户页重置入口、`e2e/personalization.spec.ts` 及对应方案/报告/词条。
- **未发现主线有需要回退的改动，也未发现源工作树仍有未落地代码**。各源工作树残留的少量差异，经逐文件比对均为重复兜底规则、已被主线更新版本取代，或文档索引/变更记录并集冲突。
- **不要再次合并 1–10 的原工作树分支**：#535–#538 为 squash 集成，源树提交哈希不是主线的祖先；直接从源树分支再合并会重复应用并产生冲突，后续改动应从最新 `main` 新建短期分支。

## 1. 工作树与主线状态

| 编号 | 工作树 / 分支 | 主线状态 | 依据 |
| --- | --- | --- | --- |
| ①–④ | `Downloads/batch-console-responsive-governance`（桌面响应式）、`-data-reactivity`（数据响应式）、`-reuse-governance`（公共抽取）、`governance-integration`（集成） | 已合入 #535 `a5344ea16` | 主线包含 `.fit-dashboard`、`useCursorList`、`useLatestListLoad`、`useSystemStatusPage`、`tableColumns`、`fit-dashboard.css`、`FileList.arrival.test.ts` 租户切换回归等；工作树残留差异见第 3 节 |
| ⑤ | `-interaction-reliability`（`fix/interaction-reliability-governance`） | 经 #536 合入 | 12 个改动文件内容全部在主线；仅 `CHANGELOG.md`、`docs/reports/README.md` 冲突 |
| ⑥ | `-visual-regression`（`fix/visual-regression-governance`） | 经 #536 合入 | 视觉基线报告、截图资产、`cross-navigation` 空 storageState、`visual-fixtures` 均在主线；主线版本含集成补充 |
| ⑦ | `-accessibility-motion`（`fix/accessibility-motion`） | 经 #536 合入 | `e2e/accessibility-motion.spec.ts` 在主线且补登记 `quarantine: issue=todo-master-FE-UX03-EX02 ...` 声明；报告为并集版本 |
| ⑧ | `.codex/worktrees/batch-console-component-showcase/batch-console`（`feature/component-showcase`） | 经 #537 合入 | `showcase.html`、`src/showcase/*`、`component-showcase.md`、生产隔离守卫均在主线 |
| ⑨ | `.codex/worktrees/batch-console-performance-observability/batch-console`（`feature/performance-observability`） | 经 #537 合入 | `report-task-performance.mjs`、`frontend-observability.md`、`check-release-compatibility.mjs`、`playwright.reliability.config.cjs`、任务性能采集与兼容门禁均在主线 |
| ⑩ | `.codex/worktrees/batch-console-personalization/batch-console`（`feature/personalization`） | 经 #538 合入 `a89af54a3` | 30 个文件全部命中主线；`docs/engineering/personalization.md`、`docs/reports/2026-12-22-personalization.md`、`e2e/personalization.spec.ts`、`src/constants/personalization.ts`、`src/utils/personalization.ts`、`src/utils/safeStorage.ts` 等均在主线；原 3 个工作树提交由 squash 合成 #538 |

说明：`integration-567`、`integration-89` 等分支的提交哈希同样不是 `origin/main` 祖先，是 #535–#537 squash 合并的结果；按文件内容比对已确认落地，不能按 `git merge-base --is-ancestor` 判定未合入。`mainline-review` 为本次在 `origin/main` `a89af54a3` 检出的只读复核树。

## 2. 主线验证（`origin/main` `a89af54a3`，独立复核树）

| 检查 | 结果 |
| --- | --- |
| `npm run typecheck` | 通过 |
| `npm run lint:check` | 通过（`--max-warnings=0`） |
| `npm run check:changelog` | 通过 |
| `npm run check:table-widths` | 通过：扫描 337 个组件、118 张桌面表格，零列宽违规 |
| `npm run check:css-tokens` | 通过：424 个样式/组件文件，全仓零存量 |
| `npm run check:ui-antipatterns` | 通过：378 个 Vue 文件，全仓零存量 |
| `npm run check:docs` | 通过：112 个当前文档 |
| `npm run check:i18n` | 通过：8436 个 key 对齐，810 个源文件无缺失 |
| `npm run check:readability-calls` | 通过 |
| `npm run check:maintainability` | 通过（2 个存量大文件未新增行数） |
| `npm run check:architecture` | 通过（912 个源文件） |
| `npm run check:test:quarantine` | 通过 |
| `npm run check:test-fixture-sources` | 通过（781 个测试文件） |
| `npm run test:unit` | 通过：546 个文件、3058 项测试 |
| `npm run check:ui-harness` | 通过：6 项测试；代表集 95 条路由 × 视口巡检，0 违规（`ui-invariant-summary.json`） |

**未在本次复核执行/未覆盖**：`npm run build`、`npm run check:release-compat`、`check:ui-harness:full` 全量路由、完整 Playwright E2E、真实后端联调与目标环境验收；不得把上述本地 Mock 结果表述为真实后端或全量矩阵验收。⑩ 自身报告记录的 `build`、`check:release-compat`、个性化/视觉/无障碍/可靠性 E2E 与展示页校验为该项合入前证据，本次未重复执行。

## 3. 源工作树残留核对（与主线逐文件内容比对）

方法：对每个工作树取 `merge-base(HEAD, origin/main)..HEAD` 提交与工作区未提交文件（含未跟踪），逐文件与 `origin/main` 比对；再用 `git merge-file -p <main> <base> <worktree>` 区分“内容已在主线”“仅工作树侧的残留行”“文档并集冲突”。

| 工作树 | 内容已在主线 | 仅工作树残留 / 冲突 | 判定 |
| --- | --- | --- | --- |
| `responsive-governance` | 81 | 4 个 ops 文件末尾重复 “看板 12px 可读性下限” 兜底规则；`CHANGELOG.md`、`docs/README.md`、`docs/reports/README.md`、`ProTable.vue`、`FileList.vue` 冲突 | 无功能差距。主线对应选择器 `.ops-pulse__delta`、`.ops-cmp-card__badge`、`.queue-sat-row__reason`、`.dp-coverage__badge`、`.dp-unknown-pill` 已是 12px；操作列宽度已抽入 `fileListPresentation.resolveFileListActionColumnWidth`，逻辑等价；`ProTable.vue` 仅工作树侧残留行数为 0，主线另有 #538 存储命名空间更新 |
| `data-reactivity` | 68 | 14 个冲突文件（`FileList.vue`、`fileListPresentation.ts`、`useInfiniteList.ts`、`useLatestListLoad.ts`、`MSystemStatus.vue/test`、`GeneralApprovalsTab.vue`、`ExecutionLogsTab.vue`、文档索引等）；`notificationChannelTenantScope.ts/test.ts` 在数据树和主线均已删除 | 无功能差距。主线的 `useLatestListLoad`/`useTenantRequestScope` 为更新版本；`MSystemStatus` 主线含 10 项测试（工作树旧版仅 2 项）；租户切换清空与游标快照回归已在主线 `FileList.arrival.test.ts` |
| `reuse-governance` | 266 | 14 个冲突文件（`useSystemStatusPage.ts`、`MSystemStatus.vue/test`、`MAlerts.vue`、`ProTable.vue`、文档索引等） | 无功能差距。主线 `useSystemStatusPage` 增加 `canPoll`/`isCurrent` 防护，`MSystemStatus` 使用共享映射且已消除重复初始化 |
| `visual-regression` | 387 | 文档索引/报告并集冲突；`MAlerts.vue`、`MFileList.vue` 为旧租户守卫版本；`ProTable.vue` 与 #538 命名空间更新冲突 | 无功能差距。主线视觉基线报告已包含 `storageState` 与 `serviceWorkers` 集成补注，`cross-navigation.spec.ts` 已显式空 `storageState`；`ProTable.vue` 仅工作树侧残留行数为 0 |
| `interaction-reliability` | 10 | `CHANGELOG.md`、`docs/reports/README.md` 并集冲突 | 无功能差距 |
| `accessibility-motion` | 11 | `CHANGELOG.md`、`docs/README.md`、`docs/reports/README.md`、报告并集冲突 | 无功能差距。主线已登记 EX02 隔离声明 |
| `component-showcase` | 26 | `CHANGELOG.md`、`docs/reports/README.md` 并集冲突 | 无功能差距 |
| `performance-observability` | 59 | `CHANGELOG.md`、`docs/README.md`、`docs/changelog.md`、`docs/reports/README.md` 并集冲突 | 无功能差距 |
| `personalization` | 30 | 无 | 全部落地；与 #538 内容一致 |

## 4. 风险与待办

1. **源树分支不可再次合并**：1–10 均已由 #535–#538 squash 合入；各源工作树分支仍保留历史提交，直接合并会重复提交并与主线 `ProTable.vue`、`FileList.vue`、`theme.ts` 等产生冲突。后续需求从最新 `main` 建短期分支。
2. **主工作区存在未提交另线改动**：`Downloads/batch-console` 工作区仍在 `4d27c8d60`，有 `src/constants/theme.ts`（favicon 主色）、`src/views-mobile/MApprovals.vue`、`public/app-bootstrap.js`、`docs/engineering/design-tokens.md`、`e2e/support/mobile-mocks.ts` 的未提交修改，以及 `ui-ux-governance.md`、`frontend-experience-benchmark.md`、`mobile-responsive-verification.md`、`src/router/mobileRouteInventory.ts`、`e2e/support/mobile-shell-checks.ts` 等未跟踪文件与截图资产。这些不在 `origin/main` 且落后主线 1 个提交（#538 已修改 `theme.ts`、`ProTable.vue` 等），后续需先同步 `main` 再并集处理，不能当作已合入主线。
3. **真实后端与剩余矩阵未验收**：`docs/engineering/responsive-layout-governance.md` 已记 R0–R5 本地落地，但 `docs/reports/2026-12-21-desktop-responsive-acceptance-matrix.md` 仍有 120 处“未验证/待验证”标记；真实后端联调、119 入口全量矩阵、真机/PWA、Staging 与回滚演练待后续执行。
4. **待决策项未关闭**：EX02（减少动态效果关闭侧栏状态脉冲）6 项断言仍为 `test.fixme` 隔离，不计通过；D08（FE-UX05 七日/八日口径）仍待业务确认，本轮未改接口参数或页面口径；个性化方案的租户策略下发、用户偏好服务端同步、多标签页实时同步尚未实施。
5. **复核边界**：本次仅验证 `origin/main` 现状与各工作树相对主线的落地差距，未运行 `build`、发布兼容、全量 Harness、完整 E2E 与真实后端回归。

## 5. 复核证据入口

- 主线现状：`origin/main` `a89af54a3`（#538 ⑩）、`4d27c8d60`（#537 ⑧⑨）、`d4fa53c74`（#536 ⑤⑥⑦）、`a5344ea16`（#535 ①–④）。
- 本仓实施/复核记录：`docs/reports/2026-12-21-desktop-responsive-implementation.md`、`docs/reports/2026-12-21-desktop-responsive-acceptance-matrix.md`、`docs/reports/2026-12-22-data-reactivity-execution.md`、`docs/reports/2026-12-22-frontend-reuse-governance.md`、`docs/reports/2026-12-22-ux-worktrees-567-integration.md`、`docs/reports/2026-12-22-ux-worktrees-89-integration.md`、`docs/reports/2026-12-22-visual-regression-baseline.md`、`docs/reports/2026-12-22-accessibility-motion.md`、`docs/reports/2026-12-22-component-showcase.md`、`docs/reports/2026-12-22-performance-observability-execution.md`、`docs/reports/2026-12-22-personalization.md`、`docs/reports/2026-12-22-three-worktree-review.md`。
- 方案文档：`docs/engineering/responsive-layout-governance.md`、`docs/engineering/personalization.md`、`docs/engineering/component-showcase.md`、`docs/engineering/frontend-observability.md`。
