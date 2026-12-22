import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('element-plus', () => ({
  ElMessage: vi.fn(),
}))

import { useTenantStore } from '@/stores/tenant'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import { stubLocalStorage } from '@/test-utils/localStorage'
import { clearLogs, getLogs } from '@/utils/logger'
import {
  beginRouteTaskPerformance,
  completeListTaskPhase,
  resetTaskPerformanceForTests,
} from '@/utils/taskPerformance'
import { useLatestListLoad } from './useLatestListLoad'
import { useListFilterFeedback } from './useListFilterFeedback'

const storage = stubLocalStorage()

function runInScope<T>(fn: () => T): { result: T; stop: () => void } {
  const scope = effectScope()
  const result = scope.run(fn)
  if (result === undefined) throw new Error('effect scope did not run')
  return { result, stop: () => scope.stop() }
}

function taskPerformanceNames(): string[] {
  return getLogs()
    .filter((entry) => entry.name.startsWith('task-perf:'))
    .map((entry) => entry.name)
}

beforeEach(() => {
  storage.clear()
  storage.set(STORAGE_KEYS.telemetry, 'on')
  vi.stubGlobal('location', { pathname: '/approvals' })
  clearLogs()
  resetTaskPerformanceForTests()
  setActivePinia(createPinia())
})

afterEach(() => {
  resetTaskPerformanceForTests()
})

describe('taskPerformance composable integration', () => {
  it('completes the route first-data phase on latest list success and failure without blocking', async () => {
    const tenant = useTenantStore()
    tenant.setTenantId('tenant-a')
    const { result, stop } = runInScope(() => useLatestListLoad())

    beginRouteTaskPerformance('/approvals')
    await result.load(async () => 'ok', () => undefined)
    expect(taskPerformanceNames()).toContain('task-perf:approval:first-data')

    clearLogs()
    resetTaskPerformanceForTests()
    beginRouteTaskPerformance('/approvals')
    await expect(
      result.load(
        () => Promise.reject(new Error('boom')),
        () => undefined,
        { rethrow: false },
      ),
    ).resolves.toBe(false)
    const failure = getLogs().find((entry) => entry.name === 'task-perf:approval:first-data')
    expect(failure?.props?.outcome).toBe('failure')
    expect(result.error.value).toBeInstanceOf(Error)
    stop()
  })

  it('allows auxiliary latest-list loaders to suppress task phase attribution', async () => {
    const tenant = useTenantStore()
    tenant.setTenantId('tenant-a')
    const { result, stop } = runInScope(() =>
      useLatestListLoad({ reportTaskPerformance: false }),
    )
    beginRouteTaskPerformance('/approvals')
    await result.load(async () => 'summary', () => undefined)
    expect(taskPerformanceNames()).toEqual([])
    stop()
  })

  it('does not attribute an old list response to a newly navigated task route', async () => {
    const tenant = useTenantStore()
    tenant.setTenantId('tenant-a')
    const { result, stop } = runInScope(() => useLatestListLoad())
    let release: ((value: string) => void) | null = null
    const pending = new Promise<string>((resolve) => {
      release = resolve
    })
    beginRouteTaskPerformance('/approvals')
    const running = result.load(() => pending, () => undefined)
    vi.stubGlobal('location', { pathname: '/files/list' })
    beginRouteTaskPerformance('/files/list')
    release!('old approval data')
    await expect(running).resolves.toBe(true)
    expect(taskPerformanceNames()).toEqual([])
    stop()
  })

  it('attributes search completion to search-result before first-data', async () => {
    vi.stubGlobal('location', { pathname: '/files/list' })
    beginRouteTaskPerformance('/files/list')
    const remote = ref(false)
    const { result, stop } = runInScope(() => useListFilterFeedback(remote))

    await result.runSearch(async () => {
      completeListTaskPhase('success')
    })

    expect(taskPerformanceNames()).toContain('task-perf:file-arrival:search-result')
    expect(taskPerformanceNames()).not.toContain('task-perf:file-arrival:first-data')
    stop()
  })
})
