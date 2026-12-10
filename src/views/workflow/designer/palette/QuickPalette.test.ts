// @vitest-environment jsdom
/**
 * QuickPalette 的 4 个场景：
 * - 渲染:visible=true 时挂载 dialog + input + 默认 6 类型行
 * - 搜索:输入后 filteredRows 收敛
 * - 选中(Enter / 点击):按自动连线规则创建节点,emit('created')
 * - Esc：触发 emit('update:visible', false)
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'

vi.mock('@/composables/useJobCodeOptions', async () => {
  const { ref } = await import('vue')
  return {
    useJobCodeOptions: () => ({
      loading: ref(false),
      options: ref<string[]>([]),
      load: vi.fn().mockResolvedValue([]),
      clear: vi.fn(),
    }),
  }
})

// tenant store 依赖 localStorage,jsdom 提供 window.localStorage 但模块顶层 ref 调用
// 在测试环境下可能在 setup 之前求值,直接 mock 一个最小实现
// tenant store 依赖 localStorage;测试中直接返回 plain object 让 `tenant.tenantId` 求值为字符串
vi.mock('@/stores/tenant', () => ({
  useTenantStore: () => ({
    tenantId: 'test-tenant',
    setTenantId: vi.fn(),
  }),
}))

import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import QuickPalette from './QuickPalette.vue'
import { useDesignerStore } from '../store/useDesignerStore'

const i18n = createI18n({
  legacy: false,
  locale: 'zh-CN',
  fallbackLocale: 'en-US',
  messages: {
    'zh-CN': {
      workflowDesignerPolish: {
        quickPaletteTitle: '快速节点',
        searchPlaceholder: '搜索',
        noResults: '无结果',
        quickPaletteHint: '↑↓',
      },
      workflowDesignerMvp: {
        autoConnect: {
          duplicateStart: '已有开始节点',
          multipleSelection: '请仅选一项',
          selectInsertionPoint: '请选择插入位置',
          cannotAppendAfterEnd: '不能追加',
          cannotInsertTerminal: '不能插入',
          invalidPlacement: '无效位置',
        },
      },
    },
    'en-US': {
      workflowDesignerPolish: {
        quickPaletteTitle: 'Quick',
        searchPlaceholder: 'Search',
        noResults: 'No results',
        quickPaletteHint: '↑↓',
      },
      workflowDesignerMvp: {
        autoConnect: {
          duplicateStart: 'Start exists',
          multipleSelection: 'Select one',
          selectInsertionPoint: 'Select insertion point',
          cannotAppendAfterEnd: 'Cannot append',
          cannotInsertTerminal: 'Cannot insert',
          invalidPlacement: 'Invalid placement',
        },
      },
    },
  },
})

function factory(visible = true) {
  setActivePinia(createPinia())
  const store = useDesignerStore()
  const wrapper = mount(QuickPalette, {
    props: { visible, centerX: 200, centerY: 300, layoutDirection: 'TB' },
    global: { plugins: [i18n] },
  })
  return { store, wrapper }
}

describe('QuickPalette', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    setActivePinia(createPinia())
  })

  it('visible 时渲染 input + 4 个可新建节点类型', async () => {
    const { wrapper } = factory(true)
    await nextTick()
    expect(wrapper.find('.quick-palette__mask').exists()).toBe(true)
    expect(wrapper.find('.quick-palette__input').exists()).toBe(true)
    const items = wrapper.findAll('.quick-palette__item')
    expect(items.length).toBe(4) // START / JOB / GATEWAY / END
  })

  it('搜索 "job" → 仅保留 JOB 类型行', async () => {
    const { wrapper } = factory(true)
    await nextTick()
    const input = wrapper.find('.quick-palette__input')
    await input.setValue('job')
    await nextTick()
    const items = wrapper.findAll('.quick-palette__item')
    expect(items.length).toBe(1)
    expect(items[0].text()).toContain('JOB')
  })

  it('点击 row → 创建节点,emit("created")', async () => {
    const { wrapper, store } = factory(true)
    await nextTick()
    expect(store.nodes.length).toBe(0)
    const items = wrapper.findAll('.quick-palette__item')
    // 找 JOB 行点击
    const jobItem = items.find((i) => i.text().trim().startsWith('JOB'))!
    await jobItem.trigger('click')
    await nextTick()
    expect(store.nodes.length).toBe(1)
    expect(store.nodes[0].nodeType).toBe('JOB')
    // centerX / centerY 是视口中心坐标，节点位置使用其左上角坐标（JOB 220×68 → 200-110=90, 300-34=266）。
    expect(store.nodes[0].x).toBe(90)
    expect(store.nodes[0].y).toBe(266)
    expect(wrapper.emitted('created')).toBeTruthy()
    expect(wrapper.emitted('update:visible')?.[0]).toEqual([false])
  })

  it('输入框按一次 ArrowDown 仅下移一项，不会因冒泡双倍步进', async () => {
    const { wrapper } = factory(true)
    await nextTick()
    const input = wrapper.find('.quick-palette__input')
    expect(wrapper.findAll('.quick-palette__item')[0].classes()).toContain('is-active')
    await input.trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    expect(wrapper.findAll('.quick-palette__item')[1].classes()).toContain('is-active')
  })

  it('Esc 关闭 → emit("update:visible", false)', async () => {
    const { wrapper } = factory(true)
    await nextTick()
    const panel = wrapper.find('.quick-palette__panel')
    await panel.trigger('keydown', { key: 'Escape' })
    expect(wrapper.emitted('update:visible')?.[0]).toEqual([false])
  })
})
