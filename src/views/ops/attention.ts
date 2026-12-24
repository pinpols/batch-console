import type { ConsoleOpsSummaryResponse } from '@/types/console-api'

export type AttentionSummary = Pick<
  ConsoleOpsSummaryResponse,
  | 'pendingApprovals'
  | 'openAlerts'
  | 'criticalAlerts'
  | 'failedJobs'
  | 'slaBreaches'
  | 'drainingWorkers'
  | 'offlineWorkers'
  | 'outboxRetryBacklog'
  | 'outboxDeliveryFailures'
>

export type AttentionKey =
  | 'criticalAlerts'
  | 'failedJobs'
  | 'offlineWorkers'
  | 'outboxDeliveryFailures'
  | 'slaBreaches'
  | 'pendingApprovals'
  | 'openAlerts'
  | 'drainingWorkers'
  | 'outboxRetryBacklog'

export type AttentionAction = { kind: 'route'; path: string } | { kind: 'failedJobs' }

export interface AttentionItem {
  key: AttentionKey
  tone: 'danger' | 'warning'
  count: number
  action: AttentionAction
}

interface AttentionRule {
  key: AttentionKey
  tone: AttentionItem['tone']
  count: (summary: AttentionSummary) => number
  action: AttentionAction
}

/** 顺序即优先级：先失败与不可用，再待决策与积压。跳转目标与指标卡保持一致。 */
const RULES: readonly AttentionRule[] = [
  {
    key: 'criticalAlerts',
    tone: 'danger',
    count: (s) => s.criticalAlerts,
    action: { kind: 'route', path: '/observability/alerts?severity=CRITICAL&status=OPEN' },
  },
  { key: 'failedJobs', tone: 'danger', count: (s) => s.failedJobs, action: { kind: 'failedJobs' } },
  {
    key: 'offlineWorkers',
    tone: 'danger',
    count: (s) => s.offlineWorkers,
    action: { kind: 'route', path: '/workers/management?status=OFFLINE,DECOMMISSIONED' },
  },
  {
    key: 'outboxDeliveryFailures',
    tone: 'danger',
    count: (s) => s.outboxDeliveryFailures,
    action: { kind: 'route', path: '/observability/outbox?tab=delivery&status=FAILED' },
  },
  {
    key: 'slaBreaches',
    tone: 'warning',
    count: (s) => s.slaBreaches,
    action: { kind: 'route', path: '/monitor/job-instances?slaBreached=1&range=all' },
  },
  {
    key: 'pendingApprovals',
    tone: 'warning',
    count: (s) => s.pendingApprovals,
    action: { kind: 'route', path: '/approvals?status=PENDING' },
  },
  {
    key: 'openAlerts',
    tone: 'warning',
    // 严重告警已单独成项，这里只计其余未处理告警
    count: (s) => Math.max(0, s.openAlerts - s.criticalAlerts),
    action: { kind: 'route', path: '/observability/alerts?status=OPEN' },
  },
  {
    key: 'drainingWorkers',
    tone: 'warning',
    count: (s) => s.drainingWorkers,
    action: { kind: 'route', path: '/workers/management?status=DRAINING' },
  },
  {
    key: 'outboxRetryBacklog',
    tone: 'warning',
    count: (s) => s.outboxRetryBacklog,
    action: {
      kind: 'route',
      path: '/observability/outbox?tab=retry&status=WAITING,RUNNING,FAILED',
    },
  },
]

export type BaselineMetricKey = AttentionKey | 'runningJobs' | 'onlineWorkers'

export interface BaselineMetricItem {
  key: BaselineMetricKey
  tone: 'info' | 'success' | 'idle'
  count: number
  action: AttentionAction
}

export type AttentionBoardSummary = AttentionSummary &
  Partial<Pick<ConsoleOpsSummaryResponse, 'runningJobs' | 'onlineWorkers'>>

export function buildAttentionItems(summary: AttentionSummary): AttentionItem[] {
  return RULES.flatMap((rule) => {
    const count = rule.count(summary)
    return count > 0 ? [{ key: rule.key, tone: rule.tone, count, action: rule.action }] : []
  })
}

