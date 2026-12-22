import { expect, test, type Page } from '@playwright/test'
import { e2eText } from './support/i18n'
import { installResourceTracker, readResourceSnapshot } from './support/resource-tracker'
import { writePerformanceEvidence } from './support/performance-evidence'
import { installUiHarnessMocks } from './support/ui-harness-mocks'

test.use({ storageState: { cookies: [], origins: [] }, serviceWorkers: 'block' })

async function openSidebarRoute(page: Page, groupName: string, href: string): Promise<void> {
  const link = page.locator(`a[href="${href}"]`).first()
  if (!(await link.isVisible().catch(() => false))) {
    await page.getByRole('button', { name: groupName, exact: true }).first().click()
  }
  await expect(link).toBeVisible({ timeout: 5_000 })
  await link.click()
  await expect(page).toHaveURL(new RegExp(`${href.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\?|$)`))
}

async function setDocumentHidden(page: Page, hidden: boolean): Promise<void> {
  await page.evaluate((nextHidden) => {
    const holder = window as unknown as { __visibilityProbeHidden?: boolean }
    if (!Object.getOwnPropertyDescriptor(document, 'hidden')) {
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        get: () => Boolean(holder.__visibilityProbeHidden),
      })
    }
    if (!Object.getOwnPropertyDescriptor(document, 'visibilityState')) {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => (holder.__visibilityProbeHidden ? 'hidden' : 'visible'),
      })
    }
    holder.__visibilityProbeHidden = nextHidden
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
}

