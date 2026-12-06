# 桌面端 UI 与交互全量核查记录（2026-12-06）

- **日期**：2026-12-06
- **代码基线**：`main`（`62e075329`）
- **核查范围**：`src/views/**/*.vue` 全部桌面端视图（107 个视图文件，覆盖全部桌面端非 `/m/*` 路由）
- **核查方式**：全量静态源码扫描 + 关键代表页面/共享组件结构复核（**注：本轮为源码级全量筛查，进入各批次实施时需在浏览器实页核对浅色/深色与 1440/1280 视口效果**）
- **状态**：已于 2026-12-06 完成全部 4 个批次收口：
  1. 补齐 8 项缺失 Design Token，全局统一裸 `<el-table>`、`.el-tabs` 与 `.el-alert` 现代视觉质感；
  2. 全站 17 个页面、22 处裸 `<el-drawer>` 全部迁移至共享 `DetailDrawer`（`src/views/` 裸 `<el-drawer>` 归零）；
  3. 工作流设计器全套 18 文件与 `MaintenancePage` 硬编码 `#hex` 清零、暗色文字与自适应阴影修复、过小字号升级；
  4. 全站剩余 11 个高频与诊断/报表视图的 `<= 11.5px` 过小字号与旧色回退清零。

---

## 一、全站最突出的 4 类共性视觉与交互病灶

全量扫描显示，桌面端之所以“部分界面明显显丑、风格割裂”，核心原因集中在以下 4 类系统性遗留债：

### 1. 抽屉与弹层形态未收口（17 个页面仍有 22 处裸 `<el-drawer>`）
虽然全站已确立悬浮圆角 `FormDrawer` / `DetailDrawer` / `WorkspaceDialog` 视觉基线（见[控制台抽屉视觉优化与形态分流方案](../../engineering/drawer-ux-and-visual-plan-2026-11-29.md)），但仍有 17 个页面直接手写裸 `<el-drawer>`，导致贴边直角、头尾无分层、浅深色阴影割裂：
- **高频重灾**：`ops/BatchDayReplay.vue`（3 处）、`config/ConfigReleaseList.vue`（3 处）、`worker/WorkerManagement.vue`（2 处）、`system/SelfServicePanel.vue`（2 处）、`monitor/JobInstanceDetail.vue`、`workflow/WorkflowDefinitionList.vue`、`workflow/designer/WorkflowDesigner.vue`
- **其余裸抽屉**：`file-center/FileList.vue`、`file-center/FileChannelDrawers.vue`、`file-center/FileTemplateDetailDrawer.vue`、`governance/QueueConfig.vue`、`config/TenantPackageGuideDrawer.vue`、`ops/CustomTaskTypeList.vue`、`ops/components/ResultVersionGovernancePanel.vue`、`scheduler/components/BatchDayGovernanceDrawer.vue`、`system/ApiKeyList.vue`、`system/components/ConfigSecretsTab.vue`

### 2. 工作流设计器与拓扑模块大量硬编码 `#hex` 色值（15 个文件、74+ 处）
设计器全套子组件几乎全部绕开了 Design Token（`src/styles/tokens-handoff.css`），导致深色模式下发灰刺眼、浅色模式下与首页时刻表/侧栏色板明显割裂：
- `workflow/designer/diff/WorkflowDesignerDiff.vue`（19 处 `#hex`）
- `workflow/designer/WorkflowDesigner.vue`（10 处 `#hex`）
- `workflow/designer/palette/QuickPalette.vue`（10 处 `#hex`）
- `workflow/designer/toolbar/JsonSyncPanel.vue`（9 处 `#hex`）
- `workflow/designer/canvas/DagCanvas.vue`、`inspector/NodeInspector.vue`、`templates/TemplateLibrary.vue`、`toolbar/ShortcutHelpButton.vue`、`canvas/nodes/*` 等（合计 26+ 处）
- 另：`MaintenancePage.vue` 仍有 6 处写死 `#hex` 颜色。

