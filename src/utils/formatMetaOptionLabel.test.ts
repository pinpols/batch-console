import { describe, it, expect } from 'vitest'
import { formatMetaOptionLabel } from './formatMetaOptionLabel'

describe('formatMetaOptionLabel', () => {
  it('封闭枚举只显示译文，带点号的稳定标识才双语', () => {
    expect(formatMetaOptionLabel({ value: 'CRITICAL', label: '严重' })).toBe('严重')
    expect(formatMetaOptionLabel({ value: 'EMAIL', label: 'Email 渠道' })).toBe('Email 渠道')
    expect(formatMetaOptionLabel({ value: 'worker.read', label: '读取' })).toBe('读取 (worker.read)')
  })

  it('label === value(纯字符串列表,无翻译)只显示 value', () => {
    expect(formatMetaOptionLabel({ value: 'ORDER_DAILY', label: 'ORDER_DAILY' })).toBe(
      'ORDER_DAILY',
    )
    expect(formatMetaOptionLabel({ value: 'WORKDAY_2026', label: 'WORKDAY_2026' })).toBe(
      'WORKDAY_2026',
    )
  })
})
