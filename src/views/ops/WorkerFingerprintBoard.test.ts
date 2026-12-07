// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import WorkerFingerprintBoard from './WorkerFingerprintBoard.vue'

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  summary: vi.fn(),
}))

vi.mock('@/api/workerFingerprint', () => ({
  listWorkerFingerprints: mocks.list,
  getWorkerFingerprintSummary: mocks.summary,
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => ({ tenantId: 'tenant-a' }) }))
vi.mock('@/composables/useTenantReload', () => ({ useTenantReload: (load: () => void) => load() }))
vi.mock('@/composables/useAutoRefresh', () => ({ useAutoRefresh: vi.fn() }))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))

const slot = { template: '<div><slot name="header" /><slot /></div>' }

function mountBoard() {
  return mount(WorkerFingerprintBoard, {
    global: {
      stubs: {
        PageContainer: slot,
        PageHeader: slot,
        SectionCard: slot,
        HelpLabel: slot,
        EmptyState: true,
        CopyableText: true,
        MetricCard: {
          props: ['label', 'value', 'clickable', 'active'],
          emits: ['click'],
          template:
            '<button type="button" class="test-metric" :data-label="label" @click="$emit(\'click\')">{{ value }}</button>',
        },
        ProTable: {
          props: ['data', 'total'],
          template:
            '<div class="test-table" :data-total="total">{{ data.map((r) => r.workerCode).join(",") }}</div>',
        },
        ElSwitch: true,
        ElButton: { template: '<button type="button" @click="$emit(\'click\')"><slot /></button>' },
        ElTag: { template: '<span class="test-tag"><slot /></span>' },
        ElProgress: true,
        ElTableColumn: true,
        ElAlert: true,
      },
    },
  })
}

describe('WorkerFingerprintBoard 异常指纹定位', () => {
  beforeEach(() => {
    mocks.list.mockReset().mockResolvedValue([
      {
        workerCode: 'w-main-1',
        status: 'ONLINE',
        buildId: '2.1.0',
        sdkVersion: '1.5.0',
        processId: '101',
        heartbeatAt: '2026-12-07T00:00:00Z',
      },
      {
        workerCode: 'w-main-2',
        status: 'ONLINE',
        buildId: '2.1.0',
        sdkVersion: '1.5.0',
        processId: '102',
        heartbeatAt: '2026-12-07T00:00:00Z',
      },
      {
        workerCode: 'w-drift-1',
        status: 'ONLINE',
        buildId: '2.0.9',
        sdkVersion: '1.4.0',
        processId: '103',
        heartbeatAt: '2026-12-07T00:00:00Z',
      },
    ])
    mocks.summary.mockReset().mockResolvedValue([
      { buildId: '2.1.0', sdkVersion: '1.5.0', count: 2 },
      { buildId: '2.0.9', sdkVersion: '1.4.0', count: 1 },
    ])
  })

  it('点击漂移版本卡片筛选对应 Worker 实例，再次点击取消筛选', async () => {
    const wrapper = mountBoard()
    await flushPromises()

    expect(wrapper.find('.test-table').text()).toBe('w-main-1,w-main-2,w-drift-1')
    const cards = wrapper.findAll('button.wfb__card')
    expect(cards).toHaveLength(2)

    await cards[1].trigger('click')
    expect(cards[1].attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('.test-table').text()).toBe('w-drift-1')

    await cards[1].trigger('click')
    expect(cards[1].attributes('aria-pressed')).toBe('false')
    expect(wrapper.find('.test-table').text()).toBe('w-main-1,w-main-2,w-drift-1')
    wrapper.unmount()
  })

  it('点击版本漂移指标卡一键定位全部漂移活跃实例', async () => {
    const wrapper = mountBoard()
    await flushPromises()

    const driftedMetric = wrapper.find(
      'button.test-metric[data-label="workerFingerprintBoard.metricDrifted"]',
    )
    await driftedMetric.trigger('click')
    expect(wrapper.find('.test-table').text()).toBe('w-drift-1')
    wrapper.unmount()
  })
})
