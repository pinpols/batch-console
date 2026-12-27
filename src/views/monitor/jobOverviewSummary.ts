import { safeParseJson } from '@/utils/safeJson'
import { fmtDatetime } from '@/utils/datetime'

export interface JobOverviewFailure {
  errorCode: string | null
  errorMessage: string | null
  failureClass: string | null
}

export interface JobOverviewMetric {
  key: string
  value: string
  mono?: boolean
  tone?: 'success' | 'danger'
}

export interface JobOverviewSummary {
  failure: JobOverviewFailure | null
  metrics: JobOverviewMetric[]
  sqlPreview: string | null
  triggerType: string | null
  taskType: string | null
}

function asRecord(raw: unknown): Record<string, unknown> | null {
  if (!raw) return null
  const parsed = typeof raw === 'string' ? safeParseJson(raw) : raw
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  return parsed as Record<string, unknown>
}

function pickNonEmptyString(obj: Record<string, unknown> | null, key: string): string | null {
  if (!obj) return null
  const val = obj[key]
  if (typeof val !== 'string') return null
  const trimmed = val.trim()
  return trimmed ? trimmed : null
}

function pickFiniteNumber(obj: Record<string, unknown> | null, key: string): number | null {
  if (!obj) return null
  const val = obj[key]
  if (typeof val === 'number' && Number.isFinite(val)) return val
  return null
}

/** 将作业实例的 resultSummary / paramsSnapshot 提炼为人类可读的执行摘要，避免首屏直接吐原始 JSON */
export function buildJobOverviewSummary(input: {
  resultSummary?: unknown
  paramsSnapshot?: unknown
  failureClass?: string | null
}): JobOverviewSummary {
  const result = asRecord(input.resultSummary)
  const params = asRecord(input.paramsSnapshot)
  const defaultParams = asRecord(params?.defaultParams)

  const errorCode = pickNonEmptyString(result, 'lastErrorCode')
  const errorMessage = pickNonEmptyString(result, 'lastErrorMessage')
  const failureClass = input.failureClass?.trim() || null
  const failure =
    errorCode || errorMessage || failureClass ? { errorCode, errorMessage, failureClass } : null

  const metrics: JobOverviewMetric[] = []
  const successPartitions = pickFiniteNumber(result, 'successPartitions')
  const failedPartitions = pickFiniteNumber(result, 'failedPartitions')
  if (successPartitions != null) {
    metrics.push({
      key: 'successPartitions',
      value: String(successPartitions),
      mono: true,
      tone: successPartitions > 0 ? 'success' : undefined,
    })
  }
  if (failedPartitions != null && failedPartitions > 0) {
    metrics.push({
      key: 'failedPartitions',
      value: String(failedPartitions),
      mono: true,
      tone: 'danger',
    })
  }
  const lastTaskId = pickFiniteNumber(result, 'lastTaskId')
  if (lastTaskId != null) {
    metrics.push({ key: 'lastTaskId', value: `#${lastTaskId}`, mono: true })
  }
  const updatedAt = pickNonEmptyString(result, 'updatedAt')
  if (updatedAt) {
    metrics.push({ key: 'updatedAt', value: fmtDatetime(updatedAt), mono: true })
  }

  const sqlPreview =
    pickNonEmptyString(defaultParams, 'sql') ?? pickNonEmptyString(params, 'sql') ?? null
  const taskType =
    pickNonEmptyString(defaultParams, 'taskType') ?? pickNonEmptyString(params, 'taskType') ?? null
  const triggerType = pickNonEmptyString(params, 'triggerType')

  return { failure, metrics, sqlPreview, triggerType, taskType }
}
