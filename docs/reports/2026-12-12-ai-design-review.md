# 2026-12-12 AI 助手前后端设计与实现审查

> [前端综合设计](../engineering/ai-frontend-design-2026-12-12.md) · [整改台账](../backlog/ai-and-usage-statistics-todo-2026-09-29.md) · [后端 AI 设计导航](https://github.com/pinpols/file-batch-system/blob/main/docs/plans/ai-integration-plan-2026-07-10.md#console-ai-设计导航)

> 审查方式：只读静态审查，不执行运行时验收。
> 前端基线：`batch-console` `main` @ `9f7651236`（#468 合入后）。
> 后端基线：`file-batch-system` `main` @ `80d2a92d6`（#1569 合入后）。
> 范围：AI 会话、推荐卡、页面上下文、技能路由、提示词拦截、分享、知识与审计；不含模型供应商效果评测。

## 1. 结论

AI 能力已经形成完整闭环，但配置事实源分散在三层：

1. 前端 TypeScript 常量与 i18n（推荐卡、页面映射、排序策略）；
2. 后端 Java 硬编码规则与 Spring 配置（拦截词、领域词、技能关键词、RAG 位置）；
3. classpath Markdown（`ai-skills/*.md`、`ai-knowledge/*.md`）。

数据库只保存会话、轮次、分享、审计、费用和附件等运行数据，不保存卡片、技能或拦截规则。当前没有服务端配置版本、租户覆盖或管理接口，新增页面卡片/技能/拦截词基本等于改代码发版。

此外存在一批并行实现留下的死代码、超大文件和契约分层不清的问题，建议按 §4 顺序治理。

## 2. 发现

### F1（P1）AI 配置全部散落在代码和资源文件，没有服务端配置层

- 推荐卡内容、优先级和触发条件写在前端 `src/utils/aiStarterStrategy.ts`，页面/场景映射写在 `src/utils/aiPageContext.ts`，文案写在 `src/locales/aiChat.*.ts`。
- 技能 ID、关键词和资源路径硬编码在 `ConsoleAiSkillRouter.java:42-155`；技能文档在 `batch-console-api/src/main/resources/ai-skills/*.md`。
- 拦截词默认值在 `ConsoleAiProperties.java:145`（`blockedKeywords`）和同文件 `domainKeywords`；大量领域短语、追问排除词又硬编码在 `ConsoleAiPromptGuard.java`。
- RAG 文档位置固定为 `classpath:ai-knowledge/*.md`（`application.yml:204-210`），与 `ai-skills/*.md` 是两套独立语料。
- 数据库没有 `console_ai_*_config` 一类配置表；`ConsoleAiController` 也没有卡片/技能/规则管理接口。

影响：运营调整卡片、技能关键词或拦截词必须改代码并重新发布；无法按租户/环境灰度，也无法回滚单条配置。

### F2（P1）并行实现留下多套未使用模块，测试仍在维护死代码

以下模块在 `src` 中没有生产调用方，只剩自身、测试或自动生成的 `components.d.ts` 引用：

- `src/components/common/AiDrawerHistoryPanel.vue`（仅 `AiDrawerHistoryPanel.test.ts` 和 `components.d.ts`）
- `src/composables/useAiMessageQueue.ts`（仅自身测试）
- `src/composables/useAiMessageActions.ts`（仅自身测试）
- `src/composables/useAiSelectionQuote.ts`（仅被同样未使用的 `useAiMessageActions`、`AiSelectionQuotePopover` 和测试引用）
- `src/components/common/AiSelectionQuotePopover.vue`（仅 `components.d.ts`）

这是 #464 实现与本地队列/历史/引用实现合并后的残留。死代码继续被测试覆盖，会制造“测试全绿但功能未接入”的假象，也增加后续 AI UI 改造的歧义。

### F3（P1）提示词拦截对附件和普通“token/password”问题过宽

`ConsoleAiPromptGuard.java:363` 在解析引用附件内容之前，先用 `properties.getBlockedKeywords()` 扫描完整 prompt；默认阻塞词包含 `token`、`password`、`secret`、`密钥`、`密码` 等（`ConsoleAiProperties.java:145`）。

后果：

- 用户问“API token 怎么续期”“登录密码重置流程”这类正常控制台问题，会被直接判为 `REJECTED_SAFETY`；
- 附带的日志/配置文本里只要出现 `token`/`password` 字段，整条提问都会被拒绝，即使附件本身是用户主动上传的排障材料；
- `stripReferenceFileBlocks()` 只在范围判定时剥离附件块，安全词判定仍扫描全文。

拦截词本身是必要的，但应区分“用户正文意图”和“附件内容中的敏感字段”，并对安全拒绝补充可解释原因和可运营的精确规则。

### F4（P1）前端对象引用类型与后端上下文白名单不一致

前端 `AiReferenceObjectType` 有 11 种（`src/stores/aiAssistant.ts:5-16`），对象选择器实际提供 `WORKFLOW_RUN`、`JOB_INSTANCE`、`DEAD_LETTER`、`ALERT`、`FILE`、`OUTBOX`、`JOB_DEFINITION`、`APPROVAL`、`WORKER`、`QUEUE`、`FILE_TEMPLATE`。

后端 `ConsoleAiObjectContextResolver.java:39-48` 只接受 `WORKFLOW_RUN` / `JOB_INSTANCE` / `DEAD_LETTER` 三种对象做二次授权和上下文注入。前端虽然已有 `isServerObjectContextType()` 做分层，但选择器 UI 没有向用户说明其余 8 种只是文本引用，不享受服务端对象上下文和诊断能力，容易让用户误以为它们会像工作流运行/作业实例一样被读取实态。

### F5（P2）AI 页面事实源仍然分散，新增页面需要多处同步

- `aiPageContext.ts`：`PAGE_TYPES`、`PAGE_LABEL_KEYS`、`GUIDE_SCENES` 三张映射；
- `aiStarterStrategy.ts`：卡片优先级、严重度、标题/描述/提示词 key；
- `AiWelcomeStarters.vue:227`：消费策略并渲染；
- `src/locales/aiChat.*.ts`：所有卡片文案；
- `src/constants/commandSubEntries.ts`：命令面板的 AI 相关入口。

现有测试覆盖了部分映射，但没有一个单一注册表能保证“路由 → 页面类型 → 场景 → 卡片 → 文案 key”五者一致。新增页面时容易出现有路由无卡片、有卡片无文案或有文案无场景的漂移。

### F6（P2）AI 核心文件过大，桌面/移动/抽屉/完整页职责重叠

当前规模：

- 前端：`AiAssistantLauncher.vue` 1983 行、`AiChat.vue` 1935 行、`useAiChatSession.ts` 1034 行、`AiComposer.vue` 1116 行、`AiObjectReferencePicker.vue` 1157 行。
- 后端：`DefaultConsoleAiApplicationService.java` 1493 行、`ConsoleAiTools.java` 645 行、`ConsoleAiPromptGuard.java` 475 行、`ConsoleAiKnowledgeBase.java` 478 行。

`AiAssistantLauncher` 同时承担桌面抽屉、移动 Sheet、历史、排队、附件、引用对象和分享入口；`AiChat` 又重复一套历史/消息/队列渲染。后端 `DefaultConsoleAiApplicationService` 同时处理流式对话、门禁编排、配额、工具调用、审计和分享映射。功能可维护性已经接近上限，改动一个交互需要跨多个大文件同步。

### F7（P2）技能路由硬编码，缺少租户/页面级配置与版本

`ConsoleAiSkillRouter.java` 内置 7 个技能和关键词评分逻辑，`select(prompt, category, contextHint)` 只依赖入参字符串；技能文档和关键词没有版本、租户覆盖或启停配置。新增技能或调整命中词需要改 Java 并重新打包，无法按页面/租户逐步放量。

### F8（P2）会话分享策略是硬编码常量，且未发现审计写入

`ConsoleAiConversationService.java:63-68` 固定了默认 7 天、1–30 天、每会话最多 20 条分享、32 字节 token。分享创建/撤销没有配置项，也没有按租户策略调整的入口。

静态检索未发现 `createShare` / `revokeShare` / `sharedConversation` 写入 `console_ai_audit_log` 的调用；分享涉及会话正文外显，建议至少记录创建、撤销和读取失败的安全审计事件。

### F9（P3）后端 AI 用户可见兜底文案未国际化

分享标题兜底使用硬编码 `"AI conversation"`，分享过期/撤销错误使用通用 `error.common.not_found`；技能文档和知识库 Markdown 目前也是中文为主。前端已做 i18n，但后端生成的兜底文本会直接出现在 API 响应和分享页。

### F10（P3）AI 配置属性未在 `application.yml` 中完整暴露

`ConsoleAiProperties` 的 `domainKeywords`、`blockedKeywords`、分享 TTL 等没有出现在 `application.yml` 的 `batch.console.ai` 段，运维只能通过阅读 Java 默认值或自行拼 Spring 属性名覆盖。属性名、默认值、允许范围和变更影响缺少统一说明。

## 3. 建议

### 3.1 配置分层，不要把算法和内容混在一起

- **代码保留**：推荐卡排序算法、技能打分算法、拦截安全底线（密钥/系统提示词/跨租户/越权对象）。
- **服务端配置**：卡片内容与触发条件、技能关键词/文档/优先级、可运营的领域词和误杀词、分享 TTL。
- **数据库只在需要运营自助编辑时引入**：配置表 + 版本 + 租户/环境覆盖 + 审批/审计 + 缓存失效；短期可先用版本化 JSON/YAML。

建议的最小表模型：

- `console_ai_page_starter`：`page_type`、`locale`、`title/description/prompt`、`priority`、`conditions jsonb`、`enabled`、`scope`、`version`。
- `console_ai_skill`：`skill_code`、`keywords`、`priority`、`document_ref`、`enabled`、`scope`、`version`。
- `console_ai_guard_rule`：`rule_type`、`pattern`、`category`、`severity`、`enabled`、`scope`、`version`。

硬底线规则仍应在代码中执行，配置规则只能加严，不能覆盖代码拒绝。

### 3.2 先清理死代码，再谈扩展

删除或重新接入 F2 中的模块，保证每个能力只有一套实现。建议优先删除未被生产引用的 `AiDrawerHistoryPanel`、`useAiMessageQueue`、`useAiMessageActions`、`useAiSelectionQuote`、`AiSelectionQuotePopover` 及其测试，或者明确把它们接回 launcher/AiChat 并补齐使用方。

### 3.3 拆分 AI 大文件

- 前端：把 launcher 的移动 Sheet、桌面抽屉、历史、排队、附件、分享拆成独立组件/composable；`AiChat` 与 launcher 共用同一套消息列表和队列实现。
- 后端：把分享拆成独立 `ConsoleAiShareService`；把提示词规则抽成 `PromptPolicyRegistry`；把工具定义从 `ConsoleAiTools` 拆成按领域的工具注册表。

### 3.4 收紧提示词拦截的语义

- 安全词扫描只针对用户正文，附件内容单独走“敏感字段检测/脱敏”策略，避免日志中的 `token` 字段误杀整条提问；
- 对 `token/password` 等词增加意图判断或白名单上下文（如“如何重置密码”不应等同“索要密码”）；
- 安全拒绝返回稳定的拒绝原因和可运营的规则标识，便于审计与调参；
- 为误杀/放行分别补表驱动测试。

### 3.5 明确对象引用的两级能力

在选择器中区分“支持服务端上下文/诊断”的 3 类对象和“仅文本引用”的其余对象；或者扩展 `ConsoleAiObjectContextResolver` 的授权与读取能力。不能继续让 UI 暗示所有对象都具有同等上下文能力。

### 3.6 补齐分享的安全与配置

- 将分享 TTL、最大分享数、token 长度迁到 `ConsoleAiProperties`，支持租户覆盖；
- 分享创建、撤销、读取失败写入 AI 审计；
- 分享标题/错误文案走后端 i18n 或由前端按 key 渲染，避免硬编码中文/英文。

## 4. 建议优先级

| 优先级 | 事项 | 理由 |
|---|---|---|
| P1 | 清理 F2 死代码 | 降低维护歧义，避免测试假绿 |
| P1 | 修复 F3 附件/普通 token 误杀 | 直接影响可用性和用户信任 |
| P1 | 明确 F4 对象引用两级能力 | 避免“看似支持、实际不诊断”的契约误解 |
| P1 | 为分享补审计与配置（F8） | 会话正文外显属于敏感操作 |
| P2 | 建立页面卡片/技能/拦截词的服务端配置层（F1/F5/F7） | 支撑运营维护、灰度和租户差异 |
| P2 | 拆分 F6 大文件与分享服务 | 控制后续 AI 改动成本 |
| P3 | 后端兜底文案 i18n、配置文档化（F9/F10） | 体验与运维一致性 |

## 5. 边界

- 本报告是静态设计审查，不包含模型效果、真实 provider 稳定性、SSE 长连接和分享链接的浏览器验收。
- 未对目标托管环境的租户策略、审计保留和配置灰度做验证。
- 行号与调用关系以本报告基线提交为准，后续改动需重新核对。

## 6. 待办已登记

- 前端整改项（F2/F4/F5/F6 及设计缺口）已登记到 [前端 AI 台账](../backlog/ai-and-usage-statistics-todo-2026-09-29.md) 的「2026-12-12 AI 设计与实现审查待办（前端）」。
- 后端整改项（F1/F3/F6/F7/F8/F9/F10 及诊断持久化）已登记到配对后端 `docs/plans/todo-master.md` 的「2026-12-12：AI 设计审查待办」。
- 两项文档均保留原始发现与边界；实施状态以 Todo 表为准。
