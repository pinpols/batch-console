import { expect, test, type Locator, type Page } from '@playwright/test'
import { e2eText, installE2eLocale } from './support/i18n'
import { seedBrowserStorage } from './support/storage'
import { installUiHarnessMocks } from './support/ui-harness-mocks'
import {
  installApprovalVisualFixture,
  installJobProgressVisualFixture,
  installMobileWalletVisualFixture,
  installVisualEventSourceStub,
} from './support/visual-fixtures'

async function waitForVisualReady(page: Page, target: Locator): Promise<void> {
  await expect(target).toBeVisible({ timeout: 20_000 })
  await page.waitForFunction(
    () =>
      !Array.from(document.querySelectorAll<HTMLElement>('.el-loading-mask')).some((el) => {
        const rect = el.getBoundingClientRect()
        return rect.width > 0 && rect.height > 0 && getComputedStyle(el).display !== 'none'
      }),
    undefined,
    { timeout: 15_000 },
  )
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(250)
}

test.describe('登录入口视觉基线', () => {
  test.beforeEach(async ({ page }) => {
    await installE2eLocale(page)
    await page.route(
      (url) => url.pathname.startsWith('/api/'),
      (route) =>
        route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: '{"code":"UNAUTHORIZED"}',
        }),
    )
    await seedBrowserStorage(page, { theme: 'dark' })
  })

  test('登录入口视觉基线', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'networkidle' })
    await expect(
      page.getByRole('button', { name: e2eText('login.submit'), exact: true }),
    ).toBeVisible()
    await expect(page.locator('.app-startup')).toHaveCount(0)
    await page.evaluate(() => document.fonts.ready)
    await expect(page).toHaveScreenshot('login-dark-zh.png', { fullPage: true })
  })
})

test.describe('业务状态视觉基线', () => {
  test.use({ colorScheme: 'light' })

  test('审批操作列固定状态', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await installUiHarnessMocks(page, 'light')
    await installApprovalVisualFixture(page)
    await page.goto('/approvals?tab=general', { waitUntil: 'domcontentloaded' })

    const selfRow = page
      .locator('.approval-table .el-table__row')
      .filter({ hasText: 'APR-SELF-0001' })
      .first()
    await expect(selfRow).toBeVisible({ timeout: 15_000 })
    await expect(
      page.locator('.approval-table .el-table__row').filter({ hasText: 'APR-OTHER-0002' }).first(),
    ).toBeVisible()
    await expect(
      selfRow.getByRole('button', { name: e2eText('approvals.actionApprove') }),
    ).toBeDisabled()

    const table = page.locator('.el-table.approval-table').first()
    await waitForVisualReady(page, table)
    await expect(table).toHaveScreenshot('approval-actions-light-zh.png')
  })

  test('审批查询栏固定状态', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await installUiHarnessMocks(page, 'light')
    await installApprovalVisualFixture(page)
    await page.goto('/approvals?tab=general', { waitUntil: 'domcontentloaded' })

    const queryBar = page.locator('.query-form').first()
    await waitForVisualReady(page, queryBar)
    const pendingRadio = queryBar
      .locator('.approval-status-field')
      .getByRole('radio', { name: e2eText('enum.approvalStatus.PENDING'), exact: true })
    await pendingRadio.click()
    await expect(pendingRadio).toHaveAttribute('aria-checked', 'true')
    await expect(
      queryBar.getByRole('button', { name: e2eText('common.search'), exact: true }),
    ).toBeEnabled({ timeout: 10_000 })
    const keywordInput = queryBar.getByPlaceholder(e2eText('approvals.keywordPlaceholder'))
    if (await keywordInput.isVisible()) {
      await keywordInput.fill('APR-2026')
    } else {
      const moreTrigger = queryBar.locator('.query-more-trigger')
      await expect(moreTrigger).toBeVisible()
      await moreTrigger.click()
      const popover = page.locator('.query-more-popover').filter({ has: page.getByPlaceholder(e2eText('approvals.keywordPlaceholder')) }).first()
      await expect(popover).toBeVisible()
      const overflowKeyword = popover.getByPlaceholder(e2eText('approvals.keywordPlaceholder'))
      await overflowKeyword.fill('APR-2026')
      await expect(overflowKeyword).toHaveValue('APR-2026')
      await moreTrigger.click()
      await expect(popover).toBeHidden()
    }

    await waitForVisualReady(page, queryBar)
    await expect(queryBar).toHaveScreenshot('approval-query-bar-light-zh.png')
  })

  test('作业进度条固定状态', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await installVisualEventSourceStub(page)
    await installUiHarnessMocks(page, 'light')
    await installJobProgressVisualFixture(page)
    await page.goto('/monitor/job-instances/1001', { waitUntil: 'domcontentloaded' })

    const panel = page
      .locator('.section-card')
      .filter({ hasText: e2eText('jobProgress.title') })
      .first()
    await waitForVisualReady(page, panel)
    await expect(panel.locator('.job-progress__counts')).toHaveCount(2)
    await expect(panel.locator('.el-progress')).toHaveCount(2)
    await expect(panel.locator('.live-status-badge__label')).toHaveText(e2eText('liveStatus.live'))
    await expect(panel).toHaveScreenshot('job-progress-bars-light-zh.png')
  })

  test('危险操作确认框固定状态', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await installUiHarnessMocks(page, 'light')
    await page.goto('/system/api-keys', { waitUntil: 'domcontentloaded' })

    const row = page.locator('.el-table__row').filter({ hasText: 'ops-service-key-1' }).first()
    await expect(row).toBeVisible({ timeout: 15_000 })
    await row.getByRole('button', { name: e2eText('apiKeyList.actionRevoke'), exact: true }).click()

    const dialog = page.locator('.confirm-dialog--danger').first()
    await expect(dialog).toBeVisible({ timeout: 5_000 })
    await expect(dialog).toContainText(e2eText('apiKeyList.revokeConsequence'))
    await expect(dialog).toContainText(e2eText('dangerConfirm.irreversibleNote'))
    await page.waitForTimeout(250)
    await expect(dialog).toHaveScreenshot('danger-confirm-revoke-api-key-light-zh.png')
  })

  test('手机审批叠卡固定状态', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await installUiHarnessMocks(page, 'light')
    await installMobileWalletVisualFixture(page)
    await page.goto('/m/approvals', { waitUntil: 'domcontentloaded' })

    const approvedTab = page
      .locator('.m-tabs .m-tab')
      .filter({ hasText: e2eText('mobile.approvals.filterApproved') })
      .first()
    await expect(approvedTab).toBeVisible({ timeout: 15_000 })
    await approvedTab.click()

    const stack = page.locator('.m-wallet-stack').first()
    await waitForVisualReady(page, stack)
    await expect(stack.locator('.m-wallet-card')).toHaveCount(3)
    await expect(stack.locator('.m-wallet-card[aria-expanded="false"]')).toHaveCount(3)
    await expect(stack).toHaveScreenshot('mobile-approvals-wallet-stack-collapsed-zh.png')

    await stack.locator('.m-wallet-card').first().locator('.m-wallet-card__tab').click()
    await expect(stack.locator('.m-wallet-card').first()).toHaveAttribute('aria-expanded', 'true')
    await page.waitForTimeout(450)
    await expect(stack).toHaveScreenshot('mobile-approvals-wallet-stack-expanded-zh.png')
  })
})
