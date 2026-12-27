## 2026-12-27

- **移动端 M03 双仓契约闭环**：同步配对后端 OpenAPI 新增列表投影字段（`ConsoleJobInstanceResponse.totalPartitions` / `completedPartitions` 与 `ConsoleFileRecordResponse.fileSizeBytes` / `failureReason`）；`MJobInstances.vue` 改用权威分区数展示实时进度百分比与「已完成 X/Y 分区」计数，并优先解析后端 `TaskOutcomeSummaryBuilder` 真实摘要字段 `lastErrorMessage` / `lastErrorCode`；`MFileList.vue` 恢复文件大小（与到达时间合并单行）及失败文件前置失败原因展示，补齐针对性单测并闭环评审项 M03。
