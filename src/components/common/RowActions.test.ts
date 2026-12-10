// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import ElementPlus from 'element-plus'
import { createI18n } from 'vue-i18n'
import messages from '@/locales/zh-CN'
import RowActions from './RowActions.vue'

enableAutoUnmount(afterEach)

function mountRowActions(
  props: {
    actions: Array<{
      key: string
      label: string
      primary?: boolean
      danger?: boolean
      disabled?: boolean
      onClick: () => void
    }>
    inlineLimit?: number
  },
  onRowClick?: () => void,
) {
  return mount(
    defineComponent({
      setup: () => () => h('div', { onClick: onRowClick }, [h(RowActions, props)]),
    }),
    {
      attachTo: document.body,
      global: {
        plugins: [
          ElementPlus,
          createI18n({ legacy: false, locale: 'zh-CN', messages: { 'zh-CN': messages } }),
        ],
        directives: { 'track-click': () => {} },
      },
    },
  )
}

describe('RowActions', () => {
  it('操作数不超过 3 个时全部平铺展示，不渲染更多下拉', () => {
    const noop = vi.fn()
    const twoWrapper = mountRowActions({
      inlineLimit: 1,
      actions: [
        { key: 'detail', label: '查看详情', primary: true, onClick: noop },
        { key: 'trace', label: '链路诊断', onClick: noop },
      ],
    })
    expect(twoWrapper.find('.row-actions__more').exists()).toBe(false)
    expect(twoWrapper.find('.row-actions').classes()).not.toContain('row-actions--compact')
    expect(twoWrapper.findAll('button').map((btn) => btn.text().trim())).toEqual([
      '查看详情',
      '链路诊断',
    ])

    const threeWrapper = mountRowActions({
      inlineLimit: 1,
      actions: [
        { key: 'edit', label: '编辑', primary: true, onClick: noop },
        { key: 'test', label: '测试', onClick: noop },
        { key: 'delete', label: '删除', danger: true, onClick: noop },
      ],
    })
    expect(threeWrapper.find('.row-actions__more').exists()).toBe(false)
    expect(threeWrapper.find('.row-actions').classes()).toContain('row-actions--compact')
    expect(threeWrapper.findAll('button').map((btn) => btn.text().trim())).toEqual([
      '编辑',
      '测试',
      '删除',
    ])
  })

  it('剩余操作仅 1 项时直接平铺，避免更多菜单只含单个动作', () => {
    const noop = vi.fn()
    const wrapper = mountRowActions({
      inlineLimit: 3,
      actions: [
        { key: 'detail', label: '详情', primary: true, onClick: noop },
        { key: 'audit', label: '审计', onClick: noop },
        { key: 'download', label: '下载', onClick: noop },
        { key: 'archive', label: '归档', danger: true, onClick: noop },
      ],
    })
    expect(wrapper.find('.row-actions__more').exists()).toBe(false)
    expect(wrapper.findAll('button').map((btn) => btn.text().trim())).toEqual([
      '详情',
      '审计',
      '下载',
      '归档',
    ])
  })

  it('超过 3 个操作时默认直显 2 项并折叠其余，且打开和执行菜单动作不会触发行详情', async () => {
    const openRow = vi.fn()
    const archive = vi.fn()
    const noop = vi.fn()
    const wrapper = mountRowActions(
      {
        actions: [
          { key: 'detail', label: '查看详情', primary: true, onClick: openRow },
          { key: 'audit', label: '审计', onClick: noop },
          { key: 'redispatch', label: '重新分发', onClick: noop },
          { key: 'archive', label: '归档', danger: true, onClick: archive },
        ],
      },
      openRow,
    )
    const buttons = wrapper.findAll('button').map((btn) => btn.text().trim())
    expect(buttons.slice(0, 2)).toEqual(['查看详情', '审计'])
    expect(wrapper.find('.row-actions').classes()).toContain('row-actions--compact')
    await wrapper.get('.row-actions__more').trigger('click')
    expect(openRow).not.toHaveBeenCalled()
    const items = Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'))
    expect(items).toHaveLength(2)
    items[1].click()
    await vi.waitFor(() => expect(archive).toHaveBeenCalledOnce())
    expect(openRow).not.toHaveBeenCalled()
  })
})
