// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import zhCN from '@/locales/zh-CN'
import RawJsonDisclosure from './RawJsonDisclosure.vue'
import StructuredSummaryList from './StructuredSummaryList.vue'

vi.mock('@/utils/clipboard', () => ({ copyText: vi.fn().mockResolvedValue(undefined) }))

enableAutoUnmount(afterEach)

const i18n = createI18n({
  legacy: false,
  locale: 'zh-CN',
  messages: { 'zh-CN': zhCN },
})

describe('RawJsonDisclosure', () => {
  it('默认折叠，点击展开后展示 JsonPreview 并支持一键复制', async () => {
    const wrapper = mount(RawJsonDisclosure, {
      props: { data: { id: 42, status: 'OK' } },
      global: {
        plugins: [i18n],
        stubs: {
          ElTooltip: { template: '<span><slot /></span>' },
          JsonPreview: {
            props: ['data'],
            template: '<pre data-test="raw-json">{{ JSON.stringify(data) }}</pre>',
          },
        },
      },
    })

    expect(wrapper.find('[data-test="raw-json"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('2')

    await wrapper.get('.raw-json-disclosure__trigger').trigger('click')
    expect(wrapper.get('[data-test="raw-json"]').text()).toContain('"id":42')
  })
})

describe('StructuredSummaryList', () => {
  it('将动态对象提炼为结构化键值摘要并应用中文标签映射', () => {
    const wrapper = mount(StructuredSummaryList, {
      props: {
        data: { runningJobs: '3', dailyTriggers: '12', nested: { a: 1, b: 2 } },
        labelMap: { runningJobs: '运行中作业', dailyTriggers: '当日触发次数' },
        layout: 'cards',
      },
      global: {
        plugins: [i18n],
        stubs: {
          CopyableText: { props: ['text'], template: '<span>{{ text }}</span>' },
        },
      },
    })

    expect(wrapper.text()).toContain('运行中作业')
    expect(wrapper.text()).toContain('3')
    expect(wrapper.text()).toContain('当日触发次数')
    expect(wrapper.text()).toContain('12')
    expect(wrapper.text()).toContain('2 项')
  })

  it('自动将 ISO-8601 时间字符串按展示时区格式化，不裸露原始 UTC 串', () => {
    const wrapper = mount(StructuredSummaryList, {
      props: {
        data: {
          policyCode: 'aa122sa',
          createdAt: '2026-12-31T10:55:10.701881Z',
          updatedAt: '2026-12-31T10:55:10.701881Z',
        },
        labelMap: {
          policyCode: '策略编码',
          createdAt: '创建时间',
          updatedAt: '更新时间',
        },
        layout: 'cards',
      },
      global: {
        plugins: [i18n],
      },
    })

    const text = wrapper.text()
    expect(text).toContain('aa122sa')
    expect(text).not.toContain('2026-12-31T10:55:10.701881Z')
    expect(text).toMatch(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/)
  })
})
