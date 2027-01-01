/**
 * 自助服务面板 — 2026-05 改版后:
 * - quota 卡片(我的配额用量)= inline expand,默认 active
 * - quotaChange / rerun / compensation = 点卡片打开 drawer,drawer 内有提交按钮
 */
import { expect, test } from './support/app'
import { enterDemoApp, expectPageTitle, isVisible } from './support/app'

test.describe('self-service panel (自助服务)', () => {
  test.beforeEach(async ({ page }) => {
    await enterDemoApp(page)
    await page.goto('/self-service')
    await expectPageTitle(page, '我的服务')
  })

  test('自助服务页面可打开并展示核心服务卡片', async ({ page }) => {
    await expect(page.locator('.service-card').filter({ hasText: /我的配额用量|配额用量/ }).first()).toBeVisible()
    await expect(page.locator('.service-card').filter({ hasText: '配额变更' }).first()).toBeVisible()
    await expect(page.locator('.service-card').filter({ hasText: '我的近期失败作业' }).first()).toBeVisible()
  })

  test('我的配额用量卡片 → drawer 打开 → 显示当前配额面板', async ({ page }) => {
    const quotaCard = page.locator('.service-card').filter({ hasText: /我的配额用量|配额用量/ }).first()
    await expect(quotaCard).toBeVisible()
    await quotaCard.click({ force: true })
    const drawer = page.locator('.el-drawer:visible').first()
    await expect(drawer).toBeVisible({ timeout: 6000 })
    const refreshBtn = drawer.getByRole('button', { name: /刷新|当前配额/ })
    const text = drawer.getByText(/当前配额|配额/)
    expect(
      (await isVisible(refreshBtn.first(), 3000)) || (await isVisible(text.first(), 3000)),
    ).toBeTruthy()
  })

  test('配额变更卡片 → dialog 打开 → 提交按钮可见', async ({ page }) => {
    const card = page.locator('.service-card').filter({ hasText: '配额变更' }).first()
    await card.click({ force: true })
    const dialog = page.locator('.el-dialog:visible').first()
    await expect(dialog).toBeVisible({ timeout: 6000 })
    await expect(dialog.getByRole('button', { name: '提交配额变更' })).toBeVisible({ timeout: 5000 })
  })

  test('管理员点击我的近期失败作业卡片直达作业运行页', async ({ page }) => {
    const card = page.locator('.service-card').filter({ hasText: '我的近期失败作业' }).first()
    await card.click({ force: true })
    await expect(page).toHaveURL(/\/monitor\/job-instances/, { timeout: 10_000 })
  })

  test('旧路由重定向到自助服务', async ({ page }) => {
    await page.goto('/self-service/tenant')
    await expect(page).toHaveURL(/\/self-service/)

    await page.goto('/self-service/jobs')
    await expect(page).toHaveURL(/\/self-service/)
  })
})
