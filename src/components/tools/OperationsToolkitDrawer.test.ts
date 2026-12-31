// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import OperationsToolkitDrawer from './OperationsToolkitDrawer.vue'

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({
    t: (key: string) => key,
  }),
}))

describe('OperationsToolkitDrawer', () => {
  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEYS.operationsToolkitState)
  })

  it('renders a fixed dialog with close-on-click-modal disabled, pill-tabs, and 3 tabs', () => {
    const wrapper = mount(OperationsToolkitDrawer, {
      props: { modelValue: true },
      global: {
        stubs: {
          'el-dialog': {
            props: ['modelValue', 'title', 'width', 'closeOnClickModal'],
            template:
              '<div v-if="modelValue" class="dialog-stub" :data-width="width" :data-close-modal="String(closeOnClickModal)"><slot /></div>',
          },
          'el-tabs': {
            props: ['modelValue'],
            template:
              '<div class="tabs-stub" :data-active="modelValue" :class="$attrs.class"><slot /></div>',
          },
          'el-tab-pane': {
            props: ['name', 'label'],
            template: '<section :data-tab="name">{{ label }}</section>',
          },
          TimezoneConverterPanel: true,
          CronToolPanel: true,
          FileInspectorPanel: true,
        },
      },
    })

    const dialog = wrapper.find('.dialog-stub')
    expect(dialog.attributes('data-width')).toBe('640px')
    expect(dialog.attributes('data-close-modal')).toBe('false')
    expect(wrapper.find('.tabs-stub').classes()).toContain('pill-tabs')
    const tabNames = wrapper.findAll('[data-tab]').map((node) => node.attributes('data-tab'))
    expect(tabNames).toEqual(['timezone', 'cron', 'file'])
    wrapper.unmount()
  })

  it('restores the last active tab from localStorage cache', () => {
    localStorage.setItem(STORAGE_KEYS.operationsToolkitState, JSON.stringify({ activeTab: 'cron' }))
    const wrapper = mount(OperationsToolkitDrawer, {
      props: { modelValue: true },
      global: {
        stubs: {
          'el-dialog': {
            props: ['modelValue'],
            template: '<div v-if="modelValue"><slot /></div>',
          },
          'el-tabs': {
            props: ['modelValue'],
            template: '<div class="tabs-stub" :data-active="modelValue"><slot /></div>',
          },
          'el-tab-pane': { template: '<div />' },
          TimezoneConverterPanel: true,
          CronToolPanel: true,
          FileInspectorPanel: true,
        },
      },
    })

    expect(wrapper.find('.tabs-stub').attributes('data-active')).toBe('cron')
    wrapper.unmount()
  })

  it('指定同页签二次打开仍能切回目标页签，无参重新打开则保留上次页签', async () => {
    const wrapper = mount(OperationsToolkitDrawer, {
      props: { modelValue: true, initialTab: 'file' },
      global: {
        stubs: {
          'el-dialog': {
            props: ['modelValue'],
            template: '<div v-if="modelValue"><slot /></div>',
          },
          'el-tabs': {
            props: ['modelValue'],
            emits: ['update:modelValue'],
            template:
              '<div class="tabs-stub" :data-active="modelValue"><button class="switch-cron" @click="$emit(\'update:modelValue\', \'cron\')" /><slot /></div>',
          },
          'el-tab-pane': { template: '<div />' },
          TimezoneConverterPanel: true,
          CronToolPanel: true,
          FileInspectorPanel: true,
        },
      },
    })

    expect(wrapper.find('.tabs-stub').attributes('data-active')).toBe('file')
    await wrapper.get('.switch-cron').trigger('click')
    expect(wrapper.find('.tabs-stub').attributes('data-active')).toBe('cron')

    // 关闭后再次以相同的 initialTab='file' 打开，应切回 'file'
    await wrapper.setProps({ modelValue: false, initialTab: 'file' })
    await wrapper.setProps({ modelValue: true, initialTab: 'file' })
    expect(wrapper.find('.tabs-stub').attributes('data-active')).toBe('file')

    // 切到 'cron' 关闭后，无参（initialTab: undefined）重新打开应保留 'cron'
    await wrapper.get('.switch-cron').trigger('click')
    await wrapper.setProps({ modelValue: false, initialTab: undefined })
    await wrapper.setProps({ modelValue: true, initialTab: undefined })
    expect(wrapper.find('.tabs-stub').attributes('data-active')).toBe('cron')

    wrapper.unmount()
  })
})
