import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockGet = vi.fn()

vi.mock('./client', () => ({
  get: (...args: unknown[]) => mockGet(...args),
}))

import {
  getJobInstanceDiagnosisHarness,
  type DiagnosisHarnessResponse,
} from './aiDiagnosisHarness'

function makeResponse(overrides: Partial<DiagnosisHarnessResponse> = {}): DiagnosisHarnessResponse {
  return {
    available: true,
    schemaVersion: '1.0',
    scenario: 'JOB_FAILED',
    snapshotRef: 'snap-101',
    collectedAt: '2026-12-12T08:00:00Z',
    validUntil: '2026-12-12T08:05:00Z',
    facts: [],
    findings: [],
    orderedChecks: [],
    matchedKnowledgeRefs: [],
    degraded: false,
    degradationReason: null,
    modelInvoked: false,
    ...overrides,
  }
}

describe('getJobInstanceDiagnosisHarness', () => {
  beforeEach(() => {
    mockGet.mockReset()
  })

  it('默认以 rankingRequested=false、_silent=true 调用只读诊断接口', async () => {
    const payload = makeResponse()
    mockGet.mockResolvedValueOnce(payload)

    const result = await getJobInstanceDiagnosisHarness(42)

    expect(result).toEqual(payload)
    expect(mockGet).toHaveBeenCalledWith(
      '/api/console/ops/job-instances/42/diagnosis-harness',
      { rankingRequested: false },
      { _silent: true },
    )
  })

  it('透传 scenario、rankingRequested 与 AbortSignal 并对 instanceId 编码', async () => {
    const payload = makeResponse({ scenario: 'JOB_STUCK' })
    mockGet.mockResolvedValueOnce(payload)
    const controller = new AbortController()

    await getJobInstanceDiagnosisHarness(
      'inst/99',
      { scenario: 'JOB_STUCK', rankingRequested: false },
      controller.signal,
    )

    expect(mockGet).toHaveBeenCalledWith(
      '/api/console/ops/job-instances/inst%2F99/diagnosis-harness',
      { rankingRequested: false, scenario: 'JOB_STUCK' },
      { _silent: true, signal: controller.signal },
    )
  })
})
