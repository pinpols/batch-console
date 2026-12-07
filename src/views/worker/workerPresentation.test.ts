import { describe, expect, it } from 'vitest'
import type { ConsoleWorkerRegistryResponse } from '@/types/console-api'
import {
  cardStateClassOf,
  countWorkerStatuses,
  filterWorkers,
  heartbeatAgoOf,
  loadBarWidthOf,
  offlineWorkerLabels,
  workerLoadPeakOf,
  workerStatusTone,
} from './workerPresentation'

function worker(overrides: Partial<ConsoleWorkerRegistryResponse>): ConsoleWorkerRegistryResponse {
  return {
    workerCode: 'WK-1',
    workerGroup: 'G1',
    status: 'ONLINE',
    currentLoad: 0,
    ...overrides,
  } as ConsoleWorkerRegistryResponse
}

describe('Worker 卡片展示计算', () => {
  it('卡片描边按状态映射，离线与下线都算危险', () => {
    expect(cardStateClassOf('DRAINING')).toBe('wk-card--draining')
    expect(cardStateClassOf('offline')).toBe('wk-card--offline')
    expect(cardStateClassOf('DECOMMISSIONED')).toBe('wk-card--offline')
    expect(cardStateClassOf('ONLINE')).toBe('')
    expect(cardStateClassOf(null)).toBe('')
  })

  it('负载进度按当前结果峰值折算，无峰值或零负载返回 0%', () => {
    expect(loadBarWidthOf(worker({ currentLoad: 5 }), 10)).toBe('50%')
    expect(loadBarWidthOf(worker({ currentLoad: 20 }), 10)).toBe('100%')
    expect(loadBarWidthOf(worker({ currentLoad: 0 }), 10)).toBe('0%')
    expect(loadBarWidthOf(worker({ currentLoad: 5 }), 0)).toBe('0%')
  })

  it('峰值取当前结果里的最大负载', () => {
    expect(workerLoadPeakOf([worker({ currentLoad: 3 }), worker({ currentLoad: 9 })])).toBe(9)
    expect(workerLoadPeakOf([])).toBe(0)
  })

  it('心跳时间拆成单位与数值，未来时间视为无效', () => {
    const now = Date.parse('2026-12-07T00:00:00Z')
    expect(heartbeatAgoOf('2026-12-06T23:59:30Z', now)).toEqual({ unit: 'seconds', value: 30 })
    expect(heartbeatAgoOf('2026-12-06T23:30:00Z', now)).toEqual({ unit: 'minutes', value: 30 })
    expect(heartbeatAgoOf('2026-12-06T21:00:00Z', now)).toEqual({ unit: 'hours', value: 3 })
    expect(heartbeatAgoOf(null, now)).toBeNull()
    expect(heartbeatAgoOf('2026-12-07T00:00:10Z', now)).toBeNull()
  })
})

describe('Worker 统计与筛选', () => {
  it('DECOMMISSIONED 计入离线，在线与下线中分别计数', () => {
    const counts = countWorkerStatuses([
      worker({ status: 'ONLINE' }),
      worker({ status: 'ONLINE' }),
      worker({ status: 'DRAINING' }),
      worker({ status: 'OFFLINE' }),
      worker({ status: 'DECOMMISSIONED' }),
    ])
    expect(counts).toEqual({ online: 2, draining: 1, offline: 2 })
  })

  it('离线展示名按 workerCode 优先、workerGroup 兜底', () => {
    const labels = offlineWorkerLabels(
      [
        worker({ status: 'OFFLINE', workerCode: 'WK-A', workerGroup: 'G-A' }),
        worker({ status: 'DECOMMISSIONED', workerCode: undefined, workerGroup: 'G-B' }),
        worker({ status: 'ONLINE', workerCode: 'WK-C' }),
      ],
      '未知',
    )
    expect(labels).toEqual(['WK-A', 'G-B'])
  })

  it('状态支持 CSV 多值，分组精确匹配，关键字按编码包含', () => {
    const rows = [
      worker({ workerCode: 'WK-1', workerGroup: 'G1', status: 'OFFLINE' }),
      worker({ workerCode: 'WK-2', workerGroup: 'G1', status: 'DECOMMISSIONED' }),
      worker({ workerCode: 'WK-3', workerGroup: 'G2', status: 'ONLINE' }),
    ]
    expect(
      filterWorkers(rows, { workerGroup: '', status: 'OFFLINE,DECOMMISSIONED', keyword: '' }),
    ).toHaveLength(2)
    expect(filterWorkers(rows, { workerGroup: 'G2', status: '', keyword: '' })[0].workerCode).toBe(
      'WK-3',
    )
    expect(
      filterWorkers(rows, { workerGroup: '', status: '', keyword: 'WK-2' })[0].workerGroup,
    ).toBe('G1')
    expect(filterWorkers(rows, { workerGroup: '', status: '', keyword: '' })).toHaveLength(3)
  })

  it('状态分段配色只区分在线、下线中与离线', () => {
    expect(workerStatusTone('ONLINE')).toBe('success')
    expect(workerStatusTone('DRAINING')).toBe('warning')
    expect(workerStatusTone('OFFLINE')).toBe('danger')
    expect(workerStatusTone('DECOMMISSIONED')).toBe('muted')
  })
})
