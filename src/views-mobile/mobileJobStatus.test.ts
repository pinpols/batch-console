import { describe, expect, it } from 'vitest'
import { jobInstanceStatusChipClass, jobStepStatusChipClass } from './mobileJobStatus'

describe('mobileJobStatus', () => {
  it('作业实例状态映射保持原有移动端语义色', () => {
    expect(jobInstanceStatusChipClass('SUCCESS')).toBe('m-chip--success')
    expect(jobInstanceStatusChipClass('COMPLETED')).toBe('m-chip--success')
    expect(jobInstanceStatusChipClass('RUNNING')).toBe('m-chip--info')
    expect(jobInstanceStatusChipClass('FAILED')).toBe('m-chip--danger')
    expect(jobInstanceStatusChipClass('CANCELLED')).toBe('m-chip--danger')
    expect(jobInstanceStatusChipClass('WAITING')).toBe('m-chip--warning')
    expect(jobInstanceStatusChipClass('CREATED')).toBe('m-chip--warning')
    expect(jobInstanceStatusChipClass('UNKNOWN')).toBe('')
    expect(jobInstanceStatusChipClass(null)).toBe('')
  })

  it('步骤状态保留 READY/RETRYING 的等待色与未知值空串', () => {
    expect(jobStepStatusChipClass('SUCCESS')).toBe('m-chip--success')
    expect(jobStepStatusChipClass('RUNNING')).toBe('m-chip--info')
    expect(jobStepStatusChipClass('FAILED')).toBe('m-chip--danger')
    expect(jobStepStatusChipClass('WAITING')).toBe('m-chip--warning')
    expect(jobStepStatusChipClass('READY')).toBe('m-chip--warning')
    expect(jobStepStatusChipClass('RETRYING')).toBe('m-chip--warning')
    expect(jobStepStatusChipClass('PENDING')).toBe('')
  })
})
