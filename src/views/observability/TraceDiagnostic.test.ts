// @vitest-environment jsdom
import { fmtDatetime } from '@/utils/datetime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, shallowMount } from '@vue/test-utils'
import { computed, defineComponent, provide, reactive } from 'vue'
import TraceDiagnostic from './TraceDiagnostic.vue'
import CopyableText from '@/components/common/CopyableText.vue'

const mocks = vi.hoisted(() => ({
  load: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  tenant: null as unknown as { tenantId: string },
  route: null as unknown as { path: string; query: Record<string, unknown> },
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))
vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('@/api/observabilityQueries', () => ({ queryTraceSnapshot: mocks.load }))
const slot = {
  template:
    '<div><slot name="title" /><slot /><slot name="header" /><slot name="sub-title" /></div>',
}

function render() {
  return shallowMount(TraceDiagnostic, {
    global: {
      stubs: {
        PageContainer: slot,
        SectionCard: slot,
        ElTimeline: slot,
        ElTimelineItem: slot,
        ElCollapse: slot,
        ElCollapseItem: slot,
        ElButton: slot,
        ElTooltip: slot,
        ElAlert: slot,
        ElTable: slot,
        ElResult: slot,
      },
    },
  })
}

beforeEach(() => {
  mocks.tenant = reactive({ tenantId: 'tenant-a' })
  mocks.route = reactive({ path: '/observability/trace', query: { traceId: 'trace-a' } })
  mocks.load.mockReset()
  mocks.push.mockReset()
  mocks.replace.mockReset()
})

describe('TraceDiagnostic', () => {
  it('可只读查看动态列的完整操作、聚合类型、事件类型和告警类型', async () => {
    const action = 'action-' + 'a'.repeat(100)
    const aggregateType = 'aggregate-' + 'b'.repeat(40)
    const eventType = 'event-' + 'c'.repeat(50)
    const alertType = 'BATCH_CALENDAR_DEPENDENCY_WAIT_TIMEOUT'
    mocks.load.mockResolvedValue({
      operationAudits: [{ action, aggregateType }],
      outboxDeliveries: [{ eventType }],
      alerts: [{ alertType }],
    })
    const table = defineComponent({
      props: { data: { type: Array, required: true } },
      setup(props) {
        provide(
          'trace-test-row',
          computed(() => props.data[0]),
        )
      },
      template: '<div><slot /></div>',
    })
    const column = {
      inject: { row: { from: 'trace-test-row' } },
      template: '<div><slot :row="row" /></div>',
    }
    const wrapper = shallowMount(TraceDiagnostic, {
      global: {
        stubs: {
          PageContainer: slot,
          SectionCard: slot,
          ElTimeline: slot,
          ElTimelineItem: slot,
          ElCollapse: slot,
          ElCollapseItem: slot,
          ElButton: slot,
          ElAlert: slot,
          ElTable: table,
          ElTableColumn: column,
          ElResult: slot,
          RouterLink: slot,
        },
      },
    })
    try {
      await flushPromises()
      const previews = wrapper.findAllComponents(CopyableText)
      for (const value of [action, aggregateType, eventType, alertType]) {
        const preview = previews.find((component) => component.props('text') === value)
        expect(preview, value).toBeDefined()
        expect(preview?.props('copyable')).toBe(false)
      }
    } finally {
      wrapper.unmount()
    }
  })

  it('renders server timeline fields and retains the domain tables', async () => {
    mocks.load.mockResolvedValue({
      jobInstances: [{ id: 1, instanceNo: 'table-job', startedAt: '2026-01-01T10:00:00Z' }],
      files: [{ id: 2, fileName: 'table-file' }],
      timeline: [
        {
          source: 'FILE_RECORD',
          eventType: 'STATUS',
          referenceId: 2,
          status: 'READY',
          message: 'event-file',
          occurredAt: '2026-01-01T09:00:00Z',
        },
        {
          source: 'JOB_INSTANCE',
          eventType: 'STATUS',
          referenceId: 1,
          status: 'RUNNING',
          message: 'event-job',
          occurredAt: '2026-01-01T10:00:00Z',
        },
      ],
    })
    const wrapper = render()
    await flushPromises()
    expect(mocks.load).toHaveBeenCalledWith('tenant-a', 'trace-a')
    const text = wrapper.find('.trace-timeline').text()
    expect(text.indexOf('event-file')).toBeLessThan(text.indexOf('event-job'))
    expect(text).toContain('traceDiagnostic.domainFile')
    expect(text).toContain('READY')
    expect(text).not.toContain('table-file')
    expect(wrapper.find('.trace-domains').exists()).toBe(true)
    wrapper.unmount()
  })

  it('时间线时间按系统时区格式化，不直接显示后端 ISO 原文', async () => {
    mocks.load.mockResolvedValue({
      timeline: [
        { source: 'JOB_INSTANCE', eventType: 'STATUS', occurredAt: '2026-11-03T03:26:35.031552Z' },
      ],
    })
    const wrapper = render()
    await flushPromises()
    const stamp = wrapper.find('.trace-timeline [timestamp]').attributes('timestamp')
    expect(stamp).toBe(fmtDatetime('2026-11-03T03:26:35.031552Z'))
    expect(stamp).not.toContain('T03:26')
    wrapper.unmount()
  })

  it('shows unavailable when an older response omits the timeline', async () => {
    mocks.load.mockResolvedValue({ jobInstances: [{ id: 1, instanceNo: 'job' }] })
    const wrapper = render()
    await flushPromises()
    expect(wrapper.find('.trace-timeline').text()).toContain('traceDiagnostic.timelineUnavailable')
    wrapper.unmount()
  })

  it('shows events even when no domain rows are returned', async () => {
    mocks.load.mockResolvedValue({
      timeline: [
        { source: 'SERVER_ONLY', eventType: 'STATUS', occurredAt: '2026-01-01T09:00:00Z' },
      ],
    })
    const wrapper = render()
    await flushPromises()
    expect(wrapper.find('.trace-timeline').text()).toContain('SERVER_ONLY')
    wrapper.unmount()
  })

  it('reports a missing timeline even when no domain rows are returned', async () => {
    mocks.load.mockResolvedValue({})
    const wrapper = render()
    await flushPromises()
    expect(wrapper.text()).toContain('traceDiagnostic.timelineUnavailable')
    wrapper.unmount()
  })

  it('discards a late response after the tenant changes', async () => {
    let resolve!: (value: unknown) => void
    mocks.load.mockReturnValue(
      new Promise((done) => {
        resolve = done
      }),
    )
    const wrapper = render()
    await flushPromises()
    mocks.tenant.tenantId = 'tenant-b'
    resolve({
      jobInstances: [{ id: 1 }],
      timeline: [{ source: 'OLD_TENANT', eventType: 'STATUS', occurredAt: '2026-01-01T09:00:00Z' }],
    })
    await flushPromises()
    expect(wrapper.text()).not.toContain('OLD_TENANT')
    expect(wrapper.find('.trace-timeline').exists()).toBe(false)
    wrapper.unmount()
  })

  it('KeepAlive 复用后路由带入新 traceId 会自动回填并触发查询', async () => {
    mocks.route.query = {}
    mocks.load.mockResolvedValue({
      jobInstances: [{ id: 10, instanceNo: 'INST-10' }],
      timeline: [
        { source: 'JOB_INSTANCE', eventType: 'STATUS', occurredAt: '2026-12-09T10:00:00Z' },
      ],
    })
    const wrapper = render()
    await flushPromises()
    expect(mocks.load).not.toHaveBeenCalled()

    // 模拟从执行日志页跳转带入 traceId（组件已在 KeepAlive 中，不会重新触发 onMounted）
    mocks.route.query = { traceId: 'trace-from-exec-log' }
    await flushPromises()
    expect(mocks.load).toHaveBeenCalledTimes(1)
    expect(mocks.load).toHaveBeenCalledWith('tenant-a', 'trace-from-exec-log')
    expect(wrapper.find('.trace-search__input').attributes('modelvalue')).toBe(
      'trace-from-exec-log',
    )

    // 再次跳入另一条 traceId 时应重新触发查询
    mocks.route.query = { traceId: 'trace-second' }
    await flushPromises()
    expect(mocks.load).toHaveBeenCalledTimes(2)
    expect(mocks.load).toHaveBeenLastCalledWith('tenant-a', 'trace-second')
    wrapper.unmount()
  })

  it('URL traceId 为数组时取首项裁剪，并在后续路由同步中继续生效', async () => {
    mocks.route.query = { traceId: [' trace-array-a ', 'trace-array-b'] }
    mocks.load.mockResolvedValue({
      timeline: [
        { source: 'JOB_INSTANCE', eventType: 'STATUS', occurredAt: '2026-12-09T10:00:00Z' },
      ],
    })
    const wrapper = render()
    await flushPromises()
    expect(mocks.load).toHaveBeenCalledTimes(1)
    expect(mocks.load).toHaveBeenCalledWith('tenant-a', 'trace-array-a')

    mocks.route.query = { traceId: ['trace-array-c', 'ignored'] }
    await flushPromises()
    expect(mocks.load).toHaveBeenCalledTimes(2)
    expect(mocks.load).toHaveBeenLastCalledWith('tenant-a', 'trace-array-c')
    wrapper.unmount()
  })

  it('KeepAlive 非激活路由切换租户时不改写其他页面的 URL query', async () => {
    mocks.load.mockResolvedValue({
      timeline: [
        { source: 'JOB_INSTANCE', eventType: 'STATUS', occurredAt: '2026-12-09T10:00:00Z' },
      ],
    })
    const wrapper = render()
    await flushPromises()
    mocks.replace.mockClear()

    // 模拟用户离开链路诊断页后在其他页面切换租户
    mocks.route.path = '/observability/queries'
    mocks.route.query = { tab: 'executionLogs' }
    mocks.tenant.tenantId = 'tenant-b'
    await flushPromises()

    expect(mocks.replace).not.toHaveBeenCalled()
    expect(wrapper.find('.trace-timeline').exists()).toBe(false)
    wrapper.unmount()
  })

  it('点击时间线来源胶囊会携带 traceId 与 fromTrace 跳转到对应查询页面，且未命中领域收敛到底部', async () => {
    mocks.route.query = { traceId: 'trace-obs-003' }
    mocks.load.mockResolvedValue({
      deadLetters: [
        {
          id: 188,
          sourceType: 'FILE_DISPATCH',
          sourceId: 901,
          replayStatus: 'REPLAYING',
          deadLetterReason: '503 Service Unavailable',
          createdAt: '2026-12-09T15:45:00Z',
        },
      ],
      auditLogs: [
        {
          id: 15749,
          operationType: 'FILE_DISPATCH',
          operatorId: 'dispatch-node-1',
          operationResult: 'SUCCESS',
          createdAt: '2026-12-09T15:49:00Z',
        },
      ],
      timeline: [
        {
          source: 'DEAD_LETTER',
          eventType: 'FILE_DISPATCH',
          referenceId: 188,
          status: 'REPLAYING',
          message: '下游返回 503',
          occurredAt: '2026-12-09T15:45:00Z',
        },
        {
          source: 'FILE_AUDIT',
          eventType: 'FILE_DISPATCH',
          referenceId: 15749,
          status: 'SUCCESS',
          message: '{"channelCode":"ta_oss_export","receiptCode":"R-001"}',
          occurredAt: '2026-12-09T15:49:00Z',
        },
      ],
    })
    const wrapper = render()
    await flushPromises()

    const chips = wrapper.findAll('.trace-source-chip')
    expect(chips).toHaveLength(2)
    await chips[0].trigger('click')
    expect(mocks.push).toHaveBeenCalledWith({
      path: '/observability/queries',
      query: {
        tab: 'deadLetters',
        traceId: 'trace-obs-003',
        deadLetterId: '188',
        fromTrace: 'trace-obs-003',
      },
    })

    await chips[1].trigger('click')
    expect(mocks.push).toHaveBeenLastCalledWith({
      path: '/observability/queries',
      query: {
        tab: 'executionLogs',
        traceId: 'trace-obs-003',
        fromTrace: 'trace-obs-003',
      },
    })

    // 未命中领域收敛在底部提示条，不渲染大量空白折叠行
    expect(wrapper.find('.trace-unmatched').exists()).toBe(true)
    expect(wrapper.findAll('.trace-domain__jump')).toHaveLength(2)
    wrapper.unmount()
  })
})
