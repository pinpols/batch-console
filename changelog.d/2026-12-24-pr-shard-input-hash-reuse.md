### Changed
- 前端 PR Gate 的 Vitest 4 分片、Typecheck/Build 与 Playwright Reliability 2 分片接入同 PR 跨 commit 输入指纹复用（`scripts/ci/compute-pr-shard-hash.mjs` + `actions/cache/restore|save`）：仅在 `pull_request` 事件且同 PR 同 `base_sha` 精确命中输入闭包哈希时复用已通过的覆盖率与报告产物（修单测跳过 Chromium 可靠性回归，修 E2E 跳过 Vitest 与 Build），`main` / `merge_group` / rebase 严格 fail-closed 重跑，并同步更新 `docs/runbook/ci.md`。
