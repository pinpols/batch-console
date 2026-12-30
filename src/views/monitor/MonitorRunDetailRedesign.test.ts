// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, reactive, ref } from 'vue'
import { enableAutoUnmount, flushPromises, shallowMount } from '@vue/test-utils'
import JobInstanceDetail from './JobInstanceDetail.vue'
import WorkflowRunDetail from './WorkflowRunDetail.vue'
import JobRunProfileRail from './components/JobRunProfileRail.vue'
import JobRunPayloadPanel from './components/JobRunPayloadPanel.vue'
import WorkflowNodesGantt from './components/WorkflowNodesGantt.vue'
import { extractHumanReadableFields, isJacksonNoiseObject } from '@/utils/humanReadablePayload'

const mocks = vi.hoisted(() => ({
  tenant: null as unknown as { tenantId: string },
  route: null as unknown as {
    params: { id: string }
    query: Record<string, string>
    name: string
    fullPath: string
    path: string
  },
  jobDetail: vi.fn(),
  jobSteps: vi.fn(),
  jobList: vi.fn(),
  wfDetail: vi.fn(),
  wfNodes: vi.fn(),
  wfDefDetail: vi.fn(),
  replace: vi.fn(),
  push: vi.fn(),
}))

vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({ push: mocks.push, replace: mocks.replace, back: vi.fn() }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (k: string) => k, te: () => false }),
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    userInfo: { username: 'ops-user', userId: 'u-1' },
    hasPermission: () => true,
  }),
}))
vi.mock('@/composables/usePermission', () => ({
  usePermission: () => ({
    canManageSystem: computed(() => true),
    canWriteSystem: computed(() => true),
  }),
}))
vi.mock('@/composables/useWriteAvailability', () => ({
  useWriteAvailability: () => ({
    writesFrozen: ref(false),
    ensureWriteAvailable: () => true,
  }),
}))
vi.mock('@/composables/useRouteAccess', () => ({
  useRouteAccess: () => ({ canOpenPath: () => true }),
}))
vi.mock('@/api/instance', () => ({
  instanceApi: {
    detail: mocks.jobDetail,
    partitions: mocks.jobSteps,
    list: mocks.jobList,
    workflowRunDetail: mocks.wfDetail,
  },
}))
vi.mock('@/api/workflowQueries', () => ({
  queryWorkflowNodeRunsPaged: mocks.wfNodes,
}))
vi.mock('@/api/workflow', () => ({
  workflowApi: { detailById: mocks.wfDefDetail },
}))
vi.mock('@/api/workflowRuns', () => ({
  cancelWorkflowRun: vi.fn(),
  pauseWorkflowRun: vi.fn(),
  resumeWorkflowRun: vi.fn(),
  terminateWorkflowRun: vi.fn(),
  skipWorkflowRunNode: vi.fn(),
  previewWholeWorkflowReplay: vi.fn(),
  submitWholeWorkflowReplay: vi.fn(),
}))
vi.mock('@/api/job', () => ({ jobApi: {} }))
vi.mock('@/api/clusterDiagnostic', () => ({ diagnoseJobInstance: vi.fn() }))

enableAutoUnmount(afterEach)

const pass = { template: '<div><slot /><slot name="dropdown" /></div>' }
const commonStubs = {
  PageContainer: pass,
  SectionCard: pass,
  ElTooltip: pass,
  ElDropdown: pass,
  ElDropdownMenu: pass,
  ElDropdownItem: pass,
  ElButton: {
    template: '<button @click="$emit(\'click\', $event)"><slot /></button>',
    emits: ['click'],
  },
  ElTag: { template: '<span><slot /></span>' },
  ElInput: {
    props: ['modelValue'],
    emits: ['update:modelValue', 'clear'],
    template:
      '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
  },
  ElTable: { props: ['data'], template: '<div class="stub-table"><slot /></div>' },
  ElTableColumn: true,
  StatusTag: true,
  DatetimeText: { props: ['value'], template: '<time>{{ value }}</time>' },
  RouterLink: true,
  AiTroubleshootButton: true,
  JobExecutionPanel: true,
  WorkflowExecutionPanel: true,
  JobInstanceDiagnosisPanel: true,
  PartitionView: true,
  HeartbeatProgressPanel: true,
  JsonPreview: true,
  DetailDrawer: true,
  TablePagerBar: {
    props: ['page', 'pageSize', 'total'],
    emits: ['update:page', 'update:page-size'],
    template: '<div class="stub-pager" :data-total="total" />',
  },
}

