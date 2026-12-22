import { workflowRunStatusClass } from '@/constants/workflowStatusTheme'

const HOUR_MS = 3_600_000
const DAY_HOURS = 24
const TICK_STEP_HOURS = 4
/** 极短运行（秒级）在 24 小时轴上不足 1px，保留最小可见宽度以免“看不见的成功/失败” */
const MIN_SEGMENT_PERCENT = 0.35

export interface TimetableInstance {
  id: number
  jobCode: string
  workerGroup?: string | null
  instanceStatus: string
  startedAt?: string | null
  finishedAt?: string | null
  deadlineAt?: string | null
}

export type TimetableTone = 'success' | 'danger' | 'running' | 'warning' | 'idle'

export interface TimetableSegment {
  id: number
  jobCode: string
  status: string
  tone: TimetableTone
  left: number
  width: number
  startedAt: string
  finishedAt: string | null
  deadlineAt: string | null
  /** SLA 截止时刻在时间轴上的百分比位置（超出轴范围或无截止时刻为 null） */
  deadlinePercent: number | null
  /** 实际完成（或仍在运行时的当前时刻）已晚于 SLA 截止时刻 */
  slaBreached: boolean
}

export interface TimetableLane {
  /** Worker 组；空字符串表示实例未记录 Worker 组 */
  key: string
  segments: TimetableSegment[]
}

export interface TimetableHourlyBucket {
  hour: number
  label: string
  rangeLabel: string
  /** 该小时内与时间窗口有重叠的活跃并发实例数 */
  activeCount: number
  /** 在该小时内启动的实例数 */
  startedCount: number
  /** 该小时内存在失败终态的实例数 */
  failedCount: number
  leftPercent: number
  widthPercent: number
}

export interface Timetable {
  lanes: TimetableLane[]
  axisHours: number
  ticks: { label: string; percent: number }[]
  /** 当前时间在轴上的位置；不在轴范围内时为 null */
  nowPercent: number | null
  /** 尚未开始、无法定位到时间轴的实例数 */
  notStarted: number
  /** 按小时聚合的并发密度柱条数据，与时间轴 1:1 对齐 */
  hourlyConcurrency: TimetableHourlyBucket[]
  /** 单小时最高活跃并发数 */
  peakConcurrency: number
  /** 存在 SLA 截止时刻标记的实例数 */
  slaMarkedCount: number
}

/** 运行状态到时刻轨道色调的映射；首页轨道与作业实例步骤条共用 */
export function toneOf(status: string): TimetableTone {
  switch (workflowRunStatusClass(status)) {
    case 'success':
      return 'success'
    case 'failed':
      return 'danger'
    case 'running':
      return 'running'
    case 'waiting':
      return 'warning'
    default:
      return 'idle'
  }
}

/** 解析 ISO 时间戳为毫秒；空值和无效日期返回 null，保留时间戳 0 的语义。 */
export function parseMs(value?: string | null): number | null {
  if (!value) return null
  const ms = Date.parse(value)
  return Number.isNaN(ms) ? null : ms
}

/**
 * 把一个业务日的作业实例排成时刻轨道。轴从业务日零点开始至少 24 小时，
 * 运行跨过次日时延长到覆盖最后结束时间的整点；未结束的运行画到当前时间。
 */
export function buildTimetable(
  instances: readonly TimetableInstance[],
  opts: { dayStartMs: number; nowMs: number },
): Timetable {
  const { dayStartMs, nowMs } = opts
  let notStarted = 0
  const placed: {
    instance: TimetableInstance
    startMs: number
    endMs: number
    deadlineMs: number | null
  }[] = []
  for (const instance of instances) {
    const startMs = parseMs(instance.startedAt)
    if (startMs == null) {
      notStarted++
      continue
    }
    const endMs = parseMs(instance.finishedAt) ?? Math.max(nowMs, startMs)
    const deadlineMs = parseMs(instance.deadlineAt)
    placed.push({ instance, startMs, endMs, deadlineMs })
  }

  const latestEndMs = placed.reduce((latest, item) => Math.max(latest, item.endMs), dayStartMs)
  const axisHours = Math.max(DAY_HOURS, Math.ceil((latestEndMs - dayStartMs) / HOUR_MS))
  const axisMs = axisHours * HOUR_MS
  const toPercent = (ms: number) => ((ms - dayStartMs) / axisMs) * 100

  const lanesByKey = new Map<string, TimetableSegment[]>()
  let slaMarkedCount = 0
  for (const { instance, startMs, endMs, deadlineMs } of placed) {
    const left = Math.max(0, toPercent(startMs))
    const right = Math.min(100, toPercent(endMs))
    const key = instance.workerGroup?.trim() ?? ''
    const segments = lanesByKey.get(key) ?? []
    let deadlinePercent: number | null = null
    let slaBreached = false
    if (deadlineMs != null) {
      const rawDeadline = toPercent(deadlineMs)
      if (rawDeadline >= 0 && rawDeadline <= 100) {
        deadlinePercent = rawDeadline
        slaMarkedCount++
      }
      slaBreached = endMs > deadlineMs
    }
    segments.push({
      id: instance.id,
      jobCode: instance.jobCode,
      status: instance.instanceStatus,
      tone: toneOf(instance.instanceStatus),
      left,
      width: Math.max(MIN_SEGMENT_PERCENT, right - left),
      startedAt: instance.startedAt as string,
      finishedAt: instance.finishedAt ?? null,
      deadlineAt: instance.deadlineAt ?? null,
      deadlinePercent,
      slaBreached,
    })
    lanesByKey.set(key, segments)
  }

  const lanes = [...lanesByKey.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, segments]) => ({ key, segments: segments.sort((a, b) => a.left - b.left) }))

  const ticks: Timetable['ticks'] = []
  for (let hour = 0; hour <= axisHours; hour += TICK_STEP_HOURS) {
    ticks.push({ label: `${String(hour).padStart(2, '0')}:00`, percent: (hour / axisHours) * 100 })
  }

  // 按小时计算并发密度与启动数，与泳道时间轴 1:1 像素对齐
  const hourlyConcurrency: TimetableHourlyBucket[] = []
  let peakConcurrency = 0
  for (let hour = 0; hour < axisHours; hour++) {
    const bucketStart = dayStartMs + hour * HOUR_MS
    const bucketEnd = bucketStart + HOUR_MS
    let activeCount = 0
    let startedCount = 0
    let failedCount = 0
    for (const item of placed) {
      const overlaps = item.startMs < bucketEnd && item.endMs >= bucketStart
      if (overlaps) {
        activeCount++
        if (toneOf(item.instance.instanceStatus) === 'danger') {
          failedCount++
        }
      }
      if (item.startMs >= bucketStart && item.startMs < bucketEnd) {
        startedCount++
      }
    }
    if (activeCount > peakConcurrency) peakConcurrency = activeCount
    const pad = (h: number) => `${String(h).padStart(2, '0')}:00`
    hourlyConcurrency.push({
      hour,
      label: pad(hour),
      rangeLabel: `${pad(hour)}–${pad(hour + 1)}`,
      activeCount,
      startedCount,
      failedCount,
      leftPercent: (hour / axisHours) * 100,
      widthPercent: (1 / axisHours) * 100,
    })
  }

  const nowRaw = toPercent(nowMs)
  return {
    lanes,
    axisHours,
    ticks,
    nowPercent: nowRaw >= 0 && nowRaw <= 100 ? nowRaw : null,
    notStarted,
    hourlyConcurrency,
    peakConcurrency,
    slaMarkedCount,
  }
}
