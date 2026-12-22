import { expect, test, type Page } from '@playwright/test'
import { adminMenus } from './support/app'
import { installUiHarnessMocks } from './support/ui-harness-mocks'
import { readBrowserStorage } from './support/storage'

test.use({ storageState: { cookies: [], origins: [] }, serviceWorkers: 'block' })

function ok(data: unknown) {
  return {
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ code: 'SUCCESS', message: 'ok', data }),
  }
}

type OperationalCase = {
  name: string
  tone: string
  role: 'ROLE_ADMIN' | 'ROLE_TENANT_ADMIN'
  overallStatus: 'OPERATIONAL' | 'DEGRADED' | 'PARTIAL_OUTAGE' | 'MAJOR_OUTAGE' | 'MAINTENANCE'
  maintenance: {
    enabled: boolean
    active: boolean
    readOnly: boolean
  }
  animated: boolean
  duration?: string
}

const OPERATIONAL_CASES: OperationalCase[] = [
  {
    name: 'normal',
    tone: 'normal',
    role: 'ROLE_TENANT_ADMIN',
    overallStatus: 'OPERATIONAL',
    maintenance: { enabled: false, active: false, readOnly: false },
    animated: true,
    duration: '3.4s',
  },
  {
    name: 'scheduled',
    tone: 'scheduled',
    role: 'ROLE_TENANT_ADMIN',
    overallStatus: 'OPERATIONAL',
    maintenance: { enabled: true, active: false, readOnly: false },
    animated: false,
  },
  {
    name: 'degraded',
    tone: 'degraded',
    role: 'ROLE_TENANT_ADMIN',
    overallStatus: 'DEGRADED',
    maintenance: { enabled: false, active: false, readOnly: false },
    animated: true,
    duration: '2s',
  },
  {
    name: 'maintenance',
    tone: 'maintenance',
    role: 'ROLE_TENANT_ADMIN',
    overallStatus: 'OPERATIONAL',
    maintenance: { enabled: true, active: true, readOnly: false },
    animated: true,
    duration: '1.6s',
  },
  {
    name: 'read-only',
    tone: 'read-only',
    role: 'ROLE_TENANT_ADMIN',
    overallStatus: 'OPERATIONAL',
    maintenance: { enabled: true, active: true, readOnly: true },
    animated: true,
    duration: '2s',
  },
  {
    name: 'admin-bypass',
    tone: 'admin-bypass',
    role: 'ROLE_ADMIN',
    overallStatus: 'OPERATIONAL',
    maintenance: { enabled: true, active: true, readOnly: false },
    animated: true,
    duration: '2s',
  },
  {
    name: 'outage',
    tone: 'outage',
    role: 'ROLE_TENANT_ADMIN',
    overallStatus: 'PARTIAL_OUTAGE',
    maintenance: { enabled: false, active: false, readOnly: false },
    animated: true,
    duration: '1.6s',
  },
]

async function installOperationalMocks(page: Page, item: OperationalCase): Promise<void> {
  await installUiHarnessMocks(page, 'light')
  await page.route('**/api/console/auth/me', (route) =>
    route.fulfill(
      ok({
        username: 'accessibility-e2e',
        displayName: 'Accessibility E2E',
        tenantId: 'ta',
        authorities: [item.role],
        capabilities: ['AI_ASSISTANT_USE', 'FORENSIC_EXPORT'],
        menus: adminMenus,
      }),
    ),
  )
  await page.route('**/api/console/system/status**', (route) =>
    route.fulfill(
      ok({
        overallStatus: item.overallStatus,
        checkedAt: '2026-12-22T09:00:00Z',
        cacheTtlSeconds: 10,
        maintenance: {
          ...item.maintenance,
          message: null,
          etaAt: null,
          startsAt: null,
          affectedServices: [],
          version: 1,
          updatedAt: '2026-12-22T09:00:00Z',
        },
        components: [],
        recentEvents: [],
      }),
    ),
  )
}

