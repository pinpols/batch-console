export interface AiExtractedEntityLink {
  key: string
  kind: 'workflow-run' | 'job-instance' | 'dead-letter' | 'trace'
  id: string
  to: string
}

const WORKFLOW_RUN_RE =
  /(?:workflowRunId\s*[=:]\s*|工作流运行\s*#|workflow\s+run\s*#)(\d{1,12})\b/gi
const JOB_INSTANCE_RE = /(?:jobInstanceId\s*[=:]\s*|作业实例\s*#|job\s+instance\s*#)(\d{1,12})\b/gi
const DEAD_LETTER_RE =
  /(?:deadLetterId\s*[=:]\s*|死信(?:任务)?\s*#|dead[- ]letter\s*#)(\d{1,12})\b/gi
const TRACE_ID_RE = /(?:traceId|trace_id|链路\s*ID)\s*[=:：]\s*([A-Za-z0-9._-]{8,64})\b/gi

/**
 * 从 AI 助手回复文本中安全提取系统内白名单业务实体直达链接：
 * - 仅识别工作流运行、作业实例、死信任务与 Trace ID，不解析或信任任意外部 URL；
 * - 按路由去重并限制最多返回数量，避免长回复底部堆叠过多胶囊。
 */
export function extractAiMessageEntityLinks(
  content: string,
  options: { mobile?: boolean; maxItems?: number } = {},
): AiExtractedEntityLink[] {
  if (!content) return []
  const mobile = Boolean(options.mobile)
  const maxItems = options.maxItems ?? (mobile ? 3 : 4)
  const seen = new Set<string>()
  const links: AiExtractedEntityLink[] = []

  const pushLink = (kind: AiExtractedEntityLink['kind'], id: string, to: string) => {
    if (links.length >= maxItems || seen.has(to)) return
    seen.add(to)
    links.push({ key: `${kind}:${id}`, kind, id, to })
  }

  for (const match of content.matchAll(WORKFLOW_RUN_RE)) {
    const id = match[1]
    if (id && Number(id) > 0) {
      pushLink(
        'workflow-run',
        id,
        mobile ? `/m/workflow/run/${id}` : `/monitor/workflow-runs/${id}`,
      )
    }
  }
  for (const match of content.matchAll(JOB_INSTANCE_RE)) {
    const id = match[1]
    if (id && Number(id) > 0) {
      pushLink('job-instance', id, mobile ? `/m/jobs/${id}` : `/monitor/job-instances/${id}`)
    }
  }
  for (const match of content.matchAll(DEAD_LETTER_RE)) {
    const id = match[1]
    if (id && Number(id) > 0) {
      pushLink(
        'dead-letter',
        id,
        mobile ? '/m/outbox' : `/observability/queries?tab=deadLetters&deadLetterId=${id}`,
      )
    }
  }
  for (const match of content.matchAll(TRACE_ID_RE)) {
    const id = match[1]
    if (id) {
      const encoded = encodeURIComponent(id)
      pushLink(
        'trace',
        id,
        mobile ? `/m/logs?traceId=${encoded}` : `/observability/trace?traceId=${encoded}`,
      )
    }
  }

  return links
}
