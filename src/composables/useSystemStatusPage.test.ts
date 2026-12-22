// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({
    t: (key: string) => key,
    te: (key: string) =>
      [
        'systemStatus.components.console-api.name',
        'systemStatus.components.console-api.desc',
        'degradation.sourceTrigger',
      ].includes(key),
  }),
}))

import {
  resolveSystemStatusRecoveryTarget,
  useSystemStatusOfflinePolling,
  useSystemStatusPresentation,
  useSystemStatusSessionRecovery,
} from './useSystemStatusPage'
import { useAppStore } from '@/stores/app'

describe('resolveSystemStatusRecoveryTarget', () => {
  it('桌面保留合法回跳路径，移动端仅允许 /m/ 目标否则回移动首页', () => {
    expect(resolveSystemStatusRecoveryTarget('/ops/summary?tab=daily', false)).toBe(
      '/ops/summary?tab=daily',
    )
    expect(resolveSystemStatusRecoveryTarget('/m/jobs?tab=all', true)).toBe('/m/jobs?tab=all')
    expect(resolveSystemStatusRecoveryTarget('/ops/summary', true)).toBe('/m/ops/summary')
    expect(resolveSystemStatusRecoveryTarget('//evil.test', false)).toBe('/')
  })
})

describe('useSystemStatusOfflinePolling', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('重复启动不叠加计时器，加载中跳过，停止后可重新启动', () => {
    const loading = ref(false)
    const loadStatus = vi.fn().mockResolvedValue(undefined)
    const { ensureOfflinePolling, stopOfflinePolling } = useSystemStatusOfflinePolling({
      loading,
      loadStatus,
    })
    ensureOfflinePolling()
    ensureOfflinePolling()
    vi.advanceTimersByTime(5000)
    expect(loadStatus).toHaveBeenCalledTimes(1)
    expect(loadStatus).toHaveBeenCalledWith(false)

    loading.value = true
    vi.advanceTimersByTime(5000)
    expect(loadStatus).toHaveBeenCalledTimes(1)

    loading.value = false
    stopOfflinePolling()
    stopOfflinePolling()
    vi.advanceTimersByTime(5000)
    expect(loadStatus).toHaveBeenCalledTimes(1)

    ensureOfflinePolling()
    vi.advanceTimersByTime(5000)
    expect(loadStatus).toHaveBeenCalledTimes(2)
    stopOfflinePolling()
  })
})

describe('useSystemStatusSessionRecovery', () => {
  function setup(options: {
    hasRecoveryRedirect?: boolean
    recoveryTarget?: string
    profileLoaded?: boolean
    fetchMe?: () => Promise<unknown>
    logout?: () => Promise<unknown>
  }) {
    const order: string[] = []
    const auth = {
      profileLoaded: options.profileLoaded ?? false,
      fetchMe: options.fetchMe,
      logout: async () => {
        order.push('logout')
        return options.logout?.()
      },
    }
    const router = {
      replace: vi.fn(async (to: unknown) => {
        order.push(`replace:${JSON.stringify(to)}`)
      }),
    }
    const stopOfflinePolling = vi.fn(() => {
      order.push('stop')
    })
    const recovery = useSystemStatusSessionRecovery({
      auth,
      router,
      hasRecoveryRedirect: ref(options.hasRecoveryRedirect ?? true),
      recoveryTarget: ref(options.recoveryTarget ?? '/ops/summary'),
      stopOfflinePolling,
    })
    return { auth, router, stopOfflinePolling, recovery, order }
  }

  it('恢复期间页面失活，迟到的 401 不再登出或跳转', async () => {
    let active = true
    const fetchMe = vi.fn().mockRejectedValue({ response: { status: 401 } })
    const { recovery, order } = setup({ fetchMe })
    const pending = recovery.tryRecoverSessionAndReturn(() => active)
    active = false
    await pending
    expect(fetchMe).toHaveBeenCalledTimes(1)
    expect(order).toEqual([])
  })

  it('登出期间请求失效，不再覆盖新页面的路由', async () => {
    let current = true
    const { recovery, order } = setup({})
    const pending = recovery.goToLogin(() => current)
    current = false
    await pending
    expect(order).toEqual(['stop', 'logout'])
  })

  it('无恢复目标时直接返回', async () => {
    const { recovery, router, stopOfflinePolling } = setup({ hasRecoveryRedirect: false })
    await recovery.tryRecoverSessionAndReturn()
    expect(router.replace).not.toHaveBeenCalled()
    expect(stopOfflinePolling).not.toHaveBeenCalled()
  })

  it('fetchMe 返回 401 时先停止轮询再登出并携带原目标回登录页', async () => {
    const fetchMe = vi.fn().mockRejectedValue({ response: { status: 401 } })
    const { recovery, router, order, auth } = setup({ fetchMe, recoveryTarget: '/m/jobs' })
    await recovery.tryRecoverSessionAndReturn()
    expect(auth.profileLoaded).toBe(false)
    expect(order).toEqual([
      'stop',
      'logout',
      'replace:{"name":"login","query":{"redirect":"/m/jobs"}}',
    ])
    expect(router.replace).toHaveBeenCalledWith({
      name: 'login',
      query: { redirect: '/m/jobs' },
    })
  })

  it('fetchMe 非 401 失败不登出也不跳转，恢复成功后按目标返回且不登出', async () => {
    const fetchMe = vi.fn().mockRejectedValue({ response: { status: 503 } })
    const failed = setup({ fetchMe })
    await failed.recovery.tryRecoverSessionAndReturn()
    expect(failed.router.replace).not.toHaveBeenCalled()
    expect(failed.order).toEqual([])

    const okFetch = vi.fn(async () => {
      ok.auth.profileLoaded = true
    })
    const ok = setup({ fetchMe: okFetch })
    await ok.recovery.tryRecoverSessionAndReturn()
    expect(ok.order).toEqual(['stop', 'replace:"/ops/summary"'])
  })

  it('已登录且无需拉取资料时直接返回恢复目标', async () => {
    const { recovery, router, order } = setup({
      profileLoaded: true,
      recoveryTarget: '/system/users',
    })
    await recovery.tryRecoverSessionAndReturn()
    expect(order).toEqual(['stop', 'replace:"/system/users"'])
    expect(router.replace).toHaveBeenCalledWith('/system/users')
  })
})

