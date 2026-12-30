// @vitest-environment jsdom
import { shallowMount, flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MJobInstanceDetail from './MJobInstanceDetail.vue'
import { instanceApi } from '@/api/instance'
import { confirmActionSheet, presentActionMenu } from '@/layout-mobile/MActionSheet'
import { getTaskHeartbeatDetails } from '@/api/taskHeartbeat'

const state = vi.hoisted(() => ({
  permission: null as unknown as { allowed: boolean },
  tenant: null as unknown as { tenantId: string },
  route: null as unknown as { params: { id: string }; query: Record<string, unknown> },
  push: vi.fn(),
}))
vi.mock('@/composables/usePermission', async () => {
  const { computed } = await import('vue')
  return { usePermission: () => ({ canWriteSystem: computed(() => state.permission.allowed) }) }
})
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => state.tenant }))
vi.mock('vue-router', () => ({
  useRoute: () => state.route,
  useRouter: () => ({ push: state.push }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('@/api/instance', () => ({
  instanceApi: {
    detail: vi.fn(),
    partitions: vi.fn(),
    retry: vi.fn(),
    getCompensationCommandStatus: vi.fn(),
    terminate: vi.fn(),
  },
}))
vi.mock('@/api/taskHeartbeat', () => ({
  getTaskHeartbeatDetails: vi.fn(),
  extractProgressPercent: () => null,
}))
vi.mock('@/layout-mobile/MActionSheet', () => ({
  confirmActionSheet: vi.fn(),
  presentActionMenu: vi.fn(),
}))
vi.mock('@/composables/useAutoRefresh', () => ({ useAutoRefresh: vi.fn() }))
vi.mock('@/composables/useSmartBack', () => ({ useSmartBack: () => vi.fn() }))
vi.mock('@/composables/queries/useConsoleMeta', () => ({
  useConsoleMetaEnumsQuery: () => ({ data: { value: undefined } }),
}))
vi.mock('@/components/common/JsonPreview.vue', () => ({ default: { template: '<div />' } }))

type Job = Awaited<ReturnType<typeof instanceApi.detail>>
function job(tenant: string, status = 'FAILED'): Job {
  return {
    id: 10,
    tenantId: tenant,
    jobCode: `JOB_${tenant}`,
    instanceNo: `${tenant}_10`,
    instanceStatus: status,
    bizDate: '2026-10-20',
  } as Job
}
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((accept) => {
    resolve = accept
  })
  return { promise, resolve }
}
const wrappers: ReturnType<typeof shallowMount>[] = []
function render() {
  const wrapper = shallowMount(MJobInstanceDetail, {
    global: {
      stubs: {
        MPullRefresh: { template: '<slot />' },
        MEmptyState: false,
        ElAlert: { props: ['title'], template: '<div>{{ title }}</div>' },
      },
    },
  })
  wrappers.push(wrapper)
  return wrapper
}

beforeEach(() => {
  vi.clearAllMocks()
  state.permission = reactive({ allowed: true })
  state.tenant = reactive({ tenantId: 'ta' })
  state.route = reactive({ params: { id: '10' }, query: {} })
  vi.mocked(instanceApi.detail).mockImplementation((_id, tenant) => Promise.resolve(job(tenant)))
  vi.mocked(instanceApi.partitions).mockResolvedValue([])
  vi.mocked(confirmActionSheet).mockResolvedValue('confirm')
  vi.mocked(presentActionMenu).mockResolvedValue('terminate')
})
afterEach(() => {
  for (const wrapper of wrappers.splice(0)) wrapper.unmount()
})

describe('mobile Job notification target', () => {
  it('详情加载失败时显示重试，不误报实例不存在', async () => {
    vi.mocked(instanceApi.detail).mockRejectedValueOnce(new Error('network'))
    const wrapper = render()
    await flushPromises()
    expect(wrapper.text()).toContain('mobile.common.loadFail')
    expect(wrapper.text()).not.toContain('mobile.jobDetail.empty')
    await wrapper.get('.m-detail-load-error button').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('JOB_ta')
    expect(instanceApi.detail).toHaveBeenCalledTimes(2)
  })

  it('步骤加载失败时显示重试，不误报步骤为空', async () => {
    vi.mocked(instanceApi.partitions).mockRejectedValueOnce(new Error('network'))
    const wrapper = render()
    await flushPromises()
    expect(wrapper.text()).toContain('JOB_ta')
    expect(wrapper.text()).toContain('mobile.common.loadFail')
    expect(wrapper.text()).not.toContain('mobile.jobDetail.stepEmpty')
    await wrapper.get('.m-step-load-error button').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('mobile.jobDetail.stepEmpty')
    expect(instanceApi.detail).toHaveBeenCalledTimes(1)
    expect(instanceApi.partitions).toHaveBeenCalledTimes(2)
  })

  it.each(['FAILED', 'RUNNING'])('无系统写权限时隐藏 %s 的恢复操作', async (status) => {
    state.permission.allowed = false
    vi.mocked(instanceApi.detail).mockResolvedValue(job('ta', status))
    const wrapper = render()
    await flushPromises()
    const actions = wrapper.findAll('button').map((button) => button.text())
    expect(actions).not.toContain('mobile.jobs.retry')
    expect(actions).not.toContain('mobile.jobs.terminate')
  })

  it.each([
    ['retry', 'FAILED'],
    ['terminate', 'RUNNING'],
  ] as const)('确认期间失去写权限后不提交 %s', async (action, status) => {
    vi.mocked(instanceApi.detail).mockResolvedValue(job('ta', status))
    const confirmed = deferred<'confirm'>()
    vi.mocked(confirmActionSheet).mockReturnValue(confirmed.promise)
    const wrapper = render()
    await flushPromises()
    const targetLabel = action === 'terminate' ? 'mobile.jobs.moreActions' : `mobile.jobs.${action}`
    const button = wrapper.findAll('button').find((candidate) => candidate.text() === targetLabel)
    await button!.trigger('click')
    await flushPromises()
    state.permission.allowed = false
    confirmed.resolve('confirm')
    await flushPromises()
    expect(instanceApi[action]).not.toHaveBeenCalled()
  })
  it.each([null, '', ['ta']])(
    'rejects ambiguous or empty notification tenant %s',
    async (query) => {
      state.route.query = { tenantId: query }
      render()
      await flushPromises()
      expect(instanceApi.detail).not.toHaveBeenCalled()
    },
  )

  it.each([
    ['retry', 'FAILED'],
    ['terminate', 'RUNNING'],
  ] as const)('keeps %s on the matching notification target', async (action, status) => {
    state.route.query = { tenantId: 'ta' }
    vi.mocked(instanceApi.detail).mockImplementation((_id, tenant) =>
      Promise.resolve(job(tenant, status)),
    )
    const wrapper = render()
    await flushPromises()
    const targetLabel = action === 'terminate' ? 'mobile.jobs.moreActions' : `mobile.jobs.${action}`
    const button = wrapper.findAll('button').find((candidate) => candidate.text() === targetLabel)
    await button!.trigger('click')
    await flushPromises()
    if (action === 'retry')
      expect(instanceApi.retry).toHaveBeenCalledWith('ta_10', 'ta', 'JOB_ta', '2026-10-20')
    else expect(instanceApi.terminate).toHaveBeenCalledWith(10, 'ta')
  })

  it('does not request a heartbeat for steps returned late from the previous tenant', async () => {
    type Steps = Awaited<ReturnType<typeof instanceApi.partitions>>
    const previous = deferred<Steps>()
    vi.mocked(instanceApi.partitions).mockImplementation((_id, tenant) =>
      tenant === 'ta' ? previous.promise : Promise.resolve([]),
    )
    render()
    await flushPromises()
    state.tenant.tenantId = 'tb'
    await flushPromises()
    previous.resolve([{ jobTaskId: 101, stepStatus: 'RUNNING' }] as unknown as Steps)
    await flushPromises()
    expect(getTaskHeartbeatDetails).not.toHaveBeenCalled()
  })
  it('does not fetch another tenant when a notification link does not match the active tenant', async () => {
    state.route.query = { tenantId: 'tb' }
    const wrapper = render()
    await flushPromises()
    expect(instanceApi.detail).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('mobile.jobDetail.notificationTenantMismatch')
  })

  it('rejects a late response from the previous tenant', async () => {
    const previous = deferred<Job>()
    vi.mocked(instanceApi.detail).mockImplementation((_id, tenant) =>
      tenant === 'ta' ? previous.promise : Promise.resolve(job(tenant)),
    )
    const wrapper = render()
    state.tenant.tenantId = 'tb'
    await flushPromises()
    previous.resolve(job('ta'))
    await flushPromises()
    expect(wrapper.text()).toContain('JOB_tb')
    expect(wrapper.text()).not.toContain('JOB_ta')
    expect(instanceApi.partitions).toHaveBeenCalledTimes(1)
    expect(instanceApi.partitions).toHaveBeenCalledWith(10, 'tb')
  })

  it.each([
    ['retry', 'FAILED'],
    ['terminate', 'RUNNING'],
  ] as const)(
    'does not redirect %s to a new tenant while confirmation is open',
    async (action, status) => {
      vi.mocked(instanceApi.detail).mockImplementation((_id, tenant) =>
        Promise.resolve(job(tenant, status)),
      )
      const confirmed = deferred<'confirm'>()
      vi.mocked(confirmActionSheet).mockReturnValue(confirmed.promise)
      const wrapper = render()
      await flushPromises()
      const targetLabel =
        action === 'terminate' ? 'mobile.jobs.moreActions' : `mobile.jobs.${action}`
      const button = wrapper.findAll('button').find((candidate) => candidate.text() === targetLabel)
      expect(button).toBeDefined()
      await button!.trigger('click')
      await flushPromises()
      state.tenant.tenantId = 'tb'
      await flushPromises()
      confirmed.resolve('confirm')
      await flushPromises()
      expect(instanceApi[action]).not.toHaveBeenCalled()
    },
  )

  it('失败作业默认自动切到诊断页签以首屏直出失败原因（IA-06）', async () => {
    vi.mocked(instanceApi.detail).mockResolvedValue(job('ta', 'FAILED'))
    const wrapper = render()
    await flushPromises()
    expect(wrapper.get('#m-job-tab-diagnosis').attributes('aria-selected')).toBe('true')
  })

  it('显式指定 ?tab=steps 时尊重查询参数，切换至其他成功实例时回到概览', async () => {
    state.route.query = { tab: 'steps' }
    vi.mocked(instanceApi.detail).mockImplementation((id, tenant) => {
      const numericId = Number(id)
      return Promise.resolve({
        ...job(tenant, numericId === 10 ? 'FAILED' : 'SUCCESS'),
        id: numericId,
      })
    })
    const wrapper = render()
    await flushPromises()
    expect(wrapper.get('#m-job-tab-steps').attributes('aria-selected')).toBe('true')

    state.route.query = {}
    state.route.params.id = '11'
    await flushPromises()
    expect(wrapper.get('#m-job-tab-overview').attributes('aria-selected')).toBe('true')
  })

  it('supports arrow/Home/End keyboard navigation and aria-controls/labelledby on detail tabs', async () => {
    vi.mocked(instanceApi.detail).mockResolvedValue(job('ta', 'FAILED'))
    const wrapper = shallowMount(MJobInstanceDetail, {
      attachTo: document.body,
      global: {
        stubs: {
          MPullRefresh: { template: '<div><slot /></div>' },
        },
      },
    })
    try {
      await flushPromises()
      const overviewTab = wrapper.get('#m-job-tab-overview')
      const diagnosisTab = wrapper.get('#m-job-tab-diagnosis')
      const payloadTab = wrapper.get('#m-job-tab-payload')

      expect(overviewTab.attributes('aria-controls')).toBe('m-job-panel-overview')
      expect(wrapper.get('#m-job-panel-overview').attributes('aria-labelledby')).toBe(
        'm-job-tab-overview',
      )
      expect(wrapper.get('#m-job-panel-diagnosis').attributes('aria-labelledby')).toBe(
        'm-job-tab-diagnosis',
      )

      ;(overviewTab.element as HTMLButtonElement).focus()
      await overviewTab.trigger('keydown', { key: 'ArrowRight' })
      await flushPromises()
      expect(diagnosisTab.attributes('aria-selected')).toBe('true')
      expect(diagnosisTab.attributes('tabindex')).toBe('0')
      expect(overviewTab.attributes('tabindex')).toBe('-1')
      expect(document.activeElement).toBe(diagnosisTab.element)

      await diagnosisTab.trigger('keydown', { key: 'End' })
      await flushPromises()
      expect(payloadTab.attributes('aria-selected')).toBe('true')
      expect(document.activeElement).toBe(payloadTab.element)

      await payloadTab.trigger('keydown', { key: 'Home' })
      await flushPromises()
      expect(overviewTab.attributes('aria-selected')).toBe('true')
      expect(document.activeElement).toBe(overviewTab.element)
    } finally {
      wrapper.unmount()
    }
  })

  it('移动端重跑追踪 commandNo 回执：落库直达新实例，挂起按精确 jobCode 与跨日 bizDate 定位列表（FE-IA-1228-01）', async () => {
    vi.mocked(instanceApi.detail).mockResolvedValue(job('ta', 'FAILED'))
    vi.mocked(instanceApi.retry).mockResolvedValueOnce('CMD-M-1')
    vi.mocked(instanceApi.getCompensationCommandStatus).mockResolvedValueOnce({
      commandNo: 'CMD-M-1',
      tenantId: 'ta',
      commandStatus: 'SUCCEEDED',
      newJobInstanceId: 8801,
      newInstanceNo: 'inst-new-8801',
    })

    const wrapper = render()
    await flushPromises()
    const rerunBtn = wrapper
      .findAll('button')
      .find((candidate) => candidate.text() === 'mobile.jobs.retry')
    await rerunBtn!.trigger('click')
    await flushPromises()
    expect(state.push).toHaveBeenCalledWith('/m/jobs/8801')

    // 跨日异步挂起：携带 exactJobCode + bizDate 跳转移动作业列表
    state.push.mockClear()
    vi.useFakeTimers()
    try {
      vi.mocked(instanceApi.retry).mockResolvedValueOnce('CMD-M-PENDING')
      vi.mocked(instanceApi.getCompensationCommandStatus).mockResolvedValue({
        commandNo: 'CMD-M-PENDING',
        tenantId: 'ta',
        commandStatus: 'PENDING',
        newJobInstanceId: null,
      })
      await rerunBtn!.trigger('click')
      await vi.advanceTimersByTimeAsync(2000)
      await flushPromises()
      expect(state.push).toHaveBeenCalledWith({
        path: '/m/jobs',
        query: { exactJobCode: 'JOB_ta', bizDate: '2026-10-20' },
      })
    } finally {
      vi.useRealTimers()
    }
  })
})
