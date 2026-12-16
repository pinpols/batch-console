import { ROUTE_PATHS } from '@/constants/routes'
import { ref } from 'vue'
import type { AiCostSummary } from '@/api/ai'

export type AiReferenceObjectType =
  | 'WORKFLOW_RUN'
  | 'JOB_INSTANCE'
  | 'DEAD_LETTER'
  | 'ALERT'
  | 'FILE'
  | 'OUTBOX'
  | 'JOB_DEFINITION'
  | 'APPROVAL'
  | 'WORKER'
  | 'QUEUE'
  | 'FILE_TEMPLATE'

/** 后端 ConsoleAiObjectContextResolver 白名单支持的对象类型。 */
export function isServerObjectContextType(
  type: AiReferenceObjectType | undefined,
): type is 'WORKFLOW_RUN' | 'JOB_INSTANCE' | 'DEAD_LETTER' {
  return type === 'WORKFLOW_RUN' || type === 'JOB_INSTANCE' || type === 'DEAD_LETTER'
}
export type AiAvailabilityState = 'available' | 'disabled' | 'quota_exhausted' | 'rate_limited'

export interface AiObjectReference {
  pageType?: string
  objectType?: AiReferenceObjectType
  objectId?: string
  label: string
  prompt?: string
  targetRoute?: string
  sourcePath?: string
}

export interface AiFullPageHandoff {
  sessionId?: string | null
  prompt?: string
  reference?: AiObjectReference | null
  sourcePath?: string
  sourceLabel?: string
  /** 抽屉已有活跃消息流或正在生成时保持共享会话流不中断，跳过整页重置与重复拉取 */
  preserveLiveStream?: boolean
}

const RATE_LIMIT_COOLDOWN_MS = 60_000

const requestSeq = ref(0)
const activeReference = ref<AiObjectReference | null>(null)
const pendingHandoff = ref<AiFullPageHandoff | null>(null)
const handoffSeq = ref(0)
const activeSessionId = ref('')
const availability = ref<AiAvailabilityState>('available')
const quotaPercent = ref<number | null>(null)
let rateLimitTimer: ReturnType<typeof setTimeout> | null = null
let probeSeq = 0

function clearRateLimitTimer() {
  if (rateLimitTimer) {
    clearTimeout(rateLimitTimer)
    rateLimitTimer = null
  }
}

/** 判断月度用量汇总是否已触及预算限额（含待结算预留金额）。 */
export function isAiQuotaExhausted(summary: AiCostSummary | null | undefined): boolean {
  if (!summary) return false
  const budget = summary.monthlyBudgetUsd
  if (typeof budget !== 'number' || budget <= 0) return false
  const used = typeof summary.estimatedCostUsd === 'number' ? summary.estimatedCostUsd : 0
  const reserved =
    typeof summary.reservedCostUsd === 'number' && summary.reservedCostUsd > 0
      ? summary.reservedCostUsd
      : 0
  return used + reserved >= budget
}

