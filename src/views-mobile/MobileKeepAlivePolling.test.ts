// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, KeepAlive, nextTick, reactive, ref } from 'vue'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import MWorkers from './MWorkers.vue'
import MOpsSummary from './MOpsSummary.vue'

const mocks = vi.hoisted(() => ({
  tenant: null as unknown as { tenantId: string },
  access: null as unknown as { allowed: boolean; frozen: boolean },
  auth: null as unknown as { userInfo: { username: string } },
  permission: null as unknown as { visibleGroups: Array<{ children: Array<{ path: string }> }> },
  queryWorkers: vi.fn(),
  getSummary: vi.fn(),
  outboxCount: vi.fn(),
}))

vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => mocks.auth }))
vi.mock('@/stores/permission', () => ({ usePermissionStore: () => mocks.permission }))
vi.mock('@/composables/usePermission', async () => {
  const { computed } = await import('vue')
  return {
    usePermission: () => ({ canMutateConfig: computed(() => mocks.access.allowed) }),
  }
})
vi.mock('@/composables/useWriteAvailability', async () => {
  const { ref: vueRef } = await import('vue')
  return {
    useWriteAvailability: () => ({
      writesFrozen: vueRef(false),
      ensureWriteAvailable: () => !mocks.access.frozen,
    }),
  }
})
vi.mock('@/composables/useCopy', () => ({ useCopy: () => ({ copy: vi.fn() }) }))
vi.mock('@/composables/queries/useConsoleMeta', () => ({
  useConsoleMetaEnumsQuery: () => ({ data: ref({}) }),
}))
vi.mock('@/layout-mobile/MActionSheet', () => ({
  confirmActionSheet: vi.fn().mockResolvedValue('confirm'),
}))
vi.mock('@/api/workers', () => ({
  queryWorkers: mocks.queryWorkers,
  drainWorker: vi.fn(),
  forceWorkerOffline: vi.fn(),
  takeoverWorker: vi.fn(),
  warmupWorker: vi.fn(),
}))
vi.mock('@/api/ops', () => ({ getOpsSummary: mocks.getSummary }))
vi.mock('@/api/observabilityQueries', () => ({
  queryOutboxRetriesPage: mocks.outboxCount,
}))
vi.mock('vue-router', () => ({ useRoute: () => ({ query: {} }) }))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}))

enableAutoUnmount(afterEach)

const OtherPage = defineComponent({
  name: 'OtherMobilePage',
  setup() {
    return () => h('div', 'other')
  },
})

const stubs = {
  MPullRefresh: { props: ['onRefresh'], template: '<div><slot /></div>' },
  MSkeleton: true,
  MSearchBar: true,
  MTenantDailyProgress: true,
  RouterLink: { props: ['to'], template: '<a><slot /></a>' },
}

function mountCachedPage(component: ReturnType<typeof defineComponent>) {
  const Parent = defineComponent({
    props: { showPage: { type: Boolean, default: true } },
    setup(props) {
      return () =>
        h(KeepAlive, null, {
          default: () => (props.showPage ? h(component) : h(OtherPage)),
        })
    },
  })
  return mount(Parent, { props: { showPage: true }, global: { stubs } })
}

beforeEach(() => {
  vi.useFakeTimers()
  mocks.tenant = reactive({ tenantId: 'tenant-a' })
  mocks.access = reactive({ allowed: true, frozen: false })
  mocks.auth = reactive({ userInfo: { username: 'operator-a' } })
  mocks.permission = reactive({ visibleGroups: [] })
  mocks.queryWorkers.mockReset().mockResolvedValue([{ workerCode: 'worker-a', status: 'ONLINE' }])
  mocks.getSummary.mockReset().mockResolvedValue({ failedJobs: 0, openAlerts: 0 })
  mocks.outboxCount.mockReset().mockResolvedValue({ total: 0 })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('移动端 KeepAlive 页面轮询停止与恢复', () => {
  it('切走至少一个完整周期无 Worker 列表读取，切回无立即刷新且无重复计时器', async () => {
    const wrapper = mountCachedPage(MWorkers)
    try {
      await flushPromises()
      expect(mocks.queryWorkers).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(30_000)
      await flushPromises()
      expect(mocks.queryWorkers).toHaveBeenCalledTimes(2)

      await wrapper.setProps({ showPage: false })
      await nextTick()
      await vi.advanceTimersByTimeAsync(33_000)
      await flushPromises()
      expect(mocks.queryWorkers).toHaveBeenCalledTimes(2)

      await wrapper.setProps({ showPage: true })
      await nextTick()
      await flushPromises()
      expect(mocks.queryWorkers).toHaveBeenCalledTimes(2)
      await vi.advanceTimersByTimeAsync(30_000)
      await flushPromises()
      expect(mocks.queryWorkers).toHaveBeenCalledTimes(3)
    } finally {
      wrapper.unmount()
    }
  })

  it('概览切走后页面轮询停止，切回后无立即刷新且恢复单计时器', async () => {
    const wrapper = mountCachedPage(MOpsSummary)
    try {
      await flushPromises()
      expect(mocks.getSummary).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(30_000)
      await flushPromises()
      expect(mocks.getSummary).toHaveBeenCalledTimes(2)

      await wrapper.setProps({ showPage: false })
      await nextTick()
      await vi.advanceTimersByTimeAsync(31_000)
      await flushPromises()
      expect(mocks.getSummary).toHaveBeenCalledTimes(2)

      await wrapper.setProps({ showPage: true })
      await nextTick()
      await flushPromises()
      expect(mocks.getSummary).toHaveBeenCalledTimes(2)
      await vi.advanceTimersByTimeAsync(30_000)
      await flushPromises()
      expect(mocks.getSummary).toHaveBeenCalledTimes(3)
    } finally {
      wrapper.unmount()
    }
  })
})
