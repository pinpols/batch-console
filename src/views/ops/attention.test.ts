import { describe, expect, it } from 'vitest'
import {
  buildAttentionItems,
  buildBaselineMetrics,
  isOnboardingDrawerRequested,
  normalizeOpsTab,
  resolveInitialOpsTab,
  summarizeAttention,
  type AttentionSummary,
} from './attention'

const quiet: AttentionSummary = {
  pendingApprovals: 0,
  openAlerts: 0,
  criticalAlerts: 0,
  failedJobs: 0,
  slaBreaches: 0,
  drainingWorkers: 0,
  offlineWorkers: 0,
  outboxRetryBacklog: 0,
  outboxDeliveryFailures: 0,
}

describe('buildAttentionItems', () => {
  it('全部为 0 时不产生待处理项', () => {
    expect(buildAttentionItems(quiet)).toEqual([])
  })

  it('只列出非零项，并按失败类在前、警示类在后排序', () => {
    const items = buildAttentionItems({
      ...quiet,
      openAlerts: 40,
      failedJobs: 1,
      pendingApprovals: 2,
      offlineWorkers: 1,
    })
    expect(items.map((item) => item.key)).toEqual([
      'failedJobs',
      'offlineWorkers',
      'pendingApprovals',
      'openAlerts',
    ])
    expect(items[0]).toMatchObject({ tone: 'danger', count: 1, action: { kind: 'failedJobs' } })
    expect(items[3]).toMatchObject({
      tone: 'warning',
      count: 40,
      action: { kind: 'route', path: '/observability/alerts?status=OPEN' },
    })
  })

  it('严重告警单独成项，普通告警只计余下部分', () => {
    const items = buildAttentionItems({ ...quiet, openAlerts: 5, criticalAlerts: 2 })
    expect(items.map((item) => [item.key, item.count])).toEqual([
      ['criticalAlerts', 2],
      ['openAlerts', 3],
    ])
  })

  it('Outbox 重试积压携带与后端统计一致的多状态过滤参数', () => {
    const items = buildAttentionItems({ ...quiet, outboxRetryBacklog: 3 })
    expect(items).toEqual([
      {
        key: 'outboxRetryBacklog',
        tone: 'warning',
        count: 3,
        action: {
          kind: 'route',
          path: '/observability/outbox?tab=retry&status=WAITING,RUNNING,FAILED',
        },
      },
    ])
  })
})

describe('summarizeAttention', () => {
  it('空汇总或全 0 时不显示角标且无高优异常', () => {
    expect(summarizeAttention(null)).toEqual({ count: 0, tone: null, hasUrgent: false })
    expect(summarizeAttention(quiet)).toEqual({ count: 0, tone: null, hasUrgent: false })
  })

  it('按异常类目数计数而非明细累加，含 danger 项时呈红色高优', () => {
    expect(
      summarizeAttention({
        ...quiet,
        failedJobs: 7,
        offlineWorkers: 4,
        pendingApprovals: 3,
        openAlerts: 2198,
        outboxRetryBacklog: 2,
      }),
    ).toEqual({ count: 5, tone: 'danger', hasUrgent: true })
  })

  it('仅含待审批与普通告警时呈警示色但标记为高优需处理', () => {
    expect(
      summarizeAttention({
        ...quiet,
        pendingApprovals: 2,
        openAlerts: 15,
      }),
    ).toEqual({ count: 2, tone: 'warning', hasUrgent: true })
  })

  it('仅含低优警示积压时亮警示角标但不抢占首页落点', () => {
    expect(
      summarizeAttention({
        ...quiet,
        openAlerts: 2198,
        outboxRetryBacklog: 2,
        slaBreaches: 1,
        drainingWorkers: 1,
      }),
    ).toEqual({ count: 4, tone: 'warning', hasUrgent: false })
  })
})

describe('resolveInitialOpsTab', () => {
  it('URL 显式指定有效 tab 时最高优先，不被严重异常覆盖', () => {
    expect(
      resolveInitialOpsTab({
        routeTab: 'trend',
        summary: { ...quiet, criticalAlerts: 5, failedJobs: 3 },
      }),
    ).toBe('trend')
  })

  it('URL 指定无效 tab 时回退到默认首页今日运行', () => {
    expect(
      resolveInitialOpsTab({
        routeTab: 'unknown-tab',
        summary: { ...quiet, failedJobs: 1 },
      }),
    ).toBe('daily')
  })

  it('URL 带 onboarding=1 或旧 ?tab=onboarding 时识别为展开引导抽屉，底页仍默认停在今日运行', () => {
    expect(isOnboardingDrawerRequested({ onboarding: '1' })).toBe(true)
    expect(isOnboardingDrawerRequested({ tab: 'onboarding' })).toBe(true)
    expect(isOnboardingDrawerRequested({ tab: 'daily' })).toBe(false)
    expect(
      resolveInitialOpsTab({
        routeTab: 'onboarding',
        summary: { ...quiet, failedJobs: 2 },
      }),
    ).toBe('daily')
  })

  it('无显式 tab 参数时无论是否存在异常均默认落在今日运行', () => {
    expect(resolveInitialOpsTab({ summary: { ...quiet, offlineWorkers: 1 } })).toBe('daily')
    expect(resolveInitialOpsTab({ summary: { ...quiet, pendingApprovals: 1 } })).toBe('daily')
    expect(resolveInitialOpsTab({ summary: quiet })).toBe('daily')
    expect(
      resolveInitialOpsTab({
        summary: { ...quiet, openAlerts: 2198, outboxRetryBacklog: 2 },
      }),
    ).toBe('daily')
  })

  it('旧 URL 参数 ?tab=kpis 兼容映射到我的待办', () => {
    expect(normalizeOpsTab('kpis')).toBe('attention')
    expect(resolveInitialOpsTab({ routeTab: 'kpis', summary: quiet })).toBe('attention')
  })
})

describe('buildBaselineMetrics', () => {
  it('与待办项严格互补，合计完整覆盖全部 11 项且无重复', () => {
    const sample = {
      ...quiet,
      criticalAlerts: 3,
      failedJobs: 7,
      offlineWorkers: 4,
      pendingApprovals: 3,
      openAlerts: 2202,
      outboxRetryBacklog: 2,
      runningJobs: 2,
      onlineWorkers: 0,
    }
    const attention = buildAttentionItems(sample)
    const baseline = buildBaselineMetrics(sample)
    expect(attention).toHaveLength(6)
    expect(baseline).toHaveLength(5)
    expect(baseline.map((item) => item.key)).toEqual([
      'runningJobs',
      'onlineWorkers',
      'outboxDeliveryFailures',
      'slaBreaches',
      'drainingWorkers',
    ])
    expect(baseline[0]).toMatchObject({ key: 'runningJobs', count: 2, tone: 'info' })
    expect(baseline[1]).toMatchObject({ key: 'onlineWorkers', count: 0, tone: 'idle' })
  })

  it('全部正常时列出全部 11 项，在线 Worker 大于 0 时呈成功色', () => {
    const baseline = buildBaselineMetrics({ ...quiet, runningJobs: 0, onlineWorkers: 5 })
    expect(baseline).toHaveLength(11)
    expect(baseline[0].tone).toBe('idle')
    expect(baseline[1]).toMatchObject({ key: 'onlineWorkers', count: 5, tone: 'success' })
  })
})
