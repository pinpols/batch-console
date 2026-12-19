export interface BusinessDayOpsInput {
  /** 今日应办作业总数（计划/实例） */
  plannedTotal: number
  /** 未启动（待触发/排队中） */
  notStarted: number
  /** 等待文件到达/依赖就绪 */
  waitingFiles: number
  /** SLA 预警或超时数 */
  slaAlertCount: number
  /** 执行成功但结果版本未生效数 */
  succeededPendingEffective: number
  /** 已发出但回执待确认数（Dispatch SENT + Receipt PENDING） */
  sentPendingReceipt: number
  /** 已完成且结果生效数 */
  completedEffective: number
}

export interface BusinessDayOpsOverview {
  plannedTotal: number
  notStarted: number
  waitingFiles: number
  slaAlertCount: number
  succeededPendingEffective: number
  sentPendingReceipt: number
  /** 日结就绪度 0–100（综合执行完成、结果生效、无待回执三项阻塞） */
  settlementReadinessPct: number
  /** 是否存在阻止日结的未闭环项 */
  blockingCount: number
  readinessTone: 'success' | 'warning' | 'danger' | 'muted'
}

function nonNeg(value: number | undefined | null): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : 0
}

/**
 * 基于现有 OpsSummary / BatchDay / SLA / 交付回执统计聚合业务日只读运营视图（零重复落表）。
 */
export function buildBusinessDayOpsOverview(
  input: Partial<BusinessDayOpsInput>,
): BusinessDayOpsOverview {
  const plannedTotal = nonNeg(input.plannedTotal)
  const notStarted = nonNeg(input.notStarted)
  const waitingFiles = nonNeg(input.waitingFiles)
  const slaAlertCount = nonNeg(input.slaAlertCount)
  const succeededPendingEffective = nonNeg(input.succeededPendingEffective)
  const sentPendingReceipt = nonNeg(input.sentPendingReceipt)
  const completedEffective = nonNeg(input.completedEffective)

  const blockingCount = notStarted + waitingFiles + succeededPendingEffective + sentPendingReceipt

  let settlementReadinessPct = 100
  if (plannedTotal > 0) {
    const baseDone = Math.min(plannedTotal, completedEffective)
    // 待生效与待回执项虽执行完但尚未闭环，计为未就绪扣减项
    const effectiveReady = Math.max(0, baseDone - succeededPendingEffective - sentPendingReceipt)
    settlementReadinessPct = Math.max(
      0,
      Math.min(100, Math.round((effectiveReady / plannedTotal) * 100)),
    )
  } else if (blockingCount > 0) {
    settlementReadinessPct = 0
  }

  let readinessTone: BusinessDayOpsOverview['readinessTone'] = 'muted'
  if (plannedTotal > 0 || blockingCount > 0) {
    if (settlementReadinessPct === 100 && slaAlertCount === 0 && blockingCount === 0) {
      readinessTone = 'success'
    } else if (slaAlertCount > 0 || sentPendingReceipt > 0 || settlementReadinessPct < 60) {
      readinessTone = 'danger'
    } else {
      readinessTone = 'warning'
    }
  }

  return {
    plannedTotal,
    notStarted,
    waitingFiles,
    slaAlertCount,
    succeededPendingEffective,
    sentPendingReceipt,
    settlementReadinessPct,
    blockingCount,
    readinessTone,
  }
}
