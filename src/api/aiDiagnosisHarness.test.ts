import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockGet = vi.fn()
const mockPost = vi.fn()

vi.mock('./client', () => ({
  get: (...args: unknown[]) => mockGet(...args),
  post: (...args: unknown[]) => mockPost(...args),
}))

import {
  getDeadLetterDiagnosisHarness,
  getFileRecordDiagnosisHarness,
  getJobInstanceDiagnosisHarness,
  getWorkflowRunDiagnosisHarness,
  requestDeadLetterDiagnosisRanking,
  requestFileRecordDiagnosisRanking,
  requestJobInstanceDiagnosisRanking,
  requestWorkflowRunDiagnosisRanking,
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

describe('workflowRunDiagnosisHarness', () => {
  beforeEach(() => {
    mockGet.mockReset()
    mockPost.mockReset()
  })

  it('以只读 GET 调用工作流诊断接口并透传 tenantId 与 AbortSignal', async () => {
    const payload = makeResponse({ scenario: 'WORKFLOW_RUN' })
    mockGet.mockResolvedValueOnce(payload)
    const controller = new AbortController()

    const result = await getWorkflowRunDiagnosisHarness(
      991207,
      { tenantId: 'ta' },
      controller.signal,
    )

    expect(result).toEqual(payload)
    expect(mockGet).toHaveBeenCalledWith(
      '/api/console/ops/workflow-runs/991207/diagnosis-harness',
      { tenantId: 'ta' },
      { _silent: true, signal: controller.signal },
    )
  })

  it('以 CSRF 保护的 POST 调用工作流诊断排序子路径并携带 Idempotency-Key', async () => {
    const payload = makeResponse({ scenario: 'WORKFLOW_RUN', modelInvoked: true })
    mockPost.mockResolvedValueOnce(payload)

    const result = await requestWorkflowRunDiagnosisRanking(991207, { tenantId: 'ta' })

    expect(result).toEqual(payload)
    expect(mockPost).toHaveBeenCalledWith(
      '/api/console/ops/workflow-runs/991207/diagnosis-harness/ranking',
      null,
      {
        params: { tenantId: 'ta' },
        _silent: true,
        headers: { 'Idempotency-Key': expect.any(String) },
      },
    )
  })

  it('以只读 GET 与 POST ranking 分别调用死信与文件/DQ 诊断接口', async () => {
    mockGet.mockResolvedValueOnce(makeResponse({ scenario: 'DEAD_LETTER' }))
    mockPost.mockResolvedValueOnce(makeResponse({ scenario: 'DEAD_LETTER', modelInvoked: true }))
    mockGet.mockResolvedValueOnce(makeResponse({ scenario: 'FILE_PIPELINE' }))
    mockPost.mockResolvedValueOnce(makeResponse({ scenario: 'FILE_PIPELINE', modelInvoked: true }))

    await getDeadLetterDiagnosisHarness(189, { tenantId: 'ta' })
    await requestDeadLetterDiagnosisRanking(189, { tenantId: 'ta' })
    await getFileRecordDiagnosisHarness(15713, { tenantId: 'default-tenant' })
    await requestFileRecordDiagnosisRanking(15713, { tenantId: 'default-tenant' })

    expect(mockGet).toHaveBeenNthCalledWith(
      1,
      '/api/console/ops/dead-letters/189/diagnosis-harness',
      { tenantId: 'ta' },
      { _silent: true },
    )
    expect(mockPost).toHaveBeenNthCalledWith(
      1,
      '/api/console/ops/dead-letters/189/diagnosis-harness/ranking',
      null,
      {
        params: { tenantId: 'ta' },
        _silent: true,
        headers: { 'Idempotency-Key': expect.any(String) },
      },
    )
    expect(mockGet).toHaveBeenNthCalledWith(
      2,
      '/api/console/ops/files/15713/diagnosis-harness',
      { tenantId: 'default-tenant' },
      { _silent: true },
    )
    expect(mockPost).toHaveBeenNthCalledWith(
      2,
      '/api/console/ops/files/15713/diagnosis-harness/ranking',
      null,
      {
        params: { tenantId: 'default-tenant' },
        _silent: true,
        headers: { 'Idempotency-Key': expect.any(String) },
      },
    )
  })
})
