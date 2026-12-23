// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import MPickerSheet from './MPickerSheet.vue'

vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key }),
}))

function render() {
  return mount(MPickerSheet, {
    props: {
      open: true,
      title: '选择租户',
      modelValue: 'ta',
      options: [
        { value: 'ta', label: 'ta' },
        { value: 'tb', label: 'tb' },
      ],
      searchable: true,
    },
    global: { stubs: { Teleport: true, transition: false } },
  })
}

describe('MPickerSheet', () => {
  it('打开时聚焦面板，关闭或选择后归还触发控件', async () => {
    const trigger = document.createElement('button')
    trigger.textContent = 'trigger'
    document.body.appendChild(trigger)
    trigger.focus()
    const wrapper = mount(MPickerSheet, {
      props: {
        open: false,
        title: '选择租户',
        modelValue: 'ta',
        options: [
          { value: 'ta', label: 'ta' },
          { value: 'tb', label: 'tb' },
        ],
      },
      attachTo: document.body,
      global: { stubs: { Teleport: true, transition: false } },
    })
    await wrapper.setProps({ open: true })
    await nextTick()
    await nextTick()
    expect(document.activeElement).toBe(wrapper.get('.m-picker__sheet').element)

    await wrapper.get('.m-picker__mask').trigger('keydown', { key: 'Escape' })
    expect(wrapper.emitted('update:open')?.at(-1)).toEqual([false])
    await wrapper.setProps({ open: false })
    await nextTick()
    await nextTick()
    expect(document.activeElement).toBe(trigger)

    await wrapper.setProps({ open: true })
    await nextTick()
    await nextTick()
    expect(document.activeElement).toBe(wrapper.get('.m-picker__sheet').element)
    await wrapper.findAll('.m-picker__option')[0].trigger('click')
    expect(wrapper.emitted('select')?.at(-1)).toEqual(['ta'])
    expect(wrapper.emitted('update:open')?.at(-1)).toEqual([false])
    await wrapper.setProps({ open: false })
    await nextTick()
    await nextTick()
    expect(document.activeElement).toBe(trigger)
    wrapper.unmount()
    trigger.remove()
  })

  it('重复打开清空上次搜索词，Esc 关闭并发出事件', async () => {
    const wrapper = render()
    const input = wrapper.get('input')
    await input.setValue('tb')
    expect(wrapper.find('.m-picker__search-clear').exists()).toBe(true)

    await wrapper.setProps({ open: false })
    await wrapper.setProps({ open: true })
    await nextTick()
    expect((wrapper.get('input').element as HTMLInputElement).value).toBe('')
    expect(wrapper.find('.m-picker__search-clear').exists()).toBe(false)

    await wrapper.get('.m-picker__mask').trigger('keydown', { key: 'Escape' })
    expect(wrapper.emitted('update:open')?.at(-1)).toEqual([false])
    wrapper.unmount()
  })
})
