import { describe, expect, it } from 'vitest'
import { readQueryText } from './queryValue'

describe('readQueryText', () => {
  it('裁剪字符串查询值并保留内部空白', () => {
    expect(readQueryText('  trace-123  ')).toBe('trace-123')
    expect(readQueryText('trace  123')).toBe('trace  123')
    expect(readQueryText('   ')).toBe('')
  })

  it('数组取首项后裁剪，首项为空时返回空串', () => {
    expect(readQueryText([' trace-a ', 'trace-b'])).toBe('trace-a')
    expect(readQueryText([null, 'trace-b'])).toBe('')
    expect(readQueryText([])).toBe('')
    expect(readQueryText([123])).toBe('123')
  })

  it('缺失或非字符串值返回空串', () => {
    expect(readQueryText(undefined)).toBe('')
    expect(readQueryText(null)).toBe('')
    expect(readQueryText(123)).toBe('')
    expect(readQueryText({ value: 'trace-a' })).toBe('')
  })
})
