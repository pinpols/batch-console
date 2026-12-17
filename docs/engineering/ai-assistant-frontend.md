# Console AI 助手前端设计与验收边界

> [流式协议](ai-chat-streaming.md) · [图片能力](ai-image-conversation.md) · [验收台账](../backlog/ai-and-usage-statistics-todo-2026-09-29.md) · [后端 AI 设计导航](https://github.com/pinpols/file-batch-system/blob/main/docs/plans/ai-integration-plan-2026-07-10.md#console-ai-设计导航)

> 2026-12-12 综合设计基线见[Console AI 助手前端设计](ai-frontend-design-2026-12-12.md)；本文保留实现历史、阶段方案与验收证据。

> 文档职责：持续维护的当前设计、契约与验收边界；原始形成基线为 2026-09-29，原批次验证仍按正文日期解释。当前实现修改时维护本文件，新的联测结果另存日期记录。

- **状态**：双端全局入口、版本化页面上下文、服务端会话 UI 和结构化来源名称展示已接入；安全模式后端配本地模型桩已通过会话创建、刷新恢复和删除的浏览器 E2E。会话列表已对接配对后端游标分页契约，并在独立后端与浏览器真实 HTTP 链路验证 20+3 条翻页、无重复及末页状态；真实过期会话的读取、续写及草稿保留已通过浏览器 E2E。历史拒答决策、发送中草稿、会话切换/删除并发也有回归（并发链路仍为路由模拟）。双端回复复用安全 Markdown 渲染、代码块复制和来源组件，关闭原始 HTML 与远程图片，并通过浏览器复制/窄屏检查。外部 DeepSeek provider 本地联测、动态授权能力和本地无响应模型桩超时恢复已通过；本地开发项已收口，真实 provider 主动超时/限流和真实软键盘归外部环境验收，外部 provider CI 明确不做（证据快照：2026-10-01）。本文当前作为实现记录和验收边界，不是未完成施工清单；本次文档复核日期为 2026-10-07，未重新宣称重跑上述真实联测。
- **范围**：`batch-console` 桌面与移动端交互、页面上下文、会话体验和前后端契约
- **后端总方案**：`file-batch-system` 仓库的 `docs/plans/ai-assistant-contextual-experience-and-cost-governance-2026-09-29.md`
- **现状核对日期**：2026-10-01

## 1. 目标与边界

让有权限的用户能从 Console 当前工作页面随时询问批量调度系统问题，同时保留现有完整 AI 助手页作为会话和审计入口。前端负责清晰、低干扰的交互和最小化上下文传递；认证、授权、租户隔离、领域拒绝、费用限制和数据读取均由后端执行。

前端不得：

- 把 AI 助手包装成通用问答入口，或自行决定领域授权结果。
- 抓取页面 DOM、表单、日志全文或任意 store 状态并发送给模型。
- 将用户输入、模型回答或敏感业务上下文写入 `localStorage`、遥测事件或普通前端日志。
- 仅凭隐藏按钮、路由守卫或前端传入的 `tenantId` / 权限字段作为安全控制。
- 在后端未实现会话持久化、取消或来源引用契约时，通过前端假状态宣称这些能力已生效。

## 2. 当前实现基线

- `/system/ai-chat` 保留聊天/审计双标签，已接服务端会话列表、历史分页、删除和成本摘要；本地后端默认关闭 AI 会话持久化，列表不可用时不声称对话已保存。隔离联测实例开启持久化并使用本地模型桩，已验证真实浏览器的创建、刷新恢复和删除。
- `src/composables/useAiChatSession.ts` 统一全页与侧栏发送状态；请求包含 `contextVersion=v1`，页面模式仅发送白名单 `pageType`，未发送后端尚未对具体对象重新授权的 ID。
- 历史恢复保留服务端 `promptDecision`（含预算拒绝）；发送请求期间用户继续编辑的问题草稿不会因前一响应成功而丢失。
- 发送错误根据后端限流、拒绝、会话不存在/过期、服务不可用及请求超时状态显示不同提示；页面保留未成功提交的问题草稿供重试。会话历史加载期间阻止向旧会话发送，删除中的迟到历史响应不再恢复会话。真实过期读取/续写已使用独立后端和本机 PostgreSQL 验证；限流和并发浏览器回归仍以路由模拟为主，不等同于真实故障验收。
- 桌面 `LayoutHeader` 与移动 `MobileAppBar` 已挂载全局入口；入口和完整页均读取后端 `/auth/me` 的 `AI_ASSISTANT_USE` 能力。该能力同时考虑 AI 总开关、用户名白名单和角色白名单，API 仍执行最终授权。
- 后端已提供 SSE 流式回复、按 `requestId` 取消生成和结构化来源名称契约；前端停止按钮只在取消请求成功后确认停止，完成事件优先展示结构化来源并去除实时回答中重复的旧内联来源。来源仅显示名称，不展示检索片段或相似度。外部 DeepSeek provider 的本地成功链路已验收；真实 provider 主动超时/限流仍需受控环境验证，预算和跨租户会话已有本地真实后端证据。
- 完整页与全局面板共用 AI 回复组件；Markdown 解析器仅在出现助手消息时加载，关闭原始 HTML 和图片，生成的 HTML 再经 `v-safe-html` 净化；代码块提供复制，纯文本回退不依赖解析器加载成功。
- `src/types/api.generated.ts` 由后端 OpenAPI 生成，契约变化必须先更新后端 OpenAPI，再执行 `npm run gen:api`，禁止手改生成类型。
- AI 助手新增本会话只读分享（`AiShareDialog` / `AiSharedConversation`）与链接诊断（`useAiLinkedDiagnosis`）：分享只允许本人有效会话生成带有效期的链接，打开页按当前租户读取只读快照；链接诊断在抽屉与完整页复用同一组合逻辑，不重复请求或跨租户缓存。
- 回复渲染新增代码高亮（`aiCodeHighlight`）、来源/消息导出（`aiExport`）与首屏技能起步策略（`aiStarterStrategy`）；导出在浏览器内完成，不额外上传会话正文。
- 流式体验与可视化呈现持续优化（2026-12-17）：`AiMessageContent.vue` + `aiMarkdown.ts` 实现块级增量 Markdown 缓存（`splitMarkdownBlocks` + `v-memo` 冻结已闭合块）与末尾未闭合语法自愈（`healStreamingMarkdown`）；`useAiChatSession.ts` 采用动态步长平滑吐字（`computeSmoothStep`）；`useAiAutoScroll.ts` 支持滚轮/触控/滚动条上移 0ms 解除贴底跟随；`AiMermaidBlock.vue` 对含方向声明的流程图默认强制横向（`LR`，保留手动「切为纵向」切换）并在横向模式下启用容器横向滚动防止多节点文字压缩；`AiStreamSteps.vue` 补充耗时 `Timer` 图标锚点、`aiMessagePresentation.ts` 增强结构化展示，`jobInstanceDiagnosisPanel.css` 校准高对比度语义文字令牌（`--color-*-text`）。

## 3. 目标交互

### 桌面端

- 在认证后的桌面应用布局挂载全局 AI launcher；入口位置不覆盖全局导航、页面主操作或通知控件。
- 点击后打开可收起的右侧面板；面板宽度有稳定上限，支持调整（若现有 Drawer 组件可满足则优先复用），主页面仍可辨识和操作。
- 提供明确的“询问当前页面”和“询问系统问题”模式。当前页面模式显示正在使用的页面/对象上下文，并允许用户移除上下文；系统问题模式不附加业务对象。
- 保留 `/system/ai-chat` 完整页作为会话历史与审计入口。浮层和完整页共用 API client、契约类型、消息呈现及错误映射，不复制聊天实现。

### 移动端

- 在认证后的移动布局提供一致入口；助手采用全屏面板或底部抽屉，输入区适配软键盘和安全区。
- 不依赖桌面路由在移动设备上的降级行为；全局入口由移动布局显式挂载。
- 返回/关闭后恢复原页面和滚动位置。窄屏下不并排展示长消息与审计表格。

### 回复呈现

- 展示拒绝原因、加载中、无证据、provider 错误、超时、限流、预算耗尽和会话失效等服务端明确状态；不把拒绝伪装成成功回答。
- 若 API 返回来源引用，提供可访问的来源标签和 Console 深链；显示实时数据的采集时间。没有来源时不虚构引用或确定性。
- Markdown 渲染须使用项目认可的安全渲染路径；代码块可复制，长内容可滚动，用户与助手消息有可读的角色标识。

## 4. 组件与状态边界

建议组件职责如下，实际命名按实现时现有组件规范确定：

| 职责             | 约束                                                                                   |
| ---------------- | -------------------------------------------------------------------------------------- |
| 全局入口         | 仅负责打开助手；依据服务端下发/前端权限 store 的 AI 能力显隐，不自行推导权限           |
| 助手面板         | 打开/关闭、模式切换、明确的页面上下文摘要和响应式布局                                  |
| 对话视图         | 消息序列、发送状态、拒绝/错误状态、来源引用与可访问焦点管理                            |
| 会话状态         | 当前租户下的会话列表、当前会话和分页消息；切租户或登出立即清空内存并重新拉取           |
| 页面上下文适配器 | 按路由元数据/白名单提供页面类型和最小对象 ID；没有适配器时只允许系统问题模式           |
| API 模块         | 仅通过 `src/api/client.ts` 发请求，使用 OpenAPI 生成类型，不在组件内直接构造 HTTP 请求 |

用户输入和回答默认只保存在内存状态；服务端持久化会话可用后，由服务端作为恢复权威。避免使用 `localStorage` 缓存对话正文。若将来为草稿提供本地暂存，必须独立评审敏感信息、登出清理和租户切换行为。

## 5. 页面上下文与权限

- 上下文按页面白名单适配，首批只传 `pageType`、允许的业务对象类型/ID，以及必要的租户作用域提示；不传整段页面文本或任意 query/body。
- 业务对象 ID 从已解析路由参数或已加载实体的主键产生，不从可编辑文本框、URL 任意 query 参数或 DOM 抽取。
- 前端切换页面时，面板不应静默把旧对象上下文替换成新对象。应提示用户确认更新，或明确标记当前问题仍绑定旧对象；新会话默认采用当前页面上下文。
- 前端传入的 `tenantId` 仅用于现有 Console API 契约兼容。后端必须依据认证主体验证租户，不能信任请求字段。
- 未登录、AI 功能关闭或缺少能力时不渲染入口；深链进入 AI 页面仍由路由守卫处理，但 API 权限校验是最终边界。
- 页面上下文只读。回答中的重跑、审批、取消或改配置建议链接到现有受控页面，不提供 AI 直接写操作。

## 6. 后端契约依赖

全局会话体验实施前，后端至少需定义并通过 OpenAPI 暴露以下契约；字段名以最终后端 schema 为准：

1. 版本化聊天请求：可选页面类型、对象类型/ID；服务端从认证上下文解析租户和用户。
2. 会话列表、会话详情/分页消息、新建会话和删除会话（是否允许删除、软删或保留期遵循数据治理决策）。
3. 聊天响应中的消息 ID、会话 ID、明确的决策/拒绝状态、token/限流元数据，以及可选来源引用。
4. 过期会话、越权对象、租户不匹配、配额耗尽和 provider 故障的稳定错误码。
5. 停止生成使用服务端按 `requestId` 取消的权威语义；浏览器断开但取消请求未成功时，不宣称模型执行或费用计量已经停止。
6. 会话分享：`POST/GET /api/console/ai/conversations/{conversationId}/shares`、`DELETE .../shares/{shareToken}`、`GET /api/console/ai/shares/{shareToken}`，由后端固定可见轮次边界并执行租户隔离。
7. 内置知识库文档：`GET /api/console/ai/knowledge/{source}`，仅返回白名单 Markdown 文档，供参考来源展开查看。

契约落地顺序：后端 DTO/授权/租户过滤与 OpenAPI → `npm run gen:api` → 前端 API client、错误类型、mock/fixture、页面及测试。无契约的内容先显示为不可用，不伪造端点或本地持久化行为。

## 7. 国际化、可访问性与隐私

- 所有用户可见字符串均进入 `src/locales/zh-CN.ts` 和 `src/locales/en-US.ts`，保持 key 一一对应；不得在聊天组件中硬编码文案。
- launcher 使用有名称的按钮语义和 tooltip；面板支持键盘打开、关闭、焦点进入与关闭后焦点恢复。Escape 关闭前不得丢弃未发送输入而不提示。
- 新消息可通过适当的 `aria-live` 状态播报，但不要在流式响应每个 token 上触发屏幕阅读器播报。
- 输入上限、剩余预算/限流状态如需呈现，应来自服务端契约；不得在客户端估算并宣称为权威费用。
- 页面明确告知对话内容是否会保存及可能发送到组织批准的模型服务。告知与后端实际保留和 provider 配置一致。

## 8. 分阶段实施

### Phase 0：契约与产品决策（已完成）

- 已与后端总方案对齐入口角色、页面上下文对象、会话保留/删除、取消语义和结构化来源名称契约。
- 先生成并评审 API schema 与错误契约；核实现有 ADMIN 路由限制如何迁移到 AI 专用能力。

### Phase 1：全局入口与非持久化面板（已完成）

- 实现桌面/移动布局入口和面板，复用现有聊天 API；支持系统问题与页面上下文的显式模式。
- 页面上下文采用白名单适配器；权限不足/AI 关闭时无入口，服务端拒绝仍可正确显示。
- 保留完整 AI 页面与审计功能，避免影响既有管理员工作流。

### Phase 2：服务端会话体验（已完成核心范围）

- 后端会话 API 可用后，实现会话列表、历史恢复、分页、重命名（若后端支持）和删除。
- 处理切租户、登出、会话过期和并发发送；不在前端复制服务端历史为另一份持久化数据。

### Phase 3：来源与质量闭环（本地开发已完成）

- 已呈现知识文档来源名称并覆盖无来源状态；当前契约不返回时间或深链，前端不伪造这些字段。
- 后续快捷问题和页面适配器调整由受控试点反馈触发；每新增一种上下文仍须配权限及跨租户反例测试，不列为当前本地开发待办。

### Phase 4：批量调度垂直领域排错渲染与三层引导（2026-12-11 第一期前端闭环 + 后端契约演进）

定位收敛为**批量调度系统垂直领域问答与排错助手**，回复与交互统一围绕三个核心问题：**卡在哪里、依据是什么、下一步去哪查**。

#### 1. 第一期前端已落地能力（桌面端与移动端）

- **工作流运行详情实态诊断闭环（第一期 / P0 + P1 依赖图）**（桌面 `/monitor/workflow-runs/:id` 与移动 `/m/workflow/run/:id`）：
  - 在「当前页面」模式下，前端仅通过既有已授权 Console REST 接口（`getWorkflowExecutionProgress`、`listJobDependencyWaits`、`listCalendarDependencyWaits`）读取当前运行实例实态快照，由 `src/utils/aiWorkflowDiagnosis.ts` 零幻觉合成故障诊断卡、关键事件时间线、L2 排查方向核对表（已确认 / 待核实 / 已排除）、证据直达链接以及聚焦阻塞路径的 Mermaid 依赖图（桌面端有阻塞时默认展开，手机端默认折叠以先露出阻塞节点与前 2–3 个下一步入口）。
- **作业实例排错与对比表 / 变更差异渲染（第二期 / P1）**（桌面 `/monitor/job-instances/:id` 与移动 `/m/jobs/:id`）：
  - 新增 `aiJobDiagnosis.ts`、`useAiJobDiagnosis.ts` 与 `AiJobDiagnosisCard.vue`：基于 `instanceApi.detail` 与 `instanceApi.partitions` 零幻觉识别步骤失败、SLA 超时、重试与队列排队，渲染「预计 vs 实际耗时 / 失败分片 / 累计重试」对比表与焦点步骤明细，桌面跳 Trace/死信，手机跳 `/m/logs` 与 `/m/outbox`。
  - 新增 `AiDiffBlock.vue` 并接入 `aiMarkdown.ts` / `AiMessageContent.vue`：聊天回复中的 ` ```diff ` 代码块按增删行与统计徽标结构化渲染（纯文本转义、移动端可横向滚动），同时增强 Markdown 对比表格的等宽数字对齐与横滑体验。
- **今日运行趋势与容量诊断 + 按需选实例（第三期 / P2）**（桌面 `/ops/summary` 与移动 `/m/ops/summary`）：
  - 新增 `aiOpsCapacityDiagnosis.ts`、`useAiOpsCapacityDiagnosis.ts` 与 `AiOpsCapacityCard.vue`：聚合 `getOpsSummary`、`getDashboardBundle(7d)`、`getSchedulerSnapshot` 与近期工作流运行列表，零幻觉呈现失败/SLA/等待分片/Worker 饱和度、轻量容量水位条与近 7 日作业/失败趋势图。
  - 当页面无法确定单次运行时，提供近期工作流运行实例快捷选择器（优先排列失败/等待实例）；点选后直接在面板内下钻为对应实例的完整工作流诊断卡，并支持一键返回总览。
- **聊天内联 Mermaid 安全渲染**（`aiMarkdown.ts` + `AiMermaidBlock.vue` + `AiMessageContent.vue`）：
  - 回复中的 ` ```mermaid ` 代码块复用 `loadMermaid`（strict 模式）+ `setTrustedMermaidSvg`（DOMPurify 单一安全边界）；桌面端默认展开并支持源码切换/复制，移动端默认折叠点击后横向滚动查看，语法异常时平滑降级为源码块。
- **三层情境引导**（`AiWelcomeStarters.vue` + `AiFollowUpSuggestions.vue`）：
  - **L1 开口前**：按当前所在页面（工作流运行、作业实例、今日运行、文件/导入预检、工作流定义、链路追踪）给出贴合场景的排错问法；移动端在底部拇指区横向展示最相关的 3 项。
  - **L2 证据不足发散**：未绑定具体实例且用户问「日批没跑完/卡住」等宽泛问题时，沿文件未到、上游依赖、队列分配、执行结果未确认展开可验证追问方向。
  - **L3 有证据收敛**：统一由当前工作流 / 作业实例 / 趋势容量诊断上下文驱动，按根因动态切换为对应的业务直达按钮或针对性追问，移动端限制展示最相关的 2–3 项。

- **全站页面 ↔ AI 双向联动、内联直链与开关/限额隐藏门禁**：
  - 扩展纯内存协作状态 `src/stores/aiAssistant.ts` 与通用触发组件 `AiTroubleshootButton.vue`：支持工作流运行（列表/详情、桌面/移动）、作业实例（列表/详情、桌面/移动）、死信任务、告警卡片（桌面/移动）、Outbox 失败投递、链路 Trace、租户包导入预检错误提示及统一错误态容器 `DataState` 一键唤起 AI 排查；从抽屉点击「打开完整会话页」无缝交接当前 `sessionId`、草稿、引用对象与来源页并在 `/system/ai-chat` 顶部 `AiChatContextBanner` 呈现对象直达、返回来源页与实态诊断卡。
  - AI 回答内联渲染（`aiMarkdown.ts` + `AiMessageContent.vue` + `AiMessageEntityLinks.vue`）自动将工作流运行、作业实例、死信任务、Trace ID 与白名单站内链接转为可点击 SPA 路由直链（不改写代码块，移动端自动映射 `/m/*`）。
  - AI 开关与限额隐藏门禁：无 `AI_ASSISTANT_USE` 权限、服务端返回 `REJECTED_DISABLED` / `503`、月度预算耗尽（`estimatedCostUsd + reservedCostUsd >= monthlyBudgetUsd` 或 `REJECTED_BUDGET`）或限流冷却期间，全站浮动入口与页面内所有「AI 排查」按钮自动隐藏；半停机维护只读期间（`writesFrozen`）灰禁 AI 发送/附件上传/删除会话以及站内各类隐式 `POST` 写操作（命名预览、Dry-Run 规划、配置同步导出/预检、租户配置预览、通知测试、Web Push 订阅、告警/Worker/Outbox/作业控制等），避免用户点击后反复弹出禁止提示。
  - `/system/ai-chat` 左侧栏底部收敛为极简圆形额度进度环（仅展示剩余额度百分比或本月问答次数，美元费用与 Token 拆解明细归口至「AI 审计」页），历史会话按「今天 / 昨天 / 近 7 天 / 更早」分组并以骨架屏加载；桌面侧栏与移动端 Sheet 同步内置轻量历史会话切换器，桌面侧栏支持标准/宽屏双宽切换，移动端顶部把手支持下滑关闭。
  - 双端流式回复支持实时 Markdown 渲染（未闭合 `mermaid`/`diff` 围栏保持代码块直至闭合）与 `AiStreamSteps` 实时步骤耗时展示；流式生成期间支持单条「下一条待发」追问排队（失败/停止时自动退回草稿）；桌面端支持助手回复划词「引用追问」；双端文本附件支持最多 3 个 `.txt/.md/.log` 短文件与拖拽附加（单文件 ≤ 8 KiB、合计 ≤ 4000 字），`@` 异常对象选择器支持关键词过滤、键盘上下选择及按当前页面自动定位默认分类。

#### 2. 配对后端契约演进方案（供 `file-batch-system` 下一阶段协同实施）

为让大模型侧（`/api/console/ai/chat/stream`）也能基于服务端二次授权的对象快照进行深度推理并在历史会话中持久化结构化诊断块，建议后端按以下顺序推进 OpenAPI 契约：

1. **服务端对象级授权读取（复用现有 `AiPageContextRequest`）**：
   - `pageContext` 已有 `{ pageType, objectType, objectId }`（`v1`）。后端新增白名单 `objectType = WORKFLOW_RUN` 的只读装配器：按当前认证主体与租户重校验读取权限，提取精简的运行状态、阻塞节点、等待记录与采集时间注入系统提示词；越权或跨租户 ID 返回稳定拒绝码，不泄露对象存在性。
2. **结构化诊断响应扩展（`AiChatResponse` 向后兼容可选字段）**：
   - `diagnosis`（可选）：`{ category, bizDate, objectId, blockedNodes[], impactedCount, confirmedReason, collectedAt }`
   - `timeline`（可选）：`Array<{ stage, occurredAt, tone, summary }>`
   - `evidenceLinks`（可选）：`Array<{ kind, targetId, label, collectedAt }>`（后端返回语义目标类型与 ID，由前端路由表分别映射桌面路径或 `/m/*` 移动路径，避免服务端硬编码前端 URL）
   - `suggestedActions`（可选）：`Array<{ kind: 'NAVIGATE' | 'PROMPT', targetKind?, targetId?, label, prompt?, status?: 'CONFIRMED' | 'UNVERIFIED' | 'EXCLUDED' }>`
3. **契约同步顺序**：先在 `file-batch-system` 更新 Controller/DTO/授权测试与 `docs/api/console-api.openapi.yaml` → 在本仓执行 `npm run gen:api` → 前端 `AiMessageContent` / `AiWorkflowDiagnosisCard` 优先渲染服务端下发的结构化诊断块，保留当前 REST 快照能力作为离线/历史降级。

## 9. 验收要求

- `npm run typecheck`、`npm run lint`、`npm run check:i18n`、`npm run check:docs` 通过；OpenAPI 变化时 `npm run gen:api:check` 通过。
- 单测覆盖页面上下文白名单、未知页面回退到无上下文模式、租户切换清理、API 错误映射和会话状态迁移。
- Playwright 覆盖桌面与移动入口、打开/关闭/键盘焦点、页面上下文确认、AI 拒绝、超时/限流、刷新恢复（仅在后端持久化 API 实施后）和权限拒绝。
- 视觉检查确认面板不遮挡高频主操作；移动软键盘出现时输入区可操作，文本无重叠或裁切。
- API mock 不能代替后端集成验收；跨租户、越权对象和伪造上下文必须与后端真实授权测试联动验证。
- 过期会话本地浏览器回归使用 `e2e/ai-live-expiry.spec.ts`，以 `E2E_AI_EXPIRY=1` 显式启用，连接非 bypass 的独立 Console API 和本机 PostgreSQL；自动验证有无 CSRF 请求头、历史读取、续写拒绝、草稿保留与测试数据清理。默认 CI 不运行此 DB 写入型用例。

## 10. 风险和处置

| 风险                       | 前端控制                                   | 必须由后端保证                       |
| -------------------------- | ------------------------------------------ | ------------------------------------ |
| 错误页面上下文导致误诊     | 白名单适配器、显式上下文提示、页面切换确认 | 按当前权限重新读取对象并拒绝越权     |
| 租户切换后展示旧会话       | 清理内存状态并按新租户重取                 | 会话查询同时校验 tenant 与 owner     |
| 用户误以为对话仅本地保存   | 在 UI 说明保存和模型数据出口               | 实际保留、删除、审计与 provider 策略 |
| 浏览器取消被误认为停止模型 | 只有后端取消契约成功才显示已停止           | 取消执行、费用计量和状态收敛         |
| 模型输出造成 XSS           | 使用受控 Markdown 安全渲染                 | 输出不作为可信 HTML 或授权输入       |
| 角色权限前后不一致         | 能力驱动入口与路由显隐                     | 每次 API 请求强制认证授权            |

## 11. 当前代码入口

- 页面与审计：`src/views/system/AiChat.vue`
- 路由和页面权限：`src/router/index.ts`
- 导航入口：`src/constants/navigation.ts`
- AI API client：`src/api/system.ts`
- OpenAPI 生成类型：`src/types/api.generated.ts`
- 桌面与移动布局：`src/layout/`、`src/layout-mobile/`
