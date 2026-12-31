/**
 * 移动端运维 E2E mock 辅助方法。
 *
 * Mock `/m/*` 视图使用的读写端点，使测试可在没有真实后端时运行。
 * 真实后端模式设置 E2E_REAL_BE=1，此时跳过 mock 安装。
 */
import type { Page, Route } from '@playwright/test'

export const useRealBE = process.env.E2E_REAL_BE === '1'

type Json = string | number | boolean | Record<string, unknown> | unknown[] | null

function ok(route: Route, body: Json) {
  return route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ code: 'SUCCESS', message: 'ok', data: body }),
  })
}

function page(items: unknown[]) {
  return { items, total: items.length, page: 1, pageSize: 20 }
}

export const FIXTURES = {
  approvals: [
    {
      approvalNo: 'APR-2026-0001',
      approvalType: 'TENANT_CONFIG',
      actionType: 'CREATE',
      approvalStatus: 'PENDING',
      targetType: 'TENANT',
      targetId: 'tx',
      requesterId: 'alice',
      createdAt: '2026-05-17T08:00:00Z',
    },
    {
      approvalNo: 'APR-2026-0002',
      approvalType: 'CATCH_UP',
      actionType: 'TRIGGER',
      approvalStatus: 'PENDING',
      targetType: 'JOB',
      targetId: '12345',
      requesterId: 'bob',
      createdAt: '2026-05-17T07:30:00Z',
    },
  ],
  instances: [
    {
      id: 1001,
      instanceNo: 'JI-1001',
      jobCode: 'JOB_DEMO',
      instanceStatus: 'FAILED',
      bizDate: '2026-05-17',
      triggerType: 'MANUAL',
      priority: 50,
      startedAt: '2026-05-17T06:00:00Z',
      finishedAt: '2026-05-17T06:01:00Z',
    },
    {
      id: 1002,
      instanceNo: 'JI-1002',
      jobCode: 'JOB_DEMO2',
      instanceStatus: 'RUNNING',
      bizDate: '2026-05-17',
      triggerType: 'CRON',
      priority: 60,
      startedAt: '2026-05-17T07:00:00Z',
      finishedAt: null,
    },
  ],
  outbox: [
    {
      id: 9001,
      eventType: 'JOB_FINISHED',
      eventKey: 'JI-1001',
      retryStatus: 'FAILED',
      retryCount: 3,
      retryPolicy: 'EXPONENTIAL',
    },
    {
      id: 9002,
      eventType: 'FILE_DELIVERED',
      eventKey: 'FT-1',
      retryStatus: 'GIVE_UP',
      retryCount: 5,
      retryPolicy: 'LINEAR',
    },
  ],
  files: [
    {
      id: 7001,
      fileName: 'orders-2026-05-17.csv',
      fileStatus: 'DELIVERED',
      bizType: 'IMPORT',
      bizDate: '2026-05-17',
      traceId: 'trc-aaaaaaaa-bbbb',
      extra: { fileSize: 102400, receivedAt: '2026-05-17T05:00:00Z' },
    },
    {
      id: 7002,
      fileName: 'pricing-2026-05-17.xlsx',
      fileStatus: 'FAILED',
      bizType: 'EXPORT',
      bizDate: '2026-05-17',
      traceId: 'trc-cccccccc-dddd',
      extra: { fileSize: 51200, receivedAt: '2026-05-17T05:30:00Z' },
    },
  ],
  metaEnums: {
    tenantStatus: [
      { value: 'ACTIVE', label: '正常' },
      { value: 'SUSPENDING', label: '暂停中' },
      { value: 'SUSPENDED', label: '已停用' },
      { value: 'ACTIVATING', label: '恢复中' },
      { value: 'ARCHIVED', label: '已归档' },
    ],
    approvalType: [{ value: 'TENANT_CONFIG', label: '租户配置' }],
    approvalStatus: [
      { value: 'PENDING', label: '待审批' },
      { value: 'APPROVED', label: '已通过' },
      { value: 'REJECTED', label: '已拒绝' },
    ],
    instanceStatus: [
      { value: 'RUNNING', label: '运行中' },
      { value: 'FAILED', label: '失败' },
    ],
    outboxRetryStatus: [
      { value: 'FAILED', label: '失败' },
      { value: 'GIVE_UP', label: '放弃' },
    ],
    fileStatus: [
      { value: 'DELIVERED', label: '已投递' },
      { value: 'FAILED', label: '失败' },
    ],
    triggerType: [{ value: 'MANUAL', label: '手动' }],
    workflowRunStatus: [
      { value: 'RUNNING', label: '运行中' },
      { value: 'FAILED', label: '失败' },
      { value: 'SUCCESS', label: '成功' },
    ],
    workerStatus: [
      { value: 'ONLINE', label: '在线' },
      { value: 'DRAINING', label: '排空中' },
      { value: 'OFFLINE', label: '离线' },
    ],
    operationType: [{ value: 'JOB_EXECUTE', label: '执行作业' }],
    operationResult: [
      { value: 'SUCCESS', label: '成功' },
      { value: 'FAILED', label: '失败' },
    ],
    retryScheduleStatus: [
      { value: 'FAILED', label: '失败' },
      { value: 'GIVE_UP', label: '放弃' },
      { value: 'SUCCESS', label: '成功' },
    ],
    retryPolicy: [{ value: 'EXPONENTIAL', label: '指数退避' }],
  },
}

