import { describe, expect, it } from 'vitest'
import { buildLiveStarterStrategy } from './aiStarterStrategy'

const healthyOps = {
  tenantId: 'ta',
  pendingApprovals: 0,
  openAlerts: 0,
  criticalAlerts: 0,
  runningJobs: 3,
  failedJobs: 0,
  slaBreaches: 0,
  onlineWorkers: 5,
  drainingWorkers: 0,
  offlineWorkers: 0,
  outboxRetryBacklog: 0,
  outboxDeliveryFailures: 0,
}

describe('buildLiveStarterStrategy', () => {
  it('按 P0 到 P1 严重度对实时异常打分排序', () => {
    const result = buildLiveStarterStrategy({
      tenantId: 'ta',
      opsSummary: {
        ...healthyOps,
        failedJobs: 2,
        criticalAlerts: 1,
        openAlerts: 4,
        offlineWorkers: 3,
        pendingApprovals: 2,
      },
      systemComponents: [
        {
          code: 'orchestrator',
          group: 'CONTROL_PLANE',
          status: 'OUTAGE',
          circuitBreakerState: 'OPEN',
          activeCount: null,
          totalCount: null,
          checkedAt: '2026-12-11T10:00:00Z',
        },
      ],
    })

    expect(result.statusTone).toBe('danger')
    expect(result.liveIssueCount).toBe(5)
    expect(result.deck.map((item) => item.key)).toEqual([
      'live-outage',
      'live-failed-jobs',
      'live-alerts',
      'live-workers',
      'live-approvals',
    ])
  })

  it('存在非致命阻塞时给出 warning 脉搏并按优先级排序', () => {
    const result = buildLiveStarterStrategy({
      tenantId: 'ta',
      opsSummary: {
        ...healthyOps,
        openAlerts: 2,
        outboxRetryBacklog: 6,
      },
    })

    expect(result.statusTone).toBe('warning')
    expect(result.liveIssueCount).toBe(2)
    expect(result.deck.map((item) => item.key)).toEqual(['live-alerts', 'live-outbox'])
  })

  it('所有指标平稳时返回 healthy 脉搏与例行巡检卡，不硬推负向故障假设', () => {
    const result = buildLiveStarterStrategy({
      tenantId: 'ta',
      opsSummary: healthyOps,
    })

    expect(result.statusTone).toBe('healthy')
    expect(result.liveIssueCount).toBe(0)
    expect(result.deck).toHaveLength(3)
    expect(result.deck[0].key).toBe('routine-health')
    expect(result.deck[0].badgeParams).toEqual({ running: 3, workers: 5 })
  })

  it('按当前页面 scene 加权置顶对应异常卡，并对本会话已点击卡片自动降权', () => {
    const onAlertsPage = buildLiveStarterStrategy({
      tenantId: 'ta',
      scene: 'alerts',
      opsSummary: {
        ...healthyOps,
        failedJobs: 2,
        criticalAlerts: 1,
        openAlerts: 3,
      },
    })
    // live-alerts (90 + 15 = 105) 高于 live-failed-jobs (95)
    expect(onAlertsPage.deck[0].key).toBe('live-alerts')

    const afterClicked = buildLiveStarterStrategy({
      tenantId: 'ta',
      scene: 'alerts',
      recentlyClickedKeys: ['live-alerts'],
      opsSummary: {
        ...healthyOps,
        failedJobs: 2,
        criticalAlerts: 1,
        openAlerts: 3,
      },
    })
    // 已点击的 live-alerts (105 - 40 = 65) 降到 live-failed-jobs (95) 之后
    expect(afterClicked.deck[0].key).toBe('live-failed-jobs')
    expect(afterClicked.deck[1].key).toBe('live-alerts')
  })

  it('全部执行器排空（online=0, offline=0, draining>0）时输出排空文案而非误导性的 0/0', () => {
    const result = buildLiveStarterStrategy({
      tenantId: 'ta',
      opsSummary: {
        ...healthyOps,
        onlineWorkers: 0,
        offlineWorkers: 0,
        drainingWorkers: 3,
      },
    })

    expect(result.statusTone).toBe('danger')
    expect(result.deck).toHaveLength(1)
    expect(result.deck[0]).toMatchObject({
      key: 'live-workers',
      severity: 'danger',
      tagKey: 'aiChat.liveTagP0',
      badgeKey: 'aiChat.liveBadgeWorkersDraining',
      badgeParams: { draining: 3 },
      titleKey: 'aiChat.liveWorkersDrainingTitle',
      descKey: 'aiChat.liveWorkersDrainingDesc',
      descParams: { draining: 3 },
      promptKey: 'aiChat.liveWorkersDrainingPrompt',
      promptParams: { draining: 3 },
    })
  })
})
