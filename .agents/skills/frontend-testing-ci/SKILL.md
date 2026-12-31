---
name: frontend-testing-ci
description: 规划、执行或修复前端 lint、typecheck、i18n、Vitest、Playwright、bundle size、API drift、CI workflow 和 PR/full gate 时使用。
---

# 前端测试与 CI 门禁

## 测试分层

- `npm run lint:check` 以 `--max-warnings=0` 检查代码风格及类型/安全硬门禁（禁 `any`、`@ts-ignore`、`@ts-nocheck`、生产 `!.`、非 `src/api/**` 裸 `axios`、未净化 `innerHTML` 与 `Authorization` 请求头）；`npm run typecheck` 检查类型；`npm run check:i18n` 检查多语言 key；`npm run gen:api:check` 检查 OpenAPI 漂移。
- `npm run preflight:changed` 与 `scripts/verify-governance.sh` 对齐执行全仓零存量门禁（`check:css-tokens`、`check:ui-antipatterns`、`check:readability-calls`、`check:ui-complexity`、`check:architecture`、`check:maintainability`、`check:docs-freshness`），不在提交前漏掉 CI 阻断项。
- 文档索引与状态检查：文档变更同时运行 `npm run check:docs-freshness`（检查工程/报告/审计顶层文档是否被索引登记，以及索引状态是否与链接文档完成状态矛盾）；修改 `scripts/check-docs-freshness.mjs`、`scripts/lib/docs-freshness.mjs` 或其测试时运行 `npm run test:docs-freshness`。
- 1–10 对应 Harness 入口与 Mock/真实环境边界见[测试体系 · 文档新鲜度与 Harness 地图](../../../docs/testing/README.md)；按改动范围选择专项（UI 不变量、视觉基线、可靠性、无障碍动效、组件展示、个性化），不以 Mock 结果代替真实环境验收。
- 测试持久化键和平台服务地址由 `npm run check:test-fixture-sources` 守护，覆盖 Vitest、Playwright 和 storage-state 脚本；场景输入和独立契约预期不机械抽成全局常量。
- `npm run test:unit` 覆盖 util、API、store 和 composable；SFC 测试只在收益明确时使用。`npm run test:performance:unit` 定向覆盖任务性能采集、重试边界、路由分块恢复与组合函数接线。
- Playwright 主要覆盖桌面关键用户路径；移动端默认不写自动化，除非新增独立业务逻辑或修复移动端独有回归。触及移动端逻辑或回归时，运行 `npx vitest run src/layout-mobile/ src/views-mobile/`、`e2e/mobile-accessibility.spec.ts` 与 `e2e/mobile-smoke.spec.ts`；多中心页路由加载用例按页独立断言，避免串行超时。
- `npm run test:e2e` 是排除 `@slow` 的常规套件；`npm run test:e2e:all` 才是包含慢场景的发布验收全量套件；视觉基线单独运行 `npm run test:e2e:visual`；无后端桌面/移动多视口 DOM 几何、卡片内边距/容器裁切、无租户 + `NoTenantBanner` 态、暗黑与 axe 巡检运行 `npm run check:ui-harness`（已接入 `pr-gate` 与 `full-ci-gate` 的 Reliability 分片 2 `FE_UI_HARNESS`，使用 `UI_HARNESS_USE_PREVIEW=1` 基于 `dist/` 执行；全站路由用 `npm run check:ui-harness:full`，定向路由传 `UI_HARNESS_ROUTES=/a,/b`，移动清单见 `src/router/mobileRouteInventory.ts` 与 `e2e/support/mobile-shell-checks.ts`），结果输出至 `playwright-report/ui-invariant-summary.json`（仅代表 Mock 巡检，不替代真实后端联调）。
- `npm run test:e2e:reliability` 使用 `playwright.reliability.config.cjs` 运行无后端确定性的任务性能、长稳/资源释放、网络与资源故障注入回归；`PERF_SOAK=1` 用于定时非阻断长稳轮次。结果与证据写入 `build/ci-test-reports/`（任务性能事件/汇总、reliability JSON、生命周期证据），仅代表 Mock/开发服务证据，不替代真实后端、真机、PWA 或隔离环境回滚演练。`npm run report:task-performance -- --input <事件目录> [--baseline <基线目录>] --out <json> --markdown <md>` 只汇总固定字段，遇到额外业务字段/敏感字段直接失败。
- `npm run build` 是类型、i18n 和 Vite 构建的组合验证，不等于真实后端联调；构建后运行 `npm run check:release-compat` 校验 `dist/version.json`、HTML 入口资源、Service Worker 预缓存、Nginx 缓存策略与可选上一版回滚目标，`npm run test:release-compat`、`npm run test:task-performance-report` 是门禁正反例。
- **视觉基线**：`npm run test:e2e:visual`（`playwright.visual.config.cjs` / `e2e/visual-regression.spec.ts`）固定 Mock 状态覆盖审批操作列三态、审批查询栏、作业进度条、危险确认、手机叠卡折叠/展开与登录入口；固定角色、数据、视口、语言、浅色主题并禁用截图动画。**禁止自动更新基线**：CI/门禁只比较，差异须人工复核并记录原因、影响状态与回退点后才按目标环境定向 `--update-snapshots`，不得删除断言或放宽阈值；少样本/缺样本须显式 `test.skip(true, reason)` 说明，已有样本但入口选择器缺失必须断言失败。独立视觉/无障碍用例显式空 `storageState`（`cookies: [], origins: []`）与 `serviceWorkers: 'block'`，不依赖默认登录存储。
- **测试隔离**：无条件跳过（`test.fixme` / `test.skip()`）须紧邻声明 `// quarantine: issue=... owner=@... expires=YYYY-MM-DD`，过期由 `npm run check:test:quarantine` 失败；隔离项不计为通过。`@release-required` 场景不得用可选跳过掩盖缺失，发布报告对跳过直接失败。

