import { isTelemetryEnabled, logRoute } from '@/utils/logger'

/**
 * 关键任务性能观测：排障、审批与文件到达的四个端到端阶段。
 *
 * 复用 logger/telemetry 现有事件通道，不新增接口或存储；仅在遥测开启时采集。
 * 字段使用固定枚举与有限上下文，不记录搜索词、单据内容、租户 ID 或认证信息。
 * 采集失败不得影响业务流程。
 */
export type TaskPerformanceTask = 'troubleshoot' | 'approval' | 'file-arrival'
export type TaskPerformancePhase =
  | 'first-data'
  | 'search-result'
  | 'detail-actionable'
  | 'disconnect-resync'
export type TaskPerformanceOutcome = 'success' | 'failure'

export interface TaskPerformanceHandle {
  task: TaskPerformanceTask
  phase: TaskPerformancePhase
  startedAt: number
  /** 发起时的归一化路径，用于阻止路由切换后的迟到完成串用新任务阶段。 */
  path: string
  route: string
  token: number
}

const MAX_PENDING = 12
const MAX_EVENTS_PER_SESSION = 120
const PENDING_TTL_MS = 120_000
const PRODUCTION_SAMPLE_RATE = 0.25

const TASK_ROUTE_RULES: ReadonlyArray<{ task: TaskPerformanceTask; pattern: RegExp }> = [
  {
    task: 'approval',
    pattern: /^\/(?:(?:approvals|self-service)(?:\/|$)|m\/(?:approvals|catchup)(?:\/|$))/,
  },
  {
    task: 'file-arrival',
    pattern: /^\/(?:files\/(?:list|arrival-groups|pipeline-obs)(?:\/|$)|m\/files(?:\/|$))/,
  },
  {
    task: 'troubleshoot',
    pattern:
      /^\/(?:(?:ops\/summary|observability\/(?:alerts|queries|trace|outbox)|monitor\/(?:job-instances|job-steps|workflow-runs))(?:\/|$)|m\/(?:ops\/summary|alerts|jobs|logs|workflow-runs|workflow\/run)(?:\/|$))/,
  },
]

const DETAIL_ROUTE_PATTERNS: readonly RegExp[] = [
  /^\/monitor\/(?:job-instances|workflow-runs)\/[^/]+$/,
  /^\/files\/(?:list|arrival-groups|pipeline-obs)\/[^/]+$/,
  /^\/m\/jobs\/[^/]+$/,
  /^\/m\/workflow\/run\/[^/]+$/,
]

let pending = new Map<string, TaskPerformanceHandle>()
let tokenSeq = 0
let emittedCount = 0

function currentPathname(): string {
  try {
    return typeof location !== 'undefined' ? location.pathname : ''
  } catch {
    return ''
  }
}

