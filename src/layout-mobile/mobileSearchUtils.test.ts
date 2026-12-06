import { describe, expect, it } from 'vitest'
import {
  isInstanceNoInput,
  isJobCodeLikeInput,
  isTraceIdInput,
  parseNumericIdInput,
  resolveTimePresetRange,
} from './mobileSearchUtils'

describe('mobileSearchUtils', () => {
  it('准确识别链路 ID、实例号、数字运行号与作业编码', () => {
    expect(isTraceIdInput('a3cab925b4d14d1b9bd3bbdc62ba8e8a')).toBe(true)
    expect(isTraceIdInput('550e8400-e29b-41d4-a716-446655440000')).toBe(true)
    expect(isTraceIdInput('trace-abc-123')).toBe(true)
    expect(isTraceIdInput('TA_EXPORT_REPORT')).toBe(false)

    expect(isInstanceNoInput('inst-20261203T140009Z-4800de13be2c4b90')).toBe(true)
    expect(isInstanceNoInput('TA_EXPORT_REPORT')).toBe(false)

    expect(parseNumericIdInput('#42')).toBe(42)
    expect(parseNumericIdInput('108')).toBe(108)
    expect(parseNumericIdInput('0')).toBeNull()
    expect(parseNumericIdInput('WF_DAILY')).toBeNull()

    expect(isJobCodeLikeInput('TA_EXPORT_REPORT')).toBe(true)
    expect(isJobCodeLikeInput('report_2026.csv')).toBe(false)
    expect(isJobCodeLikeInput('customer')).toBe(false)
  })

  it('按本地日期正确生成今天 / 昨天 / 近 7 天的起止日期', () => {
    const fixed = new Date(2026, 11, 6, 10, 30, 0) // 2026-12-06
    expect(resolveTimePresetRange('', fixed)).toEqual({})
    expect(resolveTimePresetRange('today', fixed)).toEqual({
      startDate: '2026-12-06',
      endDate: '2026-12-06',
    })
    expect(resolveTimePresetRange('yesterday', fixed)).toEqual({
      startDate: '2026-12-05',
      endDate: '2026-12-05',
    })
    expect(resolveTimePresetRange('7d', fixed)).toEqual({
      startDate: '2026-11-30',
      endDate: '2026-12-06',
    })
  })
})
