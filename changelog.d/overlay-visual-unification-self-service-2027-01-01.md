## 2027-01-01 浮层视觉与底栏统一、我的服务重组、作业运行状态标签去重与三层防线门禁

- **浮层承载与大小屏统一**：为 `DetailDrawer` 新增与 `FormDrawer` 对齐的语义流体档位（`sm`/`md`/`lg`/`xl`）与 `fill-body` 单表格满高舞台（窄屏 `<= 640px` / 短视口 `<= 540px` 自动回退纵滚），统一 `.overlay-footer-extra` 底栏左右对称布局；同步升级 `ConfigReleaseListPanel`（治理清单）与 `WorkerDetailDrawers`（已领任务）满高抽屉并收敛抽屉表列宽消除多余横滑条。
- **我的服务交互收口**：顶栏左侧升级为全站统一的 `StatusSegment` 分段筛选（全部 / 本页办理 / 快捷直达）；「我的配额用量」由内联展开收口为右侧 `DetailDrawer`；「配额变更 / 重跑 / 补偿」申请表单移除 `.form-panel` 双层套框并将按钮统一迁入 `#footer`；「我的审计记录」「告警订阅」「我的申请」表格撑满抽屉高度；管理员端移除重复跳转 `/monitor/job-instances` 的重跑/补偿入口。
- **作业运行筛选标签去重**：`JobInstanceList` 在顶部 `StatusSegment` 已选中「失败」且 `statuses` 仅含 `FAILED,PARTIAL_FAILED` 时，不再于 `ActiveFilterBar` 重复渲染「失败 / 部分失败 ×」。
- **三层防线门禁与规范文档同步**：在 `scripts/lib/ui-antipatterns-guard.mjs` 新增全仓零存量守卫 `overlay-footer-small-button` 与 `overlay-body-form-panel` 及正反例自测，同步更新 `AGENTS.md`、`docs/engineering/ui-interaction-conventions.md`、`docs/runbook/ci.md`、`docs/changelog.md` 与 `frontend-ui-ia-review` 技能。
