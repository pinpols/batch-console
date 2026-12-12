import type { AxiosRequestConfig } from 'axios'
import { get } from './client'

export type DiagnosisHarnessScenario = 'JOB_FAILED' | 'JOB_STUCK'

export type DiagnosisFactAvailability = 'KNOWN' | 'MISSING' | 'UNKNOWN' | 'EXPIRED'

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
  scenario?: DiagnosisHarnessScenario
  rankingRequested?: boolean
}

/**
 * 拉取作业实例的只读诊断 Harness 快照（默认 rankingRequested=false，零模型调用）。
 * 支持通过 AbortSignal 取消在途请求；使用 _silent 抑制全局错误弹窗，由面板局部降级展示。
 */
export function getJobInstanceDiagnosisHarness(
  instanceId: number | string,
  options: DiagnosisHarnessRequestOptions = {},
  signal?: AbortSignal,
): Promise<DiagnosisHarnessResponse> {
  const params: Record<string, string | boolean> = {
    rankingRequested: options.rankingRequested ?? false,
  }
  if (options.scenario) {
    params.scenario = options.scenario
  }
  const config = {
    _silent: true,
    ...(signal ? { signal } : {}),
  } as AxiosRequestConfig
  return get<DiagnosisHarnessResponse>(
    `/api/console/ops/job-instances/${encodeURIComponent(String(instanceId))}/diagnosis-harness`,
    params,
    config,
  )
}
