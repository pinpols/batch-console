// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import FocusExitPill from './FocusExitPill.vue'

vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key }),
}))

describe('FocusExitPill', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('进入全屏时短暂居中浮现并展示 Esc 标识，2.6 秒后自动收起不遮挡内容', async () => {
    const wrapper = mount(FocusExitPill, {
      props: { visible: true },
      attachTo: document.body,
      global: {
        stubs: {
          ElTooltip: { template: '<span><slot /></span>' },
        },
      },
    })

    const dock = document.body.querySelector('.focus-exit-dock') as HTMLElement
    expect(dock).toBeTruthy()
    expect(dock.classList.contains('is-revealed')).toBe(true)
    expect(dock.querySelector('.focus-exit-dock__kbd')?.textContent).toBe('Esc')

    vi.advanceTimersByTime(2600)
    await wrapper.vm.$nextTick()
    expect(dock.classList.contains('is-revealed')).toBe(false)

    wrapper.unmount()
  })

  it('自动收起后鼠标移入顶部热区可再次滑出，点击后触发 exit', async () => {
    const wrapper = mount(FocusExitPill, {
      props: { visible: true },
      attachTo: document.body,
      global: {
        stubs: {
          ElTooltip: { template: '<span><slot /></span>' },
        },
      },
    })

    const dock = document.body.querySelector('.focus-exit-dock') as HTMLElement
    const hotspot = document.body.querySelector('.focus-exit-hotspot') as HTMLElement

    vi.advanceTimersByTime(2600)
    await wrapper.vm.$nextTick()
    expect(dock.classList.contains('is-revealed')).toBe(false)

    hotspot.dispatchEvent(new MouseEvent('mouseenter'))
    await wrapper.vm.$nextTick()
    expect(dock.classList.contains('is-revealed')).toBe(true)

    dock.querySelector<HTMLButtonElement>('.focus-exit-dock__btn')?.click()
    await wrapper.vm.$nextTick()
    expect(wrapper.emitted('exit')).toHaveLength(1)

    hotspot.dispatchEvent(new MouseEvent('mouseleave'))
    vi.advanceTimersByTime(450)
    await wrapper.vm.$nextTick()
    expect(dock.classList.contains('is-revealed')).toBe(false)

    wrapper.unmount()
  })
})
