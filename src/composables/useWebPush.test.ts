// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getVapidPublicKey: vi.fn(),
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  readActiveTenantId: vi.fn(),
  currentAuthSession: vi.fn(),
  requestPermission: vi.fn(),
}))

vi.mock('@/api/push', () => ({
  pushApi: {
    getVapidPublicKey: mocks.getVapidPublicKey,
    subscribe: mocks.subscribe,
    unsubscribe: mocks.unsubscribe,
  },
}))
vi.mock('@/utils/tenantContext', () => ({ readActiveTenantId: mocks.readActiveTenantId }))
vi.mock('@/api/authSession', () => ({ currentAuthSession: mocks.currentAuthSession }))

import {
  isPushSupported,
  isPushSubscribed,
  requestPushPermission,
  unsubscribePush,
} from './useWebPush'

const VAPID_KEY = btoa('vapid-key-for-tests-vapid-key-for-tests')
  .replace(/\+/g, '-')
  .replace(/\//g, '_')
  .replace(/=+$/, '')

function setNavigatorValue(key: string, value: unknown) {
  Object.defineProperty(navigator, key, { value, configurable: true })
}

function installPushEnv(
  options: {
    permission?: NotificationPermission
    registration?: {
      active: object | null
      pushManager: { getSubscription: () => Promise<unknown>; subscribe: () => Promise<unknown> }
    } | null
  } = {},
) {
  vi.stubGlobal('PushManager', class {})
  vi.stubGlobal('Notification', {
    permission: options.permission ?? 'default',
    requestPermission: mocks.requestPermission,
  })
  const getRegistration = vi.fn().mockResolvedValue(options.registration ?? null)
  setNavigatorValue('serviceWorker', { getRegistration })
  return { getRegistration }
}

function subscription(endpoint = 'https://push.example/ep-1') {
  return { endpoint, toJSON: () => ({ endpoint }) }
}

beforeEach(() => {
  mocks.getVapidPublicKey.mockReset().mockResolvedValue({ publicKey: VAPID_KEY })
  mocks.subscribe.mockReset().mockResolvedValue(undefined)
  mocks.unsubscribe.mockReset().mockResolvedValue(undefined)
  mocks.readActiveTenantId.mockReset().mockReturnValue('tenant-a')
  mocks.currentAuthSession.mockReset().mockReturnValue('session-1')
  mocks.requestPermission.mockReset().mockResolvedValue('granted')
})

afterEach(() => {
  vi.unstubAllGlobals()
  delete (navigator as unknown as Record<string, unknown>).serviceWorker
  delete (navigator as unknown as Record<string, unknown>).userAgent
  delete (navigator as unknown as Record<string, unknown>).platform
  delete (navigator as unknown as Record<string, unknown>).maxTouchPoints
})

describe('useWebPush', () => {
  it('reports unsupported when the browser lacks push capabilities', async () => {
    setNavigatorValue('serviceWorker', undefined)
    expect(isPushSupported()).toBe(false)
    await expect(requestPushPermission()).resolves.toBe('unsupported')
    await expect(unsubscribePush()).resolves.toBeUndefined()
    await expect(isPushSubscribed()).resolves.toBe(false)
  })

  it('requires the iOS app to run from the home screen', async () => {
    installPushEnv()
    setNavigatorValue('userAgent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')
    setNavigatorValue('platform', 'iPhone')
    setNavigatorValue('maxTouchPoints', 5)
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false }))

    await expect(requestPushPermission()).resolves.toBe('not-standalone')
    expect(mocks.requestPermission).not.toHaveBeenCalled()
  })

  it('rejects when the active tenant is missing', async () => {
    installPushEnv()
    mocks.readActiveTenantId.mockReturnValue(null)

    await expect(requestPushPermission()).rejects.toThrow('Missing tenant')
  })

  it('returns the native permission when it is not granted', async () => {
    installPushEnv()
    mocks.requestPermission.mockResolvedValue('default')

    await expect(requestPushPermission()).resolves.toBe('default')
    expect(mocks.subscribe).not.toHaveBeenCalled()
  })

  it('reports no-worker when no active service worker is registered', async () => {
    installPushEnv()
    mocks.requestPermission.mockResolvedValue('granted')
    setNavigatorValue('serviceWorker', { getRegistration: vi.fn().mockResolvedValue(null) })

    await expect(requestPushPermission()).resolves.toBe('no-worker')
  })

  it('fails when the VAPID public key is missing', async () => {
    installPushEnv()
    setNavigatorValue('serviceWorker', {
      getRegistration: vi.fn().mockResolvedValue({
        active: {},
        pushManager: { getSubscription: vi.fn().mockResolvedValue(null), subscribe: vi.fn() },
      }),
    })
    mocks.getVapidPublicKey.mockResolvedValue({ publicKey: '' })

    await expect(requestPushPermission()).rejects.toThrow('VAPID key missing')
  })

  it('reuses an existing subscription and reports it to the backend', async () => {
    installPushEnv()
    const existing = subscription()
    setNavigatorValue('serviceWorker', {
      getRegistration: vi.fn().mockResolvedValue({
        active: {},
        pushManager: {
          getSubscription: vi.fn().mockResolvedValue(existing),
          subscribe: vi.fn(),
        },
      }),
    })

    await expect(requestPushPermission()).resolves.toBe('granted')
    expect(mocks.subscribe).toHaveBeenCalledWith('tenant-a', { endpoint: existing.endpoint })
  })

  it('creates a new subscription when none exists', async () => {
    installPushEnv()
    const created = subscription('https://push.example/new')
    const subscribe = vi.fn().mockResolvedValue(created)
    setNavigatorValue('serviceWorker', {
      getRegistration: vi.fn().mockResolvedValue({
        active: {},
        pushManager: { getSubscription: vi.fn().mockResolvedValue(null), subscribe },
      }),
    })

    await expect(requestPushPermission()).resolves.toBe('granted')
    expect(subscribe).toHaveBeenCalledWith(
      expect.objectContaining({ userVisibleOnly: true, applicationServerKey: expect.anything() }),
    )
    expect(mocks.subscribe).toHaveBeenCalledWith('tenant-a', { endpoint: created.endpoint })
  })

  it('rejects when the tenant or auth session changes mid-request', async () => {
    installPushEnv()
    setNavigatorValue('serviceWorker', {
      getRegistration: vi.fn().mockResolvedValue({
        active: {},
        pushManager: {
          getSubscription: vi.fn().mockResolvedValue(subscription()),
          subscribe: vi.fn(),
        },
      }),
    })
    mocks.currentAuthSession.mockReturnValueOnce('session-1').mockReturnValueOnce('session-2')

    await expect(requestPushPermission()).rejects.toThrow('Notification context changed')
    expect(mocks.subscribe).not.toHaveBeenCalled()
  })

  it('skips unsubscribe when no service worker or subscription exists', async () => {
    installPushEnv({
      registration: {
        active: {},
        pushManager: { getSubscription: vi.fn().mockResolvedValue(null), subscribe: vi.fn() },
      },
    })

    await expect(unsubscribePush()).resolves.toBeUndefined()
    expect(mocks.unsubscribe).not.toHaveBeenCalled()

    setNavigatorValue('serviceWorker', { getRegistration: vi.fn().mockResolvedValue(null) })
    await expect(unsubscribePush()).resolves.toBeUndefined()
  })

  it('removes only the current tenant binding on unsubscribe', async () => {
    installPushEnv({
      registration: {
        active: {},
        pushManager: {
          getSubscription: vi.fn().mockResolvedValue(subscription('https://push.example/ep-2')),
          subscribe: vi.fn(),
        },
      },
    })

    await unsubscribePush()

    expect(mocks.unsubscribe).toHaveBeenCalledWith('tenant-a', 'https://push.example/ep-2')
  })

  it('rejects unsubscribe when the context changes', async () => {
    installPushEnv({
      registration: {
        active: {},
        pushManager: {
          getSubscription: vi.fn().mockResolvedValue(subscription()),
          subscribe: vi.fn(),
        },
      },
    })
    mocks.currentAuthSession.mockReturnValueOnce('session-1').mockReturnValueOnce('session-2')

    await expect(unsubscribePush()).rejects.toThrow('Notification context changed')
    expect(mocks.unsubscribe).not.toHaveBeenCalled()
  })

  it('detects the current subscription state', async () => {
    installPushEnv({
      registration: {
        active: {},
        pushManager: {
          getSubscription: vi.fn().mockResolvedValue(subscription()),
          subscribe: vi.fn(),
        },
      },
    })
    await expect(isPushSubscribed()).resolves.toBe(true)

    setNavigatorValue('serviceWorker', {
      getRegistration: vi.fn().mockResolvedValue({
        active: {},
        pushManager: { getSubscription: vi.fn().mockResolvedValue(null), subscribe: vi.fn() },
      }),
    })
    await expect(isPushSubscribed()).resolves.toBe(false)
  })
})
