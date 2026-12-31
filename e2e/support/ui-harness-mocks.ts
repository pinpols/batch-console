/**
 * UI 不变量巡检 Harness 的确定性无后端 Mock 层。
 *
 * 为桌面全路由、Hub 子页签与移动端 `/m/*` 提供稳定的有数据/徽标响应，
 * 使几何溢出、碰撞、暗黑嵌套、折叠无障碍与 axe 巡检无需启动真实后端即可快速执行。
 */
import type { Page, Route } from '@playwright/test'
import { adminMenus } from './app'
import { installE2eLocale, type E2eLocale } from './i18n'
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

export interface UiHarnessMockOptions {
  locale?: E2eLocale
  density?: 'comfortable' | 'compact'
  /** 仅移动端巡检启用全入口列表/详情 Mock，避免改变桌面代表页既有夹具数据 */
  mobileFixtures?: boolean
  /** 覆盖租户上下文（传 '' 可复现无租户 + NoTenantBanner 场景） */
  tenantId?: string
  /** 记录无租户态意外发出的租户作用域 API 请求路径 */
  onTenantScopedRequest?: (pathname: string) => void
}

const TENANT_SCOPED_API_PREFIXES = [
  '/api/console/queues',
  '/api/console/batch-windows',
  '/api/console/calendars',
  '/api/console/quota-policies',
  '/api/console/queries/job-definitions',
  '/api/console/scheduler/snapshot',
]

function isTenantScopedPath(pathname: string): boolean {
  return TENANT_SCOPED_API_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
}

