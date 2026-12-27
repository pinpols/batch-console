## 2026-12-27

- **服务状态与维护设置三屏一屏自适应 + 响应式门禁补强**：
  - `SystemStatusPage.css` 与 `MaintenanceSettings.vue` 收紧垂直节奏并增加 `@media (max-height: 780px)` 紧凑适配，实测 `1920×940` 与 `1440×740` 下主内容区 `dy = 0`（无微弱纵滚）、`docX = 0`（无横滚）。
  - 补强 `scripts/local/verify-responsive-chrome.mjs`，新增 `SINGLE_SCREEN_ROUTES`（`/ops/summary`、`/system/status`、`/system/settings?tab=maintenance`），在 `1920×940` 与 `1440×740` 下统一校验 `.layout-main` 无首屏纵滚溢出，堵住此前仅校验 `1920×940` 且仅检查 `.fit-dashboard-viewport` 导致的门禁漏检。
