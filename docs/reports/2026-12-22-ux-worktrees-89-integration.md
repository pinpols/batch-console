# 组件展示与性能可观测性工作树集成复核（2026-12-22）

2026-12-22 · 集成分支 `fix/ux-governance-batch-2`，基线 `origin/main` `d4fa53c74`（#536，已含⑤⑥⑦集成）。汇总第二批 ⑧ `fix/component-showcase`（分支 `feature/component-showcase`）与 ⑨ `feature/performance-observability`，按[前端工作树执行安排](https://github.com/pinpols/file-batch-system/blob/main/docs/plans/todo-master.md#前端工作树执行安排)交付并完成复核修复。**保持现有 UI、交互、布局、颜色、动效与业务语义不变**；新增采集只在遥测开启时运行，展示页仅作为独立开发入口，不进入生产路由、导航与构建产物。

## 1. 基线与提交归属

| 来源树 | 原基线 / 提交 | 集成后提交 | 范围 |
| --- | --- | --- | --- |
| ⑧ 组件展示 | `a5344ea16` · `409c00ccc`、`333467855`、`6410cf15a` | `a46df0df0`、`9a261a1ad`、`6a1f566aa` | `/showcase.html` 独立开发入口、AT01–AT06 盘点与样例、固定业务组合、展示页验证脚本、生产隔离守卫 |
| ⑨ 性能与可观测性 | `d4fa53c74` · `2cff41df0`、`36086d033` | `f0ca5681d`、`75b355d8f` | 三条任务性能采集与报告、确定性可靠性与故障注入回归、启动期一次性资源恢复、发布兼容与回滚制品校验、门禁/CI 接入 |

⑧ 的提交在 ⑨ 之前合入集成分支；两者冲突仅在 `CHANGELOG.md` 与 `docs/reports/README.md` 的同日条目，已按语义合并保留双方全部记录，未覆盖他人内容。⑨ 的提交因父提交变化由 cherry-pick 生成新哈希，原始工作树提交与执行记录保持可追溯。

## 2. 复核发现与修复

### ⑧ 组件展示

- 生产隔离守卫原仅匹配 `from` 静态导入，无法拦截生产路由常用的 `() => import('@/showcase/...')` 与侧栏链接。已扩展至动态导入、`showcase.html`、`showcase.css`、`SHOWCASE_` 与 `ComponentShowcase`；负例实测临时向 `LayoutSidebar.vue` 追加导航链接与动态导入时守卫失败，恢复后通过。
- `ShowcaseBusiness.vue` 的 `refresh-busy` 绑定原先恒为 `false`，已让 `queryBusy` 切换同时驱动 `filter-busy` 与 `refresh-busy`，使展示页加载态可复现；未改动已提交截图的稳定场景。
- 删除 `showcase.css` 未被模板使用的 `.showcase-handoff-list` 死样式。
- 已知边界：守卫使用 `import.meta.glob` 文件清单，本地 Vite 转换缓存可能漏扫全新文件；CI 全新检出不受影响，已有文件漂移仍会被拦截，已在展示页报告记录。
- 未发现真实数据/密钥泄漏、危险 HTML、运行时 API 请求或生产入口引用；`dist` 无展示页文件与字符串。

### ⑨ 性能与可观测性

- `useListFilterFeedback.runSearch` 在搜索回调抛错时原先只抑制成功提示，未取消已启动的 `search-result` 待完成阶段，后续普通刷新可能被误归因为搜索成功且产生近零耗时样本。已捕获后先取消阶段再原样抛出，并补抛错/返回 false/成功三条回归，实测修复前失败、修复后通过。
- 复核确认 `useLatestListLoad`、`useInfiniteList`、`useSseAutoReload`、`useProgressSnapshot`、详情页与抽屉仅新增遥测接线，遥测关闭时 no-op 且不影响业务；`.vue` 改动位于 `<script>`，未改模板、样式、布局与交互。
- 已记录低风险观察项：`useInfiniteList` 同路径离开再返回时迟到首批响应可能造成耗时测量偏差；Mock 夹具缺 `MetricCard.value` 会在开发期产生一条 prop 警告，仅污染 Mock 证据日志，不改生产代码；新增 CI 耗时需在首轮远程运行观察。

## 3. 集成验证（本地确定性 Mock / Chromium）

- 静态门禁：`npm run typecheck`、`npm run lint:check`、`npm run check:i18n` 通过；`npm run verify:governance` 通过（含注释语言、文档、测试隔离、fixture 来源、任务性能定向单测、报告正反例与发布兼容正反例）。
- 全量单测：`npm run test:unit`，545 个文件、3047 项通过。
- 构建与发布兼容：`npm run build` 通过；`npm run check:release-compat -- --out ...` 通过，`version=1.0.0`、构建提交 `6a1f566aabbb56ef41a78a340555d02913aa455c`、入口引用 39 项、预缓存 587 项、Nginx 缓存策略通过；`find dist -iname '*showcase*'` 与入口 grep 为空。构建发生在最终纯文档集成提交之前，远程 CI 将按实际 head 重新生成并校验制品。
- 可靠性回归：`E2E_BASE_URL=http://127.0.0.1:5202 E2E_SKIP_GLOBAL_SETUP=1 npx playwright test --config playwright.reliability.config.cjs --workers=1 --retries=0`，14/14 通过（故障注入 8、长稳资源释放 3、SSE 断线重连 1、任务性能 2）。
- 组件展示页验证：`SHOWCASE_VERIFY_URL=http://127.0.0.1:5202/showcase.html node scripts/local/showcase-verify.mjs --output-dir=<临时目录>`，78/78 断言通过，console error/warning、页面异常与 `/api/` 请求均为 0；`IsolatedStorage`、`localStorage.length=0`、storage origins/cookies 为 0，390 视口 `docScrollWidth=390`。输出写入临时目录，未覆盖仓库内证据截图。
- 提交前后变更范围：仅新增展示页、性能观测与相应测试/脚本/文档，未触碰主工作树既有未提交改动。

## 4. 未执行与剩余风险

- 真实后端与 Staging、真实权限/租户写入、真机触摸/软键盘、PWA 冷热缓存与隔离环境“旧版→新版→旧版”回滚演练未执行；`PERF_SOAK=1` 多轮趋势需在定时 CI/目标环境积累，不能以本次单次 Mock 样本作为性能预算或生产基线。
- D08 七日/八日滚动窗口口径仍待业务方确认并交⑨复核，本次未改页面或接口参数。
- EX02 减少动态效果关闭侧栏状态脉冲仍未获用户明确确认，生产样式未改动；⑦ 的 6 项 `test.fixme` 继续隔离，不计通过。
- 远程 CI/required checks 与实际 head/base/diff 以创建 PR 后的平台记录为准。
