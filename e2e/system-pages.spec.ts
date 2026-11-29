import { expect, test } from './support/app'
import { enterDemoApp, expectPageTitle, grantAiCapability } from './support/app'
import { STORAGE_KEYS } from './support/storage'

/** 平台级页面（租户列表、系统参数等）的后端查询要求 system 租户上下文。 */
async function useSystemTenant(page: import('@playwright/test').Page) {
  await page.addInitScript((key) => localStorage.setItem(key, 'system'), STORAGE_KEYS.tenantId)
  await page.reload()
  await expect(page.locator('.page-header .title').first()).toBeVisible({ timeout: 15_000 })
  await page.evaluate(() => {
    document
      .querySelectorAll('.driver-overlay, .driver-popover, .driver-active-element')
      .forEach((el) => el.remove())
  })
}

test.describe('tenant management (租户管理)', () => {
  test.beforeEach(async ({ page }) => {
    await enterDemoApp(page)
    await useSystemTenant(page)
  })

  test('租户列表可打开并展示表格与操作列', async ({ page }) => {
    await page.goto('/system/tenants')
    await expectPageTitle(page, '租户实例')
    // 设计稿查询区无独立刷新按钮;TENANT 列头对齐 proto
    await expect(page.getByRole('button', { name: '搜索' }).first()).toBeVisible()
    await expect(page.getByRole('columnheader', { name: '租户 ID' })).toBeVisible()
  })
})

test.describe('user accounts (用户账户)', () => {
  test.beforeEach(async ({ page }) => {
    await enterDemoApp(page)
  })

  test('用户账户列表可打开并展示表格', async ({ page }) => {
    await page.goto('/system/user-accounts')
    await expectPageTitle(page, '登录账户')
    await expect(page.getByRole('button', { name: '刷新' }).first()).toBeVisible()
  })
})

test.describe('user role (权限自查重定向)', () => {
  test.beforeEach(async ({ page }) => {
    await enterDemoApp(page)
  })

  test('旧路径 /system/users 重定向至我的账户权限自查页签', async ({ page }) => {
    await page.goto('/system/users')
    await expect(page).toHaveURL(/\/system\/me\?tab=permissions/, { timeout: 10_000 })
    await expectPageTitle(page, '我的账户')
  })
})

test.describe('API key management (API Key 管理)', () => {
  test.beforeEach(async ({ page }) => {
    await enterDemoApp(page)
  })

  test('API Key 页面可打开并展示表格与操作列', async ({ page }) => {
    await page.goto('/system/api-keys')
    await expectPageTitle(page, 'API Key')
    await expect(page.getByRole('button', { name: '刷新' })).toBeVisible()
    await expect(page.getByRole('columnheader', { name: '操作' })).toBeVisible()
  })
})

test.describe('trigger management (Trigger 管理)', () => {
  test.beforeEach(async ({ page }) => {
    await enterDemoApp(page)
  })

  test('Trigger 列表可打开并展示表格', async ({ page }) => {
    await page.goto('/system/triggers')
    await expectPageTitle(page, '触发器')
    await expect(page.getByRole('button', { name: '刷新' })).toBeVisible()
    await expect(page.getByRole('columnheader', { name: '状态' })).toBeVisible()
  })
})

test.describe('system parameters (系统参数)', () => {
  test.beforeEach(async ({ page }) => {
    await enterDemoApp(page)
    await useSystemTenant(page)
  })

  test('系统参数页面可打开并展示表格与新增按钮', async ({ page }) => {
    await page.goto('/system/parameters')
    await expectPageTitle(page, '系统参数')
    await expect(page.getByRole('button', { name: '新增参数' }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: '刷新' }).first()).toBeVisible()
    await expect(page.getByRole('columnheader', { name: '参数键' })).toBeVisible()
    await expect(page.getByRole('columnheader', { name: '参数值' })).toBeVisible()
  })

  test('点击新增参数弹出对话框', async ({ page }) => {
    await page.goto('/system/parameters')
    await page.getByRole('button', { name: '新增参数' }).first().click()
    await expect(page.getByText('新增参数').first()).toBeVisible()
    await expect(page.getByLabel('参数键')).toBeVisible()
    await expect(page.getByLabel('参数值')).toBeVisible()
    await expect(page.getByRole('button', { name: '保存' })).toBeVisible()
    await expect(page.getByRole('button', { name: '取消' })).toBeVisible()
  })
})

test.describe('event catalog (事件目录重定向)', () => {
  test.beforeEach(async ({ page }) => {
    await enterDemoApp(page)
  })

  test('旧路径 /system/event-catalog 重定向至通知与投递事件目录页签', async ({ page }) => {
    await page.goto('/system/event-catalog')
    await expect(page).toHaveURL(/\/system\/notifications\?tab=eventCatalog/, { timeout: 10_000 })
    await expectPageTitle(page, '通知与投递')
  })
})

test.describe('AI chat (AI 助手)', () => {
  test.beforeEach(async ({ page }) => {
    await grantAiCapability(page)
    await enterDemoApp(page)
  })

  test('AI 助手页面可打开', async ({ page }) => {
    await page.goto('/system/ai-chat')
    await expectPageTitle(page, 'AI 助手')
  })
})
