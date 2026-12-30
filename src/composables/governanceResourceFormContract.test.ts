import { describe, expect, it } from 'vitest'
import {
  GOVERNANCE_TIMEZONE_OPTIONS,
  buildGovernanceBatchWindowRules,
  buildGovernanceCalendarRules,
} from './governanceResourceFormContract'

const t = (key: string, params?: Record<string, unknown>) =>
  params ? `${key}:${JSON.stringify(params)}` : key

describe('governanceResourceFormContract', () => {
  it('exposes shared timezone presets including Asia/Shanghai and UTC', () => {
    expect(GOVERNANCE_TIMEZONE_OPTIONS).toContain('Asia/Shanghai')
    expect(GOVERNANCE_TIMEZONE_OPTIONS).toContain('UTC')
  })

  it('requires code pattern on create and omits immutable code rule on edit', () => {
    const createCalendar = buildGovernanceCalendarRules(t)
    const editCalendar = buildGovernanceCalendarRules(t, { editing: true })
    expect(Array.isArray(createCalendar.calendarCode)).toBe(true)
    expect((createCalendar.calendarCode as unknown[]).length).toBe(2)
    expect((editCalendar.calendarCode as unknown[]).length).toBe(0)

    const createWindow = buildGovernanceBatchWindowRules(t)
    const editWindow = buildGovernanceBatchWindowRules(t, { editing: true })
    expect((createWindow.windowCode as unknown[]).length).toBe(2)
    expect((editWindow.windowCode as unknown[]).length).toBe(0)
  })
})
