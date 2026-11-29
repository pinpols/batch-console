// @vitest-environment jsdom
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useRouteTab } from './useRouteTab'

const state = vi.hoisted(() => ({
  query: {} as Record<string, unknown>,
  replace: vi.fn(),
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: state.query }),
  useRouter: () => ({ replace: state.replace }),
}))

describe('useRouteTab', () => {
  beforeEach(() => {
    state.query = {}
    state.replace.mockReset()
  })

  it('从 route.query.tab 初始化有效页签并在切换时写回 URL', async () => {
    state.query = { tab: 'file' }
    let tabRef!: ReturnType<typeof useRouteTab<'operation' | 'file'>>
    mount(
      defineComponent({
        setup() {
          tabRef = useRouteTab({ tabs: ['operation', 'file'] as const })
          return () => h('div', tabRef.value)
        },
      }),
    )
    expect(tabRef.value).toBe('file')
    tabRef.value = 'operation'
    await nextTick()
    expect(state.replace).toHaveBeenCalledWith({ query: { tab: 'operation' } })
  })

  it('权限列表动态缩窄时自动回退到首个允许页签', async () => {
    const allowed = ref<readonly ('a' | 'b')[]>(['a', 'b'])
    state.query = { tab: 'b' }
    let tabRef!: ReturnType<typeof useRouteTab<'a' | 'b'>>
    mount(
      defineComponent({
        setup() {
          tabRef = useRouteTab({ tabs: () => allowed.value })
          return () => h('div', tabRef.value)
        },
      }),
    )
    expect(tabRef.value).toBe('b')
    allowed.value = ['a']
    await nextTick()
    expect(tabRef.value).toBe('a')
  })
})
