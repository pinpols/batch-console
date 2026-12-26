# Changelog

## 2026-12-26 桌面与移动端登录主按钮统一磨砂浅底降噪与 OttoK 工具入口修复

- **登录主按钮统一降噪与全站非 footer 主/成功/警告按钮权重修复**（`src/styles/app.css`、`src/views/login/Login.vue`、`src/styles/festive.css`）：将桌面端与移动端共用的 `.login-submit` 按钮从实心深蓝切换为全站统一的 `color-mix` 磨砂浅底配方（浅色 17% / 暗色 20%，`font-weight: 600`），并升格 `app.css` 中 `.el-button.el-button--primary` / `--success` / `--warning` 选择器权重以覆盖 `element-override.css` 避免弹窗主体等非 footer 区域回退实心深色；同步更新 `AGENTS.md`、`docs/engineering/design-tokens.md`、`docs/engineering/ui-interaction-conventions.md` 与 `common-ui-checks.md`。
- **OttoK 顶栏按钮样式、弹窗对齐与按系统直链下载修复**（`src/components/tools/OttokLauncherButton.vue`、`src/utils/ottokLink.ts`、`src/utils/ottokLink.test.ts`、`src/locales/{zh-CN,en-US}.ts`）：补齐顶栏按钮独立 scoped 样式（修复原复用父组件 scoped 类退化为浏览器原生方框的问题），使用固定左列网格对齐上下两张操作卡片按钮与右侧说明/链接，补充 `ottok://` 唤起未响应时的失焦检测与告警提示，并将下载入口升级为按操作系统与架构自动解析最新 Release 直链下载（失败自动回退 Releases 页面）。

## 2026-12-26 分片上传绑定一致性、暂停阶段收敛与 PR 门禁缓存修复

- **分片上传版本化绑定快照与暂停阶段收敛**（`chunkedFileUpload.ts`、`useChunkedFileUploadState.ts`、`useManualFileUpload.ts`、`FileUploadProgressPanel.vue`、`FileList.vue`）：
  - 为断点检查点引入 `schemaVersion: 2` 与完整绑定快照（日历、工作流、文件组、业务日、规范化必需文件清单、模板编码），修改模板或必需文件清单后立即失效旧断点并强制重新确认创建新会话，拒绝旧版无快照断点；
  - 引入上传阶段状态机（`creating` / `transferring` / `merging` / `confirming` / `verifying` / `paused`），仅在分片传输阶段开放暂停按钮，进入服务端合并、确认与回读阶段后立即关闭暂停并释放中止控制器；
  - 抽离手工上传编排至 `useManualFileUpload.ts`，将 `FileList.vue` 从 `1198` 行降至约 `880` 行，并补齐绑定变更与四阶段延迟暂停行为回归单测。
- **PR 分片缓存指纹与运行进度单测分类修复**（`scripts/ci/compute-pr-shard-hash.mjs`、`scripts/ci/classify-pr-scope.mjs`、`scripts/tests/compute-pr-shard-hash.test.mjs`、`scripts/tests/classify-pr-scope.test.mjs`）：
  - 补齐 `build`（`scripts/check-release-compatibility.mjs`、`nginx/default.conf.template`）与 `reliability`（`playwright.config.cjs`、`playwright.reliability.config.cjs`、`scripts/run-playwright.mjs`、`scripts/report-task-performance.mjs`）真实输入路径，升级缓存 schema 至 `v2` 并改为缺失路径 fail-closed 报错；
  - 修正 `e2e/fixtures/runtime-progress/**/*.test.ts` 的 PR 作用域分类与单测缓存覆盖，避免 Vitest 用例漏跑。

## 2026-12-26 全站交互打磨：智能右键菜单、表单对齐门禁、运维诊断双形态与账户高亮

- **全站统一智能右键菜单与划词问 Otto**（`useSmartContextMenu.ts`、`GlobalContextMenu.vue`、`SelectionAskPopover.vue`、`DefaultLayout.vue`、`AiComposer.vue`、`AiAssistantLauncher.vue`、`src/types/aiAssistant.ts`、`src/locales/{zh-CN,en-US}.ts`）：
  - 全站接入上下文感知右键菜单，按触发目标自动区分可编辑输入框（剪切/复制/粘贴/全选）、选中文本（复制 + 问问 Otto）、链接、表格单元格与区域上下文，并保留 `Shift + 右键` 与 `[data-native-contextmenu]` 透传浏览器原生菜单；
  - 新增划词「问问 Otto」轻量浮条与 AI 输入框引用预览条（`.composer__quote-preview`，支持纵向滚动查看长摘录），点击后自动带入选中文本与所属页面/区域上下文；同步修复 `.el-range-input` 双重聚焦框问题。
- **全站表单输入与展示对齐及 4 项静态门禁**（`element-override.css`、`JobMonitoringFields.vue`、`UserRole.vue`、`css-tokens-guard.mjs`、`ui-antipatterns-guard.mjs`、`docs/engineering/ui-interaction-conventions.md`、`AGENTS.md`）：
  - 移除单值 `.el-date-editor` `322px` 截断上限，将弹窗/抽屉控件 `width: 100%` 扩展至独立顶置表单（`.el-form--label-top:not(.el-form--inline)`），统一 `<el-input-number>` 右置步进与数值左对齐、`<el-textarea>` 左内边距对齐及 `<el-descriptions>` 全局 `120px` 标签列与 `table-layout: fixed`；新增 4 项全仓零存量静态门禁及正反例单测。
- **全站 Tooltip 方位收敛、暗色描边增强与折叠动效统一**（`tokens-handoff.css`、`element-override.css`、`LayoutHeader.vue`、`AiChat.vue`、`LayoutSidebar.vue`、`WorkflowDesigner.css`、`NodePalette.vue`、`JobDefinitionDrawer.vue` 及 21 个业务视图）：
  - 统一新增 `--motion-collapse-duration`（`240ms`）与 `--motion-collapse-ease`（`cubic-bezier(0.22, 1, 0.36, 1)`），收敛侧栏、AI 会话历史、节点库与抽屉折叠动画节奏，并为收起态 AI 会话历史按钮补齐文字标识；
  - 将顶栏 `ⓘ` 页面说明 Tooltip 统一改为 `placement="right"` 避免遮挡下方页签，全站常规工具栏/表格操作收敛至 `top*`、抽屉头部保留 `bottom*`，并强化暗色模式下 `.el-popper` 边框与箭头对比度。
- **`JsonPreview` 智能默认展开与容量画像两层重构**（`JsonNode.vue`、`JsonPreview.vue`、`CapacityProfile.vue`、`src/locales/{zh-CN,en-US}.ts`）：
  - `JsonPreview` 自动展开根节点及子节点数 `<= 10` 的第一层容器，提升诊断与详情 JSON 首次扫读效率；
  - 「容量画像」将视图切换（图表/明细/覆盖度）从筛选栏剥离为独立结果栏下划线页签，并将顶部指标扩充为 6 项真实后端 KPI（实例数、任务数、成功率、总耗时、处理记录、文件量）。
- **运维诊断双形态工作台与只读巡检卡片打磨**（`OpsDiagnostic.vue`、`OpsDiagnostic.css`、`StalePipelineDiagnosticBody.vue`、`opsDiagnostic.{zh-CN,en-US}.ts`）：
  - 将低频高危操作（Outbox 补救、取证包导出）收敛至顶栏居中弹窗，移除详情头重复单卡刷新按钮；支持「分栏视图」与「3×3 卡片视图（点击放大详情弹窗）」自由切换；
  - 顶部状态分段切换改为**同页高亮/降噪**（始终保留全部 9 项，匹配项按语义色高亮、非匹配项柔化退后），9 项诊断图标全量去重，并将「滞留 Pipeline 只读巡检」统一为双列 KPI 指标卡 + 居中健康状态卡片。
- **登录账户当前租户与当前登录账户主色高亮、移动端主按钮柔和降噪**（`UserAccountList.vue`、`userAccountList.{zh-CN,en-US}.ts`、`src/layout-mobile/styles/mobile-common.css`）：
  - 在跨租户账户列表中为当前选中租户与当前登录账户行添加系统主色柔和底纹、左侧 `3px` 指示条及 `当前` / `当前登录` 标签，便于快速定位；
  - 移动端 `.m-btn--primary` 与卡片主按钮同步收敛为与桌面一致的主题色 `color-mix` 磨砂浅底（浅色 14% / 暗色 18%），保持双端柔和一致。

## 2026-12-25 全站图表零值展示规范化与看板页签清晰度优化

- **图表无数据时保持零值图表与坐标框架**（`OpsExtraPanel.vue`、`opsSummaryCharts.ts`、`useChartOptions.ts`、`OpsDailyInsights.vue`、`UsageSummary.vue`、`docs/engineering/ui-interaction-conventions.md`）：
  - 控制面板「SLA 与用量」无数据时不再隐藏图表或堆叠大块空态插画：SLA 达标率始终展示 `0%`（`0 / 0`）仪表盘与 4 项 `0` 值伴随指标，租户用量始终展示 4 项 `0` 值资产卡与 2 根 `0` 值柱图，最近作业运行展示 4 项固定状态 `0` 值柱图，SLA 报告与最慢作业保留坐标轴框架；
  - 控制面板「状态分布」4 张固定维度图（作业状态、Worker 状态、告警级别、发件箱健康）在全 0 时直接渲染 `0` 值柱图或中心 `0` 灰环；
  - 「今日运行洞察」近 7 天迷你趋势与「用量与容量」顶部趋势图在无数据时保持图表区域与 `0` 基线坐标系，不再整块隐藏。
- **顶层胶囊页签未选中文字清晰度提升**（`src/styles/app.css`）：提升 `.pill-tabs > .el-tabs__header .el-tabs__item` 在浅灰凹槽（`--surface-recessed`）上的文字对比度与抗锯齿表现，改善未选中页签发灰发虚的问题。
- **全站表格与分页条一体化外框修复**（`src/components/table/ProTable.vue`、`src/styles/app.css`）：为 `.pro-table__body` 同步绑定 `autoFillHeight` 计算的 `maxHeight`，并将圆角收平与 `-1px` 边框融合规则统一覆盖标准分页、游标分页、`VirtualProTable` 与单层包裹 `el-table`，消除表格与分页条之间的断缝、圆角悬空与双层套框；非表格分栏/卡片视图保持纯顶线底栏。

## 2026-12-25 桌面控件色彩降噪、表格行操作克制层次与静态门禁

- **全局桌面控件磨砂浅底降噪**（`src/styles/app.css`、`NotificationCenter.vue`、`TenantPackageImportWizard.css`、`AlertList.css`）：
  - 在根选择器统一将桌面端主操作、成功、警告按钮（`.el-button--primary` / `--success` / `--warning`）、分页激活页码及分段单选（`.el-radio-button.is-active`）收敛为基于当前主题色动态混算的 `color-mix` 磨砂浅底（浅色 13%–14% / 暗色 18%–20%，抽屉与弹窗底部确认按钮 17% + `font-weight: 600`），同步收口全站自定义实心主色按钮，4 套主题色与明暗模式切换平滑过渡；
  - 表格行内操作按钮在非焦点行轻度退后（`opacity: 0.72`），悬停（含固定列 `.hover-row`）、选中、键盘导航或行内聚焦时立即恢复 `100%` 清晰度；
  - 显式豁免图表与统计数据可视化、破坏性 `.el-button--danger` 与登录页主按钮 `.login-submit`。
- **规范与三层防线对齐**（`docs/engineering/design-tokens.md`、`docs/engineering/ui-interaction-conventions.md`、`AGENTS.md`、`docs/changelog.md`、`.agents/skills/frontend-ui-ia-review/references/common-ui-checks.md`、`scripts/lib/css-tokens-guard.mjs`、`scripts/tests/css-tokens.test.mjs`）：沉淀「控件色彩降噪与视觉克制基线」并新增全仓零存量静态门禁 `solid-accent-button-block` 及正反例单测。

## 2026-12-24 后端仓库引用统一对齐为 `batch-platform`

- **跨仓路径与 CI/脚本/文档引用统一**（`.github/workflows/`、`Dockerfile`、`docker-compose.yml`、`package.json`、`scripts/`、`e2e/`、`tools/docs-bridge/`、`docs/`）：将对后端仓库的同级目录默认路径、GitHub 仓库坐标、OpenAPI 同步脚本、VitePress 文档桥接及文档引用统一由旧仓库名切换为 `batch-platform`。

## 2026-12-24 上线前前端优化治理、排障摘要、E2E 同步与全链路联测

- **运维排障摘要与前端稳健性优化**（`src/utils/troubleshootSummary.ts`、`WorkflowRunDetail.vue`、`JobInstanceDetail.vue`、`ReportExportHub.vue`、`QuotaPanel.vue`、`src/locales/{zh-CN,en-US,monitor.zh-CN,monitor.en-US}.ts`）：
  - 工作流运行详情与作业实例详情顶栏新增「复制排障摘要」（仅含非敏感定位字段，不含业务载荷/凭据），并补齐纯函数单元测试；
  - 报表中心修复桌面端日期范围选择器 9px 容器查询断点折行问题，并在分页明细类导出时展示明确的 500 条截断提醒；
  - `QuotaPanel.vue` 消除 2 处静默 `.catch(() => {})` 并接入 `logError`。
- **上线前全链路真实联测、E2E 同步与四视角评审归档**（`e2e/`、`LayoutHeader.theme.test.ts`、`docs/reports/2026-12-24-pre-launch-real-e2e-verification.md`、`docs/reports/2026-12-24-four-persona-pre-launch-review.md`）：补清 `workflow-replay-final-cleanup.sql` 新增缓存失效表、`form-helpers.ts` 兼容脏表单取消确认、同步 12 套 E2E 选择器与断言，并归档全链路实测与四视角深度审查报告。

## 2026-12-24 上线前边角测试收尾与视觉基线对齐

- **审计与用量中心 1280×720 极端字号首屏分页对齐**（`OperationAuditList.vue`、`AuditList.vue`、`AiAuditList.vue`、`UsageSummary.vue`）：将内嵌 Hub 页签的 `ProTable` 统一启用 `auto-fill-height`（弹层内由 `ProTable` 自身自动豁免），修复英文 + 宽松字号在 `1280×720` 下 `/observability/audit` 与 `/observability/usage` 分页条掉出首屏的问题，全站 119 入口一屏达标。
- **前端对抗式审查 6 项问题修复**（`FestiveAdminCard.vue`、`FestiveAdminCard.test.ts`、`src/stores/app.ts`、`usePersonalizationSync.ts`、`FestiveOverlay.vue`、`public/app-bootstrap.js`、`festive.css`、`src/api/stream.ts`）：
  - `FestiveAdminCard` 补齐维护写冻结禁用、重入守卫与失败回源核实，消除冻结期双重提示；
  - 统一 `useAppStore`、`usePersonalizationSync` 与 `useTypographyPreference` 的侧栏默认展开口径，修复首帧闪动与跨标签页重置收起冲突；
  - `FestiveOverlay` 二次礼花 `setTimeout` 纳入清理与节日/减少动效二次校验，避免切换清明/维护页后误喷；并将入场/预览自动礼花改为底部左右双侧向上自然抛物线喷洒（顶栏徽标点击保留在按钮原位置散开）；
  - `public/app-bootstrap.js` 首帧同步恢复 `data-font-family`/`data-font-scale` 消除刷新 FOUC；
  - `festive.css` 补齐 `prefers-reduced-motion: reduce` 禁用登录按钮悬停位移动效；
  - `src/api/stream.ts` SSE 载荷解析统一改用 `parseJsonSafe` 防 `>2^53` 雪花 ID 静默丢精度。
- **节日氛围、偏好同步、收缩侧栏与被动降级边角测试补齐**（`useFestivalAtmosphere.test.ts`、`FestivePreferenceRow.test.ts`、`useTypographyPreference.test.ts`、`CollapsedGroupFlyout.test.ts`、`usePersonalizationSync.test.ts`、`chineseFestivals.test.ts`、`interceptors.maintenance.test.ts`、`docs/testing/README.md`）：补齐全站开关优先、维护抑制态、管理员/租户视图隔离、字体/字号/侧栏默认态脏值回退与跨标签页同步、收缩态浮层无障碍与键盘信号、跨时区跨年与闰月边界及 GET 被动数据库降级 503 隔离等 39 项 Vitest 自动化回归，并同步测试指南文档。
- **登录页品牌区视觉基线对齐**（`src/views/login/LoginHeroPanel.vue`）：恢复登录页左侧品牌标识区（`.login-brand`）的原始字号、行高与下边距，使 `login-dark-zh.png` 等 6 项视觉回归基线实现零像素偏差。

## 2026-12-23 深度打磨：多标签页偏好实时同步、卡片按压触感与总览 SLA 口径对齐

- **全年 13 节日氛围系统、偏好与外观独立 Tab 与侧栏收缩态浮层**（`FestiveOverlay.vue`、`FestiveBadge.vue`、`FestiveIcon.vue`、`FestivePreferenceRow.vue`、`FestiveAdminCard.vue`、`LoginFestiveBackdrop.vue`、`LoginHeroPanel.vue`、`DisplayTypographyCard.vue`、`CollapsedGroupFlyout.vue`、`useFestivalAtmosphere.ts`、`useTypographyPreference.ts`、`festive.css`、`MyAccount.vue`、`LayoutSidebar.vue`）：新增全年 13 个传统/法定/国际节日轻氛围（原生 2D Canvas 矢量粒子 + 顶栏徽标 + 登录页定制氛围 + 管理员全站开关 + 可选界面染色开关，13 节日预览仅管理员可见）；个人中心拆分「偏好与外观」独立 Tab 并新增字体、字号与左侧导航栏默认状态配置；侧栏收缩态点击或悬停大菜单图标改为右侧浮层子菜单，不再强制横向展开；区分后端被动数据库降级与计划维护提示。
- **全套克制彩蛋体验**（`useEasterEggs.ts`、`EasterEggModal.vue`、`LayoutSidebar.vue`、`CommandPalette.vue`、`DefaultLayout.vue`、`src/locales/{zh-CN,en-US}.ts`）：新增品牌标志 7 连击极光祈福、`⌘K` 命令面板隐藏暗号（`goodluck`/`跑批顺利`/`1024`/`coffee`/`konami`）、全局 Konami 秘籍彩蛋名片浮层与深夜/1024 温和关怀提示；仅内存态不落盘、常态零露面且完整支持 `prefers-reduced-motion: reduce`。
- **抽屉/弹层内嵌表格视觉优化与当前节点文案统一**（`src/styles/app.css`、`workflowDagVisual.ts`、`WorkflowCurrentNodeCell.vue`、`WorkflowDefinitionList.vue`、`WorkflowRunList.vue`、`MWorkflowRuns.vue`、`traceDomainColumns.ts`、`AiObjectReferencePicker.vue`、`src/locales/{zh-CN,en-US}.ts`）：统一优化全站抽屉/弹层内裸 `<el-table>` 的表头层次、单元格左右留白对齐、等宽数字（`tabular-nums`）与柔和悬停反馈；工作流详情抽屉「最近运行」补充展示起止时间（`startedAt` / `finishedAt`），全站 5 处 `currentNodeCode` 展示统一将 `END`/`START` 渲染为自然语义文案「已结束」/「开始」。
- **工作流 DAG 渲染统一与公共样式抽取**（`WorkflowExecutionFlowDag.vue`、`ExecutionFlowNode.vue`、`executionFlowLayout.ts`、`WorkflowMermaidViewer.vue`、`WorkflowDefinitionList.vue`、`workflowDagVisual.ts`、`mermaid-dag-shared.css`、`mermaid.ts`、`WorkflowMiniDag.vue`、`MWorkflowViewer.vue`、`AiMermaidBlock.vue`）：桌面端工作流定义查看器与定义详情抽屉「DAG 预览」统一升级为与设计器同款的只读 Vue Flow 画布（支持 `mode="definition"` 中性节点边框、与设计器共享 `WORKFLOW_NODE_ICONS` 节点图标事实源）；全站 Mermaid 样式收口至单一公共样式表 `mermaid-dag-shared.css`（点阵画布、圆角节点卡片、平滑曲线与语义虚实连线），并补齐桌面/移动/AI 全部 Mermaid 组件的深浅主题与主色实时重绘。
- **多标签页偏好实时同步（⑩）**（`src/composables/usePersonalizationSync.ts`、`src/App.vue`、`usePersonalizationSync.test.ts`）：监听浏览器 `storage` 事件，在一个标签页修改主题、主色、内容密度、侧栏折叠、专注模式、语言、展示时区、键盘偏好或执行重置时，其他已打开标签页实时生效且不打断当前表单草稿；卸载自动清理监听并补 3 组单测。
- **克制微交互与按压触感（⑦）**（`OpsDailyInsights.vue`、`AttentionQueue.vue`、`element-override.css`、`LayoutHeader.css`、`JumpLinkChip.vue`）：补齐朴素按钮 `.is-plain`、链接/文字按钮 `.is-link`/`.is-text`、顶栏原生按钮与胶囊链接 `.jump-chip` 的 `:active` 按压微缩触感，为首页文件 KPI/待办卡片补充按压反馈并优化子页签激活条 `emphasized` 缓动曲线，全部在 `prefers-reduced-motion: reduce` 下自动关闭。
- **四色企业主色预设升级**（`src/constants/theme.ts`、`src/styles/tokens-handoff.css`、`public/app-bootstrap.js`、`LayoutHeader.vue`、`src/locales/{zh-CN,en-US}.ts`）：将原第 2 色 `sky` 与第 4 色 `terracotta` 调整为「深海青 `teal`（`#0e7490`/`#22d3ee`）」与「玫瑰莓 `berry`（`#be185d`/`#f472b6`）」，形成蓝→青→紫→莓果玫零状态色冲突的四色阶，并兼容旧 `sky`/`terracotta`/`graphite` 本地存储平滑迁移。
- **总览 SLA 时间窗提示对齐（⑨）**（`OpsExtraPanel.vue`）：为运营总览 SLA 仪表盘标题补充与报表中心一致的 `reportExportHub.trendWindowHint` 周期提示。

## 2026-12-23 暗色图表对比度与嵌套卡片降噪、119 入口矩阵与 18 项真实后端清账

- **暗色图表可读性与嵌套卡片降噪**（`src/charts/echarts.ts`、`src/styles/app.css`）：提升深色主题 `console-dark` 坐标轴刻度（`#a7b5c7`）与虚线网格对比度；柔化 `.workspace-card .section-card` / `.section-card .section-card` 内层边框并去除重复阴影，增强页面视觉呼吸感。
- **真实后端复核与矩阵清账**（`docs/reports/2026-12-23-real-backend-governance-verification.md`、`docs/reports/2026-12-21-desktop-responsive-acceptance-matrix.md`）：补充原 42 项剩余 18 项（`FE-H02`/`H08–H13`/`H15`/`H17`/`H18`/`V01`、`FE-D05`–`D07`/`D09`/`D11–D13`/`D15`）本机真实后端（`18080` + PG）实页验收记录，并将 119 入口矩阵真实后端列全部回填为已验。

## 2026-12-23 UI 精修：慢网骨架贴合、顶栏面包屑可读性、触控热区与暗色适配

- **每日进度慢网骨架贴合真实数据**（`TenantDailyProgress.css`）：将 `.dp-skeleton__row` 高度调整为 `clamp(34px, 4.1dvh, 37px)`，对齐真实后端 5 行明细表高度，显著降低 `1280×720` 与 `1440×900` 慢网加载回缩跳动。
- **顶栏窄屏/英文可读性与命中区合规**（`LayoutHeader.css`、`TraceIdInput.vue`）：调整面包屑收缩优先级（上级分组优先收缩，保护末级当前页标题不被挤压）；将顶栏说明图标 `.page-meta__info`、末级标题按钮 `.page-meta__copy-crumb` 与链路粘贴按钮 `.trace-id-input__paste` 命中区统一提升至 `≥24×24px`，并补齐减少动效过渡关闭。
- **移动端复制热区与暗色下划线对比度**（`mobile-common.css`、`CopyableText.vue`）：将移动端 `.m-copy-text` 最小点击高度由 `24px` 提升至 `32px` 并增强暗色模式虚线对比度；放大详情浮层内 `.copyable-text__copy` 复制按钮热区与文本留白。

## 2026-12-23 FE-UX09 第二阶段体验缺陷修复与实页收尾验收

- **文件中心深链与详情排障入口**（`FileList.vue`、`fileListPresentation.ts`、`FileDetailDrawer.vue`、`fileList.{zh-CN,en-US}.ts`）：修复从首页运营概览文件 KPI 跳入 `/files/list?fileStatus=RECEIVED` / `?arrivalToday=1` 时未自动应用筛选的问题；在文件详情抽屉展示文件状态、业务日、链路 ID 与「查看全链路」「查看作业运行」直达入口，补单测与 Chromium 实页回归。
- **我的待办小屏零溢出与 P-06 骨架对齐**（`AttentionQueue.vue`、`TenantDailyProgress.css`）：收敛 `AttentionQueue` 在 1280×720 视口下的行高与内边距（保留 1440×900 基准不变），消除丰富摘要数据下 `.fit-dashboard-viewport` 40px 纵向溢出；对齐 `dp-skeleton__row` 高度至 42px 以减小加载高度跳动。
- **实页浏览器收尾回归**（`e2e/uiux-phase2-closure.spec.ts`）：新增 FE-UX09、FE-D08、FE-H16 确定性 Chromium 实页用例，并复跑 `accessibility-motion.spec.ts`（21/21）、`test:e2e:visual`（6/6）与 `test:e2e:reliability`（14/14）。

## 2026-12-23 决策收口：动效降级、焦点管理、D08 周期说明与租户列表隔离

- **EX02 减少动态效果（无障碍）**：`SidebarStatusPill.vue` 在 `prefers-reduced-motion: reduce` 下按状态关闭侧栏状态脉冲并保留静态圆点/外环（正常动效不变）；`e2e/accessibility-motion.spec.ts` 6 项待决策断言转为正式回归并移除隔离声明。
- **MPickerSheet 焦点管理**：打开时捕获触发控件并聚焦面板（不自动拉起搜索框），Tab 在弹层内循环，Esc/遮罩/选择关闭后归还触发控件；补组件回归。
- **Outbox 320px 键盘焦点可见性**：保留横向滚动与视觉样式，键盘聚焦末项时按 `.m-tabs` 可视区滚动并预留焦点环空间；升级 Harness 为真实键盘 Tab 聚焦并断言末项及焦点环完整可见。
- **D08 周期说明**：保留现有“近 7 个业务日趋势 + 近 8 个业务日滚动平均耗时/SLA”口径，不改后端接口参数；导出中心趋势页明确标注两处统计周期，真实第 8 日数据对账仍待目标环境。
- **租户列表隔离收敛**：`WorkflowDefinitionList.vue`、`JobDefinitionList.vue` 移除 `filters.tenantId`/`tenantIdOverride` 覆盖，统一取当前租户快照；切租户清空旧行/分页并拒绝旧租户迟到响应，补两页租户切换回归。多标签页偏好同步按决策暂缓。
- 关联说明更新：`docs/engineering/ui-interaction-conventions.md`、`mobile-ui-paradigm.md`、`personalization.md`、`data-reactivity-governance.md`、`responsive-layout-governance.md`、`component-showcase.md` 及对应日期报告、[待决策清单](docs/reports/2026-12-23-pending-verification-decisions-backend.md)。

## 2026-12-23 文档新鲜度门禁与过时文档清理

- **文档索引与状态门禁**（`scripts/check-docs-freshness.mjs`、`scripts/lib/docs-freshness.mjs`、`scripts/tests/docs-freshness.test.mjs`、`package.json`、`scripts/local/preflight-changed.mjs`、`scripts/verify-governance.sh`、`.github/workflows/pr-gate.yml`）：新增 `check:docs-freshness` / `test:docs-freshness`，校验工程/报告/审计顶层文档索引覆盖以及索引状态与链接文档完成状态的一致性；接入提交前预检、治理总入口与 PR 纯文档路径。不改变运行时、界面或用户业务行为。
- **过时文档与测试 Harness 说明**（`docs/README.md`、`docs/engineering/README.md`、`docs/engineering/keyboard-shortcuts.md`、`docs/engineering/engineering-maturity-roadmap.md`、`docs/testing/README.md` 等）：修正过期的计划/阶段状态与索引，补齐孤立文档与历史审计标注，并新增 1–10 测试 Harness 地图与相关 Skill 约定；详见 [`docs/reports/2026-12-23-worktree-governance-norms-sedimentation.md`](docs/reports/2026-12-23-worktree-governance-norms-sedimentation.md) 与 [`docs/changelog.md`](docs/changelog.md)。

## 2026-12-23 移动端响应式巡检、主色图标与审批提示收口

- **移动端响应式巡检与联验**（`e2e/ui-invariant-harness.spec.ts`、`e2e/support/mobile-shell-checks.ts`、`e2e/support/ui-harness-mocks.ts`、`e2e/support/mobile-mocks.ts`、`src/router/mobileRouteInventory.ts`）：以路由清单校验覆盖 15 个页面与 2 个重定向，移动端 Harness 补齐权限落点、底栏顺序/选中态与独立离线壳层、壳层几何/安全区/滚动承载、局部横滑/搜索吸顶/弹层焦点/横幅、设备模拟/横竖屏/软键盘/减少动效用例，并补齐确定性 Mock 夹具。未修改 `/m/*` 应用 UI、布局或交互；真实 WebKit/iOS Safari、Android 真机、软键盘、系统字体放大与 PWA 独立壳层仍待目标设备验收。
- **主色预设同步标签页图标**（`src/constants/theme.ts`、`public/app-bootstrap.js`、`docs/engineering/design-tokens.md`）：`applyThemeAccentToDocument` 按主色生成品牌标志 SVG favicon 并同步全部 `rel~="icon"`；首屏 bootstrap 的主色白名单校准为 `sky/violet/terracotta`，与运行时主题及存储隔离兼容。
- **移动审批自审批禁用提示**（`src/views-mobile/MApprovals.vue`）：本人申请不能批准时按钮保留「通过」文案，补充禁用说明 `title` 与卡片状态提示，消除禁用原因被按钮文案替换的问题。
- **评审记录**：新增 [企业运维控制台前端体验对标与差距复核](docs/reports/2026-12-22-frontend-experience-benchmark.md)、[移动端响应式布局整改与联验](docs/reports/2026-12-22-mobile-responsive-verification.md) 与 [控制台 UI/UX 第二阶段评审与治理方案](docs/engineering/ui-ux-governance.md)，并同步文档与报告索引。以上评审未授权 UI 改版；EX02、D08 与真实环境/真机验证边界见报告。

## 2026-12-22 个性化定制与本机偏好重置

- **偏好作用域与重置**（`src/constants/personalization.ts`、`src/utils/personalization.ts`、`src/utils/safeStorage.ts`、`MyAccount.vue`、`MMyAccount.vue`）：账户页新增「偏好与重置」卡片，可恢复默认展示与页面布局偏好，或只清除当前租户与当前账号的已保存筛选；不删除草稿、其他租户数据或登录状态，存储不可用/损坏时安全回退。补四层偏好解析契约与统一安全存储。
- **已保存筛选租户隔离与迁移**（`useSavedFilters.ts`、`AlertList.vue`、`WorkflowRunList.vue`、`JobInstanceList.vue`）：筛选存储升级为租户 + 用户 + 页面作用域，旧格式首次读取幂等迁移并保留原值，重置后不会回流；切换租户/账号自动重载。详见 [执行记录](reports/2026-12-22-personalization.md) 与 [个性化方案](engineering/personalization.md)；租户策略/跨端同步、D08、EX02 仍待决策。

## 2026-12-22 ⑧⑨ 组件展示与性能可观测性工作树集成复核

- **批次集成**：将 ⑧ 组件展示开发入口（`409c00ccc`、`333467855`、`6410cf15a`）与 ⑨ 任务性能采集、长稳/故障注入与发布兼容（`2cff41df0`、`36086d033`）合入 `d4fa53c74`（#536）基线，新增 [集成复核记录](reports/2026-12-22-ux-worktrees-89-integration.md)。复核加固展示页生产隔离守卫、补齐查询栏刷新加载态、清理死样式，并修复搜索失败阶段未取消导致后续刷新误归因；保持现有 UI、交互与业务语义不变，真实环境/回滚演练与 D08、EX02 仍待确认。

## 2026-12-22 性能、长稳与可观测性治理

- **任务性能采集**（`src/utils/taskPerformance.ts`、`vite.config.ts`）：复用 logger/telemetry 记录排障、审批、文件到达的首批数据、搜索到结果、详情可操作与断线重同步阶段耗时/失败率；固定字段含版本/提交/设备/网络，开发全量、生产 25% 抽样、会话上限 120，禁止业务内容/认证/租户标识，采集失败不影响业务。
- **确定性可靠性回归**（`playwright.reliability.config.cjs`、`e2e/performance-*.spec.ts`、`e2e/support/resource-tracker.ts`、`e2e/support/task-performance.ts`、`scripts/report-task-performance.mjs`）：新增长稳资源释放、详情抽屉/手机前后台、SSE 单订阅重连与卸载停流、断网/抖动/503/乱序/部分失败/分块与样式失败用例，以及按版本/设备/网络汇总与基线差值报告。
- **错误恢复与发布兼容**（`src/router/errorHandler.ts`、`public/app-bootstrap.js`、`scripts/check-release-compatibility.mjs`）：补齐旧分块被 SPA HTML 回退时的单次重载、启动期资源失败单次恢复；新增版本/HTML 入口/Service Worker 预缓存/Nginx 缓存策略/上一版回滚目标静态校验与正反例，同步发布与回滚运行手册。
- **门禁与文档**（`AGENTS.md`、`.agents/skills/frontend-testing-ci/SKILL.md`、`.agents/skills/frontend-deploy-runtime/SKILL.md`、`scripts/local/preflight-changed.mjs`、`scripts/verify-governance.sh`、`scripts/ci.sh`、`pr-gate`/`full-ci-gate`、`docs/runbook/ci.md`）：接入定向单测、报告正反例、发布兼容校验与无后端可靠性回归；完整 CI 定时档提供加长长稳轮次与版本化证据 artifact。真实后端、真机/PWA 与隔离环境部署/回滚演练仍未执行，详见 [执行记录](reports/2026-12-22-performance-observability-execution.md)。

## 2026-12-22 交互、视觉与无障碍治理工作树集成复核

- **批次集成**：将 ⑤ 交互并发保护与双端审批枚举解析（`c807fb97b`、`b727f4342`）、⑥ 固定状态视觉基线与 #531 详情返回路径样本（`ced45bc90`）、⑦ 无障碍/动效独立验证（`bd439f774`）合入 `a5344ea16`（#535）基线；新增 [集成复核记录](reports/2026-12-22-ux-worktrees-567-integration.md)。复核补齐 ⑦ 待决策断言的测试隔离声明、⑥ 返回路径用例的空存储自包含设置及 ⑤ 测试的显式 `reactive` 导入，合并同日文档索引；保持 UI、交互与动效现状不变，EX02 与 D08 仍待决策。

## 2026-12-22 无障碍与动效治理（⑦）复核

