import { describe, expect, it } from 'vitest'
import {
  FAILED_JOB_STATUS_CSV,
  buildMobileJobStatusParam,
  matchesMobileJobStatus,
  resolveInitialMobileJobStatus,
} from './mobileJobStatusFilter'

describe('mobileJobStatusFilter (R3-05)', () => {
  it('概览失败入口 statuses=FAILED,PARTIAL_FAILED 高亮 FAILED 页签并查双失败态', () => {
    const f = resolveInitialMobileJobStatus('', 'FAILED,PARTIAL_FAILED')
    expect(f.tab).toBe('FAILED')
    expect(buildMobileJobStatusParam(f)).toEqual({ instanceStatuses: FAILED_JOB_STATUS_CSV })
  })

  it('显式单值 status=FAILED 与 status=PARTIAL_FAILED 均严格保留单值，不扩大为双失败态', () => {
    const partial = resolveInitialMobileJobStatus('PARTIAL_FAILED', '')
    expect(partial.tab).toBe('')
    expect(partial.explicitStatus).toBe('PARTIAL_FAILED')
    expect(buildMobileJobStatusParam(partial)).toEqual({ instanceStatus: 'PARTIAL_FAILED' })
    expect(matchesMobileJobStatus('PARTIAL_FAILED', partial)).toBe(true)
    expect(matchesMobileJobStatus('FAILED', partial)).toBe(false)

    const failedOnly = resolveInitialMobileJobStatus('FAILED', '')
    expect(failedOnly.tab).toBe('')
    expect(failedOnly.explicitStatus).toBe('FAILED')
    expect(buildMobileJobStatusParam(failedOnly)).toEqual({ instanceStatus: 'FAILED' })
    expect(matchesMobileJobStatus('FAILED', failedOnly)).toBe(true)
    expect(matchesMobileJobStatus('PARTIAL_FAILED', failedOnly)).toBe(false)
  })

  it('显式多值 statuses=RUNNING,SUCCESS 完整保留原始状态集合不丢弃', () => {
    const f = resolveInitialMobileJobStatus('', 'RUNNING,SUCCESS')
    expect(f.tab).toBe('')
    expect(f.explicitStatuses).toBe('RUNNING,SUCCESS')
    expect(buildMobileJobStatusParam(f)).toEqual({ instanceStatuses: 'RUNNING,SUCCESS' })
    expect(matchesMobileJobStatus('RUNNING', f)).toBe(true)
    expect(matchesMobileJobStatus('SUCCESS', f)).toBe(true)
    expect(matchesMobileJobStatus('FAILED', f)).toBe(false)
  })
})
