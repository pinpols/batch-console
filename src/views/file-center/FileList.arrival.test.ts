// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, reactive, ref } from 'vue'
import { enableAutoUnmount, flushPromises, shallowMount } from '@vue/test-utils'
import FileList from './FileList.vue'

const mocks = vi.hoisted(() => ({
  tenant: { tenantId: 'tenant-a' },
  route: { path: '/files/list', query: {} as Record<string, string> },
  list: vi.fn(),
  summary: vi.fn(),
  bizTypes: vi.fn(),
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('@/api/file', () => ({ fileApi: { list: mocks.list, summary: mocks.summary } }))
vi.mock('@/api/meta', () => ({ getMetaBizTypes: mocks.bizTypes }))
vi.mock('@/composables/queries/useConsoleMeta', () => ({
  useConsoleMetaEnumsQuery: () => ({ data: ref({}) }),
}))
vi.mock('@/composables/usePermission', () => ({
  usePermission: () => ({ canMutateConfig: ref(false) }),
}))
vi.mock('vue-router', () => ({ useRoute: () => mocks.route }))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))
enableAutoUnmount(afterEach)
beforeEach(() => {
  mocks.tenant = reactive({ tenantId: 'tenant-a' })
  mocks.route = reactive({ path: '/files/list', query: {} as Record<string, string> })
  mocks.list.mockReset().mockResolvedValue({ items: [], total: 0, hasMore: false })
  mocks.summary.mockReset().mockResolvedValue({})
  mocks.bizTypes.mockReset().mockResolvedValue([])
})

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason: unknown) => void
}

function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined
  let reject: (reason: unknown) => void = () => undefined
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

interface FileListParams {
  tenantId?: string
  page?: number
  pageSize?: number
  cursor?: string | null
  traceId?: string
}

const ProTableStub = {
  name: 'ProTable',
  props: ['data', 'total', 'page', 'pageSize', 'hasMore', 'hasPrev', 'loading', 'error', 'onRetry'],
  emits: ['cursor-next', 'cursor-prev', 'change', 'update:page', 'update:pageSize'],
  template: '<div><slot name="query" /></div>',
}

function mountFileList() {
  return shallowMount(FileList, {
    global: {
      stubs: {
        PageContainer: { template: '<div><slot /></div>' },
        SectionCard: { template: '<div><slot /></div>' },
        ProTable: ProTableStub,
        ListPageQueryBar: {
          name: 'ListPageQueryBar',
          template: '<div><slot /><slot name="advanced" /></div>',
        },
        ElFormItem: { template: '<div><slot /></div>' },
      },
    },
  })
}
describe('文件列表今日到达筛选', () => {
  it('按 Trace 查询时保留在文件列表并将完整 Trace 传给查询', async () => {
    const wrapper = shallowMount(FileList, {
      global: {
        stubs: {
          PageContainer: { template: '<div><slot /></div>' },
          SectionCard: { template: '<div><slot /></div>' },
          ProTable: { template: '<div><slot name="query" /></div>' },
          ListPageQueryBar: {
            name: 'ListPageQueryBar',
            template: '<div><slot /><slot name="advanced" /></div>',
          },
          ElFormItem: { template: '<div><slot /></div>' },
        },
      },
    })
    await flushPromises()
    const trace = wrapper.findComponent({ name: 'TraceIdInput' })
    expect(trace.props('goTo')).toBe(false)
    const fullTrace = 'trace-1234567890-业务-abcdefghijk'
    trace.vm.$emit('update:modelValue', fullTrace)
    wrapper.findComponent({ name: 'ListPageQueryBar' }).vm.$emit('search')
    await flushPromises()
    expect(mocks.list).toHaveBeenLastCalledWith(expect.objectContaining({ traceId: fullTrace }))
  })

  it('点击今日到达后使用到达日，再次点击恢复业务日期范围', async () => {
    const wrapper = shallowMount(FileList, {
      global: {
        stubs: {
          PageContainer: { template: '<div><slot /></div>' },
          SectionCard: { template: '<div><slot /></div>' },
          ProTable: { template: '<div><slot name="query" /></div>' },
          ListPageQueryBar: {
            name: 'ListPageQueryBar',
            template: '<div><slot /><slot name="advanced" /></div>',
          },
          ElFormItem: { template: '<div><slot /></div>' },
        },
      },
    })
    await flushPromises()
    const cards = wrapper.findComponent({ name: 'FileSummaryCards' })
    cards.vm.$emit('today')
    await flushPromises()
    expect(mocks.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ arrivalToday: true, startDate: '', endDate: '' }),
    )
    expect(cards.props('activeSummaryKey')).toBe('today')
    cards.vm.$emit('today')
    await flushPromises()
    expect(mocks.list).toHaveBeenLastCalledWith(
      expect.objectContaining({
        arrivalToday: false,
        startDate: expect.any(String),
        endDate: expect.any(String),
      }),
    )
    expect(cards.props('activeSummaryKey')).toBe('')
    cards.vm.$emit('today')
    await flushPromises()
    wrapper
      .findComponent({ name: 'DateRangePresetPicker' })
      .vm.$emit('update:modelValue', ['2026-01-02', '2026-01-03'])
    await flushPromises()
    wrapper.findComponent({ name: 'ListPageQueryBar' }).vm.$emit('search')
    await flushPromises()
    expect(mocks.list).toHaveBeenLastCalledWith(
      expect.objectContaining({
        arrivalToday: false,
        startDate: '2026-01-02',
        endDate: '2026-01-03',
      }),
    )
  })

  it('点击到达组治理在当前页打开抽屉，变更后刷新文件列表与汇总', async () => {
    const wrapper = shallowMount(FileList, {
      global: {
        stubs: {
          PageContainer: { template: '<div><slot /></div>' },
          SectionCard: { template: '<div><slot /></div>' },
          ElButton: { template: '<button><slot /></button>' },
        },
      },
    })
    await flushPromises()
    mocks.list.mockClear()
    mocks.summary.mockClear()

    const drawer = wrapper.findComponent({ name: 'ArrivalGroupDrawer' })
    expect(drawer.exists()).toBe(true)
    expect(drawer.props('visible')).toBe(false)

    const arrivalBtn = wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'fileList.arrivalGroupsAction')
    expect(arrivalBtn).toBeDefined()
    await arrivalBtn!.trigger('click')
    expect(drawer.props('visible')).toBe(true)

    drawer.vm.$emit('changed')
    await flushPromises()
    expect(mocks.list).toHaveBeenCalledOnce()
    expect(mocks.summary).toHaveBeenCalledOnce()
  })
})

