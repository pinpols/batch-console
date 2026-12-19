import type { AxiosRequestConfig } from 'axios'
import { get, post } from './client'
import { createIdempotencyKey } from '@/utils/idempotency'
import { readActiveTenantId } from '@/utils/tenantContext'

export type DiagnosisHarnessScenario =
  | 'JOB_FAILED'
  | 'JOB_STUCK'
  | 'WORKFLOW_RUN'
  | 'DEAD_LETTER'
  | 'FILE_PIPELINE'
  | 'CONFIG_RELEASE_DIFF'
  | 'DAILY_HANDOVER'

export type DiagnosisHarnessTargetType =
  | 'JOB_INSTANCE'
  | 'WORKFLOW_RUN'
  | 'DEAD_LETTER'
  | 'FILE_RECORD'
  | 'CONFIG_RELEASE'
  | 'DAILY_REPORT'

export type DiagnosisFeedbackRating = 'HELPFUL' | 'NOT_HELPFUL'

export type DiagnosisFeedbackReasonCode =
  | 'ACCURATE_ROOT_CAUSE'
  | 'USEFUL_CHECK_ORDER'
  | 'MISSED_EVIDENCE'
  | 'INCORRECT_RANKING'
  | 'STALE_SNAPSHOT'
  | 'OTHER'

export interface DiagnosisFeedbackRequest {
  scenario: DiagnosisHarnessScenario
  targetType: DiagnosisHarnessTargetType
  snapshotRef: string
  rating: DiagnosisFeedbackRating
  reasonCode: DiagnosisFeedbackReasonCode
  modelInvoked: boolean
  degraded: boolean
}

export interface DiagnosisFeedbackResponse {
  recorded: boolean
  snapshotRef: string
  rating: DiagnosisFeedbackRating
  reasonCode: DiagnosisFeedbackReasonCode
  recordedAt: string
}

export interface DiagnosisGovernanceSummaryResponse {
  month: string
  cost: {
    month: string
    requestCount: number
    promptTokens: number
    completionTokens: number
    estimatedCostUsd: number
    reservedCostUsd: number
    monthlyBudgetUsd: number
    costBasis: string
  }
  feedback: {
    totalFeedback: number
    helpfulCount: number
    notHelpfulCount: number
    helpfulRate: number | null
    modelInvokedCount: number
    degradedCount: number
    byScenario: Array<{
      scenario: string
      totalFeedback: number
      helpfulCount: number
      notHelpfulCount: number
      modelInvokedCount: number
      degradedCount: number
    }>
    topReasons: Array<{
      reasonCode: string
      count: number
    }>
  }
  audit: {
    totalEvents: number
    approvedCount: number
    rejectedCount: number
    failedCount: number
    byDecision: Array<{
      decision: string
      count: number
    }>
  }
}

export type DiagnosisFactAvailability =
  | 'KNOWN'
  | 'NOT_COLLECTED'
  | 'UNAUTHORIZED'
  | 'TIMED_OUT'
  | 'STALE'
  | 'CONFLICT'
  | 'MISSING'
  | 'UNKNOWN'
  | 'EXPIRED'

export interface DiagnosisHarnessFact {
  id: string
  code: string
  availability: DiagnosisFactAvailability
  value: string | null
  source: string | null
  observedAt: string | null
  collectedAt: string | null
  validUntil: string | null
}

export interface DiagnosisHarnessFinding {
  id: string
  code: string
  evidenceRefs: string[]
  confirmed: boolean
}

export interface DiagnosisHarnessCheck {
  id: string
  code: string
  requiredRefs: string[]
  mandatory: boolean
}

export interface DiagnosisRecoveryGuidanceItem {
  code: string
  risk: string
  forbidBlindRetry: boolean
  verifyFirst: string
  recommendedAction: string
  impactScope: string
}

export interface DiagnosisHarnessResponse {
  available: boolean
  schemaVersion: string | null
  scenario: string | null
  snapshotRef: string | null
  collectedAt: string | null
  validUntil: string | null
  facts: DiagnosisHarnessFact[]
  findings: DiagnosisHarnessFinding[]
  recoveryGuidance?: DiagnosisRecoveryGuidanceItem[]
  orderedChecks: DiagnosisHarnessCheck[]
  matchedKnowledgeRefs: string[]
  degraded: boolean
  degradationReason: string | null
  modelInvoked: boolean
}

