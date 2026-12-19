export interface BusinessDayOpsInput {
  /** 今日应办作业总数（计划/实例），null 表示尚未采集 */
  plannedTotal?: number | null
  /** 未启动（CREATED / READY 真实计数），null 表示未知 */
  notStarted?: number | null
  /** 等待文件到达/依赖就绪（WAITING 真实计数），null 表示未知 */
  waitingFiles?: number | null
  /** SLA 预警或超时数，null 表示未知 */
  slaAlertCount?: number | null
  /** 执行成功但结果版本未生效数，null 表示暂无权威聚合 */
  succeededPendingEffective?: number | null
  /** 已发出但回执待确认数（file_dispatch_record SENT + PENDING 真实计数），null 表示未知 */
  sentPendingReceipt?: number | null
  /** 已完成且结果生效数，null 表示暂无权威聚合 */
  completedEffective?: number | null
}

export interface BusinessDayOpsOverview {
  plannedTotal: number | null
  notStarted: number | null
  waitingFiles: number | null
  slaAlertCount: number | null
  succeededPendingEffective: number | null
  sentPendingReceipt: number | null
  /** 日结就绪度 0–100；缺少权威分母或生效计数时返回 null，禁止虚报 100% */
  settlementReadinessPct: number | null
  blockingCount: number
  readinessTone: 'success' | 'warning' | 'danger' | 'muted'
}

function optNonNeg(value: number | undefined | null): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  return value > 0 ? Math.round(value) : 0
}

/**
 * 基于后端权威聚合字段构建业务日只读运营视图；缺失事实保留 null（渲染为「—」），绝不伪造 0 或虚报 100%。
 */
export function buildBusinessDayOpsOverview(input: BusinessDayOpsInput): BusinessDayOpsOverview {
  const plannedTotal = optNonNeg(input.plannedTotal)
  const notStarted = optNonNeg(input.notStarted)
  const waitingFiles = optNonNeg(input.waitingFiles)
  const slaAlertCount = optNonNeg(input.slaAlertCount)
  const succeededPendingEffective = optNonNeg(input.succeededPendingEffective)
  const sentPendingReceipt = optNonNeg(input.sentPendingReceipt)
  const completedEffective = optNonNeg(input.completedEffective)

  const blockingCount =
    (notStarted ?? 0) +
    (waitingFiles ?? 0) +
    (succeededPendingEffective ?? 0) +
    (sentPendingReceipt ?? 0)

  let settlementReadinessPct: number | null = null
  if (plannedTotal !== null && plannedTotal > 0 && completedEffective !== null) {
    const baseDone = Math.min(plannedTotal, completedEffective)
    const effectiveReady = Math.max(
      0,
      baseDone - (succeededPendingEffective ?? 0) - (sentPendingReceipt ?? 0),
    )
    settlementReadinessPct = Math.max(
      0,
      Math.min(100, Math.round((effectiveReady / plannedTotal) * 100)),
    )
  }

  let readinessTone: BusinessDayOpsOverview['readinessTone'] = 'muted'
  if ((slaAlertCount ?? 0) > 0 || (sentPendingReceipt ?? 0) > 0) {
    readinessTone = 'danger'
  } else if (settlementReadinessPct !== null) {
    if (settlementReadinessPct === 100 && blockingCount === 0) readinessTone = 'success'
    else if (settlementReadinessPct < 60) readinessTone = 'danger'
    else readinessTone = 'warning'
  } else if (blockingCount > 0) {
    readinessTone = 'warning'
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