describe('文件列表切租户请求边界', () => {
  it('A 租户第二页切到 B 时同步筛选与汇总、清空游标并回到第一页', async () => {
    mocks.list.mockImplementation((params: FileListParams) => {
      if (params.tenantId === 'tenant-a' && params.cursor === null) {
        return Promise.resolve({
          records: [{ id: 1 }],
          total: 2,
          nextCursor: 'cursor-a-2',
          hasMore: true,
        })
      }
      if (params.tenantId === 'tenant-a' && params.cursor === 'cursor-a-2') {
        return Promise.resolve({
          records: [{ id: 2 }],
          total: 2,
          nextCursor: 'cursor-a-3',
          hasMore: true,
        })
      }
      return Promise.resolve({ records: [{ id: 9 }], total: 1, nextCursor: null, hasMore: false })
    })
    mocks.summary.mockImplementation((tenantId: string) => Promise.resolve({ tenantId }))

    const wrapper = mountFileList()
    await flushPromises()
    const table = wrapper.findComponent({ name: 'ProTable' })
    table.vm.$emit('cursor-next')
    await flushPromises()

    expect(mocks.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ tenantId: 'tenant-a', page: 2, cursor: 'cursor-a-2' }),
    )
    expect(table.props('hasPrev')).toBe(true)

    mocks.list.mockClear()
    mocks.summary.mockClear()
    mocks.tenant.tenantId = 'tenant-b'
    await flushPromises()

    expect(mocks.list).toHaveBeenCalledTimes(1)
    expect(mocks.list).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-b',
        page: 1,
        pageSize: 15,
        cursor: null,
      }),
    )
    expect(mocks.summary).toHaveBeenCalledTimes(1)
    expect(mocks.summary).toHaveBeenLastCalledWith('tenant-b')
    expect(table.props('page')).toBe(1)
    expect(table.props('hasPrev')).toBe(false)
    expect(table.props('data')).toEqual([{ id: 9 }])
  })

  it('A 到 B 再回到 A 时按当前租户重新从第一页加载', async () => {
    mocks.list.mockResolvedValue({ records: [], total: 0, nextCursor: null, hasMore: false })
    mocks.summary.mockImplementation((tenantId: string) => Promise.resolve({ tenantId }))

    mountFileList()
    await flushPromises()

    mocks.tenant.tenantId = 'tenant-b'
    await flushPromises()
    expect(mocks.list).toHaveBeenLastCalledWith(expect.objectContaining({ tenantId: 'tenant-b' }))

    mocks.tenant.tenantId = 'tenant-a'
    await flushPromises()
    expect(mocks.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ tenantId: 'tenant-a', page: 1, cursor: null }),
    )
    expect(mocks.summary).toHaveBeenLastCalledWith('tenant-a')
  })

  it('无当前租户时不发起列表、汇总和业务类型查询', async () => {
    mocks.tenant = reactive({ tenantId: '' })

    mountFileList()
    await flushPromises()

    expect(mocks.list).not.toHaveBeenCalled()
    expect(mocks.summary).not.toHaveBeenCalled()
    expect(mocks.bizTypes).not.toHaveBeenCalled()
  })

  it('A 的迟到成功响应不能覆盖 B 的列表与汇总', async () => {
    const listA = deferred<{
      records: Array<{ id: string }>
      total: number
      nextCursor: string | null
      hasMore: boolean
    }>()
    const summaryA = deferred<{ tenantId: string }>()
    mocks.list.mockImplementation((params: FileListParams) => {
      if (params.tenantId === 'tenant-a') return listA.promise
      return Promise.resolve({
        records: [{ id: 'b-row' }],
        total: 1,
        nextCursor: null,
        hasMore: false,
      })
    })
    mocks.summary.mockImplementation((tenantId: string) => {
      if (tenantId === 'tenant-a') return summaryA.promise
      return Promise.resolve({ tenantId })
    })

    const wrapper = mountFileList()
    const table = wrapper.findComponent({ name: 'ProTable' })
    const cards = wrapper.findComponent({ name: 'FileSummaryCards' })
    mocks.tenant.tenantId = 'tenant-b'
    await flushPromises()
    expect(table.props('data')).toEqual([{ id: 'b-row' }])
    expect(cards.props('summary')).toEqual({ tenantId: 'tenant-b' })

    listA.resolve({
      records: [{ id: 'a-row' }],
      total: 5,
      nextCursor: 'cursor-a-2',
      hasMore: true,
    })
    summaryA.resolve({ tenantId: 'tenant-a' })
    await flushPromises()

    expect(table.props('data')).toEqual([{ id: 'b-row' }])
    expect(table.props('total')).toBe(1)
    expect(table.props('hasMore')).toBe(false)
    expect(table.props('hasPrev')).toBe(false)
    expect(cards.props('summary')).toEqual({ tenantId: 'tenant-b' })
  })

  it('A 的迟到失败响应不能覆盖 B 的列表与汇总', async () => {
    const listA = deferred<{
      records: Array<{ id: string }>
      total: number
      nextCursor: string | null
      hasMore: boolean
    }>()
    const summaryA = deferred<{ tenantId: string }>()
    mocks.list.mockImplementation((params: FileListParams) => {
      if (params.tenantId === 'tenant-a') return listA.promise
      return Promise.resolve({
        records: [{ id: 'b-row' }],
        total: 1,
        nextCursor: null,
        hasMore: false,
      })
    })
    mocks.summary.mockImplementation((tenantId: string) => {
      if (tenantId === 'tenant-a') return summaryA.promise
      return Promise.resolve({ tenantId })
    })

    const wrapper = mountFileList()
    const table = wrapper.findComponent({ name: 'ProTable' })
    const cards = wrapper.findComponent({ name: 'FileSummaryCards' })
    mocks.tenant.tenantId = 'tenant-b'
    await flushPromises()

    listA.reject(new Error('stale list failure'))
    summaryA.reject(new Error('stale summary failure'))
    await flushPromises()

    expect(table.props('error')).toBeNull()
    expect(table.props('data')).toEqual([{ id: 'b-row' }])
    expect(table.props('loading')).toBe(false)
    expect(cards.props('summary')).toEqual({ tenantId: 'tenant-b' })
  })
})

