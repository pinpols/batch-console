// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, reactive, ref } from 'vue'
import { enableAutoUnmount, flushPromises, shallowMount } from '@vue/test-utils'
import { ElMessage } from 'element-plus'
import Detail from './JobInstanceDetail.vue'
import WorkflowList from './WorkflowRunList.vue'
import TraceIdInput from '@/components/common/TraceIdInput.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import Alerts from '../observability/AlertList.vue'

const mocks = vi.hoisted(() => ({
  state: null as unknown as { tenantId: string; writer: boolean; writesFrozen: boolean },
  route: null as unknown as { params: { id: string }; query: Record<string, string> },
  detail: vi.fn(),
  cancel: vi.fn(),
  terminate: vi.fn(),
  retryParts: vi.fn(),
  confirm: vi.fn(),
  prompt: vi.fn(),
  alerts: vi.fn(),
  ack: vi.fn(),
  silence: vi.fn(),
  close: vi.fn(),
  defs: vi.fn(),
  runs: vi.fn(),
  translations: {} as Record<string, string>,
}))
vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({
    t: (k: string) => mocks.translations[k] ?? k,
    te: (k: string) => k in mocks.translations,
  }),
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.state }))
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    userInfo: { username: 'operator', userId: 'user' },
    hasPermission: (role: string) => mocks.state.writer && role === 'ROLE_ADMIN',
  }),
}))
vi.mock('@/stores/app', () => ({ useAppStore: () => mocks.state }))
vi.mock('@/composables/usePermission', () => ({
  usePermission: () => ({
    canManageSystem: computed(() => mocks.state.writer),
    canWriteSystem: computed(() => mocks.state.writer && !mocks.state.writesFrozen),
    canMutateConfig: computed(() => mocks.state.writer && !mocks.state.writesFrozen),
  }),
}))
vi.mock('@/composables/useDangerConfirm', () => ({ confirmDanger: mocks.confirm }))
vi.mock('@/composables/useCreateSuccess', () => ({ showCreateSuccess: vi.fn() }))
vi.mock('@/composables/useSavedFilters', () => ({ useSavedFilters: () => ({ sets: ref([]) }) }))
vi.mock('@/composables/useSseAutoReload', () => ({
  useSseAutoReload: () => ({
    status: ref('live'),
    lastRefreshedAt: ref(null),
    markRefreshed: vi.fn(),
  }),
}))
vi.mock('@/composables/queries/useConsoleMeta', () => ({
  useConsoleMetaEnumsQuery: () => ({ data: ref({}) }),
}))
vi.mock('@/api/instance', () => ({
  instanceApi: {
    detail: mocks.detail,
    cancel: mocks.cancel,
    terminate: mocks.terminate,
    retryFailedPartitions: mocks.retryParts,
    partitions: vi.fn().mockResolvedValue([]),
    list: vi.fn().mockResolvedValue({ records: [] }),
    workflowRuns: mocks.runs,
  },
}))
vi.mock('@/api/clusterDiagnostic', () => ({ diagnoseJobInstance: vi.fn().mockResolvedValue({}) }))
vi.mock('@/api/alertsQuery', () => ({ queryAlertsPage: mocks.alerts }))
vi.mock('@/api/alertsCommands', () => ({
  acknowledgeAlert: mocks.ack,
  silenceAlert: mocks.silence,
  closeAlert: mocks.close,
}))
vi.mock('@/api/workflowQueries', () => ({ queryWorkflowDefinitions: mocks.defs }))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), warning: vi.fn() }),
  ElMessageBox: { prompt: mocks.prompt },
}))
enableAutoUnmount(afterEach)
const pass = {
  template: '<section><slot /><slot name="actions" /><slot name="footer" /></section>',
}
const stubs = {
  PageContainer: pass,
  PageHeader: pass,
  ElTooltip: pass,
  ElButton: { template: '<button><slot /></button>' },
  ElTag: { template: '<span><slot /></span>' },
  ElDropdown: {
    emits: ['command'],
    template:
      '<div><slot /><div @click="(e) => { const cmd = e.target?.getAttribute?.(\'data-command\'); if (cmd) $emit(\'command\', cmd) }"><slot name="dropdown" /></div></div>',
  },
  ElDropdownMenu: { template: '<div><slot /></div>' },
  ElDropdownItem: {
    props: ['command'],
    template: '<button :data-command="command"><slot /></button>',
  },
  StatusTag,
  RouterLink: true,
}
function renderDetail() {
  return shallowMount(Detail, { global: { stubs } })
}
function renderAlerts() {
  return shallowMount(Alerts, { global: { stubs } })
}
function alert(id: number) {
  return {
    id,
    title: 'Alert-' + id,
    status: 'OPEN',
    severity: 'WARNING',
    alertType: 'TASK',
    detailJson: '{}',
  }
}
function detail(id: number, status: string) {
  return {
    id,
    instanceNo: 'I-' + id,
    jobCode: 'JOB',
    bizDate: '2026-10-26',
    instanceStatus: status,
    paramsSnapshot: '{}',
  }
}
async function click(wrapper: ReturnType<typeof renderDetail>, label: string) {
  await wrapper
    .findAll('button')
    .find((b) => b.text() === label)!
    .trigger('click')
}

