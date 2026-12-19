import { describe, expect, it } from 'vitest'
import { buildBusinessDayOpsOverview } from './businessDayOpsOverview'

describe('businessDayOpsOverview', () => {
  it('全部完成且结果生效、无待回执与 SLA 预警时，日结就绪度为 100% 且为 success', () => {
    const view = buildBusinessDayOpsOverview({
      plannedTotal: 20,
      completedEffective: 20,
      notStarted: 0,
      waitingFiles: 0,
      slaAlertCount: 0,
      succeededPendingEffective: 0,
      sentPendingReceipt: 0,
    })
    expect(view.settlementReadinessPct).toBe(100)
    expect(view.blockingCount).toBe(0)
    expect(view.readinessTone).toBe('success')
  })

  it('执行已全部成功但存在「已发未回执」或「未生效」时，日结就绪度不得虚报 100%', () => {
    const view = buildBusinessDayOpsOverview({
      plannedTotal: 10,
      completedEffective: 10,
      succeededPendingEffective: 1,
      sentPendingReceipt: 2,
    })
    expect(view.settlementReadinessPct).toBe(70)
    expect(view.blockingCount).toBe(3)
    expect(view.readinessTone).toBe('danger')
  })

  it('无计划任务且无阻塞项时返回 muted', () => {
    const view = buildBusinessDayOpsOverview({})
    expect(view.plannedTotal).toBe(0)
    expect(view.readinessTone).toBe('muted')
  })
})
