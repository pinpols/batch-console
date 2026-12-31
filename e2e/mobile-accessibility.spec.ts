import { devices } from '@playwright/test'
import { test, expect } from './support/fixtures'
import { E2E_LOCALES, e2eText, installE2eLocale } from './support/i18n'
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
              '/monitor/job-instances',
              '/observability/alerts',
              '/observability/queries',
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
  const fullId = card.locator('.m-file-trace__full-value')
  await expect(fullId).toBeVisible()
  await expect(fullId).toHaveText(traceId)
  expect(await fullId.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await card.getByRole('button', { name: e2eText('common.copy') }).press('Enter')
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(traceId)

  const otherTraceId = '0123456789abcdefabcdef0123456789'
  const other = page.locator('.m-card').filter({ hasText: FIXTURES.files[1].fileName })
  await expect(other.locator('.m-file-trace__full-value')).toHaveText(otherTraceId)
  await other.getByRole('button', { name: e2eText('common.copy') }).tap()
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

test('approval cards keep long targets, submitters, dates, and rejection reasons in aligned rows', async ({
  page,
}) => {
  const rows: Array<(typeof FIXTURES.approvals)[number] & { rejectionReason?: string }> = [
    {
      ...FIXTURES.approvals[0],
      approvalStatus: 'REJECTED',
      targetType: 'JOB_INSTANCE',
      targetId: 'RECONCILIATION_SETTLEMENT_DAILY_EXPORT_REPORT_20261202_0001',
      requesterId: 'op-ta',
      rejectionReason:
        '当前业务日已完成对账，无需重复补偿。请检查上游文件的批次日期和对账结果，避免重复提交。',
    },
    {
      ...FIXTURES.approvals[0],
      approvalNo: FIXTURES.approvals[1].approvalNo,
      approvalStatus: 'REJECTED',
      targetType: 'JOB_INSTANCE',
      targetId: 'TA_IMPORT_CUSTOMER',
      requesterId: 'op-ta',
    },
  ]
  await page.setViewportSize({ width: 320, height: 640 })
  await seedBrowserStorage(page, { theme: 'dark' })
  await page.route('**/api/console/queries/approvals?*', (route) => {
    const status = new URL(route.request().url()).searchParams.get('approvalStatus')
    const items = rows.filter((row) => !status || row.approvalStatus === status)
    return route.fulfill(result({ items, total: items.length, page: 1, pageSize: 15 }))
  })
  await page.goto('/m/approvals')
  await page.getByRole('button', { name: e2eText('mobile.approvals.filterRejected') }).tap()

  for (const row of rows) {
    const card = page.locator('.m-card').filter({ hasText: row.approvalNo })
    const meta = card.locator('.m-card__meta')
    await expect(meta).toContainText(row.targetId)
    await expect(meta).toContainText(row.requesterId)
    const keys = ['mobile.approvals.target', 'mobile.approvals.submitter', 'mobile.tenants.created']
    if (row.rejectionReason) {
      const reasonKey = 'mobile.approvals.rejectionReason'
      keys.push(reasonKey)
      const reason = meta.getByText(row.rejectionReason, { exact: true })
      await expect(reason).toBeVisible()
      const reasonBox = (await reason.boundingBox())!
      const labelBox = (await meta.getByText(e2eText(reasonKey), { exact: true }).boundingBox())!
      const submitterBox = (await meta.getByText(row.requesterId, { exact: true }).boundingBox())!
      expect(reasonBox.x).toBeGreaterThan(labelBox.x + labelBox.width)
      expect(reasonBox.x + reasonBox.width).toBeCloseTo(submitterBox.x + submitterBox.width, 0)
      expect(reasonBox.height).toBeGreaterThan(submitterBox.height)
    }

    const firstLabel = await meta.getByText(e2eText(keys[0]), { exact: true }).boundingBox()
    let previousY = -1
    for (const key of keys) {
      const label = meta.getByText(e2eText(key), { exact: true })
      await expect(label).toBeVisible()
      const box = await label.boundingBox()
      expect(box!.x).toBeCloseTo(firstLabel!.x, 0)
      expect(box!.y).toBeGreaterThan(previousY)
      previousY = box!.y
    }
    expect(await meta.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
  }
})

test('catch-up cards show trace IDs beside their labels and copy the full value', async ({
  page,
  context,
}) => {
  const longTraceId = traceId.repeat(2)
  const row = {
    id: 71,
    requestId: 'REQUEST-71',
    workflowCode: 'DAILY_EXPORT',
    approvalNo: FIXTURES.approvals[0].approvalNo,
    approvalStatus: 'PENDING',
    requestStatus: 'PENDING_APPROVAL',
    bizDate: '2026-12-02',
    createdAt: snapshot.generatedAt,
    traceId: longTraceId,
  }
  await page.setViewportSize({ width: 320, height: 640 })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.route('**/api/console/queries/catch-up-approvals?*', (route) =>
    route.fulfill(result({ items: [row], total: 1, page: 1, pageSize: 15 })),
  )
  await page.goto('/m/approvals?tab=catch-up')
  const card = page.locator('.m-card').filter({ hasText: row.requestId })
  const traceLabel = card.getByText(e2eText('common.trace'), { exact: true })
  const traceButton = card.getByRole('button', {
    name: `${e2eText('common.copy')} ${e2eText('common.trace')} ${longTraceId}`,
  })
  await expect(traceButton).toBeVisible()
  const labelBox = (await traceLabel.boundingBox())!
  const valueBox = (await traceButton.boundingBox())!
  const metaBox = (await card.locator('.m-card__meta').boundingBox())!
  expect(valueBox.x).toBeGreaterThan(labelBox.x + labelBox.width)
  expect(valueBox.y).toBeLessThan(labelBox.y + labelBox.height)
  expect(valueBox.x + valueBox.width).toBeLessThan(metaBox.x + metaBox.width)
  await expect(traceButton).toHaveCSS('white-space', 'nowrap')
  await expect(traceButton).toHaveCSS('text-overflow', 'ellipsis')
  expect(await traceButton.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(
    true,
  )

  await traceButton.tap()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(longTraceId)
})

test('expanded approval cards preserve keyboard activation of their copy button', async ({
  page,
  context,
}) => {
  const rows = FIXTURES.approvals.map((row) => ({ ...row, approvalStatus: 'APPROVED' }))
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.route('**/api/console/queries/approvals?*', (route) => {
    const status = new URL(route.request().url()).searchParams.get('approvalStatus')
    const items = rows.filter((row) => !status || row.approvalStatus === status)
    return route.fulfill(result({ items, total: items.length, page: 1, pageSize: 15 }))
  })
  await page.goto('/m/approvals')
  await page.getByRole('button', { name: e2eText('mobile.approvals.filterApproved') }).tap()

  const approvalNo = rows[0].approvalNo
  const card = page.locator('.m-wallet-card').filter({ hasText: approvalNo })
  await expect(card).toBeVisible()
  await expect(card).toHaveAttribute('aria-expanded', 'false')
  await card.press('Enter')
  await expect(card).toHaveAttribute('aria-expanded', 'true')
  const copy = card.getByRole('button', {
    name: `${e2eText('common.copy')} ${e2eText('mobile.approvals.approvalNo')} ${approvalNo}`,
  })
  await expect(copy).toBeVisible()
  await copy.press('Enter')
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(approvalNo)
  await expect(copy).toBeVisible()
})

for (const locale of E2E_LOCALES) {
  for (const { route, endpoint, countPayload, lastButtonKey } of [
    {
      route: '/m/alerts',
      endpoint: '**/api/console/queries/alerts*',
      countPayload: {
        items: [],
        total: 150,
        page: 1,
        pageSize: 20,
      },
      lastButtonKey: 'mobile.alerts.filterAll',
    },
    {
      route: '/m/approvals',
      endpoint: '**/api/console/queries/approvals*',
      countPayload: {
        items: [],
        total: 150,
        page: 1,
        pageSize: 20,
      },
      lastButtonKey: 'mobile.approvals.filterAll',
    },
  ]) {
    test(`MUI-01 · ${route} (${locale}) 320px filters remain reachable with 99+ badges`, async ({
      page,
    }) => {
      await installE2eLocale(page, locale)
      await page.setViewportSize({ width: 320, height: 640 })
      await page.route(endpoint, (routeReq) => routeReq.fulfill(result(countPayload)))
      await page.goto(route)

      const group = page.getByRole('group', { name: e2eText('common.status', locale), exact: true })
      await expect(group).toBeVisible()
      // 确认多个选项同时显示 99+ 徽章
      await expect(group.locator('.m-tab__badge', { hasText: '99+' }).first()).toBeVisible()
      // 页面整体不发生横向溢出
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= 320)).toBe(true)

      const buttons = group.getByRole('button')
      const count = await buttons.count()
      expect(count).toBeGreaterThanOrEqual(4)

      const lastBtn = group.getByRole('button', { name: e2eText(lastButtonKey, locale) })
      await lastBtn.scrollIntoViewIfNeeded()
      await lastBtn.click()
      await expect(lastBtn).toHaveAttribute('aria-pressed', 'true')
      await expect(lastBtn).toHaveClass(/m-tab--active/)
    })
  }
}

test('MUI-03 · alert and job detail navigate to mobile logs with full traceId and clean return', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  const alertRow = {
    id: 501,
    alertType: 'JOB_FAILED',
    severity: 'CRITICAL',
    status: 'OPEN',
    occurrenceCount: 3,
    lastSeenAt: '2026-12-03T10:00:00Z',
    traceId,
    message: 'Job failed in test',
  }
  const jobRow = {
    ...FIXTURES.instances[0],
    traceId,
  }
  await page.route('**/api/console/queries/alerts*', (route) =>
    route.fulfill(result({ items: [alertRow], total: 1, page: 1, pageSize: 20 })),
  )
  await page.route('**/api/console/queries/instances/1001*', (route) =>
    route.fulfill(result(jobRow)),
  )
  await page.route('**/api/console/queries/execution-logs*', (route) =>
    route.fulfill(
      result({
        items: [
          {
            id: 801,
            operationType: 'JOB_EXECUTE',
            operationResult: 'FAILED',
            traceId,
            createdAt: '2026-12-03T10:00:00Z',
          },
        ],
        total: 1,
        page: 1,
        pageSize: 20,
      }),
    ),
  )

  // 1) 从告警进入移动端日志再返回（Trace ID 默认折叠，展开后可查看/复制完整 ID）
  await page.goto('/m/alerts')
  const traceToggle = page.locator('.m-alert-card__trace-toggle').first()
  await expect(traceToggle).toHaveAttribute('aria-expanded', 'false')
  await traceToggle.click()
  await expect(traceToggle).toHaveAttribute('aria-expanded', 'true')
  const alertTraceBtn = page.locator('.m-trace-row__id').first()
  await expect(alertTraceBtn).toHaveText(traceId)
  await page.getByRole('button', { name: e2eText('mobile.alerts.viewLogs') }).click()
  await expect(page).toHaveURL(new RegExp(`/m/logs\\?traceId=${traceId}`))
  await expect(
    page.getByRole('textbox', { name: e2eText('mobile.executionLog.placeholderTrace') }),
  ).toHaveValue(traceId)
  await page.goBack()
  await expect(page).toHaveURL(/\/m\/alerts/)

  // 2) 从作业详情进入移动端日志再返回
  await page.goto('/m/jobs/1001')
  await expect(page.getByText(traceId)).toBeVisible()
  await page.getByRole('button', { name: e2eText('mobile.jobDetail.viewLogs') }).click()
  await expect(page).toHaveURL(new RegExp(`/m/logs\\?traceId=${traceId}`))
  await expect(
    page.getByRole('textbox', { name: e2eText('mobile.executionLog.placeholderTrace') }),
  ).toHaveValue(traceId)
  await page.goBack()
  await expect(page).toHaveURL(/\/m\/jobs\/1001/)
})

