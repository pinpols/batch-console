import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Router } from 'vue-router'

vi.mock('@/stores/routeProgress', () => ({
  useRouteProgressStore: () => ({ finish: vi.fn() }),
}))
vi.mock('@/utils/logger', () => ({
  logError: vi.fn(),
}))

import { installRouterErrorHandler } from './errorHandler'

let onErrorHandler: ((error: unknown, to?: { fullPath?: string }) => void) | null = null
let replaceMock: ReturnType<typeof vi.fn>

function setup() {
  const router = {
    onError: (handler: (error: unknown, to?: { fullPath?: string }) => void) => {
      onErrorHandler = handler
    },
  } as unknown as Router
  installRouterErrorHandler(router)
}

beforeEach(() => {
  onErrorHandler = null
  const values = new Map<string, string>()
  replaceMock = vi.fn()
  vi.stubGlobal('window', { location: { replace: replaceMock, href: '/current' } })
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, String(value)),
    removeItem: (key: string) => values.delete(key),
  })
  setup()
})

describe('router errorHandler', () => {
  it.each([
    'Loading chunk 7 failed',
    'Failed to fetch dynamically imported module: /assets/x.js',
    'Failed to load module script: Expected a JavaScript module script',
    'Unable to preload CSS for /assets/lazy.css',
    'Importing a module script failed.',
  ])('reloads the target route once for stale chunk error: %s', (message) => {
    onErrorHandler?.(new Error(message), { fullPath: '/files/list?x=1' })
    expect(replaceMock).toHaveBeenCalledWith('/files/list?x=1')
    onErrorHandler?.(new Error(message), { fullPath: '/files/list?x=1' })
    expect(replaceMock).toHaveBeenCalledTimes(1)
  })

  it('ignores unrelated route errors', () => {
    onErrorHandler?.(new Error('render failed'), { fullPath: '/approvals' })
    expect(replaceMock).not.toHaveBeenCalled()
  })
})
