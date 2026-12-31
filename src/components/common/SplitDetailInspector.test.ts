// @vitest-environment jsdom

import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SplitDetailInspector from './SplitDetailInspector.vue'

vi.mock('vue-i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))

function mockViewport(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockReturnValue({
      matches,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  })
}

const stubs = {
  CopyableText: { props: ['text'], template: '<span>{{ text }}</span>' },
  JsonPreview: {
    props: ['data'],
    template: '<pre class="json-stub">{{ JSON.stringify(data) }}</pre>',
  },
  DetailDrawer: {
    props: ['visible', 'title'],
    template: '<div v-if="visible" class="drawer-fallback">{{ title }}</div>',
  },
  ElButton: {
    emits: ['click'],
    template: '<button @click="$emit(\'click\')"><slot /></button>',
  },
}

describe('SplitDetailInspector', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('宽屏下渲染无遮罩右侧检查器，支持按 Esc 收起', () => {
    mockViewport(true)
    const wrapper = mount(SplitDetailInspector, {
      props: {
        visible: true,
        title: '执行日志详情',
        metaRows: [{ label: 'Trace', value: 'trace-001' }],
        raw: { id: 1, result: 'SUCCESS' },
      },
      slots: { default: '<div class="main-table">table</div>' },
      global: { stubs },
    })

    expect(wrapper.find('.split-inspector--open').exists()).toBe(true)
    expect(wrapper.find('.split-inspector__panel').text()).toContain('trace-001')
    expect(wrapper.find('.drawer-fallback').exists()).toBe(false)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.emitted('update:visible')?.[0]).toEqual([false])
    wrapper.unmount()
  })

  it('宽屏下点击关闭按钮收起检查器', async () => {
    mockViewport(true)
    const wrapper = mount(SplitDetailInspector, {
      props: {
        visible: true,
        title: '执行日志详情',
        raw: { id: 1 },
      },
      slots: { default: '<div class="main-table">table</div>' },
      global: { stubs },
    })

    await wrapper.find('.split-inspector__close').trigger('click')
    expect(wrapper.emitted('update:visible')?.[0]).toEqual([false])
    wrapper.unmount()
  })

  it('窄屏下自动回落为 DetailDrawer，不渲染右侧分栏', () => {
    mockViewport(false)
    const wrapper = mount(SplitDetailInspector, {
      props: {
        visible: true,
        title: '执行日志详情',
        raw: { id: 1 },
      },
      slots: { default: '<div class="main-table">table</div>' },
      global: { stubs },
    })

    expect(wrapper.find('.split-inspector__panel').exists()).toBe(false)
    expect(wrapper.find('.drawer-fallback').exists()).toBe(true)
    wrapper.unmount()
  })
})
