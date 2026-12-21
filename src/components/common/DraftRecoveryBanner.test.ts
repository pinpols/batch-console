// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import DraftRecoveryBanner from './DraftRecoveryBanner.vue'
import { registerDraftNoticeCenter, useDraftNotices } from '@/composables/useDraftNotices'

function mountBanner(savedAt: number | null) {
  const i18n = createI18n({ legacy: false, locale: 'zh-CN', missingWarn: false, messages: {} })
  return mount(DraftRecoveryBanner, {
    props: { savedAt },
    global: { plugins: [i18n], stubs: { teleport: true } },
    attachTo: document.body,
  })
}

describe('DraftRecoveryBanner', () => {
  let releaseCenter: () => void

  beforeEach(() => {
    vi.useFakeTimers()
    releaseCenter = registerDraftNoticeCenter()
  })

  afterEach(() => {
    releaseCenter()
    vi.useRealTimers()
  })

  it('待决草稿登记到通知中心，自动收起后卡片消失但登记保留', async () => {
    const { notices } = useDraftNotices()
    const wrapper = mountBanner(1_000)
    expect(notices.value).toHaveLength(1)
    expect(wrapper.find('.draft-recovery-banner').exists()).toBe(true)

    vi.advanceTimersByTime(6100)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.draft-recovery-banner').exists()).toBe(false)
    // 有通知中心时不再显示胶囊，由铃铛承接
    expect(wrapper.find('.draft-recovery-chip').exists()).toBe(false)
    expect(notices.value).toHaveLength(1)
    wrapper.unmount()
  })

  it('宿主卸载或草稿已决即注销，不残留到其他页面', async () => {
    const { notices } = useDraftNotices()
    const wrapper = mountBanner(Date.now())
    expect(notices.value).toHaveLength(1)

    await wrapper.setProps({ savedAt: null })
    expect(notices.value).toHaveLength(0)

    await wrapper.setProps({ savedAt: Date.now() })
    expect(notices.value).toHaveLength(1)
    wrapper.unmount()
    expect(notices.value).toHaveLength(0)
  })

  it('通知中心中的恢复/丢弃转发给宿主', () => {
    const { notices } = useDraftNotices()
    const wrapper = mountBanner(Date.now())
    notices.value[0].restore()
    notices.value[0].discard()
    expect(wrapper.emitted('restore')).toHaveLength(1)
    expect(wrapper.emitted('discard')).toHaveLength(1)
    wrapper.unmount()
  })

  it('同一份草稿本会话只浮动提示一次，再次进入页面直接收在通知中心', () => {
    const first = mountBanner(2_000)
    expect(first.find('.draft-recovery-banner').exists()).toBe(true)
    first.unmount()

    const again = mountBanner(2_000)
    expect(again.find('.draft-recovery-banner').exists()).toBe(false)
    expect(useDraftNotices().notices.value).toHaveLength(1)
    again.unmount()

    const fresh = mountBanner(3_000)
    expect(fresh.find('.draft-recovery-banner').exists()).toBe(true)
    fresh.unmount()
  })
})