async function readDotPulse(page: Page, tone: string) {
  return page.locator(`.sidebar-status__dot.is-${tone}`).first().evaluate((dot) => {
    const after = getComputedStyle(dot, '::after')
    const running = (document.getAnimations?.() ?? []).filter((animation) => {
      const effect = animation.effect as KeyframeEffect | null
      return effect?.target === dot && animation.playState === 'running'
    }).length
    return {
      animationName: after.animationName,
      animationDuration: after.animationDuration,
      animationIterationCount: after.animationIterationCount,
      boxShadow: getComputedStyle(dot).boxShadow,
      running,
    }
  })
}

test.describe('EX02 · 正常动效基线保持现状', () => {
  for (const item of OPERATIONAL_CASES) {
    test(`${item.name} 状态正常动效保持现状`, async ({ page }) => {
      await page.setViewportSize({ width: 1366, height: 768 })
      await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' })
      await installOperationalMocks(page, item)
      await page.goto('/ops/summary?tab=daily', { waitUntil: 'domcontentloaded' })

      const dot = page.locator(`.sidebar-status__dot.is-${item.tone}`).first()
      await expect(dot).toBeVisible({ timeout: 15_000 })
      const trigger = page.locator('.sidebar-status__trigger')
      const accessibleName = await trigger.getAttribute('aria-label')
      expect(accessibleName?.trim().length).toBeTruthy()

      const normal = await readDotPulse(page, item.tone)
      if (item.animated) {
        expect(normal.animationName).toMatch(/^sidebar-status-pulse/)
        expect(normal.animationDuration).toBe(item.duration)
        expect(normal.animationIterationCount).toBe('infinite')
        expect(normal.running).toBe(1)
      } else {
        expect(normal.animationName).toBe('none')
        expect(normal.running).toBe(0)
      }

      if (!item.animated) {
        await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
        await expect
          .poll(async () => (await readDotPulse(page, item.tone)).animationName)
          .toBe('none')
        const reduced = await readDotPulse(page, item.tone)
        expect(reduced.animationName).toBe('none')
        expect(reduced.running).toBe(0)
        expect(reduced.boxShadow).not.toBe('none')
        expect(await trigger.getAttribute('aria-label')).toBe(accessibleName)
      }
    })
  }
})

test.describe('EX02 · 待用户明确确认：减少动态效果关闭状态脉冲（未实施）', () => {
  for (const item of OPERATIONAL_CASES.filter((entry) => entry.animated)) {
    // quarantine: issue=todo-master-FE-UX03-EX02 owner=@pinpols expires=2027-01-31 待用户确认 EX02 前保留跳过
    test.fixme(`${item.name} 状态在减少动态效果下应无脉冲`, async ({ page }) => {
      await page.setViewportSize({ width: 1366, height: 768 })
      await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
      await installOperationalMocks(page, item)
      await page.goto('/ops/summary?tab=daily', { waitUntil: 'domcontentloaded' })

      const dot = page.locator(`.sidebar-status__dot.is-${item.tone}`).first()
      await expect(dot).toBeVisible({ timeout: 15_000 })
      const reduced = await readDotPulse(page, item.tone)
      expect(reduced.animationName).toBe('none')
      expect(reduced.running).toBe(0)
      expect(reduced.boxShadow).not.toBe('none')
    })
  }
})

