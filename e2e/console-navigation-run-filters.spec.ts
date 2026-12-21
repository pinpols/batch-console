import { expect, test, type Page } from '@playwright/test'
import { adminMenus } from './support/app'
import { e2eText, installE2eLocale } from './support/i18n'
import { STORAGE_KEYS } from './support/storage'

test.use({ storageState: { cookies: [], origins: [] }, serviceWorkers: 'block' })

const workflowRunsEndpoint = '/api/console/queries/workflow-runs'
const schedulingPages = [
  {
    host: '/scheduler/batch-days',
    target: '/governance/windows',
    activeNav: '/governance/calendars',
    label: 'queueConfig.sectionWindows',
  },
  {
    host: '/scheduler/snapshot',
    target: '/governance/queues',
    activeNav: '/governance/calendars',
    label: 'queueConfig.sectionQueues',
  },
]

async function mockConsole(page: Page, authority: 'ROLE_ADMIN' | 'ROLE_TENANT_ADMIN') {
  await installE2eLocale(page)
  await page.addInitScript((keys) => {
    localStorage.setItem(keys.session, '1')
    localStorage.setItem(keys.tenantId, 'ta')
    localStorage.setItem(keys.onboardingDone, '1')
  }, STORAGE_KEYS)
  await page.route('**/api/console/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    let data: unknown = { items: [], total: 0, pageNo: 1, pageSize: 15 }
    if (path === '/api/console/auth/me') {
      data = {
        username: 'console-operator',
        tenantId: 'ta',
        authorities: [authority],
        menus: adminMenus,
      }
    } else if (path === '/api/console/tenants') {
      data = { items: [{ tenantId: 'ta', tenantName: 'Tenant A', status: 'ACTIVE' }], total: 1 }
    } else if (path === '/api/console/scheduler/snapshot') {
      data = { tenantId: 'ta', queues: [], policies: [], workers: [] }
    } else if (
      path === '/api/console/scheduler/snapshot/history' ||
      path === '/api/console/calendar-dependency-waits' ||
      path === '/api/console/meta/calendars'
    ) {
      data = []
    } else if (path === '/api/console/scheduler/status') {
      data = { status: 'running' }
    }
    await route.fulfill({ json: { code: 'SUCCESS', message: 'ok', data } })
  })
}

test('管理员从调度页面进入窗口和队列，侧栏保留当前任务定位', async ({ page }) => {
  await mockConsole(page, 'ROLE_ADMIN')
  for (const { host, target, activeNav, label } of schedulingPages) {
    await page.goto(host)
    const hostAction = page.getByRole('button', { name: e2eText(label), exact: true })
    await expect(hostAction).toBeVisible()
    await expect(page.locator(`.nav__item[href="${target}"]`)).toHaveCount(0)
    await hostAction.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL((url) => url.pathname === target)
    await expect(page.locator(`.nav__item.is-active[href="${activeNav}"]`)).toBeVisible()

    await page.getByRole('button', { name: e2eText('nav.openCommandPalette') }).click()
    await page.getByRole('combobox', { name: e2eText('palette.placeholder') }).fill(e2eText(label))
    await expect(page.getByRole('option', { name: new RegExp(e2eText(label)) }).first()).toBeVisible()
    await page.keyboard.press('Escape')
  }
})

test('租户管理员的调度页面不展示平台配置入口，直接访问仍受限制', async ({ page }) => {
  await mockConsole(page, 'ROLE_TENANT_ADMIN')
  for (const { host, target, label } of schedulingPages) {
    await page.goto(host)
    await expect(page).toHaveURL((url) => url.pathname === host)
    await expect(page.locator('.hub-tabs-shell, .page-header').first()).toBeVisible()
    await expect(page.getByRole('button', { name: e2eText(label), exact: true })).toHaveCount(0)
    await page.goto(target)
    await expect(page).toHaveURL((url) => url.pathname === '/ops/summary')
    await expect(page.locator('.page-meta__crumb')).toContainText(e2eText('page.opsSummary.title'))
  }
})

test('工作流运行用已提交条件刷新、更新地址和展示表内空态', async ({ page }) => {
  await mockConsole(page, 'ROLE_ADMIN')
  await page.goto('/monitor/workflow-runs')
  const toolbar = page.locator('.query-form')
  const trace = toolbar.locator('.trace-id-input input')
  const table = page.locator('.el-table')
  const filteredEmpty = table.getByText(e2eText('empty.filterTitle'), { exact: true })
  await expect(table.locator('.empty-state')).toBeVisible()

  await trace.fill('draft-trace')
  const refresh = page.waitForRequest(
    (request) => new URL(request.url()).pathname === workflowRunsEndpoint,
  )
  await toolbar.getByRole('button', { name: e2eText('common.refresh'), exact: true }).click()
  expect(new URL((await refresh).url()).searchParams.has('traceId')).toBe(false)
  await expect(page).toHaveURL((url) => !url.searchParams.has('traceId'))
  await expect(filteredEmpty).toHaveCount(0)
  await expect(
    toolbar.getByRole('button', { name: e2eText('common.search'), exact: true }),
  ).toBeEnabled()

  const search = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return (
      url.pathname === workflowRunsEndpoint && url.searchParams.get('traceId') === 'draft-trace'
    )
  })
  await trace.press('Enter')
  await search
  await expect(page).toHaveURL((url) => url.searchParams.get('traceId') === 'draft-trace')
  await expect(filteredEmpty).toBeVisible()
  await expect(table.getByRole('columnheader').first()).toBeVisible()

  await table.getByRole('button', { name: e2eText('common.reset'), exact: true }).click()
  await expect(trace).toHaveValue('')
  await expect(page).toHaveURL((url) => !url.searchParams.has('traceId'))
  await expect(filteredEmpty).toHaveCount(0)
})
