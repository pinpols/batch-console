### Fixed

- **移动端 UI/IA 审查全量整改与复核收口**（[2026-12-29-mobile-ui-ia-review.md](../docs/audits/ui-ux/2026-12-29-mobile-ui-ia-review.md)）：
  - 修复移动 UI Harness 脱节（`/m/account` 锚点更新、`MInstallHint` 12s 确定性时钟推进与列表筛选条 `role="group"` / `aria-pressed` 选择器对齐），恢复移动端 5 项 Harness 巡检全绿。
  - 修复底栏「作业」落点与角标语义不一致，统一优先直达 `/m/jobs?statuses=FAILED,PARTIAL_FAILED`、无失败时再跳 SLA 违约，并对齐概览 Hero 4 项 KPI 与共享 `mobileBadges` 快照。
  - 修复「切换桌面版」（`MDesktopOnly.vue`）丢弃原页面查询参数问题，展示目标页面名称并增加「复制桌面链接」。
  - 补齐对象双向跳转（工作流运行节点钻取透传 `?workflowRunId=`、作业详情返回所属工作流运行、运行进度直达定义图、执行日志与文件列表按对象/Trace 跳转）；作业详情失败实例首次加载自动直达诊断页签且尊重显式 `?tab=`。
  - 二级页面（工作流运行、Outbox、Worker、执行日志、补跑、运行进度、作业详情、文件、系统状态等）统一迁移至 `MEmptyState` 与 `MRelativeTime`，破坏性「终止」操作统一收进 `presentActionMenu`，移除叠卡外层 `role="button"` 嵌套并补齐 `.m-card__title-btn` 全局样式与焦点环，`fmtDuration` / `jobElapsedText` 支持 `≥24h` 按 `Xd Yh` 展示。
- **桌面顶栏/查询条按钮高度统一与规范门禁三层防线加固**：
  - 统一 `ShardCatalogList`、`TenantPlacementList`、`UserRole`、`JobDefinitionDetail`、`JobInstanceDetail`、`WorkflowRunDetail`、`AiComposer` 顶栏/查询条按钮高度至 `--control-height-md`。
  - 修复 `eslint.config.js` 本地读取 `auto-imports.d.ts` 导致的本地/CI 漂移并拦截生产代码硬写 `localStorage`/`sessionStorage` 字符串键名；在 `ui-antipatterns-guard.mjs` 与 `css-tokens-guard.mjs` 新增桌面主操作栏禁混用 `size="small"`、表格行操作漏 `size="small"`、页面样式硬写 `.el-button` 固定高度、模板属性裸中文、内联硬写色值、源码 emoji 及豁免原因 ≥3 字符全仓零存量守卫；迁移 13 个 `.ts` 文件裸 `JSON.parse` 为 `safeParseJson`/`parseJsonSafe`。
