import { expect, test, type Page } from '@playwright/test'
import { adminMenus } from './support/app'
import { E2E_DEFAULT_LOCALE, e2eText } from './support/i18n'
import { readBrowserStorage, STORAGE_KEYS } from './support/storage'

test.use({
  storageState: { cookies: [], origins: [] },
  serviceWorkers: 'block',
  locale: E2E_DEFAULT_LOCALE,
})

const CURRENT_USER = 'personalization-e2e'

const DISPLAY_RESET_KEYS = [
  STORAGE_KEYS.theme,
  STORAGE_KEYS.themeAccent,
  STORAGE_KEYS.contentDensity,
  STORAGE_KEYS.displayTimezone,
  STORAGE_KEYS.locale,
  STORAGE_KEYS.sidebarCollapsed,
  STORAGE_KEYS.sidebarOpenGroups,
  STORAGE_KEYS.focusMode,
  STORAGE_KEYS.keyboardSingleCharShortcuts,
  STORAGE_KEYS.keyboardHoldPeek,
  STORAGE_KEYS.jsonPreviewViewMode,
  STORAGE_KEYS.tenantPlacementViewMode,
] as const
const DISPLAY_RESET_PREFIXED_KEYS = [
  STORAGE_KEYS.proTableColumnsPrefix + 'alerts',
  STORAGE_KEYS.proTablePageSizePrefix + 'alerts',
] as const

function ok(data: unknown) {
  return {
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ code: 'SUCCESS', message: 'ok', data }),
  }
}

async function installPersonalizationMocks(page: Page): Promise<void> {
  // 首次加载预置会话与租户；sessionStorage 守卫避免刷新时把已重置的偏好重新写回。
  await page.addInitScript(
    ({ keys, locale }) => {
      if (sessionStorage.getItem('personalization-e2e-seeded') === '1') return
      sessionStorage.setItem('personalization-e2e-seeded', '1')
      localStorage.setItem(keys.session, '1')
      localStorage.setItem(keys.tenantId, 'ta')
      localStorage.setItem(keys.onboardingDone, '1')
      localStorage.setItem(keys.locale, locale)
    },
    { keys: STORAGE_KEYS, locale: E2E_DEFAULT_LOCALE },
  )
  await page.route('**/api/console/**', (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/console/auth/me') {
      return route.fulfill(
        ok({
          username: CURRENT_USER,
          tenantId: 'ta',
          authorities: ['ROLE_ADMIN'],
          capabilities: [],
          menus: adminMenus,
        }),
      )
    }
    if (url.pathname === '/api/console/tenants') {
      return route.fulfill(
        ok({
          items: [
            { tenantId: 'ta', tenantName: 'Tenant A', status: 'ACTIVE' },
            { tenantId: 'tb', tenantName: 'Tenant B', status: 'ACTIVE' },
          ],
          total: 2,
        }),
      )
    }
    return route.fulfill(ok({ items: [], total: 0, page: 1, pageSize: 15 }))
  })
}

async function seedCustomizedPreferences(page: Page): Promise<void> {
  await page.evaluate(
    ({ keys, user, locale }) => {
      localStorage.setItem(keys.theme, 'dark')
      localStorage.setItem(keys.themeAccent, 'violet')
      localStorage.setItem(keys.contentDensity, 'compact')
      localStorage.setItem(keys.displayTimezone, 'UTC')
      localStorage.setItem(keys.locale, locale)
      localStorage.setItem(keys.sidebarCollapsed, '0')
      localStorage.setItem(keys.focusMode, '1')
      localStorage.setItem(keys.keyboardSingleCharShortcuts, '0')
      localStorage.setItem(keys.keyboardHoldPeek, '0')
      localStorage.setItem(keys.jsonPreviewViewMode, 'raw')
      localStorage.setItem(keys.tenantPlacementViewMode, 'swimlane')
      localStorage.setItem(keys.proTableColumnsPrefix + 'alerts', '["status"]')
      localStorage.setItem(keys.proTablePageSizePrefix + 'alerts', '50')
      localStorage.setItem(keys.savedFiltersScopedPrefix + `:ta:${user}:alerts`, 'current-tenant')
      localStorage.setItem(keys.savedFiltersScopedPrefix + `:tb:${user}:alerts`, 'other-tenant')
      localStorage.setItem(keys.savedFiltersLegacyPrefix + `:${user}:alerts`, 'legacy')
      localStorage.setItem(keys.savedFiltersResetPrefix + `:tb:${user}`, '1')
      localStorage.setItem(keys.jobWizardDraftPrefix + 'ta:1', 'draft-data')
    },
    { keys: STORAGE_KEYS, user: CURRENT_USER, locale: E2E_DEFAULT_LOCALE },
  )
}