export type MockSpec = {
  approvals?: typeof FIXTURES.approvals
  instances?: typeof FIXTURES.instances
  outbox?: typeof FIXTURES.outbox
  files?: typeof FIXTURES.files
}

/**
 * 为常用移动端运维端点安装 GET 路由 mock。
 * 必须在 page.goto 前调用；传入 spec={} 可使用默认夹具。
 */
export async function installMobileMocks(page: Page, spec: MockSpec = {}) {
  if (useRealBE) return

  const approvals = spec.approvals ?? FIXTURES.approvals
  const instances = spec.instances ?? FIXTURES.instances
  const outbox = spec.outbox ?? FIXTURES.outbox
  const files = spec.files ?? FIXTURES.files

  // 路由守卫在挂载受保护页面前始终会加载当前用户资料。
  // Mock 模式应独立于运行中的后端，避免阻塞在 /auth/me。
  await page.route('**/api/console/auth/me', (r) =>
    ok(r, {
      username: 'mobile-e2e',
      tenantId: 'tc',
      authorities: ['ROLE_TENANT_ADMIN'],
      mustChangePassword: false,
    }),
  )
  await page.route('**/api/console/meta/enums*', (r) => ok(r, FIXTURES.metaEnums))

  await page.route('**/api/console/queries/approvals*', (r) => ok(r, page_(approvals)))
  await page.route('**/api/console/queries/instances*', (r) => ok(r, page_(instances)))
  await page.route('**/api/console/queries/outbox-retries*', (r) => ok(r, page_(outbox)))
  await page.route('**/api/console/queries/files*', (r) => ok(r, page_(files)))
  await page.route('**/api/console/files*', (r) => {
    if (r.request().method() !== 'GET') return r.continue()
    return ok(r, page_(files))
  })

  // 写操作:回 200 不带 body
  await page.route(/\/api\/console\/approvals\/[^/]+\/(approve|reject)$/, (r) =>
    ok(r, 'APR-OK'),
  )
  await page.route('**/api/console/approvals/batch-approve*', (r) => ok(r, [] as unknown[]))
  await page.route('**/api/console/approvals/batch-reject*', (r) => ok(r, [] as unknown[]))
  await page.route('**/api/console/ops/outbox/republish*', (r) => ok(r, null))
  await page.route('**/api/console/jobs/rerun*', (r) => ok(r, 'JI-E2E-RETRY'))
  await page.route('**/api/console/instances/*/retry*', (r) => ok(r, null))
  await page.route('**/api/console/instances/*/terminate*', (r) => ok(r, null))
}

function page_<T>(items: T[]) {
  return page(items as unknown[])
}
