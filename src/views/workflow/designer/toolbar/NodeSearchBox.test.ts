// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { defineComponent } from 'vue'
import NodeSearchBox from './NodeSearchBox.vue'
import { useDesignerStore } from '../store/useDesignerStore'

const i18n = createI18n({
  legacy: false,
  locale: 'zh-CN',
  messages: {
    'zh-CN': {
      workflowDesignerSearch: {
        placeholder: '搜索节点',
        noMatch: '无匹配节点',
        noData: '暂无节点',
      },
    },
  },
})

const SelectStub = defineComponent({
  name: 'ElSelect',
  props: ['modelValue'],
  emits: ['change', 'clear'],
  template: '<div class="select-stub" :data-value="modelValue"><slot /></div>',
})

const OptionStub = defineComponent({
  name: 'ElOption',
  props: ['value', 'label'],
  template: '<div class="option-stub" :data-value="value">{{ label }}</div>',
})

describe('NodeSearchBox', () => {
  it('echoes the selected workflow node and clears with the canvas selection', async () => {
    setActivePinia(createPinia())
    const store = useDesignerStore()
    store.nodes.push({
      id: 'job-a',
      nodeCode: 'job-a',
      nodeName: 'Import data',
      nodeType: 'JOB',
      x: 0,
      y: 0,
      attrs: {},
    })
    const wrapper = mount(NodeSearchBox, {
      global: { plugins: [i18n], stubs: { ElSelect: SelectStub, ElOption: OptionStub } },
    })
    const select = wrapper.findComponent(SelectStub)

    select.vm.$emit('change', 'job-a')
    await wrapper.vm.$nextTick()
    expect(wrapper.emitted('focus')).toEqual([['job-a']])
    expect(select.attributes('data-value')).toBe('')

    store.setSelection(['job-a'])
    await wrapper.vm.$nextTick()
    expect(select.attributes('data-value')).toBe('job-a')

    select.vm.$emit('clear')
    await wrapper.vm.$nextTick()
    expect(store.selectedIds.size).toBe(0)
    expect(select.attributes('data-value')).toBe('')
  })

  it('lists END nodes after the other nodes', () => {
    setActivePinia(createPinia())
    const store = useDesignerStore()
    for (const node of [
      { id: 'end', nodeCode: 'end', nodeName: 'END', nodeType: 'END' as const },
      { id: 'start', nodeCode: 'start', nodeName: 'START', nodeType: 'START' as const },
      { id: 'job', nodeCode: 'job', nodeName: 'JOB', nodeType: 'JOB' as const },
      { id: 'end-2', nodeCode: 'end-2', nodeName: 'END 2', nodeType: 'END' as const },
    ]) {
      store.nodes.push({ ...node, x: 0, y: 0, attrs: {} })
    }
    const wrapper = mount(NodeSearchBox, {
      global: { plugins: [i18n], stubs: { ElSelect: SelectStub, ElOption: OptionStub } },
    })

    expect(
      wrapper.findAll('.option-stub').map((option) => option.attributes('data-value')),
    ).toEqual(['start', 'job', 'end', 'end-2'])
  })

  it('renders and locates WAIT and legacy TASK passthrough nodes with shared icons', async () => {
    setActivePinia(createPinia())
    const store = useDesignerStore()
    store.nodes.push(
      {
        id: 'wait-1',
        nodeCode: 'wait-1',
        nodeName: 'Wait File Arrival',
        nodeType: 'WAIT',
        x: 0,
        y: 0,
        attrs: {},
      },
      {
        id: 'task-1',
        nodeCode: 'task-1',
        nodeName: 'Legacy Task Step',
        nodeType: 'TASK',
        x: 100,
        y: 0,
        attrs: {},
      },
    )
    const OptionWithSlotStub = defineComponent({
      name: 'ElOption',
      props: ['value', 'label'],
      template: '<div class="option-stub" :data-value="value"><slot /></div>',
    })
    const wrapper = mount(NodeSearchBox, {
      global: { plugins: [i18n], stubs: { ElSelect: SelectStub, ElOption: OptionWithSlotStub } },
    })

    const options = wrapper.findAll('.option-stub')
    expect(options.map((option) => option.attributes('data-value'))).toEqual(['wait-1', 'task-1'])
    expect(wrapper.findAll('.node-search__icon')).toHaveLength(2)

    const select = wrapper.findComponent(SelectStub)
    select.vm.$emit('change', 'wait-1')
    select.vm.$emit('change', 'task-1')
    await wrapper.vm.$nextTick()
    expect(wrapper.emitted('focus')).toEqual([['wait-1'], ['task-1']])
  })
})
