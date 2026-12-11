import { afterEach, describe, expect, it, vi } from 'vitest'
import { ElMessage } from 'element-plus'
import { installMessagePatch } from './messagePatch'

describe('installMessagePatch', () => {
  const originals = {
    success: ElMessage.success,
    warning: ElMessage.warning,
    info: ElMessage.info,
    error: ElMessage.error,
  }

  afterEach(() => {
    ElMessage.success = originals.success
    ElMessage.warning = originals.warning
    ElMessage.info = originals.info
    ElMessage.error = originals.error
  })

  it('adds default grouping and type-specific duration/showClose options', () => {
    const spies = {
      success: vi.fn(),
      warning: vi.fn(),
      info: vi.fn(),
      error: vi.fn(),
    }
    ElMessage.success = spies.success as unknown as typeof ElMessage.success
    ElMessage.warning = spies.warning as unknown as typeof ElMessage.warning
    ElMessage.info = spies.info as unknown as typeof ElMessage.info
    ElMessage.error = spies.error as unknown as typeof ElMessage.error

    installMessagePatch()

    ElMessage.success('saved')
    expect(spies.success).toHaveBeenCalledWith({ message: 'saved', grouping: true })

    ElMessage.warning('careful')
    expect(spies.warning).toHaveBeenCalledWith({
      message: 'careful',
      duration: 3200,
      grouping: true,
    })

    ElMessage.error({ message: 'failed', duration: 6000, grouping: false })
    expect(spies.error).toHaveBeenCalledWith({
      message: 'failed',
      duration: 6000,
      showClose: true,
      grouping: false,
    })

    ElMessage.info(undefined as never)
    expect(spies.info).toHaveBeenCalledWith({ message: '', grouping: true })
  })
})