beforeEach(() => {
  localStorage.clear()
  mocks.tenant = reactive({ tenantId: 'tenant-a' })
  mocks.replace.mockReset()
  mocks.push.mockReset()
  mocks.jobDetail.mockReset().mockResolvedValue({
    id: 91,
    tenantId: 'tenant-a',
    jobCode: 'PAY_SETTLE',
    instanceNo: 'JI-91',
    bizDate: '2026-12-27',
    instanceStatus: 'FAILED',
    queueCode: 'core-q',
    traceId: 'trace-91',
    paramsSnapshot: '{"shardCount":8}',
    resultSummary: '{"lastErrorCode":"E_LOCK","lastErrorMessage":"lock timeout"}',
    startedAt: '2026-12-27T02:00:00Z',
    finishedAt: '2026-12-27T02:03:00Z',
  })
  mocks.jobSteps.mockReset().mockResolvedValue([
    {
      id: 101,
      stepCode: 'STORE',
      stepType: 'OSS_WRITE',
      stepStatus: 'FAILED',
      retryCount: 2,
      errorCode: 'E_LOCK',
      errorMessage: 'lock timeout',
      startedAt: '2026-12-27T02:01:00Z',
      finishedAt: '2026-12-27T02:03:00Z',
    },
  ])
  mocks.jobList.mockReset().mockResolvedValue({ records: [] })
  mocks.wfDetail.mockReset().mockResolvedValue({
    id: 55,
    tenantId: 'tenant-a',
    workflowDefinitionId: 12,
    bizDate: '2026-12-27',
    runStatus: 'FAILED',
    traceId: 'trace-55',
    startedAt: '2026-12-27T02:00:00Z',
    finishedAt: '2026-12-27T02:04:00Z',
  })
  mocks.wfDefDetail.mockReset().mockResolvedValue({
    id: 12,
    workflowCode: 'WF_SETTLE',
    workflowName: '日终清算编排',
    singleJobDefinitionId: null,
  })
  mocks.wfNodes.mockReset().mockResolvedValue({
    records: [
      {
        id: 201,
        workflowRunId: 55,
        nodeCode: 'RUN_SETTLE',
        nodeType: 'JOB',
        nodeStatus: 'FAILED',
        jobInstanceId: 91,
        durationMs: 120000,
        startedAt: '2026-12-27T02:01:00Z',
        finishedAt: '2026-12-27T02:03:00Z',
      },
    ],
    total: 42,
  })
})

