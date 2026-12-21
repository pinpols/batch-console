/**
 * UI 不变量巡检 Harness 的确定性无后端 Mock 层。
 *
 * 为桌面全路由、Hub 子页签与移动端 `/m/*` 提供稳定的有数据/徽标响应，
 * 使几何溢出、碰撞、暗黑嵌套、折叠无障碍与 axe 巡检无需启动真实后端即可快速执行。
 */
import type { Page, Route } from '@playwright/test'
import { adminMenus } from './app'
import { installE2eLocale } from './i18n'
import { FIXTURES, installMobileMocks } from './mobile-mocks'
import { seedBrowserStorage } from './storage'

const TENANT_ID = 'ta'

function ok(route: Route, data: unknown) {
  return route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ code: 'SUCCESS', message: 'ok', data }),
  })
}

function buildRows<T>(count: number, factory: (index: number) => T): T[] {
  return Array.from({ length: count }, (_, idx) => factory(idx))
}

export async function installUiHarnessMocks(
  page: Page,
  theme: 'light' | 'dark' = 'light',
): Promise<void> {
  await installE2eLocale(page)
  await seedBrowserStorage(page, {
    session: '1',
    tenantId: TENANT_ID,
    onboardingDone: '1',
    theme,
  })

  // 1. 兜底拦截：所有未命中的 Console API 返回合法空分页结构，避免页面报错或挂起
  await page.route('**/api/console/**', (route) => {
    const url = route.request().url()
    if (url.includes('/events') || url.includes('/stream')) {
      return route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: ': heartbeat\n\n',
      })
    }
    if (route.request().method() !== 'GET') {
      return ok(route, { success: true })
    }
    return ok(route, { items: [], total: 0, page: 1, pageSize: 15 })
  })

  // 2. 复用移动端既有 Mock，并补充连续已完成卡片以覆盖 Apple Wallet 叠卡校验
  await installMobileMocks(page, {
    approvals: [
      ...FIXTURES.approvals,
      {
        approvalNo: 'APR-2026-0003',
        approvalType: 'TENANT_CONFIG',
        actionType: 'UPDATE',
        approvalStatus: 'APPROVED',
        targetType: 'TENANT',
        targetId: TENANT_ID,
        requesterId: 'carol',
        createdAt: '2026-12-09T06:00:00Z',
      },
      {
        approvalNo: 'APR-2026-0004',
        approvalType: 'TENANT_CONFIG',
        actionType: 'UPDATE',
        approvalStatus: 'APPROVED',
        targetType: 'TENANT',
        targetId: TENANT_ID,
        requesterId: 'dave',
        createdAt: '2026-12-09T05:00:00Z',
      },
    ],
    instances: [
      ...FIXTURES.instances,
      {
        id: 1003,
        instanceNo: 'JI-1003',
        jobCode: 'JOB_OK_A',
        instanceStatus: 'SUCCESS',
        bizDate: '2026-12-10',
        triggerType: 'CRON',
        priority: 50,
        startedAt: '2026-12-10T01:00:00Z',
        finishedAt: '2026-12-10T01:02:00Z',
      },
      {
        id: 1004,
        instanceNo: 'JI-1004',
        jobCode: 'JOB_OK_B',
        instanceStatus: 'SUCCESS',
        bizDate: '2026-12-10',
        triggerType: 'CRON',
        priority: 50,
        startedAt: '2026-12-10T02:00:00Z',
        finishedAt: '2026-12-10T02:03:00Z',
      },
    ],
  })

  // 3. 身份、租户、维护态与高计数通知徽标（刻意使用 128 触发 99+ 以校验顶栏防重叠）
  await page.route('**/api/console/auth/me', (route) =>
    ok(route, {
      username: 'ui-harness-admin',
      displayName: 'UI Harness Admin',
      tenantId: TENANT_ID,
      authorities: ['ROLE_ADMIN'],
      capabilities: ['AI_ASSISTANT_USE', 'FORENSIC_EXPORT'],
      menus: adminMenus,
    }),
  )

  await page.route('**/api/console/tenants**', (route) =>
    ok(route, {
      items: [
        { tenantId: 'ta', tenantName: '核心清算租户 A', status: 'ACTIVE', createdAt: '2026-01-01T00:00:00Z' },
        { tenantId: 'tb', tenantName: '对账中心租户 B', status: 'ACTIVE', createdAt: '2026-01-02T00:00:00Z' },
      ],
      total: 2,
      page: 1,
      pageSize: 15,
    }),
  )

  await page.route('**/api/console/system/maintenance**', (route) =>
    ok(route, {
      enabled: false,
      writesFrozen: false,
      mode: 'NORMAL',
      announcement: '',
      affectedServices: [],
    }),
  )

  await page.route('**/api/console/notifications/unread-count**', (route) =>
    ok(route, { count: 128, unreadCount: 128 }),
  )

  await page.route('**/api/console/ai/conversations**', (route) =>
    ok(route, {
      items: [
        { id: 'conv-1', title: '排查日终结算作业失败原因', updatedAt: '2026-12-10T03:00:00Z' },
        { id: 'conv-2', title: '链路 Trace 异常定位复盘', updatedAt: '2026-12-10T02:00:00Z' },
        { id: 'conv-3', title: '今日 SLA 与告警趋势总结', updatedAt: '2026-12-10T01:00:00Z' },
      ],
      hasMore: false,
      nextCursor: null,
    }),
  )

  await page.route('**/api/console/ai/cost-summary**', (route) =>
    ok(route, {
      estimatedCostUsd: 0.42,
      reservedCostUsd: 0.05,
      monthlyBudgetUsd: 10,
      requestCount: 18,
      promptTokens: 12400,
      completionTokens: 6800,
    }),
  )

  await page.route('**/api/console/ai/capabilities**', (route) =>
    ok(route, { imageInput: true, persistenceEnabled: true }),
  )

  // 4. 典型列表与看板数据，保证表格、筛选栏、分页条与状态标签真实渲染
  await page.route('**/api/console/job-instances**', (route) =>
    ok(route, {
      items: buildRows(15, (idx) => ({
        id: 20000 + idx,
        instanceNo: `JI-20261210-${String(idx + 1).padStart(4, '0')}`,
        jobCode: `SETTLE_BATCH_JOB_${idx + 1}`,
        jobName: `日终批处理结算任务 ${idx + 1}`,
        instanceStatus: idx === 0 ? 'FAILED' : idx === 1 ? 'RUNNING' : 'SUCCESS',
        bizDate: '2026-12-10',
        triggerType: idx % 2 === 0 ? 'CRON' : 'MANUAL',
        workerGroup: 'default-pool',
        durationMs: 1200 + idx * 350,
        startedAt: '2026-12-10T01:10:00Z',
        finishedAt: idx === 1 ? null : '2026-12-10T01:12:30Z',
        traceId: `trc-20261210-000000000000000${idx}`,
      })),
      total: 42,
      page: 1,
      pageSize: 15,
    }),
  )

  await page.route('**/api/console/workflow-runs**', (route) =>
    ok(route, {
      items: buildRows(10, (idx) => ({
        id: 30000 + idx,
        runNo: `WFR-20261210-${String(idx + 1).padStart(4, '0')}`,
        workflowCode: `WF_DAILY_SETTLE_${idx + 1}`,
        workflowName: `日终清结算主流程 ${idx + 1}`,
        runStatus: idx === 0 ? 'FAILED' : idx === 1 ? 'RUNNING' : 'SUCCESS',
        bizDate: '2026-12-10',
        durationMs: 4200 + idx * 500,
        startedAt: '2026-12-10T02:00:00Z',
        finishedAt: idx === 1 ? null : '2026-12-10T02:05:10Z',
        traceId: `trc-wf-20261210-${idx}`,
      })),
      total: 25,
      page: 1,
      pageSize: 15,
    }),
  )

  await page.route('**/api/console/system/parameters**', (route) =>
    ok(route, {
      items: buildRows(8, (idx) => ({
        paramKey: `batch.scheduler.limit_${idx + 1}`,
        paramValue: idx === 0 ? '100' : `value-${idx + 1}`,
        description: `调度参数说明 ${idx + 1}`,
        updatedAt: '2026-12-10T03:00:00Z',
      })),
      total: 8,
      page: 1,
      pageSize: 15,
    }),
  )

  await page.route('**/api/console/api-keys**', (route) =>
    ok(
      route,
      buildRows(6, (idx) => ({
        id: 500 + idx,
        keyName: `ops-service-key-${idx + 1}`,
        keyPrefix: `bk_live_${idx + 1}a9f`,
        status: 'ACTIVE',
        scopes: 'READ,TRIGGER',
        expiresAt: idx === 0 ? '2026-12-12T00:00:00Z' : '2027-06-01T00:00:00Z',
        lastUsedAt: '2026-12-10T02:30:00Z',
        createdAt: '2026-06-01T00:00:00Z',
      })),
    ),
  )

  await page.route('**/api/console/scheduler/status**', (route) =>
    ok(route, { status: 'RUNNING', message: 'RUNNING' }),
  )

  await page.route('**/api/console/scheduler/snapshot/history**', (route) => ok(route, []))

  await page.route('**/api/console/scheduler/snapshot?*', (route) =>
    ok(route, {
      tenantId: TENANT_ID,
      generatedAt: '2026-12-10T04:00:00Z',
      policies: [],
      queues: [
        {
          queueCode: 'default',
          fairShareGroup: 'core',
          fairShareWeight: 10,
          maxRunningJobs: 10,
          maxRunningPartitions: 20,
          burstLimit: 2,
          effectiveMaxRunningJobs: 10,
          effectiveMaxRunningPartitions: 20,
          quotaResetPolicy: 'SLIDING_WINDOW',
          quotaBurstPeakBorrowed: 0,
          quotaBurstRemaining: 2,
          quotaResetWindowStartedAt: '2026-12-10T00:00:00Z',
          quotaResetWindowExpiresAt: '2026-12-10T23:59:59Z',
          groupSharedMaxRunningJobs: 10,
          activeJobs: 4,
          createdPartitions: 0,
          waitingPartitions: 1,
          readyPartitions: 0,
          runningPartitions: 8,
          retryingPartitions: 0,
          queuedPartitions: 1,
          activePartitions: 8,
          oldestWaitingSeconds: 12,
          waitingSharePermille: 100,
          bottleneckReason: 'NONE',
        },
      ],
      workers: [],
    }),
  )

  await page.route('**/api/console/dashboard/**', (route) =>
    ok(route, {
      tenantId: TENANT_ID,
      bizDate: '2026-12-10',
      summary: {
        totalJobs: 120,
        succeededJobs: 112,
        failedJobs: 2,
        runningJobs: 6,
        pendingApprovals: 2,
        firingAlerts: 1,
        slaRate: 98.5,
      },
      byStatus: [
        { status: 'SUCCESS', count: 112 },
        { status: 'RUNNING', count: 6 },
        { status: 'FAILED', count: 2 },
      ],
      dailyTrend: [],
      items: [],
      total: 0,
    }),
  )

  // 趋势页的环比和实时分桶契约与通用摘要不同，单独提供完整的图表输入。
  await page.route('**/api/console/dashboard/period-comparison?*', (route) => {
    const params = new URL(route.request().url()).searchParams
    return ok(route, {
      periodDays: Number(params.get('days')),
      jobTotal: { current: 120, previous: 110, delta: 10 },
      jobFailed: { current: 2, previous: 3, delta: -1 },
      alertTotal: { current: 1, previous: 1, delta: 0 },
      slaBreached: { current: 0, previous: 0, delta: 0 },
      slaAttainmentRate: { currentRate: 98.5, previousRate: 98, deltaPoints: 0.5 },
    })
  })
  await page.route('**/api/console/dashboard/realtime-trends?*', (route) => {
    const params = new URL(route.request().url()).searchParams
    return ok(route, {
      windowHours: Number(params.get('windowHours')),
      bucketMinutes: Number(params.get('bucketMinutes')),
      jobs: [],
      alerts: [],
      sla: [],
    })
  })
}