/** 将后端 AiDiagnosisSummaryResponse 的证据/动作目标类型解析为站内白名单路由（自动适配桌面与移动端）。 */
export function resolveAiDiagnosisTargetRoute(
  targetKind: string | null | undefined,
  targetId: string | null | undefined,
  mobile = false,
): string | undefined {
  const kind = targetKind?.trim().toUpperCase()
  const id = targetId?.trim()
  switch (kind) {
    case 'WORKFLOW_RUN':
      if (!id || !/^\d+$/.test(id)) return mobile ? '/m/workflow-runs' : '/monitor/workflow-runs'
      return mobile ? `/m/workflow/run/${id}` : `/monitor/workflow-runs/${id}`
    case 'JOB_INSTANCE':
      if (!id || !/^\d+$/.test(id)) return mobile ? '/m/jobs' : ROUTE_PATHS.jobInstances
      return mobile ? `/m/jobs/${id}` : `/monitor/job-instances/${id}`
    case 'DEAD_LETTER':
      if (mobile) return '/m/outbox'
      return id && /^\d+$/.test(id)
        ? `/observability/queries?tab=deadLetters&deadLetterId=${id}`
        : '/observability/queries?tab=deadLetters'
    case 'TRACE':
      if (!id) return mobile ? '/m/logs' : '/observability/trace'
      return mobile
        ? `/m/logs?traceId=${encodeURIComponent(id)}`
        : `/observability/trace?traceId=${encodeURIComponent(id)}`
    case 'WORKFLOW_DAG':
      if (!id || !/^\d+$/.test(id)) return mobile ? '/m/workflow-runs' : '/workflow/definitions'
      return mobile ? `/m/workflow/${id}` : `/workflow/viewer/${id}`
    case 'DEPENDENCY_WAIT':
      return mobile ? '/m/workflow-runs' : ROUTE_PATHS.schedulerSnapshot
    case 'OUTBOX':
      return mobile ? '/m/outbox' : '/observability/outbox'
    case 'FILES':
      return mobile ? '/m/files' : '/files/list'
    default:
      return undefined
  }
}

/** 解析系统对象的规范详情跳转路由（仅限白名单站内路径），桌面与移动端自动适配。 */
export function resolveAiReferenceRoute(
  reference: AiObjectReference | null | undefined,
  mobile = false,
): string | undefined {
  if (!reference) return undefined
  if (reference.targetRoute && reference.targetRoute.startsWith('/')) {
    return reference.targetRoute
  }
  const id = reference.objectId?.trim()
  if (!id || !/^\d+$/.test(id)) return undefined
  switch (reference.objectType) {
    case 'WORKFLOW_RUN':
      return mobile ? `/m/workflow/run/${id}` : `/monitor/workflow-runs/${id}`
    case 'JOB_INSTANCE':
      return mobile ? `/m/jobs/${id}` : `/monitor/job-instances/${id}`
    case 'DEAD_LETTER':
      return mobile ? '/m/outbox' : `/observability/queries?tab=deadLetters&deadLetterId=${id}`
    case 'ALERT':
      return mobile ? '/m/alerts' : '/observability/alerts?status=OPEN'
    case 'FILE':
      return mobile ? '/m/files' : '/files/list'
    case 'OUTBOX':
      return mobile ? '/m/outbox' : '/observability/outbox?tab=delivery'
    case 'JOB_DEFINITION':
      return mobile ? '/m/jobs' : `/jobs/definitions/${id}`
    case 'APPROVAL':
      return mobile ? '/m/approvals' : '/approvals'
    case 'WORKER':
      return mobile ? '/m/workers' : '/workers/management'
    case 'QUEUE':
      return mobile ? '/m/workers' : '/governance/queues'
    case 'FILE_TEMPLATE':
      return mobile ? '/m/files' : '/files/templates'
    default:
      return undefined
  }
}

function markUnavailable(
  reason: Exclude<AiAvailabilityState, 'available'>,
  cooldownMs = RATE_LIMIT_COOLDOWN_MS,
) {
  clearRateLimitTimer()
  availability.value = reason
  if (reason === 'rate_limited' && cooldownMs > 0) {
    rateLimitTimer = setTimeout(() => {
      rateLimitTimer = null
      if (availability.value === 'rate_limited') {
        availability.value = 'available'
      }
    }, cooldownMs)
  }
}

function resetAvailability() {
  clearRateLimitTimer()
  availability.value = 'available'
}

