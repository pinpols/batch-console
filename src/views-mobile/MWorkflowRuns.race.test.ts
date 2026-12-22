// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, reactive, ref } from 'vue'
import { enableAutoUnmount, flushPromises, shallowMount } from '@vue/test-utils'
import MWorkflowRuns from './MWorkflowRuns.vue'
import { triggerMobileTopSearch } from '@/layout-mobile/useMobileTopSearch'

const mocks = vi.hoisted(() => ({
  tenant: null as unknown as { tenantId: string },
  definitions: vi.fn(),
  workflowRuns: vi.fn(),
  workflowRunDetail: vi.fn(),
  push: vi.fn(),
}))

vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('@/api/workflowQueries', () => ({ queryWorkflowDefinitions: mocks.definitions }))
vi.mock('@/api/instance', () => ({
  instanceApi: {
    workflowRuns: mocks.workflowRuns,
    workflowRunDetail: mocks.workflowRunDetail,
  },
}))
vi.mock('@/api/workflowRuns', () => ({
  pauseWorkflowRun: vi.fn(),
  resumeWorkflowRun: vi.fn(),
  terminateWorkflowRun: vi.fn(),
}))
vi.mock('@/composables/usePermission', async () => {
  const { computed } = await import('vue')
  return { usePermission: () => ({ canWriteSystem: computed(() => true) }) }
})
vi.mock('@/composables/useWriteAvailability', async () => {
  const { ref: vueRef } = await import('vue')
  return { useWriteAvailability: () => ({ writesFrozen: vueRef(false) }) }
})
vi.mock('@/composables/queries/useConsoleMeta', () => ({
  useConsoleMetaEnumsQuery: () => ({ data: ref({}) }),
}))
vi.mock('@/layout-mobile/MActionSheet', () => ({
  confirmActionSheet: vi.fn().mockResolvedValue('confirm'),
}))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: mocks.push }) }))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}))

enableAutoUnmount(afterEach)

const SearchStub = defineComponent({
  props: { modelValue: { type: String, default: '' } },
  emits: ['update:modelValue', 'search'],
  setup(props, { emit, expose }) {
    expose({ focus: vi.fn() })
    return () =>
      h('input', {
        class: 'workflow-search',
        value: props.modelValue,
        onInput: (event: Event) => {
          const value = (event.target as HTMLInputElement).value
          emit('update:modelValue', value)
          emit('search', value)
        },
      })
  },
})

function render() {
  return shallowMount(MWorkflowRuns, {
    global: {
      stubs: {
        MPullRefresh: { props: ['onRefresh'], template: '<div><slot /></div>' },
        MSearchBar: SearchStub,
      },
    },
  })
}

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason: unknown) => void
}
function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok
    reject = fail
  })
  return { promise, resolve, reject }
}

interface CountRequest {
  runStatus?: string
  deferred: Deferred<{ records: unknown[]; total: number }>
}

function setupDefaultMocks() {
  mocks.definitions.mockReset().mockResolvedValue([])
  mocks.workflowRuns.mockReset().mockImplementation((query: { pageSize?: number }) => {
    if (query.pageSize === 1) return Promise.resolve({ records: [], total: 0 })
    return Promise.resolve({
      records: [{ id: 101, workflowDefinitionId: 1, runStatus: 'RUNNING', bizDate: '2026-12-22' }],
      total: 1,
    })
  })
  mocks.workflowRunDetail.mockReset().mockResolvedValue(null)
}

async function openSearch(wrapper: ReturnType<typeof render>) {
  triggerMobileTopSearch()
  await nextTick()
  await nextTick()
  return wrapper.get('input.workflow-search')
}

function badgeTexts(wrapper: ReturnType<typeof render>): string[] {
  return wrapper.findAll('.m-tab').map((tab) => {
    const badge = tab.find('.m-tab__badge')
    return badge.exists() ? badge.text() : ''
  })
}

