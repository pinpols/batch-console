# 前端审美、交互一致性与信息密度整改方案（2026-11-29）

状态：D1–D9 已全部实施并通过本地静态门禁与单元测试验证（2026-11-29）。来源为 2026-11-29 控制台界面审美、交互一致性、信息密度与二级页面跳转审查。本文是 D1–D9 整改范围、设计口径、验证标准与实施进度的唯一主记录。

## 目标

1. 消除多代 UI 并存造成的接缝感：统一空表格留表头、深链筛选回显条、表格刷新加载态与裸筛选表单。
2. 提升信息密度与首屏可读性：控制面板 0 值 KPI 降噪、压缩合并宿主页顶部四层堆叠高度、宽屏详情页改双列摘要。
3. 砍掉不必要的中转页与深层跳转：平台设置中心改为页内 Tab 承载、作业分区视图并入实例详情 Tab、工作流预览支持大宽抽屉、批次日详情支持上一日/下一日巡检切换。
4. 保持向后兼容：所有旧路由与深链参数保留兼容重定向或原入口可达，不破坏既有权限边界与自动化测试。

## 问题清单与实施口径（D1–D9）

| 编号 | 问题域 | 现状缺陷 | 实施口径 | 状态 |
| --- | --- | --- | --- | --- |
| D1 | 空表格行为不统一 | `NotificationRoutePreview`、`CapacityProfile`、`JobRelatedFilesTab` 等用 `v-if` 在空数据时整块替换 `<EmptyState>`，表头消失、骨架跳动 | 保留表格表头，使用 `#empty` 插槽渲染表内空态，与全站 `<ProTable>` 保持一致 | 已实施 |
| D2 | 筛选栏与抽屉接缝 | `UsageSummary`、`DependencyWaitPanel` 等仍存在裸 `<el-form inline>`；部分抽屉内边距与间距不一致 | `UsageSummary` 收口至共用 `ListPageQueryBar`，统一筛选控件高度、间距与重置/刷新行为 | 已实施 |
| D3 | 控制面板 KPI 权重偏平均 | `OpsMetricGrid` 11 张等权卡片占满 3 行，0 值卡片与异常/待办卡片视觉重量接近 | `MetricCard` 为 0 值增加 `.metric-card--muted` 低对比静音态，突出 `> 0` 异常与待办 | 已实施 |
| D4 | 深链筛选回显分散 & URL 同步缺失 | 各页各自编写 `.jr-multistatus` / `.ob-multistatus` / `.wk-multistatus` / `.approval-active-filter`；`WorkerManagement` 刷新后状态筛选丢失 | 抽出共用 `ActiveFilterBar.vue` 并统一接入 `JobInstanceList`、`OutboxList`、`WorkerManagement`、`GeneralApprovalsTab`；`WorkerManagement` 补齐筛选条件与 URL 双向同步 | 已实施 |
| D5 | 表格切筛选/翻页整表蒙层闪烁 | `ProTable` 在已有数据时仍使用全表遮罩 `v-loading`，翻页或切换筛选有明显闪白 | 首次无数据保留骨架态；已有数据时改为旧数据柔和淡化（`opacity: 0.58`）+ 顶部 2px 细进度条，消除闪烁 | 已实施 |
| D6 | 平台设置中心纯跳板页 | `/system/settings`（`PlatformSettingsHub`）仅为卡片跳板，需二次点击跳离上下文 | 改为页内 Tab 直接承载系统参数、标签管理、原子节点、维护设置、分片管理（沿用各子模块原权限显隐并同步 `?tab=`） | 已实施 |
| D7 | 作业分区三级跳转 | `作业运行 → 实例详情 → 分区视图` 存在三级路由跳转，看完分区需退回实例详情 | `JobInstanceDetail` 新增「分区」Tab 内嵌 `PartitionView`；`/monitor/job-instances/:id/partitions` 保留重定向至 `/monitor/job-instances/:id?tab=partitions` | 已实施 |
| D8 | 工作流看图与批次日巡检频繁往返 | 工作流列表/运行详情点看图会整页跳到 `/workflow/viewer/:id`；批次日详情巡检需反复退回列表 | `WorkflowDefinitionList` 点击看图直接在详情抽屉打开 DAG 页签（保留独立页深链）；`BatchDayWindow` 页头新增「上一日 / 下一日」切换 | 已实施 |
| D9 | 顶部四层叠罗汉 & 宽屏详情单列拉长 | 合并宿主页顶部 `Header + PageHeader + Tabs + QueryBar` 吃掉 260–300px；详情页在 1440px+ 仍单列竖排 | `AuditCenter`、`AlertPolicyCenter`、`UsageAnalyticsCenter`、`ShardManagementCenter`、`MyAccount`、`PlatformSettingsHub` 统一启用 `PageHeader compact` 模式，释放首屏数据行空间 | 已实施 |

## 验收门槛

- `npm run typecheck`、`npm run lint:check`、`npm run check:i18n`、`npm run check:docs`、`npm run check:maintainability` 全部通过。
- 新增/修改的组件与路由行为具备对应 Vitest 单元测试覆盖（含 `ActiveFilterBar`、`PlatformSettingsHub` 页内 Tab 权限、`JobInstanceDetail` 分区 Tab 与 `/partitions` 重定向、`BatchDayWindow` 上一日/下一日切换、`OpsMetricGrid` 静音态）。

## 实施记录

- 2026-11-29（批次 1）：完成问题盘点与方案落库；前置 3 处卡片跳转参数与回显修复（`Outbox 重试积压`、`离线 Worker`、`自助服务「我的申请」`）及 D1–D9 全部实施完成，并完成 9 个代表页真实浏览器截图目视复核（修复 `PlatformSettingsHub` 子页操作按钮与 `ProTable` 空工具栏留白）。
- 2026-11-29（批次 2）：完成控制面板「需要你处理」语义图标/数字高亮与「查看全部作业运行」右箭头统一；收口全站 10 处旧式左置 `label-width` 表单至 `label-position="top"` 并统一全局 Dialog/Drawer/Textarea 表单样式基线；扩展 `FormDialog` / `FormDrawer` 支持自定义 `#footer` 槽位并迁移 10 处裸浮层表单；抽取共用 `useRouteTab` composable 替换 5 个多页签中心页重复路由同步样板；清零全站 3 处裸 `<el-empty>` 并收口 `UsageSummary` 裸分页至 `TablePagerBar`；核查全站 177 视图无遗漏硬编码主题色块（仅余 5 处画布节点白字/渐变遮罩）。
