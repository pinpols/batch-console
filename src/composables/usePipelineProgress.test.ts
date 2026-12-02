import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, ref, type EffectScope } from 'vue'
vi.mock('@/api/filePipelineQuery', () => ({ queryPipelineProgress: vi.fn() }))
import { queryPipelineProgress, type PipelineProgressResponse } from '@/api/filePipelineQuery'
import { usePipelineProgress } from './usePipelineProgress'

let scope: EffectScope
const tenant = ref('ta')
let progress: ReturnType<typeof usePipelineProgress>
const sample = (id = 1, rows = 10): PipelineProgressResponse => ({
  pipelineInstanceId: id,
  steps: [
    {
      stepId: id * 10,
      pipelineInstanceId: id,
      stageCode: 'LOAD',
      rowsProcessed: rows,
      totalRowsHint: null,
    },
  ],
})

beforeEach(() => {
  vi.mocked(queryPipelineProgress).mockReset()
  tenant.value = 'ta'
  scope = effectScope()
  progress = scope.run(() => usePipelineProgress(() => tenant.value))!
})
afterEach(() => {
  scope.stop()
  vi.restoreAllMocks()
})

describe('usePipelineProgress', () => {
  it('estimates ETA only with sufficient history and clears it after a failure', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(0)
    const response = sample()
    const step = response.steps![0]
    step.totalRowsHint = 100
    step.lastHeartbeatAt = 0
    vi.mocked(queryPipelineProgress).mockResolvedValue(response)
    await progress.refresh([1])
    expect(progress.estimateMinutes(step)).toBeNull()
    now.mockReturnValue(60_000)
    step.rowsProcessed = 40
    step.lastHeartbeatAt = 60_000
    await progress.refresh([1])
    expect(progress.estimateMinutes(step)).toBe(2)
    expect(progress.estimateMinutes({ ...step, rowsProcessed: null })).toBeNull()
    expect(progress.estimateMinutes({ ...step, totalRowsHint: null })).toBeNull()
    expect(progress.estimateMinutes({ ...step, rowsProcessed: 100 })).toBeNull()
    vi.mocked(queryPipelineProgress).mockRejectedValue(new Error('offline'))
    await progress.refresh([1])
    expect(progress.estimateMinutes(step)).toBeNull()
    vi.mocked(queryPipelineProgress).mockResolvedValue(response)
    now.mockReturnValue(90_000)
    await progress.refresh([1])
    expect(progress.estimateMinutes(step)).toBeNull()
  })

  it('ignores other pipelines updating repeatedly with the same heartbeat', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(0)
    const response = sample()
    const step = response.steps![0]
    step.totalRowsHint = 100
    step.lastHeartbeatAt = 0
    progress.acceptSnapshot([response], 0)
    for (let time = 2_000; time < 60_000; time += 2_000) {
      now.mockReturnValue(time)
      progress.acceptSnapshot([response, sample(2, time)], time)
    }
    now.mockReturnValue(60_000)
    step.lastHeartbeatAt = 60_000
    step.rowsProcessed = 40
    progress.acceptSnapshot([response], 60_000)
    expect(progress.estimateMinutes(step)).toBe(2)
  })

  it('keeps ETA history when browser clock is ahead of server heartbeat timestamps', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(600_000)
    const response = sample()
    const step = response.steps![0]
    step.totalRowsHint = 100
    step.lastHeartbeatAt = 10_000
    progress.acceptSnapshot([response], 600_000)
    now.mockReturnValue(660_000)
    step.rowsProcessed = 40
    step.lastHeartbeatAt = 70_000
    progress.acceptSnapshot([response], 660_000)
    expect(progress.estimateMinutes(step)).toBe(2)
  })

  it('deduplicates pipelines and preserves unknown totals without fabricating values', async () => {
    vi.mocked(queryPipelineProgress).mockResolvedValue(sample())
    expect(await progress.refresh([1, 1])).toBe(true)
    expect(queryPipelineProgress).toHaveBeenCalledTimes(1)
    expect(progress.byStepId.value.get(10)?.totalRowsHint).toBeNull()
    expect(progress.lastSucceededAt.value).not.toBeNull()
  })

  it('retains the previous sample and success time on failure, then recovers', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(100)
    vi.mocked(queryPipelineProgress).mockResolvedValue(sample())
    await progress.refresh([1])
    now.mockReturnValue(200)
    vi.mocked(queryPipelineProgress).mockRejectedValue(new Error('offline'))
    expect(await progress.refresh([1])).toBe(false)
    expect(progress.unavailable.value).toBe(true)
    expect(progress.byStepId.value.get(10)?.rowsProcessed).toBe(10)
    expect(progress.lastSucceededAt.value).toBe(100)
    vi.mocked(queryPipelineProgress).mockResolvedValue(sample(1, 20))
    expect(await progress.refresh([1])).toBe(true)
    expect(progress.unavailable.value).toBe(false)
    expect(progress.lastSucceededAt.value).toBe(200)
  })

  it('clears a successful empty snapshot instead of retaining old rows', async () => {
    vi.mocked(queryPipelineProgress).mockResolvedValue(sample())
    await progress.refresh([1])
    vi.mocked(queryPipelineProgress).mockResolvedValue({ pipelineInstanceId: 1, steps: [] })
    expect(await progress.refresh([1])).toBe(true)
    expect(progress.byStepId.value.size).toBe(0)
    expect(progress.unavailable.value).toBe(false)
  })

  it('updates successful pipelines but does not stamp partial failures as success', async () => {
    vi.mocked(queryPipelineProgress).mockImplementation(async (id) => sample(Number(id)))
    await progress.refresh([1, 2])
    const timestamp = progress.lastSucceededAt.value
    vi.mocked(queryPipelineProgress).mockImplementation(async (id) => {
      if (id === 2) throw new Error('offline')
      return sample(1, 99)
    })
    expect(await progress.refresh([1, 2])).toBe(false)
    expect(progress.byStepId.value.get(10)?.rowsProcessed).toBe(99)
    expect(progress.byStepId.value.get(20)?.rowsProcessed).toBe(10)
    expect([...progress.failedPipelineIds.value]).toEqual([2])
    expect(progress.lastSucceededAt.value).toBe(timestamp)
  })

  it('does not restore old tenant samples after a tenant switch', async () => {
    let resolve!: (value: PipelineProgressResponse) => void
    vi.mocked(queryPipelineProgress).mockReturnValue(
      new Promise((done) => {
        resolve = done
      }),
    )
    const pending = progress.refresh([1])
    tenant.value = 'tb'
    resolve(sample())
    expect(await pending).toBe(false)
    expect(progress.byStepId.value.size).toBe(0)
    expect(progress.lastSucceededAt.value).toBeNull()
  })

  it('ignores an older overlapping refresh', async () => {
    let resolve!: (value: PipelineProgressResponse) => void
    vi.mocked(queryPipelineProgress).mockReturnValueOnce(
      new Promise((done) => {
        resolve = done
      }),
    )
    const older = progress.refresh([1])
    vi.mocked(queryPipelineProgress).mockResolvedValue(sample(1, 99))
    await progress.refresh([1])
    resolve(sample(1, 1))
    expect(await older).toBe(false)
    expect(progress.byStepId.value.get(10)?.rowsProcessed).toBe(99)
  })

  it('drops samples outside the current page and resets on empty pages', async () => {
    vi.mocked(queryPipelineProgress).mockImplementation(async (id) => sample(Number(id)))
    await progress.refresh([1])
    await progress.refresh([2])
    expect([...progress.byStepId.value.keys()]).toEqual([20])
    expect(await progress.refresh([])).toBe(false)
    expect(progress.byStepId.value.size).toBe(0)
    expect(progress.lastSucceededAt.value).toBeNull()
  })

  it('ignores pending requests after disposal', async () => {
    let resolve!: (value: PipelineProgressResponse) => void
    vi.mocked(queryPipelineProgress).mockReturnValue(
      new Promise((done) => {
        resolve = done
      }),
    )
    const pending = progress.refresh([1])
    scope.stop()
    resolve(sample())
    expect(await pending).toBe(false)
    expect(progress.byStepId.value.size).toBe(0)
  })
})
