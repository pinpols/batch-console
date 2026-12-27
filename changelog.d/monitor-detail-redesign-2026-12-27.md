### 2026-12-27 监控详情与链路诊断重构、诊断事实排版及综合查询分栏修复

- **作业与工作流运行详情页单屏重构（对齐 `/ops/summary?tab=daily` 单卡质感）**：引入共用单屏工作台样式 `src/styles/monitor-run-detail.css` 与 `<PageContainer fit>`。
  - `JobInstanceDetail.vue` 采用「左主执行区（紧凑 Vue Flow 阶段流 + 单行紧致多 Tab 台账：步骤/分片/心跳/参数与结果双栏/近期对比/异常态诊断）+ 右侧 288px 等高齐底运行档案栏（`JobRunProfileRail.vue`，支持一键折叠）」；步骤表内嵌耗时时间轴且默认单行不换行、点击按需展开。
  - `WorkflowRunDetail.vue` 采用「顶部精简运行脉搏带（环形完成率 + 关键指标 + 状态比例条）+ 中部 100% 满宽『工作流执行情况』DAG（支持一键折叠）+ 底部满宽多 Tab（节点运行清单含节点编码搜索、状态快捷筛选、单行紧致表格、就地展开与服务端分页 + `WorkflowNodesGantt.vue` 并行耗时时间线 + 异常态全宽运行诊断）」。
- **综合查询 `详情` 分栏面板不可见修复**：修复 `src/styles/app.css` 中 `.workspace-card .split-inspector__main:has(.el-table)` 误设 `flex: 1 0 auto` 导致 `SplitDetailInspector` 右侧检查器在宽屏被挤出视口裁切的问题（改回 `flex: 1 1 0%`）。
- **链路诊断页精简与外部按钮可用性收敛**：重构 `TraceDiagnostic.vue` / `TraceDiagnostic.css`，去除重复的 Trace ID 卡片头、静默化「对应页面」与未命中领域脚注；未配置外部地址或非 32 位 W3C Trace ID 时隐藏「查询请求日志」「查看调用链」按钮，避免点击后只弹不可用提示。
- **「AI 排查」与运行诊断面板按异常状态门禁**：新增 `src/utils/aiTroubleshootEligibility.ts`，作业列表/详情、工作流列表/详情/视图、移动运行进度、告警列表与链路诊断仅在存在异常、失败、告警或 SLA 违约时展示「AI 排查」与诊断事实面板，健康成功态不再展示。
- **运行诊断事实网格防裁切重构**：重构 `DiagnosisFactsSection.vue` 与 `jobInstanceDiagnosisPanel.css`，将已确认事实改为自适应上下分层 KPI 网格，将未采集/异常采集事实独立为宽列展示，消除五列强塞导致的标签截断与文字裁切。
- **全局表格列宽自适应与宽屏渐进式披露**：新增 `proTableAutoFit` 与 `installGlobalTableAutoFit` 覆盖全仓桌面表格并升级 `check-table-widths` 门禁，补齐 5 类 Worker / 17 类步骤 / 状态机语义图标及运行档案栏可折叠分组；拆分 `JobInstanceBulkResultDialog`。
- **方案 B（纯工作流持有调度）前端信息架构收口**：统一作业定义详情页布局并剥离调度配置、新增「创建工作流」直达设计器自动生成单节点流程草稿；工作流定义列表收敛重复操作、隐藏未调度内部托管壳并拆分 `WorkflowDefinitionDetailDrawer`；对齐侧栏导航与移动端失败状态筛选（`FAILED,PARTIAL_FAILED`）及 `humanReadablePayload` 单元测试覆盖。