export interface DiagnosisHarnessRequestOptions {
  tenantId?: string
  scenario?: DiagnosisHarnessScenario
  compareReleaseId?: number | string | null
  bizDate?: string | null
}

const HARNESS_URL_PREFIX = '/api/console/ops/job-instances'
const WORKFLOW_HARNESS_URL_PREFIX = '/api/console/ops/workflow-runs'
const DEAD_LETTER_HARNESS_URL_PREFIX = '/api/console/ops/dead-letters'
const FILE_HARNESS_URL_PREFIX = '/api/console/ops/files'
const CONFIG_RELEASE_HARNESS_URL_PREFIX = '/api/console/ops/config-releases'
const DAILY_HANDOVER_HARNESS_URL = '/api/console/ops/daily-handover/diagnosis-harness'
const DIAGNOSIS_FEEDBACK_URL = '/api/console/ops/diagnosis-harness/feedback'
const DIAGNOSIS_SUMMARY_URL = '/api/console/ops/diagnosis-harness/summary'

function resolveActiveTenantId(): string {
  try {
    return readActiveTenantId()?.trim() ?? ''
  } catch {
    return ''
  }
}

function buildHarnessParams(options: DiagnosisHarnessRequestOptions): Record<string, string> {
  const params: Record<string, string> = {}
  const resolvedTenantId = options.tenantId?.trim() || resolveActiveTenantId()
  if (resolvedTenantId) {
    params.tenantId = resolvedTenantId
  }
  if (options.scenario) {
    params.scenario = options.scenario
  }
  return params
}

/**
 * 拉取作业实例的只读诊断 Harness 快照（零模型调用、零预算预留）。
 * 支持通过 AbortSignal 取消在途请求；使用 _silent 抑制全局错误弹窗，由面板局部降级展示。
 */
export function getJobInstanceDiagnosisHarness(
  instanceId: number | string,
  options: DiagnosisHarnessRequestOptions = {},
  signal?: AbortSignal,
): Promise<DiagnosisHarnessResponse> {
  const params = buildHarnessParams(options)
  const config = {
    _silent: true,
    ...(signal ? { signal } : {}),
  } as AxiosRequestConfig
  const url = `${HARNESS_URL_PREFIX}/${encodeURIComponent(String(instanceId))}/diagnosis-harness`
  return get<DiagnosisHarnessResponse>(url, params, config)
}

/**
 * 触发受门控的候选检查项排序（POST，CSRF 双提交保护 + 幂等键 fail-closed）。
 * 该请求会外发模型并预留租户月度预算，禁止改为 GET；每次点击生成新的 Idempotency-Key，网络重试须复用同一键。
 * 失败或降级时由后端返回模板事实卡。
 */
export function requestJobInstanceDiagnosisRanking(
  instanceId: number | string,
  options: DiagnosisHarnessRequestOptions = {},
  signal?: AbortSignal,
): Promise<DiagnosisHarnessResponse> {
  const params = buildHarnessParams(options)
  const config = {
    params,
    _silent: true,
    headers: { 'Idempotency-Key': createIdempotencyKey() },
    ...(signal ? { signal } : {}),
  } as AxiosRequestConfig
  const url = `${HARNESS_URL_PREFIX}/${encodeURIComponent(String(instanceId))}/diagnosis-harness/ranking`
  return post<DiagnosisHarnessResponse>(url, null, config)
}

/**
 * 拉取工作流运行的只读诊断 Harness 快照（零模型调用、零预算预留）。
 */
export function getWorkflowRunDiagnosisHarness(
  workflowRunId: number | string,
  options: DiagnosisHarnessRequestOptions = {},
  signal?: AbortSignal,
): Promise<DiagnosisHarnessResponse> {
  const params = buildHarnessParams({ tenantId: options.tenantId })
  const config = {
    _silent: true,
    ...(signal ? { signal } : {}),
  } as AxiosRequestConfig
  const url = `${WORKFLOW_HARNESS_URL_PREFIX}/${encodeURIComponent(String(workflowRunId))}/diagnosis-harness`
  return get<DiagnosisHarnessResponse>(url, params, config)
}

/**
 * 触发工作流运行诊断的可选 AI 辅助排序（POST，CSRF 双提交保护 + 幂等键 fail-closed）。
 */
