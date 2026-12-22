import type { Page, Route } from '@playwright/test'

type Json = Record<string, unknown> | unknown[] | null

function ok(route: Route, data: Json) {
  return route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ code: 'SUCCESS', message: 'ok', data }),
  })
}

function pageOf(items: unknown[], pageSize = 15) {
  return { items, total: items.length, page: 1, pageSize }
}

const TENANT_ID = 'ta'

export function approvalActionVisualRows() {
  return [
    {
      approvalNo: 'APR-SELF-0001',
      approvalType: 'SELF_SERVICE',
      actionType: 'RERUN',
      approvalStatus: 'PENDING',
      targetType: 'JOB_INSTANCE',
      targetId: 'JOB_DEMO',
      requesterId: 'ui-harness-admin',
      createdAt: '2026-12-10T03:00:00Z',
      payloadJson: '{}',
    },
    {
      approvalNo: 'APR-OTHER-0002',
      approvalType: 'TENANT_CONFIG',
      actionType: 'CREATE',
      approvalStatus: 'PENDING',
      targetType: 'TENANT',
      targetId: TENANT_ID,
      requesterId: 'alice',
      createdAt: '2026-12-10T02:00:00Z',
      payloadJson: '{}',
    },
    {
      approvalNo: 'APR-OTHER-0003',
      approvalType: 'JOB_RERUN',
      actionType: 'RERUN',
      approvalStatus: 'APPROVED',
      targetType: 'JOB_INSTANCE',
      targetId: 'JOB_DEMO_2',
      requesterId: 'bob',
      createdAt: '2026-12-10T01:00:00Z',
      payloadJson: '{}',
    },
  ]
}

export async function installApprovalVisualFixture(
  page: Page,
  rows: ReturnType<typeof approvalActionVisualRows> = approvalActionVisualRows(),
): Promise<void> {
  await page.route('**/api/console/queries/approvals**', (route) => {
    const { pathname } = new URL(route.request().url())
    if (pathname !== '/api/console/queries/approvals') {
      return ok(route, { items: [], total: 0, page: 1, pageSize: 15 })
    }
    return ok(route, pageOf(rows))
  })
}

export function mobileWalletVisualRows() {
  return [
    {
      approvalNo: 'APR-WALLET-0001',
      approvalType: 'CONFIG_RELEASE',
      approvalStatus: 'APPROVED',
      targetType: 'TENANT',
      targetId: TENANT_ID,
      requesterId: 'alice',
      createdAt: '2026-12-10T04:00:00Z',
    },
    {
      approvalNo: 'APR-WALLET-0002',
      approvalType: 'JOB_RERUN',
      approvalStatus: 'APPROVED',
      targetType: 'JOB_INSTANCE',
      targetId: 'JOB_DEMO_1',
      requesterId: 'bob',
      createdAt: '2026-12-10T03:30:00Z',
    },
    {
      approvalNo: 'APR-WALLET-0003',
      approvalType: 'DLQ_REPLAY',
      approvalStatus: 'APPROVED',
      targetType: 'DLQ',
      targetId: 'DLQ-9001',
      requesterId: 'carol',
      createdAt: '2026-12-10T03:00:00Z',
    },
  ]
}

export async function installMobileWalletVisualFixture(page: Page): Promise<void> {
  const rows = mobileWalletVisualRows()
  await page.route('**/api/console/queries/approvals**', (route) => {
    const url = new URL(route.request().url())
    if (url.pathname !== '/api/console/queries/approvals') {
      return ok(route, { items: [], total: 0, page: 1, pageSize: 30 })
    }
    const status = url.searchParams.get('approvalStatus')
    const items = status ? rows.filter((row) => row.approvalStatus === status) : rows
    return ok(route, pageOf(items, 30))
  })
}

export async function installVisualEventSourceStub(page: Page): Promise<void> {
  await page.addInitScript(() => {
    class VisualEventSource extends EventTarget {
      static readonly CONNECTING = 0
      static readonly OPEN = 1
      static readonly CLOSED = 2
      readonly url: string
      readyState = 1
      onopen: unknown = null
      onmessage: unknown = null
      onerror: unknown = null

      constructor(url: unknown) {
        super()
        this.url = String(url)
        setTimeout(() => {
          this.dispatchEvent(new Event('open'))
          this.dispatchEvent(new Event('ready'))
        }, 0)
      }

      close() {
        this.readyState = 2
      }
    }
    window.EventSource = VisualEventSource as unknown as typeof EventSource
  })
}

export function jobProgressVisualSnapshot(generatedAt: string) {
  return {
    tenantId: TENANT_ID,
    jobInstanceId: 1001,
    jobCode: 'JOB_SETTLE_DAILY',
    instanceStatus: 'RUNNING',
    generatedAt,
    startedAt: '2026-12-10T03:00:00Z',
    finishedAt: null,
    expectedPartitions: 4,
    workflowRunId: null,
    nodeCode: null,
    pipelineInstanceId: null,
    pipelineStatus: null,
    currentStage: 'LOAD',
    systemPipelineCode: null,
    systemPipelineVersion: null,
    stageGraphAvailable: false,
    counts: [
      { scope: 'PARTITION', status: 'SUCCESS', count: 1 },
      { scope: 'PARTITION', status: 'FAILED', count: 1 },
      { scope: 'PARTITION', status: 'RUNNING', count: 1 },
      { scope: 'PARTITION', status: 'PENDING', count: 1 },
      { scope: 'TASK', status: 'SUCCESS', count: 2 },
      { scope: 'TASK', status: 'RUNNING', count: 1 },
    ],
    stages: [],
  }
}

export async function installJobProgressVisualFixture(page: Page): Promise<void> {
  await page.route('**/api/console/auth/stream/ticket', (route) =>
    ok(route, { ticket: 'visual-fixture-ticket' }),
  )
  await page.route('**/api/console/queries/instances/1001**', (route) =>
    ok(route, {
      id: 1001,
      tenantId: TENANT_ID,
      instanceNo: 'JI-20261210-1001',
      jobCode: 'JOB_SETTLE_DAILY',
      instanceStatus: 'RUNNING',
      bizDate: '2026-12-10',
      triggerType: 'MANUAL',
      priority: 50,
      workerGroup: 'default-pool',
      traceId: 'trc-visual-progress-1001',
      startedAt: '2026-12-10T03:00:00Z',
      finishedAt: null,
    }),
  )
  await page.route('**/api/console/job-instances/1001/execution-progress**', (route) => {
    const { pathname } = new URL(route.request().url())
    if (pathname.endsWith('/events')) {
      return route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: 'event: ready\ndata: {}\n\n',
      })
    }
    // 以响应到达时刻生成新鲜度，避免冷启动编译耗时让“刚刚更新”变成秒数。
    return ok(route, jobProgressVisualSnapshot(new Date().toISOString()))
  })
}
