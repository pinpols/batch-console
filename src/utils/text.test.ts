import { describe, expect, it } from 'vitest'
import { formatUserInitials, optionalText, pickString, truncateDisplayText } from './text'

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

describe('optionalText', () => {
  it('去除首尾空白并将空串转为 undefined', () => {
    expect(optionalText('  value  ')).toBe('value')
    expect(optionalText('   ')).toBeUndefined()
    expect(optionalText('')).toBeUndefined()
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

describe('formatUserInitials', () => {
  it('空值或空白用户名回退为问号', () => {
    expect(formatUserInitials(null)).toBe('?')
    expect(formatUserInitials(undefined)).toBe('?')
    expect(formatUserInitials('   ')).toBe('?')
  })

  it('带分隔符的用户名取前两段首字符大写', () => {
    expect(formatUserInitials('config-admin')).toBe('CA')
    expect(formatUserInitials('tadmin-ta')).toBe('TT')
    expect(formatUserInitials('op_ta')).toBe('OT')
    expect(formatUserInitials('john.doe@example.com')).toBe('JD')
  })

  it('单词和中文用户名取前两个字符', () => {
    expect(formatUserInitials('admin')).toBe('AD')
    expect(formatUserInitials('a')).toBe('A')
    expect(formatUserInitials('管理员')).toBe('管理')
  })
})
