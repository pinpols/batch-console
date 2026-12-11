// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import SystemStatusPage from './SystemStatusPage.vue'

const mocks = vi.hoisted(() => ({
  getSystemStatus: vi.fn(),
  push: vi.fn(),
  openable: new Set<string>(['/system/status', '/ops/diagnostic', '/system/settings']),
}))

vi.mock('@/api/system.status', () => ({
  getSystemStatus: mocks.getSystemStatus,
}))
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mocks.push }),
}))
vi.mock('@/composables/useRouteAccess', () => ({
  useRouteAccess: () => ({ canOpenPath: (path: string) => mocks.openable.has(path) }),
}))
vi.mock('@/composables/useTenantReload', () => ({
  useTenantReload: vi.fn(),
}))
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({ hasPermission: () => true }),
}))
vi.mock('@/stores/tenant', () => ({
  useTenantStore: () => ({ tenantId: 'ta' }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, te: () => true }),
}))

describe('SystemStatusPage', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mocks.getSystemStatus.mockReset()
    mocks.push.mockReset()
  })

  it('按控制面、执行器、基础设施分组渲染组件矩阵并在点击刷新时强制刷新', async () => {
    mocks.getSystemStatus.mockResolvedValue({
      overallStatus: 'PARTIAL_OUTAGE',
      checkedAt: '2026-12-11T00:10:00Z',
      cacheTtlSeconds: 10,
      maintenance: {
        enabled: false,
        active: false,
        readOnly: false,
        message: null,
        etaAt: null,
        startsAt: null,
        affectedServices: [],
        version: 1,
        updatedAt: null,
      },
      components: [
        {
          code: 'console-api',
          group: 'CONTROL_PLANE',
          status: 'OPERATIONAL',
          circuitBreakerState: null,
          activeCount: null,
          totalCount: null,
          checkedAt: '2026-12-11T00:10:00Z',
        },
        {
          code: 'orchestrator',
          group: 'CONTROL_PLANE',
          status: 'OUTAGE',
          circuitBreakerState: 'OPEN',
          activeCount: null,
          totalCount: null,
          checkedAt: '2026-12-11T00:10:00Z',
        },
        {
          code: 'workers',
          group: 'WORKERS',
          status: 'OPERATIONAL',
          circuitBreakerState: null,
          activeCount: 4,
          totalCount: 4,
          checkedAt: '2026-12-11T00:10:00Z',
        },
        {
          code: 'database',
          group: 'INFRASTRUCTURE',
          status: 'OPERATIONAL',
          circuitBreakerState: null,
          activeCount: null,
          totalCount: null,
          checkedAt: '2026-12-11T00:10:00Z',
        },
      ],
      recentEvents: [
        {
          id: 'evt-1',
          componentCode: 'orchestrator',
          fromStatus: 'OPERATIONAL',
          toStatus: 'OUTAGE',
          severity: 'danger',
          summary: 'orchestrator: OPERATIONAL -> OUTAGE',
          occurredAt: '2026-12-11T00:10:00Z',
        },
      ],
    })

    const wrapper = mount(SystemStatusPage, {
      global: {
        stubs: {
          PageContainer: { template: '<div><slot /></div>' },
          ElAlert: { template: '<div />' },
          ElSkeleton: { template: '<div />' },
          ElTag: { template: '<span><slot /></span>' },
          ElButton: {
            props: ['loading'],
            emits: ['click'],
            template: '<button type="button" @click="$emit(\'click\')"><slot /></button>',
          },
        },
      },
    })
    await flushPromises()

    expect(wrapper.find('.status-hero').classes()).toContain('is-danger')
    expect(wrapper.findAll('.status-group')).toHaveLength(3)
    expect(wrapper.findAll('.status-row')).toHaveLength(4)
    expect(wrapper.findAll('.status-event')).toHaveLength(1)

    const buttons = wrapper.findAll('button')
    await buttons[buttons.length - 1].trigger('click')
    await flushPromises()
    expect(mocks.getSystemStatus).toHaveBeenLastCalledWith({
      tenantId: 'ta',
      refresh: true,
      silent: true,
    })
  })
})
