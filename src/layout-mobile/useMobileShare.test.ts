// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'
import { formatDiagnosticSummary, useMobileShare } from './useMobileShare'

vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (k: string) => k }),
}))
const msgSuccess = vi.fn()
const msgWarning = vi.fn()
vi.mock('element-plus', () => ({
  ElMessage: {
    success: (...args: unknown[]) => msgSuccess(...args),
    warning: (...args: unknown[]) => msgWarning(...args),
  },
}))

describe('useMobileShare', () => {
  it('按行格式化排障摘要并忽略空行', () => {
    expect(
      formatDiagnosticSummary({
        title: '[作业] TA_EXPORT_REPORT',
        lines: ['租户：ta', '', null, '实例号：inst-1'],
      }),
    ).toBe('[作业] TA_EXPORT_REPORT\n租户：ta\n实例号：inst-1')
  })

  it('优先调用原生 navigator.share，用户取消时不提示错误', async () => {
    const share = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error('cancelled'), { name: 'AbortError' }))
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    msgSuccess.mockReset()
    msgWarning.mockReset()

    const Host = defineComponent({
      setup() {
        return useMobileShare()
      },
      template: '<div />',
    })
    const wrapper = mount(Host)
    await wrapper.vm.shareDiagnosticSummary({
      title: 'Test',
      lines: ['line1'],
      url: 'https://example.test/m/jobs/1',
    })
    expect(share).toHaveBeenCalledWith({
      title: 'Test',
      text: 'Test\nline1',
      url: 'https://example.test/m/jobs/1',
    })
    expect(msgSuccess).not.toHaveBeenCalled()
    expect(msgWarning).not.toHaveBeenCalled()
  })

  it('无 navigator.share 时降级复制到剪贴板并提示成功', async () => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
    msgSuccess.mockReset()

    const Host = defineComponent({
      setup() {
        return useMobileShare()
      },
      template: '<div />',
    })
    const wrapper = mount(Host)
    await wrapper.vm.shareDiagnosticSummary({
      title: 'Test',
      lines: ['line1'],
      url: 'https://example.test/m/jobs/1',
    })
    expect(writeText).toHaveBeenCalledWith('Test\nline1\nhttps://example.test/m/jobs/1')
    expect(msgSuccess).toHaveBeenCalledWith('mobile.common.shareCopied')
  })

  it('无原生分享且剪贴板不可用时保留失败提示', async () => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
      configurable: true,
    })
    msgSuccess.mockReset()
    msgWarning.mockReset()
    const Host = defineComponent({
      setup() {
        return useMobileShare()
      },
      template: '<div />',
    })
    const wrapper = mount(Host)
    await wrapper.vm.shareDiagnosticSummary({ title: 'Test', lines: ['line1'], url: '' })
    expect(msgSuccess).not.toHaveBeenCalled()
    expect(msgWarning).toHaveBeenCalledWith('mobile.common.shareFailed')
  })
})