beforeEach(() => {
  mocks.translations = {}
  mocks.state = reactive({ tenantId: 'tenant-a', writer: true, writesFrozen: false })
  mocks.route = reactive({ params: { id: '41' }, query: {} })
  mocks.detail.mockReset().mockImplementation(async (id: number) => detail(id, 'RUNNING'))
  for (const fn of [
    mocks.cancel,
    mocks.terminate,
    mocks.retryParts,
    mocks.ack,
    mocks.close,
    mocks.silence,
  ])
    fn.mockReset().mockResolvedValue({ status: 'CANCEL_REQUESTED' })
  mocks.confirm.mockReset().mockResolvedValue(undefined)
  mocks.prompt.mockReset().mockResolvedValue({ value: '' })
  mocks.alerts
    .mockReset()
    .mockImplementation(async (_tenant: string, _page: number, size: number) => ({
      items: size === 1 ? [] : [alert(41)],
      total: size === 1 ? 0 : 1,
    }))
  mocks.defs.mockReset().mockResolvedValue([{ id: 1, workflowCode: 'WF' }])
  mocks.runs.mockReset().mockResolvedValue({ records: [], total: 0 })
})

describe('实例详情危险操作目标', () => {
  it('状态摘要显示本地化名称，未知状态保留原码', async () => {
    mocks.translations['enum.instanceStatus.FAILED'] = '失败'
    mocks.detail.mockResolvedValueOnce(detail(41, 'FAILED'))
    const wrapper = renderDetail()
    await flushPromises()
    expect(wrapper.find('.monitor-hero__title-row').text()).toContain('失败')
    mocks.detail.mockResolvedValueOnce(detail(42, 'NEW_STATUS'))
    mocks.route.params.id = '42'
    await flushPromises()
    expect(wrapper.find('.monitor-hero__title-row').text()).toContain('NEW_STATUS')
  })
  it.each([
    ['monitor.detailCancelRequestBtn', 'cancel', 'RUNNING'],
    ['monitor.detailTerminateBtn', 'terminate', 'RUNNING'],
    ['monitor.detailRetryFailedPartitions', 'retryParts', 'FAILED'],
  ] as const)('确认期间切租户禁止继续执行：%s', async (label, method, status) => {
    mocks.detail.mockImplementation(async (id: number) => detail(id, status))
    let confirm!: () => void
    mocks.confirm.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        confirm = resolve
      }),
    )
    const wrapper = renderDetail()
    await flushPromises()
    await click(wrapper, label)
    mocks.state.tenantId = 'tenant-b'
    await flushPromises()
    confirm()
    await flushPromises()
    expect(mocks[method]).not.toHaveBeenCalled()
  })
  it('确认期间切到另一实例，不能对离开的实例提交终止', async () => {
    let confirm!: () => void
    mocks.confirm.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        confirm = resolve
      }),
    )
    const wrapper = renderDetail()
    await flushPromises()
    await click(wrapper, 'monitor.detailTerminateBtn')
    mocks.route.params.id = '42'
    await flushPromises()
    confirm()
    await flushPromises()
    expect(mocks.terminate).not.toHaveBeenCalled()
  })
  it('当前租户正常终止保持原请求身份', async () => {
    const wrapper = renderDetail()
    await flushPromises()
    await click(wrapper, 'monitor.detailTerminateBtn')
    await flushPromises()
    expect(mocks.terminate).toHaveBeenCalledWith(41, 'tenant-a')
  })
})

describe('告警状态操作与查询范围', () => {
  it.each([
    ['alertList.actionAck', 'ack'],
    ['alertList.actionSilence24', 'silence'],
    ['alertList.actionClose', 'close'],
  ] as const)('确认框打开期间切租户，停止告警操作：%s', async (label, method) => {
    // 确认与审计说明在同一个确认框里：确认框打开期间切租户，提交说明后也不能继续
    let reason!: (value: unknown) => void
    mocks.confirm.mockReturnValueOnce(
      new Promise((resolve) => {
        reason = resolve
      }),
    )
    const wrapper = renderAlerts()
    await flushPromises()
    await click(wrapper, label)
    await flushPromises()
    mocks.state.tenantId = 'tenant-b'
    await flushPromises()
    reason('原因')
    await flushPromises()
    expect(mocks[method]).not.toHaveBeenCalled()
  })
  it('切租户后的查询必须使用当前租户，旧响应不能恢复旧列表', async () => {
    let old!: (value: unknown) => void
    mocks.alerts.mockImplementation((tenant: string, _page: number, size: number) => {
      if (size === 1) return Promise.resolve({ items: [], total: 0 })
      if (tenant === 'tenant-a')
        return new Promise((resolve) => {
          old = resolve
        })
      return Promise.resolve({ items: [alert(52)], total: 1 })
    })
    const wrapper = renderAlerts()
    await flushPromises()
    mocks.state.tenantId = 'tenant-b'
    await flushPromises()
    expect(mocks.alerts.mock.calls.some(([tenant]) => tenant === 'tenant-b')).toBe(true)
    old({ items: [alert(41)], total: 1 })
    await flushPromises()
    expect(wrapper.text()).toContain('Alert-52')
    expect(wrapper.text()).not.toContain('Alert-41')
  })
})

