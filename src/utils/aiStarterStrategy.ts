import type { ConsoleOpsSummaryResponse } from '@/types/console-api'
import type { SystemComponentStatus } from '@/api/system.status'
import type { AiGuideScene } from '@/utils/aiPageContext'

export type StarterSeverity = 'danger' | 'warning' | 'info' | 'healthy'
export type StarterIconKind =
  | 'outage'
  | 'job'
  | 'alert'
  | 'sla'
  | 'worker'
  | 'outbox'
  | 'approval'
  | 'health'
  | 'trace'
  | 'window'

export interface AiStarterLiveSignals {
  tenantId?: string
  opsSummary?: ConsoleOpsSummaryResponse | null
  systemComponents?: readonly SystemComponentStatus[]
  degradedSources?: readonly string[]
  maintenanceActive?: boolean
  /** 当前页面引导场景；匹配当前页的实时异常卡将获得优先级加权。 */
  scene?: AiGuideScene
  /** 本会话最近已点击的卡片 key；用于自动降权，优先露出下一张未探索卡片。 */
  recentlyClickedKeys?: readonly string[]
  /** 最多返回的卡组数量，默认 5。 */
  maxDeckSize?: number
}

const SCENE_BOOST_KEYS: Partial<Record<AiGuideScene, readonly string[]>> = {
  alerts: ['live-alerts'],
  outbox: ['live-outbox'],
  'job-instance': ['live-failed-jobs', 'live-sla', 'live-workers'],
  'workflow-run': ['live-failed-jobs', 'live-sla', 'live-outage'],
  trace: ['live-failed-jobs', 'live-alerts'],
  'ops-summary': ['live-outage', 'live-failed-jobs'],
}

const SCENE_PRIORITY_BOOST = 15
const RECENT_CLICK_PENALTY = 40

export interface RankedStarterCandidate {
  key: string
  priority: number
  severity: StarterSeverity
  icon: StarterIconKind
  isLive: boolean
  tagKey: string
  badgeKey?: string
  badgeParams?: Record<string, string | number>
  titleKey: string
  titleParams?: Record<string, string | number>
  descKey: string
  descParams?: Record<string, string | number>
  promptKey: string
  promptParams?: Record<string, string | number>
}

export interface StarterStrategyResult {
  statusTone: 'danger' | 'warning' | 'healthy'
  liveIssueCount: number
  hasLiveData: boolean
  deck: RankedStarterCandidate[]
}

/**
 * 基于当前租户实时运行指标与平台组件健康态，按严重度动态计算 AI 欢迎态推送卡队列。
 * 优先级：组件中断/失败作业/严重告警(P0) → SLA 超时/执行器离线/Outbox 积压/降级/待审批(P1) → 平稳巡检兜底(P2)。
 */
