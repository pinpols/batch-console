### Added
- 运维诊断中心（`/ops/diagnostic`）新增两张纯只读诊断卡片子组件：`StalePipelineDiagnosticBody.vue`（滞留 `RUNNING` Pipeline 巡检）与 `StorageRetentionHealthBody.vue`（热表保留水位、归档策略缺口与分区表覆盖只读摘要），同步生成 OpenAPI 类型、`clusterDiagnostic.ts` 客户端、中英双语 i18n 与 `OpsDiagnostic.test.ts` 单测，不影响其他页面与导航结构。

### Changed
- 补齐 5 个活跃文档目录 `README.md`（`architecture`/`backlog`/`compliance`/`deploy`/`reports/acceptance`），同步 `docs/backlog/bulk-user-provisioning.md` 状态与 `docs/README.md` 索引；加固 `scripts/check-docs-freshness.mjs` 与 `scripts/lib/docs-freshness.mjs`（覆盖未跟踪新文档、强制活跃目录具备 `README.md`、禁止常青目录新增带日期文档、强制 `docs/reports/` 前缀日期命名、冻结 `docs/backlog/` 仅保留历史专题细则），补齐 4 项单测回归。