## 写测试

- 行为变更先明确用户可观察结果和关键失败路径，优先写目标测试并在可行时确认其先失败，再实现；纯逻辑用单测，组件状态/交互用适当的组件或浏览器路径，真实后端契约和关键业务流用 Playwright/真实环境。不要把 mock 结果写成真实联调证据；文档、格式和机械变更不强制测试先行。
- Vitest 文件与被测文件同目录，命名 `xxx.test.ts`；`describe` 用被测对象短名，`it` 描述行为，不用 `should` 前缀。挂载含 `defineAsyncComponent` 或动态 `import()` 子模块的页面测试时，须先等待异步模块解析完毕再卸载销毁测试环境，避免 teardown 竞态报错。
- mock 使用 `vi.mock` + `vi.mocked`，每个用例前 `mockReset()`；不要引入 jest/chai/sinon。
- Playwright 要使用稳定选择器和业务结果断言，不依赖脆弱延时或截图偶然一致。
- 普通 E2E 的语言来自 `e2e/test-config.json` 的 `defaultLocale`；用户可见文案优先用 `i18nKey()` / `e2eText()` 按生产 locale key 断言，不写中英文二选一表达式。双语覆盖放在 i18n 专项中；API 契约、枚举 code 和外部兼容值保留独立预期。
- 持久化键、浏览器 storage 桩和平台服务 origin 使用权威来源或共享 helper；不要把环境地址复制到测试里。用 `npm run check:test-fixture-sources` 检查回归。

## CI 处理

