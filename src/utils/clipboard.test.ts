// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest'
import { copyText } from './clipboard'

describe('copyText', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('支持 Clipboard API 写入并在成功时返回 true', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    await expect(copyText('trace-123')).resolves.toBe(true)
    expect(writeText).toHaveBeenCalledWith('trace-123')
  })

  it('空串或写入异常时安全返回 false', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'))
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    await expect(copyText('')).resolves.toBe(false)
    await expect(copyText('secret')).resolves.toBe(false)
  })
})
