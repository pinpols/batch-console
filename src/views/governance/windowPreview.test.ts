import { describe, expect, it } from 'vitest'
import { summarizeWindowOverlaps, windowPreview } from './windowPreview'

describe('批次窗口运行预览', () => {
  it('展示同日区间和跨日区间', () => {
    expect(windowPreview('08:00', '20:00', false)).toMatchObject({
      mode: 'same-day',
      segments: [{ start: 1 / 3, end: 5 / 6 }],
      rangeInvalid: false,
    })
    expect(windowPreview('20:00', '08:00', true)).toMatchObject({
      mode: 'overnight',
      segments: [
        { start: 0, end: 1 / 3 },
        { start: 5 / 6, end: 1 },
      ],
      rangeInvalid: false,
    })
    expect(windowPreview('20:00', '08:00', false)).toMatchObject({
      mode: 'overnight',
      rangeInvalid: true,
    })
  })
  it('与调度器一致地展示全天，并单独报告写入校验', () => {
    expect(windowPreview('08:00', '08:00', false)).toMatchObject({
      mode: 'full-day',
      rangeInvalid: true,
    })
    expect(windowPreview('08:00', '08:00', true)).toMatchObject({
      mode: 'full-day',
      rangeInvalid: false,
    })
    expect(windowPreview('08:00', '20:00', true)).toMatchObject({
      mode: 'full-day',
      fullDueCrossDay: true,
    })
  })
  it('不对不完整或无效输入推测运行区间', () => {
    expect(windowPreview('', '20:00', false).mode).toBe('incomplete')
    expect(windowPreview('25:00', '20:00', false).mode).toBe('incomplete')
  })
})

describe('summarizeWindowOverlaps', () => {
  it('识别启用窗口的重叠区间、空档区间并忽略停用窗口', () => {
    const result = summarizeWindowOverlaps([
      {
        id: 1,
        windowCode: 'W-NIGHT',
        windowName: '夜间',
        timezone: 'Asia/Shanghai',
        startTime: '22:00:00',
        endTime: '06:00:00',
        allowCrossDay: true,
        enabled: true,
      },
      {
        id: 2,
        windowCode: 'W-EARLY',
        windowName: '早班',
        timezone: 'Asia/Shanghai',
        startTime: '04:00:00',
        endTime: '10:00:00',
        allowCrossDay: false,
        enabled: true,
      },
      {
        id: 3,
        windowCode: 'W-DISABLED',
        windowName: '停用窗口',
        timezone: 'UTC',
        startTime: '00:00:00',
        endTime: '23:59:59',
        allowCrossDay: false,
        enabled: false,
      },
    ])
    expect(result.tracks.map((t) => t.windowCode)).toEqual(['W-NIGHT', 'W-EARLY'])
    expect(result.overlapRanges).toHaveLength(1)
    expect(result.overlapRanges[0]).toMatchObject({
      label: '04:00–06:00',
      windowCodes: ['W-NIGHT', 'W-EARLY'],
    })
    expect(result.gapRanges).toHaveLength(1)
    expect(result.gapRanges[0].label).toBe('10:00–22:00')
    expect(result.hasMultipleTimezones).toBe(false)
  })

  it('启用窗口跨多个时区时标记 hasMultipleTimezones', () => {
    const result = summarizeWindowOverlaps([
      {
        id: 1,
        windowCode: 'W-CN',
        windowName: '',
        timezone: 'Asia/Shanghai',
        startTime: '01:00:00',
        endTime: '03:00:00',
        allowCrossDay: false,
        enabled: true,
      },
      {
        id: 2,
        windowCode: 'W-UTC',
        windowName: '',
        timezone: 'UTC',
        startTime: '05:00:00',
        endTime: '07:00:00',
        allowCrossDay: false,
        enabled: true,
      },
    ])
    expect(result.hasMultipleTimezones).toBe(true)
    expect(result.overlapRanges).toHaveLength(0)
  })
})
