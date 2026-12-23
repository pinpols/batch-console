# 个性化定制与前端全局联合验收执行记录（2026-12-22）

2026-12-22 · 分支 `feature/personalization`，基线 `d4fa53c74`（#536）并同步到 `4d27c8d60`（#537，⑧⑨）。对应前端工作树 ⑩（FE-UX08）及前端全局联合验收。保持现有默认 UI、布局、颜色、动效与业务语义不变；仅新增账户页偏好重置入口，不在生产导航新增入口或后端接口。相关决定见[个性化定制评审与实施](../engineering/personalization.md)。

## 1. 提交与改动

| 提交 | 内容 |
| --- | --- |
| `344b956a1` | 建树评审方案与文档索引（`personalization.md`、`docs/README.md`、`docs/engineering/README.md`） |
| `731813b2b` | 个性化底座、租户隔离已保存筛选与迁移/重置、账户页重置入口、单测与 E2E |

改动范围：`src/constants/personalization.ts`、`src/utils/personalization.ts`、`src/utils/safeStorage.ts`、`src/composables/useSavedFilters.ts`、`src/constants/{storageKeys.json,theme.ts,contentDensity.ts}`、`src/stores/app.ts`、`src/components/table/ProTable.vue`、`src/views/{system/MyAccount.vue,observability/AlertList.vue,monitor/WorkflowRunList.vue,monitor/JobInstanceList.vue}`、`src/views-mobile/MMyAccount.vue`、中英文词条、测试与 `e2e/personalization.spec.ts`。

### 复核发现与修复

1. **已保存筛选跨租户共享**：旧键仅含用户 + 页面，切租户后同一用户会看到其他租户的过滤条件（如 Trace ID / Job Code）。已升级为租户 + 用户 + 页面键，保留旧键一次性幂等迁移并登记归属租户；重置当前租户后写入重置标记，旧数据不会回流。
2. **偏好重置可能误删或无效清理**：明确展示/页面布局键清单，重置仅清理登记键与 ProTable 前缀；草稿、已保存筛选、服务端上下文与其他租户数据保留。修复旧格式在重置后重新迁移的问题。
3. **存储在隐私/配额/损坏场景可能抛错**：抽取 `safeStorage` 并用于主题、密度、应用 Store 与筛选；损坏 JSON、非法枚举与不可用存储回退默认/空集。
4. **租户切换时 KeepAlive 页面筛选不刷新**：`useSavedFilters` 监听租户/用户/页面标识变化重载当前桶。
5. **默认体验一致**：E2E 实测应用启动会把主题、主色、密度写为默认值，重置后有效值/存储与首次访问一致；不把显式默认值当作缺陷。
6. **UI 复用**：桌面与手机账户页均复用现有卡片、按钮、确认框、Token 和 i18n 词条；未修改其他页面 UI 或交互。

### 未实施与待决策

- **租户策略下发、用户偏好服务端同步与跨端同步**：未新增后端 API 或持久化结构，四层解析器已保留接口形状；需配对后端契约与产品逐项确认后实施。
- **多标签页实时同步**：已打开的其他标签页需刷新后读取重置结果，本轮未新增广播；列为后续决策。
- **D08（FE-UX05）**：后端七日/八日窗口口径待业务方确认并交⑨复核，本次未改页面或接口参数。
- **EX02（FE-UX03）**：减少动态效果关闭侧栏状态脉冲仍待用户明确确认，生产样式未改，6 项 `test.fixme` 继续隔离不计通过。

## 2. 全局联合验收（本地确定性 Mock / Chromium）

以下命令均在 `feature/personalization` 最终代码上执行；真实环境项另行验收。

| 检查 | 命令/范围 | 结果 |
| --- | --- | --- |
| 类型、静态与 i18n | `npm run typecheck`、`npm run lint:check`、`npm run check:i18n` | 通过（8436 keys、810 源文件） |
| 治理门禁 | `npm run verify:governance` | 通过（注释、文档、测试隔离、fixture 来源、定向性能/发布兼容正反例等） |
| 全量单测 | `npm run test:unit` | 546 个文件、3058 项通过 |
| 构建与发布兼容 | `npm run build`、`npm run check:release-compat` | 通过；构建提交 `731813b2b`、入口 39 项、预缓存 590 项 |
| ⑩ 个性化与主题 | `e2e/personalization.spec.ts`（3）、`e2e/theme-control.spec.ts`（2） | 5 项通过（桌面/手机重置、租户筛选隔离保留、迁移/重置） |
| ⑥ 视觉基线 | `playwright.visual.config.cjs` | 6 项通过（未更新截图基线） |
| ⑦ 无障碍与动效 | `e2e/accessibility-motion.spec.ts` | 15 项通过、6 项 EX02 `test.fixme` 跳过（不计通过） |
| ⑥ #531 返回路径 | `e2e/cross-navigation.spec.ts --grep "back button navigation"` | 4 项通过 |
| ⑨ 可靠性与任务性能 | `playwright.reliability.config.cjs` | 14 项通过（故障注入 8、长稳 3、SSE 1、任务性能 2） |
| ⑧ 展示页 | `node scripts/local/showcase-verify.mjs --output-dir=<临时目录>` | 78/78 断言通过；console/pageErrors/API 均为 0 |
| 全局 UI 不变量 | `UI_HARNESS_ROUTES=/system/me,/m/account npm run check:ui-harness` | 6 项通过（含暗色/浅色桌面、移动端、R4、Ops 七视图、审批与 axe 抽检） |

### 联合验收发现与处置

- 桌面与手机账户页新增卡片由 ⑥ UI Harness 与 E2E 覆盖；未产生视觉基线更新，无布局/主题/无障碍回归。
- E2E 初次运行暴露重置后应用启动会写回默认主题/主色/密度及初始预置 locale 的测试期望差异：确认属于既有启动行为，改为对比首次默认有效值并断言 locale 清空后按浏览器默认，非生产缺陷。
- 全局未运行：真实后端与双租户/权限写入联验、真机/PWA、弱网、目标 Staging、`PERF_SOAK=1` 多轮趋势与隔离环境“旧版→新版→旧版”回滚演练。

## 3. 收口状态与下一步

- ⑩ 本轮可交付项：偏好作用域/隔离/迁移/重置/默认体验与双端入口已实现，单测、E2E、治理门禁与本地联合回归通过；PR 与远端 CI 结果以 GitHub PR 记录为准。
- 仍需后续环境：真实双租户与四角色权限、真机/PWA 与软键盘、Staging 字体与性能基线、隔离环境回滚演练、定时长稳趋势。
- 仍需决策：租户策略与跨端同步、D08 业务口径、EX02 减少动态效果修复（须先获用户明确确认）、多标签页实时同步。
- 未修改配对后端工作区既有未提交改动；后端总表状态由对应负责人按 PR 合入记录更新。


## 2026-12-23 决策更新

- **多标签页实时同步**：决策暂缓，保留“其他标签页刷新后读取/重置结果”，不新增 `storage`/BroadcastChannel 广播或自动刷新，避免打断已有草稿与表单。
- **账户页「偏好与重置」入口**：决策保留当前实现；本地 Mock/E2E 已覆盖桌面/手机入口、确认与保留边界，真实账号下的操作体验由用户验收确认。

- **租户策略下发与服务端/跨端同步（2026-12-23 决策）**：暂缓实施，不新增后端 API，保留既有四层解析契约、本机偏好、租户隔离已保存筛选与账户页重置；真实后端/跨端能力后续按契约单独立项。
