// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import MRelativeTime from './MRelativeTime.vue'
import { fmtDatetime } from '@/utils/datetime'

vi.mock('vue-i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-i18n')>()),
  useI18n: () => ({
    t: (key: string, params?: Record<string, string>) =>
      params?.full ? `${key}:${params.full}` : key,
  }),
}))

describe('MRelativeTime', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-27T12:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('默认展示相对时间，点击切换为完整时间并支持再次切回', async () => {
    const sampleTime = '2026-12-27T11:55:00Z'
    const wrapper = mount(MRelativeTime, {
      props: {
        value: sampleTime,
      },
    })

    const btn = wrapper.find('button.m-rel-time')
    expect(btn.exists()).toBe(true)
    expect(btn.attributes('aria-pressed')).toBe('false')
    const initialText = btn.text()
    expect(initialText).toContain('5')

    await btn.trigger('click')
    expect(btn.attributes('aria-pressed')).toBe('true')
    expect(btn.text()).not.toBe(initialText)
    expect(btn.text()).toBe(fmtDatetime(sampleTime))

    await btn.trigger('click')
    expect(btn.attributes('aria-pressed')).toBe('false')
    expect(btn.text()).toBe(initialText)
  })

  it('空值时渲染不可点击占位符', () => {
    const wrapper = mount(MRelativeTime, {
      props: { value: null, fallback: '-' },
    })

    expect(wrapper.find('button').exists()).toBe(false)
    expect(wrapper.text()).toBe('-')
  })
})
