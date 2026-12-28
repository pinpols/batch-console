// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { KeepAlive, defineComponent, h, nextTick, reactive, ref, watch } from 'vue'
import { useRouteOwnership } from './useRouteOwnership'

describe('useRouteOwnership', () => {
  it('仅在本页路径且激活态返回 true，跨页跳转瞬间立刻拦截旧页读写', () => {
    const route = reactive({ path: '/scheduler/snapshot' })
    const { isOwnedRouteActive, active, isOwnedActive } = useRouteOwnership(
      route,
      '/scheduler/snapshot',
    )
    expect(isOwnedRouteActive()).toBe(true)
    expect(isOwnedActive.value).toBe(true)

    // 路由切到批次日重放，即使 onDeactivated 尚未触发也立即拦截
    route.path = '/scheduler/batch-days'
    expect(isOwnedRouteActive()).toBe(false)
    expect(isOwnedActive.value).toBe(false)

    // 返回本页但处于失活态时仍拦截，重新激活后恢复
    route.path = '/scheduler/snapshot'
    active.value = false
    expect(isOwnedRouteActive()).toBe(false)
    active.value = true
    expect(isOwnedRouteActive()).toBe(true)
  })

  it('支持多路径共享组件（如队列/窗口/日历）的归属判定', () => {
    const route = reactive({ path: '/governance/calendars' })
    const { isOwnedRouteActive } = useRouteOwnership(route, [
      '/governance/queues',
      '/governance/windows',
      '/governance/calendars',
    ])
    expect(isOwnedRouteActive()).toBe(true)
    route.path = '/governance/windows'
    expect(isOwnedRouteActive()).toBe(true)
    route.path = '/scheduler/snapshot'
    expect(isOwnedRouteActive()).toBe(false)
  })

  it('真实 KeepAlive 跨页往返：离页不回写他页 URL，返回缓存页按新 tab 与最新权限同步', async () => {
    const route = reactive<{ path: string; query: Record<string, string> }>({
      path: '/scheduler/snapshot',
      query: { tab: 'history' },
    })
    const routerReplace = vi.fn((loc: { query: Record<string, string> }) => {
      route.query = { ...loc.query }
    })
    const canManageTriggers = ref(true)
    const loadCalls: string[] = []

    const SnapshotPage = defineComponent({
      name: 'SnapshotPage',
      setup() {
        const resolveTab = (raw: unknown) => {
          if (raw === 'triggers' && !canManageTriggers.value) return 'queues'
          return raw === 'history' || raw === 'triggers' ? raw : 'queues'
        }
        const activeTab = ref(resolveTab(route.query.tab))
        const { isOwnedRouteActive, isOwnedActive } = useRouteOwnership(
          route,
          '/scheduler/snapshot',
        )
        watch([() => route.query.tab, canManageTriggers, isOwnedActive], ([tab, , ownedActive]) => {
          if (!ownedActive) return
          const next = resolveTab(tab)
          if (next !== activeTab.value) {
            activeTab.value = next
            loadCalls.push(next)
          }
        })
        watch(activeTab, (tab) => {
          if (!isOwnedRouteActive()) return
          if (route.query.tab !== tab) {
            routerReplace({ query: { ...route.query, tab } })
          }
        })
        return () => h('div', { 'data-testid': 'snapshot-tab' }, activeTab.value)
      },
    })

    const OutboxPage = defineComponent({
      name: 'OutboxPage',
      setup() {
        return () => h('div', { 'data-testid': 'outbox-tab' }, route.query.tab ?? '')
      },
    })

    const activeView = ref<'snapshot' | 'outbox'>('snapshot')
    const Host = defineComponent({
      setup() {
        return () =>
          h(KeepAlive, null, {
            default: () => (activeView.value === 'snapshot' ? h(SnapshotPage) : h(OutboxPage)),
          })
      },
    })

    const wrapper = mount(Host)
    expect(wrapper.get('[data-testid="snapshot-tab"]').text()).toBe('history')

    // 1. 离开调度概览 -> 事件投递（tab=deliveries）
    route.path = '/observability/outbox'
    route.query = { tab: 'deliveries' }
    activeView.value = 'outbox'
    await nextTick()
    await nextTick()
    expect(wrapper.get('[data-testid="outbox-tab"]').text()).toBe('deliveries')
    expect(routerReplace).not.toHaveBeenCalled()
    expect(loadCalls).toEqual([])

    // 2. 返回缓存的调度概览，目标变为 tab=triggers（模拟 KeepAlive onActivated 时机）
    route.path = '/scheduler/snapshot'
    route.query = { tab: 'triggers' }
    activeView.value = 'snapshot'
    await nextTick()
    await nextTick()
    expect(wrapper.get('[data-testid="snapshot-tab"]').text()).toBe('triggers')
    expect(route.query.tab).toBe('triggers')
    expect(loadCalls).toEqual(['triggers'])

    // 3. 再次离页并在离页期间失去触发器权限，返回同 tab=triggers 应自动回退到 queues
    route.path = '/observability/outbox'
    route.query = { tab: 'retries' }
    activeView.value = 'outbox'
    await nextTick()
    canManageTriggers.value = false
    route.path = '/scheduler/snapshot'
    route.query = { tab: 'triggers' }
    activeView.value = 'snapshot'
    await nextTick()
    await nextTick()
    expect(wrapper.get('[data-testid="snapshot-tab"]').text()).toBe('queues')
    expect(route.query.tab).toBe('queues')
    wrapper.unmount()
  })
})