test.describe('lifecycle · 长稳与资源释放', () => {
  test('反复路由与 KeepAlive 切换后计时器、监听器、观察器和 SSE 不增长', async ({
    page,
  }) => {
    const soak = process.env.PERF_SOAK === '1'
    const rounds = soak ? 8 : 3
    test.setTimeout(soak ? 240_000 : 120_000)
    await page.setViewportSize({ width: 1280, height: 720 })
    await installResourceTracker(page)
    await installUiHarnessMocks(page, 'light')

    await page.goto('/approvals?tab=general', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.approval-table .el-table__row').first()).toBeVisible({
      timeout: 15_000,
    })

    // 预热三个 KeepAlive 缓存页并回到基线页
    await openSidebarRoute(page, '文件管理', '/files/list')
    await expect(page.locator('.workspace-card').first()).toBeVisible({ timeout: 15_000 })
    await page.waitForTimeout(500)
    await openSidebarRoute(page, '运行监控', '/monitor/job-instances')
    await expect(page.locator('.el-table__row').first()).toBeVisible({ timeout: 15_000 })
    await page.waitForTimeout(800)
    await openSidebarRoute(page, '工作台', '/approvals')
    await expect(page.locator('.approval-table .el-table__row').first()).toBeVisible({
      timeout: 15_000,
    })
    await page.waitForTimeout(800)

    const baseline = await readResourceSnapshot(page)
    let requestsDuringIdle = 0
    const requestListener = () => {
      requestsDuringIdle += 1
    }
    page.on('request', requestListener)

    for (let round = 0; round < rounds; round += 1) {
      await openSidebarRoute(page, '文件管理', '/files/list')
      await expect(page.locator('.workspace-card').first()).toBeVisible({ timeout: 15_000 })
      await page.waitForTimeout(300)
      await openSidebarRoute(page, '运行监控', '/monitor/job-instances')
      await expect(page.locator('.el-table__row').first()).toBeVisible({ timeout: 15_000 })
      await page.waitForTimeout(300)
      await openSidebarRoute(page, '工作台', '/approvals')
      await expect(page.locator('.approval-table .el-table__row').first()).toBeVisible({
        timeout: 15_000,
      })
      await page.waitForTimeout(300)
    }

    await page.waitForTimeout(500)
    requestsDuringIdle = 0
    await page.waitForTimeout(1_000)
    const after = await readResourceSnapshot(page)
    const idleRequests = requestsDuringIdle
    page.off('request', requestListener)
    requestsDuringIdle = 0

    expect(after.activeIntervals, '活跃计时器不得随切换累积').toBeLessThanOrEqual(
      baseline.activeIntervals,
    )
    expect(after.activeWindowListeners, 'window 监听器不得随切换累积').toBeLessThanOrEqual(
      baseline.activeWindowListeners,
    )
    expect(after.activeDocumentListeners, 'document 监听器不得随切换累积').toBeLessThanOrEqual(
      baseline.activeDocumentListeners,
    )
    expect(after.activeObservers, '观察器不得随切换累积').toBeLessThanOrEqual(
      baseline.activeObservers,
    )
    expect(after.activeEventSources, '离开实时页面后不得残留 SSE 连接').toBe(0)
    expect(after.activeAnimationFrames, '静置后不应持续动画帧').toBeLessThanOrEqual(
      baseline.activeAnimationFrames + 1,
    )
    expect(idleRequests, '回到基线页静置后不应继续请求').toBe(0)
    expect(after.peakEventSources, '切换与缓存期间不得并行建立多个 SSE 订阅').toBeLessThanOrEqual(1)
    await writePerformanceEvidence(page, 'lifecycle-route-cycles.json', {
      scenario: 'route-keepalive-cycles',
      soak,
      rounds,
      baseline,
      after,
      idleRequests,
    })
  })

  test('详情抽屉反复开关后节点与资源回到基线附近', async ({ page }) => {
    const soak = process.env.PERF_SOAK === '1'
    const rounds = soak ? 12 : 6
    test.setTimeout(soak ? 180_000 : 90_000)
    await page.setViewportSize({ width: 1280, height: 720 })
    await installResourceTracker(page)
    await installUiHarnessMocks(page, 'light')
    await page.goto('/approvals?tab=general', { waitUntil: 'domcontentloaded' })

    const row = page.locator('.approval-table .el-table__row').first()
    await expect(row).toBeVisible({ timeout: 15_000 })
    // 预热一次抽屉，区分首次挂载的有界缓存与重复开关泄漏
    await row.getByRole('button', { name: e2eText('approvals.actionDetail') }).click()
    const warmDrawer = page.locator('.el-drawer').filter({ visible: true }).first()
    await expect(warmDrawer).toBeVisible({ timeout: 5_000 })
    await page.keyboard.press('Escape')
    await expect(warmDrawer).toBeHidden({ timeout: 5_000 })
    await page.waitForTimeout(500)
    const baseline = await readResourceSnapshot(page)
    const domBaseline = await page.evaluate(() => document.querySelectorAll('*').length)

    for (let round = 0; round < rounds; round += 1) {
      await row.getByRole('button', { name: e2eText('approvals.actionDetail') }).click()
      const drawer = page.locator('.el-drawer').filter({ visible: true }).first()
      await expect(drawer).toBeVisible({ timeout: 5_000 })
      await page.keyboard.press('Escape')
      await expect(drawer).toBeHidden({ timeout: 5_000 })
    }
    await page.waitForTimeout(500)
    const after = await readResourceSnapshot(page)
    const domAfter = await page.evaluate(() => document.querySelectorAll('*').length)

    expect(after.activeIntervals).toBeLessThanOrEqual(baseline.activeIntervals)
    expect(after.activeWindowListeners).toBeLessThanOrEqual(baseline.activeWindowListeners)
    expect(after.activeDocumentListeners).toBeLessThanOrEqual(baseline.activeDocumentListeners)
    expect(after.activeObservers).toBeLessThanOrEqual(baseline.activeObservers)
    expect(after.activeEventSources).toBe(0)
    expect(domAfter, `DOM 节点从 ${domBaseline} 增长到 ${domAfter}`).toBeLessThanOrEqual(
      domBaseline + 40,
    )
    await writePerformanceEvidence(page, 'lifecycle-drawer-cycles.json', {
      scenario: 'detail-drawer-cycles',
      soak,
      rounds,
      baseline,
      after,
      domBaseline,
      domAfter,
    })
  })

  test('手机端隐藏与恢复只暂停并恢复同一组自动刷新计时器', async ({ page }) => {
    test.setTimeout(90_000)
    const rounds = process.env.PERF_SOAK === '1' ? 8 : 3
    await page.setViewportSize({ width: 390, height: 844 })
    await installResourceTracker(page)
    await installUiHarnessMocks(page, 'light')
    await page.goto('/m/ops/summary', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.mobile-layout')).toBeVisible({ timeout: 15_000 })
    await page.waitForTimeout(800)

    const visible = await readResourceSnapshot(page)
    await setDocumentHidden(page, true)
    await page.waitForTimeout(300)
    const hidden = await readResourceSnapshot(page)
    expect(hidden.activeIntervals, '隐藏后自动刷新计时器应暂停').toBeLessThan(
      visible.activeIntervals,
    )
    await setDocumentHidden(page, false)
    await page.waitForTimeout(300)
    const resumed = await readResourceSnapshot(page)
    expect(resumed.activeIntervals, '恢复可见后应恢复原计时器且不重复').toBe(
      visible.activeIntervals,
    )

    for (let round = 0; round < rounds; round += 1) {
      await setDocumentHidden(page, true)
      await page.waitForTimeout(150)
      await setDocumentHidden(page, false)
      await page.waitForTimeout(200)
    }
    const after = await readResourceSnapshot(page)
    expect(after.activeIntervals, '多次前后台切换后保持单份计时器').toBe(visible.activeIntervals)
    expect(after.activeWindowListeners).toBeLessThanOrEqual(visible.activeWindowListeners)
    expect(after.activeDocumentListeners).toBeLessThanOrEqual(visible.activeDocumentListeners)
    expect(after.activeEventSources).toBe(0)
    await writePerformanceEvidence(page, 'lifecycle-mobile-visibility.json', {
      scenario: 'mobile-visibility-cycles',
      soak: process.env.PERF_SOAK === '1',
      rounds,
      visible,
      hidden,
      resumed,
      after,
    })
  })
})