async function readStorage(page: Page, key: string): Promise<string | null> {
  return page.evaluate((name) => localStorage.getItem(name), key)
}

async function confirmDialog(page: Page): Promise<void> {
  const dialog = page.locator('.el-message-box')
  await expect(dialog).toBeVisible({ timeout: 5_000 })
  await Promise.all([
    page.waitForEvent('load'),
    dialog.getByRole('button', { name: e2eText('common.confirm') }).click(),
  ])
}

test('恢复默认偏好清除展示与布局设置但保留草稿和租户筛选', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await installPersonalizationMocks(page)
  await page.goto('/system/me?tab=preferences', { waitUntil: 'domcontentloaded' })
  await expect(
    page.getByRole('heading', { name: e2eText('myAccount.preferences.title') }),
  ).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('html')).not.toHaveClass(/dark/)
  expect(await readBrowserStorage(page, 'contentDensity')).toBe('comfortable')
  const initialDisplay = await page.evaluate(
    ({ keys, prefixed }) =>
      Object.fromEntries(
        [...keys, ...prefixed].map((key) => [key, localStorage.getItem(key)]),
      ) as Record<string, string | null>,
    { keys: DISPLAY_RESET_KEYS, prefixed: DISPLAY_RESET_PREFIXED_KEYS },
  )
  await seedCustomizedPreferences(page)
  await page.reload({ waitUntil: 'domcontentloaded' })

  await expect(page.locator('html')).toHaveClass(/dark/)
  expect(await page.evaluate(() => document.documentElement.dataset.density)).toBe('compact')
  expect(await page.evaluate(() => document.documentElement.dataset.accent)).toBe('violet')
  await expect(
    page.getByRole('button', { name: e2eText('myAccount.preferences.resetDisplay') }),
  ).toBeVisible({ timeout: 15_000 })

  await page.getByRole('button', { name: e2eText('myAccount.preferences.resetDisplay') }).click()
  await confirmDialog(page)

  await expect(
    page.getByRole('heading', { name: e2eText('myAccount.preferences.title') }),
  ).toBeVisible({ timeout: 15_000 })
  expect(await page.evaluate(() => document.documentElement.dataset.density)).toBe('comfortable')
  await expect(page.locator('html')).not.toHaveClass(/dark/)
  expect(await page.evaluate(() => document.documentElement.dataset.accent)).toBeUndefined()
  const resetDisplay = await page.evaluate(
    ({ keys, prefixed }) =>
      Object.fromEntries(
        [...keys, ...prefixed].map((key) => [key, localStorage.getItem(key)]),
      ) as Record<string, string | null>,
    { keys: DISPLAY_RESET_KEYS, prefixed: DISPLAY_RESET_PREFIXED_KEYS },
  )
  // 初始 locale 由本用例一次性预置；重置后回到浏览器默认语言，存储键清空。
  expect(resetDisplay[STORAGE_KEYS.locale]).toBeNull()
  const initialComparable = { ...initialDisplay }
  delete initialComparable[STORAGE_KEYS.locale]
  const resetComparable = { ...resetDisplay }
  delete resetComparable[STORAGE_KEYS.locale]
  expect(resetComparable).toEqual(initialComparable)
  for (const key of DISPLAY_RESET_PREFIXED_KEYS) {
    expect(resetDisplay[key], key).toBeNull()
  }
  for (const [key, value] of [
    [STORAGE_KEYS.savedFiltersScopedPrefix + `:ta:${CURRENT_USER}:alerts`, 'current-tenant'],
    [STORAGE_KEYS.savedFiltersScopedPrefix + `:tb:${CURRENT_USER}:alerts`, 'other-tenant'],
    [STORAGE_KEYS.savedFiltersLegacyPrefix + `:${CURRENT_USER}:alerts`, 'legacy'],
    [STORAGE_KEYS.savedFiltersResetPrefix + `:tb:${CURRENT_USER}`, '1'],
    [STORAGE_KEYS.jobWizardDraftPrefix + 'ta:1', 'draft-data'],
  ] as const) {
    expect(await readStorage(page, key), key).toBe(value)
  }
})

