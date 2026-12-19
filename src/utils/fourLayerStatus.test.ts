import { describe, expect, it } from 'vitest'
import { buildFourLayerStatuses, resolveDeliveryAckDimension } from './fourLayerStatus'

describe('fourLayerStatus', () => {
  it('严格区分 Dispatch SENT + Receipt PENDING 为「已发待回执」而非「对方已签收」', () => {
    const dim = resolveDeliveryAckDimension('SENT', 'PENDING', true)
    expect(dim.statusTextKey).toBe('fourLayer.deliverySentPendingAck')
    expect(dim.tone).toBe('warning')
    expect(dim.hintKey).toBe('fourLayer.deliverySentPendingAckHint')
  })

  it('缺少结果版本、交付与业务日权威证据时显式显示未知，禁止因执行成功而跨层推断', () => {
    const dims = buildFourLayerStatuses({
      executionStatus: 'SUCCESS',
    })
    expect(dims.map((d) => d.statusTextKey)).toEqual([
      'fourLayer.execDone',
      'fourLayer.unknownEvidence',
      'fourLayer.unknownEvidence',
      'fourLayer.unknownEvidence',
    ])
  })

  it('存在显式结果未生效、已发待回执与开放业务日证据时分别独立呈现', () => {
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

  it('四层全部具备权威闭环证据时均返回 success', () => {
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
