// @vitest-environment jsdom
import { mount, flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useMaintenancePolling } from './useMaintenancePolling'

const state = vi.hoisted(() => ({
  getStatus: vi.fn(),
  getSystemStatus: vi.fn(),
  setMaintenance: vi.fn(),
  setSystemStatus: vi.fn(),
  setSystemStatusError: vi.fn(),
  isLoggedIn: false,
  isAdmin: false,
  maintenance: {} as Record<string, unknown>,
  tenantId: '',
}))

vi.mock('@/api/system.maintenance', () => ({ getMaintenanceStatus: state.getStatus }))
vi.mock('@/api/system.status', () => ({ getSystemStatus: state.getSystemStatus }))
vi.mock('@/utils/tenantContext', () => ({ readActiveTenantId: () => state.tenantId }))
vi.mock('@/stores/app', () => ({
  useAppStore: () => ({
    get maintenance() {
      return state.maintenance
    },
    setMaintenance: state.setMaintenance,
    setSystemStatus: state.setSystemStatus,
    setSystemStatusError: state.setSystemStatusError,
  }),
}))
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    get isLoggedIn() {
      return state.isLoggedIn
    },
    hasPermission: (perm: string) => perm === 'ROLE_ADMIN' && state.isAdmin,
  }),
}))

function mountPolling() {
  return mount({
    setup() {
      useMaintenancePolling()
      return () => null
    },
  })
}

describe('maintenance polling lifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.isLoggedIn = false
    state.isAdmin = false
    state.maintenance = {}
    state.tenantId = ''
  })

  it.each(['success', 'failure'])(
    'ignores a late %s after the polling owner unmounts',
    async (outcome) => {
      let resolve!: (value: unknown) => void
      let reject!: (error: Error) => void
      state.getStatus.mockReturnValueOnce(
        new Promise((res, rej) => {
          resolve = res
          reject = rej
        }),
      )
      const wrapper = mountPolling()
      wrapper.unmount()
      if (outcome === 'success') resolve({ enabled: true, active: true, version: 2 })
      else reject(new Error('network unavailable'))
      await flushPromises()
      expect(state.setMaintenance).not.toHaveBeenCalled()
    },
  )

  it('polls aggregated system status when logged in and updates app store', async () => {
    state.isLoggedIn = true
    state.isAdmin = true
    state.tenantId = 'ta'
    const snapshot = {
      overallStatus: 'OPERATIONAL',
      checkedAt: '2026-12-11T00:00:00Z',
      cacheTtlSeconds: 10,
      maintenance: {
        enabled: true,
        active: true,
        readOnly: true,
        message: '维护中',
        etaAt: null,
        startsAt: null,
        affectedServices: [],
        version: 4,
        updatedAt: null,
      },
      components: [],
      recentEvents: [],
    }
    state.getSystemStatus.mockResolvedValueOnce(snapshot)

    const wrapper = mountPolling()
    await flushPromises()

    expect(state.getSystemStatus).toHaveBeenCalledWith({ tenantId: 'ta', silent: true })
    expect(state.setSystemStatus).toHaveBeenCalledWith(snapshot)
    expect(state.setMaintenance).toHaveBeenCalledWith(
      expect.objectContaining({
        enabled: true,
        active: true,
        adminBypass: true,
        syncError: null,
        isStale: false,
      }),
    )
    expect(state.getStatus).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('falls back to public maintenance endpoint on 401/403/404 from system status', async () => {
    state.isLoggedIn = true
    state.getSystemStatus.mockRejectedValueOnce({ response: { status: 404 } })
    state.getStatus.mockResolvedValueOnce({ enabled: false, active: false, readOnly: false })

    const wrapper = mountPolling()
    await flushPromises()

    expect(state.getSystemStatus).toHaveBeenCalledTimes(1)
    expect(state.getStatus).toHaveBeenCalledTimes(1)
    expect(state.setMaintenance).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: false, active: false, syncError: null, isStale: false }),
    )
    wrapper.unmount()
  })

  it('records stale sync error and notifies system status error on 500 failure', async () => {
    state.isLoggedIn = true
    state.maintenance = { lastSyncedAt: '2020-01-01T00:00:00Z' }
    state.getSystemStatus.mockRejectedValueOnce(new Error('gateway timeout'))

    const wrapper = mountPolling()
    await flushPromises()

    expect(state.getStatus).not.toHaveBeenCalled()
    expect(state.setMaintenance).toHaveBeenCalledWith({
      syncError: 'gateway timeout',
      isStale: true,
    })
    expect(state.setSystemStatusError).toHaveBeenCalledWith('gateway timeout')
    wrapper.unmount()
  })
})
