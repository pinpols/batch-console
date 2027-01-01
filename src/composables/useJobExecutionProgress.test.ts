import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import type { JobExecutionProgress } from '@/api/jobProgress'
vi.mock('@/api/jobProgress', () => ({ getJobExecutionProgress: vi.fn() }))
vi.mock('@/api/stream', () => ({ createJobExecutionStream: vi.fn() }))
import { getJobExecutionProgress } from '@/api/jobProgress'
import { createJobExecutionStream } from '@/api/stream'
import { useJobExecutionProgress } from './useJobExecutionProgress'
const scopes: ReturnType<typeof effectScope>[] = []
afterEach(() => {
  scopes.splice(0).forEach((s) => s.stop())
  vi.useRealTimers()
  vi.resetAllMocks()
})
const snapshot = (tenantId = 'owned', jobInstanceId = 42): JobExecutionProgress => ({
  tenantId,
  jobInstanceId,
  jobCode: 'job',
  instanceStatus: 'RUNNING',
  generatedAt: '2026-10-25T10:00:00Z',
  stageGraphAvailable: false,
  counts: [],
  stages: [],
})
const flush = async () => {
  for (let i = 0; i < 8; i++) {
    await Promise.resolve()
    await nextTick()
  }
}
describe('useJobExecutionProgress', () => {
  it('consumes full snapshots without live GET polling, ignores late old scope data and closes old streams', async () => {
    vi.useFakeTimers()
    const handlers: Parameters<typeof createJobExecutionStream>[2][] = []
    const close = vi.fn()
    vi.mocked(getJobExecutionProgress).mockImplementation(async (id, tenant) =>
      snapshot(tenant, id),
    )
    vi.mocked(createJobExecutionStream).mockImplementation(async (_id, _tenant, h) => {
      handlers.push(h)
      return { close } as unknown as EventSource
    })
    const tenant = ref('owned'),
      id = ref(42),
      scope = effectScope()
    scopes.push(scope)
    const state = scope.run(() => useJobExecutionProgress(tenant, id))!
    await flush()
    handlers[0].ready()
    handlers[0].snapshot({
      ...snapshot(),
      instanceStatus: 'PAUSED',
      generatedAt: '2026-10-25T10:00:01Z',
    })
    await vi.advanceTimersByTimeAsync(60000)
    expect(getJobExecutionProgress).toHaveBeenCalledTimes(1)
    expect(state.progress.value?.instanceStatus).toBe('PAUSED')
    tenant.value = 'other'
    await flush()
    handlers[0].snapshot({
      ...snapshot(),
      instanceStatus: 'SUCCESS',
      generatedAt: '2026-10-25T10:00:03Z',
    })
    expect(state.progress.value?.tenantId).toBe('other')
    expect(close).toHaveBeenCalled()
  })
})

describe('进度流断连补查', () => {
  function startDisconnected() {
    vi.useFakeTimers()
    vi.mocked(getJobExecutionProgress).mockResolvedValue(snapshot())
    vi.mocked(createJobExecutionStream).mockRejectedValue(new Error('offline'))
    const tenant = ref('owned')
    const scope = effectScope()
    scopes.push(scope)
    const state = scope.run(() => useJobExecutionProgress(tenant, 42))!
    return { state, tenant, scope }
  }

  it('退避封顶后同一轮只读一次，重连订阅挂起时继续定期补查', async () => {
    const { state, scope } = startDisconnected()
    await vi.advanceTimersByTimeAsync(59_999)
    expect(getJobExecutionProgress).toHaveBeenCalledTimes(5)
    expect(createJobExecutionStream).toHaveBeenCalledTimes(5)
    vi.mocked(createJobExecutionStream).mockReturnValueOnce(new Promise(() => {}))
    await vi.advanceTimersByTimeAsync(1)
    expect(getJobExecutionProgress).toHaveBeenCalledTimes(6)
    expect(createJobExecutionStream).toHaveBeenCalledTimes(6)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(getJobExecutionProgress).toHaveBeenCalledTimes(8)
    expect(createJobExecutionStream).toHaveBeenCalledTimes(6)
    await state.refresh()
    expect(getJobExecutionProgress).toHaveBeenCalledTimes(9)
    scope.stop()
    await vi.advanceTimersByTimeAsync(30_000)
    expect(getJobExecutionProgress).toHaveBeenCalledTimes(9)
  })

  it('重连读取慢时保留下一轮补查，晚到的旧读不能覆盖新结果', async () => {
    const { state } = startDisconnected()
    await vi.advanceTimersByTimeAsync(59_999)
    let resolveSlow: (value: JobExecutionProgress) => void
    const slow = new Promise<JobExecutionProgress>((resolve) => {
      resolveSlow = resolve
    })
    vi.mocked(getJobExecutionProgress).mockReturnValueOnce(slow)
    await vi.advanceTimersByTimeAsync(30_001)
    expect(getJobExecutionProgress).toHaveBeenCalledTimes(7)
    expect(createJobExecutionStream).toHaveBeenCalledTimes(5)
    resolveSlow!({ ...snapshot(), instanceStatus: 'PAUSED' })
    await flush()
    expect(state.progress.value?.instanceStatus).toBe('RUNNING')
    expect(createJobExecutionStream).toHaveBeenCalledTimes(6)
  })
})
