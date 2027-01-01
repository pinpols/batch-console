# FE CI / CD Runbook

CI 由 3 个核心门禁、兼容/安全检查和发布辅助 workflow 组成。前端不复制后端容量门禁，浏览器性能由 Lighthouse 与真实 staging 验收负责。

前后端定时任务的变更检测原则和统一盘点见 [CI 定时治理](https://github.com/pinpols/batch-platform/blob/main/docs/runbook/ci-schedule-governance.md)。

GitHub Security 告警的分类、修复、误报处理和合并后验证遵循[安全告警治理](./security-alert-governance.md)。CodeQL workflow 成功不等于开放告警已关闭。

夜间镜像门禁按后端 `Daily / 02 sim and strict` 的实际任务结果和目标提交覆盖关系放行，同时兼容历史任务名。范围判断、镜像构建成功均不能替代验证。若出现 `SIM_NOT_EXECUTED`，核对后端任务是否缺失、跳过或改名，并运行 `npm run check:workflows`。

## Workflow 全景

| Workflow                         | 文件                                                      | 触发                                                                    | 角色                                                                                                                                                                                                                                                                                                 | 预估耗时  |
| -------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| `pr-gate`                        | `.github/workflows/pr-gate.yml`                           | PR → main / `merge_group` / push main / 手动                            | PR 必过门禁,fast feedback；纯文档 PR 走轻量路径（workflow 语法、密钥扫描、文档治理与编码/版本检查），代码 PR 在范围探测后先经 `Checks / 00b Fast Lint & Format` 极速校验（零依赖元数据/编码/注释/i18n/Changelog + 变更文件 ESLint/Prettier，几十秒打回 `--no-verify` 脏提交），通过后再启动 Vitest 4 分片单测、TypeCheck+Vite 构建与发布兼容校验、无后端可靠性 2 分片回归（与全量静态治理 `Checks / 01` 并行），最后在 `Gate / PR Lint & Build` 合并覆盖率与任务性能报告并校验阈值 | ~2 min（纯文档 < 2 min）   |
| `frontend-ci`                    | `.github/workflows/frontend-ci.yml`                       | PR/push 命中文档/桥接/依赖路径 / 手动                                   | 前端统一文档站构建（仅文档相关变更触发，避免纯业务代码 PR 空跑）；Node 26 兼容套件仅手动执行；main 分支排队折叠 | 1-2 min（非文档 PR 跳过） |
| `full-ci-gate`                   | `.github/workflows/full-ci-gate.yml`                      | PR → main / `merge_group` / push main / 每周一 02:00 UTC（10:00 北京）/ 手动 | 全量回归；main push / 定时 / 手动采用 4 路并行（静态治理 / Vitest 4 分片 / TypeCheck+Vite 构建 / 可靠性回归 2 分片）并在 `Gate / Full Static & Unit` 汇总，构建产物产出后即并行启动 Lighthouse；main 分支采用排队折叠（不中途取消运行中任务）；Markdown-only PR 保留 required check 但跳过构建和全量审计 | 3-5 min（PR ~1 min） |
| `staging-gate`                   | `.github/workflows/staging-gate.yml`                      | tag `v*` / 手动(可输入 base_url)                                        | 真实环境安全头、Playwright/axe、视觉及跨浏览器路由验收                                                                                                                                                                                                                                               | 20-35 min |
| `prepare-platform-release`       | 配对后端 `.github/workflows/prepare-platform-release.yml` | 后端仓库手动选择 bump 类型                                              | 校验版本并创建双仓 Release PR；不合并/发布，需 GitHub App                                                                                                                                                                                                                                            | ≤15 min   |
| `codeql`                         | `.github/workflows/codeql.yml`                            | PR / main / 每周 / 手动                                                 | JavaScript/TypeScript 静态安全分析                                                                                                                                                                                                                                                                   | 5-10 min  |
| `build-image`                    | `.github/workflows/build-image.yml`                       | main / tag / 每日 19:00 UTC（北京时间 03:00）/ 手动 / reusable workflow | main 构建不可变镜像；定时任务按本次 19:00 UTC 档所属的北京时间前一日检查前后端代码变更，无变更跳过；后端有变更时只接受该日后端 13:31 UTC 档期（含跨 UTC/北京时间午夜的延迟启动）或该北京时间当日的手动重跑，`sim-and-strict` 成功且覆盖目标提交后才构建，更早的成功、失败或未执行都不能放行；验证目标固定到该日结束前的后端主干提交；调度延迟时可采用同档实际成功验证且覆盖该目标的主干提交，需后端验证时的镜像固定到该次实际验证的 SHA；tag 在 staging 通过后晋级同一 digest；供后端 Compose CD 调用时固定前端与后端 docs SHA，并返回 frontend image digest | 10-75 min |
| `Quarterly dependency inventory` | `.github/workflows/quarterly-dependency-review.yml` | 每季度 / 手动 | 只生成 Renovate dry-run 盘点和一张 Issue，不创建 PR | 5-15 min |

Actions 页面使用 `Frontend / ...` 展示工作流用途；本手册中的 `pr-gate` 等名称指工作流文件标识。`label-automerge.yml` 在贴上 `automerge` 标签后直接登记 GitHub 原生 auto-merge，由 Ruleset 托管必需检查并自动 squash merge。Ruleset 必需检查名保持不变。

### 仓库与 PR 治理基线

- **单一 Squash 合入**：仓库与 `main protection` Ruleset 仅允许 `squash` 合并（关闭 `merge` / `rebase`），开启 `delete_branch_on_merge`、`allow_auto_merge` 与 `allow_update_branch`。
- **Review 线程收口**：`main protection` 开启 `required_review_thread_resolution: true`，未解决的 Review 评论阻断合入；`required_approving_review_count` 保持 `0` 避免阻塞日常单人/AI 交付。
- **PR 标题规范（`FE_PR_TITLE`）**：`pr-gate` 通过 `scripts/ci/check-pr-title.mjs` 校验 PR 标题符合 Conventional Commits（`feat/fix/perf/refactor/docs/test/chore/ci/build/style/revert(...)`），确保 Squash 后的主干历史可机读。
- **Changelog 碎片防并发冲突（`FE_CHANGELOG`）**：涉及 `src/`、构建或部署输入的 PR，推荐在 `changelog.d/<slug>.md` 新增独立碎片文件（同时兼容直接改 `CHANGELOG.md`），避免多 PR 争抢 `CHANGELOG.md` 头部；联合发版脚本 `scripts/prepare-platform-release.mjs` 与独立脚本 `scripts/changelog-assemble.mjs --apply` 均会自动汇总并清理碎片。
- **PR 体积与影响域自动打标**：`.github/workflows/pr-labeler.yml`（`scripts/ci/classify-pr-labels.mjs`）自动为 PR 标注 `size/XS..XL`（排除锁文件与生成类型噪音）与 `area/{desktop,mobile,api,e2e,ci,docs}`，有效变更 ≥ 1000 行时在 Step Summary 提醒拆分。
- **多 PR 与跨仓契约冲突预检**：提 PR 前运行 `npm run pr:preflight`（`scripts/local/pr-preflight-sync.mjs`），自动扫描本仓开放 PR 文件重叠（高亮 `api.generated.ts`、`src/locales/**`、`package*.json`、`src/router/**`、`CHANGELOG.md` 等热点文件）以及配对后端 `pinpols/batch-platform` 涉及 OpenAPI/Console API 的开放 PR。
- **本地钩子与 CI 极速静态门禁分层**：本地 `.husky/pre-commit`（`lint-staged` + `preflight:changed`）定位为开发者侧的快速反馈（Fail-Fast），**不作为不可绕过的安全边界**，仓库也不引入易在本地伪造且会打断 rebase/amend 的“本地钩子指纹”。真正的不可绕过合入闸门由服务端 **`Checks / 00b Fast Lint & Format`（极速打回未跑本地钩子的格式/ESLint/标题/编码/i18n/Changelog 问题，避免空耗 7 路重型单测与构建 Runner）+ GitHub Rulesets（`main protection` 强制 Required Checks 通过后方可 Squash 合入）**共同保障。
- **Merge Queue 预留**：`pr-gate.yml` 与 `full-ci-gate.yml` 已接入 `merge_group` 触发器；个人账号仓库受 GitHub 限制暂不支持启用 Ruleset `merge_queue`，未来迁入 GitHub Organization 后可直接一键开启。
- **同 PR 跨 commit 分片输入指纹复用（`scripts/ci/compute-pr-shard-hash.mjs`）**：`pr-gate.yml` 的 `Unit / 01 Vitest (1..4)`、`Build / 01 Typecheck & Vite Build` 与 `Reliability / 01 Perf & Fault (1..2)` 均基于 `git ls-tree` 计算完整输入闭包与 `PR号 + base_sha` 的精确 SHA-256 键（其中 Reliability 排除 `src/**/*.test.*` / `*.spec.*`，仅修单测不重跑 Playwright Chromium；仅修 `e2e/` 不重跑 Vitest 与 Build）。仅在 `pull_request` 事件且精确命中缓存时复用已通过的覆盖率与测试报告，`main` push / `merge_group` / rebase 新基线或依赖变更严格 fail-closed 重跑，下游 `Gate / PR Lint & Build` 照常合并完整覆盖率与阈值校验。

## pr-gate 详情

```mermaid
%%{init: {"flowchart":{"curve":"linear","nodeSpacing":32,"rankSpacing":48},"sequence":{"mirrorActors":false}}}%%
flowchart LR
  CLASSIFY["检出 / 分类改动范围"] --> DOCS{"纯文档 PR?"}
  DOCS -- 是 --> LIGHT["workflow 语法 / 密钥扫描 /<br/>编码与版本 / 文档治理"]
  DOCS -- 否 --> FAST["Checks / 00b<br/>极速元数据 / 变更文件 ESLint & Prettier"]
  DOCS -- 否 --> STATIC["Checks / 01<br/>全量静态 / API 漂移 / 治理 / 审计"]
  FAST --> UNIT["Unit / 01<br/>Vitest 4 分片并行 + 覆盖率"]
  FAST --> BUILD["Build / 01<br/>TypeCheck / Vite 构建 / 兼容 / 体积"]
  FAST --> REL["Reliability / 01<br/>无后端可靠性 2 分片并行 + 缓存"]
  LIGHT --> GATE["Gate / PR Lint & Build<br/>覆盖率合并 / 任务性能报告 / 门禁汇总"]
  FAST --> GATE
  STATIC --> GATE
  UNIT --> GATE
  BUILD --> GATE
  REL --> GATE
```

变更范围判定由 `scripts/ci/classify-pr-scope.sh`（委托 `scripts/ci/classify-pr-scope.mjs`）完成，与 `full-ci-gate` 共用同一脚本，并采用 **fail-closed** 原则（非 PR 事件、空差异或任何未识别路径回退完整门禁）：

- **纯文档 PR（`docs-only`）**：仅改 `*.md`、`*.mdx`、`docs/**`、`.agents/**`、`LICENSE`、`NOTICE`；跳过 `npm ci` 与所有重型分片，仅保留 workflow 语法、gitleaks 密钥扫描、编码/版本对齐与四项文档治理（`check:docs`、`check:docs-freshness`、`check:go-live-readiness`、`check:changelog`）。
- **纯 Workflow PR（`workflow-only`）**：仅改 `.github/workflows/**`；跳过 `npm ci`、Vitest、Build、Reliability、OpenAPI 漂移与 `npm audit`，执行 `actionlint`、`check:workflows`、`check:ci-parity`、`check:env`、workflow 路由/健康/分片单测（`ci-gate-parity` / `automerge-workflow` / `main-health-watchdog` / `classify-pr-scope` / `compute-pr-shard-hash`）、`check:changelog`、密钥扫描与基础卫生。
- **纯静态资源 PR（如 `public/icons/*.png` + `changelog.d/*.md`）**：执行 `Checks / 00b`、`Checks / 01` 与 `Build / 01`（含 `check:release-compat`），跳过 Vitest 4 分片与 Reliability 2 分片（注意 `public/**/*.js` 如 `app-bootstrap.js` 仍归为应用代码走全量）。
- **纯单测 / 纯 i18n PR**：执行 `Checks / 00b`、`Checks / 01`、`Unit / 01` 与 `Build / 01`（`tsconfig.app.json` 覆盖单测类型检查），跳过 Reliability 2 分片、OpenAPI 漂移与 `npm audit`。
- **纯 E2E / Reliability PR**：执行 `Checks / 00b`、`Checks / 01` 与 `Reliability / 01`，跳过 Vitest 与 Build。
- **普通应用代码 PR**：按需跳过 OpenAPI 漂移（仅 `src/api/**`、`src/types/**`、依赖或契约脚本变更触发）与 `npm audit`（仅 `package*.json`/Node 版本变更触发）；`main` 分支的 `full-ci-gate` 始终全量保底。
- **汇总门禁强校验**：`Gate / PR Lint & Build` 按各 `run-*` 标志严格校验对应子 job 状态——应执行却被跳过时直接阻断失败。

静态阶段还包括 architecture（0 反向依赖例外）、env、maintainability（非语言包 1200 行上限与 90% 预警、语言包 4800 行上限）、可读性嵌套调用（`check:readability-calls`，全仓零存量）、UI 复杂度（`check:ui-complexity`）、CSS Token（`check:css-tokens`，全仓零存量含裸 `#hex` 与焦点环）、UI 反模式（`check:ui-antipatterns`，全仓零存量含 `:trigger-keys="[]"`、业务视图 `JSON.parse`、后代 `:deep(.el-card__body)` 清零内边距、硬编码 `height: calc(100d?vh - ...)` 与裸用 TanStack Query `isPending`）、workflow、shell、docs 新鲜度与 SBOM 治理；对应入口为 `check:version`、`lint:check`（`--max-warnings=0`，拦截 `any`/`@ts-ignore`/生产 `!.`/非 API 裸 `axios`/未净化 DOM HTML 写入/`Authorization` 头）、`gen:api:check`、`typecheck`、`check:i18n`。后续阶段使用 `test:unit -- --coverage`、`build:fast`、`size` 和 `npm audit --omit=dev --audit-level=high`。

非文档 PR 在 `build:fast` 后还执行 `npm run check:release-compat`（校验 `version.json`、HTML 入口资源、Service Worker 预缓存、Nginx 缓存策略与可选上一版回滚制品），并安装 Playwright Chromium 在 Reliability 2 分片中并行运行 `npm run test:e2e:reliability`（确定性资源释放/泄漏、SSE 重连单订阅、断网/抖动/超时/乱序/部分失败、脚本与样式失败、任务性能采集与报告）、分片 1 的 L3 关键业务 Mock E2E（`FE_CRITICAL_MOCK_E2E`）以及分片 2 基于生产构建 `dist/` 的代表集 UI 几何/无租户/卡片内边距不变量巡检（`FE_UI_HARNESS`：`UI_HARNESS_USE_PREVIEW=1 npm run check:ui-harness`；本地全站路由用 `npm run check:ui-harness:full`），随后在汇总阶段运行 `npm run report:task-performance`。这些用例使用固定 Mock 与本地 dev/preview，不依赖真实后端；它们不是 staging 真实环境验收，也不替代真机/PWA/隔离环境回滚演练。结果与任务性能事件写入 `build/ci-test-reports/` 并随 PR 测试 artifact 保存。

类型检查覆盖 TS/Vue 应用源码（`tsconfig.app.json`）、Vite 构建配置（`tsconfig.node.json`）以及 CI 执行的 Mock/Reliability/UI Harness/视觉/移动 E2E 套件与公共支撑代码（`tsconfig.e2e.json`）。

并发控制:同 PR `cancel-in-progress: true` 取消过期任务；`main` 分支设为 `false`（GitHub 原生 1 运行 + 1 排队折叠），避免高频合入时快跑完的主干门禁被中途取消。支持 `merge_group` 事件，可直接配合 GitHub Merge Queue 使用。15 min timeout。

业务与规范检查采用失败聚合模式：单项失败会记录稳定错误码并继续执行其余独立检查，
job 末尾一次性列出全部失败并返回非零。checkout、Node 安装、`npm ci` 等后续检查
无法继续的基础环境步骤仍立即失败。本地 `npm run verify:local` 使用相同汇总行为。

### 快速失败与失败汇总边界

| 入口                                                                   | 失败行为                                                                                                                                                    | 继续/停止边界                                                                                                    |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `npm run preflight:changed` / `preflight:changed:all`                  | 通过统一 `run-gate.sh` 运行适用检查，独立失败继续执行并在末尾汇总                                                                                           | 提交前收集诊断；环境/runner 前置错误单独记录并最终失败                                                           |
| PR `pr-gate`、`full-ci-gate` 和手动 `frontend-ci` 的静态/Node 兼容步骤 | `run-gate.sh` 在 `BATCH_GATE_COLLECT=1` 下记录单项结果并继续；`verify-governance.sh` 收集其内部独立门禁；各 job 末尾 `gate_assert_collected` 汇总并非零退出 | 同一 job 的独立 lint、配置、测试、构建等门禁尽量收齐；安装、checkout、运行时等前置步骤失败仍会阻断依赖它们的阶段 |
| `npm run verify:local`                                                 | `scripts/ci.sh` 聚合独立检查并在结尾返回总结果                                                                                                              | 真实依赖/环境准备失败、必须依赖前序产物的步骤失败时，不执行依赖阶段                                              |
| `frontend-ci` 的文档构建、`staging-gate` 的环境预检与浏览器验收        | job/步骤按依赖关系失败即停止                                                                                                                                | 文档站构建或真实环境预检失败时，不继续执行依赖该结果的发布/浏览器验收；不把未执行阶段算通过                      |

门禁判定的拦截与放行示例见下方覆盖矩阵和 [测试事实来源约定](../testing/README.md#91-测试数据与配置来源)。

### 派生产物与人工维护边界

- `package.json` / `package-lock.json` 已暂存且没有同文件未暂存改动时，pre-commit 会自动重建并暂存前端 SBOM 与第三方许可证清单；CI 只读比对，不在机器人账号下回写 PR。
- `src/types/api.generated.ts` 可确定性生成，但权威输入位于配对后端仓库。接口契约变更仍由开发者确认后执行 `npm run gen:api`，避免本地后端分支或远端下载源被静默带入提交。
- Changelog、环境变量 owner/phase、可维护性基线、bundle/Lighthouse 预算、视觉快照和许可证证据覆盖需要语义或风险判断，门禁只负责提示漂移，不自动放宽或改写。日常业务 PR 推荐在 `changelog.d/<slug>.md` 新增独立碎片文件以满足 `FE_CHANGELOG`，避免并行 PR 在 `CHANGELOG.md` 头部冲突；发版前用 `node scripts/changelog-assemble.mjs --apply` 统一汇总。

### Action 版本基线

CI 使用 GitHub 托管的 `ubuntu-26.04`，Action 运行时统一到 Node 24 兼容主版本。禁止使用浮动的 `ubuntu-latest`，避免 GitHub 分阶段迁移镜像时同一分支出现不同系统环境：

`actionlint` 1.7.12 的内置标签表尚未收录 `ubuntu-26.04`，因此 `.github/actionlint.yaml` 临时登记该标签；升级到已原生识别此标签的 actionlint 后应删除兼容项。

- `actions/checkout` v7、`actions/setup-node` v7、`actions/cache` v5
- `actions/upload-artifact` v7、`actions/download-artifact` v8
- `docker/setup-qemu-action` v4、`docker/setup-buildx-action` v4
- `docker/login-action` v4、`docker/metadata-action` v6、`docker/build-push-action` v7
- `actions/create-github-app-token` v3（联合版本准备 workflow 位于配对后端仓库）、`renovatebot/github-action` v46.3.6

前端静态资源与文档在构建机原生架构构建，最终运行镜像仍分别构建 `linux/amd64` 和 `linux/arm64`；这样避免 Node 构建通过 QEMU 模拟目标架构。

上述版本仅用于阅读；workflow 实际引用必须是对应的 40 位 commit SHA。Node 基线由 `.node-version`/`.nvmrc` 固定到精确 patch，Dockerfile 基础镜像固定 tag + digest。

artifact 上传下载升级后，必须手动运行一次 `full-ci-gate`，确认 `static-and-unit` 上传的 `dist` 能在 `lighthouse` job 下载、解压并启动预览；仅通过 workflow 语法检查不算闭环验证。

## frontend-ci 详情(Node 26 兼容 + 文档)

`frontend-ci` 自动构建文档，并保留按需手动运行的 Node 26 兼容套件：

1. **Node 26 兼容构建（仅手动）**:在 Node 26 下跑 `check:version`、`typecheck`、`check:i18n`、`test:unit`、`build`。
2. **统一文档构建**:检出配对后端文档并跑 `npm run docs:build`，先执行 `test:docs-publication` 无损分卷与导航回归，确保前后端共享的 `tools/docs-bridge/frontend` 站点可生成，再执行文档 chunk 与搜索索引预算检查（普通 chunk raw 850 KB / gzip 220 KB；搜索索引 raw 4.5 MB / gzip 1.23 MB）。带日期的后端设计稿、ADR与工程标准仅索引一至三级标题，页面正文仍完整发布；无日期的当前设计、API、产品指南与运维文档保留全文搜索。分卷及主题行为变化另验旧锚点和前后卷／目录导航，方法见[统一文档站](../engineering/unified-documentation-site.md)。

PR 主门禁使用同一 `.node-version`，已覆盖版本检查、fixture 治理、类型检查、国际化、单测和生产构建；手动兼容套件用于独立复验，避免 PR 和 main push 重复执行相同套件。

## full-ci-gate 详情（范围探测 + 并行分片门禁）

每周定时运行是低频 runner、依赖和门禁漂移检查，不是每日重复回归；日常代码变更由 PR 和 main push 覆盖。

PR 进入 workflow 后先执行 `Full checks / change scope`（输出 `docs-only` 与 `docker-relevant`）：
- `Full / 01 Static & Governance`、`Full / 02 Vitest (1/4..4/4)`、`Full / 03 Typecheck & Vite Build`、`Full / 04 Reliability & Perf (1/2..2/2)` 与汇总门禁 `Gate / Full Static & Unit` 在 PR 上跳过（同项静态检查、Vitest 覆盖率、增量覆盖率、生产构建与体积预算已由 `Gate / PR Lint & Build` 执行，required check 以 skipped-success 状态满足分支保护），仅在 `main` push / 每周定时 / 手动触发时 4 路并行执行；定时档在 `Full / 04 Reliability & Perf` 设置 `PERF_SOAK=1`，`Gate / Full Static & Unit` 合并 4 片 Vitest 与 2 片可靠性报告，校验全局/增量阈值并上传 `frontend-performance-evidence-<sha>`（保留 90 天）。
- `Gate / Security Audit` 在所有非纯文档 PR、main push、定时和手动触发中执行，补齐含 devDependencies 的全量 `npm audit`。
- `Full checks / Docker build and Trivy` 在 `main` push / 定时 / 手动触发（`Gate / Full Static & Unit` 通过后）及涉及 Dockerfile、Nginx、依赖或 Vite 构建配置的 PR 中执行；普通业务 UI/TS PR 跳过以缩短等待。
- `Full checks / Lighthouse audit` 在 `main` push / 每周定时 / 手动触发且 `Full / 03 Vite Build & Compat` 产出 `dist` 后立即并行执行（PR 上跳过非阻断性 Lighthouse，避免额外构建等待）。

```mermaid
%%{init: {"flowchart":{"curve":"linear","nodeSpacing":32,"rankSpacing":48},"sequence":{"mirrorActors":false}}}%%
flowchart TB
  EVENT["PR / main push / 每周 / 手动"] --> SCOPE["Full checks / change scope"]
  SCOPE -->|"非 PR 完整检查"| FSTATIC["Full / 01 Static & Governance"]
  SCOPE -->|"非 PR 完整检查"| FUNIT["Full / 02 Vitest (4 分片并行)"]
  SCOPE -->|"非 PR 完整检查"| FBUILD["Full / 03 Typecheck & Vite Build"]
  SCOPE -->|"非 PR 完整检查"| FREL["Full / 04 Reliability & Perf (2 分片)"]
  SCOPE -->|"需要完整检查"| SECURITY["security-audit<br/>全量 npm audit / 报告"]
  FBUILD --> DIST["dist artifact"]
  DIST --> LH["lighthouse<br/>下载产物 / 预览 / 性能预算"]
  FSTATIC --> GATE["Gate / Full Static & Unit<br/>分片合并 / 覆盖率门禁"]
  FUNIT --> GATE
  FBUILD --> GATE
  FREL --> GATE
  GATE --> DOCKER["docker-and-scan<br/>镜像构建 / Trivy"]
```

## staging-gate 详情

后端 `batch-platform` 的 `compose-cd` workflow 复用本 workflow 所在仓库的 `build-image`
workflow 输出 digest；不是通过浮动 tag 推断制品版本。主干 build-image 自身保持既有触发行为。

```mermaid
%%{init: {"flowchart":{"curve":"linear","nodeSpacing":32,"rankSpacing":48},"sequence":{"mirrorActors":false}}}%%
flowchart TB
  EVENT["tag v* / 手动"] --> PRE["precheck<br/>URL / 账号 / 健康 / 安全头 / 版本"]
  PRE --> E2E["e2e-against-staging<br/>全量 Playwright / axe / 跨浏览器"]
  PRE --> LH["lighthouse-against-staging<br/>真实 staging URL / 共享预算"]
  E2E --> REPORT["Playwright 报告"]
```

E2E 使用 `test:e2e:all`（含 `@slow`），并运行 `smoke.spec.ts @cross-browser`，覆盖 Chromium、Firefox、WebKit 与 Pixel 5 配置；环境 URL 和账号来自 staging 配置。

`precheck` 使用 `scripts/check-security-headers.mjs` 对 `/`、`/login` 和 `/healthz` 发起真实 HTTP 请求，验证最终响应的 CSP 基线、安全响应头及 HTTPS HSTS。该检查验证部署后的响应，不替代 Nginx 配置审查或渗透测试。

## 关键决策(锁住,不要再翻案)

1. **真实后端 Playwright e2e 只在 staging-gate 跑**(against 真 staging URL),不在 pr-gate / full-ci-gate 跑
   - 理由:CI 起 BE testcontainers 太脆(需 BE 仓 sibling checkout + docker-compose),业界 Vercel/Netlify 标准做法
   - e2e fail block **release image promotion**,不 block PR merge
   - 接口契约破坏由 `gen:api:check` + BE 仓 pr-gate 兜
   - 例外：`playwright.reliability.config.cjs` 的无后端 Mock 确定性性能/长稳/故障注入回归在 pr-gate 与 full-ci-gate 执行，只用于防前端回归，不代表真实后端业务验收
2. **Trivy 镜像扫只挡 CRITICAL**,HIGH 出 SARIF 报告但不 fail build
   - 理由:HIGH 几乎不可避免有 zero-day 噪音,挡 build 会假死
3. **npm audit 双层**:
   - pr-gate:`--omit=dev --audit-level=high`(只 prod 依赖 + high+critical)
   - full-ci-gate:全量(含 dev),critical 挡 / high warning
   - SBOM 同时覆盖运行与开发依赖；AGPL/GPL/SSPL/BUSL/CPAL/EUPL、Commons Clause、Elastic、PolyForm 直接阻断，未知许可证也阻断，只有精确包版本和可复核证据可以覆盖缺失元数据。
4. **Lighthouse 阈值统一**(`.github/lighthouse-budget.json`):
   - perf ≥ 0.8 / a11y ≥ 0.9 / SEO ≥ 0.8 / best-practices ≥ 0.85
   - CLS ≤ 0.1 / LCP ≤ 2500ms / FCP ≤ 2000ms / TBT ≤ 300ms

## Secrets 配置(GH repo settings → Secrets)

| Secret                 | 用途                                     | 默认 fallback                                                                                  |
| ---------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `BE_OPENAPI_URL`       | 可覆盖 gen:api:check 的后端 OpenAPI 地址 | PR 优先读取同名后端分支；不存在时读取后端 main。设置该变量后始终使用指定地址，获取失败直接失败 |
| `STAGING_URL`          | staging-gate 的 base URL                 | 必填,无 fallback                                                                               |
| `STAGING_E2E_USERNAME` | staging admin 账号                       | 必填                                                                                           |
| `STAGING_E2E_PASSWORD` | staging admin 密码                       | 必填                                                                                           |

## 守护脚本 → workflow 覆盖矩阵

| 守护                                                                 | pr-gate                                 | full-ci-gate                            | staging-gate       | 本地 hook                                                                                                                                                                                                                |
| -------------------------------------------------------------------- | --------------------------------------- | --------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `eslint --max-warnings=0`（含 `any` / `@ts-ignore` / 生产 `!.` / 裸 `axios` / DOM HTML 安全 / 模板字符串存储键 / 全仓含 `src/api/**` 大小写不敏感 `Authorization` 头） | ✅                                      | ✅                                      | —                  | `.husky/pre-commit` `lint-staged` + `preflight:changed`                                                                                                                                                                  |
| `prettier --check`                                                   | (lint 包含)                             | (lint 包含)                             | —                  | `.husky/pre-commit` `lint-staged`                                                                                                                                                                                        |
| 应用、Vite 配置与 CI E2E 套件 typecheck                              | ✅                                      | ✅                                      | —                  | `preflight:changed`（src / CI E2E / tsconfig 变更）；显式使用 `tsconfig.app.json`、`tsconfig.node.json` 与 `tsconfig.e2e.json`                                                                                              |
| 类型检查范围正反例 (`test:typecheck`)                                | ✅ (`verify-governance.sh`)             | ✅ (`verify-governance.sh`)             | —                  | 独立临时项目验证合法源码通过、TS/Vue/Vite/E2E 类型错误分别阻断；结果行使用 `group=testing`                                                                                                                                  |
| `check-i18n-messages.mjs`                                            | ✅                                      | ✅(含 build 里二次)                     | —                  | `preflight:changed`(src / locale 变更)；支持多行 `t(\n  '...')` 静态键检查                                                                                                                                                |
| `check-api-drift.sh`                                                 | ✅                                      | ✅                                      | —                  | `preflight:changed`(api / generated types 变更)                                                                                                                                                                          |
| Vitest 全量                                                          | ✅                                      | ✅                                      | —                  | —                                                                                                                                                                                                                        |
| Vite build                                                           | ✅ (`build:fast`)                       | ✅ (`build` 完整)                       | —                  | —                                                                                                                                                                                                                        |
| `npm audit`                                                          | ✅ prod high+                           | ✅ 全量 critical 拒（JSON/异常 fail-closed） | —                  | —                                                                                                                                                                                                                        |
| `playwright.reliability.config.cjs`（`test:e2e:reliability`）        | ✅ 无后端确定性性能/长稳/故障注入       | ✅ 复跑；定时 `PERF_SOAK=1`             | —                  | —                                                                                                                                                                                                                        |
| `playwright.ui-harness.config.cjs`（`FE_UI_HARNESS` / `check:ui-harness`） | ✅ Reliability 分片 2（`UI_HARNESS_USE_PREVIEW=1` 代表集 + 无租户巡检） | ✅ Full / 04 分片 2 复跑                | —                  | 本地按需 `npm run check:ui-harness` / `check:ui-harness:full`；配置变更纳入 `compute-pr-shard-hash.mjs` 与 `preflight:changed`                                                                                           |
| `check:release-compat` / `test:release-compat`                       | ✅ 制品缓存/版本/预缓存正反例            | ✅ 制品校验与正反例                     | —                  | `preflight:changed`（启动引导、Nginx、Vite 配置、脚本变更后跑正反例）；`verify:local` 构建后校验完整制品                                                                                                                  |
| `test:performance:unit` / `test:task-performance-report`             | ✅ 定向单测与报告正反例（治理门禁）      | ✅ 复跑                                 | —                  | `preflight:changed`（任务性能、采集接线或报告脚本变更）                                                                                                                                                                   |
| Docker build & Nginx 路由回归 (`test:nginx-routing`)                 | —                                       | ✅（`docker-relevant` PR 及全量主干）   | —                  | `npm run test:nginx-routing`                                                                                                                                                                                             |
| Trivy 镜像扫                                                         | —                                       | ✅ CRITICAL 拒                          | —                  | —                                                                                                                                                                                                                        |
| Lighthouse                                                           | —                                       | ✅ against preview                      | ✅ against staging | —                                                                                                                                                                                                                        |
| Playwright e2e                                                       | —                                       | —                                       | ✅ against staging | —                                                                                                                                                                                                                        |
| 架构/环境/文档/SBOM/许可证                                           | ✅                                      | ✅                                      | —                  | 按 staged 变更选择                                                                                                                                                                                                       |
| 调用现场深层嵌套 (`check:readability-calls`)                         | ✅ (`verify-governance.sh`)             | ✅ (`verify-governance.sh`)             | —                  | 默认全仓零存量校验（传 `--base=<ref>` 可切换增量模式）。生产表达式中实参或 return 连续 3 层方法/构造调用阻断；短 fluent 链、回调函数体、测试和生成类型排除                                                             |
| CSS Token 与焦点环 (`check:css-tokens`)                              | ✅ (`verify-governance.sh`)             | ✅ (`verify-governance.sh`)             | —                  | 默认全仓零存量校验：未定义项目 Token、深色 `.pill-tabs` 泄漏、`--el-fill-color-light` 塌陷、非 Token/图表裸 `#hex`、无替代焦点环 `outline: none/0`、悬停滚动条显隐抖动（`hover-scrollbar-color-jitter`）；同步运行 `test:css-tokens` 正反例自测                             |
| UI/交互反模式 (`check:ui-antipatterns`)                              | ✅ (`verify-governance.sh`)             | ✅ (`verify-governance.sh`)             | —                  | 默认全仓零存量校验（覆盖 `.vue`/`.ts`/`.css`）：`show-overflow-tooltip` 内嵌 `CopyableText`、业务裸 `<el-pagination>`、移动端原生 `<select>` / 桌面 DAG 嵌入 / 叠卡漏 `:inert` / 卡片平铺非胶囊 AI 按钮（`mobile-card-inline-ai-btn`）、按钮 Tooltip 漏 `:trigger-keys="[]"`、业务视图原生 `JSON.parse`、私加 `.el-tabs__header` 底边（`custom-tab-header-border`）、`.el-tabs__content` 额外边框/内边距（`tabs-content-extra-chrome`）、`.workspace-card` 收缩高度（`workspace-card-auto-height-shrink`）、查询条自定义下边距（`custom-query-bar-margin-bottom`）、后代 `:deep(.el-card__body)` 清零内边距（`deep-card-body-padding-descendant`）、桌面硬编码固定 `height: calc(100d?vh - ...)`（`hardcoded-viewport-height-calc`）、视图层裸用 TanStack Query `isPending`（`vue-query-raw-is-pending`）、浮层 `#footer` 按钮混用 `size="small"`（`overlay-footer-small-button`）及浮层正文嵌套 `.form-panel`（`overlay-body-form-panel`）；同步运行 `test:ui-antipatterns` 自测 |
| 桌面表格列宽与表头对齐 (`check:table-widths`)                        | ✅ (`verify-governance.sh`)             | ✅ (`verify-governance.sh`)             | —                  | 拦截常见列宽退化（日期/状态/区间/操作/主键/短列 `min-width` 膨胀）并校验 `header-align` 与内容 `align` 对齐一致性 |
| 测试与 locale 事实来源 (`check:test-fixture-sources` / `check:i18n`) | ✅ (`verify-governance.sh` / `FE_I18N`) | ✅ (`verify-governance.sh` / `FE_I18N`) | —                  | 普通 E2E 使用 `defaultLocale`，双语断言只放 i18n 专项；禁止重复持久化键、内联 storage 桩、重复 locale 声明、中英文任选断言和重复平台服务 origin；locale key 双向对齐。结果行使用 `group=testing` 或 `group=localization` |
| Shell 语法 / ShellCheck warning                                      | ✅                                      | ✅                                      | —                  | `npm run check:shell`                                                                                                                                                                                                    |
| Shell 跨平台兼容性 (`check:shell:portability`)                       | ✅                                      | ✅                                      | —                  | `verify-governance.sh`；含 Linux 工具回退、Bash 3.2 语法（`# shell-min-version: 4` 仅豁免 Bash 3.2 规则）与内嵌 `bash -c` / `sh -c` 静态语法检查                                                                           |
| 脚本头、索引与语言白名单 (`check:script:metadata`)                    | ✅                                      | ✅                                      | —                  | `verify-governance.sh`；脚本须登记 `scripts/README.md`，且 `scripts/` 仅允许 `.mjs`/`.sh`/`.d.mts`/数据后缀及存量例外（阻断 `.py`/新增 `.cjs`）；`FE_SCRIPT_TESTS` 自动发现运行全部 `scripts/tests/*.test.mjs`防孤儿单测漏跑 |
| 测试隔离治理 (`check:test:quarantine`)                               | ✅                                      | ✅                                      | —                  | 覆盖 `src`/`e2e`/`scripts/tests`；禁止 `.only`/`fit`/`fdescribe`/`{ only: true }`；无条件跳过（含 `xit`/`xtest`/`xdescribe`/`{ skip: true }`/顶层 `test.skip(true)`）需 issue/owner/expires                             |
| 增量覆盖率 (`FE_DIFF_COVERAGE`)                                      | ✅                                      | ✅（push 按 `--base` 实测；定时/手动显式 SKIP） | —                  | 读取同 job 的 Vitest `coverage-final.json`，核心目录新增未测试文件按 0% 覆盖计入，防 `0/0=100%` 假绿                                                                                                                       |
| 密钥扫描 (gitleaks)                                                  | ✅                                      | ✅                                      | —                  | 固定版本 8.30.1 + SHA-256 校验。Full CI 的 Security audit 使用 `fetch-depth: 0`；`scripts/ci/gitleaks-scan.sh` 在基线或父提交无法解析时失败                                                                              |
| Dockerfile lint (hadolint)                                           | —                                       | ✅                                      | —                  | `hadolint-action` v3.5.0                                                                                                                                                                                                 |
| 容器镜像与 Compose 标签治理 (`check:container` / `test:container`)    | ✅ (`verify-governance.sh`)             | ✅ (`verify-governance.sh`)             | —                  | `preflight:changed`（`Dockerfile`、`docker-compose*.yml`、`build-image.yml` 或脚本变更）；校验运行阶段 OCI `LABEL`、`BUILD_REVISION`/`BUILD_VERSION` 透传与 `io.github.pinpols.batch.*` Compose 标签 |
| flaky 结果治理 (`check:flaky-results`)                               | —                                       | —                                       | ✅ staging         | 读取全量 Playwright 报告与 `scripts/flaky-quarantine.json`                                                                                                                                                               |
| 文档 chunk / 搜索索引预算                                            | 统一文档 job                            | Docker 文档构建                         | —                  | `docs:build` 内置                                                                                                                                                                                                        |
| 文档索引与状态新鲜度 (`check:docs-freshness` / `test:docs-freshness`) | ✅                                      | ✅                                      | —                  | `preflight:changed`(文档或检查脚本变更)；要求工程/报告/审计顶层文档被索引登记，且索引状态描述不得与链接文档的完成状态矛盾 |
| 上线准入文档覆盖                                                     | ✅                                      | ✅                                      | —                  | `preflight:changed`(文档变更)                                                                                                                                                                                            |
| `check-version-alignment.sh`                                         | ✅                                      | ✅                                      | —                  | `preflight:changed`(package 变更)                                                                                                                                                                                        |
| `docs:build`                                                         | 统一文档 job                            | Docker 文档构建                         | —                  | `preflight:changed`(文档桥接、站点配置或构建脚本变更)                                                                                                                                                                    |

PR、Full 和手动 Node 兼容工作流保存 Vitest JSON，并生成包含成功、失败和跳过数的汇总；Staging 保存全量、视觉和跨浏览器三次 Playwright 的独立 JSON 后再汇总，避免后一次运行覆盖先前结果。报告显示未运行或缺失的状态；执行成功却缺少报告会使汇总失败。每行代表一次执行，不对不同 E2E 套件中的重复场景去重。汇总产物分别保存为 `frontend-pr-test-report`、`frontend-full-test-report`、`frontend-compatibility-test-report` 和 `frontend-staging-test-summary`；真实 Staging 验收仍以原测试及发布门禁结果为准。

Shell 脚本统一使用 Bash/sh；`check:shell` 同时做语法与 ShellCheck 检查，`check:shell:portability` 额外覆盖 Linux 工具回退与 macOS Bash 3.2 语法，CI 不再额外安装 zsh。

## 门禁结果格式

CI workflow 和本地聚合门禁统一通过 `scripts/ci/run-gate.sh` /
`scripts/lib/gate-result.sh` 输出最终状态行：

```text
✅ 通过 | code=EXAMPLE | gate=检查名称 | group=quality | mode=enforce | exit_code=0 | action=none
❌ 不通过 | code=EXAMPLE | gate=检查名称 | group=quality | mode=enforce | exit_code=7 | action=fix_and_retry | reason=失败原因
⏭️ 跳过 | code=EXAMPLE | gate=检查名称 | group=quality | mode=conditional | exit_code=0 | action=none | reason=没有相关变更
⚠️ 报告 | code=EXAMPLE | gate=检查名称 | group=quality | mode=report | exit_code=7 | action=review_report
⏭️ 忽略 | code=EXAMPLE | gate=检查名称 | group=quality | mode=ignore | exit_code=0 | action=none | reason=统一控制配置未执行该门禁
```

字段顺序固定为状态、`code`、`gate`、`group`、`mode`、`exit_code`、`action`；补充信息只在末尾追加`reason`。日志和GitHub步骤摘要使用同一条结果，`code`保留各仓既有命名空间，不改required check名称。

| 状态          | 含义与退出规则                                                                             |
| ------------- | ------------------------------------------------------------------------------------------ |
| PASS / 通过   | 命令成功，`exit_code=0`，`action=none`                                                     |
| FAIL / 不通过 | 保留原命令非零退出码，`action=fix_and_retry`；收集模式最后统一非零退出                     |
| SKIP / 跳过   | 条件不满足，`mode=conditional`并给出原因，不作为已执行或已通过                             |
| REPORT / 报告 | 仍执行命令，保留实际非零`exit_code`，`action=review_report`；报告模式本身返回0，不冒充PASS |
| IGNORE / 忽略 | 控制配置要求不执行，`mode=ignore`并给出原因，不冒充PASS                                    |

门禁自测使用独立的控制输入、失败账本和摘要文件；预设负例不进入调用方的真实CI摘要。真实执行器只发布本次实际结果，本地自测通过不等于远端CI已通过。

结果字段始终保持单行：百分号、管道、回车、换行、制表符分别编码为`%25`、`%7C`、`%0D`、`%0A`、`%09`。非法状态、执行器参数缺失及无命令均输出结构化错误并返回2，不能落成空命令PASS。

旧检查器缺少`group`/`mode`的成功状态行去重；旧失败、报告、忽略和跳过以`诊断 |`前缀保留，避免丢掉唯一原因；已合规的嵌套结果、扫描报告、测试进度和构建日志保留。最终门禁状态由执行器给出，不能从外围命令退出0推断所有子检查都执行过。失败汇总逐项复用同一格式，最后输出`GATE_COLLECTION_SUMMARY`、失败数并返回1。

定向自测：`bash scripts/ci/test-gate-result-collection.sh`，复用PR/Full既有自测步骤。安装、checkout等工具原生日志及扫描明细不强行改成门禁状态行。

## 本地按需预检

提交前 `.husky/pre-commit` 会通过统一门禁执行器先后运行 `lint-staged` 和按需预检；两个阶段独立收集结果，末尾统一汇总：

```bash
npm run preflight:changed
```

按需路由只使用 staged 文件，路径以 NUL 分隔读取，因此空格、换行等合法文件名不会被错误拆分。每项检查使用统一状态格式和稳定分组：`hygiene`、`quality`、`localization`、`contracts`、`configuration`、`testing`、`governance`、`docs`、`supply-chain`。可用 `BATCH_GATE_MODE=report` 设置全局报告模式、`BATCH_GATE_GROUP_MODES='quality=report,docs=ignore'` 覆盖分组，或 `BATCH_GATE_MODES='FE_LINT=ignore'` 覆盖单项；优先级为总开关关闭 > 单项 > 分组 > 全局 > 默认 `enforce`。报告模式仍执行检查并汇总实际失败，忽略模式则明确不执行。以上只用于本地 hook，不能用于放宽 CI required checks。

该脚本只读取 staged 文件,按变更范围选择检查:

| 变更范围                                                     | 自动检查                                                                          |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| `src/**/*.{vue,ts,tsx}`                                      | `lint-staged`（`--max-warnings=0`）+ `typecheck` + `check:readability-calls` + `check:i18n`（独立跑 `preflight:changed` 或改动 `eslint.config.js`/`e2e` 时补跑全仓 `lint:check`） |
| 任务性能采集/接线/可靠性用例或报告脚本                        | `test:performance:unit` + `test:task-performance-report` + `check:test-fixture-sources`（涉及共享夹具） |
| 启动引导/`index.html`/`nginx`/`vite.config.ts`/发布兼容脚本   | `test:release-compat`（正反例）；完整构建后由 `verify:local`/CI 执行 `check:release-compat` |
| `src/**/*.{vue,css,ts,tsx}`                                  | `check:ui-complexity` + `check:css-tokens` + `check:ui-antipatterns` + `check:table-widths`（改守卫脚本时补跑对应 `test:*` 与 `table-widths` 自测） |
| `src/locales/**`                                             | `check:i18n`                                                                      |
| `src/api/**` / `src/types/api.generated.ts` / `src/types/**` | `gen:api:check`                                                                   |
| `src/**`                                                     | 架构边界（0 例外，含相对路径解析与动态 `import()` 边界）+ 可维护性限制（1200 / 4800 行上限与 90% 预警） |
| `**/*.{test,spec}.{ts,tsx,js,mjs}`                           | `check:test:quarantine`（阻断 `.only`/`fit`/`{ only: true }` 与无条件跳过）+ `check:test-fixture-sources` |
| `config/*baseline*.json`                                     | `check:baseline-expansion`                                                        |
| `*.sh` / `.husky/*` / `scripts/**`                           | `check:shell` + `check:shell:portability` + `check:script:metadata`               |
| `.env*` / Docker / Compose / workflow                        | 环境变量治理                                                                      |
| `.github/workflows/**` / `ci-gate-coverage-matrix.json`      | workflow 安全检查 + `check:ci-parity`                                             |
| `package.json` / `package-lock.json`                         | 版本对齐 + SBOM / 许可证漂移                                                      |
| `docs/**` / `tools/docs-bridge/**` / `scripts/docs-*` / `scripts/check-docs*` | 文档链接 + 索引与状态新鲜度检查 + 统一文档构建                                     |
| 用户或部署影响文件                                           | Changelog 覆盖检查                                                                |

`preflight:changed` 只读取 staged 文件；`preflight:changed:all` 合并 working tree 与未跟踪文件，不再扫描全部 tracked 文件。UTF-8 与说明性注释检查只接收本次变更路径，不再扫描全仓。普通 `docs/**` 变更只执行链接、路径、索引与状态新鲜度和上线准入检查；文档桥接、站点配置、构建脚本、`lib/docs-publication.mjs` 或其回归测试变化才在本地执行完整 `docs:build`，统一文档 CI 继续对所有文档交付做构建兜底。单测覆盖率、bundle size、audit 可通过 `npm run verify:local` 一次执行；Docker/Trivy、Lighthouse、staging e2e 仍由 CI 分层承担。

## 常见故障 / 排查

| 症状                                                                          | 根因                                    | 修法                                                                   |
| ----------------------------------------------------------------------------- | --------------------------------------- | ---------------------------------------------------------------------- |
| pr-gate `lint:check` `Definition for rule 'es5/no-es6-methods' was not found` | eslint config 没 ignore vitepress cache | `eslint.config.js` ignore 路径检查                                     |
| pr-gate `gen:api:check` 漂移                                                  | BE OpenAPI yaml 改了 FE 没跑 gen:api    | 本地 `npm run gen:api` + commit `src/types/api.generated.ts`           |
| pr-gate `npm audit` 在 CI fail 本地通                                         | npm registry POST 405(代理)             | 本地代理特殊，CI `ubuntu-26.04` 正常                                   |
| full-ci-gate Trivy 报 CRITICAL                                                | base image 漏洞                         | 核对漏洞与修复版本，升级 `Dockerfile` 基础镜像或受影响系统包并重新扫描 |
| full-ci-gate Lighthouse perf < 0.8                                            | 包体增大 / 慢资源                       | 看报告找 LCP / TBT 拖累项,常见:vendor chunk 拆分 / 图片压缩            |
| staging-gate playwright fail                                                  | staging 服务挂 / 选择器漂               | 看 playwright-report artifact 截图 / 录屏                              |

## 耗时基线(2026-05-23 snapshot)

最近一次成功跑的总耗时与 job 分布。指标用于回归告警:任一 wf 超基线 +50% 需排查。

| Workflow                 | 总耗时         | 触发                           | 目标 | 状态              |
| ------------------------ | -------------- | ------------------------------ | ---- | ----------------- |
| pr-gate                  | 1:37           | PR / push                      | ≤6m  | ✅                |
| full-ci-gate             | 3:48           | PR / push main / 每周一 / 手动 | ≤6m  | ✅                |
| prepare-platform-release | 新增，未运行   | 后端手动触发                   | ≤15m | 需配置 GitHub App |
| renovate                 | 1:23           | renovate bot                   | ≤6m  | ✅                |
| staging-gate             | 历史基线已失效 | tag v* / 手动                  | ≤30m | 缺配置时失败      |

### Job 级分布

**pr-gate(单 job)**

- Lint / Typecheck / Unit / Build:1:32

**full-ci-gate(4 job 并行,瓶颈 Lighthouse)**

- Security audit (full) 0:25 / Static checks + Unit 1:21 / Docker build + Trivy 1:25 / **Lighthouse 2:18** ← critical path

**staging-gate(配置完整时)**

- precheck 校验 URL、账号、健康状态与发布版本；配置缺失或版本不匹配会直接失败，不允许跳过发布验收

### staging-gate 发布语义

precheck 读取 `STAGING_URL`、测试账号并校验 `/healthz`。tag 发布还要求 `/version.json.gitSha` 与 tag commit 一致。任一条件不满足即失败；`build-image` 只在该 commit 的 staging run 成功后给既有 `sha-*` 镜像增加版本标签。

### 统一六阶段 CI 门禁体系（风险分级、防漏触发与主干止损）

1. **自动合并与分支保护**：`label-automerge.yml` 使用专用 GitHub App 安装令牌（`vars.AUTOMERGE_APP_CLIENT_ID` + `secrets.AUTOMERGE_APP_PRIVATE_KEY`），避免内置 `GITHUB_TOKEN` 合并产生的 push 跳过 `full-ci-gate.yml`；主干 Ruleset 开启严格最新分支检查（`strict_required_status_checks_policy=true`）。
2. **主干 Full CI 漏触发守护与四态健康止损**：`full-ci-gate.yml` 在 `main` 分支的 `static-and-unit`、`docker-and-scan` 或 `security-audit` 任一失败时，由 `Full checks / main failure stop-loss` 作业在 0 秒窗口内立即撤销指向 `main` 且未带恢复标签的已开启自动合并 PR；`main-health-watchdog.yml` 每 15 分钟（及手动 `workflow_dispatch`）调用 `scripts/ci/check-main-full-gate-health.mjs` 检测超过 5 分钟宽限期仍无 Full CI 记录的非文档提交并幂等补触发，连续红灯超过 30 分钟输出升级告警并兜底撤销普通 PR 自动合并。`label-automerge.yml` 按四态健康（`healthy` / `pending` / `red` / `unknown`）控制自动合并：仅 `healthy` 放行普通 PR；主干 Full CI 处于 `pending`（排队或运行中）时暂停自动合并直至主干验证完成；`red` 时暂停普通 PR 自动合并，仅允许携带 `fix-main` / `hotfix` / `revert` 标签的恢复 PR 经门禁合入；GitHub API 查询异常或健康状态 `unknown` 时采用 fail-closed 策略阻断自动合并。
3. **PR 与 Full Gate 覆盖差异治理**：`docs/governance/ci-gate-coverage-matrix.json` 登记全部 Full Gate 作业的 PR 覆盖策略与 Ruleset 必需检查名，由 `npm run check:ci-parity`（已接入 `verify-governance.sh`）阻断漏登记或静默删改。
4. **前端风险分级、关键 E2E 触发与前后端联合契约**：`scripts/ci/classify-pr-scope.mjs` 输出 `risk-tier`（`L0`–`L3`）与 `run-critical-e2e`；非纯文档/纯 Workflow PR 在命中 `L3` 高风险路径、API/类型契约变更，或关键 E2E 测试及配置自身变更（`e2e/critical-business-mock.spec.ts`、`playwright.critical-mock.config.cjs`）时自动触发关键业务 Mock E2E 检查。`scripts/ci/resolve-backend-openapi.sh` 支持在 PR 描述声明 `Paired-Backend-Ref:` / `Paired-Backend-SHA:` 固定双仓契约，显式配对缺失时 fail-closed 阻断（禁止静默回退 `main`），支撑 `main×PR`、`PR×main`、`PR×PR`、`main×main` 四组兼容性验证。
5. **分片耗时均衡与 Flaky 治理**：`scripts/ci/balance-vitest-shards.mjs` 对照 P95 预算（普通 PR ≤ 5m / 高风险 PR ≤ 8m / Full ≤ 12m）输出 LPT 分片均衡建议；`scripts/check-flaky-results.mjs` 支持 `--max-flaky-rate` 失败率门槛与责任人/到期日校验。

---

## 关联文件

- `.github/workflows/*.yml` — 核心门禁、兼容、安全和发布工作流
- `.github/lighthouse-budget.json` — Lighthouse 阈值
- `package.json` `scripts` — npm 命令源
- `eslint.config.js` — lint ignore 路径(变更目录结构时易漏)
- `playwright.config.cjs` — e2e 配置
- `playwright.reliability.config.cjs` — 无后端确定性性能/长稳/故障注入回归配置
- `scripts/check-release-compatibility.mjs`、`scripts/report-task-performance.mjs` — 发布制品兼容与任务性能报告
- `scripts/check-api-drift.sh` `scripts/check-i18n-messages.mjs` — 校验脚本
- `fe-acceptance` Agent skill — 本地手跑等价验收(对应 BE be-acceptance)
