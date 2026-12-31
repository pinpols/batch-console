// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import OperationsToolkitDrawer from './OperationsToolkitDrawer.vue'

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({
    t: (key: string) => key,
  }),
}))

describe('OperationsToolkitDrawer', () => {
  it('renders an auto-height dialog with pill-tabs and the 3 streamlined tool tabs', () => {
    const wrapper = mount(OperationsToolkitDrawer, {
      props: { modelValue: true },
      global: {
        stubs: {
          'el-dialog': {
            props: ['modelValue', 'title', 'width'],
            template:
              '<div v-if="modelValue" class="dialog-stub" :data-width="width"><slot /></div>',
          },
          'el-tabs': {
            props: ['modelValue'],
            template: '<div class="tabs-stub" :class="$attrs.class"><slot /></div>',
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

    expect(wrapper.find('.dialog-stub').attributes('data-width')).toBe('640px')
    expect(wrapper.find('.tabs-stub').classes()).toContain('pill-tabs')
    const tabNames = wrapper.findAll('[data-tab]').map((node) => node.attributes('data-tab'))
    expect(tabNames).toEqual(['timezone', 'cron', 'file'])
    wrapper.unmount()
  })
})