function syncCostSummary(summary: AiCostSummary | null | undefined) {
  if (!summary) {
    quotaPercent.value = null
    return
  }
  const budget = summary.monthlyBudgetUsd
  if (typeof budget === 'number' && budget > 0) {
    const used = typeof summary.estimatedCostUsd === 'number' ? summary.estimatedCostUsd : 0
    const reserved =
      typeof summary.reservedCostUsd === 'number' && summary.reservedCostUsd > 0
        ? summary.reservedCostUsd
        : 0
    quotaPercent.value = Math.max(0, Math.min(100, Math.round(((used + reserved) / budget) * 100)))
  } else {
    quotaPercent.value = null
  }
  if (isAiQuotaExhausted(summary)) {
    markUnavailable('quota_exhausted')
  } else if (availability.value === 'quota_exhausted') {
    availability.value = 'available'
  }
}

async function probeAvailability(): Promise<AiAvailabilityState> {
  const seq = ++probeSeq
  try {
    const { getAiCostSummary } = await import('@/api/ai')
    const summary = await getAiCostSummary(undefined, { silent: true })
    if (seq !== probeSeq) return availability.value
    syncCostSummary(summary)
    return availability.value
  } catch (error) {
    if (seq !== probeSeq) return availability.value
    if (error && typeof error === 'object') {
      const result = error as {
        code?: string
        response?: { status?: number; data?: { code?: string } }
      }
      const status = result.response?.status
      const code = result.response?.data?.code ?? result.code
      if (
        status === 403 ||
        status === 503 ||
        code === 'FORBIDDEN' ||
        code === 'SERVICE_UNAVAILABLE' ||
        code === 'AI_DISABLED'
      ) {
        markUnavailable('disabled')
      } else if (status === 429 || code === 'RATE_LIMITED') {
        markUnavailable('rate_limited')
      }
    }
    return availability.value
  }
}

function openWithReference(reference: AiObjectReference) {
  if (availability.value !== 'available') return
  activeReference.value = { ...reference }
  requestSeq.value += 1
}

function clearReference() {
  activeReference.value = null
}

function handoffToFullPage(payload: AiFullPageHandoff) {
  pendingHandoff.value = {
    sessionId: payload.sessionId ?? null,
    prompt: payload.prompt ?? '',
    reference: payload.reference ? { ...payload.reference } : null,
    sourcePath: payload.sourcePath,
    sourceLabel: payload.sourceLabel,
    preserveLiveStream: Boolean(payload.preserveLiveStream),
  }
  handoffSeq.value += 1
}

function consumeFullPageHandoff(): AiFullPageHandoff | null {
  const current = pendingHandoff.value
  pendingHandoff.value = null
  return current
}

function syncActiveSession(sessionId: string | null | undefined) {
  activeSessionId.value = sessionId?.trim() ?? ''
}

function resetAll() {
  probeSeq += 1
  activeReference.value = null
  pendingHandoff.value = null
  activeSessionId.value = ''
  quotaPercent.value = null
  resetAvailability()
}

/**
 * 控制台站内「业务页 ↔ AI 抽屉 ↔ 完整会话页」纯内存协同状态与可用性门禁：
 * - 不持久化到 localStorage，切租户或手动清除时立即重置；
 * - 统一感知 AI 开关禁用、月度预算耗尽与限流冷却期，不可用时自动隐藏页面内全部 AI 入口；
 * - 仅传递白名单对象类型、主键 ID、预填问题与站内来源路径，绝不抓取 DOM 或完整日志正文。
 */
export function useAiAssistantStore() {
  return {
    get requestSeq() {
      return requestSeq.value
    },
    get activeReference() {
      return activeReference.value
    },
    get handoffSeq() {
      return handoffSeq.value
    },
    get pendingHandoff() {
      return pendingHandoff.value
    },
    get activeSessionId() {
      return activeSessionId.value
    },
    get availability() {
      return availability.value
    },
    get available() {
      return availability.value === 'available'
    },
    get quotaPercent() {
      return quotaPercent.value
    },
    openWithReference,
    clearReference,
    handoffToFullPage,
    consumeFullPageHandoff,
    syncActiveSession,
    markUnavailable,
    resetAvailability,
    syncCostSummary,
    probeAvailability,
    resetAll,
  }
}
