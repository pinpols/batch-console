# 工程与 CI 治理声明目录

本目录存放前端机器可读的 CI 与工程治理声明文件：

- [`ci-gate-coverage-matrix.json`](ci-gate-coverage-matrix.json)：前端 PR Gate 与 Full CI Gate 覆盖映射矩阵、Ruleset 必需检查名称与关键业务回归清单，由 `npm run check:ci-parity`（`scripts/check-ci-gate-parity.mjs`）自动校验。
