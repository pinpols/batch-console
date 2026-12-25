// @vitest-environment jsdom

import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import ListPageQueryBar from './ListPageQueryBar.vue'
import OpsFilterToolbar from './OpsFilterToolbar.vue'
import { computeQueryBarKeepCount, countActiveOverflowFilters } from './queryBarOverflow'

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))
vi.mock('vue-router', () => ({ useRoute: () => ({ path: '/query-bar-test' }) }))

const stubs = {
  ElForm: { template: '<form class="el-form--inline"><slot /></form>' },
  ElFormItem: { template: '<div class="el-form-item"><slot /></div>' },
  ElButton: { template: '<button><slot /></button>' },
  ElIcon: { template: '<span><slot /></span>' },
}

describe('列表筛选工具栏', () => {
  it('桌面默认左置单行且字段数量变化不抖动，显式上置标签仍可使用', async () => {
    const count = ref(1)
    const wrapper = mount(ListPageQueryBar, {
      props: { collapsible: false },
      slots: {
        default: () =>
          Array.from({ length: count.value }, () => h('div', { class: 'el-form-item' }, '字段')),
      },
      global: { stubs },
    })

    expect(wrapper.classes()).toContain('query-form--label-left')
    count.value = 4
    await nextTick()
    expect(wrapper.classes()).toContain('query-form--label-left')
    await wrapper.setProps({ labelPosition: 'top' })
    expect(wrapper.classes()).not.toContain('query-form--label-left')
    await wrapper.setProps({ labelPosition: 'left' })
    expect(wrapper.classes()).toContain('query-form--label-left')
  })

  it('列表与运维筛选的操作顺序一致，并分别发出原有事件', async () => {
    const options = { global: { stubs } }
    const list = mount(ListPageQueryBar, { ...options, props: { collapsible: false } })
    const ops = mount(OpsFilterToolbar, options)
    for (const wrapper of [list, ops]) {
      const buttons = wrapper.findAll('button')
      expect(buttons.map((button) => button.text())).toEqual([
        'common.search',
        'common.reset',
        'common.refresh',
      ])
      await buttons[1].trigger('click')
      await buttons[2].trigger('click')
      expect(wrapper.emitted('reset')).toHaveLength(1)
      expect(wrapper.emitted('refresh')).toHaveLength(1)
    }
    await list.find('form').trigger('submit')
    await ops.findAll('button')[0].trigger('click')
    expect(list.emitted('search')).toHaveLength(1)
    expect(ops.emitted('search')).toHaveLength(1)
  })

  it('默认不渲染收起/更多筛选按钮，支持前置模式插槽与全部必要筛选直接展示', () => {
    const wrapper = mount(ListPageQueryBar, {
      slots: {
        leading: '<div class="mode-switch">模式</div>',
        default: '<div class="primary">主筛选</div>',
      },
      global: {
        stubs: { ...stubs, ElButton: { template: '<button v-bind="$attrs"><slot /></button>' } },
      },
    })

    expect(wrapper.find('.mode-switch').exists()).toBe(true)
    expect(wrapper.find('.primary').exists()).toBe(true)
    expect(wrapper.find('.query-collapse-toggle').exists()).toBe(false)
    expect(wrapper.find('.query-advanced-toggle').exists()).toBe(false)
  })

  it('方案 A 溢出计算：宽屏全部单行保留，窄屏溢出按预算收进更多筛选并至少保留 1 项', () => {
    // 宽屏 1600px 放得下 5 项 + 操作组，不折叠
    expect(
      computeQueryBarKeepCount({
        availableWidth: 1600,
        actionsWidth: 210,
        itemWidths: [200, 180, 160, 180, 260],
        gap: 8,
      }),
    ).toBe(5)

    // 窄屏 980px 放不下 5 项，扣除操作组 210 与更多筛选预留 108（剩余 662px）后保留前 3 项（200+8+180+8+160=556）
    expect(
      computeQueryBarKeepCount({
        availableWidth: 980,
        actionsWidth: 210,
        itemWidths: [200, 180, 160, 180, 260],
        gap: 8,
      }),
    ).toBe(3)

    // 极窄桌面仍至少保留第 1 个主筛选项；移动 <=640px 不触发桌面折叠
    expect(
      computeQueryBarKeepCount({
        availableWidth: 680,
        actionsWidth: 260,
        itemWidths: [400, 200],
        gap: 8,
      }),
    ).toBe(1)
    expect(
      computeQueryBarKeepCount({
        availableWidth: 500,
        actionsWidth: 200,
        itemWidths: [260, 260],
        gap: 8,
      }),
    ).toBe(2)
  })

  it('统计溢出容器内已激活的筛选项数量（输入框与下拉已选值）', () => {
    const host = document.createElement('div')
    host.innerHTML = `
      <div class="el-form-item"><input value="alert.close" /></div>
      <div class="el-form-item"><input value="   " /></div>
      <div class="el-form-item"><span class="el-select__selected-item">SUCCESS</span></div>
      <div class="el-form-item"><span class="el-select__selected-item is-placeholder">全部</span></div>
    `
    expect(countActiveOverflowFilters(host)).toBe(2)
    expect(countActiveOverflowFilters(null)).toBe(0)
  })
})