describe('文件列表租户切换清理与游标查询快照', () => {
  interface Row {
    id: string
  }
  interface Page {
    records: Row[]
    total: number
    nextCursor: string | null
    hasMore: boolean
  }
  function page(ids: string[], nextCursor: string | null = null, hasMore = false): Page {
    return { records: ids.map((id) => ({ id })), total: ids.length, nextCursor, hasMore }
  }

  it('A 切到空租户立即清空行、汇总、选中与分页', async () => {
    mocks.list.mockImplementation((params: FileListParams) => {
      if (params.tenantId === 'tenant-a' && params.cursor === null) {
        return Promise.resolve(page(['a-1'], 'cursor-a-2', true))
      }
      if (params.tenantId === 'tenant-a' && params.cursor === 'cursor-a-2') {
        return Promise.resolve(page(['a-2']))
      }
      return Promise.resolve(page([]))
    })
    mocks.summary.mockResolvedValue({ arrivedToday: 123 })
    const wrapper = mountFileList()
    await flushPromises()
    const table = wrapper.findComponent({ name: 'ProTable' })
    const cards = wrapper.findComponent({ name: 'FileSummaryCards' })
    table.vm.$emit('cursor-next')
    await flushPromises()
    expect(table.props('data')).toEqual([{ id: 'a-2' }])
    expect(table.props('hasPrev')).toBe(true)
    expect(cards.props('summary')).toEqual({ arrivedToday: 123 })

    mocks.tenant.tenantId = ''
    await nextTick()
    expect(table.props('data')).toEqual([])
    expect(table.props('total')).toBe(0)
    expect(table.props('page')).toBe(1)
    expect(table.props('hasPrev')).toBe(false)
    expect(table.props('hasMore')).toBe(false)
    expect(table.props('loading')).toBe(false)
    expect(table.props('error')).toBeNull()
    expect(cards.props('summary')).toBeNull()
  })

  it('A 在途请求切空租户时立即清空且迟到响应不写回', async () => {
    const listA = deferred<Page>()
    const summaryA = deferred<{ arrivedToday: number }>()
    mocks.list.mockImplementation((params: FileListParams) =>
      params.tenantId === 'tenant-a' ? listA.promise : Promise.resolve(page([])),
    )
    mocks.summary.mockImplementation((tenantId: string) =>
      tenantId === 'tenant-a' ? summaryA.promise : Promise.resolve({ arrivedToday: 0 }),
    )
    const wrapper = mountFileList()
    const table = wrapper.findComponent({ name: 'ProTable' })
    const cards = wrapper.findComponent({ name: 'FileSummaryCards' })
    await vi.waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(1))

    mocks.tenant.tenantId = ''
    await nextTick()
    expect(table.props('data')).toEqual([])
    expect(table.props('loading')).toBe(false)
    expect(cards.props('summary')).toBeNull()
    listA.resolve(page(['a-file'], 'cursor-a-2', true))
    summaryA.resolve({ arrivedToday: 123 })
    await flushPromises()
    expect(table.props('data')).toEqual([])
    expect(table.props('total')).toBe(0)
    expect(table.props('hasPrev')).toBe(false)
    expect(cards.props('summary')).toBeNull()
  })

  it('A 切 B 后 B 未返回前不保留 A 的行与汇总，B 成功后展示 B', async () => {
    const listA = deferred<Page>()
    const summaryA = deferred<{ arrivedToday: number }>()
    const listB = deferred<Page>()
    const summaryB = deferred<{ arrivedToday: number }>()
    mocks.list.mockImplementation((params: FileListParams) => {
      if (params.tenantId === 'tenant-a') return listA.promise
      if (params.tenantId === 'tenant-b') return listB.promise
      return Promise.resolve(page([]))
    })
    mocks.summary.mockImplementation((tenantId: string) => {
      if (tenantId === 'tenant-a') return summaryA.promise
      if (tenantId === 'tenant-b') return summaryB.promise
      return Promise.resolve({ arrivedToday: 0 })
    })
    const wrapper = mountFileList()
    const table = wrapper.findComponent({ name: 'ProTable' })
    const cards = wrapper.findComponent({ name: 'FileSummaryCards' })
    listA.resolve(page(['a-file']))
    summaryA.resolve({ arrivedToday: 123 })
    await flushPromises()
    expect(table.props('data')).toEqual([{ id: 'a-file' }])
    expect(cards.props('summary')).toEqual({ arrivedToday: 123 })

    mocks.tenant.tenantId = 'tenant-b'
    await flushPromises()
    expect(table.props('data')).toEqual([])
    expect(table.props('total')).toBe(0)
    expect(table.props('page')).toBe(1)
    expect(table.props('hasPrev')).toBe(false)
    expect(cards.props('summary')).toBeNull()

    listB.resolve(page(['b-file']))
    summaryB.resolve({ arrivedToday: 22 })
    await flushPromises()
    expect(table.props('data')).toEqual([{ id: 'b-file' }])
    expect(cards.props('summary')).toEqual({ arrivedToday: 22 })
  })

  it('B 请求失败后不保留 A 的行与汇总，不再产生未处理拒绝，重试成功后恢复', async () => {
    let failB = true
    let failSummary = true
    mocks.list.mockImplementation((params: FileListParams) => {
      if (params.tenantId === 'tenant-a') return Promise.resolve(page(['a-file']))
      if (params.tenantId === 'tenant-b') {
        if (failB) return Promise.reject(new Error('B list failed'))
        return Promise.resolve(page(['b-file']))
      }
      return Promise.resolve(page([]))
    })
    mocks.summary.mockImplementation((tenantId: string) => {
      if (tenantId === 'tenant-a') return Promise.resolve({ arrivedToday: 123 })
      if (tenantId === 'tenant-b') {
        if (failSummary) return Promise.reject(new Error('B summary failed'))
        return Promise.resolve({ arrivedToday: 22 })
      }
      return Promise.resolve({ arrivedToday: 0 })
    })
    const wrapper = mountFileList()
    const table = wrapper.findComponent({ name: 'ProTable' })
    const cards = wrapper.findComponent({ name: 'FileSummaryCards' })
    await flushPromises()
    expect(table.props('data')).toEqual([{ id: 'a-file' }])

    mocks.tenant.tenantId = 'tenant-b'
    await flushPromises()
    expect(table.props('data')).toEqual([])
    expect(table.props('error')).toBeInstanceOf(Error)
    expect(table.props('loading')).toBe(false)
    expect(cards.props('summary')).toBeNull()

    failB = false
    failSummary = false
    const retry = table.props('onRetry') as () => Promise<boolean>
    await expect(retry()).resolves.toBe(true)
    expect(table.props('data')).toEqual([{ id: 'b-file' }])
    expect(table.props('error')).toBeNull()
    expect(cards.props('summary')).toBeNull()
  })

  it('未提交的 Trace 输入不随旧游标发请求，提交搜索后才重置游标并按新条件翻页', async () => {
    let failDraftNextPage = true
    mocks.list.mockImplementation((params: FileListParams) => {
      if (params.traceId === 'draft') {
        if (params.cursor === null) {
          return Promise.resolve(page(['draft-page-1'], 'cursor-draft-2', true))
        }
        if (params.cursor === 'cursor-draft-2' && failDraftNextPage) {
          return Promise.reject(new Error('draft next failed'))
        }
        return Promise.resolve(page(['draft-page-2']))
      }
      if (params.cursor === null) {
        return Promise.resolve(page(['page-1'], 'cursor-a-2', true))
      }
      return Promise.resolve(page(['page-2']))
    })
    const wrapper = mountFileList()
    await flushPromises()
    const table = wrapper.findComponent({ name: 'ProTable' })
    const trace = wrapper.findComponent({ name: 'TraceIdInput' })
    await flushPromises()
    trace.vm.$emit('update:modelValue', 'draft')
    await flushPromises()

    table.vm.$emit('cursor-next')
    await flushPromises()
    expect(mocks.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2, cursor: 'cursor-a-2', traceId: '' }),
    )
    expect(table.props('data')).toEqual([{ id: 'page-2' }])

    mocks.list.mockClear()
    wrapper.findComponent({ name: 'ListPageQueryBar' }).vm.$emit('search')
    await flushPromises()
    expect(mocks.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1, cursor: null, traceId: 'draft' }),
    )
    expect(table.props('data')).toEqual([{ id: 'draft-page-1' }])

    table.vm.$emit('cursor-next')
    await flushPromises()
    expect(mocks.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2, cursor: 'cursor-draft-2', traceId: 'draft' }),
    )
    expect(table.props('error')).toBeInstanceOf(Error)
    expect(table.props('data')).toEqual([{ id: 'draft-page-1' }])
    expect(table.props('hasPrev')).toBe(true)

    failDraftNextPage = false
    const retry = table.props('onRetry') as () => Promise<boolean>
    await expect(retry()).resolves.toBe(true)
    expect(table.props('data')).toEqual([{ id: 'draft-page-2' }])
    expect(table.props('error')).toBeNull()

    table.vm.$emit('cursor-prev')
    await flushPromises()
    expect(mocks.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1, cursor: null, traceId: 'draft' }),
    )
  })

  it('从首页 KPI 深链携带 ?fileStatus=RECEIVED 进入与切换时自动套用状态筛选', async () => {
    mocks.route.query = { fileStatus: 'RECEIVED' }
    mountFileList()
    await flushPromises()
    expect(mocks.list).toHaveBeenLastCalledWith(expect.objectContaining({ fileStatus: 'RECEIVED' }))

    mocks.list.mockClear()
    mocks.route.query = { fileStatus: 'FAILED' }
    await nextTick()
    await flushPromises()
    expect(mocks.list).toHaveBeenLastCalledWith(expect.objectContaining({ fileStatus: 'FAILED' }))
  })
})
