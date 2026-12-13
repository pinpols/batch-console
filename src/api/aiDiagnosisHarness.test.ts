import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockGet = vi.fn()
const mockPost = vi.fn()

vi.mock('./client', () => ({
  get: (...args: unknown[]) => mockGet(...args),
  post: (...args: unknown[]) => mockPost(...args),
}))

import {
  getJobInstanceDiagnosisHarness,
  requestJobInstanceDiagnosisRanking,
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
    mockPost.mockReset()
  })

  it('默认以 _silent=true 调用只读诊断接口且不携带排序参数', async () => {
    const payload = makeResponse()
    mockGet.mockResolvedValueOnce(payload)

    const result = await getJobInstanceDiagnosisHarness(42)

    expect(result).toEqual(payload)
    expect(mockGet).toHaveBeenCalledWith(
      '/api/console/ops/job-instances/42/diagnosis-harness',
      {},
      { _silent: true },
    )
    expect(mockPost).not.toHaveBeenCalled()
  })

  it('透传 tenantId、scenario 与 AbortSignal 并对 instanceId 编码', async () => {
    const payload = makeResponse({ scenario: 'JOB_STUCK' })
    mockGet.mockResolvedValueOnce(payload)
    const controller = new AbortController()

    await getJobInstanceDiagnosisHarness(
      'inst/99',
      { tenantId: 'dev-console-demo', scenario: 'JOB_STUCK' },
      controller.signal,
    )

    expect(mockGet).toHaveBeenCalledWith(
      '/api/console/ops/job-instances/inst%2F99/diagnosis-harness',
      { tenantId: 'dev-console-demo', scenario: 'JOB_STUCK' },
      { _silent: true, signal: controller.signal },
    )
  })
})

describe('requestJobInstanceDiagnosisRanking', () => {
  beforeEach(() => {
    mockGet.mockReset()
    mockPost.mockReset()
  })

  it('以 CSRF 保护的 POST 调用排序子路径并透传 scenario', async () => {
    const payload = makeResponse({ modelInvoked: true, orderedChecks: [] })
    mockPost.mockResolvedValueOnce(payload)
    const controller = new AbortController()

    const result = await requestJobInstanceDiagnosisRanking(
      'inst/77',
      { scenario: 'JOB_FAILED' },
      controller.signal,
    )

    expect(result).toEqual(payload)
    expect(mockPost).toHaveBeenCalledWith(
      '/api/console/ops/job-instances/inst%2F77/diagnosis-harness/ranking',
      null,
      {
        params: { scenario: 'JOB_FAILED' },
        _silent: true,
        headers: { 'Idempotency-Key': expect.any(String) },
        signal: controller.signal,
      },
    )
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('未指定 scenario 时不发送查询参数', async () => {
    mockPost.mockResolvedValueOnce(makeResponse())

    await requestJobInstanceDiagnosisRanking(42)

    expect(mockPost).toHaveBeenCalledWith(
      '/api/console/ops/job-instances/42/diagnosis-harness/ranking',
      null,
      {
        params: {},
        _silent: true,
        headers: { 'Idempotency-Key': expect.any(String) },
      },
    )
  })
})
