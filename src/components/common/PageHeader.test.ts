// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import PageHeader from './PageHeader.vue'

vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key }),
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({
    path: '/observability/alert-routings',
    fullPath: '/observability/alert-routings',
    meta: { title: '告警路由（预留）' },
  }),
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), forward: vi.fn() }),
}))

describe('PageHeader 空动作插槽归零', () => {
  it('actions 插槽仅渲染 v-if=false 注释节点且标题已由顶栏承接时整行不占高度', async () => {
    const showCreate = ref(false)
    const Host = defineComponent({
      setup() {
        return () =>
          h(PageHeader, null, {
            actions: () => (showCreate.value ? [h('button', '新建')] : []),
          })
      },
    })
    const wrapper = mount(Host, {
      global: { stubs: { ElTooltip: true, ElIcon: true } },
    })
    expect(wrapper.find('.page-header').exists()).toBe(false)

    showCreate.value = true
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.page-header').exists()).toBe(true)
    expect(wrapper.text()).toContain('新建')
    wrapper.unmount()
  })
})
