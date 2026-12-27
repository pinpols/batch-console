// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import MEmptyState from './MEmptyState.vue'

describe('MEmptyState', () => {
  it('渲染标题、说明与操作按钮并触发对应事件', async () => {
    const wrapper = mount(MEmptyState, {
      props: {
        title: '暂无未处理告警',
        description: '当前筛选条件下没有需要值班处理的异常',
        tone: 'search',
        primaryActionLabel: '清除筛选',
        secondaryActionLabel: '刷新',
      },
      global: {
        stubs: {
          ElIcon: { template: '<span class="stub-icon"><slot /></span>' },
        },
      },
    })

    expect(wrapper.attributes('role')).toBe('status')
    expect(wrapper.text()).toContain('暂无未处理告警')
    expect(wrapper.text()).toContain('当前筛选条件下没有需要值班处理的异常')

    const buttons = wrapper.findAll('button')
    expect(buttons).toHaveLength(2)
    await buttons[0].trigger('click')
    await buttons[1].trigger('click')
    expect(wrapper.emitted('primary')).toHaveLength(1)
    expect(wrapper.emitted('secondary')).toHaveLength(1)
  })

  it('错误态使用 alert 语义角色', () => {
    const wrapper = mount(MEmptyState, {
      props: {
        title: '加载失败',
        tone: 'error',
        primaryActionLabel: '重新加载',
      },
      global: {
        stubs: {
          ElIcon: { template: '<span class="stub-icon"><slot /></span>' },
        },
      },
    })

    expect(wrapper.attributes('role')).toBe('alert')
    expect(wrapper.classes()).toContain('m-empty-state--error')
  })
})
