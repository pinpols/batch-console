// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest'
import { copyText, writeClipboardText } from './clipboard'

function setClipboard(value: unknown) {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value,
  })
}

function setExecCommand(fn: ((commandId: string) => boolean) | undefined) {
  Object.defineProperty(document, 'execCommand', {
    configurable: true,
    value: fn,
  })
}

describe('writeClipboardText', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('只走 Clipboard API，成功返回 true', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    setClipboard({ writeText })

    await expect(writeClipboardText('trace-123')).resolves.toBe(true)
    expect(writeText).toHaveBeenCalledWith('trace-123')
  })

  it('API 缺失或拒绝时返回 false，不触发降级复制', async () => {
    const createElement = vi.spyOn(document, 'createElement')
    setClipboard(undefined)
    await expect(writeClipboardText('trace-123')).resolves.toBe(false)

    setClipboard({ writeText: vi.fn().mockRejectedValue(new Error('denied')) })
    await expect(writeClipboardText('trace-123')).resolves.toBe(false)
    expect(createElement).not.toHaveBeenCalled()
  })
})

describe('copyText', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    setClipboard(undefined)
    setExecCommand(undefined)
  })

  it('支持 Clipboard API 写入并在成功时返回 true', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    setClipboard({ writeText })

    await expect(copyText('trace-123')).resolves.toBe(true)
    expect(writeText).toHaveBeenCalledWith('trace-123')
  })

  it('空串直接返回 false', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    setClipboard({ writeText })

    await expect(copyText('')).resolves.toBe(false)
    expect(writeText).not.toHaveBeenCalled()
  })

  it('API 缺失时降级到 textarea 复制并清理节点', async () => {
    setClipboard(undefined)
    const execCommand = vi.fn(() => true)
    setExecCommand(execCommand)

    await expect(copyText('secret')).resolves.toBe(true)
    expect(execCommand).toHaveBeenCalledWith('copy')
    expect(document.querySelector('textarea')).toBeNull()
  })

  it('API 拒绝时继续降级，降级返回 false 或抛错时安全返回 false', async () => {
    setClipboard({ writeText: vi.fn().mockRejectedValue(new Error('denied')) })
    setExecCommand(vi.fn(() => false))
    await expect(copyText('secret')).resolves.toBe(false)
    expect(document.querySelector('textarea')).toBeNull()

    setExecCommand(
      vi.fn(() => {
        throw new Error('copy failed')
      }),
    )
    await expect(copyText('secret')).resolves.toBe(false)
    expect(document.querySelector('textarea')).toBeNull()
  })
})
