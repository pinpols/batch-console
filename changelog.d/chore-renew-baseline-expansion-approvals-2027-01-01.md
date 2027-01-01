### Changed

- 清理已降至阈值以内的 3 个前端页面 UI 复杂度基线（`AiComposer.vue`、`Login.vue`、`SystemStatusPage.vue`），收紧 `AiAssistantLauncher.vue`（`1984/1680 -> 1678`）与 `AiChat.vue`（`1936 -> 1854`）的存量行数基线，并将剩余 4 条有效审批记录的 `reviewBy` 续期至 `2027-03-31`，解除 2027-01-01 跨年后的 `FE_BASELINE_EXPANSION` 门禁阻断。
