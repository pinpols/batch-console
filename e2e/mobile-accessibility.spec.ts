import { devices } from '@playwright/test'
import { test, expect } from './support/fixtures'
import { e2eText, installE2eLocale } from './support/i18n'
import { FIXTURES, installMobileMocks } from './support/mobile-mocks'
import { seedBrowserStorage } from './support/storage'

test.use({ ...devices['Pixel 5'], storageState: { cookies: [], origins: [] } })

const tenantId = 'tc'
const traceId = '0123456789abcdef0123456789abcdef'
const snapshot = {
  tenantId,
  workflowRunId: 7,
  workflowVersion: 2,
  runStatus: 'RUNNING',
  snapshotAvailable: true,
  generatedAt: '2026-12-03T10:00:00Z',
  nodes: [],
  edges: [],
}

function result(data: unknown) {
  return { json: { code: 'SUCCESS', message: 'ok', data } }
}

test.beforeEach(async ({ page }) => {
  await installE2eLocale(page)
  await seedBrowserStorage(page, { session: '1', tenantId, onboardingDone: '1' })
  await page.route('**/api/console/**', (route) =>
    route.fulfill(result({ items: [], total: 0, page: 1, pageSize: 15 })),
  )
  await installMobileMocks(page, {
    files: FIXTURES.files.map((file, index) => ({
      ...file,
      traceId: index === 0 ? traceId : '0123456789abcdefabcdef0123456789',
    })),
  })
  await page.route('**/api/console/auth/me', (route) =>
    route.fulfill(
      result({
        username: 'mobile-e2e',
        tenantId,
        authorities: ['ROLE_TENANT_ADMIN'],
        menus: [
          {
            key: 'mobile-e2e',
            title: 'Mobile fixtures',
            children: [
              '/files/list',
              '/workflow/definitions',
              '/monitor/workflow-runs',
              '/observability/alerts',
              '/approvals',
            ].map((path) => ({ path, title: path })),
          },
        ],
      }),
    ),
  )
})

test('MUI-02 · landscape account dialog takes and returns keyboard focus', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 })
  await page.goto('/m/files')
  const name = e2eText('mobile.appBar.accountMenu')
  const opener = page.getByRole('button', { name })
  await opener.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name })
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('[tabindex="-1"]')).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  const logout = dialog.getByRole('button', { name: e2eText('mobile.appBar.logout') })
  await expect(logout).toBeFocused()
  await expect(logout).toBeInViewport()
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('button').first()).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()
})

test('MUI-04 · file cards copy each full trace ID with the keyboard or touch', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/m/files')
  const card = page.locator('.m-card').filter({ hasText: FIXTURES.files[0].fileName })
  const disclosure = card.locator('summary')
  await expect(disclosure).toContainText(e2eText('common.trace'))
  await disclosure.press('Enter')
  const details = card.locator('.m-file-trace__details')
  await expect(details).toBeVisible()
  await expect(details).toContainText(traceId)
  await details.getByRole('button', { name: e2eText('common.copy') }).press('Enter')
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(traceId)
  await disclosure.press('Enter')
  await expect(details).toBeHidden()

  const otherTraceId = '0123456789abcdefabcdef0123456789'
  const other = page.locator('.m-card').filter({ hasText: FIXTURES.files[1].fileName })
  await other.locator('summary').tap()
  const otherDetails = other.locator('.m-file-trace__details')
  await expect(otherDetails).toContainText(otherTraceId)
  await otherDetails.getByRole('button', { name: e2eText('common.copy') }).tap()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(otherTraceId)
})

test('MUI-05 · workflow graph nodes open a full-screen modal from the keyboard', async ({
  page,
}) => {
  const node = { nodeCode: 'reviewJob', nodeName: 'Review job', nodeType: 'JOB' }
  await page.route('**/api/console/workflow-definitions/3?*', (route) =>
    route.fulfill(result({ id: 3, workflowCode: 'ACCESS', workflowName: 'Access', nodes: [node] })),
  )
  await page.route('**/api/console/workflow-definitions/3/mermaid?*', (route) =>
    route.fulfill(result({ mermaid: 'flowchart TD\n  reviewJob[Review job]' })),
  )
  await page.goto('/m/workflow/3')
  const opener = page.getByRole('button', { name: node.nodeName })
  await expect(opener).toBeVisible({ timeout: 25_000 })
  await opener.focus()
  await page.keyboard.press('Space')
  const dialog = page.getByRole('dialog', { name: node.nodeName })
  await expect(dialog.locator('[tabindex="-1"]')).toBeFocused()
  const viewport = page.viewportSize()!
  const bounds = await dialog.boundingBox()
  expect(bounds).toMatchObject({ x: 0, y: 0, width: viewport.width, height: viewport.height })
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()
  await page.keyboard.press('Enter')
  await dialog.getByRole('button', { name: e2eText('common.close') }).click()
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()
  await opener.tap()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: e2eText('common.close') }).tap()
  await expect(dialog).toBeHidden()
})

test('MUI-06 · a disconnected workflow keeps its snapshot and allows manual refresh at 320px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  let served = snapshot
  await page.route('**/api/console/auth/stream/ticket', (route) =>
    route.fulfill(result({ ticket: 'mobile-progress-test' })),
  )
  await page.route('**/api/console/workflow-runs/7/execution-progress?*', (route) =>
    route.fulfill(result(served)),
  )
  await page.route('**/api/console/workflow-runs/7/execution-progress/events?*', (route) =>
    route.abort('failed'),
  )
  await page.goto('/m/workflow/run/7')
  const time = page.locator(`time[datetime="${snapshot.generatedAt}"]`)
  const reconnecting = page.getByText(e2eText('liveStatus.reconnecting'), { exact: true })
  const refresh = page.getByRole('button', { name: e2eText('common.refresh'), exact: true })
  await expect(time).toBeVisible()
  await expect(reconnecting).toBeVisible()
  await expect(
    page.getByRole('progressbar', { name: e2eText('workflowProgress.completionLabel') }),
  ).toBeVisible()
  await expect(refresh).toBeVisible()
  for (const element of [time, reconnecting, refresh]) {
    const box = await element.boundingBox()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(320)
  }
  served = { ...snapshot, generatedAt: '2026-12-03T10:01:00Z' }
  await Promise.all([
    page.waitForRequest((request) =>
      new URL(request.url()).pathname.endsWith('/execution-progress'),
    ),
    refresh.press('Enter'),
  ])
  await expect(page.locator(`time[datetime="${served.generatedAt}"]`)).toBeVisible()
})

for (const { route, initial, next } of [
  { route: '/m/alerts', initial: 'mobile.alerts.filterOpen', next: 'mobile.alerts.filterAcked' },
  {
    route: '/m/approvals',
    initial: 'mobile.approvals.filterPending',
    next: 'mobile.approvals.filterApproved',
  },
]) {
  test(`MUI-07 · ${route} filters expose their selected state and respond to the keyboard`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await page.goto(route)
    const group = page.getByRole('group', { name: e2eText('common.status'), exact: true })
    const first = group.getByRole('button', { name: e2eText(initial) })
    const second = group.getByRole('button', { name: e2eText(next) })
    await expect(first).toHaveAttribute('aria-pressed', 'true')
    await first.focus()
    await page.keyboard.press('Tab')
    await expect(second).toBeFocused()
    await page.keyboard.press('Space')
    await expect(second).toHaveAttribute('aria-pressed', 'true')
    await expect(first).toHaveAttribute('aria-pressed', 'false')
  })
}