beforeEach(() => {
  mocks.tenant = reactive({ tenantId: 'tenant-a' })
  mocks.push.mockReset()
  setupDefaultMocks()
})

describe('移动工作流运行定义缓存与状态计数隔离', () => {
  it('定义缓存切租户后旧 A 响应不能覆盖 B', async () => {
    const requests: Array<{ tenantId: string; deferred: Deferred<unknown[]> }> = []
    mocks.definitions.mockImplementation((tenantId: string) => {
      const d = deferred<unknown[]>()
      requests.push({ tenantId, deferred: d })
      return d.promise
    })
    mocks.workflowRuns.mockImplementation((query: { pageSize?: number }) => {
      if (query.pageSize === 1) return Promise.resolve({ records: [], total: 0 })
      return Promise.resolve({
        records: [{ id: 201, workflowDefinitionId: 2, runStatus: 'RUNNING' }],
        total: 1,
      })
    })
    const wrapper = render()
    await vi.waitFor(() => expect(requests).toHaveLength(1))
    mocks.tenant.tenantId = 'tenant-b'
    await vi.waitFor(() => expect(requests).toHaveLength(2))
    requests[1].deferred.resolve([{ id: 2, workflowName: 'WF-B', workflowCode: 'B' }])
    await flushPromises()
    expect(wrapper.findAll('.m-card__title').map((item) => item.text())).toContain('WF-B')
    requests[0].deferred.resolve([{ id: 2, workflowName: 'WF-A', workflowCode: 'A' }])
    await flushPromises()
    expect(wrapper.findAll('.m-card__title').map((item) => item.text())).toContain('WF-B')
    expect(wrapper.findAll('.m-card__title').map((item) => item.text())).not.toContain('WF-A')
  })

  it('同租户快速切换关键词时慢计数结果不覆盖新计数', async () => {
    const countRequests: CountRequest[] = []
    mocks.workflowRuns.mockImplementation(
      (query: { pageSize?: number; workflowCode?: string; runStatus?: string }) => {
        if (query.pageSize === 1) {
          if (query.workflowCode === 'slow' || query.workflowCode === 'fast') {
            const d = deferred<{ records: unknown[]; total: number }>()
            countRequests.push({ runStatus: query.runStatus, deferred: d })
            return d.promise
          }
          return Promise.resolve({ records: [], total: 0 })
        }
        return Promise.resolve({ records: [], total: 0 })
      },
    )
    const wrapper = render()
    await flushPromises()
    const input = await openSearch(wrapper)
    await input.setValue('slow')
    await flushPromises()
    expect(countRequests).toHaveLength(4)
    await input.setValue('fast')
    await flushPromises()
    expect(countRequests).toHaveLength(8)
    const slowRequests = countRequests.slice(0, 4)
    const fastRequests = countRequests.slice(4)
    const fastTotals: Record<string, number> = {
      undefined: 4,
      RUNNING: 1,
      FAILED: 2,
      PAUSED: 0,
    }
    const slowTotals: Record<string, number> = {
      undefined: 9,
      RUNNING: 9,
      FAILED: 9,
      PAUSED: 9,
    }
    fastRequests.forEach((request) => {
      request.deferred.resolve({
        records: [],
        total: fastTotals[request.runStatus ?? 'undefined'] ?? 0,
      })
    })
    await flushPromises()
    expect(badgeTexts(wrapper)).toEqual(['1', '2', '', '4'])
    slowRequests.forEach((request) => {
      request.deferred.resolve({
        records: [],
        total: slowTotals[request.runStatus ?? 'undefined'] ?? 0,
      })
    })
    await flushPromises()
    expect(badgeTexts(wrapper)).toEqual(['1', '2', '', '4'])
  })

  it('计数切租户后旧 A 响应不能覆盖 B 计数', async () => {
    const countRequests: Array<{ tenantId: string; requests: CountRequest[] }> = []
    mocks.workflowRuns.mockImplementation(
      (query: { tenantId: string; pageSize?: number; runStatus?: string }) => {
        if (query.pageSize === 1) {
          let batch = countRequests.find((item) => item.tenantId === query.tenantId)
          if (!batch) {
            batch = { tenantId: query.tenantId, requests: [] }
            countRequests.push(batch)
          }
          const d = deferred<{ records: unknown[]; total: number }>()
          batch.requests.push({ runStatus: query.runStatus, deferred: d })
          return d.promise
        }
        return Promise.resolve({ records: [], total: 0 })
      },
    )
    const wrapper = render()
    await vi.waitFor(() => expect(countRequests).toHaveLength(1))
    mocks.tenant.tenantId = 'tenant-b'
    await vi.waitFor(() => expect(countRequests).toHaveLength(2))
    countRequests[1].requests.forEach((request) => {
      request.deferred.resolve({
        records: [],
        total: request.runStatus === 'RUNNING' ? 1 : 0,
      })
    })
    await flushPromises()
    expect(badgeTexts(wrapper)[0]).toBe('1')
    countRequests[0].requests.forEach((request) => {
      request.deferred.resolve({
        records: [],
        total: 9,
      })
    })
    await flushPromises()
    expect(badgeTexts(wrapper)).toEqual(['1', '', '', ''])
  })

  it('按运行 ID 搜索走详情计数，慢响应不覆盖新 ID 且失败不阻塞主列表', async () => {
    const detailRequests: Array<{ runId: string | number; deferred: Deferred<unknown> }> = []
    mocks.workflowRunDetail.mockImplementation((runId: string | number) => {
      const d = deferred<unknown>()
      detailRequests.push({ runId, deferred: d })
      return d.promise
    })
    const wrapper = render()
    await flushPromises()
    const input = await openSearch(wrapper)
    await input.setValue('123')
    await flushPromises()
    const first = detailRequests.filter((item) => String(item.runId) === '123')
    expect(first.length).toBeGreaterThan(0)
    await input.setValue('456')
    await flushPromises()
    const second = detailRequests.filter((item) => String(item.runId) === '456')
    expect(second.length).toBeGreaterThan(0)
    second.forEach((item) =>
      item.deferred.resolve({
        id: 456,
        workflowDefinitionId: 1,
        runStatus: 'FAILED',
        bizDate: '2026-12-22',
      }),
    )
    await flushPromises()
    expect(badgeTexts(wrapper)).toEqual(['', '1', '', '1'])
    expect(wrapper.text()).toContain('#456')
    first.forEach((item) =>
      item.deferred.resolve({
        id: 123,
        workflowDefinitionId: 1,
        runStatus: 'RUNNING',
        bizDate: '2026-12-22',
      }),
    )
    await flushPromises()
    expect(badgeTexts(wrapper)).toEqual(['', '1', '', '1'])
    expect(wrapper.text()).toContain('#456')
  })

  it('计数请求失败时保留旧计数且主列表仍正常展示', async () => {
    mocks.workflowRuns.mockImplementation(
      (query: { pageSize?: number; workflowCode?: string; runStatus?: string }) => {
        if (query.pageSize === 1) {
          if (query.workflowCode === 'fail-count') return Promise.reject(new Error('offline'))
          return Promise.resolve({
            records: [],
            total: query.runStatus === 'RUNNING' ? 3 : 5,
          })
        }
        return Promise.resolve({
          records: [
            { id: 77, workflowDefinitionId: 1, runStatus: 'SUCCESS', bizDate: '2026-12-22' },
          ],
          total: 1,
        })
      },
    )
    const wrapper = render()
    await flushPromises()
    expect(badgeTexts(wrapper)[0]).toBe('3')
    const input = await openSearch(wrapper)
    await input.setValue('fail-count')
    await flushPromises()
    expect(badgeTexts(wrapper)[0]).toBe('3')
    expect(wrapper.text()).toContain('#77')
  })
})