describe('useSystemStatusPresentation', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('按控制面、执行器、基础设施分组并保持展示映射', () => {
    const app = useAppStore()
    app.setSystemStatus({
      overallStatus: 'PARTIAL_OUTAGE',
      checkedAt: '2026-12-11T00:10:00Z',
      cacheTtlSeconds: 10,
      maintenance: {
        enabled: true,
        active: true,
        readOnly: true,
        message: null,
        etaAt: null,
        startsAt: null,
        affectedServices: [],
        version: 1,
        updatedAt: null,
      },
      components: [
        {
          code: 'database',
          group: 'INFRASTRUCTURE',
          status: 'OPERATIONAL',
          circuitBreakerState: null,
          activeCount: null,
          totalCount: null,
          checkedAt: '2026-12-11T00:10:00Z',
        },
        {
          code: 'console-api',
          group: 'CONTROL_PLANE',
          status: 'OUTAGE',
          circuitBreakerState: null,
          activeCount: null,
          totalCount: null,
          checkedAt: '2026-12-11T00:10:00Z',
        },
        {
          code: 'workers',
          group: 'WORKERS',
          status: 'DEGRADED',
          circuitBreakerState: null,
          activeCount: 1,
          totalCount: 2,
          checkedAt: '2026-12-11T00:10:00Z',
        },
      ],
      recentEvents: [],
    })
    app.setMaintenance({ enabled: true, active: true, readOnly: true, version: 1 })
    app.addDegradationSource('trigger')
    const presentation = useSystemStatusPresentation()
    expect(presentation.components.value).toHaveLength(3)
    expect(presentation.groupedComponents.value.map((group) => group.key)).toEqual([
      'CONTROL_PLANE',
      'WORKERS',
      'INFRASTRUCTURE',
    ])
    expect(presentation.healthyCount.value).toBe(1)
    expect(presentation.impactedCount.value).toBe(2)
    expect(presentation.componentName('console-api')).toBe(
      'systemStatus.components.console-api.name',
    )
    expect(presentation.componentName('custom-service')).toBe('custom-service')
    expect(presentation.componentDesc('console-api')).toBe(
      'systemStatus.components.console-api.desc',
    )
    expect(presentation.componentTone('OUTAGE')).toBe('danger')
    expect(presentation.componentTone('UNKNOWN')).toBe('muted')
    expect(presentation.localizeEventState('SCHEDULED')).toBe('systemStatus.maintenanceScheduled')
    expect(presentation.localizeEventState('OUTAGE')).toBe('OUTAGE')
    expect(presentation.maintenanceModeLabel.value).toBe('systemStatus.maintenanceReadOnly')
    expect(presentation.passiveDegradedNames.value).toEqual(['degradation.sourceTrigger'])
  })
})
