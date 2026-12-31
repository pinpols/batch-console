// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import zhCN from '@/locales/zh-CN'
import RawJsonDisclosure from './RawJsonDisclosure.vue'
import StructuredSummaryList from './StructuredSummaryList.vue'

const copyTextMock = vi.hoisted(() => vi.fn().mockResolvedValue(true))
vi.mock('@/utils/clipboard', () => ({ copyText: copyTextMock }))

enableAutoUnmount(afterEach)

const i18n = createI18n({
  legacy: false,
  locale: 'zh-CN',
  messages: { 'zh-CN': zhCN },
})

function mountDisclosure(data: unknown) {
  return mount(RawJsonDisclosure, {
    props: { data },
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
}

describe('RawJsonDisclosure', () => {
  beforeEach(() => {
    copyTextMock.mockReset()
    copyTextMock.mockResolvedValue(true)
  })

  it('默认折叠，点击展开后展示 JsonPreview 并支持一键复制', async () => {
    const wrapper = mountDisclosure({ id: 42, status: 'OK' })

    expect(wrapper.find('[data-test="raw-json"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('2')

    await wrapper.get('.raw-json-disclosure__trigger').trigger('click')
    expect(wrapper.get('[data-test="raw-json"]').text()).toContain('"id":42')

    await wrapper.get('.raw-json-disclosure__btn').trigger('click')
    await flushPromises()
    expect(copyTextMock).toHaveBeenCalledOnce()
    expect(wrapper.find('.raw-json-disclosure__btn .is-copied').exists()).toBe(true)
  })

  it('字符串 JSON 复制时保留原文，不把大整数改写为带引号字符串', async () => {
    const raw = '{"id":9007199254740993,"name":"demo"}'
    const wrapper = mountDisclosure(raw)

    await wrapper.get('.raw-json-disclosure__btn').trigger('click')
    await flushPromises()
    expect(copyTextMock).toHaveBeenCalledWith(raw)
    expect(wrapper.find('.raw-json-disclosure__btn .is-copied').exists()).toBe(true)
  })

  it('显式传入字符串 "null" 不被 hasPayload 静默隐藏，且复制原文 "null"', async () => {
    const wrapper = mountDisclosure('null')
    expect(wrapper.find('.raw-json-disclosure').exists()).toBe(true)

    await wrapper.get('.raw-json-disclosure__btn').trigger('click')
    await flushPromises()
    expect(copyTextMock).toHaveBeenCalledWith('null')
  })

  it('copyText 返回 false 时不展示成功图标并弹出失败提示', async () => {
    const errorSpy = vi
      .spyOn(ElMessage, 'error')
      .mockImplementation(() => ({ close: vi.fn() }) as never)
    copyTextMock.mockResolvedValueOnce(false)
    const wrapper = mountDisclosure({ id: 1 })

    await wrapper.get('.raw-json-disclosure__btn').trigger('click')
    await flushPromises()
    expect(wrapper.find('.raw-json-disclosure__btn .is-copied').exists()).toBe(false)
    expect(errorSpy).toHaveBeenCalledOnce()
    errorSpy.mockRestore()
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