function toPathname(input: string): string {
  const value = String(input || '').split(/[?#]/)[0] || '/'
  return value.startsWith('/') ? value : `/${value}`
}

/** 供异步操作固定发起时的路径，避免路由切换后把旧请求耗时记到新任务。 */
export function currentTaskPath(): string {
  try {
    return toPathname(currentPathname())
  } catch {
    return ''
  }
}

/** 只保留路由骨架，去除数字/雪花 ID、编码与会话细节，避免把业务标识写入遥测。 */
export function taskPerformanceRoutePattern(input: string): string {
  const pathname = toPathname(input)
  return pathname
    .split('/')
    .map((segment) => (segment && /[0-9]/.test(segment) ? ':id' : segment))
    .join('/')
    .slice(0, 120)
}

export function classifyTaskPath(input: string): TaskPerformanceTask | null {
  const pathname = toPathname(input)
  return TASK_ROUTE_RULES.find((rule) => rule.pattern.test(pathname))?.task ?? null
}

export function isDetailTaskPath(input: string): boolean {
  const pathname = toPathname(input)
  return DETAIL_ROUTE_PATTERNS.some((pattern) => pattern.test(pathname))
}

function pendingKey(task: TaskPerformanceTask, phase: TaskPerformancePhase): string {
  return `${task}:${phase}`
}

function prunePending(now: number): void {
  for (const [key, handle] of pending) {
    if (now - handle.startedAt > PENDING_TTL_MS) pending.delete(key)
  }
  while (pending.size > MAX_PENDING) {
    const oldest = pending.keys().next().value
    if (oldest === undefined) break
    pending.delete(oldest)
  }
}

export function shouldSampleTaskMetric(
  rate = import.meta.env.DEV ? 1 : PRODUCTION_SAMPLE_RATE,
  random: () => number = Math.random,
): boolean {
  if (!Number.isFinite(rate) || rate <= 0) return false
  if (rate >= 1) return true
  return random() < rate
}

function boundedString(value: string | undefined, max: number): string {
  return (value ?? '').trim().slice(0, max)
}

function appVersion(): string {
  try {
    return boundedString(typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '', 40) || 'unknown'
  } catch {
    return 'unknown'
  }
}

function appGitSha(): string {
  try {
    return (
      boundedString(typeof __APP_GIT_SHA__ === 'string' ? __APP_GIT_SHA__ : '', 40) || 'unknown'
    )
  } catch {
    return 'unknown'
  }
}

function deviceClass(): 'mobile' | 'desktop' {
  try {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(max-width: 768px)').matches ? 'mobile' : 'desktop'
    }
    return typeof window !== 'undefined' && window.innerWidth <= 768 ? 'mobile' : 'desktop'
  } catch {
    return 'desktop'
  }
}

function networkType(): string {
  try {
    const connection = (
      navigator as Navigator & {
        connection?: { effectiveType?: string }
      }
    ).connection
    const type = connection?.effectiveType
    return type && ['slow-2g', '2g', '3g', '4g'].includes(type) ? type : 'unknown'
  } catch {
    return 'unknown'
  }
}

function emitTaskMetric(
  handle: TaskPerformanceHandle,
  outcome: TaskPerformanceOutcome,
  path: string,
): void {
  if (emittedCount >= MAX_EVENTS_PER_SESSION) return
  if (!shouldSampleTaskMetric()) return
  emittedCount += 1
  const elapsedMs = Date.now() - handle.startedAt
  const boundedElapsed = Math.min(3_600_000, elapsedMs)
  const durationMs = Math.max(0, Math.round(boundedElapsed))
  logRoute(`task-perf:${handle.task}:${handle.phase}`, {
    kind: 'task-performance',
    metricVersion: 1,
    task: handle.task,
    phase: handle.phase,
    outcome,
    durationMs,
    appVersion: appVersion(),
    appGitSha: appGitSha(),
    deviceClass: deviceClass(),
    networkType: networkType(),
    route: taskPerformanceRoutePattern(path || handle.route),
  })
}

export function startTaskPhase(
  task: TaskPerformanceTask,
  phase: TaskPerformancePhase,
  path: string = currentPathname(),
  options: { restart?: boolean } = {},
): TaskPerformanceHandle | null {
  try {
    if (!isTelemetryEnabled()) return null
    const now = Date.now()
    prunePending(now)
    const key = pendingKey(task, phase)
    const normalizedPath = toPathname(path)
    if (phase === 'disconnect-resync' && options.restart !== true) {
      const existing = pending.get(key)
      if (existing && existing.path === normalizedPath) return existing
    }
    const handle: TaskPerformanceHandle = {
      task,
      phase,
      startedAt: now,
      path: normalizedPath,
      route: taskPerformanceRoutePattern(normalizedPath),
      token: ++tokenSeq,
    }
    pending.set(key, handle)
    return handle
  } catch {
    return null
  }
}

export function startTaskPhaseForCurrentPath(
  phase: TaskPerformancePhase,
  path: string = currentPathname(),
  options: { restart?: boolean } = {},
): TaskPerformanceHandle | null {
  try {
    const task = classifyTaskPath(path)
    if (!task) return null
    return startTaskPhase(task, phase, path, options)
  } catch {
    return null
  }
}

export function cancelTaskPhase(handle: TaskPerformanceHandle | null): void {
  try {
    if (!handle) return
    const key = pendingKey(handle.task, handle.phase)
    if (pending.get(key)?.token === handle.token) pending.delete(key)
  } catch {
    /* 采集不得影响业务 */
  }
}

/** 路由或订阅主动关闭时取消待完成阶段，避免迟到回调或持久化阶段串到下一任务。 */
export function cancelTaskPhaseForCurrentPath(
  phase: TaskPerformancePhase,
  path: string = currentPathname(),
): void {
  try {
    const normalizedPath = toPathname(path)
    const task = classifyTaskPath(normalizedPath)
    if (!task) return
    const key = pendingKey(task, phase)
    const handle = pending.get(key)
    if (handle?.path === normalizedPath) pending.delete(key)
  } catch {
    /* 采集不得影响业务 */
  }
}

export function resetTaskPhases(): void {
  pending = new Map()
}

export function finishTaskPhase(
  task: TaskPerformanceTask,
  phase: TaskPerformancePhase,
  outcome: TaskPerformanceOutcome,
  path: string = currentPathname(),
): boolean {
  try {
    const normalizedPath = toPathname(path)
    const key = pendingKey(task, phase)
    const handle = pending.get(key)
    if (!handle || handle.path !== normalizedPath) return false
    pending.delete(key)
    emitTaskMetric(handle, outcome, normalizedPath)
    return true
  } catch {
    return false
  }
}

export function finishTaskPhaseForCurrentPath(
  phase: TaskPerformancePhase,
  outcome: TaskPerformanceOutcome,
  path: string = currentPathname(),
): boolean {
  try {
    const task = classifyTaskPath(path)
    if (!task) return false
    return finishTaskPhase(task, phase, outcome, path)
  } catch {
    return false
  }
}

/** 供页面/抽屉在可操作时机完成当前路由对应的阶段度量。 */
export function completeTaskPhaseForCurrentPath(
  phase: TaskPerformancePhase,
  outcome: TaskPerformanceOutcome = 'success',
  path: string = currentPathname(),
): boolean {
  return finishTaskPhaseForCurrentPath(phase, outcome, path)
}

/** 列表加载完成：有已发起的搜索阶段优先归因搜索，否则归因首批数据。 */
export function completeListTaskPhase(
  outcome: TaskPerformanceOutcome,
  path: string = currentPathname(),
): void {
  if (finishTaskPhaseForCurrentPath('search-result', outcome, path)) return
  finishTaskPhaseForCurrentPath('first-data', outcome, path)
}

/** 路由进入新的任务路径时重置阶段并启动对应度量。 */
export function beginRouteTaskPerformance(path: string): void {
  try {
    resetTaskPhases()
    const task = classifyTaskPath(path)
    if (!task) return
    const phase: TaskPerformancePhase = isDetailTaskPath(path)
      ? 'detail-actionable'
      : 'first-data'
    startTaskPhase(task, phase, path)
  } catch {
    /* 采集不得影响业务 */
  }
}

/** 仅测试使用：重置模块内待完成阶段、事件预算与令牌。 */
export function resetTaskPerformanceForTests(): void {
  pending = new Map()
  tokenSeq = 0
  emittedCount = 0
}
