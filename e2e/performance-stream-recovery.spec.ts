import { expect, test } from '@playwright/test'
import { installResourceTracker, readResourceSnapshot } from './support/resource-tracker'
import {
  enableTaskPerformanceTelemetry,
  readTaskPerformanceEntries,
} from './support/task-performance'
import { installUiHarnessMocks } from './support/ui-harness-mocks'

test.use({ storageState: { cookies: [], origins: [] }, serviceWorkers: 'block' })

test('SSE 断线重连只保留单订阅，恢复后补拉数据并在卸载后停止请求', async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 1280, height: 720 })
  await installResourceTracker(page)
  await installUiHarnessMocks(page, 'light')
  await enableTaskPerformanceTelemetry(page)

  let ticketRequests = 0
  let streamRequests = 0
  let mainListRequests = 0
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (
      url.pathname === '/api/console/queries/instances' &&
      url.searchParams.get('pageSize') === '15'
    ) {
      mainListRequests += 1
    }
  })
  await page.route('**/api/console/auth/stream/ticket', (route) => {
    ticketRequests += 1
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        code: 'SUCCESS',
        message: 'ok',
        data: { ticket: `ticket-${ticketRequests}` },
      }),
    })
  })
  await page.route('**/api/console/stream/job-instances/events*', (route) => {
    streamRequests += 1
    if (streamRequests === 1) return route.abort('failed')
    return route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: 'event: ready\ndata: {}\n\n',
    })
  })

  await page.goto('/monitor/job-instances', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.el-table__row').filter({ hasText: 'JOB_DEMO' }).first()).toBeVisible({
    timeout: 15_000,
  })
  await expect
    .poll(
      async () => {
        const events = (await readTaskPerformanceEntries(page)) as Array<{
          name: string
          props?: { outcome?: string; route?: string }
        }>
        return events.some(
          (event) =>
            event.name === 'task-perf:troubleshoot:disconnect-resync' &&
            event.props?.outcome === 'success' &&
            event.props?.route === '/monitor/job-instances',
        )
      },
      { timeout: 10_000 },
    )
    .toBe(true)
  await expect.poll(() => ticketRequests, { timeout: 10_000 }).toBeGreaterThanOrEqual(2)
  await expect.poll(() => mainListRequests, { timeout: 10_000 }).toBeGreaterThanOrEqual(2)

  const during = await readResourceSnapshot(page)
  expect(during.peakEventSources, '重连期间不得出现并行重复订阅').toBeLessThanOrEqual(1)
  expect(during.activeEventSources).toBeLessThanOrEqual(1)

  // 通过 SPA 导航离开实时页，验证 KeepAlive 失活关闭订阅且不再重连。
  const approvalsLink = page.locator('a[href="/approvals"]').first()
  if (!(await approvalsLink.isVisible().catch(() => false))) {
    await page.getByRole('button', { name: '工作台', exact: true }).first().click()
  }
  await expect(approvalsLink).toBeVisible({ timeout: 5_000 })
  await approvalsLink.click()
  await expect(page.locator('.approval-table .el-table__row').first()).toBeVisible({
    timeout: 15_000,
  })
  await expect.poll(async () => (await readResourceSnapshot(page)).activeEventSources).toBe(0)
  await page.waitForTimeout(300)
  const ticketsAfterLeave = ticketRequests
  const streamsAfterLeave = streamRequests
  await page.waitForTimeout(1_500)
  expect(ticketRequests, '离开后不得继续换票重连').toBe(ticketsAfterLeave)
  expect(streamRequests, '离开后不得继续发起 SSE 请求').toBe(streamsAfterLeave)
  expect((await readResourceSnapshot(page)).activeEventSources).toBe(0)
})
