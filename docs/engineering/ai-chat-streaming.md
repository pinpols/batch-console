# AI 对话流式交互

> [前端综合设计](ai-frontend-design-2026-12-12.md) · [图片附件](ai-image-conversation.md) · [会话与验收](ai-assistant-frontend.md) · [按需检索与 Token 预算](https://github.com/pinpols/file-batch-system/blob/main/docs/plans/ai-assistant-contextual-experience-and-cost-governance-2026-09-29.md#按需检索与-token-预算)

桌面 AI 页面与全局抽屉共用 `useAiChatSession`。发送采用 `POST /api/console/ai/chat/stream` 的 SSE：`started` 携带 requestId，`delta` 是增量纯文本，`completed` 携带权威的 `AiChatResponse`。只有收到 `completed` 才算本轮成功；断流、协议错误和 `failed` 事件均保留原问题供重试。流式输出期间采用**动态步长平滑吐字**（`computeSmoothStep`，短缓冲按 2–3 字平滑释放，长积压按比例提速追赶）与**块级增量安全 Markdown 渲染**（`splitMarkdownBlocks` + `blockHtmlCache` + Vue `v-memo` 冻结已闭合块 DOM，末尾流式残段经 `healStreamingMarkdown` 自动补齐未闭合围栏与行内语法，再统一经 `v-safe-html` 净化），消除整段重绘闪烁；滚动跟随由 `useAiAutoScroll` 托管，监听 `wheel` / `touchstart` / `touchmove` 及 `scrollTop` 上移，用户主动回看历史时 0ms 解除贴底锁定，滑回底部 `48px` 内或点击回底后恢复跟随。停止按钮调用同一操作者限定的取消端点并关闭连接；服务端仍需结算和审计。

浏览器原生 `EventSource` 不支持带 JSON 请求体的 POST，因此本链路使用 `fetch` + `eventsource-parser`，显式携带 HttpOnly Cookie、CSRF、租户、幂等键和语言头。旧 `/chat` JSON 接口已移除。`src/types/api.generated.ts` 只能由后端 OpenAPI 生成。

文本附件是本地读取的 UTF-8 `.txt/.md/.log`，单文件上限 8 KiB；问题和附件合并后的后端 prompt 上限是 4000 字符。文件内容随问题发送给已配置的模型，并受现有会话持久化策略约束；该文本附件入口不读取系统业务文件；图片使用独立的受控上传、附件 ID 与能力开关，见[AI 图片对话方案](ai-image-conversation.md)，不通过本地文本拼接发送。用户应先清除密钥和敏感原文。附件仅在成功发送后从编辑器清空，失败时保留供修改重试。

验证入口：`src/api/aiStream.test.ts`、`src/utils/aiMarkdown.test.ts`、`src/utils/aiTextAttachment.test.ts`、`src/composables/useAiChatSession.test.ts`；真实供应商、反向代理缓冲与浏览器断网行为仍需在部署环境联测。
