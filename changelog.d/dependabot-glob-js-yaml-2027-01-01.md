## 2027-01-01 修复 Dependabot 依赖安全告警（glob / js-yaml）

- 在 `package.json` `overrides` 中将开发传递依赖 `glob` 从 `^14.0.6` 升级至 `^15.0.14`（解析为 `15.0.20`，修复 CVE-2026-162268 / CVE-2026-162270 / CVE-2026-162274 / CVE-2026-162277）并锁定 `js-yaml` 至 `^4.3.3`（解析为 `4.3.3`，修复高危 CVE-2026-162278），同步更新 `package-lock.json`；`npm audit` 归零且 `gen:api:check`、`build:fast`、`size`、`check:release-compat` 与 Vitest 均通过。
