// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  locale: null as unknown as { value: 'zh-CN' | 'en-US' },
  setI18nLocale: vi.fn(),
}))

vi.mock('vue-i18n', async () => {
  const { ref } = await import('vue')
  mocks.locale = ref<'zh-CN' | 'en-US'>('zh-CN')
  return { useI18n: () => ({ locale: mocks.locale }) }
})
vi.mock('@/locales', () => ({ setI18nLocale: mocks.setI18nLocale }))

import { useLocale } from './useLocale'
import { LOCALE_STORAGE_KEY } from '@/constants/locale'

describe('useLocale', () => {
  beforeEach(() => {
    mocks.locale.value = 'zh-CN'
    mocks.setI18nLocale.mockReset()
    localStorage.clear()
  })

  it('toggleLocale 返回并同步另一语言，同时持久化偏好', () => {
    const { toggleLocale } = useLocale()
    expect(toggleLocale()).toBe('en-US')
    expect(mocks.setI18nLocale).toHaveBeenCalledWith('en-US')
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en-US')
    mocks.locale.value = 'en-US'
    expect(toggleLocale()).toBe('zh-CN')
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('zh-CN')
  })

  it('setLocale 相同语言时不重复写入', () => {
    const { setLocale } = useLocale()
    setLocale('zh-CN')
    expect(mocks.setI18nLocale).not.toHaveBeenCalled()
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBeNull()
  })
})
