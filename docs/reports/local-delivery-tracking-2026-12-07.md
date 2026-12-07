# 本地前后端交付跟踪（2026-12-07）

> 目的：把本地未提交内容交付为 PR 并合入 `main`，在确认没有代码只存在于临时 worktree 之后再清理分支。
> 状态：`未开始 / 进行中 / 待合并 / 已合并 / 已验证无独有内容`。

## 一、仓库与基线

| 仓库 | 起点 | 结果 |
| --- | --- | --- |
| `batch-console` | `bfaaf911f`，109 项未提交（101 改 + 8 新增） | 两个 PR 已合入，`main` 现在是 `bdb6e5141` |
| `file-batch-system` | `07e55cdf2` | 工作区干净，无未提交、无 stash，本批次无后端交付 |

## 二、交付项

### 1. 表单/表格范式与 Hub 子功能直达 — 已合并（PR #445）

head `8d6747e7c`，squash 合入 `5317507e6`。

- Hub 页通过 `pageHeaderHubContext` 向子页开放右上角操作挂载点，子页操作统一 Teleport。
- `proTableContext` 让 ProTable 把列设置内联收进筛选操作组尾部。
- `commandSubEntries` 提供 Hub 子功能索引，同时驱动 ⌘K 搜索与侧栏悬停直达。
- `jsonPreviewContext` 广播 JSON 全部展开或收起。
- `palette.*.ts` 拆出 `palette` 命名空间，两个主词条文件回到 6000 行上限内。

### 2. 拆分超限页面与补测试 — 已合并（PR #446）

head `11e93550b`，squash 合入 `bdb6e5141`。

| 文件 | 拆分前 | 拆分后 | 做法 |
| --- | --- | --- | --- |
| `FileList.vue` | 1324 | 1181 | 样式外置 + 详情抽屉抽成 `FileDetailDrawer.vue` |
| `WorkerManagement.vue` | 1236 | 1198 | 展示计算与筛选抽到 `workerPresentation.ts` |
| `FileTemplateList.vue` | 1218 | 1189 | 编辑会话作用域抽到 `editorScopeGuard.ts` |
| `JobDefinitionWizard.vue` | 1262 | 959 | 样式外置 |
| `OpsDiagnostic.vue` | 1256 | 947 | 样式外置 |
| `WorkflowDesigner.vue` | 1305 | 1016 | 样式外置 |
| `BatchDayWindow.vue` | 1200 | 1103 | 样式外置 |

基线从 9 个页面收敛到 2 项存量指标：`DagCanvas.vue` 1217 行、`FilePipelineObservability.vue` 表格片段 38。

新增测试：`src/locales/palette.test.ts`（4 条）、`src/views/worker/workerPresentation.test.ts`（8 条）。

## 三、真实后端浏览器验收 — 已完成（2026-12-07 08:50 前后）

本机 `http://127.0.0.1:5173`，后端 `18080` 健康，登录身份为 `testing-console-user · 平台管理员`，租户 `ta`。

| 核对项 | 结果 |
| --- | --- |
| `/workflow/definitions` | 列表正常，筛选栏与列设置可见，325 条分页正确 |
| `/workflow/designer` | 设计器正常打开，工具栏、连线图例、空画布入口齐全 |
| 连线文字 | 套用「条件路由分支」模板后 5 条边、`wf-edge-label` 节点 0 个、Vue Flow edge text 0 条 |
| 条件表达式 | 选中条件边后右侧检查器显示 `amount >= 10000` |
| 命令面板 | 输入「节假日」命中「子功能直达 · 日历」，可回车打开 |
| JSON 全部展开/收起 | 收起后按钮变「全部展开」、显示 `3 items`；再点恢复为「全部收起」并行内展开 |

本机浏览器上一轮记录的审计员账号限制已解除，本轮不需要再按操作员另行核对。

## 四、临时 worktree 核实

| worktree | 分支或提交 | 结论 |
| --- | --- | --- |
| `/private/tmp/batch-console-approval-card.GVPA29` | `fix/mobile-approval-card-layout` @ `af13dfd49` | 代码改动全部已在 `main`；逐行比对 106 行独有新增，仅 3 行 CHANGELOG 文字缺失，已并入 PR #445 |
| `/private/var/.../tmp.ToSPxvaxLz` | detached @ `171388dbb` | 内容已作为 #1539 / #1541 squash 进入 `main`；工作区无未提交文件 |

## 五、清理结果

| 项 | 状态 |
| --- | --- |
| 远端 `feature/form-table-paradigm-and-hub-actions` | 已删除（`gh pr merge --delete-branch`） |
| 远端 `chore/split-oversized-views-and-locale-tests` | 已删除 |
| 本地同名两条分支 | 已删除 |
| 远端 `main` | 唯一长驻分支，HEAD `bdb6e5141` |
| PR #444 的 Actions run | 已删除 |
| PR #445 的 Actions run（含被取消的中间轮次） | 已删除，剩余 0 |
| PR #446 的 Actions run | 已删除，剩余 0 |

保留项：

- `fix/mobile-approval-card-layout` 分支与 `/private/tmp/batch-console-approval-card.GVPA29` worktree：按约定保留，已确认无独有代码。
- 后端 detached worktree `/private/var/.../tmp.ToSPxvaxLz`：内容已在 `main`，目录未删除。

## 六、未处置项

- `DagCanvas.vue` 1217 行、`FilePipelineObservability.vue` 表格片段 38：存量超阈值指标，拆分另行排期。
- 仓库里更早历史分支留下的 Actions 记录未清理，不属于本次交付范围。
