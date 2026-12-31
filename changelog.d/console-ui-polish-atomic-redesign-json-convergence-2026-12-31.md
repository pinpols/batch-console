## 2026-12-31 控制台视觉连续性治理、内置任务重构、裸 JSON 展示收敛与表格溢出查看体验升级

- **全站内容舞台统一与切页连续性三层门禁**：在 `src/styles/app.css` 沉淀 `.workspace-stage` 公共内容舞台原语与高优先级 `.page-container--fit` 一屏锁高链，收敛告警、配额、血缘、通知、配置发布/同步、维护设置、事件目录、交接诊断与系统状态等页面消除切页跳动与小屏底边框裁切；在 `scripts/lib/ui-antipatterns-guard.mjs` 与 `e2e/ui-invariant-harness.spec.ts` 新增 `tabs-content-extra-chrome`、`workspace-card-auto-height-shrink` 与切页连续性运行时不变量，并同步 `AGENTS.md`、`docs/changelog.md` 与 `frontend-ui-ia-review` 技能。
- **内置任务配置中心重构（`AtomicRuntimePanel.vue` / `AtomicTaskTypeCenter.vue`）**：将顶部 4 张运行门控卡升级为统一 `tablist` 可点选切换器（消除重复 4-Tab 栏）；左栏将参数规格与试配输入合一，布尔参数升级为三态分段器，JSON 预览收敛为顶部弹出浮层 + 一键复制；右栏收敛为「租户已保存配置 + 常驻轻量安全策略清单」。
- **12 处裸 JSON 展示结构化与默认折叠收敛**：抽取公共组件 `RawJsonDisclosure.vue` 与 `StructuredSummaryList.vue`，将配额用量、容量分析覆盖度、租户操作回执、作业定义默认参数/Schema 及全站 `DetailDrawer` / `SplitDetailInspector` 与 7 处业务详情抽屉/血缘关系面板统一改为关键信息结构化直出、完整 JSON 默认折叠且支持不展开一键复制。
- **统一状态胶囊与表格省略文本查看体验**：升级 `LiveStatusBadge.vue` 收敛调度概览等状态/时效胶囊（状态优先、时效入 Tooltip）；新增全局表格省略文本弹出查看组件（`TableTextCell.vue`、`TextInspectCard.vue`、`GlobalTableTextPopover.vue`）与图表配置适配优化。
