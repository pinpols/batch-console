// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import zhCN from '@/locales/zh-CN'
import TriggerNextFirePreview from './TriggerNextFirePreview.vue'
import { clearTriggerPreviewCache, formatFutureCountdown } from './triggerNextFireCache'

const previewCronMock = vi.hoisted(() => vi.fn())

vi.mock('@/api/system.cron', () => ({
  previewCron: previewCronMock,
}))

const elPopoverStub = {
  props: ['width', 'trigger', 'placement', 'popperClass'],
  emits: ['before-enter'],
  template:
    '<div class="el-popover-stub"><div class="el-popover-stub__ref"><slot name="reference" /></div><div class="el-popover-stub__body"><slot /></div></div>',
}

function mountPreview(props: Record<string, unknown>) {
  return mount(TriggerNextFirePreview, {
    props,
    global: {
      plugins: [createI18n({ legacy: false, locale: 'zh-CN', messages: { 'zh-CN': zhCN } })],
      stubs: {
        ElPopover: elPopoverStub,
      },
    },
  })
}

describe('TriggerNextFirePreview', () => {
  beforeEach(() => {
    clearTriggerPreviewCache()
    previewCronMock.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('悬停时拉取并渲染下三次触发时间、星期与倒计时，且 30 秒内命中缓存不重复请求', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-10T03:00:00Z'))
    previewCronMock.mockResolvedValue({
      expr: '0 0 22 * * ?',
      valid: true,
      error: null,
      timezone: 'Asia/Shanghai',
      nextRuns: ['2026-12-10T14:00:00Z', '2026-12-11T14:00:00Z', '2026-12-12T14:00:00Z'],
    })

    const wrapper = mountPreview({
      nextFireTime: '2026-12-10T14:00:00Z',
      scheduleType: 'CRON',
      scheduleExpression: '0 0 22 * * ?',
      active: true,
    })

    expect(previewCronMock).not.toHaveBeenCalled()
    await wrapper.findComponent(elPopoverStub).vm.$emit('before-enter')
    await flushPromises()

    expect(previewCronMock).toHaveBeenCalledTimes(1)
    expect(previewCronMock).toHaveBeenCalledWith('0 0 22 * * ?', 3)

    const rows = wrapper.findAll('.next-fire-row')
    expect(rows).toHaveLength(3)
    expect(rows[0].classes()).toContain('is-next')
    expect(rows[0].get('.next-fire-row__step').text()).toBe('01')
    expect(rows[0].get('.next-fire-row__date').text()).toBe('2026-12-10')
    expect(rows[0].get('.next-fire-row__clock').text()).toBe('22:00:00')
    expect(rows[0].get('.next-fire-row__countdown').text()).toContain('11')
    expect(wrapper.get('.next-fire-card__tz').text()).toBe('Asia/Shanghai')

    // 再次触发悬停命中缓存
    await wrapper.findComponent(elPopoverStub).vm.$emit('before-enter')
    await flushPromises()
    expect(previewCronMock).toHaveBeenCalledTimes(1)
  })

  it('已暂停的 Cron 触发器在悬浮卡片中展示暂停提示', async () => {
    previewCronMock.mockResolvedValue({
      expr: '0 0 8 * * ?',
      valid: true,
      error: null,
      timezone: 'Asia/Shanghai',
      nextRuns: ['2026-12-11T00:00:00Z'],
    })

    const wrapper = mountPreview({
      nextFireTime: null,
      scheduleType: 'CRON',
      scheduleExpression: '0 0 8 * * ?',
      active: false,
    })

    await wrapper.findComponent(elPopoverStub).vm.$emit('before-enter')
    await flushPromises()
    expect(wrapper.find('.next-fire-card__paused').exists()).toBe(true)
  })

  it('非 Cron 或无表达式时退回普通时间文本，不渲染悬浮预览', () => {
    const wrapper = mountPreview({
      nextFireTime: '2026-12-10T14:00:00Z',
      scheduleType: 'FIXED_RATE',
      scheduleExpression: null,
      active: true,
    })

    expect(wrapper.find('.el-popover-stub').exists()).toBe(false)
    expect(wrapper.find('.next-fire-plain').exists()).toBe(true)
  })

  it('后端预览失败时展示降级提示，不抛出未捕获异常', async () => {
    previewCronMock.mockRejectedValue(new Error('network'))
    const wrapper = mountPreview({
      nextFireTime: '2026-12-10T14:00:00Z',
      scheduleType: 'CRON',
      scheduleExpression: '0 0 22 * * ?',
      active: true,
    })

    await wrapper.findComponent(elPopoverStub).vm.$emit('before-enter')
    await flushPromises()
    expect(wrapper.find('.next-fire-state.is-error').exists()).toBe(true)
  })

  it('formatFutureCountdown 覆盖即将触发、分钟、小时与天级倒计时', () => {
    const base = new Date('2026-12-10T00:00:00Z').getTime()
    const t = (key: string, params?: Record<string, number>) =>
      params ? `${key}:${JSON.stringify(params)}` : key

    expect(formatFutureCountdown('2026-12-10T00:00:30Z', t, base)).toBe('triggerList.nextFireSoon')
    expect(formatFutureCountdown('2026-12-10T00:25:00Z', t, base)).toBe(
      'triggerList.nextFireInMinutes:{"m":25}',
    )
    expect(formatFutureCountdown('2026-12-10T05:30:00Z', t, base)).toBe(
      'triggerList.nextFireInHoursMinutes:{"h":5,"m":30}',
    )
    expect(formatFutureCountdown('2026-12-12T04:00:00Z', t, base)).toBe(
      'triggerList.nextFireInDaysHours:{"d":2,"h":4}',
    )
  })
})
