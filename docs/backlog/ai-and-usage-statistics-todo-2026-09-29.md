# AI、使用率与服务降级验收台账

> **全局待办唯一入口**：前后端全部未闭环事项已统一收口至配对后端 [`file-batch-system/docs/plans/todo-master.md`](https://github.com/pinpols/file-batch-system/blob/main/docs/plans/todo-master.md)；本页仅保留 AI、使用率与降级专题的验收细则与证据原文，不再作为独立排期表。

> [ADR-045 实施边界](https://github.com/pinpols/file-batch-system/blob/main/docs/architecture/adr/ADR-045-console-ai-ops-assistant.md#诊断实施边界)限定新增诊断首期只做单实例失败与未推进事实卡。排序默认关闭，仅允许重排可选检查项。工作流等场景须另行决策。现有聊天保留原契约，诊断不新增工具、附件、历史或分享入口。
>
> [前端综合设计](../engineering/ai-frontend-design-2026-12-12.md) · [设计审查](../reports/2026-12-12-ai-design-review.md) · [后端 AI 设计导航](https://github.com/pinpols/file-batch-system/blob/main/docs/plans/ai-integration-plan-2026-07-10.md#console-ai-设计导航) · [按需检索与 Token 预算](https://github.com/pinpols/file-batch-system/blob/main/docs/plans/ai-assistant-contextual-experience-and-cost-governance-2026-09-29.md#按需检索与-token-预算)

> 验收证据快照：2026-10-01；2026-10-25 按 WDI 静态复核依赖与文档状态，未重跑真实环境验收。本文区分已接入的前端代码、真实本地联测和仍缺失的后端/环境证据；不以 mock 通过代替上线验收。

## 状态口径

| 状态 | 含义 |
|---|---|
| 🟠 进行中 | 已实现部分前端能力，但契约或联测覆盖尚未满足完整验收 |
| ✅ 已验证 | 有对应代码、测试和真实后端证据 |
| ⏳ 待做 | 有明确前端交付物，尚未实现或尚未完成联测 |
| 🔒 等后端 | 后端 OpenAPI、授权或持久化契约未冻结，前端不伪造实现 |
| 🔒 环境验收 | 本地代码与可自动化验证已完成，仅等待真机、staging、生产数据或外部服务证据 |
| 🟡 暂缓 | 已有方案，但当前不进入开发，等待外部条件或真实证据 |
| ❌ 不做 | 已明确超出当前范围，保留决策记录防止重复立项 |

权威方案：

- [Console AI 助手前端实施方案](../engineering/ai-assistant-frontend.md)
- [Console 使用率统计前端方案](../engineering/console-usage-statistics.md)
- 配对后端方案：`file-batch-system/docs/plans/ai-assistant-contextual-experience-and-cost-governance-2026-09-29.md`
- 配对后端方案：`file-batch-system/docs/plans/console-usage-statistics-plan-2026-09-29.md`

## AI 助手

前端只负责入口、交互、最小页面上下文和状态呈现；认证、租户隔离、领域授权、拒答、费用限制和真实数据读取由后端负责。

| ID | 交付物 | 状态 | 依赖 |
|---|---|---|---|
| **FE-AI-1** | 对齐版本化聊天请求、页面上下文白名单、稳定错误码和来源引用 DTO | ✅ 已验证 | `contextVersion=v1`、页面类型白名单、SSE 流式回复、服务端取消及 `/auth/me` 的 `AI_ASSISTANT_USE` 能力已接；完成事件同步返回去重后的结构化来源标识，前端只显示来源名称，不展示检索片段或相似度 |
| **FE-AI-2** | 桌面/移动全局入口、非持久化面板、键盘焦点、租户切换清理 | 🔒 环境验收 | 双端入口、租户清理和焦点返回已实现；390px 浏览器已验证移动抽屉输入聚焦、输入区可见和关闭后焦点返回，仅真机物理软键盘待人工复核（见下方「FE-AI-2 真机软键盘人工复核清单」） |
| **FE-AI-3** | 服务端会话列表、分页恢复、过期/删除/并发发送状态 | 🔒 环境验收 | 前端已接列表、游标翻页、历史、删除和成本摘要；安全模式后端 + 本地模型桩已通过浏览器创建、刷新恢复和删除；历史拒答/预算决策可恢复，发送中编辑的新草稿不会被清空；独立后端真实 HTTP + 浏览器已验证 23 条会话分成 20+3 两页、无重复、末页收起按钮，非法游标返回 400，联调数据已清理；真实过期会话的读取和续写均返回 `404/NOT_FOUND`，前端移除过期列表项、提示新建并保留发送草稿；真实后端创建的两条持久化会话已通过浏览器乱序响应回归，切到 B 后迟到的 A 历史不会覆盖 B，加载中删除 B 后迟到的 B 历史不会恢复；长会话标题与删除按钮的侧栏边界已加几何断言；2026-12-16 已通过 `e2e/ai-live-concurrency-and-ratelimit.spec.ts`（`E2E_AI_CONCURRENCY_RATELIMIT=1`，隔离 Console API + PostgreSQL + 受控回环模型桩）实测双会话并发流式发送、后台流隔离落库与刷新恢复零串台；仅真实外部模型并发留待目标环境按需抽验 |
| **FE-AI-4** | 国际化、可访问性、越权/拒答/限流/超时/跨租户 Playwright 和单测 | 🔒 环境验收 | 双语、历史预算拒答、HTTP 限流/拒绝/不可用/超时的页面错误映射和真实安全模式 CSRF 已测；双端回复已共用安全 Markdown 渲染与代码复制，浏览器验证危险内容不渲染及 390px 布局；真实前端+非 bypass 后端+PostgreSQL 已验证同租户非本人及跨租户会话不出现在列表，历史和续写均返回 `404/NOT_FOUND`，过期会话用例复跑通过，临时记录已清理；外部 DeepSeek provider 本地联测和本地无响应模型桩超时恢复已通过；2026-12-16 已通过 `e2e/ai-live-concurrency-and-ratelimit.spec.ts`（`E2E_AI_CONCURRENCY_RATELIMIT=1`）实测受控回环模型桩返回 HTTP 429 `rate_limit_exceeded` 后的失败态提示、草稿保留与同会话后续恢复；仅真实外部 provider 线上主动限流/超时待受控环境验收；外部 provider CI 接入按下方决策明确不做 |

## 使用率统计

前端埋点只用于页面访问、入口点击和排障趋势，不能替代后端操作审计或业务终态。业务成功率必须以后端操作审计、`job_task`/`job_instance` 和文件校验结果为准。

| ID | 交付物 | 状态 | 依赖 |
|---|---|---|---|
| **FE-USAGE-1** | 固化页面/指标编码，保持中英文文案、按钮文本和 metric code 解耦 | ✅ 已验证 | 已固化现有 `operation.*` 指标目录并提供中英文语义标签；查询仍传后端稳定 `metricCode`，表格同时展示本地化标签和原始编码，未知编码安全回退为原值 |
| **FE-USAGE-2** | `usage-summary` OpenAPI 类型、API client、权限和租户筛选 | ✅ 已验证 | 生成类型、typed wrapper、权限路由；真实后端 tenant admin 查本租户 200、跨租户 403 |
| **FE-USAGE-3** | 运行监控下的只读使用统计趋势页面、空态、错误态和日期范围限制 | ✅ 已完成 | `/observability/usage` 已作为运行监控独立入口，不再复用审计菜单高亮与授权 |
| **FE-USAGE-4** | 与直接 SQL 汇总对账，覆盖租户隔离、失败不计成功、重复事件、版本维度和接口失败 | 🔒 环境验收 | 本地 `ta` 聚合 API 与 `batch.console_usage_daily` 已做只读对账；可选真实浏览器+PostgreSQL E2E 逐行比较页面请求窗口的 API/SQL 数据与页面汇总。版本筛选、汇总和切租户时忽略旧响应的浏览器回归已通过；后者仅模拟租户候选与使用率行，真实后端权限另由 tenant admin 跨租户 403 用例验证。本地库虽有 `ta/tb/tc` 作业配置，但租户列表只返回 `system`，缺少可供页头切换的业务租户实例；真实切换等待有租户实例的环境。真实聚合行的 `appVersion` 仍为空；后端当前仅投影操作审计，页面已避免把该计数称作业务终态；重复事件和真实业务操作到聚合的完整 E2E 对账属于生产数据证据 |

## 维护与服务降级

权威实施方案：[Console 维护与降级前端实施方案](../engineering/maintenance-degradation.md)。配对后端清单见 `file-batch-system/docs/plans/todo-master.md` 的 G6；本节只登记前端交付物，不重新定义后端契约。

| ID | 交付物 | 状态 | 依赖 |
|---|---|---|---|
| **FE-MAINT-1** | 维护状态增加 version、同步时间、同步失败和 stale 状态 | ✅ 已完成 | 后端维护状态版本字段已同步到 OpenAPI |
| **FE-MAINT-2** | 统一写操作守卫，覆盖作业、工作流、批量日、运维动作和配置导入 | ✅ 已完成 | 请求拦截器统一兜底，后端 503 仍为最终防线 |
| **FE-MAINT-3** | 维护 503 即时进入 `/maintenance`，恢复后安全回跳 | ✅ 已完成 | 已覆盖即时跳转、原路由保留和恢复重试 |
| **FE-DEGRADE-1** | 消费 `X-Degraded-Source`，展示可解释的非阻塞降级提示 | ✅ 已验证 | Trigger 停止时真实 `/scheduler/status` 和 `/ops/triggers` 返回 `X-Degraded-Source: trigger`；拦截器、Banner 和 Trigger 空态已验证 |
| **FE-DEGRADE-2** | 桌面/移动端降级、恢复、长公告、多语言和布局 E2E | 🔒 环境验收 | 桌面真实降级与双语 E2E 已覆盖；模拟来源停止后的 60 秒 TTL 恢复、长公告在 390px/1280px 宽度下不截断已通过 E2E。移动布局连接真实故障后端，验证 `trigger` 降级头、横幅与视口边界；隔离后端分别连接受控 Trigger 桩和独立数据库上的真实 Trigger，从故障到恢复后不再返回降级头，移动横幅 TTL 结束后消失，均通过浏览器 E2E。仅真实移动设备和其他下游服务恢复等待环境验收 |

明确不做：前端自判 5xx 为降级、通用故障注入操作台、工单/通知平台和新的编排入口。

## 2026-11-29 本地收尾复验

- 前端在 `ae80f9df3` 基线上复跑 AI 会话和错误映射、用量、维护与降级等 14 个定向文件，76 项通过。后端 `5278a8155` 的 PostgreSQL 会话/审计、用量并发与 RLS、维护状态与过滤器共 22 项通过。用量证据覆盖测试库，生产账期与真实租户数据仍按原验收口径对账。
- 补上原子节点参数预设保存按钮的统一维护写入保护。修复前用例证明冻结状态仍能看到可点击保存，修复后覆盖冻结无提交、恢复后按原草稿提交。原子配置、维护拦截器及其他代表性写页面定向测试共 66 项通过，两轮测试覆盖有重叠。
- 真机软键盘、真实 provider 并发与限流/超时、受控试生产、生产用量对账、各角色全量写入口的实页复核继续保留。AI 写操作与人工审批仍按既有决策后置。

## AI 诊断 Harness 验收矩阵

2026-12-16 更新：`FE-AI-H01`–`FE-AI-H06` 已随 #477/#479/#480/#481/#484/#485 完成首期面板、OpenAPI 类型同步、CSRF POST 排序、只读路由白名单、全量 `FactAvailability` 映射、UI 信息架构打磨及本机全栈双租户/多角色真机联测（含临时开启 `ranking-enabled=true` 的真实模型排序试点验收）；`FE-AI-H07` 已随 #488 完成作业实例、工作流运行、死信任务与文件详情四入口全齐；`FE-AI-H08`–`FE-AI-H11` 已完成双仓契约（含 Flyway `V401` 强制租户 RLS 反馈表）、前端组件接入及本机真实 PostgreSQL + Console API + Chromium 全链路 E2E（`e2e/ai-live-diagnosis-h08-h11.spec.ts`）。交互与失败路径见[前端综合设计 §14.1](../engineering/ai-frontend-design-2026-12-12.md#141-诊断-harness-交互方案)。后端批次见[统一待办](https://github.com/pinpols/file-batch-system/blob/main/docs/plans/todo-master.md)。下表列前端验收责任，不重复计入原 FE-AI-REV 整改。

| 编号 | 优先级 / 状态 | 页面与交付内容 | 后端依赖 | 最小验收 |
|---|---|---|---|---|
| FE-AI-H01 | ✅ P0 已验收（#477/#479/#485 真机已验） | 作业实例详情独立运行诊断面板 | H01、REL-01 | 具备原业务权限、无 AI 使用权或 AI 关闭时仍能查询事实，零模型调用。无业务权限时无数据 |
| FE-AI-H02 | ✅ P0 已验收（#477/#480/#485 真机已验） | 分区显示已确认事实、规则发现和可选解释 | H02、H03 | 模型不得替换已确认原因、状态、计数或必看警告。无解释时不留空卡 |
| FE-AI-H03 | ✅ P0 已验收（#477/#480/#481/#485 真机已验） | 证据编号、采集时间、关联页面和缺失状态 | H02、REV-5 | 区分 0、未知、未采集、过期、查询失败，非法引用不可跳转，受限对象不暴露存在性 |
| FE-AI-H04 | ✅ P0 已验收（#477/#480/#484/#485 真机已验） | 独立加载、取消、手动重新分析与局部降级 | REL-01 至 03 | 模型挂起、429、超时、断流时原查询、统计、报表和下载可完成，不自动重试或重复出数 |
| FE-AI-H05 | ✅ P0 已验收（#477/#480/#481/#485 真机已验） | 切租户、切对象、撤权与缓存隔离 | SEC-01、02、06 至 08 | A 切 B 后迟到结果不回填，撤权后历史、链接、浏览器返回和缓存不重现旧内容 |
| FE-AI-H06 | ✅ P0 已验收（#481/#485 真机已验） | 诊断 SSE 与展示安全 | SEC-03 至 05、09、10 | 逐帧核查无未校验正文和敏感字段，错误、复制、分享、导出均无越权数据 |
| FE-AI-H07 | ✅ P1 已验收（桌面 4 入口 + 移动作业/工作流详情全齐） | 作业、工作流、死信与文件详情的场景入口 | H03、H05 | 桌面作业实例详情、工作流运行详情（`WorkflowRunDetail`）、死信详情（`DeadLettersTab`）、文件详情（`FileDetailDrawer`）及移动端 `MJobInstanceDetail` / `MWorkflowRunProgress` 均已接入只读诊断面板，不从聊天触发重跑或重放 |
| FE-AI-H08 | ✅ P1 本机全栈已验收（2026-12-16） | 配置差异与 dry-run 风险解读（`ConfigReleaseList.vue` 差异弹窗与详情抽屉） | H05、配置域（`GET/POST .../config-releases/{id}/diagnosis-harness`） | 展示原校验结果和版本，`versionKey` 变更作废旧诊断，解释失败不改变审批与发布判定；已通过真实 PostgreSQL + Console API + Chromium E2E（`e2e/ai-live-diagnosis-h08-h11.spec.ts`） |
| FE-AI-H09 | ✅ P1 本机全栈已验收（2026-12-16） | 运行日报与交接摘要（`OpsSummary.vue` 今日运行页签） | H05、报表域（`GET/POST .../daily-handover/diagnosis-harness`） | 原业务日口径、汇总、导出和交付不依赖解释，附注独立显示且不写入交付文件；已通过真实 PostgreSQL + Console API + Chromium E2E |
| FE-AI-H10 | ✅ P2 本机全栈已验收（2026-12-16） | 诊断反馈与有效性评价（`DiagnosisFeedbackBar.vue` 内嵌诊断面板底部） | H04、反馈契约（`V401` RLS + `POST .../diagnosis-harness/feedback`） | 仅提交受控评级与有限原因码枚举及脱敏 `snapshotRef`，零自由文本输入，失败不阻塞阅读；已通过真实 PostgreSQL V401 + Console API + Chromium E2E |
| FE-AI-H11 | ✅ P2 本机全栈已验收（2026-12-16） | 复用 AI 审计页查看单租户成本、质量与审计裁决（`AiGovernanceSummaryCard.vue`） | H04、SEC-11（`GET .../diagnosis-harness/summary`） | 仅展示当前租户授权聚合，显式标注本地费率估算而非实际账单，不展示提示正文、技能路由细节或其他租户数据；已通过真实 PostgreSQL + Console API + Chromium E2E |

**验收顺序**：H01–H06 先完成无模型基线和安全联测，再按场景开放 H07–H09。H10–H11 仅在反馈和统计口径获批后评估。每批记录双仓 SHA、角色与租户组合、桌面与移动用例、请求与事件证据、实际结果、未覆盖项及回退结果。模拟、真实后端和真实模型分开记录。

## 2026-12-12 AI 设计与实现审查待办（前端）

来源：[AI 助手前端设计（2026-12-12 基线）](../engineering/ai-frontend-design-2026-12-12.md) §14 与[AI 助手前后端设计与实现审查](../reports/2026-12-12-ai-design-review.md) 的 F1–F10。后端事项见配对 `docs/plans/todo-master.md` 的「2026-12-12：AI 设计审查待办」；本节只登记前端交付物，不重新定义后端契约。

| ID | 优先级 | 交付物 | 状态 | 依赖 / 验收 |
|---|---|---|---|---|
| **FE-AI-REV-1** | P1 | 处理未接入的 AI 历史/队列/引用模块：`AiDrawerHistoryPanel`、`useAiMessageQueue`、`useAiMessageActions`、`useAiSelectionQuote`、`AiSelectionQuotePopover` | ✅ 已完成（2026-12-12） | 已按报告 §3.2 删除上述 5 个未接入生产调用方的死代码模块及其 4 个孤立单测；`rg` 无残余引用，typecheck/lint/unit 通过 |
| **FE-AI-REV-2** | P1 | 对象引用能力分级：选择器明确标注仅 `WORKFLOW_RUN/JOB_INSTANCE/DEAD_LETTER` 支持服务端上下文与诊断，其余 8 类仅为文本/站内引用 | ✅ 已完成（2026-12-12） | 已在 `AiObjectReferencePicker.vue` 增加双语能力分级说明条与 Tab `data-capability`/`title` 标注，并补单测覆盖；若后端扩展能力再同步 |
| **FE-AI-REV-3** | P2 | AI 页面卡片单一注册表：收敛“路由 → pageType → 场景 → starter → 文案 key”，减少新增页面多处同步 | ✅ 已完成（2026-12-12） | 已在 `src/utils/aiPageContext.ts` 建立 `AI_PAGE_REGISTRY` 单一事实源并补充 `aiPageContext.test.ts` 一致性测试（路由唯一性、双语 `labelKey` 存在性、全场景覆盖） |
| **FE-AI-REV-4** | P2 | 拆分前端 AI 大文件：`AiAssistantLauncher`、`AiChat`、`useAiChatSession`、`AiComposer`、`AiObjectReferencePicker` 按桌面/移动/历史/队列/附件/分享拆成组件或 composable | 🟡 暂缓（按需顺手拆） | 2026-12-12 复核结论：不为硬行数指标做无需求纯重构，改为后续触碰对应功能时顺手拆分 |
| **FE-AI-REV-5** | P2 | 移动 AI 历史与分享入口：接入或删除 `AiDrawerHistoryPanel`，评估 `/m/ai` 只读分享页或 Sheet 分享动作 | ❌ 不做 | 2026-12-12 复核结论：`AiDrawerHistoryPanel` 已随 `FE-AI-REV-1` 删除；移动端定位为值班应急查看，不做重度历史/分享页 |
| **FE-AI-REV-6** | P2 | 历史会话诊断回放：后端持久化 `diagnosis/timeline/evidenceLinks/suggestedActions` 后，历史轮次优先渲染服务端结构，保留本地 REST 降级 | 🟡 暂缓 | 2026-12-12 复核结论：结构化诊断快照很快过期，明确契约为「仅运行时展示，历史会话以正文回答为主」，除非真实反馈再做 |
| **FE-AI-REV-7** | P3 | 消费服务端 AI 配置：页面 starter、技能关键词、拦截规则与分享 TTL 由后端配置/版本下发时，前端改为配置驱动并保留内置默认回退 | ❌ 不做 | 2026-12-12 复核结论：内部控制台内置助手不做 SaaS 级配置中台，保持代码内置与后端 `ConsoleAiProperties` 环境配置 |
| **FE-AI-REV-8** | P3 | 技能命中可观测展示：仅 AI 审计页展示 `skillId`/命中原因，不进入普通聊天正文 | ❌ 不做 | 2026-12-12 复核结论：仅 7 个静态内置技能，不改审计 API/UI；后端排障日志已够用 |

原有 FE-AI-1～FE-AI-4 的环境验收项继续有效；本表只补充 2026-12-12 静态审查新增的前端整改项。

## 2026-12-17 最近 15 次 PR（#480–#495）AI 相关复核待办

针对前端 `a7df04b8d^..c119e8b22`（`#480`–`#495`）合并代码的逐文件静态复核发现；配对后端 `#1589`–`#1605` 事项见 `file-batch-system/docs/plans/todo-master.md` 的「2026-12-17：最近 15 次 PR（#1589–#1605）代码复核待办」，非 AI 界面与配置包事项见[界面验收台账](./frontend-ui-acceptance-2026-11-02.md#2026-12-17-最近-15-次-pr480495界面与配置包复核待办)。

| ID | 类别 / 优先级 | 关联 PR 与代码位置 | 问题机制与影响 | 状态 / 验收条件 |
|---|---|---|---|---|
| **FE-PR15-AI-01** | 功能缺陷 · P1 | `#480`、`#485`、`#494`<br>`src/components/diagnosis/JobInstanceDiagnosisPanel.vue`（`canRequestRanking`、`fetchDiagnosisByTarget`、`rankDiagnosisByTarget`） | 1. `JOB_INSTANCE` 分支漏传 `tenantId`：`fetchDiagnosisByTarget` 与 `rankDiagnosisByTarget` 已接收 `capturedTenantId` 并在其余 5 类 `targetType` 透传 `{ tenantId }`，唯独默认 `JOB_INSTANCE` 分支仅传 `{ scenario }` 漏传 `tenantId`；当父组件显式传入 `:tenant-id` 且与 `readActiveTenantId()` 不一致或尚未写入本地存储时，请求会丢失或错用租户参数。<br>2. 排序按钮显隐与后端短路口径不一致：前端按总检查项 `orderedChecks.length > 1` 展示「AI 辅助排序」，而后端 `DefaultConsoleAiDiagnosisOrchestrator` 仅当**可选检查项** `countOptionalChecks > 1` 才调用模型；在常见的「≥1 项必看 + ≤1 项可选」场景点击排序按钮时，后端直接原样返回（`modelInvoked=false, degraded=false`），前端无任何状态变化或原因说明，表现为按钮点击无效。 | ✅ 已完成（2026-12-17）<br>1. `JobInstanceDiagnosisPanel.vue` 的 `JOB_INSTANCE` 分支已显式透传 `tenantId`。<br>2. `canRequestRanking` 已对齐后端仅统计可选检查项 `> 1`，并补齐单测。 |
| **FE-PR15-AI-02** | 功能缺陷 · P1 | `#494`<br>`src/composables/useAiSessionHandoff.ts`（`useAiPageSessionBridge.handleRouteChange`、`useAiFullPageHandoffReceiver`）、`src/views/system/AiChat.vue` | `AiChat` 受 `DefaultLayout` 的 `<KeepAlive>` 缓存：当用户曾打开 `/system/ai-chat` 查看会话 A 后离开，再通过分享/收藏链接或路由跳转进入 `/system/ai-chat?session=<会话B>`（非抽屉 `handoff`）时，`handleRouteChange` 会先从 `pageSessions` 恢复旧会话 A，紧接着 `onActivated` 执行 `syncSessionQuery(chat.sessionId.value)` 调用 `router.replace` 把 URL 中的 `?session=<会话B>` 反向覆盖回会话 A，且 `AiChat.vue` 未监听 `route.query.session` 变化，导致会话深链在二次进入或页内切换参数时失效。 | ✅ 已完成（2026-12-17）<br>`useAiPageSessionBridge` 与 `useAiFullPageHandoffReceiver` 已在进入/激活及 `route.query.session` 变更时清理旧快照并打开 URL 目标会话，禁止停用态或旧会话反向覆盖查询参数，并补齐 KeepAlive 与参数切换单测。 |
| **FE-PR15-AI-03** | 可用性与规范 · P2 | `#481`、`#485`、`#494`<br>`src/components/diagnosis/DiagnosisFeedbackBar.vue`、`src/components/diagnosis/JobInstanceDiagnosisPanel.vue`、`src/views/ops/OpsSummary.vue`、`src/views-mobile/MJobInstanceDetail.vue`、`src/views-mobile/MWorkflowRunProgress.vue` | 1. 写冻结与移动端无障碍：`DiagnosisFeedbackBar` 调用写接口 `POST .../diagnosis-harness/feedback` 未接入 `useWriteAvailability()`（`writesFrozen` 冻结态仍允许点击并落入失败态）；原因胶囊 `.diag-feedback__chip` 高度约 24px（嵌入 `MJobInstanceDetail` / `MWorkflowRunProgress` 时低于移动端触控热区要求）且缺少显式 `:focus-visible` 焦点环。<br>2. 降级原因码漏映射：`RANKING_DEGRADATION_REASON_KEYS` / `TOP_DEGRADATION_REASON_KEYS` 未覆盖后端门控与冲突码 `AI_ASSISTANT_DISABLED`、`AI_ASSISTANT_ACCESS_NOT_GRANTED`、`AI_MONTHLY_BUDGET_EXCEEDED`、`AI_BUDGET_UNAVAILABLE`、`ATTEMPT_CONFLICT_REFRESH_REQUIRED`，统一退化为笼统默认提示。<br>3. 时间格式与联动刷新：`JobInstanceDiagnosisPanel.formatTimestamp` 仅做字符串去 `T`/`Z` 原样显示 UTC 时间（在 UTC+8 下易被误认为滞后 8 小时或快照已过期）；`OpsSummary.vue` 顶栏刷新未向 `DAILY_REPORT` 诊断面板传 `:version-key` 联动重拉；移动端嵌入诊断面板时若 `check.targetRoute` 为桌面路径未做移动路由转换或过滤，会跳出 `/m/*` 壳层。 | ✅ 已完成（2026-12-17）<br>1. `DiagnosisFeedbackBar` 已接入 `writesFrozen` 禁用态，补齐 `:focus-visible` 焦点环与移动端舒适触控尺寸。<br>2. 已补齐 5 个后端降级/门控原因码中英文词条映射。<br>3. `formatTimestamp` 已复用 `fmtDatetime`，`OpsSummary` 刷新已联动 `versionKey`，移动端已做桌面路由映射/隐藏；相关单测与静态门禁均通过。 |

## 决策锁定

| 范围 | 状态 | 说明 |
|---|---|---|
| Spring AI 依赖升级 | 后端维护 | 早期 M3→GA 等待项已被当前后端 `pom.xml` 的 `spring-ai.version=2.0.1` 取代；后续由后端评估升级，不再以等待 GA 作为前端阻塞 |
| 外部 AI provider 契约接入 CI | ❌ 不做 | 需要外部 secrets；不在前端仓库伪造 provider 验证 |
| AI 上线判定/受控试生产 | 🟡 暂缓 | 等后端质量、成本和权限证据 |
| Phase 3 AI 直接写操作/HITL | 🟡 后置 | 继续链接到现有审批和运维页面，不新增 AI 写入口 |
| 使用率 Kafka/ClickHouse/通用行为分析 | ❌ 不做 | 第一版采用后端 PostgreSQL 日聚合，避免越界和重复建设 |
| AI 数据库配置中台 / 技能审计 UI / 移动端完整历史分享（2026-12-12 复核） | ❌ 不做 | AI 助手定位为内部控制台内置只读排障副驾驶，不建配置表/管理 API/移动重度历史页；保持代码内置 + `ConsoleAiProperties` 环境配置 |

## 前端验收门槛

实现阶段至少执行：

```text
npm run typecheck
npm run lint
npm run check:i18n
npm run check:docs
npm run test:unit
npm run gen:api:check
```

涉及真实后端契约时，再执行前端验收脚本和配对后端联测；mock 通过不能替代租户隔离、权限和业务终态验证。2026-10-01 在隔离前后端端口重跑 `usage-ai-degradation.spec.ts` 通过；同日以 `E2E_AI_LIVE=1` 完成外部 DeepSeek provider 会话创建、刷新恢复和删除，以 `E2E_AI_PROVIDER_TIMEOUT=1` 完成本地无响应模型桩的失败终态、草稿保留与刷新恢复。真实 provider 自身的超时/限流及 CI secrets 接入仍按上表单列验收。

真实 AI 过期会话浏览器回归为显式 opt-in：`E2E_AI_EXPIRY=1`，连接本机启用会话持久化且关闭 bypass 的 Console API；需提供 `E2E_AI_USERNAME`、`E2E_AI_PASSWORD`、`BATCH_PLATFORM_DB_USERNAME`、`BATCH_PLATFORM_DB_PASSWORD`，可用 `E2E_AI_DB_HOST/PORT/NAME` 与 `PSQL_BIN` 指向本机 PostgreSQL。测试仅允许 loopback 数据库，数据在用例结束时清理；默认 E2E 套件跳过它。

同样环境下，`E2E_AI_ISOLATION=1` 运行 `ai-live-isolation.spec.ts`，验证同租户非本人和跨租户会话的列表、历史、续写隔离，以及两条真实持久化会话的切换与删除期间历史响应乱序。隔离用例使用本机 PostgreSQL 临时记录并按租户清理；乱序用例通过真实聊天与删除接口维护会话，只在浏览器网络层延迟旧响应。默认 E2E 套件跳过它。

移动端真实降级浏览器回归为显式 opt-in：`E2E_REAL_DEGRADATION=1`，连接本机 Console API 且 Trigger 下游不可用；提供 `E2E_DEGRADATION_USERNAME/PASSWORD`。用例先要求后端 `/scheduler/status` 返回 `X-Degraded-Source: trigger`，再断言移动端页面自动探测并显示横幅；默认 E2E 套件跳过它。

受控下游恢复回归为显式 opt-in：`E2E_DEGRADATION_RECOVERY=1`。隔离 Console API 的 `BATCH_TRIGGER_BASE_URL` 指向尚未启动的本机桩端口；用例确认首次降级后启动桩，验证恢复响应无降级头及移动横幅在 TTL 后消失。它不启动真实 Trigger，不替代调度器恢复验收。

`FE-AI-H08`–`FE-AI-H11` 实端全链路回归为显式 opt-in：`E2E_AI_HARNESS_LIVE=1` 运行 `e2e/ai-live-diagnosis-h08-h11.spec.ts`（配合 `E2E_PG_CONTAINER` 清理测试数据），验证真实 PostgreSQL（含 V401 RLS）与 Console API 下的运行日报交接诊断、受控枚举反馈落库、配置发布差异/Dry-run 诊断及 AI 审计单租户治理汇总。

并发多会话与 429 限流恢复回归为显式 opt-in：`E2E_AI_CONCURRENCY_RATELIMIT=1` 运行 `e2e/ai-live-concurrency-and-ratelimit.spec.ts`（连接指向回环受控 OpenAI 兼容模型桩 `E2E_AI_MODEL_STUB_PORT` 的隔离 Console API），验证双会话并发后台流零串台、刷新落库恢复及上游 429 限流失败后的草稿保留与同会话恢复。该回归验证的是本机受控模型桩路径，不替代真实外部 Provider 线上主动限流验收。

### FE-AI-2 真机软键盘人工复核清单

以下项目无法由桌面 Chromium 390px 模拟替代，请在真机（iOS Safari + Android Chrome）完成勾选并记录设备型号与系统版本：

1. 在 `/m/ops/summary` 点击 AI 助手入口展开底部 Sheet，点击输入框唤起系统软键盘后，输入框与发送按钮完整位于键盘上方，不被遮挡或顶出可视区。
2. 使用中文拼音/五笔输入法组合态输入（IME composing）按回车确认候选词时不误触发送；仅非组合态点击发送或确认提交才发请求。
3. 软键盘展开状态下滚动历史回答区域顺滑无卡死；收起键盘后页面底部无空白残留或视口错位。
4. 关闭 AI Sheet 后焦点返回原触发按钮，原移动页面可正常点击返回/切换底部导航（无残留 `inert` 或遮罩拦截）。

真实 Trigger 恢复回归为显式 opt-in：`E2E_REAL_TRIGGER_RECOVERY=1`。隔离 Console API 的 `BATCH_TRIGGER_BASE_URL` 指向空闲的本机 Trigger 端口，前端 dev proxy 指向该 API；用例在本机 PostgreSQL 新建随机独立数据库，启动已构建的真实 Trigger JAR，验证调度状态由降级转为 `STARTED`、恢复响应无降级头及移动横幅 TTL 后消失。用例退出时停止 Trigger 并删除独立数据库；不触碰现有业务库，不验证已有作业恢复。运行命令见[测试指南](../testing/README.md)。

使用率真实 SQL 对账为显式 opt-in：`E2E_USAGE_DB_RECONCILIATION=1`，连接本机 Console API 和 PostgreSQL，提供 `E2E_USAGE_USERNAME/PASSWORD` 与 `BATCH_PLATFORM_DB_USERNAME/PASSWORD`。用例只读查询 `ta` 的日聚合记录，要求测试窗口内至少有一条记录；数据库仅允许 loopback，默认 E2E 套件跳过它。
