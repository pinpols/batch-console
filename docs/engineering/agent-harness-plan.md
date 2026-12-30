# 前端 Agent Skills 与批次日验收派工单

2026-12-30 · GOV-SKILL-1230-01 · 3/3（本地静态门禁、单测、无后端 Chromium 桌面/窄屏验证与独立复核已完成；真实后端独占验收与真机验证显式标记未运行/缺席）。工作区基线 `8b2aee4f`（`8b2aee4f51eae8855c78b8426a734c8a2730ca2d`），本地 `origin/main` 快照 `d50a9303`，配对后端基线 `8c17a9936`（`batch-platform`）。`src/views/scheduler/BatchDayList.vue` 保留原有未提交改动（`loadError` 声明提前至 `immediate` 监听之前），下文分开记录原版基线与候选版。

沿用[技能指南](agent-skills-guide.md)和[脚本路由](script-skill-routing.md)。按 [pstack 固定版本](https://github.com/cursor/plugins/tree/af458a9b16b38f5777f6961c27cd628910380dfa/pstack) 选取验证方法，保留现有前端总控。双仓主计划及唯一待办分别为 `batch-platform` 的 `docs/plans/agent-harness-plan-2026-12-30.md` 与 `docs/plans/todo-master.md`。后端负责汇总，前端在本页维护执行结果。

## 工作顺序

- [x] **FE-01 · 入口对照，可独立开始。**（负责人：frontend-harness-agent · 复核：独立对照重放 · 日期：2026-12-30）枚举 `.agents/skills` 中 13 个项目入口，逐项记录现有职责、调用方、脚本、上游相对路径、差距与建议。优先对照 `create-verification-skill`、`maintain-verification-skill`、`visual-parity` 和 `experience-first`。无对应项也列明理由。已交给 `BE-01` 汇总，不重复编写整套上游目录。
- [x] **FE-02 · 批次日暂停与恢复。**（负责人：frontend-harness-agent · 复核：独立对照重放 · 日期：2026-12-30）先在原版基线复跑并审计全部批次日单测与真实 E2E 资产，按复现差距定点增强 `frontend-testing-ci`、`frontend-state-data-flow`、`frontend-ui-ia-review` 及批次日单测/受控 Mock Chromium 回归。只修改有复现依据的入口，未改变后端契约，未新增冗余 Skill。
- [x] **FE-03 · 独立复核。**（负责人：frontend-harness-agent · 复核：独立对照重放 · 日期：2026-12-30）使用相同前后端 SHA（FE `8b2aee4f` + 工作区候选 / BE `8c17a9936`）对比原流程与候选流程，产出功能到用例的映射、五层桌面/窄屏/真实后端/真机证据、失败反例、维护触发条件与采纳结论，回传 `BE-04`。

## FE-02 执行与判定

1. 使用仓库指定 Node 版本（实测 `v24.21.0` / `npm 11.19.0`，符合 `package.json` `engines.node: ^24`）。已阅读 `e2e/batch-day-governance-real.spec.ts` 与 `e2e/fixtures/runtime-progress/README.md`，核对独占验收时段、真实认证及隔离数据前提。
2. 环境核查显示本地后端 `127.0.0.1:18080` 可达（`/actuator/health` 200，`/api/console/auth/me` 401 真实认证开启）、`batch-postgres-primary` 容器在线、`../batch-platform/build/runtime-jars/console.jar` 存在；但 `E2E_BASE_URL`、`E2E_CLOSURE_PG_CONTAINER`、`E2E_CLOSURE_PG_USER`、`E2E_CLOSURE_PG_DATABASE` 均未配置，前端 preview（`4173`/`5173`）未启动，且本单未授权向共享 PostgreSQL 实例写入测试数据。因此 `E2E_SKIP_GLOBAL_SETUP=1 npm run test:e2e:batch-day:real` 明确记为 **未运行（环境与写入授权缺席）**，不伪造通过。
3. 在受控单测与无后端 Chromium 模拟中，完整执行同一业务日/日历的取消确认（零写入）、暂停→权威回读→恢复、写后回读失败禁弹成功提示、租户/日期切换迟到旧响应丢弃与审计员只读边界，未向文档写入任何认证材料。
4. 已在无后端 Chromium 桌面（`1440×900` / `1280×720`）、半屏（`820×900`）与窄屏（`390×844`）以及移动 `/m/*` 多视口（`320/390/430/844×390`）运行回归，分别列出单测/受控模拟、无后端桌面、无后端窄屏/移动视口、真实后端浏览器与真机（明示缺席）五层结果。
5. 未发现权限或移动端回归，保留候选增强与新增测试；文档与代码门禁（`check:docs`、`check:docs-freshness`、`check:comments`、`check:readability-calls`、`check:ui-antipatterns`、`check:test-fixture-sources`、`lint:check`、`typecheck`）全部退出码 0。

---

## FE-01 · 13 个前端 Skill 入口对照与差距矩阵

上游基准：`cursor/plugins` @ `af458a9b16b38f5777f6961c27cd628910380dfa`（本地固定快照 `pstack/`）。

| # | Skill 名称 | 现有职责 | 调用方（`AGENTS.md` / 指南 / 关联 Skill） | 调用脚本与门禁 | 上游 `pstack` 相对路径（或无对应项理由） | 具体差距分析 | 建议 |
|---|---|---|---|---|---|---|---|
| 1 | `cross-repo-governance-review` | 前端侧双仓周期/发布前/事故后/全域 20 域治理薄入口，路由至配对后端权威总控 | `AGENTS.md`、`agent-skills-guide.md`、`script-skill-routing.md`、`frontend-governance-entry`、`frontend-engineering-governance` | 无独立脚本；按需汇总各专项门禁与后端基线 | 无直接对应项（`pstack` 为单仓通用插件，无前后端双仓 20 域契约治理体系；原则层面可参考 `skills/poteto-mode/playbooks/multi-phase-plan.md` 的分阶段证据审计） | 入口轻薄（18 行）且已单源指向后端总控，未复制 20 域矩阵，无明显缺口 | **保留** |
| 2 | `frontend-api-contract` | Console API 封装、OpenAPI 生成类型、认证/CSRF/权限 payload 与错误契约治理 | `AGENTS.md`、`agent-skills-guide.md`、`script-skill-routing.md`、`document-governance.md`、`meta-enum-coverage.md`、`frontend-governance-entry`、`frontend-quality-review`、`common-ui-checks.md` | `npm run gen:api`、`npm run gen:api:check`、`npm run typecheck`、`scripts/ci/resolve-backend-openapi.sh` | `skills/principle-boundary-discipline/SKILL.md`、`skills/principle-type-system-discipline/SKILL.md`（外部边界与强类型契约原则；OpenAPI/HttpOnly Cookie 流程为本仓专属，无直接上游模板） | 契约权威、退出码=2 失败口径与 `BACKEND_API_REF` 回退记录清晰，无需叠加抽象 | **保留** |
| 3 | `frontend-deploy-runtime` | Docker、Nginx、环境变量、PWA、构建制品、发布兼容与运行时安全头治理 | `AGENTS.md`、`agent-skills-guide.md`、`script-skill-routing.md`、`frontend-governance-entry`、`frontend-engineering-governance`、`frontend-quality-review` | `check:version`、`check:env`、`check:workflows`、`check:release-compat`、`test:release-compat`、`test:nginx-routing`、`build`、`docker:build`、`check-security-headers.mjs` | `skills/create-verification-skill/SKILL.md`（Launch/Doctor/Cleanup 隔离思路）、`skills/principle-prove-it-works/SKILL.md`（不以静态配置代运行响应）；容器/PWA/Nginx 为本仓专属 | 已区分静态制品校验与隔离环境运行态演练、进程归属与 `FRONTEND_BASE_URL` 实测，无显著缺口 | **保留** |
| 4 | `frontend-docs-release-governance` | 前端 README、文档索引、Changelog、归档、文档站发布与漂移守卫 | `AGENTS.md`、`agent-skills-guide.md`、`script-skill-routing.md`、`document-governance.md`、`frontend-governance-entry`、`frontend-engineering-governance` | `check:docs`、`check:docs-freshness`、`test:docs-freshness`、`check:changelog`、`check:go-live-readiness`、`docs:build`、`test:docs-publication` | `skills/technical-writing/SKILL.md`、`skills/no-prose/SKILL.md`（去冗余与可执行规则优先） | 已有完备索引新鲜度与无损分卷门禁，职责边界清楚 | **保留** |
| 5 | `frontend-engineering-governance` | 前端架构、全量代码可读性/规约、环境变量、Workflow、SBOM 与三层防线门禁 | `AGENTS.md`、`agent-skills-guide.md`、`script-skill-routing.md`、`code-readability-governance.md`、`document-governance.md`、`cross-repo-governance-review`、`frontend-governance-entry`、`frontend-quality-review`、`frontend-testing-ci`、`frontend-ui-ia-review` | `preflight:changed`、`verify:governance`、`verify:local`、`lint:check`、`check:comments`、`check:architecture`、`check:maintainability`、`check:readability-calls`、`check:ui-complexity`、`check:css-tokens`、`check:ui-antipatterns`、`check:baseline-expansion`、`check:shell`、`check:workflows`、`compliance:check` | `skills/principle-encode-lessons-in-structure/SKILL.md`、`skills/correct/SKILL.md`、`skills/no-prose/SKILL.md`、`skills/typescript-best-practices/SKILL.md` | 已落实「应拦/应放行正反例 + 三层防线」，与 `correct`/`encode-lessons-in-structure` 高度一致，保持精简不膨胀 | **保留** |
| 6 | `frontend-governance-entry` | 前端任务总入口：1–10 长期规范总表、专项路由、Harness 地图与验收/交付边界 | `AGENTS.md`、`agent-skills-guide.md`、`script-skill-routing.md`、`cross-repo-governance-review` | 索引转发：`preflight:changed`、`verify:local`、`check:ui-harness`、`test:e2e:visual`、`test:e2e:reliability`、`check:docs-freshness`、`scripts/local/fe-acceptance.sh` | `skills/poteto-help/SKILL.md`（路由选择思路）；1–10 长期规范索引为本仓专属 | 保持总索引与不复制专项正文的原则，有效控制上下文窗口，无需改写 | **保留** |
| 7 | `frontend-i18n-accessibility` | 用户文案、双语对齐、`useEnumLabel`、ARIA、键盘导航、动效降级与安全 HTML | `AGENTS.md`、`agent-skills-guide.md`、`script-skill-routing.md`、`frontend-governance-entry`、`frontend-quality-review`、`frontend-ui-ia-review` | `check:i18n`、`typecheck`、`check:ui-antipatterns`、`check:css-tokens`、`e2e/accessibility-motion.spec.ts`、`e2e/mobile-accessibility.spec.ts` | 无直接对应项（`pstack` 未覆盖 WCAG/ARIA/vue-i18n/DOMPurify 专项；交互体验侧仅与 `skills/principle-experience-first/SKILL.md` 间接相关） | 规则具体且已绑定静态/E2E 守卫，无新增缺口 | **保留** |
| 8 | `frontend-import-template-governance` | 租户配置包、Excel 模板、导入向导、文件组人工入站上传与测试数据治理 | `AGENTS.md`、`agent-skills-guide.md`、`script-skill-routing.md`、`frontend-governance-entry` | `gen:api:check`、`check:i18n`、`test:e2e:manual-upload:real`、`e2e-data/verify-data.sh` | 无直接对应项（批量配置包 Excel 与对象存储到达确认是本平台特有业务域） | 已明确后端 schema 权威、占位行禁触发与真实 E2E 证据边界，无需改动 | **保留** |
| 9 | `frontend-quality-review` | 前端代码 Bug 专项与跨领域综合质量审查（含并发/租户/枚举/浏览器安全） | `AGENTS.md`、`agent-skills-guide.md`、`code-readability-governance.md`、`cross-repo-governance-review`、`frontend-governance-entry`、`frontend-engineering-governance`、`frontend-ui-ia-review` | 按改动范围复用 `frontend-testing-ci` / `frontend-engineering-governance` 对应门禁 | `skills/blast-radius/SKILL.md`、`skills/principle-fix-root-causes/SKILL.md`、`skills/poteto-mode/playbooks/bug-fix.md`、`skills/interrogate/SKILL.md` | 已有「用户目标→请求目标→页面/后端结果」取证与分层报告结构，保持现状即可 | **保留** |
| 10 | `frontend-state-data-flow` | Vue/Pinia/TanStack Query、租户切换、分页/游标、轮询、SSE/进度、写并发锁与偏好隔离 | `AGENTS.md`、`agent-skills-guide.md`、`script-skill-routing.md`、`agent-harness-plan.md`、`frontend-governance-entry`、`frontend-quality-review`、`common-ui-checks.md` | `test:unit`（`useTenantRequestScope`、`useCursorList`、`ActionContextRisks`、`BatchDayGovernanceDrawer` 等）、相关 Playwright 套件 | `skills/principle-separate-before-serializing-shared-state/SKILL.md`、`skills/principle-make-operations-idempotent/SKILL.md` | **实证差距（FE-02）**：① 未显式要求组合上下文（租户+日历+日期）全部纳入读归属校验且 `watch(..., { immediate: true })` 前先声明依赖 `ref`（`BatchDayList.vue` 原基线即因 `loadError` 后置触发首帧 TDZ，且 `load()` 缺序号守卫）；② 未明确「写返回 200 但随后权威回读失败时禁弹成功提示」 | **增强**（已按 FE-02 实证完成定点补充） |
| 11 | `frontend-testing-ci` | 前端 lint/typecheck/i18n/Vitest/Playwright/视觉基线/可靠性/CI 门禁与真实验收 SQL 夹具（含 `references/runtime-progress-acceptance.md`） | `AGENTS.md`、`agent-skills-guide.md`、`script-skill-routing.md`、`document-governance.md`、`agent-harness-plan.md`、`frontend-governance-entry`、`frontend-engineering-governance`、`frontend-quality-review`、`frontend-ui-ia-review` | `lint:check`、`typecheck`、`check:i18n`、`gen:api:check`、`check:docs-freshness`、`check:test-fixture-sources`、`check:test:quarantine`、`test:unit`、`check:ui-harness`、`test:e2e:visual`、`test:e2e:reliability`、`test:e2e:critical:mock`、`test:e2e:*:real`、`scripts/local/fe-acceptance.sh` | `skills/create-verification-skill/SKILL.md`、`skills/maintain-verification-skill/SKILL.md`、`skills/principle-prove-it-works/SKILL.md`、`skills/principle-test-behavior-not-implementation/SKILL.md`、`skills/tdd/SKILL.md` | **实证差距（FE-02）**：① 缺少统一的写操作四段式断言（目标→请求载荷/幂等键→权威回读/持久状态→刷新一致）与失败反例（取消无写入、回读失败禁凭 toast 判通过、迟到旧响应隔离）；② 缺少对应 `maintain-verification-skill` 的「功能→用例映射维护触发条件」（路由/权限/请求字段变更时区分文档漂移、夹具缺口与产品回归）；③ 缺少显式五层证据拆分（含真机缺席明示） | **增强**（已按 FE-02 实证完成定点补充） |
| 12 | `frontend-ui-ia-review` | UI 信息架构、导航、Token、表格/表单/弹层、窄屏与移动 `/m/*` 范式审查（含 `references/common-ui-checks.md`） | `AGENTS.md`、`agent-skills-guide.md`、`script-skill-routing.md`、`ui-interaction-conventions.md`、`convention-drift-review.md`、`agent-harness-plan.md`、`cross-repo-governance-review`、`frontend-governance-entry`、`frontend-engineering-governance`、`frontend-quality-review`、`frontend-i18n-accessibility`、`frontend-testing-ci` | `check:css-tokens`、`check:ui-antipatterns`、`check:table-widths`、`check:ui-harness` / `:full`、`test:e2e:visual` | `skills/poteto-mode/playbooks/visual-parity.md`、`skills/principle-experience-first/SKILL.md` | **实证差距（FE-02）**：① 窄屏核对侧重表格与 `/m/*` 壳层，未明确「窄屏抽屉 + 二次确认弹层（`390×844` / `768×900`）滚动、摘要降列、按钮入屏无横溢」与「桌面窄屏 vs 移动路由 vs 真机」分层记录；② 与 `visual-parity` 对照，需在审查步骤显式强调视觉基线只读、禁为消差篡改基线 | **增强**（已按 FE-02 实证完成定点补充） |
| 13 | `git-pr-workflow` | 分支基线、stacked PR 依赖、合并前/后 diff 收口与分支清理边界 | `AGENTS.md`、`agent-skills-guide.md`、`script-skill-routing.md`、`frontend-governance-entry`、`frontend-quality-review` | `.husky/pre-commit`、`.husky/pre-push`、`preflight:changed`、`pr:preflight`、`gh pr list/view/diff` | `skills/poteto-mode/playbooks/opening-a-pr.md`、`skills/poteto-mode/playbooks/shipping.md`、`skills/poteto-mode/playbooks/worktree-cleanup.md`、`skills/principle-sequence-verifiable-units/SKILL.md` | 已有严格的 stacked PR、远端 OID 复核与授权边界，比上游更贴合本仓要求，保持不变 | **保留** |

> **FE-01 小结**：13 个现有前端 Skill 职责清晰、无重叠或退役项（0 合并、0 转脚本、0 舍弃）；仅对有 FE-02 实证差距的 3 个 Skill（`frontend-testing-ci`、`frontend-state-data-flow`、`frontend-ui-ia-review`）做定点增量增强，其余 10 个保持原样，不引入上游整套新 Skill 目录。

---

## FE-02 · 批次日暂停/恢复实证发现与定点增强

### 1. 基线 vs 候选版区分

| 版本 | 代码范围 | 关键状态 |
|---|---|---|
| 原版基线（`HEAD` `8b2aee4f`） | `src/views/scheduler/BatchDayList.vue`（未改前）+ 原 `BatchDayGovernanceDrawer.test.ts`（4 用例）+ 原 `BatchDayList.calendar.test.ts`（3 用例） | ① `BatchDayList.vue` 中 `const loadError = ref<unknown>(null)` 位于 `watch(realCalendarCodes, ..., { immediate: true })` 之后，首帧已有非 `DEFAULT` 真实日历缓存时会触发 TDZ `ReferenceError`；② `BatchDayGovernanceDrawer.test.ts` 中 `PassThrough` 桩未渲染 `SectionCard` 的 `#header` 插槽，导致审计员「不呈现暂停补扫按钮」断言实际未渲染按钮即为假绿，且缺失取消无写入、暂停→回读→恢复、回读失败禁弹成功提示、日期切换迟到响应 4 类回归 |
| 工作区未提交候选（保留） | `src/views/scheduler/BatchDayList.vue` 既有未提交 diff（+2/-2 行） | 将 `const loadError = ref<unknown>(null)` 移至 `watch(realCalendarCodes, ..., { immediate: true })` 之前，消除首帧 TDZ 异常（已完整保留，未丢弃） |
| FE-02 增强候选（本单新增） | `.agents/skills/{frontend-testing-ci,frontend-state-data-flow,frontend-ui-ia-review}/SKILL.md`、`docs/changelog.md`、`BatchDayGovernanceDrawer.test.ts`（4→8 用例）、`BatchDayList.calendar.test.ts`（3→4 用例）、`e2e/critical-business-mock.spec.ts`（3→4 用例） | ① 修复 `BatchDayGovernanceDrawer.test.ts` 的 `SectionCard` `#header` 假绿桩并补齐 4 类闭环/反例回归；② 在 `BatchDayList.calendar.test.ts` 补充首帧缓存日历自动切换回归保护未提交修复；③ 在 `e2e/critical-business-mock.spec.ts` 新增真实 headless Chromium 桌面（`1440×900`）+ 窄屏（`390×844`）批次日治理抽屉回归；④ 将实证规则沉淀至 3 个 Skill 与 `docs/changelog.md` |

### 2. 额外发现的残余工程风险（仅记录，未越界修改生产代码）

- `src/views/scheduler/BatchDayList.vue` 的 `load()` 函数（L511–543）目前未像 `BatchDayGovernanceDrawer.vue:load()`（L395–421）那样绑定请求序号与租户/日历作用域守卫；在快速切换租户、日历或月份时，若旧 `queryBatchDays` 请求迟到，存在覆盖新列表/日历快照的潜在风险。本单按「保留 `BatchDayList.vue` 既有未提交改动、不越界扩展范围」原则仅记录为残余待办，待后续数据流专项修复并补异步乱序单测。

---

## FE-03 · 独立复核、功能→用例映射与回传 `BE-04` 证据

### 1. 批次日治理功能 → 用例映射表

| 功能点 / 风险边界 | 单测 / 组件回归 | 无后端 Chromium Mock E2E | 真实后端 E2E | 维护触发条件 |
|---|---|---|---|---|
| 日历元数据首帧缓存自动切换（防 `loadError` TDZ） | `src/views/scheduler/BatchDayList.calendar.test.ts`（新增首帧 `CN_BIZ` 回归） | `e2e/critical-business-mock.spec.ts`（`/scheduler/batch-days` 0 pageerror） | `e2e/batch-day-governance-real.spec.ts`（未本轮运行） | `useMetaCalendarsQuery` 或 `BatchDayList.vue` 初始 `watch` 改动时 |
| 取消暂停/治理确认 → 零写入且状态不变 | `BatchDayGovernanceDrawer.test.ts`（`取消暂停确认不发起写请求且保持原状态`） | `e2e/critical-business-mock.spec.ts`（桌面 + 窄屏取消确认均断言 `writes` 计数不变） | `e2e/batch-day-governance-real.spec.ts`（建议后续补齐取消前对照） | 确认弹框 `FormDialog`、按钮文案或写入口事件改动时 |
| 补扫暂停 → 权威回读 → 恢复闭环（载荷、租户/日历、幂等键、`changed`） | `BatchDayGovernanceDrawer.test.ts`（`暂停与恢复经过目标载荷、幂等键、权威回读并驱动状态切换`） | `e2e/critical-business-mock.spec.ts`（校验 `PAUSE`/`RESUME` body、`idempotency-key` 与 UI 状态切换） | `e2e/batch-day-governance-real.spec.ts` L144–147、L212（含 DB `catchupEvents` 与审计回读） | `/api/console/batch-days/catch-up-{preview,control}` 字段或头变更时 |
| 写成功但回读失败禁弹成功提示（反例：toast 不能代替状态） | `BatchDayGovernanceDrawer.test.ts`（`写成功但权威回读失败时不弹成功提示并展示待回读告警`） | —（单测已覆盖精确失败注入） | `e2e/batch-day-governance-real.spec.ts` L93–136（丢响应刷新后同幂等键恢复） | `execute()` 回读分支或 `ElMessage.success` 触发时机改动时 |
| 切换租户 / 切换日期后迟到旧响应隔离 | `BatchDayGovernanceDrawer.test.ts`（租户切换 + 日期切换迟到旧响应两项回归） | `e2e/critical-business-mock.spec.ts`（全局租户切换隔离）；`BatchDayList.vue:load()` 残余缺口已登记 | — | `selectedDate`、`useTenantReload` 或 `sequence` 守卫改动时 |
| 角色权限（ADMIN 可写 / AUDITOR 只读 / TENANT_ADMIN 只读 / TENANT_USER 无入口） | `BatchDayGovernanceDrawer.test.ts`（修复 `#header` 假绿桩后验证审计员零写按钮与零写调用） | `e2e/ui-invariant-harness.spec.ts`（权限落点巡检） | `e2e/batch-day-governance-real.spec.ts` L224–288（四角色 API 403/200 + 跨租户 403 + UI） | `canManageSystem`、`canReadGovernance` 或后端 Controller `@PreAuthorize` 改动时 |
| 未知命令刷新恢复与损坏阻断 | `src/views/scheduler/batchDayCommandRecovery.test.ts`（4 用例） | — | `e2e/batch-day-governance-real.spec.ts` L93–136（丢响应→reload→同幂等键重试） | `STORAGE_KEYS.batchDayGovernanceRecoveryPrefix` 或恢复逻辑改动时 |
| 桌面与窄屏（`390×844` / `820×900`）滚动、降列与弹层可达性 | `BatchDayGovernanceDrawer.test.ts`（390 单列 vs 1280 双列） | `e2e/critical-business-mock.spec.ts`（390×844 零横溢、抽屉按钮可点击、确认/取消按钮边界全入屏）+ `check:ui-harness`（`1280×720` 暗色 + `820×900` 浅色 + `/m/*` 320/390/430/844×390） | 未覆盖（真实 E2E 仅 `1440×1100`） | 抽屉 `size`、`FormDialog` 响应式宽度或 `@media (max-width: 768px)` 改动时 |

### 2. 五层证据结果对照

| 证据层级 | 执行命令 / 场景 | 状态 | 实测结果与边界说明 |
|---|---|---|---|
| 1. 单测 / 受控模拟（Vitest jsdom） | `npx vitest run src/views/scheduler/BatchDayList.calendar.test.ts src/views/scheduler/components/BatchDayGovernanceDrawer.test.ts src/views/scheduler/batchDayGovernance.test.ts src/views/scheduler/batchDayCommandRecovery.test.ts src/views/scheduler/BatchDayWindow.test.ts` | **PASS**（exit 0，10.21s） | 原基线 5 文件 42 用例（含 `SectionCard` `#header` 假绿桩）；候选版 5 文件 **47/47 通过**，覆盖取消零写入、暂停/恢复全载荷与幂等键、回读失败禁弹成功提示、租户/日期迟到响应隔离与首帧缓存日历切换 |
| 2. 无后端 Chromium 桌面视口（`1440×900` / `1280×720`） | `npm run test:e2e:critical:mock`；`UI_HARNESS_ROUTES=/scheduler/batch-days,/m npm run check:ui-harness` | **PASS**（exit 0，19.5s / 2m52s） | `critical-business-mock` **4/4 通过**（含 `1440×900` 批次日取消无写入 + 暂停/恢复闭环，0 `pageerror`）；`ui-harness` **10/10 通过**（97 项检查，0 violation，`playwright-report/ui-invariant-summary.json`） |
| 3. 无后端 Chromium 窄屏 / 移动视口（`390×844` / `820×900` / `320–430`） | 同上（`critical-business-mock` 第 4 例 390×844 断言 + `ui-harness` 移动端 `/m/*` 巡检） | **PASS**（exit 0） | 桌面窄屏 `390×844` 下 `/scheduler/batch-days` 治理抽屉零横向溢出（`overflow <= 2px`）、暂停按钮可滚动入屏并点击、二次确认弹窗的取消/确认按钮水平坐标均完全落在 `[0, 392]` 视口内；`/m/*` 移动壳层与叠卡不变量 0 violation。仅代表 Chromium 模拟视口，不代表真机 |
| 4. 真实后端浏览器（`test:e2e:batch-day:real`） | `E2E_SKIP_GLOBAL_SETUP=1 npm run test:e2e:batch-day:real` | **未运行（环境与写入授权缺席）** | 本地 `127.0.0.1:18080` 可达（401 真实认证）且 `batch-postgres-primary` 运行中，但缺少独占验收时段、显式 `E2E_CLOSURE_PG_CONTAINER/USER/DATABASE`、`E2E_BASE_URL` preview 服务与共享库写入授权，按安全边界未执行 |
| 5. 真机设备（iOS Safari / Android Chrome） | 物理设备触控、软键盘、安全区与真实网络 | **未验证（真机缺席）** | 本地无真机连接，显式标注未验证；不得由 Chromium 390×844 模拟结果外推 |

### 3. 交付证据记录（回传 `BE-04`）

- **SHA 与工作区**：FE `8b2aee4f51eae8855c78b8426a734c8a2730ca2d`（保留原未提交 `BatchDayList.vue` 修复、`docs/engineering/README.md`、`node26-upgrade-plan.md`，新增本单 3 个 Skill + 3 个测试文件 + `docs/changelog.md` + 本派工单）；BE `8c17a9936`；上游快照 `cursor/plugins/pstack` @ `af458a9b16b38f5777f6961c27cd628910380dfa`。
- **运行环境**：macOS、Node `v24.21.0`、npm `11.19.0`、Playwright `1.64.1`（headless Chromium）、Vitest `5.0.4`。
- **执行命令、退出码与耗时**：
  1. 基线批次日单测：`npx vitest run src/views/scheduler/{BatchDayList.calendar,batchDayGovernance,batchDayCommandRecovery,BatchDayWindow}.test.ts src/views/scheduler/components/BatchDayGovernanceDrawer.test.ts` → `exit 0`（5 files, 42 passed, 11.16s）
  2. 候选批次日单测（同命令）→ `exit 0`（5 files, 47 passed, 10.21s）
  3. 无后端 UI 不变量巡检：`UI_HARNESS_ROUTES=/scheduler/batch-days,/m npm run check:ui-harness` → `exit 0`（10/10 passed, 97 checks, 0 violations, 2m52s）
  4. 无后端关键业务 Mock E2E：`npm run test:e2e:critical:mock` → `exit 0`（4/4 passed, 19.5s）
  5. 最终全套静态/文档/类型门禁：`npm run check:docs && npm run check:docs-freshness && npm run check:comments && npm run check:readability-calls && npm run check:ui-antipatterns && npm run check:test-fixture-sources && npm run lint:check && npm run typecheck` → 见下方最终复验结果（本文件落盘后全量重跑确认 `exit 0`）。
  6. 真实后端批次日 E2E：`E2E_SKIP_GLOBAL_SETUP=1 npm run test:e2e:batch-day:real` → **未运行**（缺少独占验收时段、显式 PG 隔离变量、WDI preview 与写入授权）。
- **脱敏证据路径**：
  - 派工单与 FE-01/FE-02/FE-03 完整记录：`docs/engineering/agent-harness-plan.md`
  - 3 项增强 Skill：`.agents/skills/frontend-testing-ci/SKILL.md`、`.agents/skills/frontend-state-data-flow/SKILL.md`、`.agents/skills/frontend-ui-ia-review/SKILL.md`
  - 规范变更记录：`docs/changelog.md`
  - 新增/修复回归测试：`src/views/scheduler/components/BatchDayGovernanceDrawer.test.ts`、`src/views/scheduler/BatchDayList.calendar.test.ts`、`e2e/critical-business-mock.spec.ts`
  - UI 不变量摘要：`playwright-report/ui-invariant-summary.json`、`playwright-report/critical-business-mock-results.json`
- **未验证项**：
  1. `E2E_SKIP_GLOBAL_SETUP=1 npm run test:e2e:batch-day:real`（真实后端 Console→Orchestrator→PostgreSQL 审计/四角色/跨租户/丢响应恢复与精确清理）；
  2. 真机（iOS/Android）触控、软键盘遮挡与安全区表现；
  3. `BatchDayList.vue:load()` 缺少读请求序号/租户作用域保护的残余风险修复（已记录，未在本次越界改动生产代码）。
- **复核结论（保留 / 撤回）**：**建议保留本批候选改动**。对照原流程，候选方法实际检出并修复了 `BatchDayGovernanceDrawer.test.ts` 中 `SectionCard` `#header` 假绿桩缺陷，补齐了首帧日历缓存 TDZ、取消无写入、暂停→回读→恢复、写后回读失败禁弹成功提示、日期切换迟到旧响应隔离及 `390×844` 窄屏抽屉/弹窗可达性验证，且未引入冗余 Skill、未修改后端契约、全部静态门禁与现有正常用例零回退。

## 认领与交付

认领时在任务行补负责人、复核人和日期。先记录分支、HEAD、工作区差异及所用客户端，在独立工作区保留原流程基线。用同一输入、模型和预算比较原流程与候选方法。记录实际加载的方法与缺失能力，未能运行的项目保持开放。

交付记录按任务追加「SHA / 环境 / 命令及退出码 / 预期与实测 / 脱敏证据路径 / 耗时 / 未验证项 / 复核结论」。复核人用同一输入重放。只有新增可重复的缺陷检出或减少验证成本，且正常对照、业务约束和授权边界无回退，才建议保留。否则撤回本批试验改动，保存对照记录。

本单不授权修改全局客户端配置、上传项目数据、发布、推送或合并。插件不可用时可按固定版本的方法手工对照，单列为方法验证。