- PR gate、full-ci-gate、staging-gate 角色不同；skipped/cancelled/timed_out 不能报告为通过。
- Staging gate 必须连接真实环境并运行 `test:e2e:all`、安全响应头检查及标记的跨浏览器路由冒烟；URL、账号、健康检查或版本证据不足时失败，不降级为成功的空跑。PR/Full Gate 只额外运行不依赖后端的 `test:e2e:reliability`、`check:release-compat` 与任务性能报告，不能把它们计为真实环境验收。
- 失败先读对应 job 日志和真实退出码；不要只因为本地构建通过就认定线上失败是环境问题。
- workflow 或门禁变更要同步 `docs/runbook/ci.md`，并考虑 API drift、i18n、audit、Lighthouse、Docker/Trivy 的触发范围。
- 本地 `preflight:changed` 对选中的增量检查快速失败；PR/Full Gate 通过 `run-gate.sh` 汇总独立检查，`verify-governance.sh` 在聚合模式下记录子门禁失败并继续，末尾统一报告。依赖安装、运行环境和步骤间产物等基础前置失败仍会阻断后续依赖步骤。
- CI 状态行由 `scripts/lib/gate-result.sh` 统一生成，字段顺序为状态、`code`、`gate`、`group`、`mode`、`exit_code`、`action`；locale 门禁归 `localization`，测试事实来源归 `testing`。检查器诊断可保持详细，但最终状态行必须使用该格式。

## 本地入口

- 快速按变更检查使用 `npm run preflight:changed`；跨领域治理细节加载 `frontend-engineering-governance`。
- 不依赖后端的完整检查使用 `npm run verify:local`（含构建后的 `check:release-compat`）。
- 任务性能与可靠性定向检查使用 `npm run test:performance:unit`、`npm run test:e2e:reliability`、`npm run check:release-compat`、`npm run test:release-compat` 与 `npm run test:task-performance-report`。
- 真实业务验收使用 `bash scripts/local/fe-acceptance.sh`；缺少后端或 preview 时不能宣称全流程通过。

## UI与交互审查的验证

按 `frontend-ui-ia-review` 选择受影响页面/共享组件及正常、加载、空、错、提交/权限状态，覆盖实际相关视口、主题与语言。复用已有视觉/交互套件，不为文档或技能调整启动真实环境；视觉/页面实现修改按现行规范执行相应验证。

重构共享壳层、工作区顶栏、引导抽屉或表单控件后，须同步更新 `e2e/support/app.ts` 与受影响 E2E 的稳定语义/ID/role 选择器；多视口回归应覆盖笔记本（`1280×720` / `1366×768`）、标准桌面（`1440×900`）与大屏（`1920×1080` / `2560×1440`）× 明/暗主题的文字裁切、双重纵滚、行宽与分页入屏、半屏（`<= 900px`）顶栏可访问性，以及窄屏（`768px`）下 `role="region" tabindex="0"` 横滚表末列可达性。基于隔离预览与模拟响应的多视口/axe 复检必须明确标注证据边界，不冒充真实后端联调或四角色发布验收。

截图对比固定构建、角色、数据和视口；不盲目更新视觉基线接受退化。布局截图、axe、手工键盘、浏览器console/network及最终业务结果分别报告；组件存在或点击成功不能代替提交/下载/状态推进成功。条件不可用、样本ID无效或用例跳过不能记为该交互通过。

## 报告

报告要列出实际运行命令、结果、未运行项和原因。不要在长期文档固化测试数量；涉及真实用户路径时说明是否连到真实后端或仅使用 mock/fixture。证据层级必须显式分开：**单测/受控模拟**、**无后端 Chromium 桌面视口**、**无后端 Chromium 窄屏/移动视口**、**真实后端浏览器**、**真机**（真机缺席须明示，不得由模拟器或窄屏桌面外推）。

## 写操作闭环断言与功能映射维护

- **四段式写操作断言**：对暂停/恢复、冻结/重开、审批等写操作，断言必须覆盖「目标上下文（租户/日历/对象）→ 请求目标、载荷与幂等键 → 服务端持久状态或权威回读 → 刷新后一致」。仅出现成功 toast、按钮可点击或 HTTP 200 不构成业务通过。
- **失败与防误操作反例**：关键写操作测试必须包含反例——① 取消确认弹框产生零写请求且状态不变；② 写成功但回读失败时保留待回读告警、不得仅凭成功提示过关；③ 切换租户或目标对象后迟到的旧读响应不得覆盖新目标；④ 无权角色既不呈现写入口、直接请求亦被后端拒绝。
- **功能→用例映射维护触发条件**：当页面入口/路由、角色权限矩阵或请求/响应字段发生变化时，须复核对应「功能→单测/Mock E2E/真实 E2E」映射，并区分**文档漂移**（同步映射/说明）、**测试夹具缺口**（补测试或 selector，不放宽断言）与**产品回归**（记录并走修复流程，不在纯维护审查中静默改写产品逻辑）。