export function requestWorkflowRunDiagnosisRanking(
  workflowRunId: number | string,
  options: DiagnosisHarnessRequestOptions = {},
  signal?: AbortSignal,
): Promise<DiagnosisHarnessResponse> {
  const params = buildHarnessParams({ tenantId: options.tenantId })
  const config = {
    params,
    _silent: true,
    headers: { 'Idempotency-Key': createIdempotencyKey() },
    ...(signal ? { signal } : {}),
  } as AxiosRequestConfig
  const url = `${WORKFLOW_HARNESS_URL_PREFIX}/${encodeURIComponent(String(workflowRunId))}/diagnosis-harness/ranking`
  return post<DiagnosisHarnessResponse>(url, null, config)
}

/** 拉取死信任务的只读诊断 Harness 快照（零模型调用、零预算预留）。 */
export function getDeadLetterDiagnosisHarness(
  deadLetterId: number | string,
  options: DiagnosisHarnessRequestOptions = {},
  signal?: AbortSignal,
): Promise<DiagnosisHarnessResponse> {
  const params = buildHarnessParams({ tenantId: options.tenantId })
  const config = {
    _silent: true,
    ...(signal ? { signal } : {}),
  } as AxiosRequestConfig
  const url = `${DEAD_LETTER_HARNESS_URL_PREFIX}/${encodeURIComponent(String(deadLetterId))}/diagnosis-harness`
  return get<DiagnosisHarnessResponse>(url, params, config)
}

/** 触发死信任务诊断的可选 AI 辅助排序（POST，CSRF 双提交保护 + 幂等键 fail-closed）。 */
export function requestDeadLetterDiagnosisRanking(
  deadLetterId: number | string,
  options: DiagnosisHarnessRequestOptions = {},
  signal?: AbortSignal,
): Promise<DiagnosisHarnessResponse> {
  const params = buildHarnessParams({ tenantId: options.tenantId })
  const config = {
    params,
    _silent: true,
    headers: { 'Idempotency-Key': createIdempotencyKey() },
    ...(signal ? { signal } : {}),
  } as AxiosRequestConfig
  const url = `${DEAD_LETTER_HARNESS_URL_PREFIX}/${encodeURIComponent(String(deadLetterId))}/diagnosis-harness/ranking`
  return post<DiagnosisHarnessResponse>(url, null, config)
}

/** 拉取文件流水线与数据质量的只读诊断 Harness 快照（零模型调用、零预算预留）。 */
export function getFileRecordDiagnosisHarness(
  fileId: number | string,
  options: DiagnosisHarnessRequestOptions = {},
  signal?: AbortSignal,
): Promise<DiagnosisHarnessResponse> {
  const params = buildHarnessParams({ tenantId: options.tenantId })
  const config = {
    _silent: true,
    ...(signal ? { signal } : {}),
  } as AxiosRequestConfig
  const url = `${FILE_HARNESS_URL_PREFIX}/${encodeURIComponent(String(fileId))}/diagnosis-harness`
  return get<DiagnosisHarnessResponse>(url, params, config)
}

/** 触发文件流水线诊断的可选 AI 辅助排序（POST，CSRF 双提交保护 + 幂等键 fail-closed）。 */
export function requestFileRecordDiagnosisRanking(
  fileId: number | string,
  options: DiagnosisHarnessRequestOptions = {},
  signal?: AbortSignal,
): Promise<DiagnosisHarnessResponse> {
  const params = buildHarnessParams({ tenantId: options.tenantId })
  const config = {
    params,
    _silent: true,
    headers: { 'Idempotency-Key': createIdempotencyKey() },
    ...(signal ? { signal } : {}),
  } as AxiosRequestConfig
  const url = `${FILE_HARNESS_URL_PREFIX}/${encodeURIComponent(String(fileId))}/diagnosis-harness/ranking`
  return post<DiagnosisHarnessResponse>(url, null, config)
}

/** 拉取配置发布单差异与 dry-run 只读诊断快照（H08，零模型调用，不改变审批或发布判定）。 */
export function getConfigReleaseDiagnosisHarness(
  releaseId: number | string,
  options: DiagnosisHarnessRequestOptions = {},
  signal?: AbortSignal,
): Promise<DiagnosisHarnessResponse> {
  const params = buildHarnessParams({ tenantId: options.tenantId })
  if (options.compareReleaseId != null && String(options.compareReleaseId).trim()) {
    params.compareReleaseId = String(options.compareReleaseId).trim()
  }
  const config = {
    _silent: true,
    ...(signal ? { signal } : {}),
  } as AxiosRequestConfig
  const url = `${CONFIG_RELEASE_HARNESS_URL_PREFIX}/${encodeURIComponent(String(releaseId))}/diagnosis-harness`
  return get<DiagnosisHarnessResponse>(url, params, config)
}

