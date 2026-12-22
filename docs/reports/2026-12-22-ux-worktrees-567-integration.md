# 交互可靠性、视觉基线与无障碍动效工作树集成复核（2026-12-22）

2026-12-22 · 集成分支 `fix/ux-governance-batch-1`，基线 `origin/main` `a5344ea16`（集成 #535）。汇总第一批 ⑤ `fix/interaction-reliability-governance`、⑥ `fix/visual-regression-governance`、⑦ `fix/accessibility-motion`，按[前端工作树执行安排](https://github.com/pinpols/file-batch-system/blob/main/docs/plans/todo-master.md#前端工作树执行安排)交付前端第一批。全程保持现有 UI、交互、布局、颜色与动效不变；仅含并发保护、枚举解析一致性、测试、夹具、截图基线与验证资料。

## 1. 基线与提交归属

| 来源树 | 原基线 / 提交 | 集成后提交 | 范围 |
| --- | --- | --- | --- |
| ⑤ 交互可靠性 | `a5344ea16` · `0a038abfd`、`3a6c4e9a9` | `c807fb97b`、`b727f4342` | H02/H13 并发锁、双端审批枚举统一、H08–H10/H15/EX01 回归、D08 核对记录 |
| ⑥ 视觉回归 | 基线树等于 `a5344ea16` · 未提交变更 | `ced45bc90` | 固定业务状态视觉基线、5 张新增截图与登录基线刷新、#531 四个详情返回用例固定样本 |
| ⑦ 无障碍/动效 | `8a1d12f48` · `1e7ce1e8a` | `bd439f774` | 独立无障碍/动效验证、EX02 现状证据与待决策 `test.fixme` |

合并冲突仅涉及 `CHANGELOG.md`、`docs/README.md` 与 `docs/reports/README.md` 的同日记录，双方条目均按语义保留，未覆盖任何一方内容。

## 2. 复核发现与修复

- ⑦ `e2e/accessibility-motion.spec.ts` 的 6 项 EX02 待确认断言使用无条件 `test.fixme`，未登记隔离声明导致 `check:test:quarantine` 失败。已补充 `quarantine: issue=todo-master-FE-UX03-EX02 owner=@pinpols expires=2027-01-31` 中文说明；生产代码与断言内容未改动。
- ⑥ `e2e/cross-navigation.spec.ts` 的 `back button navigation` 已使用固定 Mock 夹具，但仍隐式依赖默认 `e2e/.auth/user.json`，无法在空存储下独立复验。已在该 `describe` 内显式 `test.use({ storageState: { cookies: [], origins: [] }, serviceWorkers: 'block' })`，与报告声明的固定样本口径一致。
- ⑤ `src/views/approvals/ApprovalList.counts.test.ts` 使用 `reactive` 但缺少显式导入，本地因 Vite 生成的 `auto-imports.d.ts` 掩盖，CI 干净检出类型检查失败。已补 `import { reactive } from 'vue'` 并在移除生成声明后重跑类型检查通过。
- 同步更新 ⑥/⑦ 报告中的隔离与复验说明；未发现 ⑤ 需回退的交互或 UI 变化。

## 3. 验证结果

- 定向 Vitest：`useTenantRequestScope.test.ts`、`ActionContextRisks.test.ts`、`ApprovalList.counts.test.ts`、`MAlerts.context.test.ts`、`MApprovals.context.test.ts`、`MiniCreateTimezone.test.ts`，6 文件 77 项通过。
- 全量单测：`npm run test:unit`，539 个文件、3014 项通过。
- 视觉基线：`E2E_BASE_URL=http://127.0.0.1:5199 E2E_SKIP_GLOBAL_SETUP=1 npx playwright test --config playwright.visual.config.cjs`，6 项通过，未更新基线。
- 详情返回路径：`E2E_BASE_URL=http://127.0.0.1:5199 E2E_SKIP_GLOBAL_SETUP=1 npx playwright test e2e/cross-navigation.spec.ts --project=chromium --workers=1 --retries=0 --grep "back button navigation"`，4 项通过（空 storageState + 固定 Mock）。
- 无障碍与动效：`E2E_BASE_URL=http://127.0.0.1:5199 E2E_SKIP_GLOBAL_SETUP=1 npx playwright test e2e/accessibility-motion.spec.ts --project=chromium --workers=1 --retries=0`，15 项通过、6 项 EX02 `test.fixme` 跳过（不计通过）。
- 静态门禁：`npm run typecheck`、`npm run lint:check`、`npm run check:i18n`、`npm run check:comments`、`npm run check:test:quarantine`、`npm run verify:governance` 均通过。

## 4. 未执行项与剩余风险

- EX02（减少动态效果关闭侧栏状态脉冲）尚未获用户明确确认，生产样式未改，6 项断言保持隔离；到期前需决策后实施或撤销。
- D08 七日/八日滚动窗口口径待业务方确认并交⑨复核，本次未改变页面或接口参数。
- 本轮验证均为本地确定性 Mock / Chromium；真实后端、真实双租户、权限变更、真机/PWA、弱网与目标 Staging 字体渲染待联验。
- PR 创建后的远端 CI、required checks 与实际 head/base 以平台记录为准。