## 脚本选择与真实写入边界

- 以 `scripts/run-playwright.mjs` 和 package.json 的当前别名启动浏览器测试；`scripts/test-unit.sh`、`scripts/test-e2e.sh` 是参数包装。`scripts/report-playwright-release.mjs` 对 `@release-required` 的跳过会失败，必跑场景不能折算为通过。
- `e2e/config.cjs` 从 `e2e/test-config.json` 解析地址；staging 需显式 URL 与凭据。`global-setup.cjs` 统一准备租户、账号、密码状态、配置包与 storageState；`global-teardown.cjs` 可按 prefix 删除测试数据。两者含真实写入，认证状态文件不得提交，清理 warn/SKIP 不等于业务通过。
- `scripts/local/fe-acceptance.sh --list` 用于查看真实步骤；`--steps`、`--skip`、`--resume` 的结果只代表所选范围。验收可能刷新依赖、启动 preview 并写测试数据，先确认隔离环境与租户。
- `smoke:endpoints` 的 `--list` 离线，默认 GET 运行只证明路由/状态分类；`AUTH`、条件 404 和缺资源警告不等于授权/业务已验收。`--writes`、真实使用审计和完整 E2E 有写入副作用，按任务授权选择，不能为文档核查自动执行。
- 历史 `e2e-data/archive/` 和 `e2e/archive/` 不属于当前验收入口；数据文件完整性、mock/fixture 和真实业务闭环分别记录。脚本及配置角色见 `docs/engineering/script-skill-routing.md`。

## 当前真实验收 SQL 夹具

- `e2e/fixtures/closure-recovery/sql/` 与 `e2e/fixtures/workflow-bulk/sql/` 是当前真实验收支撑 SQL，由各自 `fixture.ts` 和 `*-real.spec.ts` 调用；它们也要进入脚本覆盖清单，不能因放在测试目录而排除，也不能与 `e2e-data/archive/` 的退役 SQL 混为一类。
- 两套用例均由 `E2E_CLOSURE_RECOVERY_REAL=1` 显式启用，要求 `E2E_SKIP_GLOBAL_SETUP=1`、独占真实验收时段、同版后端与迁移，以及显式 `E2E_CLOSURE_PG_CONTAINER/USER/DATABASE` 和测试凭据。关闭全局准备后由用例负责登录和清理；不能以设置开关代替环境写入或故障注入授权。
- SQL 通过 `execFileSync` 的 stdin 交给 `psql -X -v ON_ERROR_STOP=1`，变量使用 psql 引用，不拼接 Shell。保留每例 UUID 租户、故障对象名和已保存数字身份；不要替换成共享 `ta/tb` 或全局 prefix 清理。
- ConfigSync 故障 trigger 只命中本例审计租户，安装和移除都在事务内；必须保留 `finally` 移除及外层清理。通知冷热历史是直接准备的 fixture，渠道/规则停用；不能据此声称生产归档器或真实外部投递已验证。
- Workflow 批量清理遇到活跃运行或意外 Job 副作用会拒绝删除，清理后按预先保存的定义/运行/请求 ID 独立检查残留为零。受理响应、父记录消失和全局 teardown 警告都不能代替这些闭环证据。

## 运行进度真实验收

涉及真实控制图、Job／Pipeline进度、Worker中断恢复、审批重放或Quartz日统计时，按场景读取[运行进度真实验收方法](references/runtime-progress-acceptance.md)。其中区分控制图、SQL投影与真实Worker证据，保留各入口环境、权限和精确清理边界；普通测试不加载整份参考。
