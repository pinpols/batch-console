import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({ hasPermission: () => true }),
}))
vi.mock('@/api/stream', () => ({
  createSseStream: (...args: unknown[]) => createSseStreamMock(...args),
}))
vi.mock('element-plus', () => ({
  ElMessage: { warning: vi.fn() },
}))

import { STORAGE_KEYS } from '@/constants/storageKeys'
import { stubLocalStorage } from '@/test-utils/localStorage'
import { clearLogs, getLogs } from '@/utils/logger'
import { resetTaskPerformanceForTests } from '@/utils/taskPerformance'
import { useSseAutoReload } from './useSseAutoReload'

const createSseStreamMock = vi.fn()
const storage = stubLocalStorage()

interface FakeStream {
  closed: boolean
  close: () => void
}

function makeFakeStream(): FakeStream {
  return {
    closed: false,
    close() {
      this.closed = true
    },
  }
}

async function flushMicrotasks(n = 5) {
  for (let index = 0; index < n; index += 1) {
    await Promise.resolve()
    await nextTick()
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  storage.clear()
  storage.set(STORAGE_KEYS.telemetry, 'on')
  vi.stubGlobal('location', { pathname: '/monitor/job-instances' })
  clearLogs()
  resetTaskPerformanceForTests()
  createSseStreamMock.mockReset()
})

afterEach(() => {
  vi.useRealTimers()
  resetTaskPerformanceForTests()
})

describe('useSseAutoReload task performance integration', () => {
  it('records disconnect-resync from first error through reconnect and catch-up', async () => {
    const errors: Array<() => void> = []
    const opens: Array<() => void> = []
    createSseStreamMock.mockImplementation(
      async (_domain: unknown, _onMessage: () => void, error: () => void, open: () => void) => {
        errors.push(error)
        opens.push(open)
        return makeFakeStream()
      },
    )
    const scope = effectScope()
    scope.run(() =>
      useSseAutoReload({
        domain: 'alerts',
        reload: vi.fn(),
        maxRetries: 5,
        onFallback: null,
      }),
    )
    await flushMicrotasks()
    opens.at(-1)?.()
    errors[0]?.()
    await vi.advanceTimersByTimeAsync(1_000)
    await flushMicrotasks()
    opens.at(-1)?.()
    await flushMicrotasks()

    const entries = getLogs().filter((entry) => entry.name.startsWith('task-perf:'))
    expect(entries).toHaveLength(1)
    expect(entries[0].name).toBe('task-perf:troubleshoot:disconnect-resync')
    expect(entries[0].props).toMatchObject({
      task: 'troubleshoot',
      phase: 'disconnect-resync',
      outcome: 'success',
      route: '/monitor/job-instances',
    })
    scope.stop()
  })

  it('cancels a pending disconnect metric when tenant scope changes', async () => {
    const errors: Array<() => void> = []
    const opens: Array<() => void> = []
    createSseStreamMock.mockImplementation(
      async (_domain: unknown, _onMessage: () => void, error: () => void, open: () => void) => {
        errors.push(error)
        opens.push(open)
        return makeFakeStream()
      },
    )
    const tenant = ref('ta')
    const scope = effectScope()
    scope.run(() =>
      useSseAutoReload({
        domain: 'alerts',
        reload: vi.fn(),
        scope: () => tenant.value,
        maxRetries: 5,
        onFallback: null,
      }),
    )
    await flushMicrotasks()
    errors[0]?.()
    tenant.value = 'tb'
    await flushMicrotasks()
    expect(getLogs().filter((entry) => entry.name.startsWith('task-perf:'))).toHaveLength(0)

    errors[1]?.()
    await vi.advanceTimersByTimeAsync(1_000)
    await flushMicrotasks()
    opens.at(-1)?.()
    await flushMicrotasks()
    const entries = getLogs().filter((entry) => entry.name.startsWith('task-perf:'))
    expect(entries).toHaveLength(1)
    expect(entries[0].props?.outcome).toBe('success')
    scope.stop()
  })
})
