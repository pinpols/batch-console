import { describe, expect, it, vi } from 'vitest'
import { createPinia } from 'pinia'
import {
  isAppWritesFrozen,
  notifyAppDegradationSource,
  notifyAppMaintenance,
  registerAppRuntimeBridge,
} from './appRuntimeBridge'

describe('appRuntimeBridge', () => {
  it('forwards writesFrozen, maintenance, and degradation calls to registered bridge', () => {
    const isWritesFrozen = vi.fn().mockReturnValue(true)
    const setMaintenance = vi.fn()
    const addDegradationSource = vi.fn()
    registerAppRuntimeBridge({ isWritesFrozen, setMaintenance, addDegradationSource })

    const pinia = createPinia()
    expect(isAppWritesFrozen(pinia)).toBe(true)
    expect(isWritesFrozen).toHaveBeenCalledWith(pinia)

    const notice = { enabled: true, active: true, readOnly: true }
    notifyAppMaintenance(notice)
    expect(setMaintenance).toHaveBeenCalledWith(notice)

    notifyAppDegradationSource('trigger')
    expect(addDegradationSource).toHaveBeenCalledWith('trigger')
  })
})