/** 与待办项互补：列出实时运行基线（运行中实例、在线 Worker）与其余为 0 的监控项，避免与待办重复 */
export function buildBaselineMetrics(summary: AttentionBoardSummary): BaselineMetricItem[] {
  const runningJobs = summary.runningJobs ?? 0
  const onlineWorkers = summary.onlineWorkers ?? 0
  const live: BaselineMetricItem[] = [
    {
      key: 'runningJobs',
      tone: runningJobs > 0 ? 'info' : 'idle',
      count: runningJobs,
      action: { kind: 'route', path: '/monitor/job-instances?status=RUNNING&range=all' },
    },
    {
      key: 'onlineWorkers',
      tone: onlineWorkers > 0 ? 'success' : 'idle',
      count: onlineWorkers,
      action: { kind: 'route', path: '/workers/management?status=ONLINE' },
    },
  ]
  const clearAnomalies: BaselineMetricItem[] = RULES.flatMap((rule) =>
    rule.count(summary) === 0
      ? [{ key: rule.key, tone: 'idle' as const, count: 0, action: rule.action }]
      : [],
  )
  return [...live, ...clearAnomalies]
}

export type OpsTab = 'platform' | 'attention' | 'daily' | 'trend' | 'dist' | 'extra'

export const OPS_TABS: readonly OpsTab[] = [
  'platform',
  'daily',
  'attention',
  'trend',
  'dist',
  'extra',
] as const

export function isOpsTab(value: unknown): value is OpsTab {
  return typeof value === 'string' && (OPS_TABS as readonly string[]).includes(value)
}

/** 兼容旧 ?tab=kpis 链接，平滑映射到合并后的我的待办页签 */
export function normalizeOpsTab(value: unknown): OpsTab | null {
  if (isOpsTab(value)) return value
  if (value === 'kpis') return 'attention'
  return null
}

/** 识别快速开始深链（?onboarding=1 或兼容旧 ?tab=onboarding），用于自动展开右侧引导抽屉 */
export function isOnboardingDrawerRequested(
  query: { onboarding?: unknown; tab?: unknown } | undefined,
): boolean {
  return query?.onboarding === '1' || query?.tab === 'onboarding'
}

export interface AttentionBadge {
  /** 待办异常类目数（0–9），避免被单个大数（如千条告警）撑爆为 99+ */
  count: number
  /** 角标语义色：含 danger 项呈危险红，仅 warning 项呈警示黄，无项为 null */
  tone: 'danger' | 'warning' | null
  /** 是否存在高优待处理项（danger 级异常或待审批），用于首屏优先级自动落点 */
  hasUrgent: boolean
}

export function summarizeAttention(summary: AttentionSummary | null | undefined): AttentionBadge {
  if (!summary) return { count: 0, tone: null, hasUrgent: false }
  const items = buildAttentionItems(summary)
  if (items.length === 0) return { count: 0, tone: null, hasUrgent: false }
  const hasDanger = items.some((item) => item.tone === 'danger')
  const hasPendingApprovals = items.some((item) => item.key === 'pendingApprovals')
  return {
    count: items.length,
    tone: hasDanger ? 'danger' : 'warning',
    hasUrgent: hasDanger || hasPendingApprovals,
  }
}

export function resolveInitialOpsTab(params: {
  routeTab?: unknown
  summary: AttentionSummary | null | undefined
  canViewPlatformOverview?: boolean
  hasTenant?: boolean
}): OpsTab {
  // P0：显式深链或刷新保留的 URL ?tab= 绝对优先（含旧 kpis 兼容）；非平台角色访问 platform 回退 daily
  const routeTab = normalizeOpsTab(params.routeTab)
  if (routeTab) {
    if (routeTab === 'platform' && params.canViewPlatformOverview === false) return 'daily'
    return routeTab
  }
  // 平台管理员/审计员未选定单租户时，默认直接进入全平台租户总览，避免白屏
  if (params.canViewPlatformOverview && params.hasTenant === false) return 'platform'
  // 默认首页固定落在今日运行（?tab=daily）；我的待办通过页签圆点角标提示异常
  return 'daily'
}
