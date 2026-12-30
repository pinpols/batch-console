### Changed

- **文件流水线观测页收敛为文件投递与错误台账（FE-IA-1227-01）**：`FilePipelineObservability.vue` 与 `filePipelineQuery.ts` 退场与 `/monitor/job-instances/:id` 重叠的「运行列表/阶段明细」页签，收敛为「投递回执（`dispatches`）」与「行级错误（`errors`）」双台账，补齐 `fileId` 精确服务端反查（非法 `fileId` 短路防全租户回退）、旧 `?tab=pipelines|steps` 深链兼容横幅与关联作业实例上下文跳转，并在 `FileDetailDrawer.vue` 增加直达台账入口。
- **监控视图受管单作业归属澄清与溯源收口（FE-IA-1227-02）**：基于 ADR-048 顶层运行模型，在 `WorkflowRunList.vue`、`WorkflowRunDetail.vue`、`MWorkflowRuns.vue`、`JobInstanceList.vue` 与 `JobInstanceDetail.vue`（含 `JobRunProfileRail.vue`）明确区分受管单作业与用户工作流徽标、直达源作业/关联实例、实例生成前失败可见提示与 `workflowRunId`/`nodeCode` 双向溯源；同步将复核结论归档至 `docs/audits/ui-ux/2026-12-27-frontend-10-dimensions-ui-ux-review.md` §9.6.1。
- **作业定义版本历史与差异回滚全量补齐（BE-JOB-1227-01）**：`JobDefinitionVersionsTab.vue` 与 `JobDefinitionDetail.vue` 补齐 `BACKFILL` 变更类型映射、版本列表分页、任意双版本差异对比与方向互换、新增/变更/删除字段分类及移动端堆叠卡片、结构化快照与依赖规则展示、抽屉内失败内联提示与重试、维护写冻结及 409/400/422/403/404 错误清晰提示，并补齐完整 Vitest 单元与组件回归测试。
