# 本地前后端交付跟踪（2026-12-07）

> 目的：把本地未提交内容逐项交付为 PR 并合入 `main`，在确认没有代码只存在于临时 worktree 之后再清理分支。
> 状态字段随每次核实更新：`未开始 / 进行中 / 待合并 / 已合并 / 已验证无独有内容`。

## 一、仓库与基线

| 仓库 | 分支 | 基线提交 | 工作区 |
| --- | --- | --- | --- |
| `batch-console` | `main` → 待建 `feature/form-table-paradigm-and-hub-actions` | `bfaaf911f` | 109 项未提交（101 改 + 8 新增） |
| `file-batch-system` | `main` | `07e55cdf2` | 干净，无未提交、无 stash |

## 二、交付项

### 1. 前端：表单/表格范式与页头聚合操作 — 进行中

范围为 `src/components`、`src/layout`、`src/styles`、`src/views` 的 97 个改动文件，加上新增的 8 个文件：

- `src/constants/commandSubEntries.ts` 与测试：Hub 子功能直达索引，驱动 ⌘K 与侧栏悬停。
- `src/components/table/proTableContext.ts`：ProTable 向筛选栏提供尾部挂载点。
- `src/components/common/pageHeaderHubContext.ts`：Hub 页向子页提供右上角操作挂载点。
- `src/components/common/jsonPreviewContext.ts`：JsonPreview 向 JsonNode 广播全部展开或收起。
- `src/locales/palette.*.ts`：把 `palette` 命名空间从两个主词条文件拆出，`en-US.ts` 与 `zh-CN.ts` 回到 6000 行以内。
- `docs/audits/ui-ux/form-table-paradigm-review-2026-12-07.md`：审查报告，只记录发现与建议。

配套治理改动：

- `config/maintainability-baseline.json`、`config/ui-complexity-baseline.json` 登记 6 个增长页面。
- `config/baseline-expansion-approvals.json` 为每条扩张补 owner / reason / removalCondition / reviewBy。
- `CHANGELOG.md` 补 2026-12-07 用户可见变更。

验收条件：

- `npm run typecheck`、`check:i18n`、`check:maintainability`、`check:ui-complexity`、`check:baseline-expansion`、`check:changelog` 全通过。
- `npx vitest run` 全绿。
- 构建与体积预算通过。

### 2. 后端：无待交付内容 — 已验证

`file-batch-system` 工作区干净，无 stash，`main` 与 `origin/main` 一致（`07e55cdf2`）。本批次不产生后端 PR。

## 三、临时 worktree 处置

| worktree | 分支或提交 | 未提交内容 | 结论 |
| --- | --- | --- | --- |
| `/private/tmp/batch-console-approval-card.GVPA29` | `fix/mobile-approval-card-layout` @ `af13dfd49` | 4 个文件 | 待核实 |
| `/private/var/.../tmp.ToSPxvaxLz` | detached @ `171388dbb` | 无 | 待核实 |

核实方法：比对「worktree 相对其基线的改动」是否已等价存在于 `main`，而不是直接比较文件（`main` 在这些文件上有后续更新，直接比较会误判）。

## 四、清理前置条件

- 交付 PR 的 required checks 全绿，`state=MERGED`，merge commit 是 `origin/main` 的祖先。
- 两处 worktree 均已确认没有未进入 `main` 的代码，或其中代码已并入本次 PR。
- 清理只针对本次交付分支，不动其他历史分支。

## 五、进度

| 步骤 | 状态 | 证据 |
| --- | --- | --- |
| 备份未提交内容 | 进行中 | 待建快照 |
| 前端门禁 | 进行中 | vitest 运行中 |
| 前端 PR | 未开始 | |
| 合并前端 PR | 未开始 | |
| 核实并处置临时 worktree | 进行中 | |
| 清理本次分支与 Actions | 未开始 | |
