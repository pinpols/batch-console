import type { AiChatMessage } from '@/composables/useAiChatSession'
import type { AiObjectReference } from '@/stores/aiAssistant'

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

export function displayAiConversationTitle(
  rawTitle: string | null | undefined,
  translate: (key: string) => string,
): string {
  const trimmed = rawTitle?.trim()
  if (!trimmed || trimmed === 'AI conversation') return translate('aiChat.tabChat')
  return trimmed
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
