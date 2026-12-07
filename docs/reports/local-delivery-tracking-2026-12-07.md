# 本地前后端交付跟踪（2026-12-07）

> 目的：把本地未提交内容交付为 PR 并合入 `main`，在确认没有代码只存在于临时 worktree 之后再清理分支。
> 状态：`未开始 / 进行中 / 待合并 / 已合并 / 已验证无独有内容`。

## 一、仓库与基线

| 仓库 | 分支 | 基线提交 | 结果 |
| --- | --- | --- | --- |
| `batch-console` | `feature/form-table-paradigm-and-hub-actions` | `bfaaf911f` | 已提交并推送，PR #445 |
| `file-batch-system` | `main` | `07e55cdf2` | 干净，无未提交、无 stash，本批次无后端交付 |

## 二、交付项

### 前端：表单/表格范式与 Hub 子功能直达 — 待合并

[PR #445](https://github.com/pinpols/batch-console/pull/445)，head `9580ad0c0`。

改动内容：

- Hub 页通过 `src/components/common/pageHeaderHubContext.ts` 向子页开放右上角操作挂载点，子页操作统一 Teleport。
- `src/components/table/proTableContext.ts` 让 ProTable 把列设置内联收进筛选操作组尾部。
- `src/constants/commandSubEntries.ts` 提供 Hub 子功能索引，同时驱动 ⌘K 搜索与侧栏悬停直达。
- `src/components/common/jsonPreviewContext.ts` 广播 JSON 全部展开或收起。
- `src/locales/palette.*.ts` 拆出 `palette` 命名空间，`en-US.ts` 与 `zh-CN.ts` 回到 6000 行上限内。
- `docs/audits/ui-ux/form-table-paradigm-review-2026-12-07.md`：范式评审记录，只记录发现与建议。
- `config/maintainability-baseline.json`、`config/ui-complexity-baseline.json` 登记 7 个增长页面；`config/baseline-expansion-approvals.json` 逐条补 owner、reason、removalCondition、reviewBy。

已验证：

| 检查 | 结果 |
| --- | --- |
| `npm run lint:check` | 通过 |
| `npm run typecheck` | 通过 |
| `npx vitest run` | 422 文件 / 2478 用例全通过 |
| `check:i18n` 等 11 项治理门禁 | 全部通过 |
| `npm run build` | 通过 |
| `check-bundle-size` | element-plus 296266/340000、vue 24370/60000、index 50482/200000 bytes gzip |
| `npm run docs:build` + `check-docs-bundle-size` | 通过 |

未执行：真实后端浏览器验收（浏览器当前是审计员账号，设计器会被权限弹回）。7 个页面登记为存量大文件基线，拆分另行排期。

## 三、临时 worktree 核实

| worktree | 分支或提交 | 核实结论 |
| --- | --- | --- |
| `/private/tmp/batch-console-approval-card.GVPA29` | `fix/mobile-approval-card-layout` @ `af13dfd49` | 代码改动全部已在 `main`；逐行比对 106 行独有新增，只有 3 行 CHANGELOG 文字缺失，已并入 PR #445 |
| `/private/var/.../tmp.ToSPxvaxLz` | detached @ `171388dbb` | 该提交内容已作为 #1539 / #1541 squash 进入 `main`；工作区无未提交文件 |

核实方法：逐行比对 worktree 相对其基线的改动是否已存在于 `main`，而不是直接比较文件内容（`main` 在这些文件上有后续更新，直接比较会误判为「有独有内容」）。

## 四、清理前置条件

- PR #445 的 required checks 全绿，`state=MERGED`，merge commit 是 `origin/main` 的祖先。
- 两处 worktree 已确认没有未进入 `main` 的代码。
- 清理范围仅限本次交付分支；不动其他历史分支。

## 五、进度

| 步骤 | 状态 | 证据 |
| --- | --- | --- |
| 核实并保全未提交内容 | 已完成 | 提交 `f36b63019`、`9580ad0c0` |
| 前端门禁 | 已完成 | 见上表 |
| 前端 PR | 已完成 | #445 |
| 合并前端 PR | 待合并 | 等待 required checks |
| 核实临时 worktree | 已完成 | 见第三节 |
| 清理本次分支与 Actions | 未开始 | 合并后执行 |

## 六、清理结果

待 PR #445 合并后填写：分支名、远端 head OID、merge commit、main 包含关系、删除的 Actions run。

## 七、未处置项

- 两个临时 worktree 目录本身保留，未删除；已确认无独有代码，可由用户决定是否移除。
- `fix/mobile-approval-card-layout` 分支保留在本地，未指向未交付提交。
