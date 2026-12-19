import { describe, expect, it } from 'vitest'
import { assessIntakeDigestCapacity, minutesUntilDailyCutoff } from './intakeDigestCapacity'

describe('intakeDigestCapacity', () => {
  it('无积压时返回 idle', () => {
    const res = assessIntakeDigestCapacity({
      backlogCount: 0,
      maxConcurrentSlots: 10,
      minutesToCutoff: 120,
    })
    expect(res.level).toBe('idle')
    expect(res.estimatedDrainMinutes).toBe(0)
  })

  it('预计消化耗时超过截止剩余时间时返回 critical 并提示评估反压', () => {
    const res = assessIntakeDigestCapacity({
      backlogCount: 120,
      maxConcurrentSlots: 4,
      avgJobDurationMinutes: 2,
      minutesToCutoff: 45,
    })
    expect(res.estimatedDrainMinutes).toBe(60)
    expect(res.level).toBe('critical')
    expect(res.suggestBackpressureReview).toBe(true)
  })

  it('消化耗时占剩余窗口 >= 70% 时返回 warning', () => {
    const res = assessIntakeDigestCapacity({
      backlogCount: 40,
      maxConcurrentSlots: 2,
      avgJobDurationMinutes: 2,
      minutesToCutoff: 50,
    })
    expect(res.estimatedDrainMinutes).toBe(40)
    expect(res.pressurePct).toBe(80)
    expect(res.level).toBe('warning')
    expect(res.suggestBackpressureReview).toBe(false)
  })

  it('在线并发槽位为 0 且存在积压时返回 critical', () => {
    const res = assessIntakeDigestCapacity({
      backlogCount: 5,
      maxConcurrentSlots: 0,
      minutesToCutoff: 180,
    })
    expect(res.level).toBe('critical')
  })

  it('计算到当日截止时刻的剩余分钟数（超过截止时刻归零）', () => {
    const evening = new Date(2026, 11, 19, 21, 30, 0)
    expect(minutesUntilDailyCutoff(evening, 23, 0)).toBe(90)
    const late = new Date(2026, 11, 19, 23, 45, 0)
    expect(minutesUntilDailyCutoff(late, 23, 0)).toBe(0)
  })
})