export function buildLiveStarterStrategy(
  signals?: AiStarterLiveSignals | null,
): StarterStrategyResult {
  const ops = signals?.opsSummary ?? null
  const components = signals?.systemComponents ?? []
  const degradedSources = signals?.degradedSources ?? []
  const maintenanceActive = Boolean(signals?.maintenanceActive)
  const hasLiveData = Boolean(ops || components.length > 0 || degradedSources.length > 0)

  const liveItems: RankedStarterCandidate[] = []

  const outageComponents = components.filter((c) => c.status === 'OUTAGE')
  const degradedComponents = components.filter((c) => c.status === 'DEGRADED')
  if (outageComponents.length > 0) {
    liveItems.push({
      key: 'live-outage',
      priority: 100,
      severity: 'danger',
      icon: 'outage',
      isLive: true,
      tagKey: 'aiChat.liveTagP0',
      badgeKey: 'aiChat.liveBadgeOutage',
      badgeParams: { count: outageComponents.length },
      titleKey: 'aiChat.liveOutageTitle',
      descKey: 'aiChat.liveOutageDesc',
      descParams: { names: outageComponents.map((c) => c.code).join(' / ') },
      promptKey: 'aiChat.liveOutagePrompt',
      promptParams: { names: outageComponents.map((c) => c.code).join('、') },
    })
  }

  const failedJobs = ops?.failedJobs ?? 0
  if (failedJobs > 0) {
    liveItems.push({
      key: 'live-failed-jobs',
      priority: 95,
      severity: 'danger',
      icon: 'job',
      isLive: true,
      tagKey: 'aiChat.liveTagP0',
      badgeKey: 'aiChat.liveBadgeFailedJobs',
      badgeParams: { count: failedJobs },
      titleKey: 'aiChat.liveFailedJobsTitle',
      descKey: 'aiChat.liveFailedJobsDesc',
      descParams: { count: failedJobs },
      promptKey: 'aiChat.liveFailedJobsPrompt',
      promptParams: { count: failedJobs },
    })
  }

  const criticalAlerts = ops?.criticalAlerts ?? 0
  const openAlerts = ops?.openAlerts ?? 0
  if (criticalAlerts > 0 || openAlerts > 0) {
    const isCritical = criticalAlerts > 0
    liveItems.push({
      key: 'live-alerts',
      priority: isCritical ? 90 : 78,
      severity: isCritical ? 'danger' : 'warning',
      icon: 'alert',
      isLive: true,
      tagKey: isCritical ? 'aiChat.liveTagP0' : 'aiChat.liveTagP1',
      badgeKey: isCritical ? 'aiChat.liveBadgeCriticalAlerts' : 'aiChat.liveBadgeOpenAlerts',
      badgeParams: { critical: criticalAlerts, open: openAlerts },
      titleKey: 'aiChat.liveAlertsTitle',
      descKey: 'aiChat.liveAlertsDesc',
      descParams: { critical: criticalAlerts, open: openAlerts },
      promptKey: 'aiChat.liveAlertsPrompt',
      promptParams: { open: openAlerts, critical: criticalAlerts },
    })
  }

  const slaBreaches = ops?.slaBreaches ?? 0
  if (slaBreaches > 0) {
    liveItems.push({
      key: 'live-sla',
      priority: 85,
      severity: 'danger',
      icon: 'sla',
      isLive: true,
      tagKey: 'aiChat.liveTagP0',
      badgeKey: 'aiChat.liveBadgeSla',
      badgeParams: { count: slaBreaches },
      titleKey: 'aiChat.liveSlaTitle',
      descKey: 'aiChat.liveSlaDesc',
      descParams: { count: slaBreaches },
      promptKey: 'aiChat.liveSlaPrompt',
      promptParams: { count: slaBreaches },
    })
  }

  const offlineWorkers = ops?.offlineWorkers ?? 0
  const onlineWorkers = ops?.onlineWorkers ?? 0
  const drainingWorkers = ops?.drainingWorkers ?? 0
  if (offlineWorkers > 0) {
    liveItems.push({
      key: 'live-workers',
      priority: onlineWorkers === 0 ? 88 : 74,
      severity: onlineWorkers === 0 ? 'danger' : 'warning',
      icon: 'worker',
      isLive: true,
      tagKey: onlineWorkers === 0 ? 'aiChat.liveTagP0' : 'aiChat.liveTagP1',
      badgeKey: 'aiChat.liveBadgeWorkers',
      badgeParams: { online: onlineWorkers, offline: offlineWorkers },
      titleKey: 'aiChat.liveWorkersTitle',
      descKey: 'aiChat.liveWorkersDesc',
      descParams: { online: onlineWorkers, offline: offlineWorkers },
      promptKey: 'aiChat.liveWorkersPrompt',
      promptParams: { online: onlineWorkers, offline: offlineWorkers },
    })
  } else if (ops != null && onlineWorkers === 0 && drainingWorkers > 0) {
    // 全部执行器处于排空态且无离线执行器时，展示准确的排空文案，避免误导性的「在线 0 · 离线 0」
    liveItems.push({
      key: 'live-workers',
      priority: 88,
      severity: 'danger',
      icon: 'worker',
      isLive: true,
      tagKey: 'aiChat.liveTagP0',
      badgeKey: 'aiChat.liveBadgeWorkersDraining',
      badgeParams: { draining: drainingWorkers },
      titleKey: 'aiChat.liveWorkersDrainingTitle',
      descKey: 'aiChat.liveWorkersDrainingDesc',
      descParams: { draining: drainingWorkers },
      promptKey: 'aiChat.liveWorkersDrainingPrompt',
      promptParams: { draining: drainingWorkers },
    })
  }

  const outboxFailures = ops?.outboxDeliveryFailures ?? 0
  const outboxBacklog = ops?.outboxRetryBacklog ?? 0
  if (outboxFailures > 0 || outboxBacklog > 0) {
    liveItems.push({
      key: 'live-outbox',
      priority: outboxFailures > 0 ? 76 : 68,
      severity: 'warning',
      icon: 'outbox',
      isLive: true,
      tagKey: 'aiChat.liveTagP1',
      badgeKey: 'aiChat.liveBadgeOutbox',
      badgeParams: { failures: outboxFailures, backlog: outboxBacklog },
      titleKey: 'aiChat.liveOutboxTitle',
      descKey: 'aiChat.liveOutboxDesc',
      descParams: { failures: outboxFailures, backlog: outboxBacklog },
      promptKey: 'aiChat.liveOutboxPrompt',
      promptParams: { failures: outboxFailures, backlog: outboxBacklog },
    })
  }

  if (degradedComponents.length > 0 || degradedSources.length > 0 || maintenanceActive) {
    const names = Array.from(
      new Set([...degradedComponents.map((c) => c.code), ...degradedSources]),
    )
    liveItems.push({
      key: 'live-degraded',
      priority: 72,
      severity: 'warning',
      icon: 'outage',
      isLive: true,
      tagKey: 'aiChat.liveTagP1',
      badgeKey: maintenanceActive ? 'aiChat.liveBadgeMaintenance' : 'aiChat.liveBadgeDegraded',
      badgeParams: { count: Math.max(1, names.length) },
      titleKey: 'aiChat.liveDegradedTitle',
      descKey: 'aiChat.liveDegradedDesc',
      descParams: { names: names.join(' / ') || 'console' },
      promptKey: 'aiChat.liveDegradedPrompt',
      promptParams: { names: names.join('、') || '核心服务' },
    })
  }

  const pendingApprovals = ops?.pendingApprovals ?? 0
  if (pendingApprovals > 0) {
    liveItems.push({
      key: 'live-approvals',
      priority: 60,
      severity: 'info',
      icon: 'approval',
      isLive: true,
      tagKey: 'aiChat.liveTagP1',
      badgeKey: 'aiChat.liveBadgeApprovals',
      badgeParams: { count: pendingApprovals },
      titleKey: 'aiChat.liveApprovalsTitle',
      descKey: 'aiChat.liveApprovalsDesc',
      descParams: { count: pendingApprovals },
      promptKey: 'aiChat.liveApprovalsPrompt',
      promptParams: { count: pendingApprovals },
    })
  }

  const boostedKeys = new Set(signals?.scene ? (SCENE_BOOST_KEYS[signals.scene] ?? []) : [])
  const clickedKeys = new Set(signals?.recentlyClickedKeys ?? [])
  const rankScore = (item: RankedStarterCandidate) =>
    item.priority +
    (boostedKeys.has(item.key) ? SCENE_PRIORITY_BOOST : 0) -
    (clickedKeys.has(item.key) ? RECENT_CLICK_PENALTY : 0)

  liveItems.sort((a, b) => rankScore(b) - rankScore(a) || b.priority - a.priority)

  const liveIssueCount = liveItems.length
  const statusTone: 'danger' | 'warning' | 'healthy' = liveItems.some(
    (item) => item.severity === 'danger',
  )
    ? 'danger'
    : liveItems.length > 0
      ? 'warning'
      : 'healthy'

  // 无实时异常时，推送平稳巡检卡（不预设“昨晚没跑完”的负向假设）
  const healthyRoutine: RankedStarterCandidate[] = [
    {
      key: 'routine-health',
      priority: 30,
      severity: 'healthy',
      icon: 'health',
      isLive: hasLiveData,
      tagKey: 'aiChat.liveTagRoutine',
      badgeKey: ops ? 'aiChat.liveBadgeHealthy' : undefined,
      badgeParams: ops
        ? { running: ops.runningJobs ?? 0, workers: ops.onlineWorkers ?? 0 }
        : undefined,
      titleKey: 'aiChat.routineHealthTitle',
      descKey: 'aiChat.routineHealthDesc',
      promptKey: 'aiChat.routineHealthPrompt',
    },
    {
      key: 'routine-trace',
      priority: 20,
      severity: 'info',
      icon: 'trace',
      isLive: false,
      tagKey: 'aiChat.liveTagRoutine',
      titleKey: 'aiChat.starterTraceTitle',
      descKey: 'aiChat.starterTraceDesc',
      promptKey: 'aiChat.starterTracePrompt',
    },
    {
      key: 'routine-window',
      priority: 10,
      severity: 'info',
      icon: 'window',
      isLive: false,
      tagKey: 'aiChat.liveTagRoutine',
      titleKey: 'aiChat.starterWindowTitle',
      descKey: 'aiChat.starterWindowDesc',
      promptKey: 'aiChat.starterWindowPrompt',
    },
  ]

  healthyRoutine.sort((a, b) => rankScore(b) - rankScore(a) || b.priority - a.priority)
  const deckLimit = Math.max(1, signals?.maxDeckSize ?? 5)
  const deck = liveItems.length > 0 ? liveItems.slice(0, deckLimit) : healthyRoutine
  return {
    statusTone,
    liveIssueCount,
    hasLiveData,
    deck,
  }
}
