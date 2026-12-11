// @vitest-environment jsdom
import { mount, flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useMaintenancePolling } from './useMaintenancePolling'

const state = vi.hoisted(() => ({
  getStatus: vi.fn(),
  getSystemStatus: vi.fn(),
  setMaintenance: vi.fn(),
  setSystemStatus: vi.fn(),
  isLoggedIn: false,
}))
vi.mock('@/api/system.maintenance', () => ({ getMaintenanceStatus: state.getStatus }))
vi.mock('@/api/system.status', () => ({ getSystemStatus: state.getSystemStatus }))
vi.mock('@/stores/app', () => ({
  useAppStore: () => ({
    maintenance: {},
    setMaintenance: state.setMaintenance,
    setSystemStatus: state.setSystemStatus,
  }),
}))
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({ isLoggedIn: state.isLoggedIn, hasPermission: () => false }),
}))

function mountPollingOwner() {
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
      const wrapper = mountPollingOwner()
      wrapper.unmount()
      if (outcome === 'success') resolve({ enabled: true, active: true, version: 2 })
      else reject(new Error('network unavailable'))
      await flushPromises()
      expect(state.setMaintenance).not.toHaveBeenCalled()
    },
  )

  it('登录后同步聚合状态，避免重复查询公开维护端点', async () => {
    state.isLoggedIn = true
    const snapshot = {
      overallStatus: 'DEGRADED',
      maintenance: { enabled: true, active: false, version: 3 },
    }
    state.getSystemStatus.mockResolvedValueOnce(snapshot)
    const wrapper = mountPollingOwner()
    try {
      await flushPromises()
      expect(state.getSystemStatus).toHaveBeenCalledWith(expect.objectContaining({ silent: true }))
      expect(state.setSystemStatus).toHaveBeenCalledWith(snapshot)
      expect(state.setMaintenance).toHaveBeenCalledWith(
        expect.objectContaining({ ...snapshot.maintenance, adminBypass: false, syncError: null }),
      )
      expect(state.getStatus).not.toHaveBeenCalled()
    } finally {
      wrapper.unmount()
    }
  })

  it('旧后端缺少聚合接口时回退到公开维护端点', async () => {
    state.isLoggedIn = true
    state.getSystemStatus.mockRejectedValueOnce({ response: { status: 404 } })
    const publicStatus = { enabled: true, active: true, version: 4 }
    state.getStatus.mockResolvedValueOnce(publicStatus)
    const wrapper = mountPollingOwner()
    try {
      await flushPromises()
      expect(state.setSystemStatus).not.toHaveBeenCalled()
      expect(state.setMaintenance).toHaveBeenCalledWith(
        expect.objectContaining({ ...publicStatus, adminBypass: false, syncError: null }),
      )
    } finally {
      wrapper.unmount()
    }
  })
})
