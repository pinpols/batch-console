# Console AI 助手前端设计（2026-12-12 基线）

> [ADR-045 实施边界](https://github.com/pinpols/file-batch-system/blob/main/docs/architecture/adr/ADR-045-console-ai-ops-assistant.md#诊断实施边界)限定新增诊断首期只做单实例失败与未推进事实卡。排序默认关闭，仅允许重排可选检查项。工作流等场景须另行决策。现有聊天保留原契约，诊断不新增工具、附件、历史或分享入口。
>
> 跨端设计见[后端 AI 设计导航](https://github.com/pinpols/file-batch-system/blob/main/docs/plans/ai-integration-plan-2026-07-10.md#console-ai-设计导航)与[按需检索与 Token 预算](https://github.com/pinpols/file-batch-system/blob/main/docs/plans/ai-assistant-contextual-experience-and-cost-governance-2026-09-29.md#按需检索与-token-预算)。浏览器只提交允许的页面上下文，服务端决定检索和调用预算。拟议分场景限额不改变当前前端契约。参见[设计审查](../reports/2026-12-12-ai-design-review.md)与[验收台账](../backlog/ai-and-usage-statistics-todo-2026-09-29.md)。

> 文档职责：当前 AI 助手前端综合设计与实现边界。基线 `batch-console` `9f7651236`（2026-12-12，`main`），对应后端 `file-batch-system` AI 会话、分享与技能路由契约。
>
> 与既有文档的关系：本文汇总信息架构、状态、流式、上下文、分享、权限与缺口；[AI 助手实现记录与验收边界](ai-assistant-frontend.md)继续保存历史阶段与验收证据，[AI 对话流式交互](ai-chat-streaming.md)保存 SSE/附件细节，[AI 图片对话](ai-image-conversation.md)保存图片能力边界。实现变化时先更新对应专题，再同步本文基线。

## 1. 目标与边界

**目标**：让有权限的用户在任意 Console 页面就地询问批量调度问题，得到“卡在哪里、依据是什么、下一步去哪查”的可验证回答，并能从回答回到受控业务页面。

**角色**：受 `AI_ASSISTANT_USE` 能力控制的登录用户；能力同时受后端 AI 开关、用户名/角色白名单、月度预算与限流约束。

**前端负责**：入口显隐、页面上下文白名单、会话交互、流式呈现、错误提示、分享/导出、可访问性与降级。

**前端不负责**：

- 领域授权、租户隔离、模型调用、预算结算、拒答判定与数据读取权限；
- 抓取 DOM、表单、日志全文或任意 store 状态发送给模型；
- 在 `localStorage` 持久化会话正文；仅内存保留草稿与协同状态；
- 以隐藏入口、前端 `tenantId` 或权限字段替代后端授权。

## 2. 信息架构与入口

| 场景 | 入口 | 行为 |
|---|---|---|
| 桌面全局 | `DefaultLayout` 挂载 `AiAssistantLauncher` | 右侧抽屉；可切换“询问系统问题 / 当前页面”；支持页面引用、对象 `@` 选择、会话内切换 |
| 页面内排错 | `AiTroubleshootButton`、`DataState` 错误态、告警/Outbox/死信/运行列表等 | 带页面对象、预填问题或来源路径打开抽屉；无权限/限额时整体隐藏 |
| 完整会话 | `/system/ai-chat` | 历史会话列表（按今天/昨天/近 7 天/更早或按页面分组）、搜索、排序、归档分组、额度环、分享入口、Markdown/代码导出与 AI 审计跳转 |
| 分享只读页 | `/system/ai-chat/shared/:shareToken` | 当前租户内只读快照；复制链接、导出 Markdown、返回 AI 页 |
| AI 审计 | `/observability/audit?tab=ai` | 复用审计中心；`/system/ai-chat?tab=audits` 旧链接自动归位 |
| 移动全局 | `MobileAppBar` 挂载 `AiAssistantLauncher mobile` | 底部/全屏 Sheet；卡片叠放入口、新会话、返回上一会话；无桌面完整页与分享 UI |

移动端当前**没有**独立 AI 完整页、历史会话列表或分享入口；移动只保留抽屉会话与“上一会话”恢复。这是当前有意收敛，不是接口缺失。

## 3. 模块分层

| 层 | 主要文件 | 职责 |
|---|---|---|
| 全局入口/抽屉 | `AiAssistantLauncher.vue`、`AiChatContextBanner.vue` | 打开/关闭、全屏切换、页面上下文捕获、完整页交接、移动 Sheet、返回来源页 |
| 完整页 | `views/system/AiChat.vue`、`AiSharedConversation.vue` | 历史、会话切换、分享、额度、审计、诊断卡、只读分享页 |
| 消息与输入 | `AiComposer.vue`、`AiMessageContent.vue`、`AiStreamSteps.vue`、`AiSourceReferences.vue`、`AiMermaidBlock.vue`、`AiDiffBlock.vue`、`AiFollowUpSuggestions.vue`、`AiWelcomeStarters.vue` | 输入/附件、Markdown 安全渲染、流式步骤、来源、代码高亮、Diff/Mermaid、指引卡 |
| 会话状态 | `composables/useAiChatSession.ts`、`sharedAiChatSession` | 单会话状态机、后台流、草稿/队列、图片/文本附件、租户代次守卫、错误映射 |
| 页面协同 | `stores/aiAssistant.ts` | 纯内存的当前引用、完整页交接、可用性/额度/限流、桌面移动路由解析 |
| 诊断 | `useAiLinkedDiagnosis.ts`、`useAiWorkflowDiagnosis.ts`、`useAiJobDiagnosis.ts`、`useAiOpsCapacityDiagnosis.ts` | 按引用对象加载 REST 实态快照，产出零幻觉诊断卡与下一步 |
| API | `api/ai.ts`、`api/aiStream.ts` | 会话/分享/附件/知识库/成本；SSE 流与取消；全部走 `api/client` 或显式 fetch SSE |
| 呈现工具 | `utils/aiPageContext.ts`、`aiStarterStrategy.ts`、`aiMessagePresentation.ts`、`aiMarkdown.ts`、`aiCodeHighlight.ts`、`aiExport.ts` | 上下文白名单、引导排序、实体直链、Markdown/导出 |

组件不直接拼 HTTP 请求；除 SSE 必须使用 `fetch` 外，统一走 `api/client.ts`。契约类型来自 `src/types/api.generated.ts`。

### 3.1 关键组件契约

| 组件 | 输入 | 输出/事件 | 说明 |
|---|---|---|---|
| `AiComposer` | `chat`（`useAiChatSession`）、`compact/mobile/disabled`、`canMention/allowAttachment`、`reference/referenceRoute` | `send`、`queue`、`steer-queued`、`edit-queued`、`mention-trigger`、`clear-reference`、`open-reference` | 输入、图片/文本附件、引用胶囊、排队与停止；不直接发请求 |
| `AiMessageContent` | `content`、`role`、`streaming`、`showCopyButton`、`mobile`、`hasLiveSteps` | `navigate(to)` | 安全 Markdown/代码/Mermaid/Diff 分段渲染与复制；实体直链交给父级路由 |
| `AiServerDiagnosisCard` | `diagnosis`（服务端结构化摘要）、`mobile` | `navigate(to)`、`prompt(text)` | 根因、事实、证据、时间线、下一步与 Mermaid；运行时优先 |
| `AiShareDialog` | `modelValue`、`conversationId` | `update:modelValue`、`copy-personal-link` | 1/7/30 天分享创建、列表、复制、撤销；所有者限定由后端保证 |
| `AiAssistantLauncher` | `mobile?: boolean` | 无（内部路由/store） | 全局入口、桌面抽屉/移动 Sheet、上下文捕获、完整页交接、后台流竞态 |

### 3.2 典型链路

- **页面提问**：页面按钮写入 `activeReference` → Launcher 捕获 `pageType/objectId/预填 prompt` → Composer 发送 → SSE `status/delta/completed` → `AiServerDiagnosisCard`/Markdown/来源 → 实体直链回跳。
- **抽屉到完整页**：`handoffToFullPage` 保存 sessionId、草稿、引用、来源路径 → `/system/ai-chat` 消费一次；活跃流可保持不中断。
- **分享**：完整页分享按钮 → `AiShareDialog` 创建/列出/撤销 → 复制 `/system/ai-chat/shared/{token}` → 其他同租户用户只读打开。


## 4. 会话状态模型

- 每个视图持有 `prompt`、`sending`、`sessionId`、`messages`、`attachment/images`、`queuedPrompts`（最多 5 条）与 `sendError`。
- `drafts: Map<sessionId|pendingKey, ...>` 保存每个会话的未发送草稿、附件、图片和排队问题；切换会话恢复草稿，发送成功才删除。
- 后台流按 `sessionId` 注册：切换会话不中断旧流，完成后以未读状态提示；回到该会话再合并消息。
- `generation`、`tenantId`、`tenant.revision` 共同判断迟到响应；切租户或切回原租户都会丢弃旧流/旧历史响应。
- 发送前先校验附件就绪、文本/附件长度；成功后清空编辑器并保留“下一轮草稿”，失败保留原问题供重试。
- 停止只在后端取消成功后确认；404 视为已结束，其他失败仍提示。
- 抽屉 → 完整页通过 `pendingHandoff` 传递 `sessionId`、草稿、引用对象、来源页；活跃流可 `preserveLiveStream` 跳过重置，避免重复拉取或中断生成。

### 4.1 状态迁移与并发守卫

| 当前 | 事件 | 下一状态 | 关键动作 |
|---|---|---|---|
| 空闲 | 用户发送且附件全部 `ready` | 发送中 | 追加用户消息与占位助手消息；清空输入并记住草稿；注册后台流 |
| 发送中 | `started` | 生成中 | 记录 `requestId` 供取消；锁定重复发送 |
| 生成中 | `status` | 生成中 | 追加 `traceSteps`，首字前显示步骤轨与骨架 |
| 生成中 | `delta` | 生成中 | 增量进入文本，`requestAnimationFrame` 合并刷新 |
| 生成中 | `completed` | 完成 | 写入权威回答/来源/模型/服务端诊断；未在当前会话时标未读 |
| 生成中 | `failed` / 断流 / 超时 | 失败 | 保留问题与附件；设置错误键；不伪造成功 |
| 生成中 | 用户停止且后端取消成功 | 已停止 | 关闭流；保留已生成文本；失败取消仍报错 |
| 任意 | 切租户/登出 | 重置 | 递增 generation，清空会话与草稿；迟到响应丢弃 |
| 发送中 | 切会话 | 后台流 | `detachActiveStream` 将流移入 `backgroundStreams`，切回时按唯一 key 合并 |
| 失败/断流 | `clientTurnId` 对账 | 完成或可重试 | `reconcileTurn` 先查权威轮次，避免同一轮重复调用模型 |

- `pendingTurnId` 非空时禁止再次发送，直到对账结束或新会话建立；排队问题只在当前轮完成后按顺序取出，最多 5 条。
- 有未保存草稿时切租户会请求确认；租户守卫读取 `prompt/attachment/images/sending/pendingTurnId/sessionId/draftRevision`，避免静默丢弃。
- `contextRevision` 随每次发送/上下文更新递增，供诊断卡与消息列表判断是否需要重算。


## 5. 流式协议与错误映射

`POST /api/console/ai/chat/stream`（`fetch` + `eventsource-parser`，带 Cookie/CSRF/租户/幂等键/语言）：

| 事件 | 前端处理 |
|---|---|
| `started` | 记录 `requestId`，用于取消与状态协调 |
| `status` | `{ phase, step, targetType?, targetId? }` 进入 `AiStreamSteps` 时间线；首字前展示活动步骤与骨架 |
| `delta` | 增量纯文本，合并刷新；未闭合 Markdown/Mermaid/Diff 围栏按代码块处理 |
| `completed` | 权威 `AiChatResponse`；只有此事件计为成功，切换为安全 Markdown 渲染 |
| `failed` | 抛错并保留问题；断流、协议错误、超时同样不伪造成功 |

取消：`POST /api/console/ai/chat/stream/{requestId}/cancel`。错误分类覆盖限流（429/`RATE_LIMITED`）、越权（403/`FORBIDDEN`）、会话过期（404）、服务不可用（503）、超时与通用失败，分别映射 i18n 文案。图片上传与发送分别有独立错误键。

### 5.1 阶段事件

| phase | step 示例 | 前端呈现 |
|---|---|---|
| `CONNECTING` | `connecting` | 本地占位“正在思考并分析问题…”；不计入已完成核对步骤 |
| `CONTEXT_RESOLVE` | `resolveObjectContext` | “正在核对 {工作流运行/作业实例/死信任务} #{id} 实时快照…” |
| `TOOL_CALL` | `getWorkflowRunProgress`、`getJobInstance`、`getJobExecutionLogs`、`listRecentFailedJobInstances`、`getClusterDiagnostics`、`diagnoseJobInstance`、`getOpenAlerts`、`getRecentAlerts`、`searchByTraceId`、`getBatchDayAndQueueSnapshot` | 按步骤字典生成中文/英文核对项；未知步骤回退原始 `step` |
| `MODEL_GENERATING` | `generatingAnswer` | “已汇总上下文，正在整理回答…” |

`AiStreamSteps` 在首字前展示活动步骤+骨架，正文生成后折叠为“已核对 N 步 · 生成中/完成/终止/失败”的状态胶囊；移动端默认收起，桌面可展开时间线。

### 5.2 错误映射

| HTTP/错误码 | 前端文案键 |
|---|---|
| 429 / `RATE_LIMITED` | `aiChat.sendRateLimited` |
| 403 / `FORBIDDEN` | `aiChat.sendForbidden` |
| 404 / `NOT_FOUND` | `aiChat.sendSessionExpired` |
| 503 / `SERVICE_UNAVAILABLE` / `STREAM_FAILED` | `aiChat.sendUnavailable` |
| `ECONNABORTED` / `ETIMEDOUT` / 504 | `aiChat.sendTimeout` |
| 其他 | `aiChat.sendError` |

图片上传单独映射：403 → `imageUploadForbidden`，429 → `imageUploadRateLimited`，400/`INVALID_ARGUMENT` → `imageInvalid`，503 → `imageUploadUnavailable`，其他 → `imageUploadFailed`。

### 5.3 取消、幂等与对账

- 每次发送生成新的 `Idempotency-Key`；不能假设同一 key 重试会重放结果。响应丢失后使用 `clientTurnId` 调 `GET /api/console/ai/turns/by-client-id/{id}` 获取权威轮次状态。
- 取消接口按 `requestId` 限定当前操作者；404 视为已结束，其他非 2xx 视为取消失败并保留错误提示。
- `eventsource-parser` 缓冲上限 64 KiB，超限/协议异常终止流；收到 `completed` 之前不能把增量文本当作最终答案。


## 6. 上下文、诊断与引导

**页面上下文 v1** 只发送 `pageType` 与后端白名单支持的对象类型/ID（当前服务端上下文支持 `WORKFLOW_RUN`、`JOB_INSTANCE`、`DEAD_LETTER`）。本地引用类型还包含告警、文件、Outbox、作业定义、审批、Worker、队列、文件模板，用于站内直链和诊断定位，不默认发送给模型。

**零幻觉诊断**（当前页面模式）：

- 工作流运行：`getWorkflowExecutionProgress` + 作业/日历依赖等待 → 故障卡、时间线、L2 核对表、证据链接、阻塞路径 Mermaid（桌面默认展开、移动可折叠）。
- 作业实例：实例详情 + 分区 → 预计/实际耗时、失败分片、重试、队列排队、Trace/死信入口。
- 今日运行：OpsSummary + 7 日看板 + 调度快照 + 近期运行 → 容量水位、趋势、失败/等待实例选择器，点选后下钻为工作流诊断。

**三层引导**：

- L1 开口前：按页面（工作流运行、作业实例、今日运行、文件/导入、定义、Trace）给场景问法；移动端拇指区 3 项。
- L2 证据不足：宽泛“日批没跑完/卡住”按文件未到、上游依赖、队列、结果未确认展开追问。
- L3 已有证据：由诊断上下文驱动，按根因给业务直达或针对性追问；移动端 2–3 项。

`aiStarterStrategy` 还结合 `OpsSummary`、系统组件健康、降级源和维护状态，按 P0/P1/P2 排序欢迎卡。

### 6.1 服务端结构化诊断

`AiChatResponse.diagnosis` 为运行时权威可选项，字段包括：`category`、`objectType`、`objectId`、`bizDate`、`status`、`blockedNodes[]`、`impactedCount`、`confirmedReason`、`collectedAt`、`evidences[]`（`kind/targetId/label/collectedAt`）、`suggestedActions[]`。前端由 `AiServerDiagnosisCard` 渲染根因、事实、时间线/证据、直达动作与 Mermaid；当前运行时消息与抽屉均优先展示该卡。

历史轮次 `ConsoleAiTurnView` 不包含 `diagnosis`；重新打开历史会话只恢复文本、来源与模型，不回放结构化诊断卡。页面上下文引用的“当前对象”另由 `useAiLinkedDiagnosis` 通过已授权 REST 快照生成，供抽屉/完整页顶部卡片使用，不写入会话历史。

### 6.2 引用对象矩阵

| objectType | 服务端上下文 | 本地诊断卡 | 桌面路由 | 移动路由 |
|---|---|---|---|---|
| `WORKFLOW_RUN` | 支持 | 工作流运行 | `/monitor/workflow-runs/:id` | `/m/workflow/run/:id` |
| `JOB_INSTANCE` | 支持 | 作业实例 | `/monitor/job-instances/:id` | `/m/jobs/:id` |
| `DEAD_LETTER` | 支持 | 无独立卡 | `/observability/queries?tab=deadLetters&deadLetterId=…` | `/m/outbox` |
| `ALERT` | 不发送 | 无 | `/observability/alerts?status=OPEN` | `/m/alerts` |
| `FILE` | 不发送 | 无 | `/files/list` | `/m/files` |
| `OUTBOX` | 不发送 | 无 | `/observability/outbox` | `/m/outbox` |
| `JOB_DEFINITION` | 不发送 | 无 | `/jobs/definitions/:id` | `/m/jobs` |
| `APPROVAL` | 不发送 | 无 | `/approvals` | `/m/approvals` |
| `WORKER` | 不发送 | 无 | `/workers/management` | `/m/workers` |
| `QUEUE` | 不发送 | 无 | `/governance/queues` | `/m/workers` |
| `FILE_TEMPLATE` | 不发送 | 无 | `/files/templates` | `/m/files` |

`TRACE` 不属引用对象，但作为诊断证据/动作目标由 `resolveAiDiagnosisTargetRoute` 映射到 `/observability/trace?traceId=…` 或 `/m/logs?traceId=…`。

### 6.3 欢迎卡排序信号

`buildLiveStarterStrategy` 读取 `OpsSummary`、系统组件 `OUTAGE/DEGRADED`、降级源与维护状态，按 P0（组件中断、失败作业、严重告警）、P1（SLA、执行器离线、Outbox 积压、降级、待审批）、P2（平稳巡检）生成卡片；每张卡包含标题、描述、标签与预填 prompt，移动端以物理叠放卡片呈现。


## 7. 分享与导出

- 仅会话所有者可创建分享；有效期 1/7/30 天（默认 7），只暴露创建时已有轮次的快照（`maxTurnNo` 上限由后端固定，避免后续轮次泄露）。
- 分享页只读，展示提问/回答/来源/模型与过期时间；支持复制链接、导出 Markdown、返回 AI 页；不存在/过期/越权显示明确空态。
- 会话页可列出现有分享并撤销；不提供他人会话分享。
- 回答/整段对话可导出 Markdown（浏览器本地生成，不二次上传），代码块沿用独立复制；分享页与完整页共用 `AiMessageContent` 安全渲染。

### 7.1 分享契约与页面行为

- 创建：`POST /api/console/ai/conversations/{id}/shares`，请求 `{ expireDays }`，前端固定 1/7/30 三档，默认 7；返回 `shareToken/conversationId/title/sharedBy/maxTurnNo/createdAt/expiresAt`。
- 列表：`GET .../shares` 返回当前所有者活跃分享；撤销：`DELETE .../shares/{shareToken}`，成功后从列表移除并停止展示旧链接。
- 读取：`GET /api/console/ai/shares/{shareToken}` 返回只读快照 `{ shareToken, tenantId, title, sharedBy, createdAt, expiresAt, turns[] }`；每条 turn 含 `turnNo/prompt/response/status/promptDecision/modelName/createdAt/completedAt`。
- 分享页不提供继续对话、删除、附件下载或审计操作；过期、撤销、跨租户或不存在统一进入“不可用”空态，不泄露创建者其他会话。
- 导出：单条回答导出 `buildAnswerMarkdown`（问题标题、导出时间、模型、回答、来源列表）；整段对话导出 `buildConversationMarkdown`；均在浏览器生成 Blob，不重新上传。


## 8. 技能路由与知识库

- 后端 `ConsoleAiSkillRouter` 常驻注入核心作答/绘图规范，并按关键词、页面路径、Prompt 分类最多注入 2 个专项 Skill（平台使用、Trace 排障、批次日/队列、作业失败重跑、容量告警、配置草稿等）。
- 前端**不做技能选择**，也不展示内部 Skill 名称；用户仍以自然语言或场景引导提问，技能选择结果只影响服务端回答质量。
- 知识文档通过 `GET /api/console/ai/knowledge/{source}` 读取白名单 Markdown；来源组件只展示名称/安全内容，不暴露检索片段或相似度。

### 8.1 技能清单与选择口径

| Skill | 资源 | 典型触发 |
|---|---|---|
| 核心作答/绘图协议 | `00-core-response-protocol.md` | 常驻：结构化版式、Mermaid 安全语法、站内直链映射 |
| 平台使用指南 | `skill-platform-usage-guide.md` | 怎么配置/新建/接入/编排、设计器、触发器、工作日历、配置包 |
| Trace 排障 | `skill-trace-triage.md` | traceId、链路、文件未到、结果未确认、回报、阶段定位 |
| 批次日/队列 | `skill-batch-window-queue.md` | 批次日、窗口、日历、跨日、队列、并发、等待、卡住、日批没跑完 |
| 作业失败重跑 | `skill-job-failure-rerun.md` | 失败、报错、错误码、异常、日志、分片、重跑 |
| 容量/告警 | `skill-alert-capacity.md` | Worker、容量、积压、告警、饱和、SLA |
| 配置草稿 | `skill-dq-config-draft.md` | 数据质量、配置草稿、校验规则建议 |

路由器按关键词、页面路径与 `PromptCategory` 打分，最多注入 2 个专项 Skill；未命中时仅用核心协议。前端不显示 Skill 命中结果，避免把内部提示词结构暴露给用户；若后续需要审计，可在 AI 审计页展示 `skillId`，而非聊天正文。


## 9. 权限、可用性与降级

- 入口显隐：`auth.hasCapability('AI_ASSISTANT_USE')` + 当前租户；API 仍做最终授权。
- `aiAssistant` store 的可用性：`available | disabled | quota_exhausted | rate_limited`；成本汇总失败时静默探测，403/503/`AI_DISABLED` 隐藏，429 冷却 60 秒后恢复。
- 月度预算按 `estimatedCostUsd + reservedCostUsd >= monthlyBudgetUsd` 判定耗尽；前端只展示百分比/次数，不宣称权威账单。
- `writesFrozen` 维护只读期间禁用发送、附件上传、删除会话及站内隐式写操作；不通过“点击后才报错”暴露不可用能力。
- 无权限/不可用时页面内所有 AI 排查按钮同步隐藏；路由守卫与后端 API 仍是最终边界。

### 9.1 可用性状态

| 状态 | 触发 | 恢复 |
|---|---|---|
| `available` | 默认；成本探测成功且额度未耗尽 | 持续 |
| `disabled` | 403/503、`FORBIDDEN`/`SERVICE_UNAVAILABLE`/`AI_DISABLED` | 下次能力探测成功后 |
| `quota_exhausted` | `estimatedCostUsd + reservedCostUsd >= monthlyBudgetUsd` | 成本汇总低于预算后 |
| `rate_limited` | 429/`RATE_LIMITED` | 60 秒冷却后自动回到 `available` |

状态变化会同步影响 `permission` store 的 AI 菜单可见性：不可用时隐藏入口/排查按钮，但不拦截已打开页面的历史读取（是否可读仍以后端返回为准）。


## 10. 渲染安全与可访问性

- Markdown 只走安全渲染；禁止原始 HTML/远程图片；Mermaid 使用 strict 模式 + DOMPurify 单一 SVG 边界，异常降级源码。
- Diff、Mermaid、代码块、表格长内容可横向滚动；代码高亮与复制不改变原文。
- 流式 `aria-live` 只在阶段/完成时播报，不按 token 触发；停止/完成/失败状态可读。
- 桌面抽屉支持键盘打开/关闭、焦点进入与关闭后恢复；移动 Sheet 支持把手/全屏切换、安全区滚动与软键盘适配。
- 消息内联实体（运行、实例、死信、Trace、白名单站内链接）转为 SPA 直链，移动自动映射 `/m/*`；不把外部链接或代码块自动改写。

## 11. 数据与隐私

- 会话正文、草稿、引用对象只存内存；切租户/登出/手动清除立即重置。
- 分享后仅由后端保存固定轮次快照；分享 token 与过期时间由后端校验，前端不缓存跨租户。
- 文本附件在本地读取 UTF-8（单文件 ≤ 8 KiB，合并 prompt ≤ 4000 字符）；图片经独立上传、附件 ID 与能力开关，不在前端持久化。
- 导出完全在浏览器内完成，不上传正文；前端日志与遥测不记录用户输入/回答原文。

### 11.1 性能与请求节流

- `delta` 以 `requestAnimationFrame` 合并写入，减少每 token 触发 Vue 更新；组件在未闭合围栏期间按代码块渲染，闭合后升级 Markdown。
- SSE 解析缓冲上限 64 KiB；取消/失败/完成均释放 reader 与 AbortController；后台流按 sessionId 去重。
- Mermaid 通过 `loadMermaid` 动态加载，仅对包含 mermaid 的内容触发；Markdown 与轻量零依赖代码高亮在消息组件内同步处理，纯文本/解析失败仍可读。
- 文本附件 ≤ 8 KiB、单文件；图片数量/字节/总大小由 `/capabilities` 下发，不在前端硬编码；上传按 `clientAttachmentId` 幂等对账。
- 会话历史使用后端游标/分页与前端分组；AI 对话页不拉取全量历史，切换会话仅加载该会话轮次。


## 12. 契约清单（前端消费）

| 契约 | 用途 |
|---|---|
| `POST /api/console/ai/chat/stream` / `.../{requestId}/cancel` | SSE 对话与取消 |
| `GET /api/console/ai/capabilities` | 图片输入/上限能力 |
| `POST /api/console/ai/attachments`、`by-client-id`、`{id}/content`、`DELETE` | 图片上传/对账/读取/删除 |
| `GET /api/console/ai/conversations`、`.../page`、`.../{id}/turns` | 会话、分页历史 |
| `GET /api/console/ai/turns/by-client-id/{id}` | 断流/丢响应后的权威轮次对账 |
| `GET /api/console/ai/knowledge/{source}` | 白名单知识文档 |
| `POST/GET /api/console/ai/conversations/{id}/shares`、`DELETE .../{shareToken}`、`GET /api/console/ai/shares/{shareToken}` | 分享创建/列表/撤销/只读快照 |
| `GET /api/console/ai/cost-summary` | 额度与预算 |

所有类型由后端 OpenAPI 生成；变更顺序为后端 Controller/DTO/OpenAPI → `npm run gen:api` → 前端调用与测试，禁止手改生成类型。

### 12.1 关键字段

- `AiChatRequest`：`tenantId?`、`sessionId?`、`contextVersion: 'v1'`、`prompt`、`clientTurnId?`（带图片必填）、`attachmentIds?`、`context?: { pageType?, objectType?, objectId? }`。
- `AiChatResponse`：`requestId`、`traceId`、`sessionId`、`promptCategory`、`promptDecision`（`APPROVED/REJECTED_SCOPE/REJECTED_AUTH/REJECTED_DISABLED/REJECTED_SAFETY/FAILED`）、`modelName`、`answer`、`refusalReason`、`sources[]`、可选 `diagnosis`。
- `ConsoleAiTurnView`：`turnNo`、`clientTurnId`、`prompt`、`response`、`status`（`IN_PROGRESS/COMPLETE/FAILED/REJECTED`）、`promptDecision`、`modelName`、token/费用、时间与附件摘要。
- `ConsoleAiCapabilities`：`imageInput`、`maxImages`、`maxImageBytes`、`maxTotalBytes`；前端不写死这些上限。
- 会话分页：`ConsoleAiConversationPageResponse` 的 cursor 模式 `total/pageNo` 固定为 0，前端以 `nextCursor/hasMore` 判断翻页。


## 13. 测试与验收边界

| 层级 | 代表文件 | 覆盖 |
|---|---|---|
| SSE/API | `src/api/aiStream.test.ts`、`src/api/ai.test.ts` | 事件解析、取消、错误、会话/分享/附件请求 |
| 会话状态 | `src/composables/useAiChatSession.test.ts`、`useAiMessageQueue.test.ts`、`useAiMobileDeck.test.ts` | 发送/停止/草稿、后台流、队列、移动卡组 |
| 入口/输入 | `AiAssistantLauncher.mobile.test.ts`、`AiComposer.test.ts`、`AiTroubleshootButton.test.ts`、`AiObjectReferencePicker.test.ts` | 入口显隐、移动 Sheet、输入/引用、按钮联动 |
| 渲染 | `AiMessageContent.test.ts`、`aiMarkdown.test.ts`、`AiStreamSteps.test.ts`、`AiServerDiagnosisCard.test.ts`、`AiWorkflowDiagnosisCard.test.ts`、`AiJobDiagnosisCard.test.ts`、`aiExport.test.ts` | 安全 Markdown、步骤、服务端诊断、导出 |
| 协同/权限 | `stores/aiAssistant.test.ts`、`views/system/AiChat.context.test.ts`、`aiStarterStrategy.test.ts`、`aiPageContext.test.ts` | 可用性/额度、完整页交接、引导排序、上下文白名单 |
| 浏览器 | `e2e/ai-chat.spec.ts`、`ai-live-expiry.spec.ts`、`ai-live-isolation.spec.ts`、`ai-live-persistence.spec.ts`、`ai-live-provider-timeout.spec.ts` | 双端入口、过期/隔离/持久化/供应商超时（后四者按显式环境开关） |

- 默认 CI 以组件/单测与 mock SSE 为主，不运行真实供应商；`ai-live-*` 需要独立后端/PostgreSQL/模型环境。
- 真实 provider 主动限流/超时、软键盘、跨对象存储附件删除、分享过期/跨租户、账单对账仍需目标环境验收；mock/fixture 不能替代。
- 文档基线更新时运行 `npm run check:docs`、`check:i18n`、`typecheck`；契约变化再跑 `gen:api:check`。

## 14. 已知缺口与演进方向

> 本节的整改项已登记到[前端 AI 台账](../backlog/ai-and-usage-statistics-todo-2026-09-29.md) 2026-12-12 节；后端事项见配对 `todo-master.md` 的「2026-12-12：AI 设计审查待办」。

1. **移动分享/历史**：移动端无完整页、历史列表与分享入口；`AiDrawerHistoryPanel` 目前仅存在单测，未接入桌面抽屉或移动 Sheet。如需共享排障记录，建议先接入抽屉历史，再评估 `/m/ai` 只读共享页。
2. **结构化诊断历史回放**：运行时 `AiChatResponse.diagnosis` 已由 `AiServerDiagnosisCard` 渲染；但 `ConsoleAiTurnView` 不含诊断结构，重新打开历史会话只恢复文本/来源/模型，诊断卡丢失。若后端持久化 `diagnosis/timeline/evidenceLinks/suggestedActions`，前端应优先回放并保留本地 REST 降级。
3. **技能路由可观测性**：前端无技能命中展示；建议后端在审计或调试响应中提供可选 `skillId`/命中原因，前端仅在审计页展示，不影响普通回答。
4. **多端会话连续性**：移动仅保留“上一会话”，无跨设备历史列表；需要后端游标分页与移动完整页后再评估。
5. **额度与限流**：前端只做入口降级；真实预算结算、429 重试窗口与供应商账单仍需受控环境验证。

### 14.1 诊断 Harness 交互方案

2026-12-12 草案，前端参考 #471（`3bb64d67d`），后端基线 `d05abbaeb`。见[前端验收矩阵](../backlog/ai-and-usage-statistics-todo-2026-09-29.md#ai-诊断-harness-验收矩阵)与[配对后端方案](https://github.com/pinpols/file-batch-system/blob/main/docs/plans/console-ai-diagnostic-harness-2026-12-12.md)。本节为拟议增量。§14 的历史观察按 #471 台账决策执行，沿用已完成的引用分级与页面注册表，不恢复已删除模块，不重启移动分享、历史快照持久化、配置中台或技能命中展示。

**首屏先交付事实。** 从 `JobInstanceDetail.vue` 已有 `runDiagnosis` 与 `diagnoseJobInstance` 开始。原深度诊断入口受管理权限限制，现有 `JsonPreview` 逐步替换为业务字段白名单视图。基础面板独立于聊天抽屉、会话和模型开关。复用 `AiServerDiagnosisCard.vue` 的证据及导航呈现，避免把普通诊断挂到 AI 权限或聊天生命周期下。已有 `useAiLinkedDiagnosis.ts` 负责的对象关联与详情页共享授权查询结果，避免重复查询。

| 区域 | 来源与交互 | 失败或缺失时 |
|---|---|---|
| 运行诊断 | 原业务 API 返回的业务日、快照时间、状态、进度与规则发现。原权限决定可见范围 | 业务失败显示原错误或缺失，不能用模型补值。AI 关闭不隐藏已授权事实 |
| 证据及核查 | 服务端颁发的语义目标映射到本地路由，用户可查看已授权任务、依赖或日志 | 无效引用不跳转，未知状态不显示为零。目标页重新授权，不接受模型拼接的 URL |
| AI 辅助分析 | 有权限且场景可用时由用户主动发起。首期只展示校验后的可选排查顺序，必看项固定 | 加载、取消、重试仅作用于本区。超时提示“AI 服务暂不可用，仍可查看运行诊断”，不得遮挡整页 |

例如目标组在线数为 0 且共享池回退未知时，显示本组事实和“共享池状态待核查”，不能断言无可用节点。后续自由解释经批准后单列为待验证内容，不覆盖 `confirmedReason`，不提供修改配置、重跑、重放或审批按钮。

**请求和数据边界**

1. 业务查询、统计、图表、报表和下载各自完成，不等待解释流。新诊断请求仅传场景及对象引用，复用统一 API 客户端。严禁浏览器持有模型密钥、直连供应商或上传整页 DOM、表格、日志正文。
2. 服务端先履行业务授权和字段过滤。前端权限只控制交互。切租户、对象、账号或撤权时先清除旧视图和相关缓存、取消在途请求，再按新权限加载。响应须匹配租户版本、对象、请求和快照。取消失败或旧流仍返回时忽略全部迟到事件。
3. 专用诊断流只消费进度与已校验完成结果。既有聊天 delta 协议保持独立，不把未校验片段作为诊断正文。未完成安全契约时仅展示普通诊断。错误、复制、导出、浏览器存储、历史和分享不得成为泄露通道。首期新增证据与解释不写入历史或分享。
4. 新字段先落后端 OpenAPI，再运行 `npm run gen:api`。旧响应缺少可选字段时保留原授权展示。诊断关停只撤下解释入口，普通查询及数据交付无需回滚。桌面和移动复用同一展示语义，补中英文、键盘焦点和窄屏布局，移动端不额外开历史页。

**联测重点**：使用两个租户、管理员、审计员、仅 AI 权限和仅业务权限账号。验证同租户越权与跨租户拒绝时网络响应也无敏感内容。让模型请求持续挂起，在完成前核查普通诊断、统计与下载已成功，并与关闭 AI 的结果比较。覆盖失效引用、分片敏感标记、断线、撤权、切换租户和迟到回填。按[验收矩阵](../backlog/ai-and-usage-statistics-todo-2026-09-29.md#ai-诊断-harness-验收矩阵)记录浏览器、API 和实际文件证据。

## 15. 维护规则

- 新增 AI 入口、上下文类型、SSE 事件、分享字段或权限语义时，同步更新本文、对应专题、`renderers`/测试与后端 OpenAPI。
- 不在前端增加模型供应商分支、领域授权判断或聊天正文持久化；能力边界仍由后端契约决定。
- 文档与实现不一致时以代码与 OpenAPI 为准，并立即修正本文对应节，不保留两套口径。
