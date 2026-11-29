// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ActiveFilterBar from './ActiveFilterBar.vue'

describe('ActiveFilterBar', () => {
  it('空数组时不渲染容器', () => {
    const wrapper = mount(ActiveFilterBar, { props: { items: [] } })
    expect(wrapper.find('.active-filter-bar').exists()).toBe(false)
  })

  it('渲染已激活筛选标签并在关闭时派发 remove 事件', async () => {
    const wrapper = mount(ActiveFilterBar, {
      props: {
        items: [
          { key: 'status', label: '状态: 离线 / 已下线', type: 'danger' },
          { key: 'requester', label: '申请人: alice', type: 'info' },
        ],
      },
      global: {
        stubs: {
          ElTag: {
            props: ['type', 'closable'],
            emits: ['close'],
            template:
              '<span class="tag-stub" :data-type="type"><slot /><button class="close-btn" @click="$emit(\'close\')" /></span>',
          },
        },
      },
    })
    const tags = wrapper.findAll('.tag-stub')
    expect(tags).toHaveLength(2)
    expect(tags[0]!.text()).toContain('状态: 离线 / 已下线')
    await tags[0]!.find('.close-btn').trigger('click')
    expect(wrapper.emitted('remove')).toEqual([['status']])
  })
})