/** 触发配置发布单诊断的可选 AI 辅助排序（H08，POST + CSRF + Idempotency-Key）。 */
export function requestConfigReleaseDiagnosisRanking(
  releaseId: number | string,
  options: DiagnosisHarnessRequestOptions = {},
  signal?: AbortSignal,
): Promise<DiagnosisHarnessResponse> {
  const params = buildHarnessParams({ tenantId: options.tenantId })
  if (options.compareReleaseId != null && String(options.compareReleaseId).trim()) {
    params.compareReleaseId = String(options.compareReleaseId).trim()
  }
  const config = {
    params,
    _silent: true,
    headers: { 'Idempotency-Key': createIdempotencyKey() },
    ...(signal ? { signal } : {}),
  } as AxiosRequestConfig
  const url = `${CONFIG_RELEASE_HARNESS_URL_PREFIX}/${encodeURIComponent(String(releaseId))}/diagnosis-harness/ranking`
  return post<DiagnosisHarnessResponse>(url, null, config)
}

/** 拉取运行日报与交接摘要只读诊断快照（H09，零模型调用，不写入交付报表文件）。 */
export function getDailyHandoverDiagnosisHarness(
  options: DiagnosisHarnessRequestOptions = {},
  signal?: AbortSignal,
): Promise<DiagnosisHarnessResponse> {
  const params = buildHarnessParams({ tenantId: options.tenantId })
  if (options.bizDate?.trim()) {
    params.bizDate = options.bizDate.trim()
  }
  const config = {
    _silent: true,
    ...(signal ? { signal } : {}),
  } as AxiosRequestConfig
  return get<DiagnosisHarnessResponse>(DAILY_HANDOVER_HARNESS_URL, params, config)
}

/** 触发运行日报交接诊断的可选 AI 辅助排序（H09，POST + CSRF + Idempotency-Key）。 */
export function requestDailyHandoverDiagnosisRanking(
  options: DiagnosisHarnessRequestOptions = {},
  signal?: AbortSignal,
): Promise<DiagnosisHarnessResponse> {
  const params = buildHarnessParams({ tenantId: options.tenantId })
  if (options.bizDate?.trim()) {
    params.bizDate = options.bizDate.trim()
  }
  const config = {
    params,
    _silent: true,
    headers: { 'Idempotency-Key': createIdempotencyKey() },
    ...(signal ? { signal } : {}),
  } as AxiosRequestConfig
  return post<DiagnosisHarnessResponse>(`${DAILY_HANDOVER_HARNESS_URL}/ranking`, null, config)
}

/** 提交结构化诊断有效性反馈（H10，仅传受控枚举与脱敏 snapshotRef，不采集自由文本）。 */
export function submitDiagnosisFeedback(
  payload: DiagnosisFeedbackRequest,
  tenantId?: string,
): Promise<DiagnosisFeedbackResponse> {
  const params = buildHarnessParams({ tenantId })
  const config = {
    params,
    _silent: true,
    headers: { 'Idempotency-Key': createIdempotencyKey() },
  } as AxiosRequestConfig
  return post<DiagnosisFeedbackResponse>(DIAGNOSIS_FEEDBACK_URL, payload, config)
}

/** 拉取单租户月度 AI 成本、诊断质量与审计决策治理聚合（H11，仅管理员/租户管理员/审计员）。 */
export function getDiagnosisGovernanceSummary(
  options: { tenantId?: string; month?: string } = {},
  signal?: AbortSignal,
): Promise<DiagnosisGovernanceSummaryResponse> {
  const params = buildHarnessParams({ tenantId: options.tenantId })
  if (options.month?.trim()) {
    params.month = options.month.trim()
  }
  const config = {
    _silent: true,
    ...(signal ? { signal } : {}),
  } as AxiosRequestConfig
  return get<DiagnosisGovernanceSummaryResponse>(DIAGNOSIS_SUMMARY_URL, params, config)
}
