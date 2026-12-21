import { describe, expect, it } from 'vitest'
import {
  isInstanceNoInput,
  isJobCodeLikeInput,
  parseNumericIdInput,
  resolveFileSearchParams,
  resolveTimePresetRange,
} from './mobileSearchUtils'

describe('mobileSearchUtils', () => {
  it('preserves snowflake big-integer IDs as decimal strings', () => {
    expect(parseNumericIdInput('#9007199254740993')).toBe('9007199254740993')
    expect(parseNumericIdInput('12345')).toBe('12345')
    expect(parseNumericIdInput('0')).toBeNull()
    expect(parseNumericIdInput('#000')).toBeNull()
    expect(parseNumericIdInput('JOB_001')).toBeNull()
  })

  it('aligns job code detection with backend ValidResourceCode (max 128, case-insensitive)', () => {
    expect(isJobCodeLikeInput('JOB_001')).toBe(true)
    expect(isJobCodeLikeInput('abc_1')).toBe(true)
    expect(isJobCodeLikeInput('AB')).toBe(true)
    expect(isJobCodeLikeInput('A'.repeat(128))).toBe(true)
    expect(isJobCodeLikeInput('A'.repeat(129))).toBe(false)
    expect(isJobCodeLikeInput('report_2026.csv')).toBe(false)
  })

  it('instance 号搜索按精确匹配下发，部分前缀也由服务端精确过滤而非本地截断', () => {
    expect(isInstanceNoInput('inst-20261203T140009Z-4800de13be2c4b90')).toBe(true)
    expect(isInstanceNoInput('inst-20261203')).toBe(true)
    expect(isInstanceNoInput('JOB_INST_001')).toBe(false)
  })

  it('supports explicit search field overrides for mobile file search', () => {
    expect(resolveFileSearchParams('abc_1', 'auto')).toEqual({ jobCode: 'abc_1' })
    expect(resolveFileSearchParams('abc_1', 'fileName')).toEqual({ fileName: 'abc_1' })
    expect(resolveFileSearchParams('report.csv', 'jobCode')).toEqual({ jobCode: 'report.csv' })
    expect(resolveFileSearchParams('trace-123', 'traceId')).toEqual({ traceId: 'trace-123' })
  })

  it('computes mobile quick time presets using business timezone (Asia/Shanghai)', () => {
    // 2026-12-19T16:30:00Z = 2026-12-20 00:30:00 Asia/Shanghai
    const utcEvening = new Date('2026-12-19T16:30:00Z')
    expect(resolveTimePresetRange('today', utcEvening)).toEqual({
      startDate: '2026-12-20',
      endDate: '2026-12-20',
    })
    expect(resolveTimePresetRange('yesterday', utcEvening)).toEqual({
      startDate: '2026-12-19',
      endDate: '2026-12-19',
    })
    expect(resolveTimePresetRange('7d', utcEvening)).toEqual({
      startDate: '2026-12-14',
      endDate: '2026-12-20',
    })
  })
})