test.describe('FE-UX03 · 减少动态效果下核心桌面入口除 EX02 侧栏点外无运行动画', () => {
  for (const route of ['/approvals', '/ops/summary?tab=daily', '/monitor/job-instances']) {
    test(`${route} 无其他持续循环或未结束的 CSS 动画`, async ({ page }) => {
      await page.setViewportSize({ width: 1366, height: 768 })
      await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
      await installUiHarnessMocks(page, 'light')
      await page.goto(route, { waitUntil: 'domcontentloaded' })
      await expect(page.locator('.sidebar-status__trigger')).toBeVisible({ timeout: 15_000 })
      await page.waitForTimeout(1600)

      const state = await page.evaluate(() => {
        const running = (document.getAnimations?.() ?? [])
          .filter((animation) => animation.playState === 'running')
          .map((animation) => ({
            name: (animation as unknown as { animationName?: string }).animationName ?? '',
            target: (animation.effect as KeyframeEffect | null)?.target?.className ?? '',
          }))
        return {
          prefersReduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
          nonSidebarRunning: running.filter(
            (entry) => !entry.target.includes('sidebar-status__dot'),
          ),
        }
      })

      expect(state.prefersReduced).toBe(true)
      expect(state.nonSidebarRunning).toEqual([])
    })
  }
})

test('K02 · 确认框打开时连续 Ctrl/⌘+Enter 不触发底层表单提交', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await installUiHarnessMocks(page, 'light')
  const writes: string[] = []
  page.on('request', (request) => {
    if (
      request.method() !== 'GET' &&
      new URL(request.url()).pathname === '/api/console/system-parameters'
    ) {
      writes.push(`${request.method()} ${request.url()}`)
    }
  })

  await page.goto('/system/parameters', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: '新增参数' }).click()
  const dialog = page.locator('.el-dialog.form-dialog')
  await expect(dialog).toBeVisible()
  await dialog.locator('input').first().fill('e2e.k02.key')
  await dialog.locator('textarea').first().fill('1')

  await dialog.getByRole('button', { name: '取消' }).click()
  const messageBox = page.locator('.el-message-box')
  await expect(messageBox).toBeVisible()
  writes.length = 0

  await page.evaluate(() => {
    for (let i = 0; i < 2; i += 1) {
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          ctrlKey: true,
          metaKey: i === 1,
          bubbles: true,
          cancelable: true,
        }),
      )
    }
  })
  await page.waitForTimeout(400)
  expect(writes).toEqual([])
  await expect(messageBox).toBeVisible()
  await expect(dialog).toBeVisible()

  await messageBox.getByRole('button', { name: '取消' }).click()
  await expect(messageBox).toBeHidden()
  await expect(dialog).toBeVisible()
})

test('K04 · 表格键盘巡航同步真实焦点且分页只驱动当前表', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await installUiHarnessMocks(page, 'light')
  const rows = Array.from({ length: 15 }, (_, index) => ({
    id: 31000 + index,
    instanceNo: `KB-JI-${index + 1}`,
    jobCode: `KB_JOB_${index + 1}`,
    jobName: `Keyboard job ${index + 1}`,
    instanceStatus: index === 0 ? 'FAILED' : 'SUCCESS',
    bizDate: '2026-12-10',
    triggerType: 'CRON',
    workerGroup: 'default-pool',
    durationMs: 1200 + index,
    startedAt: '2026-12-10T01:10:00Z',
    finishedAt: '2026-12-10T01:12:00Z',
    traceId: `trc-kb-${index + 1}`,
  }))
  await page.route('**/api/console/queries/instances**', (route) => {
    const pageNo = Number(new URL(route.request().url()).searchParams.get('pageNo') ?? '1')
    const pageSize = Number(new URL(route.request().url()).searchParams.get('pageSize') ?? '15')
    return route.fulfill(
      ok({
        items: pageSize === 1 ? rows.slice(0, 1) : rows,
        total: 42,
        pageNo,
        pageSize,
      }),
    )
  })

  const listRequests: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname === '/api/console/queries/instances' && url.searchParams.get('pageSize') === '15') {
      listRequests.push(url.search)
    }
  })

  await page.goto('/monitor/job-instances', { waitUntil: 'domcontentloaded' })
  const tableRows = page.locator('tr.el-table__row')
  await expect(tableRows.nth(1)).toBeVisible({ timeout: 15_000 })
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())

  await page.keyboard.press('ArrowDown')
  await expect(tableRows.nth(0)).toBeFocused()
  await expect(tableRows.nth(0)).toHaveClass(/current-row/)
  await expect(tableRows.nth(0)).toHaveAttribute('data-kb-active', 'true')

  await page.keyboard.press('ArrowDown')
  await expect(tableRows.nth(1)).toBeFocused()
  await expect(tableRows.nth(1)).toHaveClass(/current-row/)
  await expect(tableRows.nth(1)).toHaveAttribute('data-kb-active', 'true')
  await expect(tableRows.nth(0)).not.toHaveClass(/current-row/)

  listRequests.length = 0
  await page.keyboard.press(']')
  await expect
    .poll(() => listRequests.some((search) => new URLSearchParams(search).get('pageNo') === '2'))
    .toBe(true)
})

