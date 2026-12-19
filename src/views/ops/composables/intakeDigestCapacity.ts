export type DigestRiskLevel = 'safe' | 'warning' | 'critical' | 'idle'

export interface IntakeDigestInput {
  /** 当前积压量（待调度 + 运行中作业数） */
  backlogCount: number
  /** 当前在线可用并发槽位上限（来自后端真实分母） */
  maxConcurrentSlots: number
  /** 平均单作业消化耗时（分钟）；未观测到时默认按 2 分钟保守估算 */
  avgJobDurationMinutes?: number
  /** 距离业务日截止时间（cutoff）剩余分钟数 */
  minutesToCutoff: number
}

export interface IntakeDigestAssessment {
  level: DigestRiskLevel
  backlogCount: number
  estimatedDrainMinutes: number
  minutesToCutoff: number
  /** 消化耗时占剩余截止窗口的比例（0–999%） */
  pressurePct: number
  suggestBackpressureReview: boolean
}

/**
 * 入口受理与消化能力联动估算：
 * 基于当前积压量、真实在线并发槽位与业务日截止剩余时间，计算「预计消化耗时 vs 业务截止时间」预警级别。
 */
export function assessIntakeDigestCapacity(input: IntakeDigestInput): IntakeDigestAssessment {
  const backlog = Math.max(0, Math.round(input.backlogCount))
  const slots = Math.max(0, Math.round(input.maxConcurrentSlots))
  const avgMin =
    typeof input.avgJobDurationMinutes === 'number' && input.avgJobDurationMinutes > 0
      ? input.avgJobDurationMinutes
      : 2
  const minutesToCutoff = Math.max(0, Math.round(input.minutesToCutoff))

  if (backlog === 0) {
    return {
      level: 'idle',
      backlogCount: 0,
      estimatedDrainMinutes: 0,
      minutesToCutoff,
      pressurePct: 0,
      suggestBackpressureReview: false,
    }
  }

  // 无可用在线槽位时视为极高风险（预计耗时超过截止窗口）
  const effectiveSlots = Math.max(1, slots)
  const estimatedDrainMinutes =
    slots === 0
      ? Math.max(minutesToCutoff + 1, backlog * avgMin)
      : Math.ceil((backlog / effectiveSlots) * avgMin)

  const pressurePct =
    minutesToCutoff <= 0
      ? 999
      : Math.min(999, Math.round((estimatedDrainMinutes / minutesToCutoff) * 100))

  let level: DigestRiskLevel = 'safe'
  if (slots === 0 || estimatedDrainMinutes >= minutesToCutoff) {
    level = 'critical'
  } else if (pressurePct >= 70) {
    level = 'warning'
  }

  return {
    level,
    backlogCount: backlog,
    estimatedDrainMinutes,
    minutesToCutoff,
    pressurePct,
    suggestBackpressureReview: level === 'critical',
  }
}

/** 计算当前时间到当日指定截止时刻（默认 23:00）的剩余分钟数。 */
export function minutesUntilDailyCutoff(
  now = new Date(),
  cutoffHour = 23,
  cutoffMinute = 0,
): number {
  const cutoff = new Date(now)
  cutoff.setHours(cutoffHour, cutoffMinute, 0, 0)
  const diffMs = cutoff.getTime() - now.getTime()
  return Math.max(0, Math.floor(diffMs / 60_000))
}
