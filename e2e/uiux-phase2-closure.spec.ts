import { expect, test } from '@playwright/test'
import { installUiHarnessMocks } from './support/ui-harness-mocks'

test.use({ storageState: { cookies: [], origins: [] }, serviceWorkers: 'block' })

function okBody(data: unknown) {
  return JSON.stringify({ code: 'SUCCESS', message: 'ok', data })
}

test.describe('FE-UX09 整改与待办收尾实页验收', () => {
  test('FE-UX09: 首页文件 KPI 深链自动套用 fileStatus 筛选且详情抽屉直达链路与关联作业', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await installUiHarnessMocks(page, 'light')

    const seenFileStatuses: string[] = []
    const allFiles = [
      {
        id: 101,
        tenantId: 'ta',
        fileName: 'orders_20261223.csv',
        bizType: 'ORDERS',
        bizDate: '2026-12-23',
        fileStatus: 'RECEIVED',
        traceId: 'trc-file-0001',
        createdAt: '2026-12-23T01:00:00Z',
      },
      {
        id: 102,
        tenantId: 'ta',
        fileName: 'settlement_20261223.csv',
        bizType: 'SETTLE',
        bizDate: '2026-12-23',
        fileStatus: 'LOADED',
        traceId: 'trc-file-0002',
        createdAt: '2026-12-23T01:10:00Z',
      },
    ]

    await page.route('**/api/console/queries/files**', async (route) => {
      const url = new URL(route.request().url())
      if (url.pathname.endsWith('/summary')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: okBody({ totalCount: 2, arrivedToday: 2, pendingCount: 1, processedCount: 1, failedCount: 0 }),
        })
      }
      if (/\/files\/\d+$/.test(url.pathname)) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: okBody({
            id: 101,
            tenantId: 'ta',
            fileName: 'orders_20261223.csv',
            mimeType: 'text/csv',
            storageType: 'S3',
            storageBucket: 'batch-bucket',
            storagePath: '/ta/orders_20261223.csv',
            metadataJson: { rows: 1200 },
          }),
        })
      }
      const status = url.searchParams.get('fileStatus') ?? ''
      seenFileStatuses.push(status)
      const filtered = status ? allFiles.filter((f) => f.fileStatus === status) : allFiles
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: okBody({ items: filtered, total: filtered.length, hasMore: false, nextCursor: null }),
      })
    })

    await page.goto('/ops/summary?tab=daily')
    const pendingKpi = page.locator('.ops-file-kpi').nth(1)
    await expect(pendingKpi).toBeVisible()
    await pendingKpi.click()

    await expect(page).toHaveURL(/\/files\/list\?.*fileStatus=RECEIVED/)
    await expect(page.locator('.el-table__body-wrapper tbody tr')).toHaveCount(1)
    await expect(page.locator('.file-name-link').first()).toHaveText('orders_20261223.csv')
    expect(seenFileStatuses).toContain('RECEIVED')

    await page.locator('.file-name-link').first().click()
    const drawer = page.getByRole('dialog', { name: '文件详情' })
    await expect(drawer).toBeVisible()
    await expect(drawer.locator('a[href*="/observability/trace?traceId=trc-file-0001"]').first()).toBeVisible()
    await expect(
      drawer.locator('a[href*="/monitor/job-instances"][href*="traceId=trc-file-0001"]').first(),
    ).toBeVisible()
  })

  test('FE-UX09: 我的待办在丰富摘要数据下 1280x720 看板视口零纵向溢出', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await installUiHarnessMocks(page, 'light')

    await page.route('**/api/console/ops/summary**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: okBody({
          pendingApprovals: 3,
          openAlerts: 120,
          criticalAlerts: 2,
          failedJobs: 1,
          slaBreaches: 1,
          runningJobs: 4,
          onlineWorkers: 6,
          drainingWorkers: 1,
          offlineWorkers: 0,
          outboxRetryBacklog: 2,
          outboxDeliveryFailures: 0,
        }),
      }),
    )

    await page.goto('/ops/summary?tab=attention')
    await expect(page.locator('.attention__item').first()).toBeVisible()
    const metrics = await page.evaluate(() => {
      const vp = document.querySelector('.fit-dashboard-viewport') as HTMLElement | null
      return {
        htmlOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        vpOverflowY: vp ? Math.max(0, vp.scrollHeight - vp.clientHeight) : -1,
      }
    })
    expect(metrics.htmlOverflowX).toBe(0)
    expect(metrics.vpOverflowY).toBe(0)
  })

  test('FE-D08: 导出中心趋势页展示 7 日趋势与 8 日滚动 SLA 周期说明', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await installUiHarnessMocks(page, 'light')
    await page.goto('/reports')
    const trendTab = page.getByRole('tab').nth(1)
    await expect(trendTab).toBeVisible()
    await trendTab.click()
    await expect(page.locator('.rp-trend__basis')).toBeVisible()
  })

  test('FE-H16: 审批列表切换 requester=me 路由筛选时自动关闭详情抽屉', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await installUiHarnessMocks(page, 'light')
    await page.route('**/api/console/approvals**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: okBody({
          items: [
            {
              approvalNo: 'APR-2026-9001',
              approvalType: 'TENANT_CONFIG',
              actionType: 'CREATE',
              approvalStatus: 'PENDING',
              targetType: 'TENANT',
              targetId: 'ta',
              requesterId: 'alice',
              createdAt: '2026-12-23T01:00:00Z',
              payloadJson: '{}',
            },
          ],
          total: 1,
          page: 1,
          pageSize: 15,
        }),
      }),
    )

    await page.goto('/approvals?tab=general')
    const detailBtn = page.locator('tbody tr').first().getByRole('button', { name: '详情' })
    await expect(detailBtn).toBeVisible()
    await detailBtn.click()
    const approvalDrawer = page.getByRole('dialog', { name: '审批详情' })
    await expect(approvalDrawer).toBeVisible()

    await page.goto('/approvals?tab=general&requester=me')
    await expect(approvalDrawer).toBeHidden()
  })
})