### 3. 大量页面绕开 `ProTable` 手写裸 `<el-table>` 与多块卡片堆砌
这些页面缺少 `ProTable` 统一的紧凑表头、统一空态、统一加载骨架屏与列密度控制，界面显得松散陈旧、表格与状态标签大小不一（例如用原生 `<el-tag>` 而非统一的圆点胶囊 `StatusTag`）：
- `ops/BatchDayReplay.vue`（多张裸表叠加、进度条与元信息混排）
- `governance/QueueConfig.vue`、`scheduler/SchedulerSnapshot.vue`、`scheduler/BatchDayWindow.vue`
- `job/JobDefinitionDetail.vue`、`monitor/WorkflowRunDetail.vue`、`monitor/JobInstanceDetail.vue`、`monitor/PartitionView.vue`
- `config/TenantPackageImportWizard.vue`、`config/ConfigReleaseList.vue`
- `ops/CapacityProfile.vue`、`ops/AssetFreshnessPolicies.vue`、`system/AtomicTaskTypeCenter.vue`、`system/UserAccountList.vue`
- `observability/AlertRoutingPanel.vue`、`observability/JobMonitoringPolicies.vue`、`observability/UsageSummary.vue`

### 4. 旧版过小字号（`<= 12px`）与信息密度失衡
时刻表重设计确立了正文 `14px`、表格 `13px`、表头与标签 `12.5–13px` 的清晰层级，但仍有 24 个视图文件密集保留 `10px–12px` 过小字号，阅读费力且与新页面放一起显得“灰暗琐碎”：
- 重灾页：`ops/OpsDiagnostic.vue`（8 处）、`reports/ReportExportHub.vue`（7 处）、`login/Login.vue`（6 处）、`monitor/JobInstanceList.vue`（6 处）、`system/AiChat.vue`（6 处）、`observability/AlertList.vue`（5 处）、`approvals/components/GeneralApprovalsTab.vue`（4 处）、`governance/QuotaPanel.vue`（4 处）、`workflow/designer/**`（20+ 处）。

---

## 二、建议分批打磨路线图（按“视觉收益 / 改动成本”排序）

### 批次 1（P0，全局收益最大）：共性壳层与高频核心页面
1. **全局抽屉视觉兜底 + 迁移高频裸 `<el-drawer>`**：把剩余 17 处裸抽屉迁移或收口到 `FormDrawer` / `DetailDrawer` 统一悬浮圆角样式，消除贴边老旧抽屉。
2. **高频列表与详情页精修**：
   - `monitor/JobInstanceList.vue` & `monitor/JobInstanceDetail.vue`（小字号收敛、步骤/分片/JSON 区块现代化对齐、移除裸抽屉）
   - `monitor/WorkflowRunDetail.vue`（裸表与状态标签统一）
   - `observability/AlertList.vue` & `worker/WorkerManagement.vue`（严重度分层、操作按钮组与裸抽屉收口）

### 批次 2（P1，颜值落差最明显）：工作流设计器全套 Token 化与视觉重排
- 集中重构 `views/workflow/designer/**`（主设计器、画布节点、快捷面板、属性检查器、JSON 同步面板、版本 Diff 视图）全部硬编码 `#hex` 与 `<=12px` 小字号，全面接入 `tokens-handoff.css` 语义色，做到深浅双主题统一高级感。

### 批次 3（P1，运维重型页面）：批次日、调度、队列与重放工作台
- `ops/BatchDayReplay.vue`（3 处裸抽屉 + 多张裸表 + 原生 `<el-tag>` 重排）
- `scheduler/SchedulerSnapshot.vue`、`scheduler/BatchDayWindow.vue`、`governance/QueueConfig.vue`、`governance/QuotaPanel.vue`
- `job/JobDefinitionDetail.vue`、`config/ConfigReleaseList.vue`

### 批次 4（P2，门面与诊断/报表/低频页收尾）：
- `login/Login.vue`、`MaintenancePage.vue`（首屏门面 Token 化与字号升级）
- `ops/OpsDiagnostic.vue`、`reports/ReportExportHub.vue`、`observability/TraceDiagnostic.vue`、`system/AiChat.vue`、`system/SelfServicePanel.vue`

---

## 三、下一步建议

1. 建议按 **批次 1 → 批次 2 → 批次 3 → 批次 4** 逐批推进；每批改造后均在浏览器实页复核浅色/深色与 1440/1280 视口，并同步跑 `lint:check` / `typecheck` / `vitest`。
2. 全部完成后，参照移动端 [mobile-ui-paradigm.md](../../engineering/mobile-ui-paradigm.md) 同步补齐/更新桌面端视觉与布局自查清单，防止后续页面继续写死 `#hex` 或裸 `<el-drawer>`。
