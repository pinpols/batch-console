import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  queryAuditsPage,
  queryDeadLettersPage,
  queryExecutionLogsPage,
  queryOutboxDeliveriesPage,
  queryOutboxRetriesPage,
  queryRetriesPage,
  replayDeadLetter,
} from './observabilityQueries'

vi.mock('./client', () => ({
  get: vi.fn(),
  post: vi.fn(),
}))

import { get, post } from './client'

const mockedGet = vi.mocked(get)
const mockedPost = vi.mocked(post)

describe('queryAuditsPage 文件 ID', () => {
  it.each(['9223372036854775807', 'abc', 0])('将 %s 原样传到查询请求', async (fileId) => {
    vi.mocked(get).mockResolvedValue({ items: [], total: 0 })
    await queryAuditsPage('tenant-a', 1, 15, { fileId })
    expect(get).toHaveBeenLastCalledWith('/api/console/queries/audits', {
      tenantId: 'tenant-a',
      pageNo: 1,
      pageSize: 15,
      fileId,
    })
  })
})

describe('observabilityQueries replayDeadLetter', () => {
  beforeEach(() => mockedPost.mockReset())

  it('sends operator, reason, confirmation, and evidence for verified external outcomes', async () => {
    mockedPost.mockResolvedValue('approval-1')

    await replayDeadLetter(
      'tenant-a',
      42,
      'checked incident INC-12',
      {
        externalActionVerifiedNotExecuted: true,
        externalOutcomeEvidenceReference: 'incident://INC-12/evidence-1',
      },
      'operator-a',
    )

    expect(mockedPost).toHaveBeenCalledWith('/api/console/jobs/dead-letters/replay', {
      tenantId: 'tenant-a',
      deadLetterId: 42,
      reason: 'checked incident INC-12',
      operatorId: 'operator-a',
      externalActionVerifiedNotExecuted: true,
      externalOutcomeEvidenceReference: 'incident://INC-12/evidence-1',
    })
  })

  it('preserves the ordinary replay request shape when no resolution is supplied', async () => {
    mockedPost.mockResolvedValue('approval-2')

    await replayDeadLetter('tenant-a', 43)

    expect(mockedPost).toHaveBeenCalledWith('/api/console/jobs/dead-letters/replay', {
      tenantId: 'tenant-a',
      deadLetterId: 43,
    })
  })
})

describe('观测查询服务端分页过滤', () => {
  beforeEach(() => mockedGet.mockReset())

  it.each([
    [
      'dead letters',
      () =>
        queryDeadLettersPage('tenant-a', 2, 15, {
          sourceType: 'JOB_TASK',
          sourceId: '501',
          keyword: 'Unique',
          replayStatus: 'NEW',
          traceId: 'trace-1',
        }),
      '/api/console/queries/dead-letters',
      {
        sourceType: 'JOB_TASK',
        sourceId: '501',
        keyword: 'Unique',
        replayStatus: 'NEW',
        traceId: 'trace-1',
      },
    ],
    [
      'retries',
      () =>
        queryRetriesPage('tenant-a', 3, 30, {
          relatedType: 'JOB_INSTANCE',
          relatedId: '701',
          retryPolicy: 'EXPONENTIAL',
          retryStatus: 'PENDING',
        }),
      '/api/console/queries/retries',
      {
        relatedType: 'JOB_INSTANCE',
        relatedId: '701',
        retryPolicy: 'EXPONENTIAL',
        retryStatus: 'PENDING',
      },
    ],
    [
      'execution logs',
      () =>
        queryExecutionLogsPage('tenant-a', 1, 15, {
          traceId: 'trace-2',
          operationType: 'RETRY',
          operationResult: 'FAILED',
        }),
      '/api/console/queries/execution-logs',
      { traceId: 'trace-2', operationType: 'RETRY', operationResult: 'FAILED' },
    ],
  ] as const)('%s 按条件传递服务端分页参数', async (_name, invoke, path, filters) => {
    mockedGet.mockResolvedValue({ items: [], total: 0 })
    await invoke()
    expect(mockedGet).toHaveBeenLastCalledWith(path, {
      tenantId: 'tenant-a',
      pageNo: path.includes('retries') ? 3 : path.includes('dead-letters') ? 2 : 1,
      pageSize: path.includes('retries') ? 30 : 15,
      ...filters,
    })
  })

  it('queryOutboxRetriesPage 与 queryOutboxDeliveriesPage 透传多状态、keyword、outboxEventId 与 traceId', async () => {
    mockedGet.mockResolvedValue({ items: [], total: 4001 })
    await queryOutboxRetriesPage('tenant-a', 267, 15, {
      retryStatuses: 'FAILED,EXHAUSTED',
      keyword: 'JOB_4001',
      traceId: 'trace-4001',
      outboxEventId: 4001,
    })
    expect(mockedGet).toHaveBeenLastCalledWith('/api/console/queries/outbox-retries', {
      tenantId: 'tenant-a',
      pageNo: 267,
      pageSize: 15,
      retryStatuses: 'FAILED,EXHAUSTED',
      keyword: 'JOB_4001',
      traceId: 'trace-4001',
      outboxEventId: 4001,
    })

    await queryOutboxDeliveriesPage('tenant-a', 2, 15, {
      deliveryStatuses: 'FAILED,GIVE_UP',
      keyword: 'topic-dlq',
      outboxEventId: 88,
    })
    expect(mockedGet).toHaveBeenLastCalledWith('/api/console/queries/outbox-deliveries', {
      tenantId: 'tenant-a',
      pageNo: 2,
      pageSize: 15,
      deliveryStatuses: 'FAILED,GIVE_UP',
      keyword: 'topic-dlq',
      outboxEventId: 88,
    })
  })
})