test('K04 · 文件详情抽屉以键盘打开、Esc 关闭并归还焦点', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await installUiHarnessMocks(page, 'light')
  await page.goto('/files/list', { waitUntil: 'domcontentloaded' })
  const link = page.locator('.file-name-link').first()
  await expect(link).toBeVisible({ timeout: 15_000 })
  await expect(link).toHaveAccessibleName(/orders-2026-05-17\.csv/)
  await link.focus()
  await page.keyboard.press('Enter')
  const drawer = page.locator('.el-drawer:visible').first()
  await expect(drawer).toBeVisible({ timeout: 8000 })
  await page.keyboard.press('Escape')
  await expect(drawer).toBeHidden({ timeout: 8000 })
  await expect(link).toBeFocused()
  const focusStyle = await link.evaluate((el) => {
    const style = getComputedStyle(el)
    return {
      focusVisible: el.matches(':focus-visible'),
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
    }
  })
  expect(focusStyle).toEqual({ focusVisible: true, outlineStyle: 'solid', outlineWidth: '2px' })
})

test('FE-UX06 · 125% 与 200% 等效视口可进入内容且无整页横向溢出', async ({ page }) => {
  await installUiHarnessMocks(page, 'light')

  await page.setViewportSize({ width: 1093, height: 614 })
  await page.goto('/approvals', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.layout-header')).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('.page-container')).toBeVisible()
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(2)

  await page.setViewportSize({ width: 683, height: 384 })
  await page.goto('/approvals', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/m\/approvals/, { timeout: 15_000 })
  await expect(page.locator('.mobile-layout')).toBeVisible()
  await expect(page.locator('.m-page')).toBeVisible()
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(2)
})

test('K05 · 已消费事件与长按重复不触发全局快捷键', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.emulateMedia({ colorScheme: 'light' })
  await installUiHarnessMocks(page, 'light')
  await page.goto('/system/parameters', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.layout-header')).toBeVisible({ timeout: 15_000 })
  expect(await readBrowserStorage(page, 'theme')).toBe('light')

  await page.evaluate(() => {
    const blocker = document.createElement('button')
    blocker.id = 'keyboard-local-blocker'
    blocker.textContent = 'local'
    blocker.addEventListener('keydown', (event) => event.preventDefault())
    document.body.appendChild(blocker)
    blocker.focus()
    blocker.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 't',
        altKey: true,
        bubbles: true,
        cancelable: true,
      }),
    )
  })
  await page.waitForTimeout(120)
  expect(await readBrowserStorage(page, 'theme')).toBe('light')

  await page.evaluate(() => {
    document.querySelector('#keyboard-local-blocker')?.remove()
    document.body.focus()
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 't',
        altKey: true,
        bubbles: true,
        cancelable: true,
      }),
    )
  })
  await expect.poll(() => readBrowserStorage(page, 'theme')).toBe('system')

  await page.evaluate(() => {
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 't',
        altKey: true,
        repeat: true,
        bubbles: true,
        cancelable: true,
      }),
    )
  })
  await page.waitForTimeout(120)
  expect(await readBrowserStorage(page, 'theme')).toBe('system')
})
