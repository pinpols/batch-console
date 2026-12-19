/**
 * 业务可运营性专项前端真实浏览器联验（OPS-20261219-01/02/03）：
 * 覆盖 O2 运营概览 7 张卡片跳转、服务端 dispatchStatus/receiptStatus 分页筛选、
 * O3 SLA 与普通告警隔离、O4 结果生效与日结就绪度、O5 估算依据透明展示，
 * 以及值班员（ROLE_TENANT_USER）与只读（ROLE_AUDITOR）双角色授权核对。
 */
import { expect, test, adminMenus } from './support/app'
import { STORAGE_KEYS } from './support/storage'
import type { Page } from '@playwright/test'

const SAMPLE_SUMMARY = {
  tenantId: 'ta',
  pendingApprovals: 2,
  openAlerts: 5,
  criticalAlerts: 1,
  runningJobs: 1,
  failedJobs: 1,
  slaBreaches: 1,
  onlineWorkers: 2,
  drainingWorkers: 0,
  offlineWorkers: 0,
  outboxRetryBacklog: 0,
  outboxDeliveryFailures: 0,
  notStartedJobs: 1,
  waitingJobs: 1,
  sentPendingReceiptCount: 1,
  activeBizDate: '2026-12-19',
  bizDateTotalJobs: 6,
  uninstantiatedPlannedJobs: 1,
  openBatchDayCount: 2,
  succeededPendingEffective: 1,
  completedEffective: 4,
  intakeDigest: {
    level: 'CRITICAL',
    backlogCount: 12,
    estimatedDrainMinutes: 45,
    minutesToCutoff: 60,
    pressurePct: 75,
    suggestBackpressureReview: true,
    avgJobMinutes: 5,
    usedDefaultAvgDuration: false,
    usedDefaultCutoff: false,
    onlineMaxConcurrentSlots: 4,
  },
}

async function setupRoleMocks(
  page: Page,
  authority: 'ROLE_TENANT_USER' | 'ROLE_AUDITOR',
  capturedDispatchQueries: string[],
) {
  await page.addInitScript((keys) => {
    localStorage.setItem(keys.session, '1')
    localStorage.setItem(keys.tenantId, 'ta')
    localStorage.setItem(keys.onboardingDone, '1')
  }, STORAGE_KEYS)

  await page.route('**/api/console/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname
    let data: unknown = { items: [], records: [], total: 0, pageNo: 1, pageSize: 20 }
    if (path === '/api/console/auth/me') {
      data = {
        username: authority === 'ROLE_AUDITOR' ? 'auditor' : 'duty-op',
        tenantId: 'ta',
        authorities: [authority],
        menus: adminMenus,
      }
    } else if (path === '/api/console/tenants') {
      data = { items: [{ tenantId: 'ta', tenantName: 'Tenant A', status: 'ACTIVE' }], total: 1 }
    } else if (path === '/api/console/ops/summary') {
      data = SAMPLE_SUMMARY
    } else if (path === '/api/console/queries/file-dispatches') {
      capturedDispatchQueries.push(url.search)
      data = {
        items: [
          {
            id: 901,
            tenantId: 'ta',
            fileId: 401,
            channelCode: 'SFTP_BANK_A',
            dispatchStatus: url.searchParams.get('dispatchStatus') || 'SENT',
            receiptStatus: url.searchParams.get('receiptStatus') || 'PENDING',
            updatedAt: '2026-12-19T06:00:00Z',
          },
        ],
        total: 1,
        pageNo: 1,
        pageSize: 20,
      }
    } else if (path === '/api/console/scheduler/status') {
      data = { status: 'running' }
    } else if (path.startsWith('/api/console/meta/')) {
      data = []
    }
    await route.fulfill({ json: { code: 'SUCCESS', message: 'ok', data } })
  })
}

for (const authority of ['ROLE_TENANT_USER', 'ROLE_AUDITOR'] as const) {
  test.describe(`业务可运营性 O2/O3/O4/O5 — ${authority}`, () => {
    test('7 张业务日卡片展示权威口径，点击等待中与已发待回执正确跳转并透传服务端筛选参数', async ({
      page,
    }) => {
      const dispatchQueries: string[] = []
      await setupRoleMocks(page, authority, dispatchQueries)

      await page.goto('/ops/summary')
      const tiles = page.locator('.bizday-ops-tile')
      await expect(tiles).toHaveCount(7, { timeout: 15_000 })

      // O1 / O3 / O4 权威口径核对：planned=6, slaAlert=1(非 1+5=6), pendingEffective=1, pendingReceipt=1, readiness=round((4-1-1)/6)=33%
      await expect(tiles.nth(0)).toContainText('6')
      await expect(tiles.nth(3)).toContainText('1')
      await expect(tiles.nth(4)).toContainText('1')
      await expect(tiles.nth(5)).toContainText('1')
      await expect(tiles.nth(6)).toContainText('33%')

      // O5 消化预警条展示估算依据（5 分钟 / 4 并发槽）
      const digestBar = page.locator('.digest-warning-bar')
      await expect(digestBar).toBeVisible()
      await expect(digestBar).toContainText('5')
      await expect(digestBar).toContainText('4')

      // O2-1：点击「今日等待中」卡片 -> /monitor/job-instances?statuses=WAITING
      await tiles.nth(2).click()
      await expect(page).toHaveURL(/\/monitor\/job-instances\?statuses=WAITING/)

      // O2-2：返回首页点击「已发未回执」卡片 -> /files/pipeline-obs?tab=dispatches&dispatchStatus=SENT&receiptStatus=PENDING
      await page.goto('/ops/summary')
      await expect(tiles).toHaveCount(7, { timeout: 15_000 })
      await tiles.nth(5).click()
      await expect(page).toHaveURL(
        /\/files\/pipeline-obs\?tab=dispatches&dispatchStatus=SENT&receiptStatus=PENDING/,
      )
      await expect
        .poll(() =>
          dispatchQueries.some(
            (q) => q.includes('dispatchStatus=SENT') && q.includes('receiptStatus=PENDING'),
          ),
        )
        .toBe(true)
    })
  })
}