- **独立断言与验证**（`e2e/accessibility-motion.spec.ts`、`docs/reports/2026-12-22-accessibility-motion.md`）：新增侧栏状态正常动效基线、核心入口减少动效、确认框 Ctrl/⌘+Enter 防穿透、表格键盘巡航/分页焦点归还、缩放等效视口与已消费/重复快捷键验证；记录 EX02 现状复现与候选方案前后计算样式/截图证据。**本树未修改 UI、交互、样式或动效**；EX02 减少动态效果下侧栏脉冲缺陷保留现状，6 项待确认断言以 `test.fixme` 单列、不计通过，候选方案待用户确认后实施。

## 2026-12-22 交互可靠性并发保护与双端枚举一致

- **移动告警并发保护**（`MAlerts.vue`、`useTenantRequestScope.ts`）：单笔关闭/静默/确认按租户与告警 ID 互斥，重复点击不重复提交，单笔与批量动作互斥，失败/取消释放锁；请求作用域支持按动作 key 独立追踪，避免其他告警动作互相取消成功反馈与刷新。
- **桌面审批并发保护**（`GeneralApprovalsTab.vue`）：不同审批单的确认/取消互不作废首次成功后的提示、`changed` 与刷新；租户、操作者与目标变化仍使旧动作失效，单笔与批量提交互斥并按令牌释放锁。
- **双端审批枚举一致**（`GeneralApprovalsTab.vue`）：桌面审批类型、动作与目标类型复用统一 `useEnumLabel` 解析顺序（i18n 词条 → 后端元数据 → 原始值），与移动端一致。
- **验收回归**（`useTenantRequestScope.test.ts`、`ActionContextRisks.test.ts`、`MApprovals.context.test.ts`、`MiniCreateTimezone.test.ts`、`ApprovalList.counts.test.ts`、`MAlerts.context.test.ts`）：补齐 H02/H13/H08/H09/H10/H15/EX01 回归；D08 七日口径核对见 `docs/reports/2026-12-22-interaction-reliability-execution.md`。

## 2026-12-22 建立业务状态视觉回归基线与固定返回路径样本

- **视觉回归基线**（`e2e/visual-regression.spec.ts`、`e2e/support/visual-fixtures.ts`、`e2e/visual-regression.spec.ts-snapshots/`、`playwright.visual.config.cjs`）：固定审批操作列三态、审批查询栏选中/输入态、作业进度条 50%/67%、API Key 不可恢复吊销确认、手机审批叠卡折叠/展开及登录入口基线；通过确定性 Mock、固定语言/主题/视口和禁用截图动画保证稳定，CI 不自动更新基线，人工复核后定向刷新。
- **详情返回路径补验**（`e2e/cross-navigation.spec.ts`、`e2e/support/return-path-fixtures.ts`）：为 Job Instance、Workflow Run、批次日窗口、Job Step 四个返回用例预置固定列表/详情样本；缺样本显式 `test.skip` 并说明原因，已有样本但入口缺失直接失败，实际点击进入详情并返回原列表。作业实例改用现行行内“详情”按钮，不再依赖默认隐藏列链接。
- **文档与复核**：新增 [视觉回归基线与详情返回路径补验](reports/2026-12-22-visual-regression-baseline.md)，记录基线状态、登录基线刷新差异复核、验证结果与真实环境边界；同步更新测试体系说明与报告索引。

## 2026-12-22 组件展示与调试开发入口（FE-UX04）

- **独立开发入口**（`showcase.html`、`src/showcase/`）：新增仅在 `/showcase.html` 可访问的组件展示与调试页，不修改现有 UI、路由、导航、权限或生产请求。AT01–AT06 直接复用真实控件/样式与 Token，覆盖默认、悬停、键盘焦点、禁用、加载、空态、异常、长文案、明暗、中英文、密度与手机触控样例；提供计算样式探针和交互事件计数。
- **业务组合与固定夹具**：审批操作列、审批查询栏、作业进度条、危险确认与手机审批叠卡使用 ⑥ 相同场景 ID 和固定 Mock 夹具（数据版本 `2026-12-22.v1`），覆盖本人申请禁用、只读、部分失败与重试；危险确认仅演示结果，不发送写请求；`showcase.html` 用空写隔离 Storage 隔离真实 `localStorage/sessionStorage`。
- **防退化与交接**：新增 `src/showcase/showcaseBoundary.test.ts` 守护生产入口零引用与场景/盘点完整；新增 `scripts/local/showcase-verify.mjs`（Chromium 78 项断言）验证交互、键盘焦点、减少动态效果、390 视口与隔离。`check:css-tokens` / `check:ui-antipatterns` 负例实测退出码 1 并已恢复；`npm run build` 后 `dist` 无 showcase 资源。证据、截图、⑥/⑩/⑨交接与回退见 `docs/reports/2026-12-22-component-showcase.md` 与 `docs/engineering/component-showcase.md`。

## 2026-12-22 前端公共能力抽取治理

- **公共能力抽取**（`src/utils/`、`src/composables/`、`src/components/`、`src/styles/`）：按前端公共能力抽取方案分批治理，统一审批自助拦截、诊断动作分派、剪贴板写入与降级、路由查询值读取、时间解析、Mermaid 节点 ID 清洗、语言切换、租户安全读取、可选文本归一化、弹窗/抽屉关闭守卫、系统状态页展示与离线恢复、移动端搜索开关、节点草稿提交与加号点击判断等重复逻辑；抽取 AI 选择器触发器与通用横幅基础样式，清理 `.sr-only` 重复声明与 `tokens.css` 中被权威 Token 覆盖的 230 条冗余声明。保持现有页面结构、样式、文案、权限、请求和交互不变；同步补齐移动端审批权限、Trace 查询值、工作流节点 ID/枚举文案、作业状态语义色、工作流运行搜索开关、移动端分享降级与浮层焦点归还等复用，并补充对应单测与实施验证记录。
- **基础控件与原子样式治理**（`src/styles/app.css`、`src/styles/element-override.css`、`src/layout-mobile/styles/mobile-common.css`、工具栏与控件调用方）：实施 AT01–AT06。新增 `.button-row--gap` 收敛 25 个组件/页面中 31 处等价按钮相邻左距并清理重复/无消费者规则；合并移动输入框与下拉 wrapper 基础、暗色、聚焦声明；以全局 `.pill-tabs.single-mode` 维护单模式 Tab 头隐藏并清理重复规则；按语义将胶囊圆角迁入 `--radius-pill` / `--m-radius-pill`（Teleport 场景保留回退值），逐条登记保留的圆点/头像/图形/进度条等 `999px`；提取 `.toolbar-divider` 公共竖线声明，保留四条工具栏 12/14/16/18px 高度和各自颜色、边距与隐藏条件。通过双端计算样式、固定时钟 Mock 截图与按钮/下拉/输入/Tab/Teleport 事件对照验证前后等价（详见 2026-12-22 实施记录与资产），未修改 UI、文案、权限、请求或交互。

## 2026-12-22 收口列表请求失效与分页游标，统一数据加载公共层

- **文件列表切租户与游标快照**（`FileList.vue`、`useCursorList.ts`）：列表、汇总与业务类型查询统一使用当前租户快照；切租户（含空租户）立即失效在途请求并清空行、汇总、选中详情、业务类型与当前/下一页/历史游标，旧请求迟到成功/失败不再覆盖或产生未处理拒绝，失败可重试；未提交的查询草稿不再与旧游标混用，搜索/重置仍按原时机提交快照并重置游标。
- **游标分页工具**（`usePagination.ts`）：分离当前游标、下一页游标与历史栈，响应到达不再自动推进页码，返回首页正确回到初始游标，失败保留历史可重试。
- **列表数据加载复用**（`useLatestListLoad`、`usePagedList`、`useCursorList`、`useLocalList`）：审批、租户与用户、审计、实例、告警、死信/重试、通知、Worker、配置日志等桌面列表统一请求版本、分页状态与本地切片；运维总览、批次日时间表、文件流水线及详情/写流程保留独立编排。
- **验证**：补充 `usePagination`、`useLatestListLoad`、`usePagedList`、`useCursorList`、`useLocalList` 与 `FileList.arrival` 回归测试，全量单测、类型检查与治理门禁通过；真实双租户环境与浏览器截图对照待联验。
- **移动端数据响应式**（`MFileList.vue`、`MSystemStatus.vue`、`MWorkflowRuns.vue`、`useAutoRefresh.ts`、`useInfiniteList.ts`）：文件列表汇总切租户按当前租户快照提交并忽略迟到成功/失败，筛选切换只发一次列表查询；KeepAlive 缓存页失活停止轮询并断开无限列表观察器，切回不立即刷新且不重复计时；系统状态页初始化只请求一次并按请求版本拒绝旧结果，失活后不再重复跳转，离线轮询随可见/激活状态暂停恢复；工作流运行定义缓存与状态计数分别绑定租户与查询版本。

## 2026-12-22 响应式治理深度复核与移动端巡检收口

- **基线保持与响应式边界**（`OpsDiagnostic.css`、`OpsSummary.vue`、`tokens-handoff.css`、`app.css`）：回退非看板页面字号改动；看板交互控件最小命中区与单 Tab 操作区换行仅作用于 ≤1439px；≤1439px 媒体查询恢复原 Token 上下限，日期预设宽度保持原中段/上限仅按方案校正下限。
- **列表与表格**（`FileList.vue`、`ProTable.vue`）：文件列表操作列按当前角色实际 3 项/5 项组合计算宽度；ProTable 区分分页条未挂载与隐藏占位，列显隐/语言变化后同步横向滚动区域语义并清理 rAF。
- **移动端巡检**（`e2e/ui-invariant-harness.spec.ts`、`e2e/support/ui-harness-mocks.ts`）：移动路由覆盖扩至 15 页面 + 2 重定向，补充最终 URL/参数、空正文、底栏 Tab 数量与独立离线状态断言，修正操作审计 Mock 参数契约类型。
- **总览七视图与审批列复验**（`OpsSummary.vue`、`OpsTrendPanel.vue`、`OpsDistPanel.vue`、`OpsExtraPanel.vue`、`OpsQueueSaturationCard.vue`、`OpsDailyPulseBar.vue`、`OpsDailyInsights.vue`、`TenantDailyProgress.css`、`IntakeDigestWarningBar.vue`）：1280×720 下看板容器断点统一收紧到 1040px，七个视图中英文均无外层滚动；≤1439px 补时刻轨道片段最小命中区；Harness 增加看板视口/祖先溢出与通用审批本人待审禁用原因、操作可达性复验；数据/公共冲突文件完成兼容调整。

## 2026-12-21 桌面响应式治理全批落地

- **筛选与优先缺陷**（`DateRangePresetPicker.vue`、`ListPageQueryBar.vue`、`AtomicTaskTypeCenter.vue`、`OperationAuditList.vue`、`FileList.vue`）：日期筛选最小宽度按时区提示与间距求和校正并修复窄容器整组换行；原子节点 JSON 预览不再被 flex 压扁；操作审计筛选恢复可读宽度并收敛列宽；文件列表启用一屏表高保留分页。
- **壳层与响应式基线**（`tokens-handoff.css`、`useResponsive.ts`）：≤1439px 在既有 Token 上下限内收紧侧栏留白、菜单/顶栏间距与工具按钮内边距，保持 1440×900 基线；对齐 1024 侧栏折叠说明。
- **列表公共能力**（`RowActions.vue`、`ProTable.vue`、`rowActions.ts`、`proTableLayout.ts`、`tableColumns.ts`）：行操作分组与列宽估算接入通用审批/文件列表/作业定义；校准并迁移 COL_WIDTH；ProTable 统一页码/游标分页占位、观察分页条重算表高，并为横向滚动表体补充键盘可达区域语义；首批标准列表启用一屏表高，嵌入表保持默认行为。
- **看板与特殊容器**（`OpsSummary.vue`、`fit-dashboard.css`、`useFitDashboardScale.ts`、`JsonPreview.vue`、`element-override.css`）：提取 `.fit-dashboard` 公共层与缩放计算，增加 0.85/11px/24px 下限与自然滚动回退；收敛浮层与 JSON 预览边界。
- **验证与 Harness**（`e2e/ui-invariant-harness.spec.ts`、`e2e/support/ui-harness-mocks.ts`、`docs/reports/2026-12-21-desktop-responsive-acceptance-matrix.md`）：补充稳定性、激活页签、控件命中、日期提示碰撞、JSON 预览压缩、分页出屏、滚动区域语义、看板缩放下限与 R4 矩阵巡检，输出 119 个入口复核矩阵。

## 2026-12-21 修复通用审批操作列文字重叠

- 申请人查看自己的自助申请时，“通过”按钮保持禁用，悬停可查看原因。英文操作列加宽以容纳三个按钮。

## 2026-12-21 控制面板一屏适配

- 桌面端控制面板各页签按可用宽高等比缩小，保留原有卡片布局和操作方式。小屏可同时查看运行明细末列和底部图表。

## 2026-12-21 清理内部文档站仓库相对链接死链

- **文档链接重写**（`tools/docs-bridge/frontend/.vitepress/config.ts`、`docs/engineering/unified-documentation-site.md`）：内部站构建时将指向仓库源码、脚本、e2e 或被 `.docsignore` 排除资料的相对链接按来源仓库改写为 GitHub blob/tree 链接，已发布的文档与静态资源继续使用站内相对链接；内部站死链标记由 1722 降至 0，公开站保持 0，双产物隔离与体积门禁通过。

## 2026-12-21 修复 AI 排查按钮属性透传告警

- **AI 排查按钮属性透传**（`AiTroubleshootButton.vue`）：关闭自动属性继承并将 `class`/样式属性透传到实际渲染的按钮，消除在运维摘要等页面挂载时因多根/条件模板产生的 Vue `Extraneous non-props attributes` 告警；补充定向单测验证透传类名生效。

## 2026-12-21 收口前端复核遗留隐蔽缺陷与契约

- **移动告警与账号请求竞态**（`MAlerts.vue`、`UserAccountList.vue`、`TenantList.vue`）：筛选切换时立即清空旧行并禁用操作，批量/单条写操作在确认前捕获租户与目标并在确认后复核，避免旧筛选或跨租户目标混用；账号与租户列表加载将请求序号传给 `useListLoadState`，旧请求失败不再污染新结果的错误与加载状态。
- **死信/重试与实例号服务端筛选**（`DeadLettersTab.vue`、`RetriesTab.vue`、`api/observabilityQueries.ts`、`api/queries/instances.ts`、`api.generated.ts`）：死信 `sourceId`/`keyword`、重试 `relatedId` 全部下推服务端分页过滤并使用服务端总数；消费后端补齐的 `instanceNo` 精确查询契约并覆盖部分输入行为，重试记录旧租户失败不再污染新租户错误态。
- **SSE 连接稳定性与代次保护**（`useSseAutoReload.ts`）：open 后立即断开不再重置重试计数，连接稳定 10 秒后才清零退避；旧租户迟到的换票 403 不再改写新租户实时状态或降级标记，切换租户/重新启用后重置重试次数与提示。
- **审批与详情交互**（`GeneralApprovalsTab.vue`）：单笔通过与拒绝先查互斥锁再捕获作用域，重复点击不再导致首次成功后丢失提示、changed 与刷新；路由 requester/status 变化关闭详情抽屉并合并为一次带错误处理的加载。
- **键盘交互复核收口**（`useKeyboardShortcuts.ts`、`keyboardActions.ts`、`keyboardPreferences.ts`、`WorkflowDesigner.vue`、`DetailDrawer.vue`、`CommandPalette.vue`、`KeyboardShortcutsModal.vue`、`ShortcutPeekOverlay.vue`）：表格巡航按焦点表/容器分页器绑定并使用稳定行 ID 跟踪活动行，多表场景不再跨表回退，详情关闭归还触发行；设计器快捷键改走统一分派并阻断弹层、已消费事件与长按重复，Esc 逐层退出；主题/语言命令面板入口与 Alt+T/L 共用执行器与提示，速查、长按透视与执行逻辑共用动作声明并按当前可用性过滤，新增可持久化的单字符快捷键与长按 Alt 提示偏好（命令面板可切换）。

## 2026-12-21 完善作业向导实时摘要、草稿通知收口与页面布局细节

- **作业向导交互升级**（`JobDefinitionWizard.vue`、`JobWizardLiveSummary.vue`、`JobDefinitionWizard.css`）：新增实时配置概览与向导进度摘要，支持侧栏折叠状态持久化（`storageKeys.json`），并补齐全高画布页面的布局高度链（`DefaultLayout.vue`）。
- **草稿恢复提示与通知中心**（`DraftRecoveryBanner.vue`、`DraftRecoveryBanner.test.ts`、`useDraftNotices.ts`、`NotificationCenter.vue`）：草稿提示支持收起至通知中心并统一恢复/丢弃反馈，补齐定向单测与相关 E2E 断言。
- **页面细节与回归**（`ProTable.vue`、`useLocalPreference.ts`、`useOpsSummary.ts`、`AtomicTaskTypeCenter.vue`、`AtomicRuntimePanel.vue`、`AiGovernanceSummaryCard.vue`、`TenantPackageImportWizard.css`、`WorkflowDesigner.css`）：收敛列表偏好、运维摘要与原子任务面板样式和状态展示，同步更新交互约定文档与相关回归测试。

## 2026-12-21 修复文档站导航并按角色重组文档站导航与 AI 文档

- 修复使用指南跳转平台内部文档时重复添加 `/docs` 的问题，按各站实际路径检查链接，避免将内部站有效入口标记为失效。修正视觉重设计与指南底部的工程资料指引，本地控制台兼容旧首页链接，支持直接打开分卷页面。
- **按角色重组文档导航**（`scripts/lib/docs-nav.mjs`、`tools/docs-bridge/frontend/.vitepress/config.ts`、`theme/DocsPlatformNav.vue`、`scripts/docs-prepare.mjs`）：顶部导航按「使用指南」（8 项）与「平台内部文档」（8 分组）重组，侧栏补齐角色页面矩阵与运维工具；公开站「平台内部文档」入口改为平台角色探测通过后加载受保护的 `/docs/internal/internal-nav.json`，租户角色不显示且公开产物不包含内部文档页面路径与导航清单内容；内部站生成并展示完整 8 分组导航。
- **AI 文档三分**（`docs/user-guide/ai-assistant.md`、后端内部文档）：公开站 AI 助手页面改为面向所有已登录用户的使用指南，覆盖提问、诊断失败作业、上下文、会话分享与使用限制；AI 运维与治理、AI 技术架构移至平台内部文档，AI 知识库同步按知识分类过滤权限。

## 2026-12-21 前端交互外壳、复核整改与页面打磨

- **交互外壳与治理基础**：新增控制台「更新日志」抽屉与 `npm run release:note` 草稿脚本；完善快捷键体系（G 连续导航、长按 Alt 透视、历史导航提示、复制当前页链接、主题色系）；统一四层语义排版、表格列宽 Token 与 Tooltip 明暗/方位规范；表单弹窗/抽屉补充未保存离开确认与焦点归还，新增悬浮批量操作条、复制/新鲜度/焦点退出等共享组件，并更新发布与 UI 审查 Skill。
- **日期/编码与隐蔽缺陷复核整改**：补齐移动端业务日计算与文件名/作业编码/Trace ID 显式识别、审计报表末微秒导出、AI 诊断时间与会话分组时区、统一日期时间与编码校验工具；修复配置包下载租户绑定、移动告警筛选竞态、移动审批互斥重验、用户账号请求乱序/重置/刷新失败、死信与重试服务端分页、SSE 重连与权限监听、轮询/审批徽章/导出中心跨租户竞态，并新增 2026-12-20 两轮复核报告。
- **页面视觉与诊断/运维打磨**：落地四层语义排版、Tooltip 方位/明暗规范与表格列宽门禁（新增固定列误用 `min-width` 守卫）；优化运维诊断卡片、运维首页与批次日/租户进度视图、告警/Worker/配额等操作区与多个表单/抽屉布局，新增消化风险 AI 解读，完善诊断事实摘要与恢复指引、工作流设计器与共享列表视觉。

## 2026-12-20 重设计诊断底部与批量开户拖拽上传，升级代码字体为 JetBrains Mono 并补齐演练状态词条

- **诊断面板底部重设计**（`JobInstanceDiagnosisPanel.vue`、`jobInstanceDiagnosisPanel.css`、`DiagnosisFeedbackBar.vue`）：关联知识参考卡片增加图标徽章与等宽编号标签，反馈栏收进圆角浅底容器并紧邻排布提示语与评级按钮，状态提示与只读声明统一收口。
- **等宽代码字体升级**（`package.json`、`main.ts`、`tokens-handoff.css`、`reset.css`、`JsonPreview.vue`）：将 `@fontsource/ibm-plex-mono` 替换为开源可商用的 `@fontsource/jetbrains-mono`（SIL OFL-1.1），全局 `code/pre/kbd/samp` 与 JSON 预览关闭连字，并同步 SBOM 与第三方许可证清单。
- **批量开户弹窗改版与词条补齐**（`UserBatchProvisioningDialog.vue`、`userBatch.*.ts`、`enums.*.ts`、`e2e/user-batch-provisioning.spec.ts`）：初始空态升级为「标准模板说明条 + 拖拽上传区」两步引导，补齐 `SUCCESS_DRY_RUN` / `FAILED_DRY_RUN` 中英文词条并同步更新 E2E 用例。

## 2026-12-19 补齐业务可运营性 O2/O3/O4/O5 双角色 Chromium 联验

- **业务可运营性 E2E**（`e2e/operability-o2-o6-cards.spec.ts`）：覆盖 `ROLE_TENANT_USER`（值班员）与 `ROLE_AUDITOR`（只读）双角色下首页 7 张业务日卡片权威口径、O5 消化预警估算依据展示，以及点击「今日等待中」「已发未回执」深链跳转与 `/api/console/queries/file-dispatches` 服务端筛选透传。

## 2026-12-19 收口前端表单 P3 排布与提示样式

- **表单 P3 收口**（`AlertRoutingPanel.vue`、`MaintenanceSettings.vue`、`InitialTenantSetup.vue`）：`AlertRoutingPanel` 的 `lg` 抽屉「匹配条件」分节改为 `:columns="3"` 消除第 3 项半行留白；`MaintenanceSettings`（`.mt-hint`）与 `InitialTenantSetup`（`.initial-setup__hint`）统一收口为全局 `.field-hint` 并移除冗余样式。
- **字体合规 P3 决策关闭**：确认 `WorkflowMermaidViewer.downloadSvg()` 已仅导出开源/通用无衬线栈，内部运维控制台不引入多 MB 中文字库。

## 2026-12-19 收口业务可运营性审查 O1/O2/O4/O5 剩余缺口（服务端待回执分页筛选、结果生效真实聚合与容量估算透明化）

- **O2 服务端分页筛选**（`filePipelineQuery.ts`、`FilePipelineObservability.vue`、`FilePipelineDispatchesTable.vue`）：`queryFileDispatchPage` 透传 `dispatchStatus`/`receiptStatus` 参数给后端分页接口，消除前端仅过滤当前页导致的跨页漏显与 `total` 失真，并补齐 `filePipelineQuery.dispatchFilter.test.ts` 单测。
- **O1/O4/O5 首页权威聚合接入**（`OpsSummary.vue`、`IntakeDigestWarningBar.vue`、`api.generated.ts`）：接入后端 `succeededPendingEffective`、`completedEffective` 真实结果生效聚合（激活真实日结就绪度百分比），并同步容量估算依据字段类型。

## 2026-12-19 整改运营看板权威指标、消除四层状态跨层推断并统一恢复指引事实源

- **权威业务日指标与消化预警透传**（`OpsSummary.vue`、`BusinessDayOpsOverviewCard.vue`、`IntakeDigestWarningBar.vue`）：改为直读后端 `ConsoleOpsSummaryResponse` 按当日业务日聚合的 `notStartedJobs` / `waitingJobs` / `sentPendingReceiptCount` 与 `intakeDigest`（前端不再二次重算预警等级）；将「等文件」更正为准确的「今日等待中」，对尚未聚合的「已成功未生效」与「日结就绪度」诚实展示 `—`。
- **四层状态严格证据驱动**（`fourLayerStatus.ts`、`JobInstanceDetail.vue`、`BatchDayGovernanceDrawer.vue`）：移除由执行成功推断结果生效、由 `bizDate` 推断业务日 `OPEN` 的跨层推断，缺权威证据时统一显示「未采集/未知」。
- **恢复指引单一事实源**（`RecoveryPlaybookCard.vue`、`JobInstanceDiagnosisPanel.vue`、`aiDiagnosisHarness.ts`）：优先渲染后端诊断 Harness 下发的权威 `recoveryGuidance`。

## 2026-12-19 支持人工文件接入分片上传与断点续传

- **大文件分片上传与断点续传**（`src/api/file.ts`、`src/views/file-center/chunkedFileUpload.ts`、`useChunkedFileUploadState.ts`、`FileUploadProgressPanel.vue`、`FileList.vue`）：为文件中心人工上传大文件新增分片上传、本地会话恢复、暂停/继续与进度面板，同步更新 `api.generated.ts`、`storageKeys.json`、中英文文案及 `chunkedFileUpload.test.ts` 单测。

## 2026-12-19 落地 P0/P1 运营清晰度与排障升级（四层状态、异常恢复指引、快捷场景模板、业务日运营与消化预警）

- **P0 四层业务状态区分**（`FourLayerStatusStrip.vue`、`fourLayerStatus.ts`）：在文件交付列表（合并交付确认语义与回执码列并补齐筛选）、作业实例详情与业务日治理抽屉接入「执行完成 / 结果有效 / 交付确认 / 日结完成」四层展示，明确区分 `Dispatch SENT + Receipt PENDING` 为「已发待回执」。
- **P0 异常恢复操作指引**（`recoveryDecisionTable.ts`、`RecoveryPlaybookCard.vue`）：固化 8 类典型异常确定性决策表并接入 `JobInstanceDiagnosisPanel.vue`，与后端 Console AI 诊断 Harness 共享同一套规则编码。
- **P1 日常配置入口与运营看板升级**（`TenantPackageScenarioSelector.vue`、`BusinessDayOpsOverviewCard.vue`、`IntakeDigestWarningBar.vue`）：新增 5 个高频场景一键预设、紧贴首屏的紧凑单行业务日全局运营指标条与「预计消化耗时 vs 业务截止时间」三级预警。

## 2026-12-19 实现产品使用指南与平台内部文档的 VitePress 双产物角色隔离（R4）

- **双产物隔离构建**（`scripts/docs-prepare.mjs`、`scripts/docs-build.sh`、`tools/docs-bridge/frontend/.vitepress/config.ts`）：将文档站拆分为独立构建的公开使用指南产物（`base=/docs/`，仅含 `frontend/user-guide/` 与独立 `assets/`、`hashmap.json`、全文搜索索引）与平台内部文档产物（`base=/docs/internal/`，含 `backend/`、`architecture-diagrams/` 与工程/运维文档），配合后端 `DocsAccessPolicy` 阻断租户角色访问 `/docs/internal/**` 及其静态资源与搜索索引。
- **构建产物隔离门禁与注册表同步**：新增 `scripts/check-docs-isolation.mjs` 在 `npm run docs:build` 自动扫描公开产物目录确保零内部文档路径/索引泄漏；`docsRegistry.ts` 将内部研发/运维文档键切换至 `internal/backend/...` 并更新单测。

## 2026-12-18 优化租户配置包导入向导交互、字段填写说明抽屉与 DetailDrawer 头部插槽

- **`DetailDrawer.vue` 头部插槽透传**：新增可选 `#header` 插槽透传，支持业务抽屉自定义标题区排版。
- **配置表字段填写说明抽屉与导入向导打磨**：重构 `TenantPackageGuideDrawer.vue` 视觉排版与单测（`TenantPackageGuideDrawer.test.ts`）；为 `TenantPackageImportWizard` 与 `TenantPackageScenarioSelector` 补齐分按钮 `loadingKind` 加载态、中英文文案调整及底部动作栏贴底自适应布局，并补齐 `TenantPackageImportWizard.test.ts` 回归单测。

## 2026-12-18 优化全站抽屉与弹窗紧凑排版、表格小巧化与防多重滚动条

- **全局浮层紧凑密度与防撑破**（`src/styles/element-override.css`）：为 `.el-dialog__body` 与 `.el-drawer__body` 统一加装 `overflow-x: hidden`、子容器 `min-width: 0; max-width: 100%`、适当收敛正文字号（`12–13px`）、浮层内表格小巧化（`12px` 正文 / `11.5px` 表头 / 紧凑单元格内边距与小号标签按钮）、`el-descriptions` 固定表宽与长字段自动折行及 `<pre>` 自动换行，并同步回写 `docs/engineering/ui-interaction-conventions.md`。
- **9 处超宽/多重滚动浮层精准治理**：`FormDialog` 新增 `xl` 档位；升级 `QueueConfig` 节假日抽屉（`480px → 680px`）、`BatchDayReplay` 区间明细抽屉（`520px → 660px`）与 `ConfigReleaseList` 治理目录抽屉（`760px → 920px`，移除冗余 `height` 双重纵滚）；升级 `FileAuditDialog`（移除多余固定高度）、`UserBatchProvisioningDialog` 与 `WorkflowBulkTriggerDialog` 至 `xl` 档位并收敛列宽；同步校准 `JobInstanceList`、`TenantCopyConfigDialog`、`OidcIdentityBindingsDrawer` 与 `BatchDayReplay` 预演表格列宽及 `size="small"`。

## 2026-12-18 深度打磨 AI 流式输出平滑度并修复配置包导入向导布局与子组件样式

