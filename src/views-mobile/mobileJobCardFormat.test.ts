import { describe, expect, it } from 'vitest'
import type { ConsoleJobInstanceResponse } from '@/types/console-api'
import { jobElapsedText } from './mobileJobCardFormat'

function jobWithTimes(startedAt: string, finishedAt?: string): ConsoleJobInstanceResponse {
  return {
    id: 1,
    tenantId: 'ta',
    jobCode: 'DEMO_JOB',
    instanceNo: 'inst-1',
    instanceStatus: 'SUCCESS',
    bizDate: '2026-12-29',
    startedAt,
    finishedAt,
  } as ConsoleJobInstanceResponse
}

describe('mobileJobCardFormat.jobElapsedText', () => {
  it('formats short and multi-hour durations', () => {
    expect(jobElapsedText(jobWithTimes('2026-12-29T00:00:00Z', '2026-12-29T00:00:42Z'))).toBe('42s')
    expect(jobElapsedText(jobWithTimes('2026-12-29T00:00:00Z', '2026-12-29T00:05:12Z'))).toBe(
      '5m 12s',
    )
    expect(jobElapsedText(jobWithTimes('2026-12-29T00:00:00Z', '2026-12-29T03:15:00Z'))).toBe(
      '3h 15m',
    )
  })

  it('formats durations >= 24h using days and hours (VD-03)', () => {
    expect(jobElapsedText(jobWithTimes('2026-12-27T00:00:00Z', '2026-12-29T00:00:00Z'))).toBe('2d')
    expect(jobElapsedText(jobWithTimes('2026-12-27T00:00:00Z', '2026-12-29T05:30:00Z'))).toBe(
      '2d 5h',
    )
  })
})
