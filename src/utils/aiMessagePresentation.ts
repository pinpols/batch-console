import type { AiChatMessage } from '@/composables/useAiChatSession'
import type { AiObjectReference } from '@/types/aiAssistant'

const REJECTION_KEYS = {
  REJECTED_SCOPE: 'aiChat.rejection.scope',
  REJECTED_AUTH: 'aiChat.rejection.auth',
  REJECTED_DISABLED: 'aiChat.rejection.disabled',
  REJECTED_SAFETY: 'aiChat.rejection.safety',
  REJECTED_BUDGET: 'aiChat.rejection.budget',
} as const

export function aiMessageBody(message: AiChatMessage, translate: (key: string) => string): string {
  if (message.role !== 'assistant') return message.content
  if (message.decision && message.decision in REJECTION_KEYS) {
    return translate(REJECTION_KEYS[message.decision as keyof typeof REJECTION_KEYS])
  }
  if (message.decision === 'FAILED' || message.status === 'FAILED') {
    return translate('aiChat.turnFailed')
  }
  if (message.status === 'REJECTED') return translate('aiChat.turnRejected')
  if (message.status === 'IN_PROGRESS' && !message.content) return translate('aiChat.turnPending')
  return message.content
}

export function formatAiModelBadge(raw: string): string {
  const withoutProvider = raw.includes(':') ? raw.slice(raw.indexOf(':') + 1) : raw
  return withoutProvider.replace(/-\d{6,}$/, '').replace(/-economy$/i, '')
}

/**
 * 从首轮提问或后端原始截断标题中提炼简洁易扫读的会话标题：
 * - 剥离「请结合当前/控制台「页面名」页面，...」等模板客套前缀，将页面名提炼为前置标签；
 * - 对长链路 ID 仅保留前 8 位摘要；
 * - 按自然语义标点截断，避免整列历史会话全部以「请结合当前…」开头难以区分。
 */
export function refineAiConversationTitle(rawTitle: string, maxChars = 24): string {
  const normalized = rawTitle
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[#*`>]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
  if (!normalized) return ''

  let prefix = ''
  let body = normalized

  // 1) 提取「请结合当前/控制台「页面名」页面，...」中的页面主题
  const pageMatch =
    /^(?:请)?(?:结合|基于|针对|围绕)(?:当前|控制台)?(?:的)?[「『"']([^」』"']{2,16})[」』"'](?:页面|视图|模块)?[，,：:\s]*(.*)$/.exec(
      body,
    )
  if (pageMatch) {
    prefix = pageMatch[1].trim()
    body = pageMatch[2].trim()
  } else {
    // 2) 提取长链路 ID（如 32 位 traceId），压缩为前 8 位
    const traceMatch =
      /^(?:请)?(?:结合|排查|查看|分析)?(?:链路\s*ID|traceId|trace_id)\s*[=:：]?\s*([A-Za-z0-9_-]{8,64})[，,：:\s]*(.*)$/i.exec(
        body,
      )
    if (traceMatch) {
      prefix = `链路 ${traceMatch[1].slice(0, 8)}`
      body = traceMatch[2].trim()
    }
  }

  // 3) 去掉常见客套引导词，让核心意图直出
  body = body
    .replace(
      /^(?:请)?(?:帮我|帮忙)?(?:结合当前租户|针对当前租户|结合当前状态|结合实时数据)?(?:汇总|梳理|分析|说明|解释|排查|检查|查看|列出|总结)(?:一下|当前租户)?(?:最常见的|最近的|当前的|一下)?\s*/,
      '',
    )
    .replace(/^(?:当前租户有?\s*)?/, '')
    .replace(/[。？！?!]+$/, '')
    .trim()

  const combined =
    prefix && body && !body.startsWith(prefix)
      ? `${prefix} · ${body}`
      : prefix || body || normalized

  if (combined.length <= maxChars) return combined
  // 优先在自然标点处截断，减少半截断词
  const slice = combined.slice(0, maxChars)
  const punctIdx = Math.max(
    slice.lastIndexOf('，'),
    slice.lastIndexOf('、'),
    slice.lastIndexOf('；'),
    slice.lastIndexOf(','),
  )
  if (punctIdx >= Math.floor(maxChars * 0.55)) {
    return `${slice.slice(0, punctIdx).trim()}…`
  }
  return `${slice.trim()}…`
}

export function displayAiConversationTitle(
  rawTitle: string | null | undefined,
  translate: (key: string) => string,
): string {
  const trimmed = rawTitle?.trim()
  if (!trimmed || trimmed === 'AI conversation') return translate('aiChat.tabChat')
  return refineAiConversationTitle(trimmed, 24) || trimmed
}

export function inferAiConversationPageGroup(
  title: string | null | undefined,
  translate: (key: string) => string,
): string {
  const text = (title || '').toLowerCase()
  if (/工作流|workflow|dag/.test(text)) return translate('aiChat.historyPageWorkflow')
  if (/告警|alert|outbox|死信|dead|链路|trace/.test(text))
    return translate('aiChat.historyPageAlerts')
  if (/文件|file|模板|导入|import/.test(text)) return translate('aiChat.historyPageFiles')
  if (/作业|job|分片|批次日|队列|worker|调度/.test(text)) return translate('aiChat.historyPageJobs')
  if (/控制面板|日批|今日|ops/.test(text)) return translate('aiChat.historyPageOps')
  return translate('aiChat.historyPageGeneral')
}

export function formatAiRelativeAge(
  iso: string | null | undefined,
  translate: (key: string) => string,
): string {
  if (!iso) return ''
  const ts = Date.parse(iso)
  if (Number.isNaN(ts)) return ''
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60_000))
  if (diffMin < 1) return translate('aiChat.historyTimeJustNow')
  if (diffMin < 60) return `${diffMin}m`
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return `${diffHour}h`
  return `${Math.floor(diffHour / 24)}d`
}

export function formatAiConversationTime(iso?: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const now = new Date()
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  const pad = (n: number) => String(n).padStart(2, '0')
  if (sameDay) return `${pad(d.getHours())}:${pad(d.getMinutes())}`
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function resolveAiLauncherHandoffReference(input: {
  referencedObject: AiObjectReference | null
  mode: 'system' | 'page'
  effectiveRunId?: number
  effectiveJobId?: number
  capturedPageType?: string
  capturedPageLabel: string
  translate: (key: string, params?: Record<string, unknown>) => string
}): AiObjectReference | null {
  if (input.referencedObject || input.mode !== 'page') return input.referencedObject
  if (input.effectiveRunId) {
    return {
      pageType: 'workflow-run',
      objectType: 'WORKFLOW_RUN',
      objectId: String(input.effectiveRunId),
      label: input.translate('aiDiag.evWorkflowRun', { id: input.effectiveRunId }),
    }
  }
  if (input.effectiveJobId) {
    return {
      pageType: 'job-instance',
      objectType: 'JOB_INSTANCE',
      objectId: String(input.effectiveJobId),
      label: input.translate('aiPanel.entityJobInstance', { id: input.effectiveJobId }),
    }
  }
  if (input.capturedPageType === 'ops-summary') {
    return { pageType: 'ops-summary', label: input.capturedPageLabel }
  }
  return null
}
