import { describe, expect, it } from 'vitest'
import { buildBusinessDayOpsOverview } from './businessDayOpsOverview'

describe('businessDayOpsOverview', () => {
  it('全部权威指标齐全且无阻塞项时，日结就绪度为 100% 且为 success', () => {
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

  it('存在「已发未回执」或「未生效」时，日结就绪度不得虚报 100%', () => {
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

  it('缺少权威聚合字段时保持 null，禁止伪造 0 或虚报 100%', () => {
    const view = buildBusinessDayOpsOverview({
      notStarted: 3,
      waitingFiles: 2,
      sentPendingReceipt: 1,
      succeededPendingEffective: null,
      completedEffective: null,
    })
    expect(view.succeededPendingEffective).toBeNull()
    expect(view.settlementReadinessPct).toBeNull()
    expect(view.readinessTone).toBe('danger')
  })
})
