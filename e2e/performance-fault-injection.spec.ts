import { expect, test } from '@playwright/test'
import { e2eText } from './support/i18n'
import { installUiHarnessMocks } from './support/ui-harness-mocks'

test.use({ storageState: { cookies: [], origins: [] }, serviceWorkers: 'block' })

function okBody(data: unknown) {
  return JSON.stringify({ code: 'SUCCESS', message: 'ok', data })
}

function approvalRows(token: string) {
  return [
    {
      approvalNo: token,
      approvalType: 'TENANT_CONFIG',
      actionType: 'CREATE',
      approvalStatus: 'PENDING',
      targetType: 'TENANT',
      targetId: 'ta',
      requesterId: 'alice',
      createdAt: '2026-12-10T03:00:00Z',
      payloadJson: '{}',
    },
  ]
}

function instanceRow(status = 'FAILED') {
  return {
    id: 1001,
    tenantId: 'ta',
    instanceNo: 'JI-2026-1001',
    jobCode: 'JOB_DEMO',
    instanceStatus: status,
    bizDate: '2026-12-10',
    triggerType: 'MANUAL',
    priority: 50,
    workerGroup: 'default-pool',
    startedAt: '2026-12-10T03:00:00Z',
    finishedAt: status === 'RUNNING' ? null : '2026-12-10T03:05:00Z',
  }
}