test('MUI-08 · file list shows skeleton while loading and does not flash 0 count', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  let releaseFiles!: () => void
  const filesGate = new Promise<void>((resolve) => {
    releaseFiles = resolve
  })

  await page.route('**/api/console/queries/files?*', async (route) => {
    await filesGate
    const url = new URL(route.request().url())
    const pageSize = url.searchParams.get('pageSize')
    if (pageSize === '1') {
      await route.fulfill(result({ items: [], total: 4, page: 1, pageSize: 1 }))
      return
    }
    await route.fulfill(
      result({ items: FIXTURES.files, total: FIXTURES.files.length, page: 1, pageSize: 20 }),
    )
  })

  await page.goto('/m/files')
  // 首屏加载中：应展示骨架屏，今日到达计数未返回前不渲染数字（不闪 0），不展示空态
  await expect(page.locator('.m-skel')).toBeVisible()
  await expect(page.locator('.m-file-subfilter__num')).toHaveCount(0)
  await expect(page.locator('.m-empty')).toHaveCount(0)

  // 释放响应后展示真实计数和文件卡片
  releaseFiles()
  await expect(page.locator('.m-file-subfilter__num').first()).toHaveText('4')
  await expect(page.locator('.m-card').filter({ hasText: FIXTURES.files[0].fileName })).toBeVisible()
})