- **AI 流式输出深度去闪烁（桌面端 + 移动端共享）**：`aiMarkdown.ts` 新增流式表格表头/分隔线预补全与孤立 Markdown 起始符（`###` / `**` / `~~` / `` ` `` / `[`）暂缓渲染；`AiMessageContent.vue` 将复制按钮改为绝对定位悬浮渐显消除结束瞬间首行回流、精准定位列表末项呼吸圆点光标并对历史段落启用 `contain: layout style`；`useAiChatSession.ts` 升级至 `16ms`（~60fps）渐进平滑步长；`useAiAutoScroll.ts` 追踪 `lastScrollHeight` 防止步骤条收缩误解绑贴底跟随。
- **租户配置包导入向导布局与样式修复**：将 `TenantPackageUploadChecklist.vue` 调整为底部通栏三列保障卡片并让右侧上传区全宽等高撑满；为 `TenantPackageUploadChecklist.vue`、`TenantPackageErrorRowEditor.vue`、`TenantPackageApplyResult.vue` 补齐遗失的 `<style scoped>` 样式。

## 2026-12-18 修复全站表单布局、抽屉溢出与校验报错遮挡（P1/P2 治理）

- 修复 `FormSection` 双列奇偶选择器在含整行字段节下误推末尾开关、折叠分节标题负外边距导致横向溢出、`NotificationWebhooksTab`/`QuotaPanel`/`AlertRoutingPanel` 3 列抽屉宽度不足折列及 `BatchDayReplay` 区间重跑表单改用 `FormDrawer size="lg"` 等 4 项 P1 问题。
- 修复 `TenantFormDialog` 开关卡片样式丢失、独立整页 `label-position="top"` 表单校验报错遮挡提示，以及将 `DryRunPlanDialog`/`ConfigReleaseList`/`TenantBatchCreateDialog`/`InitialTenantSetup` 统一收口到 `FormDialog`/`FormSection`，同步归档 `docs/reports/2026-12-18-frontend-form-ui-audit.md` 并更新 `docs/engineering/ui-interaction-conventions.md`。

## 2026-12-18 统一全站桌面表格列宽基准并新增列宽治理门禁

- 补充 `docs/engineering/ui-interaction-conventions.md`「表格列宽与多屏自适应规范」，将 `DatetimeColumn` 默认定宽由 `160px` 调整为 `168px`，并统一校准全站 51 个桌面表格视图的业务日、时间戳、时间区间、状态列、短计数/短枚举列及操作列宽度，覆盖 1280px / 1440px / 1920px 三档视口防截断与防留白。
- 新增 `scripts/check-table-widths.mjs`（`npm run check:table-widths`）自动化扫描 117 张桌面表格，零违规放行。

## 2026-12-18 同步后端 `/api/console/auth/check` 403 响应 OpenAPI 生成类型

- 配合后端 `batch-platform#1616`（`/docs/*` 两层路径鉴权），重新生成 `src/types/api.generated.ts` 补齐 `/api/console/auth/check` 的 `403` 响应契约。

## 2026-12-18 优化 AI 助手交互细节、系统状态页与全局 UI 交互规范

- 优化 AI 助手浮窗、欢迎卡片、输入区、上下文横幅、流式步骤、诊断卡片与移动端抽屉的交互和视觉细节，并同步更新 `docs/engineering/ui-interaction-conventions.md` 与中英文词条。
- 优化 `SystemStatusPage`、`MSystemStatus`、`CommandPalette`、`ErrorBoundary`、`BatchDayReplay`、`WorkflowDesigner`、`TriggerNextFirePreview` 与 `errorToast` 的细节呈现与交互反馈。

## 2026-12-18 新增 AI 助手用户指南并同步文档站侧栏与帮助注册表

- 新增面向所有控制台用户的 `docs/user-guide/ai-assistant.md`（覆盖使用方式、能力边界、数据脱敏与租户权限隔离说明），并在 `docs/user-guide/README.md`、VitePress 侧栏配置 `tools/docs-bridge/frontend/.vitepress/config.ts` 与 `src/components/common/docsRegistry.ts` 中登记入口。

## 2026-12-18 修复 Playwright E2E `addInitScript` 闭包引用 `STORAGE_KEYS` 与 AI 持久化实测兼容

- 修复 11 个 Playwright E2E 文件共 12 处 `page.addInitScript` 直接闭包引用模块变量 `STORAGE_KEYS`（浏览器上下文报错 `_storage is not defined`）的问题，统一改为显式参数传入 `addInitScript((keys) => ..., STORAGE_KEYS)`。
- 修复 `e2e/ai-live-persistence.spec.ts` 在真实 Chromium 下的 SSE 响应体读取兼容（改为校验界面终态与会话列表接口获取 `sessionId`）、刷新后自动展开收起的会话侧栏以及 `textContent` 口径对齐，并在最新前后端主干实测通过。

## 2026-12-18 清理显式商业系统字体名并收敛全仓手写 font-family 到设计 Token

- 按 `docs/reports/2026-12-18-frontend-font-compliance-audit.md` 完成 P1 与 P2 整改：
  - 将 `src/styles/tokens-handoff.css`（`--font-sans`）、`src/charts/echarts.ts`（`FONT`）与 `src/layout-mobile/styles/mobile-tokens.css`（`--m-font-sans`）改为通用系统与开源 CJK 回落栈，移除 `Microsoft YaHei`、`Hiragino Sans GB`、`Helvetica Neue`、`SF Pro`、`PingFang SC` 等显式商业系统字库名（零体积增加）。
  - 将移动端 7 处无衬线手写 `font-family` 收敛为 `var(--m-font-sans)`，桌面 9 处等宽手写 `font-family` 收敛为 `var(--font-mono)`，并将 `--m-font-sans` / `--m-font-mono` 统一指向全局 `--font-sans` / `--font-mono`，实现桌面、图表与移动端全站字体单一事实源。

## 2026-12-17 AI 流式渲染、滚动跟随、Mermaid 横向流程图与诊断面板对比度优化

- **块级增量流式 Markdown 渲染与语法自愈**：`AiMessageContent.vue` 与 `src/utils/aiMarkdown.ts`（含 `aiMarkdown.test.ts`）新增 `splitMarkdownBlocks` + `blockHtmlCache` + `v-memo` 冻结已闭合块 DOM，并对末尾流式残段执行 `healStreamingMarkdown` 自动补齐未闭合代码围栏与行内语法，消除流式输出期间整段重绘闪烁与半截露码。
- **动态步长平滑吐字与零延迟滚动让权**：`useAiChatSession.ts` 引入 `computeSmoothStep` 按缓冲长度自适应释放字符；`useAiAutoScroll.ts` 与 `AiChat.vue` 绑定 `wheel` / `touchstart` / `touchmove` 及 `scrollTop` 上移检测，用户主动回看历史时 0ms 释放贴底跟随，滑回底部 `48px` 内自动恢复。
- **Mermaid 流程图默认横向与可读性优化**：`AiMermaidBlock.vue` 对含方向声明的流程图默认强制转为横向（`LR`，保留手动「切为纵向」切换），横向模式下解除 `max-width: 100%` 强压并配合容器横向滚动，保证多节点流程图文字清晰可读。
- **进度计时与诊断面板可读性打磨**：`AiStreamSteps.vue` 为耗时展示补齐 `Timer` 图标，`aiMessagePresentation.ts` 优化消息结构化呈现，`jobInstanceDiagnosisPanel.css` 将状态文字统一校准为高对比度语义文字令牌（`--color-primary-text` / `--color-warning-text` / `--color-success-text`）。

## 2026-12-17 补齐全站 30 处缺失的国际化词条并新增静态引用存在性门禁

- 补齐 `ShardCatalogList`、`TenantPlacementList`、`workerRelatedLinks`、`TenantList`、`ConfigSecretsTab`、`JobDefinitionDetail`、`JobDefinitionTaxonomy*`、`BatchDayReplay`、`SelfServicePanel`、`StrongPasswordInput`、`useCopy` 与 `Calendar/Window` 表单校验等 30 处缺失的中英文词条（21 个新 key，中英文 1:1 对齐），消除按钮、列头与状态胶囊裸露原始 key 的问题。
- 强化 `scripts/check-i18n-messages.mjs`（`npm run check:i18n`），新增对 `src/` 静态 `t('...')` / `labelKey` / `titleKey` / `descriptionKey` / `emptyKey` 引用的存在性校验，防止缺失词条回流。

## 2026-12-17 全站表格列宽实测巡检修复（零横向溢出、零按钮与胶囊裁切）

- 基于 `dev-console-demo-ui` 真实数据对全站 64 个桌面路由/56 张表格在 `1280×720` 与 `1440×900`（中英文）下做实测 DOM 巡检，修复 7 处列宽与裁切问题：
  - `DeadLettersTab.vue` 放宽操作列宽避免右侧按钮裁切；`AiAuditList.vue` 补齐 `DIAGNOSIS_RANKING` / `CHAT_OPS` 中英文枚举词条并收口列宽消除 1280px 横向溢出与分类胶囊裁切。
  - `OperationAuditList.vue` 优化英文 `Params` 表头折行与动作标签列宽；`UserAccountList.vue` 放宽角色列避免长角色胶囊溢出。
  - `GeneralApprovalsTab.vue`、`SchedulerSnapshot.vue`（策略页签）与 `NotificationTerminalDeliveriesTab.vue` 收口默认列宽总和至 `1280×720` 无横向滚动条。

## 2026-12-17 优化首页待办关注队列卡片布局并精简中英文 README

- 优化 `AttentionQueue.vue` 卡片与单项横排布局（左侧色条、单项横向紧凑排列、操作胶囊背景与移动端响应回退）。
- 按克制产品风格重构根 `README.md` 与 `README.en.md`，突出定位、核心能力、快速开始与文档导航。

## 2026-12-17 前端架构边界治理与大组件拆分（FE-1～FE-5）

- 将 38 个 AI 业务组件/样式/单测从 `src/components/common/` 迁至 `src/components/ai/`，并将 `AiAuditDetailDrawer.vue` 从 `src/views/system/components/` 迁至 `src/components/ai/`；将 11 处跨视图直引的共享组件与纯工具下沉至 `src/components/<domain>/`、`src/composables/` 与 `src/utils/`，实现 `views/*` 跨目录零直引。
- 抽取 `src/types/aiAssistant.ts`、`src/utils/aiDiagnosisRoute.ts`、`src/api/appRuntimeBridge.ts` 与 `src/utils/tenantContext.ts` 桥接回调，彻底清零 `src/api/` 与 `src/utils/` 对 `@/stores/` 的反向依赖，并在 `scripts/check-architecture.mjs` 补齐 3 条静态架构守卫防回流。
- 拆分 `SystemStatusPage.css`（`SystemStatusPage.vue` 1,347 → 626 行并退出 `maintainability-baseline.json`）、`TenantPackageApplyResult.vue`（`TenantPackageImportWizard.vue` 1,197 → 1,070 行）、`useMobileSheetGesture.ts`（`AiAssistantLauncher.vue` 1,842 → 1,659 行并收紧基线至 1,680）与 `useAiChatExport.ts`（`AiChat.vue` 1,807 → 1,770 行）。

## 2026-12-17 修复最近 15 次 PR 复核发现的 AI 诊断、会话深链、配置包向导与横幅问题

- 修复 `JobInstanceDiagnosisPanel` 默认 `JOB_INSTANCE` 诊断/排序漏传 `tenantId` 与「AI 辅助排序」按钮未按可选检查项数量判断的问题（`FE-PR15-AI-01`），以及 `KeepAlive` 下 `/system/ai-chat?session=` 深链被旧缓存会话覆盖的问题（`FE-PR15-AI-02`）。
- 补齐 `DiagnosisFeedbackBar` 写冻结守卫、焦点环与移动端触控热区，补全 5 个后端降级/门控原因码中英文词条，`formatTimestamp` 复用 `fmtDatetime`，`OpsSummary` 刷新联动日报诊断面板，移动端自动映射或隐藏桌面 `targetRoute`（`FE-PR15-AI-03`）。
- 修复 `TenantPackageImportWizard` 失败行在线保存缺少 `409 STATE_CONFLICT` 预览令牌自愈与写冻结/权限守卫，`TenantPackageErrorRowEditor` 锁定 `readOnly` 列并移除固定枚举下拉的 `allow-create`（`FE-PR15-UI-01`）；修复 `NoTenantBanner` 选定租户再清空后未重置关闭状态的问题（`FE-PR15-UI-02`）。

## 2026-12-17 升级 Vite 修复安全漏洞并补齐移动端与三租户导入向导 E2E

- 升级 `vite`（`^8.3.8`，锁至安全补丁）及 `overrides.vitepress.vite`（`^6.4.6`），修复 `GHSA-p4f5-76q4-ffq7` 严重漏洞并同步 `docs/compliance/sbom.json` 与 `docs/compliance/THIRD-PARTY-LICENSES.md`。
- 补齐 `MUI-01` / `MUI-03` / `MUI-08` 移动端 E2E 回归（`e2e/mobile-accessibility.spec.ts`）与 `ta` / `tb` / `tc` 三租户配置包浏览器导入向导 E2E（`e2e/excel-import.spec.ts`），同步更新 `docs/backlog/frontend-ui-acceptance-2026-11-02.md` 并新增 `.rgignore` 降低归档文档检索噪声。

## 2026-12-16 补齐配置发布/运行日报诊断、结构化反馈与单租户 AI 治理汇总（FE-AI-H08～H11）

- `aiDiagnosisHarness` 新增配置发布差异/Dry-run（`getConfigReleaseDiagnosisHarness` / `requestConfigReleaseDiagnosisRanking`）、运行日报交接（`getDailyHandoverDiagnosisHarness` / `requestDailyHandoverDiagnosisRanking`）、结构化有效性反馈（`submitDiagnosisFeedback`）与单租户 AI 治理汇总（`getDiagnosisGovernanceSummary`），同步 OpenAPI 生成类型与 `aiDiagnosisLabels` 中英文词典。
- `JobInstanceDiagnosisPanel` 扩展 `CONFIG_RELEASE`（支持 `compareReleaseId` 与 `versionKey` 版本变更作废旧诊断）与 `DAILY_REPORT`（独立于报表导出），并内嵌 `DiagnosisFeedbackBar` 受控枚举反馈条（零自由文本输入，失败不阻塞阅读）；挂载至桌面 `ConfigReleaseList.vue`（差异弹窗与详情抽屉）、`OpsSummary.vue`（今日运行页签）及移动端 `MJobInstanceDetail.vue`、`MWorkflowRunProgress.vue`。
- 新增 `AiGovernanceSummaryCard.vue` 并挂载至 `AiAuditList.vue`（AI 审计页），按月展示当前租户本地费率估算费用、预算/预占、诊断反馈有效率与审计裁决分布，严格区分估算费用与实际账单且不暴露提示正文、技能路由或其他租户数据。
- 新增显式 opt-in 实端 E2E：`e2e/ai-live-diagnosis-h08-h11.spec.ts`（`E2E_AI_HARNESS_LIVE=1`）覆盖 H08–H11 真实后端与 PostgreSQL 全链路，`e2e/ai-live-concurrency-and-ratelimit.spec.ts`（`E2E_AI_CONCURRENCY_RATELIMIT=1`）覆盖受控回环模型桩下的并发多会话后台流隔离（`FE-AI-3`）与 429 限流故障恢复（`FE-AI-4`）；同步拆分 AI 会话交接/交互 composable 并完成双仓复核问题修复（`CONV-FE-01`、`CONV-FE-02`）。

## 2026-12-16 租户配置包导入向导上传区视觉优化与预检清单子组件拆分

- 优化 `TenantPackageImportWizard` 与 `TenantPackageScenarioSelector` Step 1 上传与场景选择视觉层级，补充中英文引导词条。
- 抽取上传前预检清单为独立子组件 `TenantPackageUploadChecklist.vue`，使 `TenantPackageImportWizard.vue` 回落至 1171/1200 行维护性预算内。

## 2026-12-16 顶栏提示横幅自愈修复与系统状态离线面板改版

- `NoTenantBanner.vue` 修复按 `res.pageNo * res.pageSize < res.total` 判定分页尾页（消除超过 50 租户时误判篡改租户与 `TS2339`），补充异步切租户竞态校验、`applyTenant` 草稿守卫与免租户页冷启动懒加载；同步精简 `DegradationBanner` / `AutoDismissBannerActions` 横幅交互。
- `SystemStatusPage.vue` 排除 `KeepAlive` 缓存并重构 `SystemStatusOfflinePanel.vue` 离线诊断面板，补齐状态概览 `aria-label` 国际化词条（`systemStatus.kpiOverviewAria`）与 `@media (prefers-reduced-motion: reduce)` 动效降级。

## 2026-12-14 租户配置包导入向导支持失败行在线编辑与导出增强

- `TenantPackageImportWizard` 新增 `TenantPackageErrorRowEditor` 与 `tenantPackageErrorEditor` 逻辑模块，支持导入校验失败行在线修正并重新提交；同步更新 `tenantPackageExcel` 客户端与中英文词条并补齐 30 条单元测试。

## 2026-12-14 补齐死信任务与文件/DQ 确定性诊断面板（FE-AI-H07 完结）

- `aiDiagnosisHarness` 新增 `getDeadLetterDiagnosisHarness` / `requestDeadLetterDiagnosisRanking` 与 `getFileRecordDiagnosisHarness` / `requestFileRecordDiagnosisRanking`，同步 OpenAPI 生成类型与 `aiDiagnosisLabels` 死信/文件/DQ 全量中英文字典。
- `JobInstanceDiagnosisPanel` 扩展 `targetType="DEAD_LETTER" | "FILE_RECORD"`，通过 `SplitDetailInspector` 新增的 `#detail-extra` 插槽挂载至 `DeadLettersTab.vue` 死信详情，并挂载至 `FileDetailDrawer.vue` 文件详情抽屉；同步更新 `FE-AI-H07` 验收台账。

## 2026-12-14 工作流运行诊断面板接入与侧栏收缩体验优化

- 接入工作流运行只读诊断 Harness（`FE-AI-H07`）：`aiDiagnosisHarness` 新增 `getWorkflowRunDiagnosisHarness` / `requestWorkflowRunDiagnosisRanking`，同步 OpenAPI 生成类型与 `aiDiagnosisLabels` 工作流字典，`JobInstanceDiagnosisPanel` 扩展 `targetType="WORKFLOW_RUN"` 复用并挂载至 `WorkflowRunDetail.vue`；同步更新 `FE-AI-H01`～`FE-AI-H07` 验收台账。
- 优化 `LayoutSidebar` 左右收缩体验：侧栏折叠为窄图标栏时自动收起所有上下分组并移除冗余的折叠态双箭头与组右侧小箭头，点击分组图标自动展开侧栏并展开对应分组。

## 2026-12-13 运行诊断面板联调修复与 UI 信息架构打磨

- `aiDiagnosisHarness` 请求自动透传当前活跃租户 `tenantId`（支持显式覆盖），修复平台管理员/审计员切换租户后请求诊断接口报 `400 租户参数缺失` 的联调问题；同时补齐后端 `FactAvailability` 全量枚举（`NOT_COLLECTED` / `UNAUTHORIZED` / `TIMED_OUT` / `STALE` / `CONFLICT`），避免将未采集事实误显为「已过期」。
- 新增 `src/utils/aiDiagnosisLabels.ts` 字典映射并重构 `JobInstanceDiagnosisPanel` 视觉与信息层级：顶部展示诊断摘要芯片，双栏优先呈现「规则发现」与「建议只读检查项」，证据引用自动解析为可读标签，事实卡片统一单行防换行错位，样式拆分为 `jobInstanceDiagnosisPanel.css` 满足单文件可维护性门禁。

## 2026-12-13 诊断面板排序改走 CSRF 保护的 POST 接口

- `aiDiagnosisHarness` 拆分只读事实卡与排序调用：`getJobInstanceDiagnosisHarness` 不再携带 `rankingRequested`（后端 `GET` 已收敛为零模型外发、零预算预留的只读入口），新增 `requestJobInstanceDiagnosisRanking` 调用 `POST /api/console/ops/job-instances/{instanceId}/diagnosis-harness/ranking`，复用场景参数与取消信号，并按后端 fail-closed 要求携带 `Idempotency-Key`。
- `JobInstanceDiagnosisPanel` 的「AI 辅助排序」改为请求 POST 排序接口，保持取消、超时、受控降级与迟到响应丢弃语义；同步重新生成 `src/types/api.generated.ts` 并更新单测。

## 2026-12-13 作业实例诊断面板状态切换刷新与干跑失败对齐

- `JobInstanceDiagnosisPanel` 将实例状态与有效诊断场景纳入 `watch` 上下文版本控制，同一实例从 `RUNNING` 推进为 `FAILED` 时立即中止旧请求、清理旧诊断与排序态并重新拉取 `JOB_FAILED` 事实（P2-04）。
- 将 `FAILED_DRY_RUN` 纳入 `JOB_FAILED` 场景映射，与后端 `JobInstanceStatus` 失败状态口径保持一致，并补齐单元测试（P2-03）。

## 2026-12-12 作业实例诊断面板路由白名单与展示安全硬化（Wave 3）

- `JobInstanceDiagnosisPanel` 新增严格内部只读路由白名单校验（阻断外链、危险协议、协议相对路径与路径穿越，点击处理二次拦截），不合法 `targetRoute` 不渲染跳转入口。
- 顶部与排序降级提示统一收口为受控 i18n 字典映射，禁止将未知 `degradedReason` 或原始异常正文直接渲染到 DOM；收到 `available=false` 时完整清空旧实例事实卡与排序状态，防止跨对象/撤权残留，并补齐 14 条安全与并发竞态单测。

## 2026-12-12 作业实例详情诊断面板接入可选 AI 辅助排序与局部降级（Wave 2）

- `JobInstanceDiagnosisPanel` 默认保持只读无模型事实卡（`rankingRequested=false`）；多候选检查项时新增主动触发的「AI 辅助排序」按钮、独立加载/取消控制与来源徽标（「服务端模板顺序」/「AI 辅助排序（已校验）」）。
- 排序取消、超时、请求失败或后端返回受控降级码（`MODEL_RANKING_DISABLED`、`RANKING_CONCURRENCY_LIMITED`、`RANKING_CIRCUIT_OPEN`、`MODEL_RANKING_UNAVAILABLE`）时仅在检查项区局部提示，完整保留原事实卡与模板检查项；切租户/实例同步中止并丢弃迟到排序响应。

## 2026-12-12 作业实例详情独立运行诊断面板（AI 诊断 Harness 前端首期）

- 同步后端诊断 Harness OpenAPI 生成类型 `src/types/api.generated.ts`（`GET /api/console/ops/job-instances/{instanceId}/diagnosis-harness`）。
- 新增 `src/api/aiDiagnosisHarness.ts` 与独立组件 `src/components/diagnosis/JobInstanceDiagnosisPanel.vue`，并最小挂载到 `JobInstanceDetail.vue`。
- 支持无模型只读事实卡（`rankingRequested=false`）、严格区分 `KNOWN` 与 `MISSING`/`UNKNOWN`/`EXPIRED`（缺测不填 0）、必看检查项固定前置、切租户/切实例中止旧请求并丢弃迟到响应、取消与超时局部降级，全程纯文本安全渲染（零 `v-html`）与双语 i18n 对齐（FE-AI-H01～H06 前端基线）。

## 2026-12-12 登录页大屏布局恢复与 AI 助手交互优化

- 恢复 `Login.vue` 全宽 58/42 左右分屏与 `>= 1800px` 大屏主视觉放大规则，保留主题切换按钮与服务不可用提示卡样式。
- `AiComposer` 移除图片上传与拖拽/粘贴传图入口，桌面端 AI 抽屉在所有页面开放 `.txt/.md/.log` 文本文件上传。
- 新增 `AiUserMessageActions` 组件，为桌面抽屉、完整页与移动端用户发言统一补充「撤销」「复制」图标+文字操作栏。
- 修复抽屉点击「在 AI 助手页打开」时 `<KeepAlive>` 激活续接与共享活跃会话被重置的问题；优化侧栏「加载更早的会话」按钮样式。

## 2026-12-12 控制台离线独立全屏服务状态页与登录跳转时机优化

- `DefaultLayout` 与 `MobileLayout` 在 `console-api` 离线进入服务状态页时隐藏侧栏、顶栏、底栏、横幅与 AI 浮窗，改为双端一致的独立全屏状态页；服务恢复后自动还原完整控制台壳层或跳回原目标页。
- 新增 `SystemStatusOfflinePanel`：离线时明确标记 `console-api` 为「服务中断」、其余 7 项服务/集群/基础设施为「状态未知」（不伪造离线），支持配置 `VITE_GRAFANA_URL` 后一键打开外部监控。
- 优化返回登录页时机：离线期间不再展示无效的「前往登录页」按钮；仅当后端返回 `401`（含服务恢复后 `fetchMe` 校验会话过期）时自动跳转登录页并保留回跳目标。

## 2026-12-12 AI 审查 P1 整改与文档站预算修复

- 清理 5 个无生产调用方的孤立 AI 模块及其单测（`FE-AI-REV-1`：`AiDrawerHistoryPanel`、`AiSelectionQuotePopover`、`useAiMessageQueue`、`useAiMessageActions`、`useAiSelectionQuote`）。
- 对象引用选择器 `AiObjectReferencePicker` 明确区分服务端诊断上下文（`WORKFLOW_RUN`/`JOB_INSTANCE`/`DEAD_LETTER`）与其余 8 类仅文本引用（`FE-AI-REV-2`），补齐双语词条与单测。
- 建立 `AI_PAGE_REGISTRY` 页面上下文单一注册表并补齐双语一致性测试（`FE-AI-REV-3`）；同步收口前端 AI 审查台账取舍结论。
- 将统一文档站本地搜索索引体积预算调整为 raw 4.8MB / gzip 1.35MB，修复 `DOCS_BUNDLE_SIZE` 门禁。

## 2026-12-12 AI 助手前后端设计与实现审查

- 新增 [AI 助手前后端设计与实现审查](docs/reports/2026-12-12-ai-design-review.md)，覆盖推荐卡/技能/拦截词配置分层、并行实现死代码、附件误杀、对象引用契约与分享审计，并登记到文档与报告索引。
- 新增 [Console AI 助手前端综合设计（2026-12-12 基线）](docs/engineering/ai-frontend-design-2026-12-12.md)，并在 [AI/使用率/降级台账](docs/backlog/ai-and-usage-statistics-todo-2026-09-29.md) 登记前端 8 项审查待办（`FE-AI-REV-1`～`FE-AI-REV-8`）。

## 2026-12-12 系统状态入口与登录页更新

- 降级横幅新增「查看服务状态」入口，桌面与移动端分别跳转 `/system/status` 与 `/m/system/status`。
- 补齐系统状态路由、命令面板子入口与 AI 会话分享相关中英文词条；合并重复的系统状态路由定义。
- 登录页视觉与交互重做，保持既有登录、语言切换与无障碍行为。

## 2026-12-12 前端规约审查整改：类型、查找、状态与常量收敛

- 删除 11 个无消费方的手写实体类型；`WorkerStatus` 补齐 `DECOMMISSIONED` 并纳入中央色表。
- 状态标签元数据、工作流设计器/移动查看器/Mermaid 状态计数改为一次索引或单次遍历；统一 RUNNING/PARTIAL_FAILED/WARNING 状态映射与移动速问卡组分层。
- 状态色表收窄为有限键联合，`DataState` 改为内部判别联合。
- 路由标题下沉到 `pageMeta` 单一事实源（移除 49 处重复 title/description），角色字面量改用 `AUTHORITY_ROLES`。
- 新增高频路径常量并替换 33 个文件的重复字面量；分页默认档位统一为 15/30/50/100。
- 移除 11 处 `as unknown as`；补充审查报告整改状态。F7 内联 tone 联合与 F13 大文件拆分仍按专项推进。

## 2026-12-12 AI 会话分享、链接诊断与系统状态补齐

- 新增 AI 会话只读分享：`AiShareDialog` 支持按 1/3/7/14/30 天生成链接并撤销，`AiSharedConversation` 按租户读取分享快照；同步后端 `conversations/{id}/shares`、`shares/{token}` 与知识库文档契约并重新生成 `src/types/api.generated.ts`。
- 新增 `useAiLinkedDiagnosis` 统一抽屉与完整页的工作流/作业/容量诊断联动，`aiExport` 支持来源与消息导出，`aiCodeHighlight` 为回复代码块提供高亮，`aiStarterStrategy` 按页面与可用对象生成首屏技能起步项。
- 新增移动端系统状态页 `MSystemStatus`、审计中心 AI 审计列表 `AiAuditList`，并同步系统状态、登录、布局、维护页及 AI `Chat`/`Composer`/`StreamSteps` 等交互样式。
- 补齐并登记前端全量代码规约审查报告 `docs/reports/2026-12-11-frontend-convention-audit.md`，并补充移动端速问卡组与 AI 交互回归测试。

## 2026-12-11 前端代码规约存量清零与全仓零回归门禁升级

- **存量规范清零**：
  - 按领域拆分 `src/locales/zh-CN.ts`（5901 → 3938 行）与 `en-US.ts`（5904 → 4040 行），保持 7739 个 i18n key 双向 1:1 对齐；
  - 清零全仓 61 处 `<el-tooltip>` 包裹按钮漏 `:trigger-keys="[]"`、19 处业务视图裸 `JSON.parse`（新增 `parseJsonSafe` 保大整数精度）、17 处无替代焦点环 `outline: none`、86 处硬编码 `#hex`（沉淀语义 Token 至 `tokens.css` 与 `mobile-tokens.css`）；
  - 清零最后 2 条 ESLint 警告（`palette.test.ts`）、2 处生产 `@ts-ignore`（补充 `src/types/cronstrue-locales.d.ts`）、1 处架构反向依赖例外（`useLockManager` 迁入 `src/views/workflow/designer/composables/`）、28 处生产非空断言 `!.`；
  - 拆分 8 个临近 1200 行上限的热点文件（`WorkerManagement.vue`、`useBatchDayReplay.ts`、`JobDefinitionDetail.vue`、`FileTemplateList.vue`、`AiChat.vue`、`AiAssistantLauncher.vue`、`JobInstanceDetail.vue`、`WorkflowRunDetail.vue`）。
- **门禁升级与编码—检查—CI 三层对齐**：
  - `check:css-tokens`、`check:ui-antipatterns` 与 `check:readability-calls` 默认升级为**全仓零存量强阻断**；`check:architecture` 删除 `pageLayerExceptions`；`check:maintainability` 将语言包上限收紧至 4800 行并新增 ≥90% 行数预警；
  - `eslint.config.js` 与 `lint:check` 启用 `--max-warnings=0`，强制拦截 `any`、`@ts-ignore`/`@ts-nocheck`、生产非空断言 `!.`、非 `src/api/**` 运行时 `axios` 导入、未净化 `innerHTML` / `outerHTML` / `insertAdjacentHTML` / `document.write` 及自行构造/读取 `Authorization` 请求头；
  - `scripts/local/preflight-changed.mjs` 与 `.husky/pre-commit` / `lint-staged` 联动优化：`lint-staged` 升级为 `--max-warnings=0` 并纳入 `src/**/*.css` 自动格式化；提交钩子避免对未改配置时的重复全仓 ESLint 耗时，同时补齐 `check:ui-complexity`、`check:test:quarantine`、`check:baseline-expansion`、`check:shell`、`check:shell:portability`、`check:script:metadata` 与守卫脚本自测；同步对齐 `AGENTS.md`、`docs/changelog.md`、`docs/runbook/ci.md` 及工程治理 / 无障碍 / 测试 CI Skill。

## 2026-12-11 AI 助手双端界面与交互深度打磨（对标 Claude / ChatGPT 范式并收敛边界）

- **流式 Markdown 实时渲染与步骤进度去重**：`AiMessageContent` 在流式输出期间直接渲染安全 Markdown（未闭合 `mermaid`/`diff` 代码围栏安全保留为代码块，闭合后自动升级为图表/差异视图），消除流式结束时的排版跳变；已有 `AiStreamSteps` 实时步骤条时自动隐藏重复的「思考中」跳点，并新增柔和耗时计数与无障碍焦点环。
- **双端消息排队、划词引用与多文本附件**：
  - 新增 `useAiMessageQueue` 并在 `AiComposer`、`AiChat`、`AiAssistantLauncher` 落地单条「下一条待发」队列：流式生成中按 `Enter` 或点击「排队」暂存下一条追问（支持编辑/取消），本轮成功结束后自动续发，失败/停止/只读时安全退回草稿箱；
  - 新增 `useAiSelectionQuote` 与 `AiSelectionQuotePopover`：桌面端支持在助手回复正文划选片段一键「引用追问」挂入输入框顶部预览条（移动端自动避让原生选词菜单）；
  - `aiTextAttachment` / `AiTextAttachmentPicker` / `useAiChatSession` 升级支持双端最多附加 3 个 `.txt/.md/.log` 短文本文件（继续受单文件 ≤ 8 KiB 与总字数 ≤ 4000 门禁保护），并补齐 `AiComposer` 拖放文本文件支持。
- **桌面全页与移动 Sheet 交互升级及视觉收敛**：
  - 拆分 `AiConversationSidebar` 并新增 `aiConversationGroups`：历史会话按「今天 / 昨天 / 近 7 天 / 更早」分组并改用骨架屏加载；支持 `Cmd/Ctrl + Shift + O` 新建会话、`Cmd/Ctrl + .` 切换侧栏与桌面抽屉 `Alt+Shift+A` 呼出；
  - 新增 `AiDrawerHistoryPanel` 使桌面侧栏与移动端 Sheet 均可直接浏览切换历史会话；桌面侧栏新增标准/宽屏双宽切换（`520px ↔ 780px`），手机端顶部把手区支持下滑关闭手势；
  - 用户气泡新增「复制提问 / 编辑重问」快捷操作；`@` 对象引用选择器新增关键词实时过滤、`↑↓ / Enter / Esc` 键盘导航、分类实时计数及按当前页面自动定位默认 Tab；
  - 收敛 6 处视觉与功能冗余：合并抽屉顶部三层重复上下文条为单条、移除独立恢复横幅与手机首屏重复值班胶囊、移除每条消息模型盖章、「复制排障摘要」仅在含诊断或实体直链时展示、无页面上下文时自动隐藏模式切换条。

## 2026-12-11 系统状态与控制台交互更新

- 新增系统状态页与侧栏状态提示，同步后端 OpenAPI。
- 调整 AI 对话、登录、消息提示、表格分页、工作流模板预览与 PWA 图标。

## 2026-12-11 修复前端 label-automerge.yml 兼容 GitHub Ruleset

- 将 `.github/workflows/label-automerge.yml` 对齐后端写法：移除返回 404 的旧版 `branches/main/protection` 查询与高权限 `workflow_run` 监听，改为仅在同仓非草稿 PR 贴 `automerge` 标签时调用 `gh pr merge --auto --squash` 登记 GitHub 原生 auto-merge（由 Ruleset `18222922` 托管必需检查），并同步更新 `docs/runbook/ci.md`。

## 2026-12-11 同步 AI 流式对话 SSE status 契约 OpenAPI 注释

- 随配对后端 `feature/ai-stream-status-steps` 重新生成 `src/types/api.generated.ts`，同步 `/api/console/ai/chat/stream` 可选 `status` 事件说明。

## 2026-12-11 补齐 AI 流式排错步骤可视化、@ 快捷引用与回复重新生成

- **流式排错过程可视化**：`src/api/aiStream.ts` 与 `useAiChatSession` 接入后端 SSE `event: status` 阶段事件（`CONTEXT_RESOLVE` / `TOOL_CALL` / `MODEL_GENERATING`），新增 `AiStreamSteps` 组件在流式等待态实时展示正在核对的工作流/作业/日志/集群工具步骤，并在回复结束后自动折叠为可展开核对记录条，接入桌面完整页、桌面抽屉与移动 Sheet。
- **输入框 `@` 快捷唤起异常对象选择器**：`AiComposer` 在行首或空白后键入 `@`（避让 IME 组字）直接触发 `AiObjectReferencePicker` 浮层，无需离开键盘即可挂载最近失败的工作流、作业或死信。
- **单条回复「重新生成」**：`useAiChatSession.regenerate` 支持对最新一条助手回复携带原上下文一键重新生成，并受半停机维护（`writesFrozen`）与 AI 可用性守卫约束。

## 2026-12-11 修复 AI 排错复核缺口并补齐双端体验闭环

- **修复移动端路由缺陷**：统一 `aiAssistant`、`aiMarkdown` 与 `aiMessageLinks` 的工作流运行详情移动端直链为 `/m/workflow/run/:id`（修复此前误指向 `/m/workflow-runs/:id`），并统一死信任务移动端映射至 `/m/outbox`。
- **接通服务端权威诊断卡**：`useAiChatSession` 消费后端 `AiChatResponse.diagnosis`，新增 `AiServerDiagnosisCard` 在桌面完整页、桌面抽屉与移动 Sheet 的助手消息气泡内渲染服务端诊断结论、卡点节点、可信站内证据与下一步动作（覆盖死信、工作流运行与作业实例）。
- **补齐 AI 禁用 / 预算耗尽 / 限流全站收敛**：侧边栏菜单（`permission`）、`Cmd+K` 命令面板（`CommandPalette`）与 `/system/ai-chat` 完整页全面联动 `aiAssistantStore.available`（含 `403` 探测识别与禁用/超额只读提示条）；补齐图片上传 `403` 错误提示与每日 20 张上限指引。
- **补齐完整页与抽屉能力对齐及排错提效**：新增输入框异常对象选择器 `AiObjectReferencePicker`（懒加载最近工作流、失败作业与死信一键挂载）、值班排障摘要一键复制（`formatAiTroubleshootSummary`）、完整页 L3 根因追问与 `OpsCapacityCard` 交接、抽屉 ≥80% 额度预警环、完整页↔抽屉双向会话续接，以及移动端首屏精简与值班一键速问胶囊。

## 2026-12-11 优化 PR 与 Full CI 门禁执行速度

- 消除 `full-ci-gate.yml` 与 `pr-gate.yml` 在 PR 上的重复执行：`Static checks + Unit` 在 PR 上跳过（由 `pr-gate` 承担完整静态治理、Vitest 覆盖率、增量覆盖率、构建与体积预算，并保留 `skipped-success` 满足分支保护 required check），`main` push / 每周定时 / 手动触发仍完整执行并改用 `npm run build:fast` 消除重复 `vue-tsc`/`check:i18n`。
- 扩展 `scripts/ci/classify-pr-scope.sh` 输出 `docker-relevant`：`Docker build + Trivy` 在 PR 上仅于变更 Dockerfile/Nginx/依赖/Vite 构建配置时触发，`Lighthouse` 仅在 `main` push / 定时 / 手动触发时执行，`Security audit (full)` 继续覆盖所有非纯文档 PR；同步更新 `docs/runbook/ci.md`。

## 2026-12-11 批量调度垂直领域 AI 排错渲染、三层引导与双端交互打磨

- 明确 AI 助手「批量调度系统垂直领域问答与排错助手」定位，围绕「卡在哪里、依据是什么、下一步去哪查」完整落地第一至三期前端闭环（桌面端 + 移动端）：
  - **第一期（P0 + 依赖图）**：工作流运行详情（`/monitor/workflow-runs/:id` 与 `/m/workflow/run/:id`）新增 `aiWorkflowDiagnosis`、`useAiWorkflowDiagnosis` 与 `AiWorkflowDiagnosisCard`，基于后端已授权实时快照与依赖等待记录零幻觉展示故障诊断卡、关键事件时间线、「已确认 / 待核实 / 已排除」排查核对表、带采集时间的证据直链以及聚焦阻塞路径的 Mermaid 依赖图（桌面阻塞时默认展开，手机端优先突出阻塞节点与前 2–3 个下一步入口）。
  - **第二期（P1 对比表与变更差异 + 作业实例闭环）**：作业实例详情（`/monitor/job-instances/:id` 与 `/m/jobs/:id`）新增 `aiJobDiagnosis`、`useAiJobDiagnosis` 与 `AiJobDiagnosisCard`，展示预计 vs 实际耗时/失败分片/重试对比表与关键步骤明细；聊天渲染新增 `AiDiffBlock` 结构化解析 `diff` 代码块增删行，并增强 Markdown 对比表等宽对齐与移动端横滑体验。
  - **第三期（P2 趋势与容量诊断 + 按需选实例）**：今日运行页（`/ops/summary` 与 `/m/ops/summary`）新增 `aiOpsCapacityDiagnosis`、`useAiOpsCapacityDiagnosis` 与 `AiOpsCapacityCard`，聚合运维概览、7 日作业/失败趋势、Worker 槽位利用率与队列水位；当页面无法确定单次运行时提供近期工作流运行选择器，一键下钻单次运行诊断卡并支持返回总览。
- 新增聊天内联 Mermaid 安全渲染组件 `AiMermaidBlock` 并接入 `AiMessageContent` / `aiMarkdown`：复用 `loadMermaid`（strict 模式）+ `DOMPurify` 单一安全边界，桌面端默认内联渲染并支持源码切换/复制，手机端默认折叠展开后横向滚动，语法异常时平滑降级源码；并在 `docs/engineering/ai-assistant-frontend.md` 同步沉淀配对后端 OpenAPI 契约演进方案。
- 落地三层情境引导（桌面与移动端）：`AiWelcomeStarters` 按当前业务页面（工作流运行、作业实例、今日运行、文件/导入预检、工作流定义、链路追踪）定制 L1 开场排查问法；`AiFollowUpSuggestions` 在证据不足时展开 4 方向可验证排查追问（L2），取得工作流实态诊断后按跨日依赖/Worker 失败/结果未确认等根因动态收敛为业务直达与精准追问（L3），移动端按优先级收敛至 2–3 项。
- 重构 AI 助手完整页（`/system/ai-chat`）为可折叠历史侧栏 + 居中 `780px` 阅读列的对话工作台，侧栏底部将美元/Token 费用明细收敛为极简圆形额度进度环（财务明细留在「AI 审计」页）；打通全站业务页 ↔ AI 抽屉 ↔ 完整页双向联动（覆盖工作流运行、作业实例、死信、告警、Outbox、Trace、导入预检错误与 `DataState` 异常态一键唤起、抽屉到完整页会话与对象交接、AI 内联 Markdown 与实体直链 SPA 跳转）；补齐 AI 关闭/预算耗尽/限额冷却期自动隐藏全站入口，并系统性收敛半停机维护（`writesFrozen`）及无权限场景下的隐式写按钮（AI 发送/删会话、命名预览、Dry-Run 规划、配置同步导出/预检、租户配置预览、通知测试、Web Push 订阅、桌面/移动告警与作业/工作流/Worker/Outbox 控制等，并确保 `usePermission`/`useWriteAvailability` 在隔离环境安全只读回退），避免点击后弹窗报错。
- 优化移动端 AI 助手交互：`MobileAppBar` 内 AI 按钮对齐 `30×30` 无边框 Liquid Glass 胶囊视觉；底部圆角模态 Sheet 配备顶部手势条与 `36×36` 触控圆形新建/关闭钮，不自动拉起软键盘遮挡首屏，监听 `visualViewport` 随软键盘实时适配高度；助手回复采用全宽通栏排版，输入栏升级为 `22px` 凹面胶囊、`16px` 防 iOS 缩放字号与 `34×34` 圆形发送/停止钮。

## 2026-12-11 同步 AI 结构化诊断契约 OpenAPI 类型

- 从配对后端 OpenAPI 重新生成 `src/types/api.generated.ts`，同步 `AiChatResponse.diagnosis` 可选结构化诊断模型定义。

## 2026-12-11 报表导出中心扩展、配置版本叠卡与全站交互/加载态完善

- 报表中心「导出中心」新增作业运行实例、工作流运行、操作审计、告警事件四类 Excel 报表，增加分类筛选、共享日期范围、源页面跳转与 `?report=` 深链高亮；操作审计与租户配置包按权限收敛。统一导出入口为共享 `ExportCenterLink`，各列表页不再重复实现下载逻辑。
- 配置发布列表支持同配置多版本叠卡展示与展开；补齐导出中心、调度快照、自助配额等加载骨架与失败重试，可选看板接口失败时静默降级，不再弹出全局错误。
- 顶栏租户选择、用户菜单、通知中心与页面标题提示统一为胶囊/浮层样式；移除旧新手导览遮罩，保留快速开始入口。
- 移动端告警、我的账户与租户日进度同步响应式与文案调整。

## 2026-12-11 UI 门禁与不变量巡检

- 新增 CSS 设计 Token（未定义变量、深色页签泄漏、裸色值、焦点环）与桌面/移动 UI 反模式（分页、复制列、原生 select、叠卡 inert 等）门禁，接入 preflight 与 governance，并补正反例单测。
- 新增无后端 Playwright UI 不变量巡检，覆盖多视口横向溢出、顶栏碰撞、主题切换、axe 可访问性与移动 Dock。
- 同步设计 Token、交互约定、UI 检查表、Skill 路由与 CI 文档。

## 2026-12-10 控制台首页与今日运行重构、链路诊断回跳、触发器预测与全站交互统一

- 控制面板默认首页调整为「今日运行」（`/ops/summary?tab=daily`），主 Tab 收敛为 5 个高频运维视图；「快速开始」收敛为顶栏右侧带剩余数角标的图标入口与右侧抽屉，全部步骤完成后自动隐藏，并在 `<KeepAlive>` 离页与导航切换时同步销毁抽屉与新手导览遮罩。
- 深度美化「今日运行 › 计划与执行」（5 阶段链路漏斗卡、轻量覆盖状态条、胶囊图例与圆角底轨分布图、可扫读明细表并保障窄屏横向滚动可达末列）与「今日运行 › 运行时间线」（运行概览、交互式状态筛选、整点参考线、Worker 泳道徽标与当前时刻呼吸标记）。
- 触发器列表「下次触发」列新增悬停预览下三次触发日期时间（复用后端 Quartz `/api/console/system/cron-preview` 接口并带 30 秒缓存），展示中文/英文规则摘要、时区胶囊、01/02/03 纵向时间轴、星期徽标与未来倒计时，同时接入租户级一键暂停/恢复调度操作，并抽离大页面样式与过滤辅助模块以满足可维护性基线。
- 统一运行态 DAG（`WorkflowExecutionFlowDag`）与设计器的节点/连线/图例视觉并支持画布折叠（含缩放/适配控件）；美化链路诊断页面，补全来源可点击跳转与目标页顶部返回链路诊断横幅（`TraceReturnBar`）。
- 全局表格行操作（`RowActions`）统一为 ≤ 3 项平铺展示、> 3 项再收入「更多」菜单；同步流体排版/弹窗/抽屉设计令牌、顶栏业务日与调度状态胶囊、侧栏与双语词条、端到端测试，并修复 `AlertRoutingPanel` 显式导入与 CI 增量覆盖率大 diff 缓冲上限。
- 深度打磨桌面端全局配色过渡、表面质感、二级页面与表单编辑器：建立明暗双主题四级对比度文字与 `--surface-recessed` / `--syntax-*` / `--motion-*` 令牌，修复主题切换亮度塌陷、按钮质感割裂、顶栏租户框套框、表格固定列悬停接缝、向导开关标签对齐、配置同步胶囊行高、维护页 2K 居中与告警空 `detailJson` 渲染防御（移动端保持不动）。
- 升级全站图表、JSON 工具与桌面端表格列：修复 `dashboard.ts` OpenAPI 长表契约解析、暗色主题响应式联动及语义色倒置，统一渐变面积、细环圆图、水平色阶 SLA 条、拆分式租户用量与毛玻璃 Tooltip；重构 `JsonPreview`/`JsonNode`/`JsonPreviewPopover`/`JsonTextareaInput`/`WorkflowDesignerDiff`（修复嵌套换行、深层一键展开、int64 精度、按钮遮挡与双重拖放，新增树形/原文切换与格式化/压缩）；精简高溢出桌面端表格非必要列并放宽日期/状态安全宽度，消除 1280px 笔记本横向滚动条与非超长文本省略号。
- 全面落地控制台首页（`/ops/summary`）A1–A5 / B1–B3 / C1–C3 可视化增强（同步配对后端 OpenAPI 生成类型）：在「今日运行」新增首屏紧凑运行脉搏条（作业完成环、SLA 达标环、Worker 节点分段条与槽位水位、较昨日同比徽标、异常快捷直达胶囊）、近 7 天作业量与失败率迷你趋势与今日文件到达概览卡；在「运行时间线」叠加 24 小时并发密度迷你柱条与 SLA 截止竖线/违约标记；在「运行趋势」接入真实 15 分钟 / 1 小时分桶趋势（`1h/6h/24h`）与多日趋势（`7d/14d/30d`）、周期同比增减摘要条及亚日级调度并发 vs 有效上限曲线；在「状态分布」升级全量作业状态圆环、热节点活跃分片排行、Worker 槽位容量水位卡及调度队列饱和度与瓶颈原因卡片；在「SLA 与用量」补齐仪表盘右侧 4 项核心伴随指标及 Top 8 最慢作业（平均 vs 最大耗时）对比图。

## 2026-12-07 Tab 切换修复、三级菜单补全与配置同步工作台重做

- 修复 `PlatformSettingsHub`、`ObservabilityQueryTabs`、`ApprovalList`、`TagManagement`、`LineageEvidence`、`FileTemplateList`、`QueueConfig`、`ConfigManagement` 与 `useRouteTab` 在侧边栏三级菜单、⌘K 直达和页内切换时的 Tab 同步与回弹问题。
- 优化侧边栏三级悬浮菜单视觉交互（修复失效 CSS token、改为自适应紧凑宽度、补齐当前默认子项高亮与选中勾标），并将审批中心、综合查询、数据血缘、审计中心、配置管理与标签管理的全部 Tab 补入三级菜单与 ⌘K 菜单搜索直链。
- 重做配置同步页面（`ConfigSyncTab`）：升级为 4 步状态进度条 + 左右双栏工作台，支持导出范围全选/清空、本地 JSON 文件上传以及配置包结构化摘要展示。

## 2026-12-07 节假日批量录入、参数行内编辑与工程基线清零

- 业务日历节假日新增支持一次多选日期并去重排序后批量导入，复用后端既有批量导入接口。
- 系统参数列表支持在参数值列直接点击行内编辑（兼容多行值、长度校验与维护模式写冻结保护），保留弹窗编辑兜底。
- 批次窗口列表新增「启用窗口 24h 叠加对照」时间带，直观呈现重叠时段、空档与多时区提示，点击轨道可直接定位编辑窗口。
- Worker 指纹看板支持点击版本卡片或「版本漂移」指标卡一键筛选定位对应活跃实例。
- 租户分片映射新增「表格 / 分片泳道」双视图与分片热点分布筛选条；API Key 列表补充 7 天临期与已过期倒计时徽章及一键筛选。
- 拆分 `DagCanvas.vue`（抽离 `DagCanvasQuickMenu.vue` 与 `DagCanvas.css`）和 `FilePipelineObservability.vue`（抽离投递与错误记录子表），清零可维护性与 UI 复杂度临时基线。

## 2026-12-07 拆出大文件与补充回归测试

- 文件列表、作业定义向导、运维诊断、设计器宿主页、批次窗口的样式移到同名 CSS 文件，文件详情抽屉抽成组件，页面重新回到可维护行数。
- Worker 管理把状态统计、负载进度、心跳时间与筛选规则抽成独立模块，并补了对应单测。
- 文件模板列表把编辑会话作用域判定抽成 composable。
- `palette` 词条模块补测试，校验中英文 key、插值占位符与主词条文件合并结果。

## 2026-12-07 表单表格范式与页头聚合操作

- 聚合中心页的子页操作收到页面右上角，标题在左、主操作在右，不再为每个子页单独占一行按钮。
- 列表在没有自定义工具栏时，把列设置收进筛选操作组尾部；筛选栏、分段和批量操作按钮对齐统一。
- 侧边栏悬停可按子功能直达对应 Tab，⌘K 搜索同时收录子页与子 Tab。
- JSON 预览支持一键全部展开或收起，深层结构不再逐层点开。
- 操作审计列表显式导入 `computed`，避免依赖构建期自动注入的隐式全局。

## 2026-12-06 工作流设计器与桌面密度

- 设计器画布改为 Vue Flow。连线只保留线型，条件表达式在右侧检查器查看。
- 按关联作业名搜索时，END 节点排在其他节点之后。添加步骤顺序为 START、JOB、GATEWAY、END。
- 桌面列表和详情收紧信息密度，空画布入口改为图标加文字。

## 2026-12-06 移动端运行和运维视图

- 作业实例、工作流、审批、告警、文件、执行日志、Outbox 和 Worker 页面调整卡片、筛选和详情交互，减少列表中的重复信息。
- 工作流运行进度补充节点和阶段详情，支持复制或分享可定位的链接。文件列表支持按作业编码筛选。
- 搜索、通知设置、长 JSON 预览和页面加载状态统一交互细节。

## 2026-12-05 手机端审批卡片

- 普通审批卡片的审批对象、提交人、创建时间和拒绝原因逐行对齐，长标识和长原因在各自的值区域内换行。
- 补跑审批卡片的链路 ID 与标签同排显示，窄屏省略显示时仍可复制完整值。

## 2026-12-05 移动端通知设置与推送修复

- 账户菜单新增通知设置：按租户和账号记忆设备绑定，显示开启、阻止或不可用状态，并可取消订阅。
- 推送授权区分 iOS 主屏幕限制、未授权与 Service Worker 未就绪；取消订阅只解除当前租户绑定，不直接删除设备订阅。
- 概览、告警、审批、作业与工作流卡片继续收敛信息密度，SLA 角标可直达已超时作业。

## 2026-12-05 移动端卡片密度与操作一致性

- 作业、工作流、Outbox 与执行日志卡片统一信息网格：长文本可换行，时间与元数据对齐，单按钮操作满足 44px 触控尺寸。
- 概览页 Outbox 入口展示重试状态计数，底部导航新增概览徽标汇总，任务角标改为 SLA 超时数。
- 执行日志详情改为内联 JSON 预览并支持复制，失败结果默认展开；文件与告警页补齐复制与空态交互。
- 补充移动端无障碍与卡片布局回归测试。

## 自助重跑与补偿

- 租户用户可从回执查看自己的申请和审批状态。补偿目标按所选业务日查询，跨日启动或没有启动时间的实例也能选中。

## 租户配置包 Excel 导入

- 场景选择支持分别下载空白模板和带业务行的填写示例。配对后端按实际工作表生成范围说明，调整填写顺序，并提供可复制的字段映射 JSON。

## 2026-12-05 Vue I18n 安全更新

- 将 vue-i18n 升级至 ^11.4.25，修复 GHSA-786j-gfwp-vhm5 与 GHSA-9qc3-h48f-7h96，并同步合规清单。

## 2026-12-05 桌面调度导航和运行筛选

- 从调度快照进入资源队列，从批次日与窗口进入批次窗口。两个配置页也可通过站内搜索和已有链接访问。
- 作业运行与工作流运行按已提交的条件刷新和判断空态。作业运行在自选日期查不到记录时提供重置。

## 2026-12-04 Console API 字段 camelCase 同步

- 同步后端 Console API 10 个 schema 的 camelCase 字段：血缘证据、通知渠道/规则/投递日志、批量窗口和文件详情。
- 重新生成 `src/types/api.generated.ts`，更新通知、治理、血缘和文件中心调用方及相关测试。

## 2026-12-04 DOMPurify 安全更新

- 将 DOMPurify 升级至 3.5.1，修复 GHSA-qm7q-q8h9-jg8q 与 GHSA-hrxw-jjj6-2g2j，并同步合规清单。

## 2026-12-04 移动端键盘、文件追踪与运行进度

- 账户抽屉和 Workflow 节点详情支持键盘进入、关闭和归还焦点。Workflow 节点详情遮罩覆盖移动视口。
- 文件卡片支持查看和复制完整 Trace ID。告警与审批筛选以按钮组呈现选中状态。
- Workflow 移动进度页显示连接状态和快照更新时间，断连后可保留旧快照并手动刷新。
- 补充移动端弹层焦点归还、完整 Trace ID 复制和审批状态筛选的回归验证。

## 2026-12-03 移动端信息架构精简与值班应急能力补齐

- 精简移动端导航与首屏结构：底部胶囊 Dock 从 5 Tab 收敛为 4 个高频主 Tab（概览 / 告警 / 审批 / 作业）；首页将 3 张 Worker 独立指标卡合并为紧凑的 Worker 节点健康条，快捷入口调整为「工作流 / 文件到达 / 日志查询」，Outbox 下沉为次级入口；将顶栏账户抽屉中的展示时区设置移入「我的账户」页。
- 补齐移动端高频应急场景：新增工作流运行列表页（`/m/workflow-runs`，支持状态筛选计数与暂停/恢复/终止应急操作）及原生移动端运行进度时间线页（`/m/workflow/run/:id`，移除桌面组件套壳）；文件页顶部新增今日到达/待处理/已处理/失败快览条；告警与审批页支持当前页批量确认与批量通过（带原生底部确认弹层）；作业详情页补齐暂停、恢复与仅重试失败分片操作；修复多胶囊筛选栏在小屏下横向溢出挤压问题。
- 修复移动端 iOS 全面屏底部安全区黑边：布局改为固定通铺物理视口并移除底部渐隐遮罩；`index.html` 主题色按明暗模式区分。
- 补充移动深链映射与工作流运行列表路由懒加载测试，覆盖新路由与回退分支。

## 2026-12-03 修复 Dependabot 安全告警（glob CVE-2026-137196）

- 将 `package.json` 中的 `overrides.glob` 升级至 `^14.0.6`，同步更新 `package-lock.json` 与合规 SBOM 清单，修复 Dependabot Alert #32（`GHSA-qxr8-q827-836c`）。

## 2026-12-03 Console API 认证契约 OpenAPI 类型同步

- 同步后端 Console API OpenAPI 认证契约修正（HttpOnly JWT Cookie、写请求 CSRF Cookie、EventSource 一次性 ticket）生成的 `src/types/api.generated.ts`。

## 2026-12-03 租户配置包导入确认

- 应用前的确认弹窗显示目标租户编号和 Excel 文件名，便于核对本次导入。

## 2026-12-03 进度心跳过期服务端时钟校准

- `useProgressClock` 接入快照响应中的服务端时间 `generatedAt`，自动校准浏览器与服务端时钟偏移，消除客户端时钟快/慢导致的心跳误判“无响应”问题。

## 2026-12-03 移动端控制台交互与视觉体验重构

- 重构移动端全局壳层：沉浸式透明顶栏（滚动浮现毛玻璃）、底部悬浮胶囊 Dock、原生感账号底部抽屉、二级页统一返回导航、品牌区对齐桌面端并支持点击回主页、全局通知栏改为内容流排布不再遮挡首屏。
- 统一全移动端 15 个页面视觉与公共样式抽离：升级卡片语义色条与两列网格排版、长 ID 单行省略可复制、审批中心标题行融合一级页签、作业实例 4 档状态计数徽章、首页零值指标降噪与折叠口径说明、新增原生移动改密页 `/m/account`。
- 修复多项移动端与跨端细节：修复暗色模式多处样式覆盖与对比度问题、根治 iOS Safari 输入框/下拉框聚焦自动放大、消除主 Tab 切换时的页面重影与空态闪烁、抽离共享双字母头像缩写 `formatUserInitials`。

## 2026-12-02 Worker 阶段进度

- 文件流水线和作业详情分别展示实时处理量、续跑检查点、最近推进和心跳过期。分发页区分发送状态与渠道回执，作业详情标明外部结果未知。
- 修复进度 ETA 采样窗口的时钟域偏差，补齐运行中无样本/未知里程碑展示边界与作业详情处理量千分位格式。

## 2026-11-30 关闭 Dependabot 自动版本更新

- 删除 `.github/dependabot.yml`，关闭 Dependabot 对 npm 与 GitHub Actions 的版本更新调度，避免季度任务自动打开依赖升级 PR。
- 依赖告警和季度人工升级保持原流程。Renovate 仍只做季度只读盘点。

## 2026-11-29 控制台页面与公共组件整理

- 拆出作业包导入导出、日历节假日管理和配置包预检影响计算，收紧超长页面基线。
- 统一观测列表的表格文本转换和死信重放表单壳，清理页面重复样式。

## 2026-11-29 前端架构审查收口（ARCH-20261113-02/-06/-07/-08）

- 角色字面量集中治理（`ARCH-20261113-08`）：在 `src/constants/role.ts` 集中定义 `AUTHORITY_ROLES` 及角色集合辅助函数，将 `src/views` 与 `src/components` 下 25 处散落的 `'ROLE_*'` 字面量全部替换为常量引用，并在 `src/constants/role.test.ts` 新增源码扫描防回归单测。
- 请求拦截器模块化与查询编排封装（`ARCH-20261113-06`）：将 `src/api/interceptors.ts`（919 行）按职责拆分为 `interceptorIdempotency.ts`、`interceptorErrors.ts` 与 `interceptorRetry.ts`（主文件降至 626 行），同时提供基于 `@tanstack/vue-query` 的统一只读查询封装 `src/composables/useConsoleQuery.ts` 与单元测试。
- OpenAPI 类型对齐守卫（`ARCH-20261113-02`）：将 `src/api/workflow.ts` 中 3 处与 OpenAPI 生成类型完全重合的手写接口收敛为 `components['schemas']` 别名，并新增 `src/api/openapiTypeAlignment.test.ts` 防止 `src/api/*.ts` 新增与后端契约冲突的手写 DTO。
- 存量超长页面拆分（`ARCH-20261113-07`）：从 `QueueConfig.vue` 抽离 `queueConfigForms.ts`（1,312 → 1,158 行），从 `JobDefinitionList.vue` 抽离 `useJobDefinitionEditDrawer.ts`（1,496 → 1,184 行），并从 `config/maintainability-baseline.json` 移除 4 个已达标基线项。

## 2026-11-29 租户配置包 Excel 导入向导体验优化

- 导入向导按钮文案对齐真实自动预检行为：上传按钮改为「上传并预检」，预检页重跑按钮改为「刷新预检结果」。
- 在模板范围选择器下方增加增量修改底稿引导，将「导出当前配置包」与「字段填写说明」调整为辨识度更高的紧凑按钮。
- 字段填写说明抽屉展开行中的「可复制填写示例」新增一键复制按钮，方便直接复制长 JSON/SQL 片段。

## 2026-11-29 原子节点配置维护态修复

- 写入冻结期间禁用原子节点参数预设的保存操作，恢复写入后可继续使用原草稿。

## 2026-11-29 下拉选项的译文与编码

- 封闭枚举（边类型、告警级别、通知渠道类型等）下拉只显示当前语言，不再追加英文编码。带点号的稳定标识仍保留编码，便于对照接口。
- 使用统计的指标编码不再写死在前端。选项来自当前日期范围内实际返回的指标；名称走国际化，编码单独一行并省略溢出。选中值只显示名称。
- 清空可搜索下拉后再查询不再失败。清空会把值写成空，使用统计、运行列表、作业定义、审计和观测筛选按空条件重新搜索。

## 2026-11-29 抽屉、表单与操作台交互优化

- 宽屏抽屉改为悬浮面板，短表单使用居中弹窗。批次日回放并排展示参数与预演结果，排障列表可在右侧连续查看明细。
- 统一列表的筛选回显、空态和刷新反馈。平台设置支持页内切换，作业分区并入实例详情，批次日支持切换上一日和下一日。
- 调整统一文档站导航，在顶栏提供架构图入口。
- 从后端主干重新生成 Console API 类型，补齐请求字段并移除未使用的 OpenAPI 参数定义。

## 2026-11-29 信息架构真实后端联调验收、E2E 对齐与文档同步

- 对齐 Playwright E2E 套件与信息架构批次 2–4 变更：更新 `e2e/support/app.ts` 冒烟路由清单、`e2e/runs-and-palette.spec.ts`（`/runs` 下线重定向验证）、`e2e/self-service.spec.ts`（管理员重跑/补偿卡片直达作业运行页）与 `e2e/system-pages.spec.ts`（`/system/users` 与 `/system/event-catalog` 重定向验证），并在本地真实后端全量通过。
- 同步更新 `docs/user-guide/role-page-matrix.md`、`docs/engineering/page-naming-convention.md`、`docs/engineering/product-ia-remediation-plan-2026-11-06.md` 与 `docs/backlog/frontend-ui-acceptance-2026-11-02.md`，补齐四角色真实后端联调验收证据。

## 2026-11-28 工作流单日活跃运行上限设置与冲突提示

- 工作流定义详情概览新增单日活跃运行上限展示（默认 1），操作区支持在 1–64 范围内调整并提示作用范围与配置变更权限；降额遇高槽占用时透出后端 409 可重试冲突提示。
- 同步后端 OpenAPI 契约 `maxActiveRunsPerBizDate` 与 `PATCH /api/console/workflow-definitions/{id}/active-run-limit` 类型定义及单元测试。

## 2026-11-28 信息架构整改（批次 2–4）与界面细节修复

- 合并重复与隐藏入口：新增审计中心页 `/observability/audit`（操作审计 / 文件审计）、告警策略页签（作业监控策略 + 资产新鲜度）、平台设置中心 `/system/settings`，并将事件目录、容量画像、Worker 指纹/自定义任务类型、分片管理及权限自查分别并入对应宿主页页签，全部旧路径保留透传查询参数的重定向。
- 优化导航与自助服务：侧边栏“调度资源”组内拆分为“调度运行 / 资源规则”两个小标题，“准备作业”更名为“作业编排”；运维诊断与租户配额对平台管理员侧栏可见；API Key 移入顶栏用户菜单；触发器操作合并为“开启调度 / 暂停调度”单态切换并增加工作流调度设置入口；下线 `/runs` 并重定向至 `/monitor/job-instances`；自助服务失败作业改直跳筛选列表，管理员重跑/补偿/暂停卡片直达操作页。
- 界面细节修复：登录页宽屏左侧内容居中对齐；侧边栏底部状态绿点不再被 `overflow: hidden` 裁切；Mermaid 源码折叠卡片标题栏增加复制按钮与展开/收起图标；命令面板（⌘K）默认开启“仅看侧栏隐藏项”，输入搜索词后自动检索并展示全部非隐藏菜单与实体；全站表格去竖线网格与重斑马纹，改为柔和横线、纯色呼吸感表头、静止外框与更宽单元格内边距。
- 登录页与侧栏视觉收口：新增浅色版主视觉并随明暗主题切换，同步收紧 hero 区布局与间距；侧栏品牌副标题统一为“文件与作业编排”；“调度资源”分组改用细分隔线区分运行态与资源规则，替代批次 2–4 的文字小标题，减少导航区重复文案。

## 2026-11-25 nightly 后端验证提交固定

- 夜间前端镜像以北京时间验证日结束前的后端主干为验证目标。跨日调度仍使用同一档期成功验证且覆盖该目标的提交构建。

## 2026-11-24 nightly 后端 sim 档期关联

- 定时镜像门禁按本次 19:00 UTC 调度所属的北京时间前一日查找后端 `daily-sim-strict`。匹配该日 13:31 UTC 档期，包含延迟到下一 UTC 日或北京时间次日凌晨才创建的 run；同一北京时间当日的手动重跑可接替失败档期。
- 不再用 run `createdAt` 的 UTC 日期前缀比对验证日。前一档成功、未覆盖目标提交的成功、失败、跳过和超时都不能放行构建。

## 2026-11-22 密钥扫描范围修正

- Full CI 的 Security audit 改为完整检出历史后再扫描。PR 扫描 `origin/<base>..HEAD`，push、定时和手动触发只扫描最新提交。
- 基线或父提交无法解析时，密钥扫描直接失败。

## 2026-11-22 脚本与测试治理门禁

- 新增 Shell 跨平台兼容门禁：拦截 BSD/macOS 专属命令、缺少 Linux 回退的 `shasum`，以及 macOS Bash 3.2 不支持的语法；`scripts/check-*` 与 `.husky` 钩子纳入检查范围。
- 新增脚本头与索引门禁：`scripts/**` 必须声明“用途/用法”，并登记到 `scripts/README.md`。
- 新增增量覆盖率门禁：按 diff 新增行统计 statement 覆盖率，低于 70% 阻断合并。
- 新增测试隔离治理：禁止 `.only`；无条件跳过必须声明 issue、owner 与到期日；staging 的 flaky 重试须在 `scripts/flaky-quarantine.json` 登记。
- PR/Full CI 增加 gitleaks 密钥扫描，Docker 构建前增加 hadolint 检查。
- Dockerfile 清理 hadolint 告警：BuildKit named context 显式豁免 DL3022；APK 版本固定规则按基础镜像 digest 管理并记录在 `.hadolint.yaml`。
- 容器 HEALTHCHECK 改为 JSON exec 形式，并由 `sh` 在运行时展开 `NGINX_PORT` 后请求 `/healthz`，消除 hadolint DL3025，同时保持端口可覆盖。

## 2026-11-22 可访问性对比度与首访引导修复

- 顶栏待处理角标改用更深的警示底色并配白色文字，浅色主题下 10px 角标达到 AA；深色主题保持深色文字。
- 改密提示按钮与次级文字（空态描述、状态分段计数）调深，浅色底上的对比度从 4.47 / 4.48 提升到 5:1 与 4.86:1。
- 告警页标题统一为“告警事件 / Alert events”，与侧栏和浏览器标题一致。
- 首访引导支持裸 `onboardingDone=1` 全局跳过，供自动化验收与支持场景使用。
- 同步修正导航、平台页、租户配置、批量开户与工作流设计器的 E2E 夹具与选择器。

## 2026-11-22 运行镜像 Nginx 安全更新

- 运行阶段基础镜像从 Nginx 1.30.5 / Alpine 3.24 升到 Nginx 1.30.7 / Alpine 3.24，镜像内包为 `nginx 1.30.7-r1`。这覆盖已发布修复的 CRITICAL 漏洞 CVE-2026-113425、CVE-2026-121810、CVE-2026-123007、CVE-2026-123633 和 CVE-2026-97205。构建时把 `libxml2` 升到不低于 `2.13.9-r3`，覆盖 CVE-2026-86144。重新构建并部署镜像后生效。

## 2026-11-15 Console 响应字段类型同步

- API 类型由后端 main 的 OpenAPI 重新生成：`ConsoleJobDefinitionResponse` 新增 `bizType`、`dagEnabled`、`priority`、`version`、`description`；`ConsoleTenantResponse` 新增 `id`、`createdBy`；`ConsoleAlertRoutingResponse` 新增 `createdBy`、`updatedBy`、`isDeleted`；`ConsoleJobStepInstanceResponse` 的 `skipReasonCode`、`skipReason` 标记为 deprecated。仅生成类型变化，前端调用与页面行为不变。

## 2026-11-15 工作流 DAG 状态颜色与动态页签标题

- 运行 DAG 的节点按状态着色；连线按类型着色：成功后绿色、失败后红色虚线、条件满足琥珀色、始终灰色，标签使用对应的淡色底和文字色。
- 完整 DAG 视图恢复被通用灰色规则覆盖的节点状态色，并按标签类型着色。
- 命令面板和页签的详情路径回退到所属基础页面标题 key，英文界面不再把 `/monitor/job-instances/12514` 等动态页签显示成中文。

## 2026-11-14 任务执行审计接口类型

- API 类型由后端 main 的 OpenAPI 重新生成：新增 `GET /api/console/tasks/{taskId}/execution-audit`（任务生效参数与执行结果，已脱敏，仅 ADMIN、AUDITOR）。前端页面暂未接入，调用与菜单不变。

## 2026-11-14 Outbox 与补跑审批接口角色说明同步

- API 类型由后端 main 的 OpenAPI 重新生成：Outbox 查询与实时流、补跑审批查询补充说明只对 ADMIN、TENANT_ADMIN 开放，与菜单「Outbox」「审批中心」及移动端路由一致。仅类型注释，前端调用与菜单可见性不变。

## 2026-11-14 操作审计接口角色说明同步

- API 类型由后端 main 的 OpenAPI 重新生成：`/queries/operation-audits` 补充说明只对 ADMIN、TENANT_ADMIN、AUDITOR 开放，与菜单「操作审计」一致。仅类型注释，前端调用与菜单可见性不变。

## 2026-11-12 页面入口补齐（信息架构整改批次 1）

- 顶栏用户菜单第一项新增“我的账户”，可直接进入修改密码；原“权限自查”保留在其后。
- 手机审批中心新增“普通审批 / 补跑审批”分段，读写地址里的 `tab`；桌面 `/approvals?tab=catch-up`、旧补跑地址和 `/m/catchup` 推送链接都落到补跑分段，控制面板补跑快捷入口同步改到这里。
- 作业实例详情新增“血缘证据”按钮，链路诊断的作业业务日可点到血缘证据；血缘证据页支持按地址里的 `businessKey` 或 `resultVersionId` 直接查询。
- 作业定义详情不再提供跳到预留告警路由的按钮，告警路由列表仍只读展示。
- 控制面板、报表中心、使用统计、容量画像的页头下列出相关页面链接（只显示当前角色能打开的页面），并在页面说明里写明各自用途。
- 批次日回放详情抽屉的页脚改为“关闭 / 取消（危险描边）/ 批准（主按钮）”，不再并列两个实心按钮。

## 2026-11-10 工作流筛选与配置导入结果

- 工作流运行列表按编码筛选时，展示当前租户该编码的所有定义版本；定义名称加载不再阻塞运行列表。
- 租户配置包应用后分别显示已处理的作业和工作流监控策略数量；旧服务端未返回数量时提示明细不可用，避免误报没有变化。
- 工作流编码筛选依赖配套后端接口，部署时应先升级后端，再升级前端。

## 2026-11-08 注释示例改为真实取值

- 推送处理与操作日志的注释示例改成实际取值（作业编码、页面与接口路径），不再用占位符，避免被误读为未完成。仅注释，行为不变。

## 2026-11-08 普通审批列表排除补跑

- 接入后端已合并的 `excludeApprovalTypes`，桌面普通审批列表、待审批页签计数及手机各状态列表和计数统一排除 `CATCH_UP`。
- API 类型由后端 main 的 OpenAPI 重新生成；补跑专用查询与控制面板全部待审批角标口径保持不变。

## 2026-11-08 自己提交的自助申请不能通过

- 审批中心对自己提交的自助服务申请禁用通过，仍可以拒绝。
- 普通审批的类型筛选不再提供补跑。审批查询还不能按类型排除，普通列表和页签计数仍会包含补跑申请；补跑页签保持不变。

## 2026-11-07 列表里能看全的文字不再显示眼睛

- 单元格文字已经完整显示时，不再出现查看全文的小眼睛。只有被省略的内容，才在鼠标移到该行时显示；点眼睛仍可查看并复制全文。

## 2026-11-07 列表表头与表体一起撑满

- 列比较少、表格比容器窄时，表头和表体一起拉满卡片宽度，不再在右侧留下对不齐的空白。出现横向滚动时，表头仍跟着表体移动。

## 2026-11-07 展示时区收进账号菜单

- 顶栏不再单独显示时区按钮。时间仍按浏览器当地时区显示；要改成其他时区时，打开右上角账号菜单里的「展示时区」。

## 2026-11-07 列表没有数据时的提示

- 主列表没有数据时仍保留表头，用图标加一句说明。加了筛选却没有结果时，提示「筛选无结果」并可以重置，不再说当前租户还没有数据，也不引导去新建。
- 可以新建的列表保留各自的下一步说明；日志、回执、审计和运行记录仍用「暂无数据」。
- 手机端的 Worker、告警、发件箱和文件列表，在筛选之后没有结果时显示「没有匹配项」。
- 空态图标改为中性底上的清晰线条。深色表格里不再是一块发虚的蓝底；筛选、失败和无权限用各自的语义色。

## 2026-11-07 工作流 DAG 上下节点不再被裁切

- 工作流 DAG 视图会按整张图的实际范围适配画布。此前画布只按一条较矮的视口居中，上下分支（例如汇聚图里的 ATOMIC、FALLBACK）被裁掉，只剩指向空白处的连线。

## 2026-11-07 触发器状态说明与 Worker 接管确认

- 触发器暂停或注销后仍留在列表里，状态显示为“未启用调度”，点“注册”即可重新启用；页面说明不再说暂停后会从列表消失。
- Worker 接管确认写明会接管正在处理的任务并让执行器退役，并标为不可恢复；平滑下线的确认按钮写“确认平滑下线”。

## 2026-11-06 配置表字段填写说明重新排版

- 配置批量导入的“字段填写说明”改为左右两栏：左侧列出全部工作表及当前筛选下的命中列数，搜索时可直接看出哪些表有结果；右侧显示所选工作表的说明、筛选和字段表。
- 字段表去掉单独的“层级”列，改为列名旁的必填 / 常用 / 高级 / 选填标签；可选值以小标签显示在说明下方，完整填写示例、可选值和适用范围放在展开行，常见宽度下不再需要横向滚动。
- 窄屏时工作表目录收起为下拉，选项同样显示命中列数。

## 2026-11-06 真实数据下的写操作复核

- 自助服务的“重跑申请 / 补偿申请”卡片能正确显示自己待审批的数量（之前始终显示“无待审批”）；配额变更不走审批，不再显示审批徽章。
- 审批中心：审批目标按实际对象跳转（作业运行、工作流运行、文件）；类型列下方显示具体动作（如“自助补救 / 重跑”）；通过、拒绝确认框的按钮直接写“通过”“拒绝”，拒绝为红色。
- 告警的确认、静默、关闭只弹一个框：后果说明和可选的审计说明在一起，不再确认后再弹“ACK 说明”；处理后顶部“未处理 / 已确认”数量立即更新。作业运行的状态计数在重跑、取消和实时刷新后也会更新。
- 触发器：类型和 Cron 表达式正常显示；只列当前租户的触发器；注册、注销、暂停、恢复仅平台管理员可用（后端限制），其他角色按钮置灰并说明原因；页面说明暂停后触发器会从列表移除及恢复入口；自助服务的“触发器暂停 / 恢复”仅平台管理员可见；确认框不再出现英文 “Trigger”。
- 重放整个工作流被阻塞时，逐条列出哪些节点、因为什么（如“当前租户没有在线 Worker”）不能重放，不再是一整段英文代码。
- 手机端 Worker 能力显示为“report、dry-run-safe”这样的列表，不再显示原始 JSON；Worker 认领任务抽屉标题与数量说明更清楚。

## 2026-11-05 预览后提交的抽屉与标签管理

- 批次日重放、区间重放、租户配置初始化 / 复制的抽屉底部统一为“取消 / 预览 / 提交”，提交按钮不可用时左侧说明原因（先预览、预览为空、维护中）；正式写入配置的按钮用红色。
- 标签管理未选资源时，空白区直接说明“先选择资源类型并填写资源编码”，不再只显示“暂无数据”。
- 深色主题下分段切换（日历 / 列表、租户 / 集群等）选中项和报表中心的激活页签文字更清楚。
- 作业运行、工作流运行、作业定义、文件列表、审批中心在加了筛选后没有结果时，提示“筛选无结果”并给出“重置”，不再误说“当前租户还没有数据”并引导去新建。
- 审批中心：已执行的审批不再显示可点的“通过 / 拒绝”，也不能被勾选批量处理；补偿、死信重放、下载、自助补救等审批类型和审批目标显示中文；审批单号不再被截断。
- Worker 卡片：“认领任务”靠左，平滑下线 / 接管 / 预热 / 强制下线成组靠右，强制下线放最后；手机端统一叫“强制下线”“下线中”。
- 租户管理员不再看到进不去的“租户配额”页（后端仅平台管理员可用），自助服务里也不再给他们“去配额策略”入口；新手引导的“配置作业”改为指向配置批量导入。
- Worker 管理空页面只在加了筛选时显示“清空筛选”。

## 2026-11-05 操作颜色与状态标签统一

- 手机端的批准、驳回、重试、终止、重新投递、Worker 排空/预热/接管/强制下线等按钮都加了图标，并按含义着色（推荐蓝、留意橙、危险红、恢复绿），与电脑端一致。
- 审计日志、执行日志、渠道回执、Worker 认领任务、补跑审批、终态通知等处的状态改为彩色标签，不再是纯文字或英文代码。

## 2026-11-05 深色主题、移动端与只读角色

- 深色主题下激活页签、主色标签、告警链接等蓝色文字更亮，状态色块改用深色字，读起来更清楚。
- 告警的“确认 / 静默 / 关闭”按钮加了图标和颜色（蓝 / 橙 / 红），桌面与手机一致；手机上的同类告警也会合并显示。
- 审计员、租户用户打开告警、工作流运行等页面时不再反复请求无权订阅的实时更新。

## 2026-11-05 走查遗留整理

- 作业实例详情页头一行放下：执行日志、运维诊断、打印收进“更多”；摘要卡片不再把同一个值显示两遍。
- 同类告警合并展示：同一页里重复的告警只显示最新一条，“另有 N 条同类告警”可展开。
- 告警页不再提供已不生效的“告警路由规则”入口。
- “建议更新密码”提示关闭后，本次登录内不再每页出现；页面左上的返回按钮带“返回”文字。
- 中文界面里的“Trace”“Job Code”等英文统一为“链路 ID”“作业编码”；表头和详情标签不再被转成大写。
- 删除通知规则、资源标签时明确提示“不可恢复”。

## 2026-11-05 走查待决事项落地

- 作业运行的“触发”列显示真实来源：手动触发显示“手动”、定时显示“定时”，不再一律显示“事件”（需后端 pinpols/batch-platform#1322）。
- 告警卡片恢复“查看作业运行 / 查看工作流运行”跳转。
- 工作流调度设置打开时若发现“Cron + 手动”这类不会被调度的组合，自动改为兼容值并说明。
- 新建作业向导：先选作业类型，编码前缀自动跟随；“触发模式”移到“调度与触发”一步，原“触发”步骤改名“执行参数”；新建作业默认不启用，复核页和创建成功提示会说明不会被自动调度。

## 2026-11-05 任务走查修复

- 从作业运行点“步骤”时只显示这次运行的步骤，不再列出全部实例。
- 重跑、取消、确认告警等不能撤销的操作，确认框不再写“可在列表里恢复”；只有启用/停用、暂停/恢复这类操作才这样提示。
- 只读用户在空的作业定义页不再看到进不去的“去批量导入配置包”按钮。
- 链路诊断里的时间按所选时区显示，与其他页面一致。

## 2026-11-05 中文界面统一

- 作业运行列表与运行概览的“Job Code”“Trace”改为“作业编码”“链路 ID”；工作流定义的筛选与表头、调度设置标题改为中文。
- 新建作业向导的分片策略、重试策略、触发模式不再用英文枚举当占位提示，改为“请选择…”。
- 作业实例详情页的“刷新”改为普通按钮，主色不再落在例行操作上。

## 2026-11-05 品牌标志与加载动画

- 产品标志改为扁平的“时刻表泳道”图形，侧栏、登录页、浏览器图标和桌面/手机安装图标一并更新。
- 页面加载时显示与标志同一意象的泳道动画，不再在每个表格中央放一个大标志；启动页的标志会依次绘出。
- 提示框图标改为与系统其他图标一致的线条风格，深色主题下也清晰可辨。

## 2026-11-04 发布管理与配置包说明修正

- 发布管理侧栏的“实例确认状态”显示中文（如“待实例确认”），不再是英文代码。
- 租户配置包“字段填写说明”的业务场景改为下拉选择，不再横向溢出；长列名旁的“必填/选填”标签保持在同一行。

## 2026-11-04 发布管理与小型对话框

- 发布管理：新增发布改为分节的抽屉；没有发布记录时说明“先存草稿、审批后生效”并可直接新增；版本对比两个版本并排选择；详情里的原始响应默认收起。
- 死信重放、通知重试等小型对话框排版整理，窄屏下不再超出屏幕。
- 深色主题下维护横幅、通知中心悬停等处的底色随主题变化。

## 2026-11-04 工作流定义列设置

- 工作流定义列表支持“列设置”，“类型”和“更新时间”默认隐藏（可随时打开），常规屏幕下不再需要左右滚动。

## 2026-11-04 巡检问题修复

- 作业运行、告警列表的筛选区不再被挤成一窄列：状态和按钮一行，筛选条件整行排列。
- 表格操作列的按钮间距收紧，工作流定义的操作按钮不再折成两行。
- 运维诊断的结果改为字段与数值列表，原始 JSON 默认收起。

## 2026-11-04 表单排版第三批

- 配额策略、资产新鲜度和批次日回放的“日期区间重放”表单按用途分节，短字段两列。

## 2026-11-04 表单排版第二批

- 作业定义（快速表单、编辑、新建向导）、资源队列、批次窗口、业务日历、告警路由和文件渠道表单按用途分节，短字段两列，去掉分组灰框。
- 修复工作流设计器节点、通知中心等处因颜色变量缺失导致的显示异常。

## 2026-11-04 租户切换体验

- 搜索租户时，编码完全匹配的租户排在第一位（如输入 `ta` 时 `ta` 不再排在末尾）。
- 选定租户后，首页新手引导立即把“选择租户”标为已完成。
- 未选租户时的提示横幅不再放第二个搜索框，“选择租户”按钮直接打开右上角的租户切换器。

## 2026-11-04 表单排版第一批

- 修复全站部分主题样式没有生效的问题：抽屉标题下多出的大段空白消失，抽屉和弹窗改为白底，鼠标悬停输入框时边框不再消失。
- 批次日回放提交、文件模板、租户、登录账户、通知渠道和订阅规则的表单按用途分节，短字段两列排列，每节有一句说明。

## 2026-11-04 编辑入口收敛

- 作业定义：列表的“查看运行”直接打开作业详情页的运行页签，不再弹出查看抽屉；系统流水线阶段在详情页显示。“新建作业”和“快速表单”加了适用场景说明。详情页告警页签显示监控规则摘要，并可一键跳到监控策略页修改。
- 工作流：调度设置和时限告警改到“工作流设置”中编辑——多节点工作流在设计器工具栏，单作业工作流在查看页页头；列表只保留启用和调度开关。

## 2026-11-04 P1 页面优化

- 工作流运行拓扑的节点颜色与全站状态标签一致，并随明暗主题切换。
- 作业定义筛选区收为一行：Worker 组、队列、调度类型放进“更多筛选”，有生效条件时自动展开并显示数量。
- 作业实例详情的步骤页签新增“步骤耗时”条，所有步骤放在同一条时间轴上，一眼看出耗时集中在哪一步。

## 2026-11-04 台账页面美化

- 修复全站标签、浅底按钮颜色回落为默认蓝、在浅底上几乎看不清的问题（如权限自查的角色与能力档）。
- 表格中的“查看完整值”眼睛图标只在鼠标悬停该行或键盘聚焦时显示。
- 流水线观测：详情面板不再被截断，长编码自动换行；当前阶段显示中文名；去掉每行的详情图标列，点击 ID 或整行即可查看。
- 路由模拟：条件横排，结果先给汇总，再分规则和 Webhook 两栏显示数量与明细。
- 权限自查：说明界面能力档的含义，含不可访问菜单的分组会标出数量并自动展开。
- 配置同步、租户配置包：导出/模板范围改为简洁勾选清单；“下载配置包模板”不可用时说明原因。
- 批次日回放去掉重复的“新建重放”按钮；原子节点配置中心的运行门控信息更紧凑。
- 作业定义：类型标签改为中性色并完整显示长类型名。

## 2026-11-04 新增与编辑表单统一外观

- 新增、编辑类抽屉统一为同一外观：标题下一句说明、固定的底部按钮（取消在前、保存在后）、三档宽度；保存过程中不能关闭抽屉，也不会重复提交。涉及通知、文件、治理（日历、队列、窗口、配额）、告警路由、作业监控策略、资产新鲜度、分片与租户放置、补跑、标签、租户、账户、系统参数和 API Key。
- Webhook 表单分为“接收地址”和“订阅与签名”两节，并说明 Secret 的签名用途。

## 2026-11-04 新增入口前置条件提示

- 未选择租户时点击通知渠道、订阅规则、Webhook、文件模板、文件渠道和发布管理的新增，会提示先在顶部选择租户，不再毫无反应；通知页签内空态的新增按钮同样适用。

## 2026-11-03 控制台视觉重设计（时刻表方向）第一期

- 全站配色、字号和字体更新：正文与表格字号上调一档，页标题加大，字体改为 Barlow；浅色与深色主题均适用，侧栏随主题切换（浅色白底、深色深底）。
- 状态标签改为带圆点的胶囊，作业类型等分类标签统一为中性色，不再按颜色区分。
- 控制面板新增业务日时刻轨道（按 Worker 组展示当天作业运行的开始到结束，点击进入实例）和「需要你处理」清单（按影响排序，点击直达处理页面）；原有 6 个页签保留。
- 工作流运行列表显示工作流名称和编码，并新增耗时列。
- 控制面板趋势、分布和扩展面板的图表恢复可读高度（约 260px）与卡片留白，坐标轴、刻度和图例不再被压扁。
- 维护设置页重新排版：顶部状态头直接显示服务是否正常、当前维护模式及影响，设置了预计恢复时间时显示维护窗口条；表单分为维护方式、时间窗口、告知用户三节，两种模式改为带说明的选项卡；未保存的改动会明确提示“保存后才会生效”。
- 通知与投递：未选择租户时点击新增会提示先选择租户，不再毫无反应；`?tab=` 链接直接打开对应页签；新增订阅规则时抽屉立即打开。
- 修复侧栏在深底上出现亮分隔线、「登录账户」与「权限自查」图标相同，以及切换明暗主题时侧栏颜色与宽度不同步、组标题被挤成竖排的问题。

## 2026-11-03 首页页签整合与密度优化

- 控制面板的「租户今日计划与执行」与「快速开始」并入页签区，形成今日进度、快速开始、卡片指标、趋势、分布、扩展面板共 6 个页签，默认仍选中卡片指标；快速开始的管理员标题精简为「首条链路」。
- 顶部「刷新」按钮按当前页签刷新对应内容，移除各面板内重复的刷新按钮，错误状态保留重试入口。
- 压缩 6 个页签的卡片留白、图表高度与步骤间距，常规数据下一屏即可完整查看；指标卡改 4 列排列，引导阻塞项清单单行省略并支持悬停查看全文。

## 2026-11-02 筛选与页面密度优化

- 统一状态筛选卡和输入框的对齐与响应式布局，修复审批状态下拉被挤压；主题默认跟随系统，顶栏单击切换浅色、深色与跟随系统。
- 修复未选择租户时 Worker 一直加载及无数据时统计误显示为零，文件模板与渠道标签页不再同时显示。
- 优化租户配置包复选框、维护设置与账户权限页面；压缩批次日历并保留日期状态和详情入口。
- 搜索菜单以图标标识侧栏隐藏页面，并支持筛选；文件渠道以文件中心为主要入口，保留仅获 Worker 授权时的只读入口。
- 显示有权限的日历、窗口和队列入口，修正作业治理快捷操作的权限及配置同步旧链接的页签定位。
- 修正明暗主题下局部加载标识的居中和小容器裁切问题。
- 简化重复的顶部引导和移动预览入口，保留首页引导和界面导览重播。
- 文档站在同源路径提供后端架构图总览，去掉页面 GitHub 编辑入口。

## 2026-11-02 文档站架构图导览

- 统一文档站新增按主题浏览的架构图导览，每张图链接后端权威原文章节，并在构建时随源文更新。

## 2026-11-02 字段宽度与长值交互

- Workflow 设计器的租户切换、锁丢失及模板覆盖保护未保存草稿；作业、配置包和配置同步向导及 AI 输入在切换租户前确认并隔离原租户内容。不同浏览器标签页的请求使用各自的租户上下文，旧租户导出结果不会迟到下载。
- Workflow 节点名称和边条件在后端保存、租户配置初始化及 Excel 导入时按数据库字符上限校验，前端生成接口类型同步更新。
- 作业定义详情的最近运行按精确编码查询，并隔离切换作业或租户后的迟到响应。
- 整理文件流水线页面样式，保持现有布局并满足 UI 复杂度预算。
- 列表搜索栏按字段类型安排宽度并适配窄屏，修复部分页面按一次 Enter 重复查询；短格式输入与长值详情的显示更易辨认。
- 移动搜索清空时取消待执行查询，卡片长标题和明细可换行；JSON 输入在禁用或数据已更新后不会被迟到的文件读取覆盖。
- 文件、作业、运行和调度等页面的部分长标识支持键盘或触屏查看完整值并复制；不适合复制的已有内容支持只读查看。
- 分片、文件渠道、配置发布、通知及 Workflow 调度表单的字段长度和必填校验与对应后端契约对齐。
- Workflow 设计器在快捷保存时提交当前字段草稿；JSON 草稿与画布冲突时提供明确选择，并保留未保存状态提示。

## 2026-11-01 等待关系与通知路由预览

- 调度快照按租户遍历跨日历、作业依赖、依赖就绪和容量等待，以可筛选的关系视图展示；明确实时分页、原始依赖和不完整读取的边界。
- 通知规则支持模拟真实事件的配置匹配候选，区分规则渠道与 Webhook；预览不发送通知，也不判断限流、去重或实际投递。

## 2026-11-01 菜单搜索与运维交互优化

- 修复模板和渠道启停、批次日重放审批／取消及失败项重试的异步上下文切换问题；重试入口与后端平台管理员权限一致，原因输入接受非空内容。
- 搜索结果按当前租户与授权范围刷新，避免迟到响应污染；补充分组去重、窄屏和键盘/读屏支持，隐藏页面定位到可见侧栏入口。
- 执行DAG支持节点明细联动；Trace使用后端时间线，血缘展示可确认的对象关联，批次日计划时间线支持筛选；节假日月视图只标记已返回记录，窗口预览与服务端规则对齐。
- 修正移动Workflow运行ID与定义ID混淆，运行进度使用冻结快照与推送；移动首页显示租户每日进度，覆盖不足时不估算比例。
- 局部测试和真实空数据只读验证不能替代四角色、真实运行快照和完整CI；详见[整改记录](docs/audits/ui-ux/frontend-interface-review-2026-11-01/README.md)。

## 2026-11-01 品牌、加载与页面交互审查

- 保留蚂蚁品牌并统一矢量资产、favicon、PWA与启动图；优化首屏等待、页面遮罩、路由光带和列表骨架，兼顾主题及减少动态效果。
- 修正登录视觉测试拦截到前端API模块的问题，增加表单就绪断言，替换无效白图基线。
- 完成菜单与全路由静态盘点，记录搜索权限/异步、窄屏、高亮与页面交互建议；详见[当日审查](docs/audits/ui-ux/frontend-interface-review-2026-11-01/README.md)，真实业务页全量巡检尚未完成。

## 2026-11-01 配置复制与作业包结果不明提示

- 正式复制、作业包导入及向导创建遇到连接中断、服务端异常或冲突时，提示先核实原目标配置；该提示不提供持久原键或自动结果恢复。

## 2026-10-31 依赖安全与 Dependabot 治理

- 通过 overrides 升级 `undici`（`6.29.1` / jsdom `8.12.3`）、vitepress 嵌套 `vite`（`6.4.4+`）、`minimatch`、`fast-uri`、`serialize-javascript`，处理 GitHub Security 中可修复 Dependabot 告警；同步 SBOM 与第三方许可证快照。
- 新增 `.github/dependabot.yml` 且 `open-pull-requests-limit: 0`，禁止 Dependabot 自动开 PR；季度与安全批次由人工统一提 PR。
- 跟进：`jsdom` 升至 `30.1.3`、补 `@redocly/openapi-core` 的 `minimatch` override；依赖图已 patched 而 Security 仍显示 open 的实例按治理手册关闭。

## 2026-10-31 前端镜像安全更新

- 运行镜像安装包含安全修复的 Brotli 库，构建时要求版本不低于 `1.2.1-r0`。

## 2026-10-27 静态制品错误状态

- 缺失脚本、字体、图片、版本文件、图标和清单保留404，普通前端路径继续history回退；固定名称缓存及原文档/API状态保留。
- 新增独立真实Nginx HTTP回归，镜像取自Dockerfile，不连接真实业务后端；首红、验证和限制见[当日记录](../batch-platform/docs/review/frontend-backend-bug-review-2026-10-27.md#frontend-review-静态制品错误状态续审)。

## 2026-10-27 作业包与向导异步边界

- 导入与打包新建绑定输入、租户、操作者、权限及页面会话，旧响应不关闭新面板或用新编码导航；等待期间重复提交受守卫保护。
- 向导元数据和关联读取按范围丢弃旧响应，切换后清空旧选择；异步步骤校验不重复推进或沿用旧上下文。
- 打包向导、JSON导入/导出入口及路由与服务端ROLE_ADMIN边界对齐；租户管理员的普通作业新建和编辑保留。

## 2026-10-27 配置复制源目标保护

- 更换源租户时移除重合目标并保留其余选择；提交前再次拒绝源目标重合，避免把去除环境字段的复制包回写源租户。
- 前后端同步中文/英文提示及请求集合元素约束说明；非法请求在写入前拒绝。

## 2026-10-27 租户复制预览与提交上下文

- 复制、Overlay和作业矩阵预览随输入、账号和面板代次失效，迟到读取不会覆盖新结果或解除新预览的忙碌状态。
- 正式复制与试运行在校验期间即锁定本次操作；关闭、编辑或写权限变化后不续发旧请求，按服务端HTTP方法策略，维护期间同时阻止这些POST预览和复制。

## 2026-10-27 租户初始化异步写入边界

- 初始化校验绑定当前面板、目标、输入、账号及写权限，关闭、切换或进入维护后停止旧操作；校验期间重复点击不再产生多笔写请求。
- 旧请求回包不关闭重新打开的面板或覆盖新上下文结果，首次已打开及目标变更场景同步目标展示。

## 2026-10-26 租户初始化目标与结果修复

- 手写配置 JSON 不再覆盖界面选择的目标租户、执行模式及试运行开关，保留配置类型过滤。
- 初始化按真实逐租户、逐条目结果提示；失败或部分失败保留面板，只有完整成功才显示完成并关闭。

## 2026-10-26 配置同步原命令恢复

- 配置导入超时或响应丢失后保留原请求身份，刷新后可按原环境、租户和输入恢复；未知时阻止新导入，重试沿用原键，不保存配置正文。
- 增加原同步查询与回执核对，未找到或 RUNNING 不推断未执行；已确认终态后释放对应记录，部署/API地址、账号和租户相互隔离。

## 2026-10-26 配置同步快照与审计上下文修复

- 配置同步确认固定完整环境、目标及 JSON，输入或操作上下文改变后重新确认；旧预览和导出不恢复过期结果，导出与预览乱序保持最新操作展示。
- 同步审计清空租户及快速往返时立即失效旧列表和核对响应，保留真实业务结果与待确认状态。

## 2026-10-26 配置发布与补跑审批上下文修复

- 配置创建、回滚和提交审批固定原租户及操作代次，异步校验、二次原因输入、租户或权限变化后不续传旧操作；迟到读取不恢复旧详情、依赖或列表。
- 补跑审批列表只展示当前租户和最新页响应，旧请求失败不清空新结果，切换租户关闭旧详情。

## 2026-10-26 Atomic 参数预设校验

- 列表和映射参数按 JSON 数组或对象保存；格式错误及 Shell 参数中的明确凭据语法会在提交前提示。服务端同时校验字段类型，拒绝无效配置入库。

## 2026-10-26 实例与告警操作上下文修复

- 作业实例列表、详情与告警操作绑定确认时的租户、目标和操作者；切换后停止排队请求并忽略迟到结果，正常重试、取消和告警操作保持可用。
- 告警查询切租户后使用当前范围，补全作业部分失败及演练终态分类，避免对终态显示取消操作。
- Workflow 运行深链先解析筛选和分页，按定义编码查询时等待定义解析，避免首次错误查询全部 Workflow。

## 2026-10-26 Outbox 重投范围与结果修复

- Outbox 重投固定当前租户、操作者与写权限，确认和批量排队期间切换上下文会停止剩余发送；旧查询不覆盖新租户列表。仅管理员和租户管理员可写。
- 人工重投允许 FAILED/GIVE_UP，以服务端实际 resetCount 计成功；并发发布导致零重置时显示失败，避免 HTTP 成功被误认为已重投。

## 2026-10-26 分页、共享状态与设计器会话修复

- 移动列表在加载中刷新可重新加载第一页；共享作业候选和导航徽章丢弃旧租户/旧请求结果，切租户不再被旧请求阻塞。
- Workflow 设计器隔离旧详情及锁回包，切换新建清空元数据，离页释放锁并保护未保存内容；保存期间的新编辑保持未保存，新建成功保留当前草稿。验证见[续审记录](docs/reports/2026-10-26-frontend-bug-remediation.md#全工程续审第二批)。

## 2026-10-26 前端异步状态与操作目标修复

- 通知规则、Webhook、密钥和自助申请固定表单/确认时的租户；切换租户清理旧表单与列表，旧响应不覆盖当前结果。自助暂停/恢复只提供当前租户 Workflow，切换后需重新选择；共享作业搜索丢弃旧租户和旧关键词结果。
- 维护状态拒绝旧版本回滚及同版本撤销已生效的计划维护，组件卸载后不接收轮询结果；修复自助通知订阅字段显示。
- 配置包更换文件或重新上传时清除旧令牌/预览，上传、行修复和应用绑定文件身份，避免应用错误工作簿。详细证据见[本轮 Bug 记录](docs/reports/2026-10-26-frontend-bug-remediation.md)。

## 2026-10-26 维护通知窗口说明

- 维护设置说明固定服务编码的通知范围、Console 缺省范围、未知编码保留告警及有限截止时间；部署完成 Alertmanager 联动后生效，不改变服务启停和业务路由。同步中英文文案与维护设计说明。

## 2026-10-26 能力对齐与运行观测补齐

- 统一文档站对两份超长历史证据按完整块分卷，保留权威正文、原章节链接和前后卷／目录导航；工程标准采用标题搜索，正文继续完整可访问，既有体积预算和HTML禁用设置保持不变。修正执行日志两条原有章节导航引用，构建前加入分卷完整性回归。

- 死信重放与批量选择仅向ADMIN开放，维护冻结时禁写；危险确认、表单提交及批量请求固定并复核当前租户／操作者，切换租户或写权限后丢弃旧表单，避免误用新租户提交旧死信ID。真实DISPATCH验收覆盖传输中断后的未知结果阻断、核实审批恢复，以及8 MiB文件／sidecar／回执一致性。
- 死信页切换租户立即清除旧列表和详情，旧请求成功或失败晚到均不覆盖当前租户数据、错误和加载状态。

- 补齐PROCESS成功阶段的实际计数展示：作业详情与Pipeline共用后端安全投影，COMMIT显示实际发布条数；真实0、未知及旧新尝试保持区分，不返回原始输出摘要。双库真实COMMIT中断恢复验证600条数据及页面进度正确，Atomic共用夹具回归独立通过。

- 完整本地门禁发现并修复批次日重放父组件测试缺少维护状态依赖的问题；运行依赖升级markdown-it至15.0.3、锁定follow-redirects至1.16.2，同步许可证／SBOM，生产依赖审计恢复为0漏洞。修复公告见[follow-redirects](https://github.com/advisories/GHSA-q3jh-wrc6-jgq8)与[markdown-it](https://github.com/advisories/GHSA-gfr2-rv44-r23c)。

- 修复列表“更多”菜单点击冒泡误打开行详情；作业批量重试／取消、详情重跑与移动端重跑／终止按后端 ADMIN 权限显示，并在确认后复核当前租户与写权限。

- Workflow 节点及整轮重放入口按后端权限仅向平台管理员开放，确认后复核租户、运行与权限。详情中的执行／等待／失败节点来自完整冻结节点快照，保留多个并行位置，失败时不再误显示根运行的 END 游标；运行图默认适应画布，缩放工具继续可用。
- Workflow 进度快照与推送携带根运行持久化的开始、结束时间，详情页随推送更新；同状态下补齐时间也会推送，未知时间保持为空。

- 真实IMPORT文件链补齐Worker中断恢复与页面进度验收：原文件的固定六阶段、LOAD记录数及父Workflow图经完整快照推送更新。修复续跑成功后旧阶段仍显示运行中，以及托管上传对象被对账重复登记到默认租户的问题；本地真实浏览器验证600条数据不重不漏、对象仅一条登记，其他恢复与DAG组合仍按主实施矩阵推进。

- Atomic 参数预设、OIDC 身份绑定、取证导出、Worker 已认领任务/终态子任务诊断、Workflow 定义版本差异和人工文件入站入口已接入现有页面；人工上传支持绑定文件组、业务日、必需文件和IMPORT模板，确认对象内容后才触发关联Workflow；Worker认领任务接口收窄为12字段白名单摘要，不返回租户ID、任务载荷、有效参数、心跳、结果或错误正文；操作范围与敏感信息展示按租户和角色约束。
- 批次日重放页增加结果版本治理；Console 只返回版本元数据，不暴露原始载荷或内部存储引用，提升/拒绝动作记录操作审计。真实认证浏览器验收覆盖唯一 EFFECTIVE、归档、四角色、跨租户拒绝和零残留。
- 新增readiness/Workflow容量持久等待安全查询，并接入调度快照页签；租户日统计留在运维总览，作业阶段、Workflow DAG与Pipeline进度留在各自详情/观测页。G07–G12及B01已完成各自本地真实认证浏览器与持久化验收，其中G12使用START→END控制图；真实文件Worker阶段和恢复继续按P01/P02验收。
- 作业详情暂停/恢复通过真实 Worker 浏览器闭环：管理员可执行 RUNNING→PAUSED→RUNNING，租户管理员由后端拒绝，推送和持久状态一致；在途任务继续收尾。租户日统计表修复窄屏裁切，保留完整状态列并支持键盘聚焦横向滚动，动态标签有中英文缺省兜底。
- Atomic 运行态面板通过真实 Worker HTTP、Console 反查及四角色本地验收；查询可用与禁用降级两种模式均通过，运行态仅返回脱敏后的有效门控，读取权限与角色一致。
- 控制 DAG 真实验收覆盖 Workflow 暂停/恢复、全快照推送、冻结图与终态未执行节点；租户统计保留在运维总览，手工日期数据不冒充 Quartz 或当前业务日。

## 2026-10-25 作业与 Workflow 时限策略配置

- Workflow 定义列表新增根级监控策略入口，支持三类规则配置、只读权限、租户切换与过期响应保护，复用后端策略 API。
- Job 监控策略允许 MANUAL 定义预先配置就绪规则；完成期限提供绝对钟点与相对窗口互斥选择，列表展示与保存按实际配置处理。独立手工运行没有资格依据时不判断迟到。
- 同步生成 API 类型和用户说明；界面定向用例与类型检查已执行，整体自动解除、渠道恢复和最终联验仍按配对后端专项计划推进。

## 2026-10-24 表达式与复合判断可读性

- 拆分 10 个文件中已确认的嵌套业务转换，另在 14 个文件提取 18 处业务判断；合计 24 个不同源码文件。批量启动选择校验仍在权限及日期分支通过后计算，保留短路、异步顺序和调用次数。
- 同步可读性文档和配对后端逐项清单；只做源码/AST 核对，未运行类型检查、构建或应用测试。

## 2026-10-24 租户Pipeline定义退役

- 移除旧Pipeline定义页面、路由重定向、CRUD/事件客户端和相应旧场景；系统固定阶段元数据与文件Pipeline运行观测继续保留。
- 按后端OpenAPI重新生成类型，移除旧定义接口及运行响应中的旧定义ID；不提供旧入口兼容。

## [Unreleased]

- 修复旧认证资料在退出、重新登录或租户往返后覆盖当前身份及清除新请求复用的问题；仅最新会话请求可更新资料，保留正常并发去重，认证/租户/权限关联 43 项通过。

- 危险确认在租户、主体、权限或维护变化后失效；修复 Workflow 详情的旧确认/节点/预览、Worker 运维目标以及调度快照串用。相关 46 项定向回归通过。

- 修复审批、分区及日历依赖等待在确认期间切换租户或实例后仍提交旧目标的问题；隔离旧列表回包，保留正常批量审批、分区重试及等待解除，新增 19 项交错与成功回归。

- Atomic 节点配置中心支持在当前租户内保存、查询和复用参数预设；仅管理员角色可操作，敏感字段在前端提示并由后端校验拒绝。保存不会执行或发布工作流。

- 批次日列表和窗口增加治理抽屉：补扫预览、历史缺口候选、六种合法治理动作及自动补扫暂停/恢复；按角色、租户、当前状态和原因约束操作，写后读回冻结状态。
- 未确认治理命令在标签页按用户/租户/日历恢复，刷新后保留原幂等键；存储损坏、过期或不可用时阻止替代请求，迟到确认不删除新命令。

- 修复SSE新连接反复申请一次性票据时复用短时幂等键、导致409的问题；每次发行新键，同次HTTP重试保留原键。Workflow原键重试语义保持；44个相关用例、真实票据刷新和批量回执联验通过，正向窗口WARN无UNKNOWN。

- 控制面板新增租户业务日五层进度统计和状态分布，按计划投影覆盖决定计划分母是否完整；进度以完整快照推送为主，并防止迟到查询覆盖新推送。

- Workflow运行详情与DAG查看页接入冻结执行图和完整快照推送，展示并行节点状态、当前步骤、分区进度与卡点；失联保留最后快照并补查，区分节点结束比例与成功计数。 Workflow响应同时保留节点状态并返回关联Job实例状态，READY节点可在关联作业运行时显示实时执行态而不改写Workflow模型；真实Atomic Worker浏览器子链路通过，Quartz计划仍待验。
- 作业/Workflow运行详情补暂停和恢复操作，限制配置同步入口及运行敏感操作权限。

- 修复 Workflow 调度列标题缺失，以及批量结果表注册列时空行探测触发不存在状态翻译的问题；批量发起已完成本地真实认证、失败项原键重试与刷新核对验证。

- 工作流定义支持最多50项的独立批量发起、逐项结果和明确失败项重试；原请求身份按标签页/租户保存，未知结果须先核对，刷新和列表排序不生成替代键；预检单独操作。

- Job 独立预检提示明确仅检查当前 Job 定义与必需参数，Workflow 日程和 DAG 不在本次预检范围；同步后端 OpenAPI 生成说明。

- 配置同步 RUNNING 日志提供管理员“核对已提交结果”，仅读取服务端收据补录原审计；操作时固定租户/日志身份，阻止迟到刷新覆盖已核对结果。
- 增加真实认证的配置同步、终态冷热历史与审计恢复浏览器场景，夹具按唯一租户清理并断言零残留；Vite 忽略测试输出，避免 trace HTML 触发开发页刷新。

- 区间 Replay 的预览、提交和子 session 响应绑定当前日期/租户/操作身份，切换目标后旧结果不再覆盖页面；修复步骤列表分页变量自引用，并消除响应/缓存空值类型阻断。
- 日期区间 Replay Operation 可下钻到每日 session 和 entry 明细；仅为未创建子运行的失败提交项显示重试入口，并要求填写原因。
- 通知渠道表单在租户切换期间不会继续提交；租户列表迟到响应、同名渠道和删除确认竞态均由组件回归覆盖。

- 终态恢复支持 PUSH 并区分服务接纳、设备失效与首次决定；手机 Job 通知固定链接租户和操作目标，忽略切换租户后的旧响应，避免确认弹窗期间将操作改派。

- 通知管理和事件目录说明 Job SLA 告警使用告警中心通道；修正 Webhook 事件示例，同步后端订阅校验契约。

- 终态通知恢复列表增加业务事件列，区分 Job 与 Workflow 通知；同步共享恢复接口的生成说明。

- 通知管理新增终态投递恢复页：管理员核对接收端未处理后填写原因和凭证重投，冻结租户/原目标与请求身份，明确区分排队和投递完成，并可跳转关联审计。同步 OpenAPI 生成类型。

- 配置同步日志在最终结果未确认时显示“结果尚未确认”，保留计划总数并隐藏暂存的成功/失败/跳过数；已完成日志继续显示实际统计，中英文文案同步。
- Workflow 全量保存的生成请求类型要求 `expectedVersion`；补齐节点跳过原因的 OpenAPI 类型并修正 Trigger 动作 schema 引用，避免写入版本与运行原因在前后端契约中丢失。
- 修复类型检查只读取空根项目的问题：显式检查应用 TS/Vue 和 Vite 配置，生产构建复用入口，并增加临时项目的范围正反例。补齐 Node 开发类型和依赖清单；已暴露的实际源码类型错误继续按整合计划修复。

- 工作流与作业运行提示明确为请求已受理，资源可用后再创建运行；不再将异步排队误报为运行已创建，中英文文案同步。

- 批量日 SKIP、REOPEN、SETTLE_EMPTY 的 API 契约明确要求操作原因；人工跳过是义务豁免，不表示作业成功。已重生成 OpenAPI 类型。
- Bundle 创建、跨租户导入和 ConfigSync 导入现在按服务端逐租户结果及条目失败数判定业务成功；全失败、部分失败或响应计数不一致时保留表单/导入内容，不跳转或显示成功，并提示待检查租户。API 响应同步为 OpenAPI 生成类型；作业优先级编辑范围同步为 1–9。
- 标签行保存/删除固定使用查询结果对应的租户与资源身份；筛选草稿变化时禁用旧行操作，且丢弃迟到查询响应，避免对另一资源执行写入。
- Workflow 节点“跳过”操作只对 FAILED 节点显示，与后端管理服务准入条件一致。
- 自助补偿入口限定为 JOB 实例补偿；实例候选按当前作业和业务日检索且必须选择，前端提交实例号，后端复核租户/作业/业务日并将真实实例 ID 绑定审批目标，拒绝无法解析或不匹配的目标。
- API 拦截器仅对服务端明确标记的已完成幂等重放静默；自动幂等键请求收到 `STATE_CONFLICT` 时保留错误日志和用户提示。
- Job 创建/编辑表单按后端 JobType 枚举展示，不再保留 `WORKFLOW` 包装作业类型或对应文案；Workflow 仍作为独立定义管理。
- Trigger 运维列表、暂停/恢复动作及其 API 类型使用 Workflow Code，与 Trigger 管理接口保持一致。
- 更新 2026 Q4 前端生产与开发依赖，重新生成锁文件、SBOM 和第三方许可证清单；保留直接依赖版本约束并通过依赖审计。
- 作业定义列表新增触发模式和上游依赖展示/服务端分页筛选，新建表单可配置触发模式；修正调度类型提示把事件入口混为一谈的问题，并同步中英文案与后端 OpenAPI 生成类型。
- Workflow Run 节点明细现在显示跳过原因类别或人工说明，旧运行会明确显示未记录原因。
- Workflow 设计器 JOB 节点新增租户批次窗口选择，窗口作为节点级执行覆盖保存；受管单作业流程允许改窗口但不开放固定图结构编辑。
- Workflow 定义列表展示独立定时启停状态并提供暂停/恢复操作；该控制只暂停 Quartz 定时触发，不禁用手动/API 运行，且不与 Workflow/Job 执行启用状态混用。
- Workflow 定义列表新增调度设置对话框，可编辑类型、Cron/固定频率表达式、时区、触发模式、业务日历及依赖作业；依赖选项来自当前租户作业编码并保留历史值供清理，使用带版本号的 schedule-only API，避免全量替换 DAG。
- Job 快速新建不再配置或写入 Job 调度，固定使用 MANUAL；Job 编辑不再暴露或提交旧调度字段，Job 详情将旧值标为兼容信息并引导到关联 Workflow 管理实际触发计划。
- 从作业详情展示后端提供的固定 System Pipeline 阶段；移除可编辑 Pipeline 定义菜单及旧 `/jobs/pipelines` 路由，用户从作业定义查看系统阶段，历史 Workflow Pipeline 深链暂时按关联 Job 编码打开。
- Workflow 定义列表新增显式顶层“运行”入口与业务日期选择，调用 Workflow ID 触发 API，成功后打开整体 Workflow Run；作业定义与工作流定义仍为分开的联动对象，Pipeline 阶段仅作为运行详情保留。
- Workflow Run 详情支持展开 JOB 节点查看关联作业实例、分页分区状态和 Pipeline 阶段状态，并可继续打开完整作业实例或阶段观测；历史未关联节点与控制节点明确显示无作业实例。
- 设计器中的历史 FILE_STEP 改为只读迁移/历史展示，不再加载租户 Pipeline 选项，不允许编辑或删除旧 Pipeline 关联；新建面板继续只提供 JOB/GATEWAY 等受支持节点。
- 租户配置复制矩阵不再展示 Job-Pipeline 关联；同步移除后端响应字段并重新生成 API 类型，新的 Config Sync/Job Bundle 不再提供租户 Pipeline 定义作为可复制资源。
- 配置包导入遇到旧 Pipeline sheet 时只显示阻断错误；移除已取消的参数迁移提示和 Pipeline 写入计数展示，并重新生成后端 API 类型。
- 修复统一文档站搜索索引随后端历史设计稿增长而超出全量 CI 预算：带日期的设计稿保留页面和标题搜索，当前设计、API 与运维文档仍全文索引，不放宽既有体积上限。
- 明确个人展示时区与平台业务时区的使用边界，在桌面和移动端提供说明、筛选器显示时区提示，并统一维护页更新时间的展示时区。
- 维护模式支持计划开始时间：开始前展示公告与倒计时，到点后以服务端 `active` 状态统一触发路由降级、写请求拦截和重点写操作禁用；同步后端 OpenAPI 生成类型并补回归测试。
- 侧栏状态点改为跟随维护同步、计划维护、只读/全冻结、管理员诊断旁路及已观测降级动态展示；未同步或状态过期时明确显示未知，不再固定显示“服务正常”。
- 优化侧栏服务状态提示的交互线索，并补充工作流设计器依赖 E2E 覆盖及中英文案。
- i18n 消息守卫新增中英文 key 集合严格对齐检查，并补齐心跳详情标题词条，避免单侧新增翻译在构建后才暴露。
- 普通 E2E 统一从单一配置读取默认语言，禁止中英文任选断言；页面巡检标题和配置同步文案改由生产 i18n key 解析，双语覆盖仅保留在国际化专项测试。
- 新增系统管理员维护设置页，支持全冻结与只读维护、公告和预计恢复时间；维护期间管理员诊断旁路不再解除业务写保护。
- 将首次界面 Tour 升级为按用户和租户隔离的角色化引导中心，以作业、租户就绪度、Worker 和成功运行的真实数据推进任务，并补齐配置与 SDK 帮助入口。
- 工作流 JOB 属性新增当前流程上下游与作业定义前置/后置依赖概览；节点搜索与画布选中状态保持回显，后置作业按租户服务端分页查询，依赖信息明确区分只读作业定义关系与可编辑流程连线。
- 作业依赖面板在未绑定作业时提示下一步，查询失败提供重试、后置分页显示加载状态，过期请求不再污染当前节点状态；补充多节点类型、禁用作业定义与依赖分页的真实后端浏览器验收。
- 统一筛选栏、抽屉、表单、紧凑表格与指标卡的交互和视觉规范，补齐键盘提交及窄屏适配；配置包导入限制为 50 MB 内的 `.xlsx` 并校验预览下载地址，同时修复配额与通知页国际化遗漏。
- 工作流设计器改为结构化依赖编排：按选中节点或依赖自动追加、插入和布局节点，支持多个 JOB / FILE_STEP 节点以及网关分支和汇聚；默认横向展示作业链，节点连接桩随布局方向切换，加载和依赖拓扑变更后自动重排，并提供放大、缩小和适配全图控件。用户可通过属性区新增、改线、配置条件、启停及删除依赖，并阻止重复、自环、非法起止方向和循环依赖；收紧画布外围留白、缩小工具栏与节点库控件，并将未选租户提示统一为紧凑通知条。
- 新增联合版本准备脚本，集中更新前端版本清单与 Changelog；移除独立 release-please 流程，版本 PR 由配对后端 workflow 统一创建。
- 新增前端增量可读性门禁：对变更的生产代码用 AST 检查深层嵌套调用实参与返回表达式，跳过简单 fluent 链和回调体；不改业务逻辑，也不机械禁止 Builder。
- 新增代码可读性治理规范和前后端联合审计；权限自查页改用判别联合建模可搜索的菜单权限树，并统一复用页面标题国际化 key；导航分组由顺序元组派生类型并增加唯一性测试，避免分组与标题规则漂移；收敛重复选项清洗与复杂调用表达式，不改变路由、权限或请求语义。
- staging Playwright 必须使用显式前端/API origin 与账号，拒绝本地地址回退且不启动本地 Vite；发布必验 E2E 的 skip/缺失会阻断验收，可选 skip 汇总到 Actions Summary，并要求治理预算扩张有到期审批。
- 优化运行与审计详情的高密度信息呈现：工作流运行以 DAG 和节点状态为主，作业运行增加时间线与摘要，文件流水线补充分页记录的选中详情，AI 审计完整内容统一在详情抽屉查看。
- 侧栏按作业准备、文件、调度、运行和告警的使用顺序重排并统一中英文案；权限自查加入平台管理菜单，改为可搜索的分组树形视图。
- 统一页面表单、弹窗和抽屉的提交操作区：次操作在前、主操作在后，右对齐并使用一致的分隔线、间距和窄屏换行；移除保存/重置按钮的装饰性图标并补齐键盘提交与执行中防重复操作。
- 服务降级提示展示服务名称；Worker 离线时显示实例；Grafana/Tempo 使用可选部署地址，移除 localhost 探测。
- 作业定义列表将快速表单提升为与新建作业、配置包导入并列的入口，并移除用户熟练度标签。
- Bundle 跨环境导入支持拖入或选择导出的 JSON 文件，并复用现有文件类型、大小与 JSON 格式校验。
- JSON 摘要入口改为紧凑查看图标，悬浮、键盘聚焦或触屏点击均可打开格式化预览，减少表格摘要列占用。
- 统一状态筛选器的语义色配置，修复租户、文件模板及通用启停筛选传入无效颜色字段导致状态色缺失的问题。
- 精简调度快照页错误提示与刷新成功反馈分支，修复 UI 复杂度预算门禁超限。
- 修复审批状态筛选项使用无效颜色字段的问题；待审批、已通过和已拒绝现在按状态语义显示色标，全部选项保持中性。
- 统一只读 JSON 展示为纵向缩进结构，详情与审计摘要通过可复制的预览层查看，并解码后端 HTML 实体编码，避免长 JSON 横向铺开或显示 `&quot;` 等源码。
- 调度快照查询失败由页面错误状态统一呈现，静默重复请求 Toast；区分旧快照与部分加载，无快照时只显示一处重试与诊断入口。
- 作业创建向导统一步骤条、表单与操作区的居中宽度，输入控件按内容列等宽铺开，窄屏下命名字段改为纵向排列。
- 作业实例心跳进度面板精简任务信息重复展示，明确自动刷新状态；优化无进度提示层级并为读取失败提供就地重试。
- 统一 API 与页面错误提示，避免向用户暴露代理响应、后端技术信息和未知错误键；优化移动端导航与页面操作空间，并修复 AI 抽屉关闭后的键盘焦点恢复。
- 作业定义创建提供八步业务向导，文件、工作流和告警关联分别独立呈现；作业列表默认提供新建向导，熟练用户快速表单保留在次级入口。批次日重放增加作业/结果版本选择、完整预览分页及业务动作说明，批量重试/取消展示逐项结果；侧栏分组文案按运行、异常、作业准备、文件核对和批次安排等用户任务表达，路由与权限不变。
- 批次日重放提交遇到网络超时/断连后保留原请求和预览凭证，提供“查询提交结果”操作；查询复用同一业务意图并使用新的 HTTP 幂等键，避免用户盲目重复提交。
- 移除桌面路由切换时覆盖主内容区的通用骨架层，保留顶部路由进度条及页面自身的数据加载骨架，避免首屏内容被半透明遮罩压暗。
- 配置包导入向导统一上传区、上传/导出操作和 Apply 按钮布局；告警 Trace ID 筛选改为完整值精确匹配并为复制操作提供反馈。
- 告警路由、资产新鲜度策略和配置同步日志列表增加服务端分页，统一使用每页 15 条及标准分页选项。
- 命令面板为仅可通过搜索访问的侧栏隐藏菜单添加标记，便于区分常驻导航与低频页面。
- 新增控制台交互约定，统一筛选提交时机、状态分段颜色与顺序、列表操作层级、日历、图表空态、JSON 展示、全局提示和国际化验收原则，并接入文档索引。
- 前端镜像支持作为平台 Compose CD 的可复用构建步骤返回 immutable digest；部署 overlay 接入共享容器网络并移除本地源码构建配置。
- 作业监控策略页按调度类型展示完成期限：Cron 配截止钟点，固定频率配触发后宽限时长；列表摘要同步显示对应单位。
- Docker 镜像不再内置 `backend:18080` 上游假设；部署 Compose 必须显式配置 Console API 上游，并清除仅供本地开发使用的 `host.docker.internal` host-gateway 映射，缺配置时 fail-fast。
- 配置包向导支持选择一个或多个作业场景生成精简模板；场景未选择时不再默认下载全量示例，API helper 同样拒绝空场景请求，并说明未提供配置不会被删除、删除应在对应配置页执行。
- 配置包 Apply 按角色显示；租户管理员可应用本租户业务配置，平台资源字段由后端授权守卫拒绝，不能通过旧全量工作簿绕过。
- Apply 请求绑定最近一次预览的服务端一次性令牌；行内修正或重新预览会使旧令牌失效，阻止基于用户未确认版本写入。
- 配置包行内修正携带当前预览版本；多副本之间的并发修改由服务端原子比较版本，旧页面收到冲突后需刷新预览，不再静默覆盖新数据。
- 租户管理员的作业创建/编辑不再展示物理队列和 Worker 分组字段，提交时也不发送这两个平台资源字段；平台管理员表单保留原有资源配置能力。
- 文件通道配置编辑器明确提示凭据掩码的保留、替换和清除语义，避免用户把 `****` 当成真实新凭据保存。
- 通知渠道配置编辑器说明敏感字段和 Webhook 地址的掩码保留、替换及清除行为。
- 批量日回放增加完整预览确认流程：展示候选与影响明细、分页浏览，输入变化或预览过期后要求重新预览；提交携带后端一次性预览凭证，避免执行内容偏离确认内容。
- 新增独立作业监控策略页面，按作业维护运行过久、到期未启动和结束过晚的告警阈值与等级；普通作业创建和编辑表单不再重复承载这些高级策略。
- 整理测试配置与持久化键的事实来源，复用共享浏览器存储桩，并补充测试约定；运行行为和已发布的存储键值保持不变。
- 将 Playwright 与 storage-state 脚本中的持久化键和平台服务地址改为读取权威来源；CI 门禁覆盖 Vitest、E2E 和 CJS 登录态准备脚本。
- 将 onboarding 引导完成标记并入持久化键事实来源，保留既有键值与用户已保存状态。
- 同步后端 OpenAPI 已发布的 Worker `taskCapabilities` 与 `WorkerTaskCapability` 生成类型，不改变前端运行行为。
- 修复登录页等普通品牌图标用法未裁切素材白色圆角，避免深色背景出现白角。
- 重设计“我的账户”页面的信息层级与等高双栏面板；新密码生成/复制操作移至输入框外侧，保证表单字段等宽并在窄屏下换行。
- 增加可由后端 OIDC 提供方状态控制的企业单点登录入口；认证仍由后端完成，登录失败显示统一提示，本地密码登录保持可用。
- 修复 OIDC 回调缺少浏览器关联校验的问题，并为 Vite dev/preview、生产 Nginx 增加授权与回调反向代理，Service Worker 不再将这些路径回退到 SPA。
- 收敛前端供应链治理：Node、GitHub Actions、Docker 基础镜像使用不可变版本与完整性校验，Renovate 改为季度只读盘点，不再自动创建或合并依赖 PR；受控覆盖 Mermaid 传递依赖 KaTeX 的低危漏洞版本。
- 收紧 CodeQL 设计资料排除范围：仅排除离线 HTML 原型，同目录的 TypeScript/JavaScript 继续纳入安全扫描。
- 对齐后端固定契约治理：Trigger 列表与操作使用生成响应类型，移除后端未接收的列表租户参数和多形态兼容解析；普通触发仍返回实例号，dry-run 对象分支补入 OpenAPI，Lineage 证据行改为精确生成字段，仅 metadata 保留动态 JSON。
- 优化桌面与移动端高频入口：主题模式移至顶栏常驻选择，账号区支持长用户名紧凑展示、时区选择与暗色主题，文档抽屉/独立文档页跟随控制台主题；同步补齐前端文档逐项审查记录与入口说明。
- 同步后端 OpenAPI 对已弃用 Worker 计数接口的生成类型注释，保持前后端契约检查通过。
- 收敛环境变量治理：扫描 HTML、Docker、Compose、`.env` 和 workflow 引用，移除 `VITE_APP_TITLE` 例外，并清理已弃用的 Worker 计数 wrapper 与遥测用户 ID 空实现。
- 清理 GitHub Code Scanning 告警：telemetry 会话 ID 与 E2E 数据后缀改用 `crypto` 随机源（替换可预测的 `Math.random()`）、Mermaid 标签补齐反斜杠转义、`purifyHtml` 单测改为断言 DOMPurify 委派契约而非自查正则；设计交付物里的离线 HTML 原型通过 CodeQL `paths-ignore` 排除，不再计入安全扫描。
- 「我的 Worker」列表响应类型由运维 Worker 页的 `ConsoleWorkerRegistryResponse` 改为接口实际返回的 `MyWorkerResponse`，同步后端 OpenAPI 新增的 `port` 字段，并在表格中展示 Worker 实际监听端口（未上报显示 `—`），修复类型字段集错配导致 `maxConcurrent`/`port` 被静默丢弃的问题。
- 跟进收敛前端生产文案中的内部实现词，去除可见提示里的 ADR、Phase、paged-all、SdkTaskHandler 等实现细节，并统一 Worker 指纹、自定义任务类型和原子节点的中英文表达。
- 上线前统一前端生产文案：收敛工作流设计器、配置导入、链路诊断、审批、Worker 与原子节点页面中的内部实现口吻，路由兜底标题同步改为专业简洁表达。
- 优化控制面板租户初始化引导的文案准确性、层级字号、辅助文字对比度和卡片操作提示，避免将“暂无运行数据”误判为“未接入”。
- 文件流水线进度移除吞错兼容逻辑，失败明确告警并保留最近成功采样和时间；响应类型改用 OpenAPI 派生类型，SSE 刷新失败不再误报刷新成功。
- 将 AI 助手入口改为桌面右下角和移动端底部安全区之上的固定悬浮按钮，继续由后端能力白名单控制显示。
- 修复 AI 助手悬浮入口被顶栏 backdrop-filter 限制在顶部并裁切的问题，改由桌面布局根层承载。
- 修复控制面板指标卡片桌面端宽度不一致的问题，并收紧侧栏品牌图标四周留白，兼顾折叠侧栏布局。
- 增加紧凑 favicon 与 PWA 品牌图标，修复浏览器标题栏缩小后蚂蚁图形过小的问题。
- 新增上线准入文档门禁，确保工程成熟度路线图、上线准入清单和文档索引持续覆盖角色权限、真实验收、发布运行时和证据留存口径。
- 修复无 AI 助手权限账号仍触发能力接口请求导致页面巡检出现 403 的问题，并收紧审批页 E2E 中同名刷新按钮定位。
- 压缩作业运行、告警、Outbox 和登录账户等列表页筛选条及搜索框宽度，降低筛选区首屏占用，优先释放主体列表空间。
- 账号管理新增批量开户向导：下载模板、上传预检、逐行修正与确认，并仅在提交结果页展示一次性初始密码；补齐中英文文案和桌面、移动端交互。
- 同步后端批量开户操作查询的 `targetTenantId` 可选过滤参数生成类型，用于按目标租户确认跨租批次。
- AI 图片对话补齐上传不确定、流式中断和重复发送保护的前端回归覆盖，并将开发计划文档收口为本地已落地项与环境验收项两类。
- 移除 Windows 原生 PowerShell 部署助手 `scripts/deploy.ps1`；生产部署基线统一为 Linux，Windows 开发机使用 WSL2 + Docker Desktop，Compose CD 由 Linux SSH 部署入口承接。

- 清理无调用且引用失效设计稿的根目录 `_design.mjs`；UTF-8 门禁正确跳过工作区中尚未暂存的删除项；主页同步补充贡献范围、契约边界和验证入口，并将 Node 徽章对齐到唯一支持的 Node 24。
- 前端镜像构建增加 nightly 变更 gate：按北京时间前一日检查前后端代码/配置变更；后端有变更时等待配对后端 `daily-sim-strict-validation` 的 `sim-and-strict` 成功后再构建，发布与手动路径保持不变。

- AI 助手增加受控图片选择、拖放、粘贴、预览、历史恢复与回答复制，并通过后端能力接口决定入口和上传边界；Nginx 仅放宽专用上传端点，普通 API 代理策略不变。
- AI 图片选择失败统一提示格式、大小、分辨率或数量限制，不再误用文本附件长度提示。
- 前端 PR、Full Gate、Node 24 兼容和本地治理改为执行全部独立检查后统一汇总失败；SBOM 许可证门禁新增未知许可证阻断及 CPAL、EUPL、Commons Clause、Elastic、PolyForm 风险策略，并为缺少包元数据但 tarball 明确采用 MIT 的 `khroma@2.1.0` 登记精确证据；依赖文件提交前自动刷新并暂存确定性合规产物。
- 统一文档站支持前后端仓库分别通过 `docs/.docsignore` 排除已被替代且无现行依赖的历史页、技术试验、测试数据、规模统计和一次性验证证据；构建会拒绝绝对路径及越界规则，并保留现行设计、治理和可追溯证据。
- AI 对话完成事件展示后端返回的结构化来源标识，来源只显示文件名等引用信息，不展示检索片段或相似度；同步刷新 OpenAPI 生成类型。
- 作业步骤实例、工作流定义和文件 Pipeline 观测列表改为服务端筛选与分页，移除运行态主列表的全量拉取和客户端切页；选中 Pipeline 的有界步骤详情仍按子资源查询。
- 使用统计增加稳定指标目录与中英文语义标签，筛选和表格同时保留后端 `metricCode`，避免展示文案反向成为协议字段。
- 按后端已移除的 JSON 聊天接口重新生成 API 类型，清理遗留的 `/api/console/ai/chat` 路径与响应类型。
- AI 对话统一使用 SSE 流式回复并提供停止生成；支持受限 UTF-8 文本附件，移除旧 JSON 聊天入口及其前端调用。
- 同步后端已合入的 Console AI 流式对话与取消接口 OpenAPI 类型，为前端流式交互实现提供权威契约。
- 统一手写前端代码的解释性注释为中文，新增 AST 注释语言检查并接入本地预检、治理门禁和 GitHub Actions；技术标识、接口路径、命令及生成文件保持原文。
- 对齐使用统计、AI 助手和维护模式权限：使用统计独立归入运行监控并限制为管理员、审计员和租户管理员；AI 入口改为后端 capability 驱动；平台管理员在维护期保留后端授权的旁路操作能力；AI 失败响应按后端契约接受空模型名。
- 增加隔离数据库上的真实 Trigger 启动恢复可选 E2E，验证移动端从降级头和横幅到正常调度状态、横幅过期消失，并在用例结束后清理临时服务和数据库。
- 修正 AI 历史侧栏长标题挤出删除按钮的问题；增加真实后端会话历史乱序浏览器回归，验证切换或加载中删除会话后迟到的旧响应不会恢复旧内容。
- 增加使用率页切租户迟到响应的浏览器回归，确认旧请求返回后不会覆盖新租户汇总；测试数据缺少业务租户实例的边界已写入验收文档。
- AI 完整页与全局面板共用安全 Markdown 回复渲染，代码块可复制；禁用原始 HTML 和远程图片，并补充安全与浏览器回归。
- Playwright 全局登录与测试数据准备复用 `BC_API_BASE`，可在隔离前后端端口运行关联回归，避免准备阶段误连默认后端。
- 增加隔离后端与受控 Trigger 下游的移动端降级恢复 E2E，验证恢复响应去除降级头及提示保留期结束后消失；真实调度器恢复仍单列验收。
- 增加 AI 会话同租户非本人及跨租户隔离的真实前后端浏览器回归，覆盖列表、历史读取与续写拒绝，并复核过期会话处理。
- 增加使用率页面、后端 API 与本机 PostgreSQL 日聚合的只读端到端对账，明确业务终态和事件去重仍需独立验收。
- 移动端定时探测调度状态，在普通运维页也能接收真实 Trigger 降级响应头并显示非阻断提示；探测失败不反复弹出错误消息，并增加真实后端窄屏 E2E。
- AI 会话加载期间阻止发送到旧会话，忽略删除后的迟到历史响应；过期或不存在的会话在历史读取与发送时显示明确提示，保留发送草稿并移除失效的历史项。
- 使用率页面将操作审计聚合改称成功/失败事件，并明确当前不含作业与文件终态，避免把请求接受误读成业务成功。
- AI 完整页会话历史改用后端游标分页，支持继续加载较早会话并在刷新、切租户时丢弃过期请求；类型从配对后端 OpenAPI 生成。
- 修复 AI 会话历史恢复时丢失拒答/预算决策，以及发送中编辑的新草稿被成功响应清空；发送错误区分限流、拒绝、服务不可用和超时；移动助手抽屉在打开完成后聚焦输入框，关闭后焦点返回入口，并补窄屏浏览器回归。
- 增加安全模式后端的 AI 会话创建、刷新恢复和删除可选 E2E，并以会话 ID 稳定定位历史记录。
- 修复维护公告长文本被横幅截断的问题，并增加降级来源过期恢复及窄屏长公告的端到端回归验证。
- 新增使用率日聚合只读页与租户隔离查询，接入 AI 桌面/移动全局入口及服务端会话浏览，并让 Trigger 降级的空列表与双端提示明确说明数据可能不完整；补充真实后端及异常路径联测。
- 移除尚未实现的 Workflow 人工审批节点及对应模板、表单和校验；后端保存接口同步拒绝 `APPROVAL` 节点，补跑与配置发布等独立审批流程不受影响。
- 按后端最新 OpenAPI 合约重新生成 Console AI 会话与成本 API 类型，消除前后端生成类型漂移。
- 同步后端共享维护状态更新时间契约，维护轮询与 503 响应统一保存 `updatedAt`，并重新生成 OpenAPI 类型。
- 维护模式增加统一写操作冻结、动态轮询、同步陈旧状态和 503 即时跳转；审批、审计、告警及其移动/摘要入口改为服务端分页，并删除旧的全量聚合兼容调用。
- 升级 Pinia、Sentry、Vitest、jsdom、web-vitals 与相关工具链主版本；TypeScript 7 和 Mermaid 12 因当前生态不兼容或高危传递依赖继续固定在已验证安全版本。
- 更新发布验收矩阵、OpenAPI wrapper 迁移状态及分页治理记录，并把已落地的密码改造文档明确降级为历史记录。
- 升级 GitHub Actions、Artifact 上传下载、Docker 构建、Release Please 与 Renovate 的 CI 运行依赖到 Node 24 兼容主版本；Runner 固定为 Ubuntu 26.04，并通过完整门禁验证跨 Job 制品闭环。
- 统一平台文本为 UTF-8 无 BOM，补充编辑器、容器、Nginx、浏览器导出与 Windows 工具约束，并将编码检查接入本地预检和 CI；外部批量文件继续按后端模板字符集解析。
- 页面级加载遮罩使用品牌图标轻量行走动效，Toast 恢复成功/警告/失败等语义图标并修复多条消息重叠；减少动态效果时呈现静态加载状态。
- 统一前端品牌图标为提供的蓝底、白底原图：桌面/移动导航与登录页随主题切换，刷新浏览器图标、PWA 安装图标及 iOS 启动画面，移除旧 BC 图标入口。
- 修正前端遥测端点读取构建期配置，补充 AI 助手与 Console 使用率统计的前后端待办和边界文档。
- 修正 Docker Compose 默认后端上游为 Console API 的 18080 端口，避免误连 Kafka UI 的 18090 端口。
- 前端运行镜像改为固定 `batch:batch`（UID/GID 10001）非 root Nginx，与后端应用镜像统一；容器端口切至 8080，仅授权模板输出与临时目录写入，静态制品保持只读。
- 前后端文档统一为前端仓库构建的一站式 `/docs/`，本地与生产同源访问；保留后端文档权威源与既有深链接，移除第二个文档服务。
- 固定前端构建与运行镜像版本，部署 Compose 强制指定已验证的镜像标签；统一本地 Shell/Make 入口并校准回滚手册。
- 新增顶栏统一运维工具抽屉，提供时区换算、后端 Quartz Cron 预览、本地文件样本检查、后端权威导出命名预览和重试时间线；同时扩展命令面板对象定位，并把批次日切换整合到现有窗口页。
- 修复日期时间范围预设只精确到毫秒、可能遗漏业务日最后 999 个微秒内记录的问题；结束边界现与后端 PostgreSQL 微秒精度一致。
- 新增按四类正式角色组织的产品使用指南，覆盖登录与租户、作业编排、运行审批、文件导入、可观测性、平台治理和常见问题，并接入前端文档站导航；同时统一正式角色展示和权限自查入口，移除旧角色运行时兼容。
- 增加登录服务与文档站不可用时的内联提示、统一降级页和重连入口，保留登录输入并避免非阻断探测产生错误提示噪声。
- 统一控制台时间点的展示与输入组件，按展示时区转换 ISO 时间；修正业务日、日期范围、Cron 预览和运维时间标签跨时区偏移，并补午夜及夏令时回归测试。
- 收紧发布、OpenAPI、文档制品和供应链门禁，新增架构、环境变量、文档、维护性、CodeQL 与 SBOM 治理。
- 增加 CSP/HSTS、不可变镜像晋级、前端事故处理、可观测性和浏览器支持规范。
- 收口本地治理入口，修正 acceptance 静默跳过与预检全仓误扫，并归档已完成的重设计计划和国际化清单。
- 将前端本地、CI 与 Docker 构建运行时统一到 Node 24。
- 刷新 npm 锁文件中的兼容范围依赖；移除带已知高危传递依赖的浏览器测量工具，保留同样的 gzip bundle 预算检查。
- 完善前端 CI，覆盖 lint、类型、单测、生产构建、bundle 预算、依赖审计和前端文档构建。
- 统一本地、CI、镜像和文档构建的 Node 24 基线；迁移到受维护的 `@lucide/vue`，新增全仓 ShellCheck、存量大文件增量基线及前后端文档 chunk/搜索索引预算，清理启动与构建警告。

## [1.0.0] - 2026-09-02

- 统一前端应用发布版本，与 batch-platform `v1.0.0` 对齐。

## [0.1.7](https://github.com/pinpols/batch-console/compare/v0.1.6...v0.1.7) (2026-06-02)

### Features

- **ops:** Lane F Worker 实例指纹看板 (SDK Phase 5 / SDK-P5-3) ([#41](https://github.com/pinpols/batch-console/issues/41)) ([4d1c53b](https://github.com/pinpols/batch-console/commit/4d1c53b87cd5f4f05fd0267a637e798db06e912c))
- **security:** Lane G SensitiveFieldAlert 凭据警示组件 + 接入 atomic/custom task type 视图 ([#40](https://github.com/pinpols/batch-console/issues/40)) ([e45913f](https://github.com/pinpols/batch-console/commit/e45913fc99a35e87b77e50cc3f59d2e2b3581a6e))

## [0.1.6](https://github.com/pinpols/batch-console/compare/v0.1.5...v0.1.6) (2026-06-02)

### Refactors

- **heartbeat:** 用 useAutoRefresh 替换裸 setInterval + e2e smoke 收录两新路由 ([#38](https://github.com/pinpols/batch-console/issues/38)) ([0d366e5](https://github.com/pinpols/batch-console/commit/0d366e5b62006d9cc829543488f3ad12ef5dc3c7))

## [0.1.5](https://github.com/pinpols/batch-console/compare/v0.1.4...v0.1.5) (2026-05-30)

### Bug Fixes

- **ci:** 前端部署端口 HOST_PORT 从 8080 调整为 19080 ([#16](https://github.com/pinpols/batch-console/issues/16)) ([4836710](https://github.com/pinpols/batch-console/commit/4836710242096ec5a237edf591a88ace392b4d7d))
- **deps:** 将 element-plus 依赖更新至 ^2.14.1 ([#31](https://github.com/pinpols/batch-console/issues/31)) ([b5c81a0](https://github.com/pinpols/batch-console/commit/b5c81a00b7fb313e11c772cf450aa51b510caaaa))
- **deps:** 更新 Vue 生态依赖 ([#32](https://github.com/pinpols/batch-console/issues/32)) ([1d76b62](https://github.com/pinpols/batch-console/commit/1d76b6237c33ff9a909394c24225953ef92b40b3))
- **layout:** 移除首次登录强制选租户弹窗 FirstTenantPicker ([#17](https://github.com/pinpols/batch-console/issues/17)) ([0d029c0](https://github.com/pinpols/batch-console/commit/0d029c05ec6c1cbb91a6ea443f30c59649068c07))
- **security:** 租户/菜单/operator 权限硬化(去 default-tenant + 后端菜单 allowlist + mobile OPERATOR) ([#25](https://github.com/pinpols/batch-console/issues/25)) ([82b2510](https://github.com/pinpols/batch-console/commit/82b25100d805b7859cb7bd6b529483fdfe4c8bd4))
- **ui:** tenant-package 导入向导大屏自适应(撑满高度 + 上传步骤垂直居中 + 放宽限宽) ([#21](https://github.com/pinpols/batch-console/issues/21)) ([d9ab142](https://github.com/pinpols/batch-console/commit/d9ab14251f293c1bfb8533fecb03d6581db65d12))

## [0.1.4](https://github.com/pinpols/batch-console/compare/v0.1.3...v0.1.4) (2026-05-24)

### Bug Fixes

- **deps:** 更新 Element Plus ([#13](https://github.com/pinpols/batch-console/issues/13)) ([38485a9](https://github.com/pinpols/batch-console/commit/38485a948ab95e1e8abaeb024cdde674784e555e))

## [0.1.3](https://github.com/pinpols/batch-console/compare/v0.1.2...v0.1.3) (2026-05-22)

### Docs

- **skill:** 新增分支卫生 Skill ([#8](https://github.com/pinpols/batch-console/issues/8)) ([9cb3cf3](https://github.com/pinpols/batch-console/commit/9cb3cf3a32dc71fa784dc6b457424745ae9605f3))

## [0.1.2](https://github.com/pinpols/batch-console/compare/v0.1.1...v0.1.2) (2026-05-22)

### Docs

- **ci:** 新增 2026-05-23 耗时基线和跳过机制 ([9877f35](https://github.com/pinpols/batch-console/commit/9877f354a14e2f29226ffe8a76f02168d79d53d3))
- **runbook:** dev-workflow 加权限模型 / 谁能提代码 段 ([599f7b4](https://github.com/pinpols/batch-console/commit/599f7b4accc8d92c81956a4756f5efbae0ff0d93))

## [0.1.1](https://github.com/pinpols/batch-console/compare/v0.1.0...v0.1.1) (2026-05-22)

### Features

- **a11y+docs:** axe e2e 基线 + DocsDrawer 上下文帮助 SDK ([591bcd6](https://github.com/pinpols/batch-console/commit/591bcd6a7132cfe359acb4f33735594ebd11b34e))
- **api,view:** JobDefinitionList 切到服务端分页 + 留迁移模板 ([1709728](https://github.com/pinpols/batch-console/commit/17097289c9493f66eff771c6026d122820731573))
- **api:** json-bigint 兜底 Long 超 2^53 精度丢失 ([4088fe4](https://github.com/pinpols/batch-console/commit/4088fe480c6e99832a596a81358de1b578a3f1f4))
- **audit:** 桌面端 /observability/operation-audits 查询页 ([ff0808a](https://github.com/pinpols/batch-console/commit/ff0808a3bed730c6a8aacd108ce2914759e80fd7))
- **auth:** axios withCredentials=true 配合后端 HttpOnly cookie token (D7 Stage A) ([0b87730](https://github.com/pinpols/batch-console/commit/0b8773024e99ceef0876f3915e82c0457962966f))
- **auth:** D7 Stage B — 前端完全移除 localStorage token ([6405b5a](https://github.com/pinpols/batch-console/commit/6405b5adca46b0446407ad66f67f933edc638fdb))
- batch-console 前端全量重构 ([dc0a335](https://github.com/pinpols/batch-console/commit/dc0a335091296b2189331b980c6fef824c060bed))
- **config-sync:** 双栏对照重构(源 → 目标),修复"3 卡片视觉权重相等但语义不平等" ([da68071](https://github.com/pinpols/batch-console/commit/da680713110e804c25156bc7b21e46552e52a953))
- **config:** 新增每日维护表单 ([eba0c1c](https://github.com/pinpols/batch-console/commit/eba0c1cfad8d9435abb3634141bdd61824f04168))
- **console:** UI/UX 批量迭代 —— 错误 toast / 路由韧性 / 多业务页增强 ([4c65230](https://github.com/pinpols/batch-console/commit/4c652304094e5882556d60f74e5790b25ca0fbb5))
- **cron:** 引 cronstrue + BE Quartz 预览,替换自实现解析 ([b1b0308](https://github.com/pinpols/batch-console/commit/b1b03081a1b154552ea6b0b6c329048289d7d674))
- **definitions:** JobDefinition + WorkflowDefinition 详情抽屉加 Runs tab ([4ece3ef](https://github.com/pinpols/batch-console/commit/4ece3ef0819ff2fcb398d5499522a814dda5e03d))
- **deploy:** docker + nginx 部署 + 内嵌文档 /docs auth_request 一键拉起 ([9a10964](https://github.com/pinpols/batch-console/commit/9a109643846704c483c4a028613d965a18eeb9b4))
- 增强通知管理和自助服务面板 ([2fb8c75](https://github.com/pinpols/batch-console/commit/2fb8c7577f5782f6135258e0c0224eefb85135ea))
- 增强通知管理和自助服务面板 ([9938410](https://github.com/pinpols/batch-console/commit/99384104f40e42f064fe12fe133f0715a549384b))
- **feedback:** 列表 toast 美化 + 7 处写操作补成功反馈 ([417d192](https://github.com/pinpols/batch-console/commit/417d19246dd09b17f2b4f21cfdc6ea884d210556))
- **fe:** useAsyncAction 通用按钮防抖 composable + 8 业务页接入 ([687c5b8](https://github.com/pinpols/batch-console/commit/687c5b83d8344c9b9bfe19868afcec63603206ba))
- **fe:** 拦截器 409 幂等重放静默,联动 L2 key 复用避免 toast 噪声 ([b6f92d5](https://github.com/pinpols/batch-console/commit/b6f92d5371132062fdf6daf34bc57e72d31d7ad2))
- **forms:** 4 个通用录入辅助组件 + 强密码 / 租户 ID / 资源 Code / TraceID 标准化 ([46819ca](https://github.com/pinpols/batch-console/commit/46819ca8077ab711f485b7abb7cfa0c65b1031f7))
- **forms:** 接入辅助组件到 4 处关键 form(TenantForm/JobConfig/FileTemplate/FileChannel) ([a393f55](https://github.com/pinpols/batch-console/commit/a393f5509a8fc2753865c8e080a71dcc12501712))
- **form:** 表单校验推广 +4 页(自助服务 3 + 批量新增租户) ([11394c7](https://github.com/pinpols/batch-console/commit/11394c70b364a7b7a667c049ddd9321dffd02b9a))
- **i18n:** A15 — QuotaPanel + BatchDayList + BatchDayWindow + PipelineDefinitionList ([4be9ef7](https://github.com/pinpols/batch-console/commit/4be9ef7cb82642b2cb11f3770b6f809d78d82a8a))
- **i18n:** A16 — 共享组件 ProTable / RowActions / DateRangePresetPicker ([2bbac1d](https://github.com/pinpols/batch-console/commit/2bbac1d539950f75c4983089c41bdd397263ecb8))
- **i18n:** A17 — TagSearchTab ([1d9fc02](https://github.com/pinpols/batch-console/commit/1d9fc0266b780fb1b8aec63b4fa697302d29fc6f))
- **i18n:** A18 — 租户 4 个 Dialog (Form/Batch/Init/Copy) ([90fafff](https://github.com/pinpols/batch-console/commit/90fafff071f2884295cc7701adeea0f21c997bf3))
- **i18n:** A19 — Notification 三 tab (Channels/Rules/Webhooks) ([4c32210](https://github.com/pinpols/batch-console/commit/4c322109d8bc6265d1119c05b88b7b0ae70cf0b1))
- **i18n:** A20 — Config 三 tab (Sync/Secrets/ChangeLogs) ([47513c8](https://github.com/pinpols/batch-console/commit/47513c8512c7d3d8b63bb8a9c2a636e26e2defec))
- **i18n:** A21 — TagResource + SelfService 4 tabs + ConfigSyncLogs ([b743f7c](https://github.com/pinpols/batch-console/commit/b743f7cc879e14ffe6e28fee40c0a242e36242eb))
- **i18n:** A22 — Ops 全套 (Diagnostic/MetricGrid/Trend/Dist/Extra/Summary) ([2fe9a46](https://github.com/pinpols/batch-console/commit/2fe9a46369a8afda57ded6bb355a1b649746fcff))
- **i18n:** A23 — UserRole + AiChat ([9f17833](https://github.com/pinpols/batch-console/commit/9f17833bd4c1c6970fd8614b7e528dc17d485d7a))
- **i18n:** A24 — FilePipelineObservability + ReportExportHub ([c607dcf](https://github.com/pinpols/batch-console/commit/c607dcfe311307409287f787628b4561eba22117))
- **i18n:** A25 — ExecutionLog + VirtualProTable + LayoutHeader 漏网文案 ([e70c058](https://github.com/pinpols/batch-console/commit/e70c0588a22bee50e7c6a7f96e5e2b442c1f488b))
- **i18n:** A26 — Workflow Inspector 3 forms (Node/Edge/Workflow) ([2929cdc](https://github.com/pinpols/batch-console/commit/2929cdce9f7c087fa506ce7836308a34d91f0231))
- **i18n:** A27 — ExcelMaintenanceWizard ([874946b](https://github.com/pinpols/batch-console/commit/874946b8c457e8561c47f45f3d21e61818cf28e7))
- **i18n:** A28 — TenantPackageImportWizard ([25dcf74](https://github.com/pinpols/batch-console/commit/25dcf74aa6f39a90f06c1e222ca88de87a1b975b))
- **i18n:** A29 — WorkflowDesigner ([a9c7e35](https://github.com/pinpols/batch-console/commit/a9c7e35565690a77badd5c63077f888d02074136))
- **i18n:** A30 — PageHeader 返回 tooltip + NotificationDeliveryLogsTab ([2b7571d](https://github.com/pinpols/batch-console/commit/2b7571dc831418059d416dd930a971a2db1065ed))
- **i18n:** A31 — MPullRefresh 下拉刷新文案 ([098b982](https://github.com/pinpols/batch-console/commit/098b982b804ce47f1d1e0750ed6ab290b190d650))
- **i18n:** Batch A1 — FileList + TenantList 双语化 ([1cfda17](https://github.com/pinpols/batch-console/commit/1cfda17d8643a09dcc770b5b130da2047c090f22))
- **i18n:** Batch A10 — FileTemplateList + ArrivalGroupList ([4e1c50d](https://github.com/pinpols/batch-console/commit/4e1c50d1ccbc4c0429b816255f624015682709db))
- **i18n:** Batch A11 — Monitor 5 页(WorkflowRunList/Detail/JobInstanceDetail/JobStepInstanceList/PartitionView) ([7c63cc6](https://github.com/pinpols/batch-console/commit/7c63cc66e023e102c98ed0b3dae74062f8fcf1b4))
- **i18n:** Batch A12 — Observability 7 文件(EventCatalog/OutboxList/QueryTabs + 4 子 tab) ([64d0d41](https://github.com/pinpols/batch-console/commit/64d0d41debb184c64c7ff366898c433fc54cc805))
- **i18n:** Batch A13 — Login + NotFound + QueueConfig ([fa29fe1](https://github.com/pinpols/batch-console/commit/fa29fe1ca97d8acc627defec65d47f9a2dcffc12))
- **i18n:** Batch A14 — WorkflowDefinitionList ([c79d190](https://github.com/pinpols/batch-console/commit/c79d19048adcce562adbcfa93c03469d9c7b76f5))
- **i18n:** Batch A2 — JobInstanceList 双语化(运维高频页) ([02809f2](https://github.com/pinpols/batch-console/commit/02809f24798712f97d12ec43885be61bc54a45d2))
- **i18n:** Batch A3 — SchedulerSnapshot 双语化 ([456de16](https://github.com/pinpols/batch-console/commit/456de16a4435602fb069afee65f7fa1ee1cea6b0))
- **i18n:** Batch A4 — Approvals(通用审批 + Catch-up 审批)双语化 ([710be0e](https://github.com/pinpols/batch-console/commit/710be0ebb8cd8f203c5045658433be2d29697823))
- **i18n:** Batch A5 — AlertList + JobDefinitionList 双语化 ([1707ed2](https://github.com/pinpols/batch-console/commit/1707ed2580e6271aeea1f387136a180aaed21176))
- **i18n:** Batch A6 — ConfigReleaseList 双语化 ([7128474](https://github.com/pinpols/batch-console/commit/7128474a25ac8577889a1a0f1afabae333cf5b73))
- **i18n:** Batch A7 — WorkerManagement 双语化 ([93e5ede](https://github.com/pinpols/batch-console/commit/93e5ede0b33ec7da23e9e6bc65e263db4d4775df))
- **i18n:** Batch A8 — TriggerList + ApiKeyList + UserAccountList(系统管理三件套) ([0332ae2](https://github.com/pinpols/batch-console/commit/0332ae2a372c5cabbfebce49e7f5311c61c59d06))
- **i18n:** Batch A9 — SystemParameterList + TagManagement + AuditList ([3743626](https://github.com/pinpols/batch-console/commit/3743626631ef80222426f00d041849fd3bde5028))
- **i18n:** Batch B — 补全 30 个 enum 组中英文案 ([fc2d040](https://github.com/pinpols/batch-console/commit/fc2d040db1bcba860b77c9334b7dac381198f2e7))
- **i18n:** Batch C — 移动端 5 个旧页 + AppBar 全部 i18n 化 ([cbff849](https://github.com/pinpols/batch-console/commit/cbff8499b70d9922ea6a1dabfc82774703f60ac2))
- **i18n:** Batch D — 表单校验 framework 接 i18n,callsite 增量迁移 ([a20cb63](https://github.com/pinpols/batch-console/commit/a20cb631f3eb21e4b819e9925e438360e30e2747))
- **i18n:** 接入 vue-i18n 9 + 中英双语骨架 ([05d8375](https://github.com/pinpols/batch-console/commit/05d8375af50202b4bb0b9b77e8515e7d8dc63895))
- **i18n:** 阶段 2A 框架级 chrome 中英化(Header/Sidebar/MobileTabBar/CommandPalette) ([1792033](https://github.com/pinpols/batch-console/commit/17920331323546f08b5c63af626c30425c9813bc))
- **i18n:** 阶段 2B 47 个页面 title/description 中英双语 + 路径反查 key ([a2edf99](https://github.com/pinpols/batch-console/commit/a2edf997605fda957bc4b2128198718497d21ee8))
- **idempotency:** 写请求自动注入 Idempotency-Key + Web Push 跟进 BE 优化 ([870e90c](https://github.com/pinpols/batch-console/commit/870e90c8e6082e5d8efd53312b84ca45a6d1d066))
- **job:** JobDefinition 列表加 ExecutionMode 列 + 轻量编辑抽屉 ([e939cb6](https://github.com/pinpols/batch-console/commit/e939cb6efb610e544aead066d81a63a2a06bf1b4))
- **job:** 向导式 Job 定义创建/详情 + Bundle 导入对话框 ([c71e850](https://github.com/pinpols/batch-console/commit/c71e8508022cb67979bb27f694acc6c8092d7048))
- **list:** 10 个裸 el-table 真列表页接入 DataState 三态容器 ([22bd191](https://github.com/pinpols/batch-console/commit/22bd191e30cbd162ecd95f0cdaa6bde86d99a2c5))
- **list:** useListFilterFeedback 加 runRefresh —— 现有 18 个使用方接入 ([ca45268](https://github.com/pinpols/batch-console/commit/ca45268efec33cc655d6a17a4dd0c819bcd103ff))
- **maintenance:** admin-bypass header + affectedServices chip + 热更新 API client ([2c3a349](https://github.com/pinpols/batch-console/commit/2c3a349e6d9979bad2518502c6850799d32b0d22))
- **maintenance:** 维护模式 banner / 降级页 / 503 拦截 + breakpoints token ([fe2165d](https://github.com/pinpols/batch-console/commit/fe2165dfc04325e62e04b6838badc843774ac209))
- **meta-select:** 全站 30 处 enum 下拉统一中英双显风格 ([ad92eff](https://github.com/pinpols/batch-console/commit/ad92efff6b2a73a67e385ae12dcf8cc14a956759))
- **mobile:** Liquid Glass lite + 全局 click 埋点委托 + 移动端体验打磨 ([fdae8f7](https://github.com/pinpols/batch-console/commit/fdae8f784992d77dc5f076e03622cb474b1d4726))
- **mobile:** 通过统一审批流程恢复 MCatchUp 的批准/拒绝按钮 ([69b5377](https://github.com/pinpols/batch-console/commit/69b537722bd56f73da67f94f350226ff584b9341))
- **mobile:** tab 徽章 + Job 详情 + 下拉刷新 + 骨架屏 + PWA ([2305737](https://github.com/pinpols/batch-console/commit/230573745066740eb875047a1c1f3989bdb16119))
- **mobile:** 新增 /m/* 移动端独立路由（5 页） ([0aac893](https://github.com/pinpols/batch-console/commit/0aac8937527409df6b12de60ba264c629b9d5e3a))
- **mobile:** 移动端 ⌘K palette + 搜索按钮 ([03b62b4](https://github.com/pinpols/batch-console/commit/03b62b43dfcfa1579de7e2e89dc43f10e59b9c7b))
- **mobile:** 移动端补全 文件列表 + 租户列表 + 通用无限滚动 hook ([50ac5e6](https://github.com/pinpols/batch-console/commit/50ac5e6074728a9a3bee3dfc6f0402591dc17e67))
- **mobile:** 触底分页 + ID 一键复制 + 默认收起搜索 ([75194dc](https://github.com/pinpols/batch-console/commit/75194dc8cf2f76471e85d35032ee4a7f0e384bc8))
- **mobile:** 账号面板加租户切换/主题切换 + 关键页自动刷新 ([fa5d2df](https://github.com/pinpols/batch-console/commit/fa5d2df55995a1a455592a6170034aa23dccb26d))
- **mobile:** 重构 Tab Bar + 新增 Workers/Outbox/Logs + Step 钻取 + 批量 ack/retry ([d43fc06](https://github.com/pinpols/batch-console/commit/d43fc06817f7cb121850dc355d408aa4921e3106))
- **monitor:** 为 JobInstance 和 WorkflowRun 列表增加 traceId 搜索 ([6ed04a7](https://github.com/pinpols/batch-console/commit/6ed04a7b78af761f2f868f8df895959ad0defd5d))
- **monitor:** JobInstance 详情页改为 Dagster 风 tabs(概览/步骤/最近运行) ([732cb79](https://github.com/pinpols/batch-console/commit/732cb79d362a5323eb39f761b2375e86e8fc09b3))
- **nav:** IA 重排到 6 组 + 新增 /runs 跨实体聚合页 ([b5aa1a9](https://github.com/pinpols/batch-console/commit/b5aa1a9dc545abc2da89e69700ab5cfc31d0bf6a))
- **ops:** 3 个 ADR FE 落地 — dry-run / 跨日 DAG / 批次日重放 ([6448942](https://github.com/pinpols/batch-console/commit/6448942e21779c7541f119e828102eab5b9ecb0b))
- **page:** ADR-031 Phase 2 — JobInstance cursor pilot ([7d32d7c](https://github.com/pinpols/batch-console/commit/7d32d7c632af5bd820f593726dec0cc828a98130))
- **page:** ADR-031 Phase 4 — MJobInstances 移动端切 cursor ([58944d4](https://github.com/pinpols/batch-console/commit/58944d49c0f978a0dfaab2be699c7e567fbb8b81))
- **page:** FE 双轨分页公共件(ADR-031 Phase 1) ([8cc87e9](https://github.com/pinpols/batch-console/commit/8cc87e9bc3573e5ad0cfe508058011ab86e62139))
- **palette:** ⌘K 加实体匹配 — jobCode / workflowCode 服务端搜 ([05ff0dd](https://github.com/pinpols/batch-console/commit/05ff0dd55a46099dc16d084bc26f0c2d4ef5ad61))
- **pipeline:** PipelineDefinition 详情抽屉加 Runs tab — 完成 P2 对称性 ([1238345](https://github.com/pinpols/batch-console/commit/1238345f9c00d1c7cdbf922b7058447e8bf122b3))
- **pwa+infra:** PWA cache + 虚拟滚动 util + 补单测 ([4ba90b3](https://github.com/pinpols/batch-console/commit/4ba90b3125b4f833918513da1336bee52e0dc448))
- **pwa:** 新版本就绪提示 + 离线就绪 toast + 网络消息 i18n ([b5040eb](https://github.com/pinpols/batch-console/commit/b5040eb613913bcd2d10c4ed69a5d638f47b52cb))
- **qa-d:** D 档 sprint —— 移动端 CRUD/多浏览器/i18n soak/上传全链路 + 系统页大面积重构 ([e54bebe](https://github.com/pinpols/batch-console/commit/e54bebebc19b7d654d7a19e9299347d95f33aef7))
- **rbac:** ADR-032 4 角色重设计 FE 落地 ([953234e](https://github.com/pinpols/batch-console/commit/953234e45be97f795659724f9379ff952b8be9f1))
- **robustness:** 6 项审查中 P0/P1/P2 集中落地 ([bcc8916](https://github.com/pinpols/batch-console/commit/bcc8916eb106a05f81955637c36ea43d316f340e))
- **runs+docs:** /runs 加 status filter chips + IA doc 同步到 v5 ([07b2d58](https://github.com/pinpols/batch-console/commit/07b2d58b2277c7bbe1bff7268118ce7537de701a))
- **security:** P0+P1+P3 FE stub - 自助改密码页 + 强制改 guard + 过期 banner ([21ef2ff](https://github.com/pinpols/batch-console/commit/21ef2ff515b803b52b00dadbebcc1dea211eb872))
- **security:** 前端独立 DOMPurify 兜底 + 禁用原生 v-html ([9e07715](https://github.com/pinpols/batch-console/commit/9e077158af50439fd15c17689562f56cd1008cb3))
- **security:** 方案 A - 密码随机生成 + 一键复制 (3 处表单) ([79d3f35](https://github.com/pinpols/batch-console/commit/79d3f35c2ad368011e1e341953a7c614895d13bf))
- **security:** 登录请求体 RSA+AES 混合加密 (FE 端) ([1d06a1d](https://github.com/pinpols/batch-console/commit/1d06a1db2dcb1355a3bedcfa3beaffd9b9510f89))
- show excel import change summary ([eb429f0](https://github.com/pinpols/batch-console/commit/eb429f057aa56b6b8f50546ec0cd48a2dc4e3848))
- **skill:** fe-test-writer — Vitest 单测脚手架 skill ([c664a6a](https://github.com/pinpols/batch-console/commit/c664a6a009a60210a5a7c1d832a87bfa33598331))
- **tabs:** 总数封顶 12 + MRU 冒泡,inline 可见从 10 调到 6 ([ae2cc83](https://github.com/pinpols/batch-console/commit/ae2cc83d1b31a288a0bb3153ebfb29050b9e6c5a))
- **telemetry:** add VITE_TELEMETRY_ENABLED switch, default off ([cc90063](https://github.com/pinpols/batch-console/commit/cc900633b440f8517c0ea7d24424eff6238157d8))
- **tenant:** 复制源/初始化源下拉过滤系统租户(system/default/default-tenant) ([aec37d2](https://github.com/pinpols/batch-console/commit/aec37d2dc481074e880e76cabccf79d08c9c11db))
- **trace:** /logs?traceId 全站迁移 + Trace 诊断扩到 8 域 + 文案改用户视角 ([56a679b](https://github.com/pinpols/batch-console/commit/56a679bcd0b514e5e93390da4a3b1ceaf03bdb9c))
- **ui:** 当前租户 chip 常驻顶栏，醒目展示 ([f131876](https://github.com/pinpols/batch-console/commit/f1318760b935eaa50d248d3ba373f98fad0f6972))
- **upload:** JSON 输入默认 {} + 租户包导入整区拖拽 ([fa4247d](https://github.com/pinpols/batch-console/commit/fa4247d0b74c1772a3098a3a2fdf3c67d867ab52))
- **users:** add createUser API wrapper for POST /api/console/users ([9e51e15](https://github.com/pinpols/batch-console/commit/9e51e15ca3ae164e55ddaffe4e8fa18f77b4dc47))
- **ux:** ApprovalList target 跳实体 + Workers ?workerCode 深链 ([cdc4fcc](https://github.com/pinpols/batch-console/commit/cdc4fcc2166999d93a53023e03fa77d8310230f4))
- **ux:** confirmDanger 归一(10 高风险点)+ EmptyState 上 4 个核心列表 ([d2e4da2](https://github.com/pinpols/batch-console/commit/d2e4da2b1db66878408de191a78e4d8594d17cd7))
- **ux:** FileList traceId 列与详情 drawer 改 router-link ([c8b270f](https://github.com/pinpols/batch-console/commit/c8b270f1fe2a72f4d1ec3272809f795db775c51b))
- **ux:** JobInstanceDetail rerun 加下一步引导 ([ceaf4a6](https://github.com/pinpols/batch-console/commit/ceaf4a6a3dd4ed498d6950e87d35372d7b4b64c5))
- **ux:** Ops 卡片语义色 + 全局返回按钮 + 跳转参数补齐 ([aee0851](https://github.com/pinpols/batch-console/commit/aee085122fb541aa32f82dd8d0b2c18763303faf))
- **ux:** P0 三件套 — enum 文案翻译 + API Key 明文 modal + 销毁确认 composable ([f8d2938](https://github.com/pinpols/batch-console/commit/f8d29383cad38bd9fd43943f89f3d48db37d5291))
- **ux:** P1 三件套 — 默认筛选+快捷 chip / pageSize 持久化 / 行操作折叠 ([8f7b2b7](https://github.com/pinpols/batch-console/commit/8f7b2b726143aaa72649b13aa8270d6f41fa6fa9))
- **ux:** P2 五件套 — 引导式空状态/创建后引导/双按钮/错误三件套/初始化引导 ([2795e65](https://github.com/pinpols/batch-console/commit/2795e6519f5aa4dcf641695c272511bb6a5cb2b9))
- **ux:** 空状态引导式 CTA — Pipeline / Notification 3 tabs ([26a9f6b](https://github.com/pinpols/batch-console/commit/26a9f6b5779bc15aecdab5641643f5bb65113116))
- **ux:** 系统化优化 9 项 — Trace 诊断聚合 + 空态分层 + 引导收敛 ([bc7af49](https://github.com/pinpols/batch-console/commit/bc7af49b714fe1fa09a90b773415f04ff2cf294d))
- **ux:** 表单错误滚动 + Danger 确认归一 + 详情页快捷键 ([3561b41](https://github.com/pinpols/batch-console/commit/3561b41d10a07dddfd4ab6df03dc24b926e2c62d))
- **ux:** 详情页跨链 + Mobile Alerts 查日志 ([b083022](https://github.com/pinpols/batch-console/commit/b083022bb6973ed2f36a8641b4cc0a6574176d5e))
- **ux:** 跨页联动 + 智能返回 + KPI 卡片可点 ([2f8f6e7](https://github.com/pinpols/batch-console/commit/2f8f6e709ff0b4fcb0fb3232c0c70b8a1426e301))
- **wizard:** 上一步/下一步改成圆形箭头按钮 + tooltip 悬浮文字 ([fb328d1](https://github.com/pinpols/batch-console/commit/fb328d1684e9cdb9bae681bcf73a1bf46b339aad))
- **workflow-designer:** DSL editor hotkey 完善 + inspector readonly 形态 ([9babb27](https://github.com/pinpols/batch-console/commit/9babb275129062d6ed930282c91c121b2cfecced))
- **workflow-designer:** 完成 P0 路线图 4 项 ([5b8ab98](https://github.com/pinpols/batch-console/commit/5b8ab98a5eba82397881d56775cacc3ff4b890ed))
- **workflow-designer:** 完成 P1 路线图 5 项 ([6f35fdd](https://github.com/pinpols/batch-console/commit/6f35fdd2b89b11688207fa4e31eb4d1c77f7722f))
- **workflow-designer:** 完成 P2 路线图剩余 3 项 ([719f4d9](https://github.com/pinpols/batch-console/commit/719f4d927547734a59dfbb49c371d9e8ef245c0a))
- **workflow-designer:** 接入 X6 History + Selection 插件 ([f88ff29](https://github.com/pinpols/batch-console/commit/f88ff2939f636538952f7284fe8117dc6a407f16))
- **workflow:** add wait sensor designer support ([5435535](https://github.com/pinpols/batch-console/commit/54355354dcc19a894f51bc14d3eec8947a0669d6))
- **workflow:** designer toolbar 精简 11 → 4 主 + "更多" ([abde175](https://github.com/pinpols/batch-console/commit/abde1758b232ca2396ec91374a056310cdd43abb))
- **workflow:** P3 designer 四件套 — pill 配色/校验分组/cheatsheet/提交前校验 ([222f0b9](https://github.com/pinpols/batch-console/commit/222f0b95a5064f841a5732ee53c65f8d28c02fc3))
- **workflow:** RunDetail 顶部 inline mini-DAG + DAG 预览 Tab 跳大图 ([35c66f5](https://github.com/pinpols/batch-console/commit/35c66f5c73b53a2f7ea952a147cec67c3e2486f6))
- **workflow:** viewer 接 ?runId 状态叠加 + run detail 加"看 DAG"按钮 ([6ee5c41](https://github.com/pinpols/batch-console/commit/6ee5c41a1562337b1609a71d9f0636c6ba18573c))
- **workflow:** viewer 节点 click 跳转 + 运行中 8s 自动刷新 ([d5a99d2](https://github.com/pinpols/batch-console/commit/d5a99d2f6eb51f5ba3d161e27ca63fa7282b8ec7))
- **workflow:** X6 designer → mermaid viewer 单向迁移 ([3a0e150](https://github.com/pinpols/batch-console/commit/3a0e150718ceada51c4a387d925fb0219e8adca4))
- 侧边栏菜单改由后端 /auth/me 下发，租户切换刷新 ([fa0cc6e](https://github.com/pinpols/batch-console/commit/fa0cc6ecdada45527f8b9cc582376fb862c81358))
- 维护模式 UI + 桌面响应式 token + 大屏内容上限 ([64db57d](https://github.com/pinpols/batch-console/commit/64db57d4ff8efb1aff5773bc5594b6d1432671b3))

### Bug Fixes

- 2 个 audit 发现的前端 bug ([35e9596](https://github.com/pinpols/batch-console/commit/35e95966d161ac19ef36cdbf2ff84b1063e1b83e))
- **api:** 3 处 FE↔BE 字段错位修复(初次审计漏掉) ([7f6d2fd](https://github.com/pinpols/batch-console/commit/7f6d2fd9119278b16d0bbb5d69c2b403625c491d))
- **api:** blob 请求也要走 Authorization / X-Tenant-Id 注入 —— 修报表导出 401 ([72f0049](https://github.com/pinpols/batch-console/commit/72f00497d540615f7313aea2b07ad270a1adde27))
- **api:** 又 3 处写操作 body shape 隐藏 bug ([d41bc8f](https://github.com/pinpols/batch-console/commit/d41bc8f629fcf5842f79756f86956f28ec0df9ce))
- **audit:** 摘要列 HTML 实体解码 ([a6b4cdb](https://github.com/pinpols/batch-console/commit/a6b4cdb28dcc7a6a16ffc3a5e3239a88fc887616))
- **auth:** 切租户角色权限 4 个隐患全修 ([ce68f21](https://github.com/pinpols/batch-console/commit/ce68f21dab786bbe245a355ec206cb78fdba58b4))
- **ci:** Dockerfile apk upgrade 治 CVE-2026-31789 + Lighthouse 只测 /login ([5b43dce](https://github.com/pinpols/batch-console/commit/5b43dce06c1a48870bbc73c33b4ccc101f204a80))
- **config-package:** pass tenant id for excel actions ([4a89f97](https://github.com/pinpols/batch-console/commit/4a89f979cbf2a82c90f98dd247effa238494d6e8))
- **config-release:** 写操作补 operatorId,修复 400 "不能为空" ([4e84115](https://github.com/pinpols/batch-console/commit/4e84115acf211eeb46e186fda14808134c896344))
- **config-sync:** export/preview/import 全部对齐 BE Request DTO —— 修 HTTP 400 ([5c12c75](https://github.com/pinpols/batch-console/commit/5c12c7563185ba116734b304f76f29bf52e50bdc))
- **config:** preserve maintenance form data ([0c5d43d](https://github.com/pinpols/batch-console/commit/0c5d43dc418de6da78f0eb1175661c9d2305e337))
- **config:** restrict file picker to .xls/.xlsx to prevent 400 on wrong type ([edd984d](https://github.com/pinpols/batch-console/commit/edd984d09fc2cfd6b008b12ed7232811559277af))
- **dev:** make dev 前台启动前也清理占用端口的进程 ([282d519](https://github.com/pinpols/batch-console/commit/282d5199f9ca79277e4251af78f22872bd654606))
- **dev:** make dev 直接接管后台实例而非拒绝启动 ([bdc8e3e](https://github.com/pinpols/batch-console/commit/bdc8e3ef0cd6282b91c1dc2edebbf4b1606f2620))
- **docs:** /docs 无尾斜杠 404 修复(vitepress dev + nginx prod 双补) ([7dc9faa](https://github.com/pinpols/batch-console/commit/7dc9faae12488dc14fca2b9da610abf7c56e0881))
- **docs:** ADR nav 跳目录入口与其它 nav 一致(之前误判跳第一篇) ([511be14](https://github.com/pinpols/batch-console/commit/511be14bf54d7e03ac03368dfd2980f9d1c281b0))
- **docs:** ADR 页 sidebar"总览"误指 /architecture/ ([8e6bed5](https://github.com/pinpols/batch-console/commit/8e6bed59393b954d9cc36459b135dcb13f36b067))
- **docs:** docs 全 404 真修 — preview 模式 + nav 对齐 build 真实 URL ([96cbe83](https://github.com/pinpols/batch-console/commit/96cbe834b35bd1f6a688a452bff58ece06e6ce1e))
- **docs:** 文档站 191 死链全 0 — markdown rewrite + archive fallback + 静态资源拷贝 ([4a93802](https://github.com/pinpols/batch-console/commit/4a93802e70a01eba105907992a1f81ffff1e7f00))
- **dropdown:** 5 处下拉本应走后端 enum,却用了"从当前页 rows unique"派生 ([6523a5d](https://github.com/pinpols/batch-console/commit/6523a5d5bcd20cd459a04104a1caabc2d4ed4b5b))
- **e2e:** global-setup 适配 D7 HttpOnly cookie 鉴权 ([66fc433](https://github.com/pinpols/batch-console/commit/66fc43328d5021d1e86704599cc3d1f7fade13c8))
- **eslint:** autoImport globals 加 hardcoded fallback,治 CI lint fail ([cf64ff1](https://github.com/pinpols/batch-console/commit/cf64ff1363fc77459606f0e7d8eb0b6aae11e323))
- **eslint:** ignore 路径同步 docs-site → tools/docs-bridge ([309954b](https://github.com/pinpols/batch-console/commit/309954b135d6d160c91d65e69941ff2818ca717c))
- **event-catalog:** show event type codes ([033fd8f](https://github.com/pinpols/batch-console/commit/033fd8f8b78e834e9cd57fba76afe0f02289585f))
- **excel:** clarify template export center wording ([75c8548](https://github.com/pinpols/batch-console/commit/75c8548564e2f9540ec1741520a70bee9090c46e))
- **fe:** BE 日志驱动的 FE 缺陷收敛 —— 枚举/角色/校验/数字溢出/错误文案/查询栏宽度 ([dd3d894](https://github.com/pinpols/batch-console/commit/dd3d8940c5deff754388df5981a41caffaf4d1f5))
- **fe:** MetaSelect 支持 enum-key only 自取后端字典 ([5e22ca0](https://github.com/pinpols/batch-console/commit/5e22ca0b161d19d4b7d25affe2af053e1231ec04))
- **fe:** UX 反模式审计 - 3 处"保存后才告知"改前置校验 ([1f4c57a](https://github.com/pinpols/batch-console/commit/1f4c57a21abd17b27feddab4286a92ed1c22063d))
- **fe:** 二轮收敛 —— FileTemplate 5 枚举字段下拉 + UserAccount 角色多选 ([9a16849](https://github.com/pinpols/batch-console/commit/9a16849585aa8124d609c53c5c1bde0c8545730c))
- **header:** 去掉用户区 ... 收缩 + 修重复显示 + 修点击退出闪烁 ([95cf4f3](https://github.com/pinpols/batch-console/commit/95cf4f3c03b3c7e985dc750bc6455f10f73908e8))
- **i18n:** CronExprInput 硬编码中文改 t() (自审违约) ([4f7f218](https://github.com/pinpols/batch-console/commit/4f7f218a2b409a0a6d5c05854b16c58ff85df3aa))
- **i18n:** Element Plus 默认英文 locale 导致 MessageBox/Pagination 等中文测试失败 ([f9699ed](https://github.com/pinpols/batch-console/commit/f9699eda9975aaaeb93f8de86c7bbc2064c9c149))
- **i18n:** 切换语言无效 — useI18n() 改用 global scope ([992813b](https://github.com/pinpols/batch-console/commit/992813b871b12eff55bbc02d9107080e14429ce4))
- **i18n:** 语言切换 dropdown 打不开 — el-tooltip 嵌套在 trigger slot 内拦截 click ([120b1ad](https://github.com/pinpols/batch-console/commit/120b1adbec8e9c41da14c76a859046f82fb60144))
- **input:** 关键 code 字段补全校验 + calendar/window/channel 改下拉 ([2bfa0df](https://github.com/pinpols/batch-console/commit/2bfa0df361797e4deb93d4335e7249bc96026c9a))
- **interceptors:** 业务接口 401 不再清 token 跳登录 ([697c7e9](https://github.com/pinpols/batch-console/commit/697c7e991d679a55afd514612e8c88fb906f650e))
- iOS Safari 无痕模式 / 禁 Cookie 时 localStorage 抛错导致白屏 ([f97cfbe](https://github.com/pinpols/batch-console/commit/f97cfbeab20f58455942d94250828dfa382ad2d1))
- **job:** 新建定义默认禁用 + 修 OperationAuditList 死引用 ([62efe54](https://github.com/pinpols/batch-console/commit/62efe545010af06641f90184d4bc4e6d631c80cc))
- **layout:** tab active 失配空 pill + 返回按钮挪到右边并加前进 ([ff6bb20](https://github.com/pinpols/batch-console/commit/ff6bb20c3f4ccb5707cd1830eeafafdff1fb249e))
- **list:** 全列表 FE↔BE 字段对齐 — 1 真 DRIFT + 20 GAP 全修 ([3d16a9c](https://github.com/pinpols/batch-console/commit/3d16a9c2030bfaf0fa2d890f64fc28835143b9b7))
- **list:** 补 16 处缺失的 loadError ref + 拉通 useListLoadState 三态容器 ([9c1c66d](https://github.com/pinpols/batch-console/commit/9c1c66d6fb6bc3c875e87950bad201ec15969bf2))
- **logger:** telemetry 上报裁剪字段 + 4xx 丢批不卡死 ([0d9cc5f](https://github.com/pinpols/batch-console/commit/0d9cc5f7e37444c937dd2f3469331d9da3f886f8))
- **login:** 登录页预清失效 HttpOnly cookie + HMR 隧道开关化 ([b89d225](https://github.com/pinpols/batch-console/commit/b89d225b181638ac6fd7207105b2200f0552dc32))
- **meta:** 全站下拉空了 —— /meta/* 6 个函数双重解包修复 ([5076036](https://github.com/pinpols/batch-console/commit/5076036527dbde1f6b648600861bc105c5b9d534))
- **mobile:** keep-alive 缓存返回页 + 修手势返回闪烁 ([e7b2279](https://github.com/pinpols/batch-console/commit/e7b22796f3fe11cfe4931087bba4d2104c0825b1))
- **mobile:** 浅色模式 / 路由闪烁 / SLA 违约跳转反馈 ([cfa58c6](https://github.com/pinpols/batch-console/commit/cfa58c6f6f2a7a20db3077c6b64f4dad3b9f97cc))
- **nav:** IA v2 i18n 同步 — group 标题映射跟上 7 组改名 ([f66e669](https://github.com/pinpols/batch-console/commit/f66e6697ad212b5d8f85e77ee617c629a00eb6b4))
- **nginx:** /docs/ 直接命中 index.html,不再 302 → /docs/README ([4348043](https://github.com/pinpols/batch-console/commit/434804367de8903ab912011270e50f0c5fabbd04))
- **observability:** query execution logs by trace id ([12754d4](https://github.com/pinpols/batch-console/commit/12754d4de57a7efd277bfe85698c91549199bb3d))
- **ops:** OpsSummary 卡片跳转与计数语义对齐 ([a483d01](https://github.com/pinpols/batch-console/commit/a483d014f32c8b11ed086d1f529f87722ae1dcb3))
- **ops:** OpsSummary 扩展面板撤"执行进度"调用 —— 接口必需 jobCode/bizDate ([a84b9de](https://github.com/pinpols/batch-console/commit/a84b9defd2cc9cad4058c31bd538e61e8e8b683a))
- **ops:** SLA 达标率 gauge 空白 + 刷新按钮统一为 default 样式 ([370aec7](https://github.com/pinpols/batch-console/commit/370aec71e2b0f69844321ed0c046aa88f4ad63ed))
- **P1+P2:** ESLint ignore + 文件列表服务端分页 + Wizard 重载/实体引用 + Bundle Import + XSS ([49502d6](https://github.com/pinpols/batch-console/commit/49502d6059e96a4ceac9b5d752c138b8f4432ba1))
- **pipeline:** impl 下拉按 pipelineType + stage 双层收窄,治串味 ([450073c](https://github.com/pinpols/batch-console/commit/450073c1ffb809eb2596cf71d48a3b7d3cf71d6b))
- **pipeline:** impl 改 readonly chip,只在多 impl 注册时露 ✏ override ([fecd679](https://github.com/pinpols/batch-console/commit/fecd6794f5da137cc3beede9bf88d60199eb667d))
- **pipeline:** 步骤编辑器加 label + stage 下拉 + 自动 stepCode,治混乱 ([65ac678](https://github.com/pinpols/batch-console/commit/65ac678044ee64145df48221d5c98614218d56b2))
- **rbac+a11y:** 业务 401 不踢登录 + select focus ring 单层化 + WorkflowRun traceId 可点 ([8cffd5b](https://github.com/pinpols/batch-console/commit/8cffd5b7356efbfd32d740768479a4eb962991f3))
- **row-action:** row-action 改用 row.tenantId 避免租户切换 race 404 ([8928122](https://github.com/pinpols/batch-console/commit/89281224240ca88bb5e6c2d6789f54f3c2d6d6b5))
- **sse:** KeepAlive 感知,deactivate 时关 SSE 释放浏览器连接配额 ([2ade0c4](https://github.com/pinpols/batch-console/commit/2ade0c4781cb2622402bbc4eb7c963611676d309))
- **table:** ListPageQueryBar 加 #prepend slot —— 修复通知模块"新增"按钮不渲染 ([4a7ec1b](https://github.com/pinpols/batch-console/commit/4a7ec1bc2cedd8b3d73738731565d84c6c51b3a4))
- **tenant:** 把 default 从 RESERVED 移除 — 它本就是内置模板,加"推荐"标签 ([7fb916f](https://github.com/pinpols/batch-console/commit/7fb916f967cb10615910461a7dbfe4f209dd9bf0))
- **tenant:** 新增/批量新增对话框 UX 优化 ([9ba5549](https://github.com/pinpols/batch-console/commit/9ba5549e60a01c63338993d0378abd24c0ac4ea6))
- **trace:** 最近 traceId 全链路打通 —— shallowRef + redirect 透传 + Tab 消费 query ([a513b4f](https://github.com/pinpols/batch-console/commit/a513b4f75e46b28af0dbee804642792e09d44033))
- **ui:** CommandPalette 搜索框下空白条 + 滚动条粗丑 ([e6c29f9](https://github.com/pinpols/batch-console/commit/e6c29f938cc8cca48733cc1c4fb7e7955de660ec))
- **ui:** 修复下拉菜单点击闪烁 & 登录页清除按钮样式 ([d0d6466](https://github.com/pinpols/batch-console/commit/d0d64661963bf0b820f3c6936b7bc4e413f9a431))
- **ui:** 修复下拉菜单点击闪烁 & 登录页清除按钮样式 ([3fd8e0e](https://github.com/pinpols/batch-console/commit/3fd8e0e3f8f86e46c6f41a92ce5307e8703423e6))
- **ui:** 去掉列表页 header 与 ListPageQueryBar 之间的"刷新"重复 ([b14d7ab](https://github.com/pinpols/batch-console/commit/b14d7abdfbd9faf90e6228061aee25ca96a73550))
- **ui:** 顶栏退出按钮加二次确认 + 视觉分隔，降低悬浮误触 ([3eb1706](https://github.com/pinpols/batch-console/commit/3eb1706ca58213fbff6f258a27313eb2fe4cf64a))
- **vite:** watch ignore docs-site/dist,避免 dev-all 时 vite 被 OOM 干掉 ([67a2ed9](https://github.com/pinpols/batch-console/commit/67a2ed9d6d8edb4f72865b7266ffafe4e4b9352e))
- **workflow:** B7 beforeunload 兜底 + KeepAlive 下的 onDeactivated/onActivated 处理 ([d86a59e](https://github.com/pinpols/batch-console/commit/d86a59e697b57443c913f339a0ac368920aef09c))
- **workflow:** designer 新建模式真正可用 ([e938145](https://github.com/pinpols/batch-console/commit/e938145d48d15890f2794040a5c312dd85105ea3))
- **workflow:** SVGMatrix non-finite + RAF 泄漏 + 容器零尺寸守卫 ([392c2c5](https://github.com/pinpols/batch-console/commit/392c2c50374901844b2428e49f91d13dc12ba457))
- **workflow:** WorkflowDefinitionList 5 处 UX 修复 ([53e0034](https://github.com/pinpols/batch-console/commit/53e0034579d02058ed5fc572d40545667b1a98db))
- **workflow:** 修作业编排 4 类正确性 bug（切租户草稿 / list race / 动态导入 / 快捷键穿透） ([ad4e5d6](https://github.com/pinpols/batch-console/commit/ad4e5d6a1f9eb07ad8aeeb0f01649f22bfa9b7f5))
- 系统管理员切租户后被 fetchMe 覆盖回账号归属租户 ([f7bec1e](https://github.com/pinpols/batch-console/commit/f7bec1e3e6b8e77fead1d5dcbfaafc19a0e4ad64))

### Performance

- **vite:** dev 冷启动 29% 提速 + pre-bundle 大依赖 ([d7d9d2a](https://github.com/pinpols/batch-console/commit/d7d9d2a465304bd7822c2d5c34795ab063c164a8))
- **workflow:** O3 + O4 + O5 —— 双档版本号 / minimap 懒初始化 / 草稿去重 ([1c53d97](https://github.com/pinpols/batch-console/commit/1c53d97105e90aea9a04ef9e29e6511e9f0f108d))

### Refactors

- **api:** drop client-side filter fallback, use server-side filters ([6f899a1](https://github.com/pinpols/batch-console/commit/6f899a1565c849eb33e4ae90ee6777089cea19da))
- **approvals:** 审批中心合并 Catch-up,Tab 化 + ?tab= 深链 ([df9c737](https://github.com/pinpols/batch-console/commit/df9c737346100870082589e2960b654eb7a7f930))
- **common:** 抽出 JsonPreview + DetailDrawer 替换 19 处散落 ([45eae15](https://github.com/pinpols/batch-console/commit/45eae15101bcfcb8e15a205205e5bb30e68acf1c))
- **config:** 抽 useImportWizard composable —— 两个向导共用三步状态 ([2d367bd](https://github.com/pinpols/batch-console/commit/2d367bdd9963e9864c222f17c84e9d2d681e0c37))
- **e2e:** seed xlsx 统一引用后端权威源，消除前端副本漂移 ([760c47d](https://github.com/pinpols/batch-console/commit/760c47d997dcbc9210d0ed1ebdfc066b7e2ebd80))
- **excel:** keep standalone page export only ([0bf521b](https://github.com/pinpols/batch-console/commit/0bf521b73d57fba3d25bd67a11f71f62a5113cf9))
- **excel:** remove single-domain config excel center ([6962e5f](https://github.com/pinpols/batch-console/commit/6962e5ffc4e171cb7aef22fe49157874565e585b))
- **governance:** QueueConfig 569 → 467 行,抽 GovernanceFilterBar + confirmAndToggle ([3986e67](https://github.com/pinpols/batch-console/commit/3986e679d23d030fe8075383c8a9ade789f2b10c))
- **i18n:** 语言切换改为单按钮 toggle(去掉下拉) ([2501db0](https://github.com/pinpols/batch-console/commit/2501db0484a3939caae45423f5a9a4d6e0efb295))
- **ia:** 创建按钮统一到 PageHeader 右上 + Files/Governance 路由拆分 ([c045243](https://github.com/pinpols/batch-console/commit/c0452430d088930dc03b86101000a0befd72fbba))
- **layout,nav:** UserRole 降级到 Header dropdown,主菜单撤"当前登录态" ([ec81a17](https://github.com/pinpols/batch-console/commit/ec81a174fa8890b145530aca9db4aa661d845ec7))
- **nav:** IA v2 — 7 组方案,拆解"基础设施"杂烩 ([bf57fce](https://github.com/pinpols/batch-console/commit/bf57fce495acb7da6206dd031390b3007f9d005a))
- **nav:** IA v3 — "系统" 拆为"调度 + 系统" (8 组方案) ([61fa44d](https://github.com/pinpols/batch-console/commit/61fa44d798611cf331d5294874055471e4f909e9))
- **nav:** IA v4 — 心智纯化 (audits/queries 归位 + 文件名简化) ([84b29e6](https://github.com/pinpols/batch-console/commit/84b29e6ebd51cd828acabb21344c23ecb543efb8))
- **nav:** IA v5 + 文案修复 ([73d194b](https://github.com/pinpols/batch-console/commit/73d194b324135f5e78ce368dd8ee5bf6b60c2b5a))
- **nav:** 全菜单 icon 优化 — 解决 14 处重复/弱语义 ([9ed4565](https://github.com/pinpols/batch-console/commit/9ed45659a2ef61b470b8ce68f4728044ad75cfe5))
- **nav:** 租户/账户菜单项区分 — 文案 + icon 双更新 ([b74cdf0](https://github.com/pinpols/batch-console/commit/b74cdf0d418650a6b76375fb1fb927852e8bcb65))
- **observability:** 拆分 ObservabilityQueryTabs(848 行) + 修路由正则 bug ([19fc3ab](https://github.com/pinpols/batch-console/commit/19fc3ab6361dfd9a9e49dbaf9aea4844d32daecf))
- **page-header:** 描述文案统一改一句话简介 + 样式美化 ([ef8d3eb](https://github.com/pinpols/batch-console/commit/ef8d3eba2a07b042c66635e46a0a7ebac28b812c))
- **pagination:** 全局默认页大小 15 + page-size 选项 [15,30,50,100] ([6625c3b](https://github.com/pinpols/batch-console/commit/6625c3b17f0e3b068b9d4952c6485d3563c2fe3f))
- **pipeline:** 步骤编辑器只露 stage + 描述,其它字段自动 + 折叠 ([5cf86f3](https://github.com/pinpols/batch-console/commit/5cf86f35eb8ba4c743bc7074ab91c51d861956cb))
- **scheduler:** SchedulerSnapshot 648 → 552 行,抽 SnapshotKpiTab ([e15359b](https://github.com/pinpols/batch-console/commit/e15359b4c99b9b9bdc0473570e5e02c7b053d2f6))
- **system:** TenantList 845 → 375 行,5 个对话框抽独立子组件 ([da1108b](https://github.com/pinpols/batch-console/commit/da1108b843eca061e2302adae8f358cd70696c2a))
- **system:** 拆分 ConfigManagement(558 行) —— 4 个 tab 独立子组件 ([9ff6357](https://github.com/pinpols/batch-console/commit/9ff63579dd93f157ada0de496f33f71271c9c769))
- **system:** 拆分 NotificationManagement(919 行) —— 4 个 tab 独立子组件 ([40fd303](https://github.com/pinpols/batch-console/commit/40fd303d2a88ec6d5dd0df9ca334b4feeaeeccd7))
- **system:** 拆分 SelfServicePanel(504 行) —— 4 个 tab 独立子组件 ([4a25e9a](https://github.com/pinpols/batch-console/commit/4a25e9aa02fd3bb73a0e5f81210e615059de3cfa))
- **system:** 拆分 TagManagement(532 行) —— 两个 tab 独立子组件 ([6e81d92](https://github.com/pinpols/batch-console/commit/6e81d92feb68bbc3c6c233c4f0baaa835c1f2c98))
- **tags:** /system/tags 视觉收敛 — 侧导→水平 tabs + tagKey 改 autocomplete ([4601152](https://github.com/pinpols/batch-console/commit/4601152366545c4b29b397cfaab09ed8ce5771c6))
- **types:** RetriesTab/DeadLettersTab 用真 BE 类型替换 Record&lt;unknown&gt; ([10454cd](https://github.com/pinpols/batch-console/commit/10454cd5d413f4552b937aaf9dbc72c8e019af56))
- **ui:** 收拢类型逃生 —— 单测对齐 apiKey、放宽 ProTable data、下掉 37 处 any 强转 ([07cab6f](https://github.com/pinpols/batch-console/commit/07cab6fca4144f5e949ebb1584e2fbca13bfb774))
- **views:** 27 个未接入页全部统一走 useListFilterFeedback ([35729c2](https://github.com/pinpols/batch-console/commit/35729c2781b6a169280a4288e213880f34e5348d))
- **views:** 5 对 Legacy wrapper 物理合并 —— 删 7 行间接层 ([e343afb](https://github.com/pinpols/batch-console/commit/e343afbf207381065b820ff1efb78dac221f65db))
- **views:** EventCatalog 移到 observability/ —— 物理位置对齐导航 ([3b9dd8e](https://github.com/pinpols/batch-console/commit/3b9dd8e33663e77dd2a186a5b8506aa52059cec2))
- **views:** 全站 PageHeader / dialog / 提示文案对齐新菜单命名 ([02d46e9](https://github.com/pinpols/batch-console/commit/02d46e92b401e112ee72e124fb15aeab54264214))
- **views:** 删除无意义 passthrough computed —— tableRows = computed(() =&gt; rows.value) ([8e22aa3](https://github.com/pinpols/batch-console/commit/8e22aa3a689e12e2d98bea9ca88c1994e83fc024))
- **workflow:** B6 去父级 let _X 占位,graph 模块自持 bindInspectorCallbacks ([1632572](https://github.com/pinpols/batch-console/commit/163257298941f5012a6bb0014acb129e587a47df))
- **workflow:** CSS 外提 —— WorkflowDesigner.vue 2664 → 983 行 ([6cec9a7](https://github.com/pinpols/batch-console/commit/6cec9a72c6da52e40a9a55d5746c1b7a53e6f0e9))
- **workflow:** Inspector 右面板按选中类型拆 3 个子组件 ([a1ae375](https://github.com/pinpols/batch-console/commit/a1ae375f2b8bd7594ff30c4f64198962d4708052))
- 抽 useTenantReload composable 并迁移 43 视图，修首页切租户不刷新 ([e34eb9d](https://github.com/pinpols/batch-console/commit/e34eb9d3755b0d58e7e247c1efb31cb3129c6749))
- 日志/状态标签抽离、telemetry 移除、补齐单测 ([c0ae80d](https://github.com/pinpols/batch-console/commit/c0ae80d62aa8f0c165bfd923129540fc4a46bffb))

### Docs

- add CHANGELOG for full refactor ([104fbf9](https://github.com/pinpols/batch-console/commit/104fbf9b05e41e14b420a46cea627e09e0f38d78))
- **AGENTS:** 测试范围约定——移动端 /m/* 不写自动化测试 ([778e659](https://github.com/pinpols/batch-console/commit/778e6595e18a3f590aa3f4501430d4c8476fc6b4))
- **ci:** 加 docs/runbook/ci.md + AGENTS.md §CI 指针(195 行完整文档) ([e559b8b](https://github.com/pinpols/batch-console/commit/e559b8b01ca68e546bf658fddfd1585fa76b90fb))
- **agents:** FE 测试约定 + 3 个 describe 命名对齐 (xxxApi 风格) ([6fa13d4](https://github.com/pinpols/batch-console/commit/6fa13d47b78d887949ad7c68346fd14e9f50f7d7))
- **agents:** 新增 FE AGENTS.md(107 行) + AGENTS.md 改指针 ([91b16c8](https://github.com/pinpols/batch-console/commit/91b16c8e9858f037457d7782e08549ab95c239e3))
- **agents:** 新建 FE docs/changelog.md 跟踪 AGENTS.md 条款变化 ([b6211f5](https://github.com/pinpols/batch-console/commit/b6211f5fe3aa5435f44ec7feb579476872d54c66))
- **design:** 同步 V3 设计书 IA / 色彩 / 实施变更补充 ([44898a6](https://github.com/pinpols/batch-console/commit/44898a64ff0b3c513c9f44c1fa9a320bebd1db9a))
- **docs-site:** 加 README 说明本地开发 + 部署流程 ([629826a](https://github.com/pinpols/batch-console/commit/629826ad0e6e0b675c5731b678f49dd6ee373a68))
- **plan:** 联调测试再扩 C+ 档 (生产健壮性) + Pro 档 (混沌+集成真打) ([1902ba5](https://github.com/pinpols/batch-console/commit/1902ba511958032917ba272a899145e668aeb4a5))
- **plan:** 联调测试方案扩到 B+ 档 —— RBAC 矩阵 / 业务剧本 / 多租户 / SSE / 设计器烟测 ([8ac5f6f](https://github.com/pinpols/batch-console/commit/8ac5f6f5334203cce720cdcc8a41dfe62e392ac2))
- **qa-c:** 补 C 档执行级细节 — P0 字段表 + 代码模板 + 已修 baseline ([471a9b8](https://github.com/pinpols/batch-console/commit/471a9b8feabb162a943d6449164e5c07f0537b6f))
- **qa-d:** phase6 业务流程闭环 报告 ([801749a](https://github.com/pinpols/batch-console/commit/801749adf7473e6e6e794fc393419955fc8decb5))
- **report:** B+/C+ 档执行总结 — 99.4% 非失败率 / 0 个 console-api 5xx ([751ed09](https://github.com/pinpols/batch-console/commit/751ed09f9c898fcdf7e01a8ee4737861cdf6542f))
- **reports:** 加 ExecutionMode 前端落地待办(P0-1.5 后端打通后) ([a9b5d1d](https://github.com/pinpols/batch-console/commit/a9b5d1df4205d71e2766fe38e7494ab0ee4e1138))
- **reports:** 跟进 2026-05-15..18 评审 + qa-d phase2/3/4/5 报告 ([3d39f4b](https://github.com/pinpols/batch-console/commit/3d39f4b4e80a56420d1426e1062f133b6e25377c))
- **report:** 终验 100% PASS - 719/749 / 0 fail / status=passed ([c45408a](https://github.com/pinpols/batch-console/commit/c45408a618a869acd3685f779c8c2e4eb5cc50ff))
- **report:** 补全 13 业务流双风格 spec 成绩 + 全量跑 timeout 复盘 ([3c45b46](https://github.com/pinpols/batch-console/commit/3c45b46e3ea7d06716673e657f65bc555dda191c))
- **report:** 补全 B+/C+ 联调报告 — 二次跑成绩 / 上线评估 / 业务按钮逐项核 ([df7b561](https://github.com/pinpols/batch-console/commit/df7b5612fa88c3304b72175130cfe96c63c15bb4))
- **runbook:** C 档 QA 完整覆盖测试方案 (3-5 天) ([445cb8f](https://github.com/pinpols/batch-console/commit/445cb8f263c5117c84f769713055ba88a156c946))
- **runbook:** 加 rollback runbook(Docker 单服务部署形态) ([6ceb5f7](https://github.com/pinpols/batch-console/commit/6ceb5f7683e90f54cfde04dc494319bc4135f5ab))
- **site:** 新增 fe-docs-site VitePress 子站 + docs-site 配置微调 ([407b0ec](https://github.com/pinpols/batch-console/commit/407b0ec486bc89ed489e50f02d9e3de5e81a4e6d))
- **skill:** fe-test-writer 加 §工作流 + §决策树(从参考材料变可执行手册) ([977ffee](https://github.com/pinpols/batch-console/commit/977ffee6e626bc32add0416eed00d702422e79d7))
- **skill:** fe-test-writer 澄清 Vitest vs Playwright 关系 ([f158e8c](https://github.com/pinpols/batch-console/commit/f158e8cc8a46e60a40e355803ed638d62845f7ba))
- **ui:** 2026-05-13 IA 审计与 Run-centric 详情页改造记录 ([46d76ae](https://github.com/pinpols/batch-console/commit/46d76aec06d4a0a122dc12c70cf1e39c96f5a1f2))
- 归类整理 + 索引 + CHANGELOG 追加本轮迭代 ([73cd70c](https://github.com/pinpols/batch-console/commit/73cd70c53846c8b3b2d3345f9bf9d8a08f4cffe4))
- 补 E2E 测试报告 2026-04-19 ([aa49316](https://github.com/pinpols/batch-console/commit/aa49316cc021344c1853881abd170d85f27b9042))

## 2026-04-19 — E2E 稳定化 + 移动端 + 真 bug 猎杀

### 端到端测试稳定化

- E2E 通过率 82.3% → ~95%（320 → ~370 过 / 67 → ~19 挂）
- 详细过程见 [docs/reports/2026-04-19-e2e测试报告.md](docs/archive/2026-04-19-e2e测试报告.md)

### 后端真 bug 修复（对应 `batch-platform` 仓）

- `DefaultConsoleTriggerProxyService` 转发 orchestrator 缺 `X-Internal-Secret` → 401
- `ConsoleTenantConfigPackageExcelController.upload` 全局角色缺 `tenantId` 参数 → `tenant is required` 400
- tenant-package apply 阶段 pipeline/step MyBatis 参数键 camelCase 但 XML 绑 snake_case → `null` 撞 NOT NULL → 500
- `ConsoleDashboardQueryService` 用 `Map.of(null)` 构造聚合行 → NPE × 121
- `DefaultConsolePipelineDefinitionApplicationService.toInstant` 只枚举 .SSSSSS/.SSS 两种 fractional seconds pattern → 5 位小数秒解析失败

### 前端真 bug 修复

- `ListPageQueryBar` 缺 `#prepend` 命名 slot → `NotificationManagement.vue` 三个"新增渠道/规则/Webhook"主按钮**生产环境完全不渲染**（🔴 生产级阻塞）
- 业务接口 401 被 interceptor 当 session 失效清 token 跳登录 → 改为分级（`/auth/me` 才登出，业务 401 只弹 toast）
- `auth.fetchMe()` 同步 `tenant.setTenantId(profile.tenantId)` 把系统管理员刚切过去的租户又覆盖回源租户 → 移除
- iOS Safari 无痕模式 / 禁 Cookie 时 `localStorage.setItem` 抛 SecurityError → `index.html` shim 探测不可用时装上内存版，30+ 处调用点零改动
- 列表页 header 与 ListPageQueryBar 之间的"刷新"按钮重复（strict-mode 违规）→ 4 页去重
- 顶栏"退出"按钮放在悬浮面板末端易误触 → `el-popconfirm` 二次确认 + 视觉分隔
- Header 租户 chip 常驻顶栏（原来藏在悬浮面板里，admin 切租户体验差）
- logger telemetry 上报 `name` 超 200 会让整批 400 → `buildPayload` 裁剪 + 4xx 丢批不卡死

### 前端架构重构

- 侧边栏菜单由前端 `navigationGroups` 维护产品文案、图标和排序，后端 `/auth/me` 下发菜单只作为可见性来源（`ConsoleMenuRegistry` 按 authorities 过滤）；切租户后自动 `fetchMe()` 刷新 authorities + menus
- 抽 `useTenantReload(loadFn)` composable 统一 `onMounted + watch(tenant.tenantId)` 模式，迁移 43 个视图
- Element Plus 全局 `zh-cn` locale（main.ts `app.use` + App.vue `ElConfigProvider`），MessageBox 按钮从 "OK/Cancel" 统一到中文
- 前端独立 DOMPurify 兜底 + ESLint `vue/no-v-html: error` 禁用原生 `v-html`，新增 `v-safe-html` 指令
- Vite 性能调优：`server.warmup` + `optimizeDeps.include` 大依赖预打包 → dev 冷启动 1.36s → 0.97s
- `make dev` 前台启动接管后台实例 + 清端口，与 `dev-bg` 行为对齐

### 移动端独立路由 `/m/*`

- 新增 `MobileLayout` + `MobileAppBar` + `MobileTabBar`，共享 stores/api/composables
- 首批移动端覆盖：`MOpsSummary` / `MApprovals` / `MAlerts` / `MJobInstances` / `MCatchUp` + `MJobInstanceDetail`；后续扩展了文件、Worker、Outbox、执行日志等应急入口
- PWA manifest + apple-touch-icon / favicon，"添加到主屏幕"即独立 app 启动
- 下拉刷新（`MPullRefresh`）+ 骨架屏（`MSkeleton`）+ tab bar 徽章（`mobileBadges` pinia store）
- 自动刷新（`useAutoRefresh`，visibility-aware），概览 30s / 告警 20s 轮询
- UA + viewport 检测自动 `/` → `/m/ops/summary` 跳转，`?desktop=1` 强制桌面版
- 账号面板支持切租户 / 切主题 / 退出

### 工具链与 E2E 支撑

- Playwright globalSetup 接通 config，每次 e2e 前刷 token + 重新 seed ta/tb/tc
- seedTenant 上传 URL 加 `?tenantId=`；幂等键改为 tenant + 内容哈希稳定值
- e2e seed xlsx 统一引用后端权威源 `../../batch-platform/docs/test-data/...`，前端副本删除
- actionTimeout 5s → 10s、navigationTimeout 10s → 15s、globalTimeout 3min → 30min、单测 timeout 15s → 25s
- 新增 `AGENTS.md` 跨仓联调相对路径索引 + 前端通用规则（useTenantReload / DOMPurify / 移动端不写 e2e）

### 文档整理

- `docs/` 按长期权威 / 阶段性报告（带日期前缀）/ 归档三层重组
- `docs/README.md` 作为文档索引
- 阶段性报告统一加 `YYYY-MM-DD-` 前缀入 `docs/reports/`

---

## 2026-04-18 — 前端全量重构

### 角色与权限

- 三角色菜单权限矩阵（ADMIN / CONFIG_ADMIN / AUDITOR），基于 `minRole` 控制菜单和路由可见性
- 系统角色均可切换租户（`canSwitchTenant`），租户用户只读显示
- 系统菜单组 `minRole` 从 ADMIN 降为 OPERATOR，租户管理和通知投递对 CONFIG_ADMIN 可见
- 路由守卫与导航菜单 `minRole` 对齐

### 租户切换

- Header 租户切换器：系统角色显示 TenantSelect 下拉，租户用户显示只读 pill
- `tenant.setTenantId()` 同步写 localStorage，避免 API interceptor 读到旧值
- 移除 6 个列表页搜索栏中的 TenantSelect（FileList、JobInstanceList、JobDefinitionList、WorkflowDefinitionList、AlertRecord、UserAccountList），租户 ID 统一从全局切换器注入

### UI 统一

- 所有 pill-tabs 补上 `v-hover-tab-activate="true"`（11 个页面）
- 移除内部元素误用的 `app-surface` 类（OpsSummary、OpsTrendPanel、OpsDistPanel、AiChat）
- 30+ 处硬编码像素值替换为 design tokens（ExcelMaintenanceWizard、JobInstanceDetail、ConfigReleaseList 等）
- `console-table` 全局加圆角 `border-radius: var(--radius-content)`
- pill-tabs 内容区自动 `padding-top`，`form-section` 自动应用 `form-panel` 视觉样式
- Dialog 内表单统一美化：label 加粗、间距紧凑、最后一项无底部 margin
- `label-width` 统一为 `100px`（9 个文件）
- 空状态文案统一为"暂无数据"（QueueConfig、UserAccountList、TenantList）
- TagManagement 英文 label 改中文（标签键/标签值）
- WorkerManagement 搜索 label "编码"改"关键字"
- JobInstanceList date picker 补 `width: 260px`
- tab 内表单统一包裹 `form-panel`（SelfServiceJobs、ConfigSyncPanel）

### 表格标准化

- 9 个页面从原生 `el-table` 迁移到 `ProTable + ListPageQueryBar`，统一搜索/分页/骨架屏：
  - SystemParameterList、ApiKeyList、TriggerList
  - EventCatalog（2 tab）、NotificationManagement（4 tab）、TagManagement（3 tab）
- UserRole 表格 tokens 对齐

### API 对齐（OpenAPI spec v6）

**错误调用修复（17 项）：**

- `auth.ts`：login 去掉多余 `tenantId`
- `job.ts`：clone 从 query params 改为 request body
- `file.ts`：archive `fileIds[]` → `fileId`(int)；presign-download `expiresInSeconds` → `reason`；redispatch 去掉 `channelCode`；download 补 `approvalId`；archive/delete/redispatch 返回类型 `string` → `ConsoleFileOperationResponse`
- `ops.ts`：kafka-lag `tenantId` → `groupId`；outbox/republish `{eventIds}` → 裸 `int64[]`；outbox/cleanup 补 `retainDays`
- `system.ts`：file-channels/templates PATCH body 加回 `tenantId`
- `scheduler.ts`：pause/resume 去掉 body；snapshot history 补 `limit`
- `dashboard.ts`：execution-progress 补 `jobCode`/`bizDate`；tenant-usage 补 `days`
- `governance.ts`：4 个 toggle 改回 `POST /{id}/toggle` + query params（与 spec 一致），body 加 `tenantId`

**缺失端点补齐（21 项）：**

- `auth.token`、`job.rerun`、`job.updateDefinition`
- `config.createConfigRelease`、`config.getReleaseApproval`
- `governance.createQueue/BatchWindow/Calendar/QuotaPolicy`、`governance.importCalendarHolidays`、`governance.deleteCalendarHoliday`
- `system.createFileChannel/Template`、`system.updateFileChannel/Template`
- `excelDomains.quickImportAlertRoutings`
- `system.queryPipelineDefinitions` 补 filter params

**类型生成：**

- `npm run gen:api` 重新生成 `api.generated.ts`
- `console-api.ts` 导出共享 Excel 类型：`ExcelApplyRequest`、`ExcelApplyResponse`、`ExcelUploadResponse`、`ExcelQuickImportResponse`、`ExcelRowIssue`
- Excel 向导加入 `previewWorkbookUrl` 展示

**清理：**

- 删除幽灵端点 `createReleaseApproval`（spec 无此 POST）

### Bug 修复

- `useHeaderLogic.ts`：`canSwitchTenant` computed 与 import 同名导致无限递归，import 重命名为 `checkCanSwitchTenant`
- `DefaultLayout.vue`：FAB z-index 从 2500 降为 1999，避免遮挡 dialog
- `Login.vue`：`validate()` 结果显式检查，`catch(() => false)` + `if (!valid) return`
- `JobInstanceList.vue`：日期变更不重置页码，补 `query.page = 1` + `loadData()`
- `useHeaderLogic.ts`：`copyTenant` 用 `??` 代替 `||`，避免空串歧义
- `tenantAccess.ts`：AUDITOR 加入 `canSwitchTenant` 允许列表

### E2E 测试

- 删除冲突的旧 `playwright.config.cjs`（含 globalSetup 连后端）
- 配置从 `.ts` 改为 `.cjs`，跳过 TS 编译，解决 Playwright 启动卡死
- 加超时机制：15s/测试、5s/断言、10s/导航、3 分钟全局兜底
- 加 `e2e/tsconfig.json` 隔离编译
- `enterDemoApp` 加 token 过期早期检测
- 40 个测试文件、389 个用例（需后端运行才能全绿）

### 单元测试

- 15 个测试文件、167 个用例全部通过
- `tenantAccess.test.ts` 更新：AUDITOR 改为允许切换租户
