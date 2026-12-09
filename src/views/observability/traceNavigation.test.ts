import { describe, expect, it } from 'vitest'
import {
  formatTimelineMessage,
  readFromTraceQuery,
  resolveTimelineStatusTone,
  resolveTraceTargetRoute,
  TRACE_SOURCE_DOMAINS,
} from './traceNavigation'

describe('traceNavigation', () => {
  it('将各诊断领域映射为带链路查询和返回来源的路由对象', () => {
    expect(
      resolveTraceTargetRoute('deadLetter', {
        traceId: 'trace-obs-1',
        referenceId: 188,
      }),
    ).toEqual({
      path: '/observability/queries',
      query: {
        tab: 'deadLetters',
        traceId: 'trace-obs-1',
        deadLetterId: '188',
        fromTrace: 'trace-obs-1',
      },
    })

    expect(resolveTraceTargetRoute('audit', { traceId: 'trace-obs-1' })).toEqual({
      path: '/observability/queries',
      query: {
        tab: 'executionLogs',
        traceId: 'trace-obs-1',
        fromTrace: 'trace-obs-1',
      },
    })

    expect(
      resolveTraceTargetRoute('jobInstance', { traceId: 'trace-obs-1', referenceId: 901 }),
    ).toEqual({
      path: '/monitor/job-instances/901',
      query: { fromTrace: 'trace-obs-1' },
    })

    expect(resolveTraceTargetRoute('jobInstance', { traceId: 'trace-obs-1' })).toEqual({
      path: '/monitor/job-instances',
      query: { traceId: 'trace-obs-1', fromTrace: 'trace-obs-1' },
    })

    expect(
      resolveTraceTargetRoute('workflowNodeRun', {
        traceId: 'trace-obs-1',
        workflowRunId: 703390,
      }),
    ).toEqual({
      path: '/monitor/workflow-runs/703390',
      query: { fromTrace: 'trace-obs-1' },
    })

    expect(resolveTraceTargetRoute('outbox', { traceId: 'trace-obs-1' })).toEqual({
      path: '/observability/outbox',
      query: { tab: 'delivery', traceId: 'trace-obs-1', fromTrace: 'trace-obs-1' },
    })

    expect(resolveTraceTargetRoute('operationAudit', { traceId: 'trace-obs-1' })).toEqual({
      path: '/observability/audit',
      query: { traceId: 'trace-obs-1', fromTrace: 'trace-obs-1' },
    })

    expect(resolveTraceTargetRoute('alert', { traceId: 'trace-obs-1' })).toEqual({
      path: '/observability/alerts',
      query: { traceId: 'trace-obs-1', fromTrace: 'trace-obs-1' },
    })
  })

  it('将时间线状态映射为语义色调，并将 JSON 消息格式化为易读摘要', () => {
    expect(TRACE_SOURCE_DOMAINS.DEAD_LETTER).toBe('deadLetter')
    expect(TRACE_SOURCE_DOMAINS.FILE_AUDIT).toBe('audit')
    expect(resolveTimelineStatusTone('FAILED')).toBe('danger')
    expect(resolveTimelineStatusTone('SUCCESS')).toBe('success')
    expect(resolveTimelineStatusTone('REPLAYING')).toBe('warning')
    expect(resolveTimelineStatusTone('UNKNOWN_STATE')).toBe('info')

    expect(
      formatTimelineMessage(
        '{"channelCode":"ta_oss_export","receiptCode":"R-TA-20261209-001","fileSizeBytes":20655040}',
      ),
    ).toBe('channelCode=ta_oss_export · receiptCode=R-TA-20261209-001 · fileSizeBytes=20655040')
    expect(formatTimelineMessage('下游渠道返回 503')).toBe('下游渠道返回 503')
  })

  it('正确解析 URL 中的 fromTrace 来源参数', () => {
    expect(readFromTraceQuery({ fromTrace: ' trace-xyz ' })).toBe('trace-xyz')
    expect(readFromTraceQuery({ fromTrace: ['trace-arr'] })).toBe('trace-arr')
    expect(readFromTraceQuery({})).toBe('')
  })
})
