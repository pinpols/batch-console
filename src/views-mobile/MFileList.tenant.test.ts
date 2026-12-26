// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, reactive, ref } from 'vue'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import MFileList from './MFileList.vue'
import type { ConsoleFileSummaryResponse } from '@/types/console-api'

const mocks = vi.hoisted(() => ({
  tenant: null as unknown as { tenantId: string },
  list: vi.fn(),
  summary: vi.fn(),
}))

vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('@/api/file', () => ({ fileApi: { list: mocks.list, summary: mocks.summary } }))
vi.mock('@/composables/useCopy', () => ({ useCopy: () => ({ copy: vi.fn() }) }))
vi.mock('@/composables/queries/useConsoleMeta', () => ({
  useConsoleMetaEnumsQuery: () => ({ data: ref(undefined) }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))

enableAutoUnmount(afterEach)

const PullStub = defineComponent({
  props: { onRefresh: { type: Function, default: undefined } },
  setup(props, { slots }) {
    return () =>
      h('div', [
        h('button', {
          class: 'pull-refresh',
          onClick: () => void props.onRefresh?.(),
        }),
        slots.default?.(),
      ])
  },
})

function render() {
  return mount(MFileList, {
    global: {
      stubs: {
        MPullRefresh: PullStub,
        MSkeleton: true,
        MPickerSheet: { template: '<div />' },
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

function summary(arrivedToday: number): ConsoleFileSummaryResponse {
  return { arrivedToday, pending: 0, processed: 0, failed: 0 } as ConsoleFileSummaryResponse
}

function arrivedValue(wrapper: ReturnType<typeof render>): string {
  return wrapper.get('.m-file-subfilter__num').text()
}

describe('移动文件列表汇总请求作用域', () => {
  beforeEach(() => {
    mocks.tenant = reactive({ tenantId: 'tenant-a' })
    mocks.list.mockReset().mockResolvedValue({ records: [], total: 0 })
    mocks.summary
      .mockReset()
      .mockResolvedValue({ arrivedToday: 0, pending: 0, processed: 0, failed: 0 })
  })

  it('A 未结束切 B 后显示 B 的汇总，A 迟到成功不能覆盖', async () => {
    const requests: Array<{ tenantId: string; deferred: Deferred<ConsoleFileSummaryResponse> }> = []
    mocks.summary.mockImplementation((tenantId: string) => {
      const d = deferred<ConsoleFileSummaryResponse>()
      requests.push({ tenantId, deferred: d })
      return d.promise
    })
    const wrapper = render()
    await vi.waitFor(() => expect(requests).toHaveLength(1))
    mocks.tenant.tenantId = 'tenant-b'
    await vi.waitFor(() => expect(requests).toHaveLength(2))
    requests[1].deferred.resolve(summary(22))
    await flushPromises()
    expect(arrivedValue(wrapper)).toBe('22')
    requests[0].deferred.resolve(summary(11))
    await flushPromises()
    expect(arrivedValue(wrapper)).toBe('22')
  })

  it('A→B→A 只接受最后一次 A 请求的汇总', async () => {
    const requests: Array<{ tenantId: string; deferred: Deferred<ConsoleFileSummaryResponse> }> = []
    mocks.summary.mockImplementation((tenantId: string) => {
      const d = deferred<ConsoleFileSummaryResponse>()
      requests.push({ tenantId, deferred: d })
      return d.promise
    })
    const wrapper = render()
    await vi.waitFor(() => expect(requests).toHaveLength(1))
    mocks.tenant.tenantId = 'tenant-b'
    await vi.waitFor(() => expect(requests).toHaveLength(2))
    mocks.tenant.tenantId = 'tenant-a'
    await vi.waitFor(() => expect(requests).toHaveLength(3))
    expect(requests.map((item) => item.tenantId)).toEqual(['tenant-a', 'tenant-b', 'tenant-a'])
    requests[2].deferred.resolve(summary(33))
    await flushPromises()
    expect(arrivedValue(wrapper)).toBe('33')
    requests[1].deferred.resolve(summary(22))
    await flushPromises()
    requests[0].deferred.resolve(summary(11))
    await flushPromises()
    expect(arrivedValue(wrapper)).toBe('33')
  })

  it('同租户下拉刷新乱序与旧失败不清新值', async () => {
    const pending: Array<Deferred<ConsoleFileSummaryResponse>> = []
    mocks.summary.mockResolvedValueOnce(summary(11)).mockImplementation(() => {
      const d = deferred<ConsoleFileSummaryResponse>()
      pending.push(d)
      return d.promise
    })
    const wrapper = render()
    await flushPromises()
    expect(arrivedValue(wrapper)).toBe('11')
    await wrapper.get('.pull-refresh').trigger('click')
    await wrapper.get('.pull-refresh').trigger('click')
    await vi.waitFor(() => expect(pending).toHaveLength(2))
    pending[1].resolve(summary(22))
    await flushPromises()
    expect(arrivedValue(wrapper)).toBe('22')
    pending[0].reject(new Error('stale failure'))
    await flushPromises()
    expect(arrivedValue(wrapper)).toBe('22')
  })

  it('空租户不发起列表与汇总查询', async () => {
    mocks.tenant.tenantId = ''
    const wrapper = render()
    await flushPromises()
    expect(mocks.list).not.toHaveBeenCalled()
    expect(mocks.summary).not.toHaveBeenCalled()
    expect(wrapper.find('.m-file-subfilter__num').exists()).toBe(false)
  })

  it('切到空租户清空列表与汇总并丢弃旧租户迟到结果', async () => {
    const request = deferred<ConsoleFileSummaryResponse>()
    mocks.summary.mockReturnValueOnce(request.promise)
    const wrapper = render()
    await vi.waitFor(() => expect(mocks.summary).toHaveBeenCalledTimes(1))
    mocks.list.mockClear()
    mocks.tenant.tenantId = ''
    await flushPromises()
    request.resolve(summary(11))
    await flushPromises()
    expect(wrapper.find('.m-file-subfilter__num').exists()).toBe(false)
    expect(mocks.list).not.toHaveBeenCalled()
  })

  it('卸载后迟到汇总不写回组件状态', async () => {
    const request = deferred<ConsoleFileSummaryResponse>()
    mocks.summary.mockReturnValueOnce(request.promise)
    const wrapper = render()
    await vi.waitFor(() => expect(mocks.summary).toHaveBeenCalledTimes(1))
    const vm = wrapper.vm as unknown as { summary: ConsoleFileSummaryResponse | null }
    wrapper.unmount()
    request.resolve(summary(11))
    await flushPromises()
    expect(vm.summary).toBeNull()
  })
})

describe('移动文件筛选只发起一次列表查询', () => {
  beforeEach(() => {
    mocks.tenant = reactive({ tenantId: 'tenant-a' })
    mocks.list.mockReset().mockResolvedValue({ records: [], total: 0 })
    mocks.summary.mockReset().mockResolvedValue(summary(0))
  })

  it('从待处理切今日到达、取消、切回待处理都只请求一次列表且不重查汇总', async () => {
    const wrapper = render()
    await flushPromises()
    const todayChip = wrapper.findAll('.m-file-subfilters .m-quick-filter')[0]
    const pendingTab = wrapper.findAll('.m-tabs .m-tab')[1]
    expect(arrivedValue(wrapper)).toBe('0')
    expect(mocks.summary).toHaveBeenCalledTimes(1)
    mocks.list.mockClear()

    await pendingTab.trigger('click')
    await flushPromises()
    expect(mocks.list).toHaveBeenCalledTimes(1)
    expect(mocks.list).toHaveBeenLastCalledWith({
      tenantId: 'tenant-a',
      page: 1,
      pageSize: 15,
      fileStatus: 'RECEIVED',
    })

    mocks.list.mockClear()
    await todayChip.trigger('click')
    await flushPromises()
    expect(mocks.list).toHaveBeenCalledTimes(1)
    expect(mocks.list).toHaveBeenLastCalledWith({
      tenantId: 'tenant-a',
      page: 1,
      pageSize: 15,
      arrivalToday: true,
    })

    mocks.list.mockClear()
    await todayChip.trigger('click')
    await flushPromises()
    expect(mocks.list).toHaveBeenCalledTimes(1)
    expect(mocks.list).toHaveBeenLastCalledWith({
      tenantId: 'tenant-a',
      page: 1,
      pageSize: 15,
    })

    mocks.list.mockClear()
    await todayChip.trigger('click')
    await flushPromises()
    mocks.list.mockClear()
    await pendingTab.trigger('click')
    await flushPromises()
    expect(mocks.list).toHaveBeenCalledTimes(1)
    expect(mocks.list).toHaveBeenLastCalledWith({
      tenantId: 'tenant-a',
      page: 1,
      pageSize: 15,
      fileStatus: 'RECEIVED',
    })
    expect(mocks.summary).toHaveBeenCalledTimes(1)
  })

  it('下拉刷新保留今日到达条件，只请求一次列表与一次汇总', async () => {
    const wrapper = render()
    await flushPromises()
    await wrapper.findAll('.m-file-subfilters .m-quick-filter')[0].trigger('click')
    await flushPromises()
    mocks.list.mockClear()
    mocks.summary.mockClear()
    await wrapper.get('.pull-refresh').trigger('click')
    await flushPromises()
    expect(mocks.list).toHaveBeenCalledTimes(1)
    expect(mocks.list).toHaveBeenLastCalledWith({
      tenantId: 'tenant-a',
      page: 1,
      pageSize: 15,
      arrivalToday: true,
    })
    expect(mocks.summary).toHaveBeenCalledTimes(1)
  })
})
