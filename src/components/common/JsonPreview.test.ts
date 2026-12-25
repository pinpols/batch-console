// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import zhCN from '@/locales/zh-CN'
import JsonPreview from './JsonPreview.vue'

function mountPreview(data: unknown, props: Record<string, unknown> = {}) {
  const i18n = createI18n({
    legacy: false,
    locale: 'zh-CN',
    messages: { 'zh-CN': zhCN },
  })
  return mount(JsonPreview, {
    props: { data, ...props },
    global: { plugins: [i18n] },
  })
}

describe('JsonPreview', () => {
  it('将对象键名与子容器折叠触发器渲染在同一行，空容器不生成空折叠体', () => {
    const wrapper = mountPreview({ nested: { a: 1 }, emptyObj: {}, emptyArr: [] })
    const headRows = wrapper.findAll('.json-node__row--head')
    expect(
      headRows.some((row) => row.text().includes('"nested"') && row.text().includes('{')),
    ).toBe(true)
    expect(wrapper.text()).toContain('{}')
    expect(wrapper.text()).toContain('[]')
    wrapper.unmount()
  })

  it('默认适当展开前两层小容器，支持深层嵌套节点一键全部展开与收起并保留第一层可见', async () => {
    const deep = { l1: { l2: { l3: { leaf: 'deep-value' } } } }
    const wrapper = mountPreview(deep)
    // 默认展开根节点与小规模第 2 层（l1 -> l2 可见），但更深层（l3 -> deep-value）默认折叠
    expect(wrapper.text()).toContain('"l1"')
    expect(wrapper.text()).toContain('"l2"')
    expect(wrapper.text()).not.toContain('deep-value')
    const toggleBtn = wrapper.findAll('.json-preview__btn')[0]
    await toggleBtn.trigger('click')
    expect(wrapper.text()).toContain('deep-value')
    await toggleBtn.trigger('click')
    // 收起后保留第一层展开，隐藏深层内容
    expect(wrapper.text()).toContain('"l1"')
    expect(wrapper.text()).not.toContain('deep-value')
    wrapper.unmount()
  })

  it('保留超过安全整数范围的 int64 标识并兼容 HTML 实体编码与非法 JSON 提示', () => {
    const encoded = '&quot;id&quot;:9007199254740993'
    const wrapper = mountPreview(`{${encoded}}`)
    expect(wrapper.text()).toContain('9007199254740993')
    wrapper.unmount()

    const malformed = mountPreview('{broken')
    expect(malformed.find('.json-preview__badge--warn').exists()).toBe(true)
    expect(malformed.find('.json-preview__raw').text()).toBe('{broken')
    malformed.unmount()
  })

  it('支持树形与原文模式切换', async () => {
    const wrapper = mountPreview({ code: 'JOB_A', count: 3 })
    expect(wrapper.find('.json-node__group').exists()).toBe(true)
    const modeButtons = wrapper.findAll('.json-preview__mode-btn')
    await modeButtons[1].trigger('click')
    expect(wrapper.find('.json-preview__raw').text()).toContain('"code": "JOB_A"')
    wrapper.unmount()
  })
})
