import { describe, expect, it } from 'vitest'
import { buildFourLayerStatuses, resolveDeliveryAckDimension } from './fourLayerStatus'

describe('fourLayerStatus', () => {
  it('严格区分 Dispatch SENT + Receipt PENDING 为「已发待回执」而非「对方已签收」', () => {
    const dim = resolveDeliveryAckDimension('SENT', 'PENDING', true)
    expect(dim.statusTextKey).toBe('fourLayer.deliverySentPendingAck')
    expect(dim.tone).toBe('warning')
    expect(dim.hintKey).toBe('fourLayer.deliverySentPendingAckHint')
  })

  it('仅当回执为 ACKED/ACCEPTED 时才标记为「对方已签收」', () => {
    expect(resolveDeliveryAckDimension('SENT', 'ACKED', true).statusTextKey).toBe(
      'fourLayer.deliveryAcked',
    )
    expect(resolveDeliveryAckDimension('SENT', 'REJECTED', true).tone).toBe('danger')
  })

  it('完整构建四层状态：执行成功但结果未生效、已发待回执、业务日未日结', () => {
    const dims = buildFourLayerStatuses({
      executionStatus: 'SUCCESS',
      hasEffectiveResult: false,
      dispatchStatus: 'SENT',
      receiptStatus: 'PENDING',
      requiresExternalDelivery: true,
      batchDayStatus: 'OPEN',
    })
    expect(dims.map((d) => d.statusTextKey)).toEqual([
      'fourLayer.execDone',
      'fourLayer.resultPendingEffective',
      'fourLayer.deliverySentPendingAck',
      'fourLayer.settlementOpen',
    ])
  })

  it('四层全部闭环时均返回 success', () => {
    const dims = buildFourLayerStatuses({
      executionStatus: 'SUCCESS',
      resultVersionStatus: 'EFFECTIVE',
      dispatchStatus: 'SENT',
      receiptStatus: 'ACKED',
      requiresExternalDelivery: true,
      batchDayStatus: 'SETTLED',
    })
    expect(dims.every((d) => d.tone === 'success')).toBe(true)
  })
})
