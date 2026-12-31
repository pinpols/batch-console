// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ElMessage } from 'element-plus'
import OttokLauncherButton from './OttokLauncherButton.vue'
import * as ottokLink from '@/utils/ottokLink'
import * as clipboard from '@/utils/clipboard'

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, string>) =>
      params?.file ? `${key}:${params.file}` : key,
  }),
}))

function mountLauncher() {
  return mount(OttokLauncherButton, {
    global: {
      stubs: {
        'el-tooltip': { template: '<div><slot /></div>' },
        'el-dialog': {
          props: ['modelValue'],
          template: '<div v-if="modelValue" class="dialog-stub"><slot /></div>',
        },
        'el-button': {
          props: ['loading', 'type'],
          emits: ['click'],
          template: '<button type="button" @click="$emit(\'click\')"><slot /></button>',
        },
        'el-tag': { template: '<span><slot /></span>' },
      },
    },
  })
}

describe('OttokLauncherButton', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(ElMessage, 'warning').mockImplementation(() => ({ close: vi.fn() }))
    vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close: vi.fn() }))
    vi.spyOn(ElMessage, 'info').mockImplementation(() => ({ close: vi.fn() }))
    vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close: vi.fn() }))
    vi.spyOn(window, 'open').mockImplementation(() => null)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('opens dialog, launches ottok deep link, and warns if app does not respond', async () => {
    const launchSpy = vi.spyOn(ottokLink, 'launchOttokDeepLink').mockReturnValue('ottok://open')
    const wrapper = mountLauncher()

    await wrapper.find('.ottok-launcher__btn').trigger('click')
    expect(wrapper.find('.dialog-stub').exists()).toBe(true)

    const actionButtons = wrapper.findAll('.ottok-dialog__action-btn')
    await actionButtons[0]!.trigger('click')
    expect(launchSpy).toHaveBeenCalledWith('open')

    vi.advanceTimersByTime(1500)
    await flushPromises()
    expect(ElMessage.warning).toHaveBeenCalledWith('ottok.launchNotDetected')

    // 再次点击后若窗口失焦则视为客户端已接管，不再弹出未响应告警
    vi.mocked(ElMessage.warning).mockClear()
    await actionButtons[0]!.trigger('click')
    window.dispatchEvent(new Event('blur'))
    vi.advanceTimersByTime(1500)
    await flushPromises()
    expect(ElMessage.warning).not.toHaveBeenCalled()

    wrapper.unmount()
  })

  it('downloads matched installer directly and falls back to releases page when unavailable', async () => {
    const resolveSpy = vi.spyOn(ottokLink, 'resolveOttokDownload').mockResolvedValueOnce({
      url: 'https://dl/OttoK_0.1.0_x64.dmg',
      assetName: 'OttoK_0.1.0_x64.dmg',
      version: 'v0.1.0',
      isDirect: true,
    })
    const downloadSpy = vi
      .spyOn(ottokLink, 'triggerOttokDirectDownload')
      .mockImplementation(() => {})
    const wrapper = mountLauncher()

    await wrapper.find('.ottok-launcher__btn').trigger('click')
    const actionButtons = wrapper.findAll('.ottok-dialog__action-btn')
    await actionButtons[1]!.trigger('click')
    await flushPromises()

    expect(downloadSpy).toHaveBeenCalledWith('https://dl/OttoK_0.1.0_x64.dmg')
    expect(ElMessage.success).toHaveBeenCalledWith('ottok.downloadStarted:OttoK_0.1.0_x64.dmg')

    resolveSpy.mockResolvedValueOnce({
      url: ottokLink.getOttokDownloadUrl(),
      assetName: null,
      version: null,
      isDirect: false,
    })
    await actionButtons[1]!.trigger('click')
    await flushPromises()

    expect(window.open).toHaveBeenCalledWith(
      ottokLink.getOttokDownloadUrl(),
      '_blank',
      'noopener,noreferrer',
    )
    expect(ElMessage.info).toHaveBeenCalledWith('ottok.downloadFallbackReleases')

    wrapper.unmount()
  })

  it('复制 macOS 终端命令走 copyText 并在失败时不误报成功', async () => {
    vi.spyOn(ottokLink, 'detectClientOs').mockReturnValue('macos')
    const copySpy = vi.spyOn(clipboard, 'copyText').mockResolvedValueOnce(false)
    const wrapper = mountLauncher()

    await wrapper.find('.ottok-launcher__btn').trigger('click')
    const copyBtn = wrapper
      .findAll('.ottok-dialog__secondary-btn')
      .find((btn) => btn.text().includes('ottok.copyMacCmd'))
    expect(copyBtn).toBeDefined()

    await copyBtn!.trigger('click')
    await flushPromises()
    expect(copySpy).toHaveBeenCalledWith('xattr -cr /Applications/OttoK.app')
    expect(ElMessage.error).toHaveBeenCalledWith('common.copyFailed')
    expect(copyBtn!.text()).toContain('ottok.copyMacCmd')

    copySpy.mockResolvedValueOnce(true)
    await copyBtn!.trigger('click')
    await flushPromises()
    expect(copyBtn!.text()).toContain('ottok.copied')

    wrapper.unmount()
  })
})
