import { expect, test } from './support/app'
import { enterDemoApp, expectPageTitle } from './support/app'

/**
 * /runs 下线重定向 + ⌘K Command Palette 冒烟
 *
 * 覆盖范围:
 * - /runs 已下线并重定向至 /monitor/job-instances（透传 query）
 * - palette ⌘K 触发、默认展示侧栏隐藏项、输入搜索词展示非隐藏菜单并回车跳转、纯数字 jump、关闭键
 */

test.describe('/runs 旧入口重定向', () => {
  test.beforeEach(async ({ page }) => {
    await enterDemoApp(page)
  })

  test('/runs 重定向到作业运行页并透传查询参数', async ({ page }) => {
    await page.goto('/runs?status=FAILED', { waitUntil: 'domcontentloaded' })
    await expect(page).toHaveURL(/\/monitor\/job-instances\?status=FAILED/, { timeout: 15_000 })
    await expectPageTitle(page, '作业运行')
  })
})

test.describe('⌘K Command Palette', () => {
  test.beforeEach(async ({ page }) => {
    await enterDemoApp(page)
  })

  test('Ctrl/Meta + K 打开 palette', async ({ page, browserName }) => {
    await page.goto('/ops/summary', { waitUntil: 'domcontentloaded' })
    // 等 DefaultLayout 的 onMounted (绑定 window keydown listener)
    await page.locator('.layout-shell-lock, .layout-default').first().waitFor({ timeout: 8000 })
    await page.locator('body').click({ position: { x: 10, y: 10 } })
    const modifier = browserName === 'webkit' ? 'Meta' : 'Control'
    await page.keyboard.press(`${modifier}+KeyK`)
    const input = page.locator('.command-palette .cp-header__input').first()
    await expect(input).toBeVisible({ timeout: 5000 })
  })

  test('搜菜单项 + 回车跳转', async ({ page, browserName }) => {
    await page.goto('/ops/summary', { waitUntil: 'domcontentloaded' })
    await page.locator('.layout-shell-lock, .layout-default').first().waitFor({ timeout: 8000 })
    await page.locator('body').click({ position: { x: 10, y: 10 } })
    const modifier = browserName === 'webkit' ? 'Meta' : 'Control'
    await page.keyboard.press(`${modifier}+KeyK`)
    const input = page.locator('.command-palette .cp-header__input').first()
    await expect(input).toBeVisible({ timeout: 5000 })

    await input.fill('告警')
    // 等候列表渲染
    // 第一项应是"告警"菜单(或包含告警)
    const firstItem = page.locator('.command-palette .cp-item').first()
    await expect(firstItem).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/observability\/alerts/, { timeout: 5000 })
  })

  test('纯数字触发"作业实例 #N"跳转项', async ({ page, browserName }) => {
    await page.goto('/ops/summary', { waitUntil: 'domcontentloaded' })
    await page.locator('.layout-shell-lock, .layout-default').first().waitFor({ timeout: 8000 })
    await page.locator('body').click({ position: { x: 10, y: 10 } })
    const modifier = browserName === 'webkit' ? 'Meta' : 'Control'
    await page.keyboard.press(`${modifier}+KeyK`)
    const input = page.locator('.command-palette .cp-header__input').first()
    await expect(input).toBeVisible({ timeout: 5000 })

    await input.fill('123')
    // 快捷跳转 section 应出现
    await expect(page.getByText(/作业实例 #123/)).toBeVisible()
  })

  test('Escape 关闭 palette', async ({ page, browserName }) => {
    await page.goto('/ops/summary', { waitUntil: 'domcontentloaded' })
    await page.locator('.layout-shell-lock, .layout-default').first().waitFor({ timeout: 8000 })
    await page.locator('body').click({ position: { x: 10, y: 10 } })
    const modifier = browserName === 'webkit' ? 'Meta' : 'Control'
    await page.keyboard.press(`${modifier}+KeyK`)
    const input = page.locator('.command-palette .cp-header__input').first()
    await expect(input).toBeVisible({ timeout: 5000 })

    await page.keyboard.press('Escape')
    await expect(input).not.toBeVisible({ timeout: 3000 })
  })
})
