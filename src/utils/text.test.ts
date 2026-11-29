import { describe, expect, it } from 'vitest'
import { pickString, truncateDisplayText } from './text'

describe('pickString', () => {
  it('returns empty string for nullish or missing fields', () => {
    expect(pickString({}, 'traceId')).toBe('')
    expect(pickString({ traceId: null }, 'traceId')).toBe('')
    expect(pickString({ traceId: undefined }, 'traceId')).toBe('')
  })

  it('returns string values and stringifies primitives', () => {
    expect(pickString({ traceId: 'tr-1' }, 'traceId')).toBe('tr-1')
    expect(pickString({ code: 200, ok: false }, 'code')).toBe('200')
    expect(pickString({ code: 200, ok: false }, 'ok')).toBe('false')
  })
})

describe('truncateDisplayText', () => {
  it('keeps short values unchanged', () => {
    expect(truncateDisplayText('admin', 8)).toBe('admin')
  })

  it('truncates CJK text by characters rather than bytes', () => {
    expect(truncateDisplayText('调度平台管理员账号', 6)).toBe('调度平台管…')
  })

  it('does not split a surrogate pair', () => {
    expect(truncateDisplayText('ops🛠️owner', 5)).toBe('ops🛠…')
  })
})
