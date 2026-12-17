import { describe, expect, it } from 'vitest'
import { resolveElementPlusLocale } from './elementPlus'

describe('resolveElementPlusLocale', () => {
  it('返回非空的 Element Plus 中英文语言包对象，避免解析到 .d.ts 退化为英文默认文案', () => {
    const zh = resolveElementPlusLocale('zh-CN')
    const en = resolveElementPlusLocale('en-US')
    expect(zh?.name).toBe('zh-cn')
    expect(zh?.el?.pagination?.total).toContain('共')
    expect(en?.name).toBe('en')
    expect(en?.el?.pagination?.total).toContain('Total')
  })
})
