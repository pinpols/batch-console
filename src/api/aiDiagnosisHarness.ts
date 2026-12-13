import type { AxiosRequestConfig } from 'axios'
import { get, post } from './client'
import { createIdempotencyKey } from '@/utils/idempotency'
import { readActiveTenantId } from '@/utils/tenantContext'

export type DiagnosisHarnessScenario =
  'JOB_FAILED' | 'JOB_STUCK' | 'WORKFLOW_RUN' | 'DEAD_LETTER' | 'FILE_PIPELINE'

export type DiagnosisHarnessTargetType =
  'JOB_INSTANCE' | 'WORKFLOW_RUN' | 'DEAD_LETTER' | 'FILE_RECORD'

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

export interface DiagnosisHarnessResponse {
  available: boolean
  schemaVersion: string | null
  scenario: string | null
  snapshotRef: string | null
  collectedAt: string | null
  validUntil: string | null
  facts: DiagnosisHarnessFact[]
  findings: DiagnosisHarnessFinding[]
  orderedChecks: DiagnosisHarnessCheck[]
  matchedKnowledgeRefs: string[]
  degraded: boolean
  degradationReason: string | null
  modelInvoked: boolean
}

export interface DiagnosisHarnessRequestOptions {
  tenantId?: string
  scenario?: DiagnosisHarnessScenario
}

const HARNESS_URL_PREFIX = '/api/console/ops/job-instances'
const WORKFLOW_HARNESS_URL_PREFIX = '/api/console/ops/workflow-runs'
const DEAD_LETTER_HARNESS_URL_PREFIX = '/api/console/ops/dead-letters'
const FILE_HARNESS_URL_PREFIX = '/api/console/ops/files'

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
