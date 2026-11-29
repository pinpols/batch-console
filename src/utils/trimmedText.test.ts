import { describe, expect, it } from 'vitest'
import { trimmedText } from './trimmedText'

describe('trimmedText', () => {
  it('把清空后的 null 当成空条件，避免再次搜索时抛错', () => {
    expect(trimmedText(null)).toBe('')
    expect(trimmedText(undefined)).toBe('')
    expect(trimmedText('  operation.auth.login  ')).toBe('operation.auth.login')
  })
})
