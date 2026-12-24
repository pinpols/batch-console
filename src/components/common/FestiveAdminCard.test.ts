// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import ElementPlus, { ElMessage } from 'element-plus'
import { i18n } from '@/locales'
import { useAppStore } from '@/stores/app'

const getFestiveConfigMock = vi.fn()
const updateFestiveConfigMock = vi.fn()

vi.mock('@/api/system.festive', () => ({
  getFestiveConfig: (...args: unknown[]) => getFestiveConfigMock(...args),
  updateFestiveConfig: (...args: unknown[]) => updateFestiveConfigMock(...args),
}))

import FestiveAdminCard from './FestiveAdminCard.vue'

describe('FestiveAdminCard 平台节日总开关并发与写冻结保护', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    getFestiveConfigMock.mockReset()
    updateFestiveConfigMock.mockReset()
    getFestiveConfigMock.mockResolvedValue({
      enabled: true,
      updatedBy: 'admin',
      updatedAt: '2026-12-24T00:00:00Z',
    })
    vi.spyOn(ElMessage, 'success').mockImplementation(() => undefined as never)
    vi.spyOn(ElMessage, 'error').mockImplementation(() => undefined as never)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('维护写冻结期间禁用开关并阻断提交，不弹重复错误提示', async () => {
    const app = useAppStore()
    app.setMaintenance({ enabled: true, active: true, readOnly: true })

    const wrapper = mount(FestiveAdminCard, {
      global: { plugins: [ElementPlus, i18n] },
    })
    await flushPromises()

    const sw = wrapper.findComponent({ name: 'ElSwitch' })
    expect(sw.props('disabled')).toBe(true)

    sw.vm.$emit('change', false)
    await flushPromises()
    expect(updateFestiveConfigMock).not.toHaveBeenCalled()
    expect(ElMessage.error).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('在途写入期间忽略重入触发，仅发送一次写请求', async () => {
    let resolveUpdate!: (v: { enabled: boolean; updatedBy: string; updatedAt: string }) => void
    updateFestiveConfigMock.mockReturnValueOnce(
      new Promise((r) => {
        resolveUpdate = r
      }),
    )

    const wrapper = mount(FestiveAdminCard, {
      global: { plugins: [ElementPlus, i18n] },
    })
    await flushPromises()

    const sw = wrapper.findComponent({ name: 'ElSwitch' })
    sw.vm.$emit('change', false)
    sw.vm.$emit('change', true)
    expect(updateFestiveConfigMock).toHaveBeenCalledTimes(1)

    resolveUpdate({
      enabled: false,
      updatedBy: 'admin',
      updatedAt: '2026-12-24T01:00:00Z',
    })
    await flushPromises()
    expect(ElMessage.success).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('接口失败时提示错误并主动回源刷新服务端真实状态', async () => {
    updateFestiveConfigMock.mockRejectedValueOnce(new Error('timeout'))

    const wrapper = mount(FestiveAdminCard, {
      global: { plugins: [ElementPlus, i18n] },
    })
    await flushPromises()
    expect(getFestiveConfigMock).toHaveBeenCalledTimes(1)

    const sw = wrapper.findComponent({ name: 'ElSwitch' })
    sw.vm.$emit('change', false)
    await flushPromises()

    expect(ElMessage.error).toHaveBeenCalledTimes(1)
    // 失败后触发回源核实
    expect(getFestiveConfigMock).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })
})