describe('JobInstanceDetail 方案 A 一屏布局与右栏折叠', () => {
  it('默认展示右栏档案，支持一键折叠与切到参数与结果页签', async () => {
    mocks.route = reactive({
      params: { id: '91' },
      query: {},
      name: 'job-instance-detail',
      path: '/monitor/job-instances/91',
      fullPath: '/monitor/job-instances/91',
    })
    const wrapper = shallowMount(JobInstanceDetail, { global: { stubs: commonStubs } })
    await flushPromises()

    expect(wrapper.findComponent(JobRunProfileRail).exists()).toBe(true)
    expect(wrapper.findComponent(JobRunProfileRail).props('lineageLink')).toContain(
      '/observability/lineage?businessKey=',
    )
    expect(wrapper.find('.run-alert-strip').exists()).toBe(true)
    // 顶栏直接提供执行日志与复制摘要，不再渲染「更多」二级菜单
    expect(wrapper.text()).toContain('monitor.viewExecLogs')
    expect(wrapper.find('[aria-label="monitor.copyTroubleshootSummary"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('common.more')

    const toggleBtn = wrapper.find('[aria-label="monitor.collapseProfileRail"]')
    expect(toggleBtn.exists()).toBe(true)
    await toggleBtn.trigger('click')
    expect(wrapper.findComponent(JobRunProfileRail).exists()).toBe(false)
    expect(wrapper.find('.run-workspace-grid').classes()).toContain('is-rail-collapsed')

    const payloadTab = wrapper
      .findAll('[role="tab"]')
      .find((tab) => tab.text().includes('monitor.detailTabPayload'))
    expect(payloadTab).toBeTruthy()
    await payloadTab!.trigger('click')
    expect(wrapper.findComponent(JobRunPayloadPanel).exists()).toBe(true)
  })

  it('面向业务用户的参数与心跳摘要自动过滤 Jackson JsonNode 噪音并展开中文业务字段', () => {
    expect(
      isJacksonNoiseObject({
        array: false,
        bigDecimal: false,
        bigInteger: false,
        binary: false,
        boolean: false,
        containerNode: false,
        nodeType: 'OBJECT',
      }),
    ).toBe(true)

    const fields = extractHumanReadableFields(
      {
        bizDate: '2026-12-27',
        jobInstanceId: 23831,
        priorityOrder: ['defaultParams', 'requestParams', 'effectiveParams'],
        effectiveParams: { templateCode: 'tpl_a', run_mode: 'NORMAL' },
        successPartitions: 7,
        failedPartitions: 1,
      },
      { yesLabel: '是', noLabel: '否', countLabel: (n) => `共 ${n} 项` },
    )
    expect(fields.map((f) => f.key)).toEqual([
      'bizDate',
      'jobInstanceId',
      'effectiveParams',
      'successPartitions',
      'failedPartitions',
    ])
    expect(fields.find((f) => f.key === 'jobInstanceId')?.value).toBe('#23831')
    expect(fields.find((f) => f.key === 'effectiveParams')?.value).toBe('共 2 项')
    expect(fields.find((f) => f.key === 'effectiveParams')?.copyValue).toContain('tpl_a')
    expect(fields.find((f) => f.key === 'failedPartitions')?.tone).toBe('danger')
  })
})

describe('WorkflowRunDetail 满宽布局、搜索筛选与服务端分页', () => {
  it('顶部脉搏带保留 E2E 锚点，搜索与状态筛选触发服务端分页查询，可切时间线与诊断', async () => {
    mocks.route = reactive({
      params: { id: '55' },
      query: {},
      name: 'workflow-run-detail',
      path: '/monitor/workflow-runs/55',
      fullPath: '/monitor/workflow-runs/55',
    })
    const wrapper = shallowMount(WorkflowRunDetail, {
      global: { stubs: { ...commonStubs, WorkflowRunOwnershipBadges: false } },
    })
    await flushPromises()

    expect(wrapper.find('[data-testid="workflow-progress-focus"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="workflow-finished-at"]').exists()).toBe(true)
    expect(wrapper.find('.stub-pager').attributes('data-total')).toBe('42')
    expect(wrapper.find('[aria-label="monitor.copyTroubleshootSummary"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('common.more')

    const failedFilterBtn = wrapper
      .findAll('.run-seg-filter__btn')
      .find((btn) => btn.text().includes('monitor.filterFailed'))
    expect(failedFilterBtn).toBeTruthy()
    await failedFilterBtn!.trigger('click')
    await flushPromises()
    expect(mocks.wfNodes).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-a',
        workflowRunId: 55,
        page: 1,
        nodeStatus: 'FAILED',
      }),
    )

    const ganttTab = wrapper
      .findAll('[role="tab"]')
      .find((tab) => tab.text().includes('monitor.detailTabTimeline'))
    expect(ganttTab).toBeTruthy()
    await ganttTab!.trigger('click')
    expect(wrapper.findComponent(WorkflowNodesGantt).exists()).toBe(true)
  })

  it('成功态隐藏运行诊断页签且零告警条', async () => {
    mocks.route = reactive({
      params: { id: '55' },
      query: {},
      name: 'workflow-run-detail',
      path: '/monitor/workflow-runs/55',
      fullPath: '/monitor/workflow-runs/55',
    })
    mocks.wfDetail.mockResolvedValueOnce({
      id: 55,
      tenantId: 'tenant-a',
      workflowDefinitionId: 12,
      bizDate: '2026-12-27',
      runStatus: 'SUCCESS',
      traceId: 'trace-55',
      startedAt: '2026-12-27T02:00:00Z',
      finishedAt: '2026-12-27T02:04:00Z',
    })
    mocks.wfNodes.mockResolvedValueOnce({
      records: [
        {
          id: 201,
          workflowRunId: 55,
          nodeCode: 'RUN_SETTLE',
          nodeType: 'JOB',
          nodeStatus: 'SUCCESS',
          jobInstanceId: 91,
          durationMs: 120000,
        },
      ],
      total: 1,
    })
    const wrapper = shallowMount(WorkflowRunDetail, {
      global: { stubs: { ...commonStubs, WorkflowRunOwnershipBadges: false } },
    })
    await flushPromises()

    expect(wrapper.find('.run-alert-strip').exists()).toBe(false)
    const diagTab = wrapper
      .findAll('[role="tab"]')
      .find((tab) => tab.text().includes('aiDiag.harness.title'))
    expect(diagTab).toBeUndefined()
  })

  it('受管单作业启动前失败（尚无作业实例）展示受管归属、来源作业与未生成实例提示，并保留整轮操作入口', async () => {
    mocks.route = reactive({
      params: { id: '55' },
      query: {},
      name: 'workflow-run-detail',
      path: '/monitor/workflow-runs/55',
      fullPath: '/monitor/workflow-runs/55',
    })
    mocks.wfDefDetail.mockResolvedValueOnce({
      id: 12,
      workflowCode: 'JOB-SHELL-77',
      workflowName: '日终核对',
      singleJobDefinitionId: 77,
    })
    mocks.wfNodes.mockResolvedValueOnce({ records: [], total: 0 })
    const wrapper = shallowMount(WorkflowRunDetail, {
      global: { stubs: { ...commonStubs, WorkflowRunOwnershipBadges: false } },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('monitor.runManagedSingleJobBadge')
    expect(wrapper.text()).toContain('monitor.runNoJobInstanceYet')
    expect(wrapper.text()).toContain('monitor.preInstanceRunHint')
    expect(wrapper.text()).toContain('monitor.replayWholeWorkflowButton')
  })

  it('作业实例详情承接父工作流与节点溯源并回跳携带 nodeCode，切实例时清空旧溯源', async () => {
    mocks.route = reactive({
      params: { id: '91' },
      query: { fromWorkflowRunId: '55', fromNodeCode: 'RUN_SETTLE' },
      name: 'job-instance-detail',
      path: '/monitor/job-instances/91',
      fullPath: '/monitor/job-instances/91?fromWorkflowRunId=55&fromNodeCode=RUN_SETTLE',
    })
    const wrapper = shallowMount(JobInstanceDetail, { global: { stubs: commonStubs } })
    await flushPromises()

    const rail = wrapper.findComponent(JobRunProfileRail)
    expect(rail.props('parentWorkflowRunId')).toBe(55)
    expect(rail.props('parentNodeCode')).toBe('RUN_SETTLE')

    const parentBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('monitor.openParentWorkflow'))!
    expect(parentBtn.text()).toContain('RUN_SETTLE')
    await parentBtn.trigger('click')
    expect(mocks.push).toHaveBeenCalledWith({
      path: '/monitor/workflow-runs/55',
      query: { nodeCode: 'RUN_SETTLE' },
    })
  })
})
