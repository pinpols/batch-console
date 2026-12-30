// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive, ref } from 'vue'
import { enableAutoUnmount, flushPromises, shallowMount } from '@vue/test-utils'
import FilePipelineObservability from './FilePipelineObservability.vue'

const mocks = vi.hoisted(() => ({
  pipelines: vi.fn(),
  dispatches: vi.fn(),
  errors: vi.fn(),
  progressSnapshot: vi.fn(),
  message: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  route: { path: '/files/pipeline-obs', query: {} as Record<string, string> },
  tenant: { tenantId: 'tenant-a', tenantSwitching: false, tenantSwitchError: null as unknown },
}))

vi.mock('vue-router', async (original) => ({
  ...(await original<typeof import('vue-router')>()),
  useRoute: () => mocks.route,
  useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}${JSON.stringify(params)}` : key,
    te: () => false,
  }),
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('@/composables/useTenantReload', () => ({
  useTenantReload: (load: () => Promise<void>) => {
    void load()
  },
}))
vi.mock('@/composables/useBriefActionLoading', () => ({
  useBriefActionLoading: () => ({ busy: ref(false), run: (fn: () => Promise<void>) => fn() }),
}))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: mocks.message,
}))
vi.mock('@/api/filePipelineQuery', () => ({
  queryFilePipelinePage: mocks.pipelines,
  queryFileDispatchPage: mocks.dispatches,
  queryFileErrorPage: mocks.errors,
}))
vi.mock('@/api/pipelineProgress', () => ({
  getPipelineProgressSnapshot: mocks.progressSnapshot,
}))

enableAutoUnmount(afterEach)

const pass = {
  template:
    '<div><slot /><slot name="actions" /><slot name="query" /><slot name="toolbar" /></div>',
}
const table = {
  name: 'ProTable',
  props: ['data', 'error', 'onRetry', 'total'],
  template: '<div><slot name="query" /></div>',
}

function render() {
  return shallowMount(FilePipelineObservability, {
    global: {
      stubs: {
        PageContainer: pass,
        PageHeader: pass,
        ElTabs: {
          name: 'ElTabs',
          props: ['modelValue'],
          emits: ['update:modelValue', 'tab-change'],
          template: '<div class="mock-tabs" :data-active="modelValue"><slot /></div>',
        },
        ElTabPane: {
          name: 'ElTabPane',
          props: ['name', 'label'],
          template: '<section :data-pane="name"><slot /></section>',
        },
        ElAlert: {
          name: 'ElAlert',
          props: ['title', 'type'],
          template: '<div class="mock-alert" :data-title="title"><slot /></div>',
        },
        ElButton: {
          template: '<button @click="$emit(\'click\')"><slot /></button>',
          emits: ['click'],
        },
        FilePipelineDispatchesTable: false,
        FilePipelineErrorsTable: false,
        ProTable: table,
        ListPageQueryBar: {
          name: 'ListPageQueryBar',
          emits: ['search', 'reset', 'refresh'],
          template: '<div><slot /></div>',
        },
        ElFormItem: pass,
        ElInput: {
          name: 'ElInput',
          props: ['modelValue', 'placeholder'],
          emits: ['update:modelValue'],
          template:
            '<input :placeholder="placeholder" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
        },
        ElSegmented: true,
        StatusTag: true,
        RouterLink: {
          name: 'RouterLink',
          props: ['to'],
          template: '<a :data-to="typeof to === \'string\' ? to : JSON.stringify(to)"><slot /></a>',
        },
      },
    },
  })
}

beforeEach(() => {
  mocks.route = reactive({ path: '/files/pipeline-obs', query: {} as Record<string, string> })
  mocks.tenant = reactive({
    tenantId: 'tenant-a',
    tenantSwitching: false,
    tenantSwitchError: null,
  })
  mocks.message.mockReset()
  mocks.push.mockReset()
  mocks.replace.mockReset()
  mocks.pipelines.mockReset().mockResolvedValue({ items: [], total: 0 })
  mocks.dispatches.mockReset().mockResolvedValue({ items: [], total: 0 })
  mocks.errors.mockReset().mockResolvedValue({ items: [], total: 0 })
  mocks.progressSnapshot.mockReset().mockResolvedValue({ tenantId: 'tenant-a', pipelines: [] })
})

describe('文件域投递回执与行级错误台账（FE-IA-1227-01 收敛）', () => {
  it('仅保留投递回执与行级错误两页签，默认进入 dispatches，不再渲染重复的运行列表与阶段明细页签', async () => {
    const wrapper = render()
    await flushPromises()
    const panes = wrapper.findAll('[data-pane]').map((node) => node.attributes('data-pane'))
    expect(panes).toEqual(['dispatches', 'errors'])
    expect(wrapper.find('.mock-tabs').attributes('data-active')).toBe('dispatches')
    expect(mocks.dispatches).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 'tenant-a', pageNo: 1, pageSize: 15 }),
    )
    expect(mocks.pipelines).not.toHaveBeenCalled()
  })

  it.each(['pipelines', 'steps'] as const)(
    '旧书签 ?tab=%s 自动收敛到 dispatches 并展示前往作业运行阶段明细的引导提示，不产生失效地址',
    async (legacyTab) => {
      mocks.route.query = { tab: legacyTab, jobInstanceId: '502', bizDate: '2026-12-30' }
      const wrapper = render()
      await flushPromises()

      expect(wrapper.find('.mock-tabs').attributes('data-active')).toBe('dispatches')
      expect(
        wrapper.find('[data-title="filePipelineObservability.legacyTabConvergedTitle"]').exists(),
      ).toBe(true)
      const links = wrapper.findAll('a').map((a) => a.attributes('data-to'))
      expect(links).toContain('/monitor/job-instances/502')
      expect(mocks.replace).toHaveBeenCalledWith({
        query: expect.objectContaining({
          tab: 'dispatches',
          jobInstanceId: '502',
          bizDate: '2026-12-30',
        }),
      })
    },
  )

  it('支持按 fileId 精确反查（服务端透传数值 fileId）并保留 bizDate / traceId / jobInstanceId 上下文链接', async () => {
    mocks.route.query = {
      tab: 'errors',
      fileId: '301',
      bizDate: '2026-12-30',
      traceId: 'trace-xyz',
      jobInstanceId: '777',
    }
    mocks.pipelines.mockResolvedValueOnce({
      items: [
        { id: 88, fileId: 301, relatedJobInstanceId: 777, jobCode: 'J_IMP', runStatus: 'FAILED' },
      ],
      total: 1,
    })
    const wrapper = render()
    await flushPromises()

    expect(wrapper.find('.mock-tabs').attributes('data-active')).toBe('errors')
    expect(mocks.errors).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-a',
        fileId: 301,
        pageNo: 1,
        pageSize: 15,
      }),
    )
    expect(mocks.pipelines).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-a',
        fileId: 301,
      }),
    )
    expect(mocks.pipelines).not.toHaveBeenCalledWith(expect.objectContaining({ keyword: '301' }))
    const links = wrapper.findAll('a').map((a) => a.attributes('data-to'))
    expect(links.some((href) => href?.includes('/files/list') && href?.includes('301'))).toBe(true)
    expect(links).toContain('/monitor/job-instances/777')
    expect(
      links.some((href) => href?.includes('/observability/trace') && href?.includes('trace-xyz')),
    ).toBe(true)
    expect(links.some((href) => href?.includes('2026-12-30'))).toBe(true)
  })

  it('深链 pipelineInstanceId 解析文件摘要与关联作业实例，并支持一键按该文件 ID 精确反查', async () => {
    mocks.route.query = { pipelineInstanceId: '88' }
    mocks.progressSnapshot.mockResolvedValueOnce({
      tenantId: 'tenant-a',
      pipelines: [{ pipelineInstanceId: 88, fileId: 301, fileName: 'orders_20261230.csv' }],
    })
    mocks.pipelines.mockResolvedValueOnce({
      items: [
        { id: 88, fileId: 301, relatedJobInstanceId: 502, jobCode: 'J_IMP', runStatus: 'SUCCESS' },
      ],
      total: 1,
    })
    const wrapper = render()
    await flushPromises()

    expect(wrapper.text()).toContain('orders_20261230.csv')
    const links = wrapper.findAll('a').map((a) => a.attributes('data-to'))
    expect(links).toContain('/monitor/job-instances/502')
    expect(mocks.dispatches).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 'tenant-a', keyword: '88' }),
    )

    const filterBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('filePipelineObservability.filterByContextFile'))!
    mocks.dispatches.mockClear()
    mocks.replace.mockImplementationOnce(({ query }: { query: Record<string, string> }) => {
      mocks.route.query = { ...query }
    })
    await filterBtn.trigger('click')
    await flushPromises()
    expect(mocks.dispatches).toHaveBeenCalledTimes(1)
    expect(mocks.dispatches).toHaveBeenLastCalledWith(
      expect.objectContaining({ tenantId: 'tenant-a', fileId: 301 }),
    )
  })

  it('路由归属守卫（useRouteOwnership）：离开 /files/pipeline-obs 后不覆写目标路由查询参数', async () => {
    const wrapper = render()
    await flushPromises()
    mocks.replace.mockClear()

    mocks.route.path = '/monitor/job-instances'
    mocks.route.query = { tab: 'errors' }
    await flushPromises()

    expect(mocks.replace).not.toHaveBeenCalled()
    expect(wrapper.find('.mock-tabs').attributes('data-active')).toBe('dispatches')
  })

  it.each([
    ['dispatches', 'dispatches', 0],
    ['errors', 'errors', 1],
  ] as const)('%s 页签失败显示错误，重试成功清除错误', async (tab, key, index) => {
    mocks[key].mockRejectedValueOnce(new Error('unavailable'))
    const wrapper = render()
    await flushPromises()
    if (tab === 'errors') {
      const tabs = wrapper.getComponent({ name: 'ElTabs' })
      tabs.vm.$emit('update:modelValue', tab)
      tabs.vm.$emit('tab-change', tab)
      await flushPromises()
    }
    const target = wrapper.findAllComponents({ name: 'ProTable' })[index]!
    expect(target.props('error')).toBeInstanceOf(Error)
    await (target.props('onRetry') as () => Promise<void>)()
    await flushPromises()
    expect(target.props('error')).toBeNull()
  })

  it('刷新失败时保留已有投递记录并提示数据可能过期', async () => {
    mocks.dispatches.mockResolvedValueOnce({ items: [{ id: 1 }], total: 1 })
    const wrapper = render()
    await flushPromises()
    const target = wrapper.findAllComponents({ name: 'ProTable' })[0]!
    expect(target.props('data')).toEqual([{ id: 1 }])

    mocks.dispatches.mockRejectedValueOnce(new Error('unavailable'))
    await (target.props('onRetry') as () => Promise<void>)()
    await flushPromises()
    expect(target.props('data')).toEqual([{ id: 1 }])
    expect(
      wrapper.find('[data-title="filePipelineObservability.recordsLoadFailed"]').exists(),
    ).toBe(true)
  })

  it('切换页签后旧投递响应不会覆盖错误记录的总数', async () => {
    let resolveDispatch!: (value: { items: never[]; total: number }) => void
    mocks.dispatches.mockReturnValueOnce(
      new Promise<{ items: never[]; total: number }>((resolve) => {
        resolveDispatch = resolve
      }),
    )
    mocks.errors.mockResolvedValueOnce({ items: [], total: 2 })
    const wrapper = render()
    await flushPromises()
    const tabs = wrapper.getComponent({ name: 'ElTabs' })
    tabs.vm.$emit('update:modelValue', 'errors')
    tabs.vm.$emit('tab-change', 'errors')
    await flushPromises()
    resolveDispatch({ items: [], total: 99 })
    await flushPromises()
    const errorsTable = wrapper.findAllComponents({ name: 'ProTable' })[1]!
    expect(errorsTable.props('total')).toBe(2)
  })

  it('刷新请求失败时不显示成功提示', async () => {
    const wrapper = render()
    await flushPromises()
    mocks.dispatches.mockRejectedValueOnce(new Error('unavailable'))
    wrapper.findAllComponents({ name: 'ListPageQueryBar' })[0]!.vm.$emit('refresh')
    await flushPromises()
    expect(mocks.message).not.toHaveBeenCalled()
    expect(wrapper.findAllComponents({ name: 'ProTable' })[0]!.props('error')).toBeInstanceOf(Error)
  })

  it.each(['abc', '0'] as const)(
    '非法 fileId (%s) 绝不退化为全租户无筛选查询，直接清空列表并给出提示',
    async (badFileId) => {
      mocks.route.query = { fileId: badFileId }
      const wrapper = render()
      await flushPromises()
      expect(mocks.dispatches).not.toHaveBeenCalled()
      expect(mocks.pipelines).not.toHaveBeenCalled()
      expect(
        wrapper.find('[data-title="filePipelineObservability.invalidFileIdHint"]').exists(),
      ).toBe(true)
      expect(wrapper.findAllComponents({ name: 'ProTable' })[0]!.props('data')).toEqual([])
      expect(wrapper.findAllComponents({ name: 'ProTable' })[0]!.props('total')).toBe(0)

      const tabs = wrapper.getComponent({ name: 'ElTabs' })
      tabs.vm.$emit('update:modelValue', 'errors')
      tabs.vm.$emit('tab-change', 'errors')
      await flushPromises()
      expect(mocks.errors).not.toHaveBeenCalled()
    },
  )

  it('已选投递回执状态时点击重置仅触发一次无筛选查询，避免重复请求', async () => {
    mocks.route.query = {
      tab: 'dispatches',
      dispatchStatus: 'SENT',
      receiptStatus: 'PENDING',
      fileId: '301',
    }
    const wrapper = render()
    await flushPromises()
    mocks.dispatches.mockClear()

    wrapper.findAllComponents({ name: 'ListPageQueryBar' })[0]!.vm.$emit('reset')
    await flushPromises()

    expect(mocks.dispatches).toHaveBeenCalledTimes(1)
    expect(mocks.dispatches).toHaveBeenLastCalledWith(
      expect.objectContaining({ tenantId: 'tenant-a', pageNo: 1, pageSize: 15 }),
    )
    expect(mocks.dispatches).not.toHaveBeenLastCalledWith(
      expect.objectContaining({ dispatchStatus: 'SENT' }),
    )
  })
})