test('清除已保存筛选只影响当前租户并保留其他租户、旧格式与草稿', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await installPersonalizationMocks(page)
  await page.goto('/system/me?tab=preferences', { waitUntil: 'domcontentloaded' })
  await seedCustomizedPreferences(page)
  await page.reload({ waitUntil: 'domcontentloaded' })

  const clearButton = page.getByRole('button', {
    name: e2eText('myAccount.preferences.clearSavedFilters'),
  })
  await expect(clearButton).toBeEnabled({ timeout: 15_000 })
  await clearButton.click()
  await confirmDialog(page)

  await expect(
    page.getByRole('heading', { name: e2eText('myAccount.preferences.title') }),
  ).toBeVisible({ timeout: 15_000 })
  expect(
    await readStorage(page, STORAGE_KEYS.savedFiltersScopedPrefix + `:ta:${CURRENT_USER}:alerts`),
  ).toBeNull()
  expect(
    await readStorage(page, STORAGE_KEYS.savedFiltersResetPrefix + `:ta:${CURRENT_USER}`),
  ).toBe('1')
  for (const [key, value] of [
    [STORAGE_KEYS.savedFiltersScopedPrefix + `:tb:${CURRENT_USER}:alerts`, 'other-tenant'],
    [STORAGE_KEYS.savedFiltersLegacyPrefix + `:${CURRENT_USER}:alerts`, 'legacy'],
    [STORAGE_KEYS.jobWizardDraftPrefix + 'ta:1', 'draft-data'],
    [STORAGE_KEYS.theme, 'dark'],
    [STORAGE_KEYS.themeAccent, 'violet'],
  ] as const) {
    expect(await readStorage(page, key), key).toBe(value)
  }
})

test('移动端账户页提供同样的偏好重置入口', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await installPersonalizationMocks(page)
  await page.goto('/m/account', { waitUntil: 'domcontentloaded' })
  await expect(
    page.getByRole('heading', { name: e2eText('myAccount.preferences.title') }),
  ).toBeVisible({ timeout: 15_000 })
  await seedCustomizedPreferences(page)
  await page.reload({ waitUntil: 'domcontentloaded' })
  expect(await readStorage(page, STORAGE_KEYS.theme)).toBe('dark')
  await page.getByRole('button', { name: e2eText('myAccount.preferences.resetDisplay') }).click()
  await confirmDialog(page)
  await expect(
    page.getByRole('heading', { name: e2eText('myAccount.preferences.title') }),
  ).toBeVisible({ timeout: 15_000 })
  expect(await readStorage(page, STORAGE_KEYS.theme)).toBe('system')
  expect(await readStorage(page, STORAGE_KEYS.themeAccent)).toBe('blue')
  expect(
    await readStorage(page, STORAGE_KEYS.savedFiltersScopedPrefix + `:ta:${CURRENT_USER}:alerts`),
  ).toBe('current-tenant')
})