export async function installUiHarnessMocks(
  page: Page,
  theme: 'light' | 'dark' = 'light',
  options: UiHarnessMockOptions = {},
): Promise<void> {
  const effectiveTenantId = options.tenantId ?? TENANT_ID
  const isNoTenantMode = effectiveTenantId === ''

  await installE2eLocale(page, options.locale)
  const storage: Parameters<typeof seedBrowserStorage>[1] = {
    session: '1',
    tenantId: effectiveTenantId,
    onboardingDone: '1',
    theme,
  }
  if (options.density) storage.contentDensity = options.density
  await seedBrowserStorage(page, storage)

  // 1. 兜底拦截：所有未命中的 Console API 返回合法空分页结构，避免页面报错或挂起
  await page.route('**/api/console/**', (route) => {
    const reqUrl = new URL(route.request().url())
    if (isNoTenantMode && isTenantScopedPath(reqUrl.pathname)) {
      options.onTenantScopedRequest?.(reqUrl.pathname)
      return route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 'TENANT_REQUIRED',
          message: 'tenantId is required',
          data: null,
        }),
      })
    }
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

  // 2.1 时刻轨道按请求业务日返回多泳道且互不重叠的实例，避免跨日旧夹具堆叠在同一坐标。
  await page.route('**/api/console/queries/instances*', (route) => {
    const url = new URL(route.request().url())
    if (url.pathname !== '/api/console/queries/instances') {
      return ok(route, FIXTURES.instances[0])
    }
    const bizDate = url.searchParams.get('bizDate') ?? ''
    if (!bizDate) {
      return ok(route, {
        items: FIXTURES.instances,
        total: FIXTURES.instances.length,
        page: 1,
        pageSize: 20,
      })
    }
    const items = [
      {
        id: 1001,
        tenantId: TENANT_ID,
        instanceNo: 'JI-1001',
        jobCode: 'JOB_DEMO',
        instanceStatus: 'FAILED',
        bizDate,
        triggerType: 'MANUAL',
        priority: 50,
        workerGroup: 'default-pool',
        startedAt: `${bizDate}T02:00:00`,
        finishedAt: `${bizDate}T03:30:00`,
      },
      {
        id: 1003,
        tenantId: TENANT_ID,
        instanceNo: 'JI-1003',
        jobCode: 'JOB_OK_A',
        instanceStatus: 'SUCCESS',
        bizDate,
        triggerType: 'CRON',
        priority: 50,
        workerGroup: 'default-pool',
        startedAt: `${bizDate}T06:00:00`,
        finishedAt: `${bizDate}T07:00:00`,
      },
      {
        id: 1002,
        tenantId: TENANT_ID,
        instanceNo: 'JI-1002',
        jobCode: 'JOB_DEMO2',
        instanceStatus: 'RUNNING',
        bizDate,
        triggerType: 'CRON',
        priority: 60,
        workerGroup: 'settle-pool',
        startedAt: `${bizDate}T00:00:00`,
        finishedAt: null,
      },
      {
        id: 1004,
        tenantId: TENANT_ID,
        instanceNo: 'JI-1004',
        jobCode: 'JOB_OK_B',
        instanceStatus: 'SUCCESS',
        bizDate,
        triggerType: 'CRON',
        priority: 50,
        workerGroup: 'settle-pool',
        startedAt: `${bizDate}T08:00:00`,
        finishedAt: `${bizDate}T09:00:00`,
      },
    ]
    return ok(route, { items, total: items.length, page: 1, pageSize: 200 })
  })

  // 3. 身份、租户、维护态与高计数通知徽标（刻意使用 128 触发 99+ 以校验顶栏防重叠）
  await page.route('**/api/console/auth/me', (route) =>
    ok(route, {
      username: 'ui-harness-admin',
      displayName: 'UI Harness Admin',
      tenantId: effectiveTenantId,
      authorities: ['ROLE_ADMIN'],
      capabilities: ['AI_ASSISTANT_USE', 'FORENSIC_EXPORT'],
      menus: adminMenus,
    }),
  )

  await page.route('**/api/console/tenants**', (route) =>
    ok(route, {
      items: [
        {
          tenantId: 'ta',
          tenantName: '核心清算租户 A',
          status: 'ACTIVE',
          createdAt: '2026-01-01T00:00:00Z',
        },
        {
          tenantId: 'tb',
          tenantName: '对账中心租户 B',
          status: 'ACTIVE',
          createdAt: '2026-01-02T00:00:00Z',
        },
      ],
      total: 2,
      page: 1,
      pageSize: 15,
    }),
  )

  await page.route('**/api/console/system/maintenance**', (route) =>
    ok(route, {
      enabled: false,
      active: false,
      writesFrozen: false,
      readOnly: true,
      mode: 'NORMAL',
      message: null,
      announcement: '',
      etaAt: null,
      startsAt: null,
      affectedServices: [],
      version: 1,
      updatedAt: '2026-12-10T03:00:00Z',
    }),
  )

  await page.route('**/api/console/admin/system/maintenance**', (route) =>
    ok(route, {
      enabled: false,
      active: false,
      readOnly: true,
      message: null,
      etaAt: null,
      startsAt: null,
      affectedServices: [],
      version: 1,
      updatedAt: '2026-12-10T03:00:00Z',
    }),
  )

  // 3.1 桌面代表页补充夹具：作业定义、治理队列/窗口/日历、Worker 列表与指纹摘要
  await page.route('**/api/console/queries/job-definitions*', (route) => {
    const reqUrl = new URL(route.request().url())
    if (isNoTenantMode) {
      options.onTenantScopedRequest?.(reqUrl.pathname)
      return route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 'TENANT_REQUIRED',
          message: 'tenantId is required',
          data: null,
        }),
      })
    }
    if (reqUrl.pathname.endsWith('/codes')) {
      return ok(
        route,
        buildRows(6, (idx) => ({
          code: `SETTLE_BATCH_JOB_${idx + 1}`,
          name: `日终结算作业 ${idx + 1}`,
        })),
      )
    }
    return ok(route, {
      items: buildRows(10, (idx) => ({
        id: 40000 + idx,
        tenantId: effectiveTenantId,
        jobCode: `SETTLE_BATCH_JOB_${idx + 1}`,
        jobName: `日终清结算核心作业 ${idx + 1}`,
        jobType: idx % 2 === 0 ? 'PARTITIONED' : 'SIMPLE',
        workerGroup: idx % 2 === 0 ? 'default-pool' : 'settle-pool',
        queueCode: 'default',
        triggerMode: 'CRON',
        cronExpr: '0 0 2 * * ?',
        enabled: idx !== 3,
        version: idx + 1,
        updatedAt: '2026-12-10T03:00:00Z',
      })),
      total: 10,
      page: 1,
      pageSize: 15,
    })
  })

  await page.route('**/api/console/workers/fingerprints*', (route) => {
    const reqUrl = new URL(route.request().url())
    if (reqUrl.pathname.endsWith('/summary')) {
      return ok(route, [
        { buildId: '2026.12.30-a1b2c3d', sdkVersion: '1.4.2', count: 3 },
        { buildId: '2026.12.28-f9e8d7c', sdkVersion: '1.4.1', count: 1 },
      ])
    }
    return ok(route, [
      {
        workerCode: 'worker-settle-01',
        status: 'ONLINE',
        buildId: '2026.12.30-a1b2c3d',
        sdkVersion: '1.4.2',
        processId: '10421',
        heartbeatAt: '2026-12-10T04:00:00Z',
      },
      {
        workerCode: 'worker-settle-02',
        status: 'ONLINE',
        buildId: '2026.12.30-a1b2c3d',
        sdkVersion: '1.4.2',
        processId: '10422',
        heartbeatAt: '2026-12-10T04:00:00Z',
      },
      {
        workerCode: 'worker-settle-03',
        status: 'DRAINING',
        buildId: '2026.12.28-f9e8d7c',
        sdkVersion: '1.4.1',
        processId: '9821',
        heartbeatAt: '2026-12-10T03:59:30Z',
      },
    ])
  })

  await page.route('**/api/console/queries/workers*', (route) =>
    ok(route, {
      items: [
        {
          id: 1,
          tenantId: effectiveTenantId || TENANT_ID,
          workerCode: 'worker-node-001-with-long-identifier',
          workerGroup: 'default-pool',
          capabilityTags: 'sql,file',
          status: 'ONLINE',
          heartbeatAt: '2026-12-10T04:00:00Z',
          currentLoad: 2,
        },
        {
          id: 2,
          tenantId: effectiveTenantId || TENANT_ID,
          workerCode: 'worker-node-002',
          workerGroup: 'default-pool',
          capabilityTags: 'sql',
          status: 'OFFLINE',
          heartbeatAt: '2026-12-10T03:40:00Z',
          currentLoad: 0,
        },
      ],
      total: 2,
      page: 1,
      pageSize: 200,
    }),
  )

  for (const govPath of [
    '/api/console/queues',
    '/api/console/batch-windows',
    '/api/console/calendars',
  ]) {
    await page.route(`**${govPath}*`, (route) => {
      const reqUrl = new URL(route.request().url())
      if (isNoTenantMode) {
        options.onTenantScopedRequest?.(reqUrl.pathname)
        return route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({
            code: 'TENANT_REQUIRED',
            message: 'tenantId is required',
            data: null,
          }),
        })
      }
      if (govPath.endsWith('/queues')) {
        return ok(route, [
          {
            id: 1,
            tenantId: effectiveTenantId,
            queueCode: 'default',
            queueName: '默认核心队列',
            fairShareGroup: 'core',
            fairShareWeight: 10,
            maxRunningJobs: 10,
            maxRunningPartitions: 20,
            burstLimit: 2,
            enabled: true,
          },
        ])
      }
      if (govPath.endsWith('/batch-windows')) {
        return ok(route, [
          {
            id: 1,
            tenantId: effectiveTenantId,
            windowCode: 'EOD_WINDOW',
            windowName: '日终批处理窗口',
            timezone: 'Asia/Shanghai',
            startTime: '22:00:00',
            endTime: '06:00:00',
            allowCrossDay: true,
            enabled: true,
          },
        ])
      }
      return ok(route, [
        {
          id: 1,
          tenantId: effectiveTenantId,
          calendarCode: 'CN_WORKDAY',
          calendarName: '中国银行间工作日历',
          timezone: 'Asia/Shanghai',
          weekendDays: '6,7',
          enabled: true,
        },
      ])
    })
  }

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
        instanceNo:
          idx === 14
            ? 'JI-20261210-VERY-LONG-INSTANCE-NO-00000000000000000015'
            : `JI-20261210-${String(idx + 1).padStart(4, '0')}`,
        jobCode:
          idx === 14
            ? 'SETTLE_BATCH_JOB_VERY_LONG_CODE_EXTENDED_0015'
            : `SETTLE_BATCH_JOB_${idx + 1}`,
        jobName:
          idx === 14
            ? '日终批处理结算任务超长名称用于验证长文本截断与列宽预算不会挤压相邻列或操作按钮'
            : `日终批处理结算任务 ${idx + 1}`,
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

  await page.route('**/api/console/scheduler/snapshot/history**', (route) => {
    const reqUrl = new URL(route.request().url())
    if (isNoTenantMode) {
      options.onTenantScopedRequest?.(reqUrl.pathname)
      return route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 'TENANT_REQUIRED',
          message: 'tenantId is required',
          data: null,
        }),
      })
    }
    return ok(route, [])
  })

  await page.route('**/api/console/scheduler/snapshot?*', (route) => {
    const reqUrl = new URL(route.request().url())
    if (isNoTenantMode) {
      options.onTenantScopedRequest?.(reqUrl.pathname)
      return route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 'TENANT_REQUIRED',
          message: 'tenantId is required',
          data: null,
        }),
      })
    }
    return ok(route, {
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
    })
  })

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

  // 全量 Harness 覆盖的列表/治理接口按真实响应形状返回，避免被兜底分页对象污染。
  await page.route('**/api/console/config/releases**', (route) => ok(route, []))
  await page.route('**/api/console/ops/triggers**', (route) => ok(route, []))
  await page.route('**/api/console/ops/diagnosis-harness/summary**', (route) =>
    ok(route, {
      month: '2026-12',
      cost: {
        month: '2026-12',
        requestCount: 18,
        promptTokens: 12400,
        completionTokens: 6800,
        estimatedCostUsd: 0.42,
        reservedCostUsd: 0.05,
        monthlyBudgetUsd: 10,
        costBasis: 'ESTIMATE',
      },
      feedback: {
        totalFeedback: 4,
        helpfulCount: 3,
        notHelpfulCount: 1,
        helpfulRate: 0.75,
        modelInvokedCount: 4,
        degradedCount: 0,
        byScenario: [
          {
            scenario: 'JOB_FAILED',
            totalFeedback: 4,
            helpfulCount: 3,
            notHelpfulCount: 1,
            modelInvokedCount: 4,
            degradedCount: 0,
          },
        ],
        topReasons: [],
      },
      audit: {
        totalEvents: 6,
        approvedCount: 5,
        rejectedCount: 1,
        failedCount: 0,
        byDecision: [
          { decision: 'APPROVED', count: 5 },
          { decision: 'REJECTED', count: 1 },
        ],
      },
    }),
  )

  // R0 代表性夹具：原子节点参数/安全闸与操作审计行，覆盖 JSON 预览与标准列表列宽/分页校验。
  await page.route('**/api/console/atomic-task-types/schema', (route) =>
    ok(route, [
      {
        taskType: 'sql',
        displayName: 'SQL 执行',
        enabledByDefault: true,
        parameters: [
          { name: 'sql', type: 'string', required: true, description: '待执行 SQL 语句' },
          { name: 'timeoutSeconds', type: 'integer', required: false, description: '执行超时秒数' },
          { name: 'params', type: 'list', required: false, description: '绑定参数列表' },
        ],
        securityGates: [
          { field: 'sql.whitelist', meaning: '仅允许白名单表与语句类型' },
          { field: 'tenant.isolation', meaning: '按租户隔离执行上下文' },
        ],
      },
      {
        taskType: 'shell',
        displayName: 'Shell 执行',
        enabledByDefault: false,
        parameters: [
          { name: 'command', type: 'string', required: true, description: 'Shell 命令' },
          { name: 'cwd', type: 'string', required: false, description: '工作目录' },
        ],
        securityGates: [{ field: 'command.whitelist', meaning: '命令白名单校验' }],
      },
      {
        taskType: 'stored_proc',
        displayName: '存储过程',
        enabledByDefault: true,
        parameters: [{ name: 'procedure', type: 'string', required: true, description: '过程名' }],
        securityGates: [{ field: 'schema.allowlist', meaning: 'Schema 白名单' }],
      },
      {
        taskType: 'http',
        displayName: 'HTTP 调用',
        enabledByDefault: true,
        parameters: [
          { name: 'url', type: 'string', required: true, description: '请求地址' },
          { name: 'body', type: 'map', required: false, description: '请求体' },
        ],
        securityGates: [{ field: 'host.allowlist', meaning: '目标主机白名单' }],
      },
    ]),
  )

  await page.route('**/api/console/queries/operation-audits**', (route) =>
    ok(route, {
      items: buildRows(15, (idx) => ({
        id: 70000 + idx,
        tenantId: TENANT_ID,
        action:
          idx % 3 === 0
            ? 'JOB_DEFINITION_UPDATE'
            : idx % 3 === 1
              ? 'APPROVAL_APPROVE'
              : 'TENANT_CONFIG_UPDATE',
        aggregateType: idx % 3 === 0 ? 'job_instance' : idx % 3 === 1 ? 'approval' : 'tenant',
        aggregateId:
          idx === 14
            ? 'AGG-20261210-VERY-LONG-AGGREGATE-IDENTIFIER-000000000015'
            : `AGG-20261210-${String(idx + 1).padStart(4, '0')}`,
        operatorId:
          idx === 14
            ? 'ops-operator-with-very-long-account-name-000015'
            : `ops-operator-${idx + 1}`,
        operatorRole: 'ROLE_ADMIN',
        result: idx % 5 === 0 ? 'FAILED' : 'SUCCESS',
        traceId:
          idx === 14
            ? 'trc-audit-20261210-VERY-LONG-TRACE-IDENTIFIER-000000000015'
            : `trc-audit-20261210-${String(idx + 1).padStart(4, '0')}`,
        params: JSON.stringify({ source: 'ui-harness', index: idx + 1 }),
        createdAt: '2026-12-10T03:20:00Z',
      })),
      total: 42,
      pageNo: 1,
      pageSize: 15,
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
  if (options.mobileFixtures) {
    // 2.1 移动端全入口数据：概览、每日进度、告警、工作流运行/进度/图、日志、Worker、详情与状态页
    await page.route('**/api/console/ops/summary**', (route) =>
      ok(route, {
        tenantId: TENANT_ID,
        pendingApprovals: 3,
        openAlerts: 120,
        criticalAlerts: 2,
        runningJobs: 4,
        failedJobs: 1,
        slaBreaches: 1,
        onlineWorkers: 2,
        drainingWorkers: 1,
        offlineWorkers: 0,
        outboxRetryBacklog: 2,
        outboxDeliveryFailures: 1,
        activeBizDate: '2026-12-10',
        bizDateTotalJobs: 18,
        openBatchDayCount: 1,
      }),
    )

    await page.route('**/api/console/dashboard/daily-progress**', (route) =>
      ok(route, {
        tenantId: TENANT_ID,
        bizDate: '2026-12-10',
        generatedAt: '2026-12-10T04:00:00Z',
        counts: [
          { scope: 'SCHEDULED_OCCURRENCE', status: 'SUCCESS', count: 8 },
          { scope: 'SCHEDULED_OCCURRENCE', status: 'FAILED', count: 1 },
          { scope: 'TRIGGER_REQUEST', status: 'SUCCESS', count: 9 },
          { scope: 'WORKFLOW_RUN', status: 'SUCCESS', count: 4 },
          { scope: 'WORKFLOW_RUN', status: 'RUNNING', count: 1 },
          { scope: 'JOB_INSTANCE', status: 'SUCCESS', count: 12 },
          { scope: 'JOB_INSTANCE', status: 'FAILED', count: 1 },
          { scope: 'JOB_INSTANCE', status: 'RUNNING', count: 2 },
          { scope: 'JOB_TASK', status: 'SUCCESS', count: 30 },
          { scope: 'JOB_TASK', status: 'RUNNING', count: 4 },
        ],
        coverage: { scheduledDefinitions: 9, uncoveredDefinitions: 0 },
      }),
    )

    await page.route('**/api/console/queries/alerts*', (route) => {
      const url = new URL(route.request().url())
      const pageSize = Number(url.searchParams.get('pageSize') || 20)
      const status = url.searchParams.get('status')
      const items = [
        {
          id: 501,
          tenantId: TENANT_ID,
          serviceName: 'batch-orchestrator',
          alertType: 'JOB_FAILED',
          severity: 'CRITICAL',
          title: '日终结算作业失败',
          detailJson: '{}',
          dedupFingerprint: 'fp-job-failed',
          occurrenceCount: 3,
          firstSeenAt: '2026-12-10T03:00:00Z',
          lastSeenAt: '2026-12-10T03:30:00Z',
          traceId: '0123456789abcdef0123456789abcdef',
          status: 'OPEN',
          createdAt: '2026-12-10T03:00:00Z',
          updatedAt: '2026-12-10T03:30:00Z',
        },
      ].filter((item) => !status || item.status === status)
      return ok(route, {
        items: pageSize === 1 ? items.slice(0, 1) : items,
        total: 120,
        page: 1,
        pageSize,
      })
    })

    await page.route('**/api/console/queries/workflow-definitions*', (route) =>
      ok(route, {
        items: [
          {
            id: 3,
            tenantId: TENANT_ID,
            workflowCode: 'WF_DAILY_SETTLE',
            workflowName: '日终清结算主流程',
            version: 2,
            workflowType: 'STANDARD',
            enabled: true,
            nodes: [{ nodeCode: 'reviewJob', nodeName: '复核作业', nodeType: 'JOB' }],
          },
        ],
        total: 1,
        page: 1,
        pageSize: 200,
      }),
    )

    await page.route('**/api/console/queries/workflow-runs*', (route) => {
      const url = new URL(route.request().url())
      const runStatus = url.searchParams.get('runStatus')
      const rows = [
        {
          id: 30001,
          tenantId: TENANT_ID,
          workflowDefinitionId: 3,
          relatedJobInstanceId: 1001,
          bizDate: '2026-12-10',
          runStatus: 'FAILED',
          currentNodeCode: 'reviewJob',
          traceId: '0123456789abcdef0123456789abcdef',
          startedAt: '2026-12-10T02:00:00Z',
          finishedAt: '2026-12-10T02:05:10Z',
        },
        {
          id: 30002,
          tenantId: TENANT_ID,
          workflowDefinitionId: 3,
          relatedJobInstanceId: 1002,
          bizDate: '2026-12-10',
          runStatus: 'RUNNING',
          currentNodeCode: 'settleJob',
          traceId: 'trc-wf-running',
          startedAt: '2026-12-10T02:10:00Z',
          finishedAt: null,
        },
        {
          id: 30003,
          tenantId: TENANT_ID,
          workflowDefinitionId: 3,
          relatedJobInstanceId: 1003,
          bizDate: '2026-12-09',
          runStatus: 'SUCCESS',
          currentNodeCode: 'done',
          traceId: 'trc-wf-success-1',
          startedAt: '2026-12-09T02:00:00Z',
          finishedAt: '2026-12-09T02:03:00Z',
        },
        {
          id: 30004,
          tenantId: TENANT_ID,
          workflowDefinitionId: 3,
          relatedJobInstanceId: 1004,
          bizDate: '2026-12-09',
          runStatus: 'SUCCESS',
          currentNodeCode: 'done',
          traceId: 'trc-wf-success-2',
          startedAt: '2026-12-09T01:00:00Z',
          finishedAt: '2026-12-09T01:02:00Z',
        },
      ]
      const items = rows.filter((row) => !runStatus || row.runStatus === runStatus)
      return ok(route, { items, total: items.length, page: 1, pageSize: 200 })
    })

    await page.route('**/api/console/queries/instances/1001*', (route) =>
      ok(route, {
        ...FIXTURES.instances[0],
        tenantId: TENANT_ID,
        traceId: '0123456789abcdef0123456789abcdef',
        jobName: '日终结算作业',
      }),
    )
    await page.route('**/api/console/tasks/*/heartbeat-details*', (route) => ok(route, null))

    await page.route('**/api/console/auth/stream/ticket', (route) =>
      ok(route, { ticket: 'ui-harness-ticket' }),
    )
    await page.route('**/api/console/workflow-definitions/3?*', (route) =>
      ok(route, {
        id: 3,
        tenantId: TENANT_ID,
        workflowCode: 'WF_DAILY_SETTLE',
        workflowName: '日终清结算主流程',
        version: 2,
        workflowType: 'STANDARD',
        nodes: [{ nodeCode: 'reviewJob', nodeName: '复核作业', nodeType: 'JOB' }],
      }),
    )
    await page.route('**/api/console/workflow-definitions/3/mermaid?*', (route) =>
      ok(route, { mermaid: 'flowchart TD\n  reviewJob[reviewJob]' }),
    )

    await page.route('**/api/console/queries/workers*', (route) =>
      ok(route, {
        items: [
          {
            id: 1,
            tenantId: TENANT_ID,
            workerCode: 'worker-node-001-with-long-identifier',
            workerGroup: 'default-pool',
            capabilityTags: 'sql,file',
            status: 'ONLINE',
            heartbeatAt: '2026-12-10T04:00:00Z',
            currentLoad: 2,
          },
          {
            id: 2,
            tenantId: TENANT_ID,
            workerCode: 'worker-node-002',
            workerGroup: 'default-pool',
            capabilityTags: 'sql',
            status: 'OFFLINE',
            heartbeatAt: '2026-12-10T03:40:00Z',
            currentLoad: 0,
          },
        ],
        total: 2,
        page: 1,
        pageSize: 200,
      }),
    )

    await page.route('**/api/console/queries/audits*', (route) =>
      ok(route, {
        items: [
          {
            id: 801,
            tenantId: TENANT_ID,
            fileId: 7001,
            operationType: 'JOB_EXECUTE',
            operationResult: 'SUCCESS',
            operatorType: 'USER',
            operatorId: 'ui-harness-admin',
            traceId: '0123456789abcdef0123456789abcdef',
            evidenceRef: 'evidence-801',
            detailSummary: '{"jobCode":"JOB_DEMO","bizDate":"2026-12-10"}',
            createdAt: '2026-12-10T03:00:00Z',
          },
        ],
        total: 1,
        page: 1,
        pageSize: 200,
      }),
    )

    await page.route('**/api/console/system/status**', (route) =>
      ok(route, {
        overallStatus: 'OPERATIONAL',
        checkedAt: '2026-12-10T04:00:00Z',
        cacheTtlSeconds: 10,
        maintenance: {
          enabled: false,
          active: false,
          readOnly: false,
          message: null,
          etaAt: null,
          startsAt: null,
          affectedServices: [],
          version: null,
          updatedAt: null,
        },
        components: [
          {
            code: 'console-api',
            group: 'CONTROL_PLANE',
            status: 'OPERATIONAL',
            latencyMs: 12,
            detail: 'ok',
          },
          {
            code: 'workers',
            group: 'WORKERS',
            status: 'OPERATIONAL',
            totalCount: 2,
            activeCount: 2,
          },
        ],
        recentEvents: [],
      }),
    )

    // 移动端工作流运行进度快照必须晚于通用 /workflow-runs 列表路由注册，避免被列表响应覆盖。
    await page.route('**/api/console/workflow-runs/7/execution-progress?*', (route) =>
      ok(route, {
        tenantId: TENANT_ID,
        workflowRunId: 7,
        workflowVersion: 2,
        runStatus: 'RUNNING',
        snapshotAvailable: true,
        generatedAt: '2026-12-10T04:00:00Z',
        nodes: [
          {
            nodeCode: 'reviewJob',
            nodeName: '复核作业',
            nodeType: 'JOB',
            nodeStatus: 'SUCCESS',
            relatedJobCode: 'JOB_REVIEW',
          },
          {
            nodeCode: 'settleJob',
            nodeName: '清算作业',
            nodeType: 'JOB',
            nodeStatus: 'RUNNING',
            relatedJobCode: 'JOB_SETTLE',
          },
        ],
        edges: [{ sourceNodeCode: 'reviewJob', targetNodeCode: 'settleJob' }],
      }),
    )
    await page.route('**/api/console/workflow-runs/7/execution-progress/events*', (route) =>
      route.abort('failed'),
    )
  }

  // 用量与容量页直接消费数组响应；未命中会落到通用空分页对象，前端展开时报 selected is not iterable。
  await page.route('**/api/console/queries/usage-summary**', (route) =>
    ok(route, [
      {
        statDate: '2026-12-10',
        tenantId: TENANT_ID,
        source: 'OPERATION_AUDIT',
        metricCode: 'approval.approve',
        pageCode: '/approvals',
        appVersion: '1.0.0',
        eventCount: 12,
        successCount: 11,
        failureCount: 1,
        lastSeenAt: '2026-12-10T04:00:00Z',
      },
      {
        statDate: '2026-12-11',
        tenantId: TENANT_ID,
        source: 'BUSINESS_RESULT',
        metricCode: 'approval.reject',
        pageCode: '/approvals',
        appVersion: '1.1.0',
        eventCount: 5,
        successCount: 4,
        failureCount: 1,
        lastSeenAt: '2026-12-11T04:00:00Z',
      },
    ]),
  )
}
