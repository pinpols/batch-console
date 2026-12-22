import { describe, expect, it } from 'vitest'
import { parseMs } from './timetable'

describe('parseMs', () => {
  it('解析 UTC 与带时区偏移的时间戳', () => {
    expect(parseMs('1970-01-01T00:00:00.000Z')).toBe(0)
    expect(parseMs('2026-12-22T08:00:00+08:00')).toBe(Date.parse('2026-12-22T00:00:00.000Z'))
  })

  it('空值与无效日期返回 null', () => {
    expect(parseMs('')).toBeNull()
    expect(parseMs(null)).toBeNull()
    expect(parseMs(undefined)).toBeNull()
    expect(parseMs('not-a-date')).toBeNull()
  })
})