describe('告警状态操作合法路径', () => {
  it.each([
    ['alertList.actionAck', 'ack'],
    ['alertList.actionSilence24', 'silence'],
    ['alertList.actionClose', 'close'],
  ] as const)('当前租户的 %s 操作保留正确身份', async (label, method) => {
    const wrapper = renderAlerts()
    await flushPromises()
    await click(wrapper, label)
    await flushPromises()
    expect(mocks[method]).toHaveBeenCalledWith(
      41,
      expect.objectContaining({ tenantId: 'tenant-a', operatorId: 'operator' }),
    )
  })
})

describe('Workflow 运行列表的筛选依赖', () => {
  it('keeps the trace filter in the list search instead of navigating to diagnostics', async () => {
    vi.mocked(ElMessage).mockClear()
    const wrapper = shallowMount(WorkflowList, {
      global: {
        stubs: {
          ...stubs,
          ProTable: { template: '<div><slot name="query" /></div>' },
          ListPageQueryBar: { name: 'ListPageQueryBar', template: '<div><slot /></div>' },
          ElFormItem: { template: '<div><slot /></div>' },
        },
      },
    })
    await flushPromises()
    const input = wrapper.getComponent(TraceIdInput)
    expect(input.props('goTo')).toBe(false)
    input.vm.$emit('update:modelValue', 'trace-filter-value')
    wrapper.findComponent({ name: 'ListPageQueryBar' }).vm.$emit('search')
    await flushPromises()
    expect(mocks.runs).toHaveBeenCalledWith(
      expect.objectContaining({ traceId: 'trace-filter-value' }),
    )
    await vi.waitFor(() => expect(ElMessage).toHaveBeenCalledOnce())
  })

  it('按工作流编码筛选时保留所有定义版本', async () => {
    mocks.route.query = { workflowCode: 'WF', page: '3' }
    mocks.defs.mockResolvedValueOnce([
      { id: 2, workflowCode: 'WF', version: 2 },
      { id: 1, workflowCode: 'WF', version: 1 },
    ])
    const wrapper = shallowMount(WorkflowList, { global: { stubs } })
    await flushPromises()
    expect(mocks.runs).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 'tenant-a', workflowCode: 'WF', page: 3 }),
    )
    expect(mocks.runs).not.toHaveBeenCalledWith(
      expect.objectContaining({ workflowDefinitionId: 2 }),
    )
    expect(mocks.defs).toHaveBeenCalledWith('tenant-a', { excludeSystemShell: false })
    wrapper.unmount()
  })

  it('保留受管单作业与用户编排运行不隐藏，区分归属徽标并对未生成作业实例的运行给出提示', async () => {
    mocks.route.query = {}
    mocks.defs.mockResolvedValueOnce([
      { id: 10, workflowCode: 'WF_USER', workflowName: '用户编排', singleJobDefinitionId: null },
      { id: 11, workflowCode: 'JOB-SHELL-77', workflowName: '受管作业', singleJobDefinitionId: 77 },
    ])
    mocks.runs.mockResolvedValueOnce({
      records: [
        { id: 1001, workflowDefinitionId: 10, runStatus: 'SUCCESS', relatedJobInstanceId: null },
        { id: 1002, workflowDefinitionId: 11, runStatus: 'FAILED', relatedJobInstanceId: null },
      ],
      total: 2,
    })
    const renderedRows: Array<Record<string, unknown>> = []
    const proTableStub = {
      props: ['data'],
      template: '<div><slot :is-col-visible="() => true" /></div>',
    }
    const wrapper = shallowMount(WorkflowList, {
      global: {
        stubs: {
          ...stubs,
          ProTable: proTableStub,
          ElTableColumn: {
            props: ['prop'],
            template: '<div><slot :row="row" /></div>',
            computed: {
              row(): Record<string, unknown> {
                return (
                  renderedRows[0] ?? {
                    id: 1002,
                    workflowDefinitionId: 11,
                    runStatus: 'FAILED',
                    relatedJobInstanceId: null,
                  }
                )
              },
            },
          },
          ElTooltip: pass,
          RouterLink: {
            props: ['to'],
            template:
              '<a :data-to="typeof to === \'string\' ? to : JSON.stringify(to)"><slot /></a>',
          },
        },
      },
    })
    await flushPromises()
    expect(wrapper.findComponent(proTableStub).props('data')).toHaveLength(2)
    expect(wrapper.text()).toContain('monitor.runManagedSingleJobBadge')
    expect(wrapper.text()).toContain('monitor.runNoJobInstanceYet')
    expect(wrapper.find('a[data-to="/jobs/definitions/77"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
