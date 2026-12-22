// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  logClick: vi.fn(),
}))

vi.mock('element-plus', () => ({
  ElMessage: { success: mocks.success, error: mocks.error },
}))
vi.mock('@/utils/logger', () => ({ logClick: mocks.logClick }))
vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key }),
}))

import { useCopy } from './useCopy'

describe('useCopy', () => {
  beforeEach(() => {
    mocks.success.mockReset()
    mocks.error.mockReset()
    mocks.logClick.mockReset()
  })
  afterEach(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined })
    Object.defineProperty(document, 'execCommand', { configurable: true, value: undefined })
  })

  it('空值直接返回 false，不弹提示也不记埋点', async () => {
    const { copy } = useCopy()
    await expect(copy('')).resolves.toBe(false)
    await expect(copy(null)).resolves.toBe(false)
    expect(mocks.success).not.toHaveBeenCalled()
    expect(mocks.error).not.toHaveBeenCalled()
    expect(mocks.logClick).not.toHaveBeenCalled()
  })

  it('复制成功保留标签提示与埋点，不记录文本原文', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
    })
    const { copy } = useCopy()
    await expect(copy('trace-1', 'Trace')).resolves.toBe(true)
    expect(mocks.success).toHaveBeenCalledWith('Trace common.copied')
    expect(mocks.logClick).toHaveBeenCalledWith('mobile:copy:Trace', { len: 7 })
  })

  it('降级复制失败时保留失败提示与失败埋点', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    })
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: vi.fn(() => false),
    })
    const { copy } = useCopy()
    await expect(copy('trace-1')).resolves.toBe(false)
    expect(mocks.error).toHaveBeenCalledWith('mobile.common.copyFail')
    expect(mocks.logClick).toHaveBeenCalledWith('mobile:copy:fail:text')
  })
})