test.describe('fault injection · 网络与资源失败', () => {
  test('503 连续失败只做有界自动重试，手动重试可恢复且不会无限重试', async ({ page }) => {
    await installUiHarnessMocks(page, 'light')
    // 隔离 SSE 重连带来的额外补拉，只验证 GET 幂等重试和手动恢复。
    await page.route('**/api/console/auth/stream/ticket', (route) =>
      route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'FORBIDDEN', message: 'injected no stream' }),
      }),
    )
    let mainRequests = 0
    let shouldFail = true
    await page.route('**/api/console/queries/instances**', async (route) => {
      const url = new URL(route.request().url())
      if (url.pathname !== '/api/console/queries/instances') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: okBody(instanceRow()),
        })
      }
      if (url.searchParams.get('pageSize') === '15') {
        mainRequests += 1
        if (shouldFail) {
          return route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({ code: 'SERVICE_UNAVAILABLE', message: 'injected outage' }),
          })
        }
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: okBody({
            items: [instanceRow()],
            total: 1,
            page: 1,
            pageSize: 15,
          }),
        })
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: okBody({ items: [], total: 0, page: 1, pageSize: 1 }),
      })
    })

    await page.goto('/monitor/job-instances', { waitUntil: 'domcontentloaded' })
    const retry = page.locator('.pro-table .empty-state').getByRole('button', {
      name: e2eText('common.retry'),
    })
    await expect(retry).toBeVisible({ timeout: 15_000 })
    // 1 次原始请求 + 最多 2 次幂等 GET 自动重试，重试耗尽后停下
    expect(mainRequests).toBe(3)
    await page.waitForTimeout(1_200)
    expect(mainRequests, '失败后不得继续无限自动重试').toBe(3)

    shouldFail = false
    await retry.click()
    await expect(page.locator('.el-table__row').filter({ hasText: 'JOB_DEMO' })).toBeVisible({
      timeout: 10_000,
    })
    await expect(page.locator('.pro-table')).toContainText('共 1 条')
    expect(mainRequests).toBe(4)
  })

  test('乱序搜索响应不回写：旧请求迟到不覆盖新结果', async ({ page }) => {
    await installUiHarnessMocks(page, 'light')
    let listRequests = 0
    await page.route('**/api/console/queries/approvals**', async (route) => {
      const url = new URL(route.request().url())
      if (url.pathname !== '/api/console/queries/approvals') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: okBody({ items: [], total: 0, page: 1, pageSize: 15 }),
        })
      }
      if (url.searchParams.get('pageSize') === '1') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: okBody({ items: [], total: 1, page: 1, pageSize: 1 }),
        })
      }
      listRequests += 1
      if (listRequests === 1) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: okBody({
            items: approvalRows('APR-INITIAL'),
            total: 1,
            page: 1,
            pageSize: 15,
          }),
        })
      }
      if (listRequests === 2) {
        await new Promise((resolve) => setTimeout(resolve, 500))
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: okBody({
            items: approvalRows('APR-STALE-SEARCH'),
            total: 1,
            page: 1,
            pageSize: 15,
          }),
        })
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: okBody({
          items: approvalRows('APR-FRESH-SEARCH'),
          total: 1,
          page: 1,
          pageSize: 15,
        }),
      })
    })

    await page.goto('/approvals?tab=general', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.el-table__row').filter({ hasText: 'APR-INITIAL' })).toBeVisible({
      timeout: 15_000,
    })

    // 连续触发两次搜索：第一次响应延迟，第二次先返回
    await page.locator('.query-form:visible').evaluate((form) => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await expect(page.locator('.el-table__row').filter({ hasText: 'APR-FRESH-SEARCH' })).toBeVisible({
      timeout: 10_000,
    })
    await page.waitForTimeout(800)
    await expect(page.locator('.el-table__row').filter({ hasText: 'APR-FRESH-SEARCH' })).toBeVisible()
    await expect(page.locator('.el-table__row').filter({ hasText: 'APR-STALE-SEARCH' })).toHaveCount(0)
    expect(listRequests).toBe(3)
  })

  test('动态路由分块首次失败只重载一次，恢复后可进入目标页', async ({ page }) => {
    await installUiHarnessMocks(page, 'light')
    let chunkRequests = 0
    await page.route('**/src/views/file-center/FileList.vue**', async (route) => {
      chunkRequests += 1
      if (chunkRequests === 1) return route.abort('failed')
      return route.continue()
    })

    await page.goto('/ops/summary', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.layout-root')).toBeVisible({ timeout: 15_000 })
    await page.getByRole('button', { name: '文件管理', exact: true }).click()
    await page.locator('a[href="/files/list"]').first().click()

    await expect(page).toHaveURL(/\/files\/list$/, { timeout: 15_000 })
    await expect(page.locator('.workspace-card').first()).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('.el-table__row').filter({ hasText: 'orders-2026-05-17.csv' })).toBeVisible({
      timeout: 15_000,
    })
    expect(chunkRequests, '首次分块失败后应自动重载并重新请求').toBeGreaterThanOrEqual(2)
    const stableRequests = chunkRequests
    await page.waitForTimeout(800)
    expect(chunkRequests, '恢复后不应反复刷新').toBe(stableRequests)
  })

  test('样式分块加载失败不白屏，刷新恢复后页面可用', async ({ page }) => {
    await installUiHarnessMocks(page, 'light')
    let styleRequests = 0
    let styleFailures = 0
    let documentRequests = 0
    page.on('request', (request) => {
      if (request.url().includes('/src/styles/app.css')) styleRequests += 1
      if (request.resourceType() === 'document') documentRequests += 1
    })
    page.on('requestfailed', (request) => {
      if (request.url().includes('/src/styles/app.css')) styleFailures += 1
    })
    await page.route('**/src/styles/app.css**', async (route) => {
      if (styleFailures === 0) return route.abort('failed')
      return route.continue()
    })

    await page.goto('/approvals?tab=general', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.app-startup')).toHaveCount(0)
    await expect(page.locator('.layout-root')).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('.el-table__row').filter({ hasText: 'APR-2026-0001' })).toBeVisible({
      timeout: 15_000,
    })
    // 启动期样式失败由引导脚本触发一次自动重载，恢复后不进入刷新循环。
    await expect.poll(() => styleRequests).toBeGreaterThanOrEqual(2)
    expect(styleFailures, '只允许首次样式请求失败一次').toBe(1)
    expect(documentRequests, '失败后应自动重载一次').toBeGreaterThanOrEqual(2)
    const settledDocuments = documentRequests
    await page.waitForTimeout(800)
    expect(documentRequests, '恢复后不得反复刷新').toBe(settledDocuments)

    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.locator('.layout-root')).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('.el-table__row').filter({ hasText: 'APR-2026-0001' })).toBeVisible({
      timeout: 15_000,
    })
  })
  test('断网失败后保持有界重试，恢复网络可手动重试且不无限请求', async ({ page }) => {
    await installUiHarnessMocks(page, 'light')
    await page.route('**/api/console/auth/stream/ticket', (route) =>
      route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'FORBIDDEN', message: 'injected no stream' }),
      }),
    )
    let offline = true
    let mainRequests = 0
    await page.route('**/api/console/queries/instances**', async (route) => {
      const url = new URL(route.request().url())
      if (url.pathname !== '/api/console/queries/instances') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: okBody(instanceRow()),
        })
      }
      if (url.searchParams.get('pageSize') !== '15') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: okBody({ items: [], total: 0, page: 1, pageSize: 1 }),
        })
      }
      mainRequests += 1
      if (offline) return route.abort('internetdisconnected')
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: okBody({ items: [instanceRow()], total: 1, page: 1, pageSize: 15 }),
      })
    })

    await page.goto('/monitor/job-instances', { waitUntil: 'domcontentloaded' })
    const retry = page.locator('.pro-table .empty-state').getByRole('button', {
      name: e2eText('common.retry'),
    })
    await expect(retry).toBeVisible({ timeout: 15_000 })
    expect(mainRequests).toBe(3)
    await page.waitForTimeout(1_200)
    expect(mainRequests, '断网后不得无限自动重试').toBe(3)

    offline = false
    await retry.click()
    await expect(page.locator('.el-table__row').filter({ hasText: 'JOB_DEMO' })).toBeVisible({
      timeout: 10_000,
    })
    expect(mainRequests).toBe(4)
  })

  test('瞬时网络抖动由一次自动重试恢复，不产生额外重复请求', async ({ page }) => {
    await installUiHarnessMocks(page, 'light')
    await page.route('**/api/console/auth/stream/ticket', (route) =>
      route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'FORBIDDEN', message: 'injected no stream' }),
      }),
    )
    let mainRequests = 0
    await page.route('**/api/console/queries/instances**', async (route) => {
      const url = new URL(route.request().url())
      if (url.pathname !== '/api/console/queries/instances') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: okBody(instanceRow()),
        })
      }
      if (url.searchParams.get('pageSize') !== '15') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: okBody({ items: [], total: 0, page: 1, pageSize: 1 }),
        })
      }
      mainRequests += 1
      if (mainRequests === 1) return route.abort('failed')
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: okBody({ items: [instanceRow()], total: 1, page: 1, pageSize: 15 }),
      })
    })

    await page.goto('/monitor/job-instances', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.el-table__row').filter({ hasText: 'JOB_DEMO' })).toBeVisible({
      timeout: 15_000,
    })
    expect(mainRequests).toBe(2)
    await page.waitForTimeout(1_200)
    expect(mainRequests).toBe(2)
  })

  test('状态计数部分失败不阻断主列表，计数请求保持有界', async ({ page }) => {
    await installUiHarnessMocks(page, 'light')
    await page.route('**/api/console/auth/stream/ticket', (route) =>
      route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'FORBIDDEN', message: 'injected no stream' }),
      }),
    )
    let countRequests = 0
    await page.route('**/api/console/queries/instances**', async (route) => {
      const url = new URL(route.request().url())
      if (url.pathname !== '/api/console/queries/instances') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: okBody(instanceRow()),
        })
      }
      if (url.searchParams.get('pageSize') === '15') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: okBody({ items: [instanceRow()], total: 1, page: 1, pageSize: 15 }),
        })
      }
      countRequests += 1
      return route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'SERVICE_UNAVAILABLE', message: 'counts unavailable' }),
      })
    })

    await page.goto('/monitor/job-instances', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.el-table__row').filter({ hasText: 'JOB_DEMO' })).toBeVisible({
      timeout: 15_000,
    })
    await expect(page.locator('.pro-table .empty-state')).toHaveCount(0)
    // 5 个状态计数各自最多 1 次原始请求 + 2 次幂等重试。
    await expect.poll(() => countRequests, { timeout: 5_000 }).toBe(15)
    await page.waitForTimeout(1_200)
    expect(countRequests, '计数失败重试耗尽后不得继续请求').toBe(15)
  })

  test('旧分块被 SPA HTML 回退时仍只自动重载一次并恢复目标页', async ({ page }) => {
    await installUiHarnessMocks(page, 'light')
    let chunkRequests = 0
    await page.route('**/src/views/file-center/FileList.vue**', async (route) => {
      chunkRequests += 1
      if (chunkRequests === 1) {
        return route.fulfill({
          status: 200,
          contentType: 'text/html; charset=utf-8',
          body: '<!doctype html><html><body>SPA fallback</body></html>',
        })
      }
      return route.continue()
    })

    await page.goto('/ops/summary', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.layout-root')).toBeVisible({ timeout: 15_000 })
    await page.getByRole('button', { name: '文件管理', exact: true }).click()
    await page.locator('a[href="/files/list"]').first().click()

    await expect(page).toHaveURL(/\/files\/list$/, { timeout: 15_000 })
    await expect(page.locator('.workspace-card').first()).toBeVisible({ timeout: 15_000 })
    expect(chunkRequests, 'HTML 回退错误应触发一次重载并重新请求').toBeGreaterThanOrEqual(2)
    const stableRequests = chunkRequests
    await page.waitForTimeout(800)
    expect(chunkRequests, '恢复后不得反复刷新').toBe(stableRequests)
  })

})
