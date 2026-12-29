import { expect, test, type Page } from '@playwright/test'
import { installUiHarnessMocks } from './support/ui-harness-mocks'

test.use({ storageState: { cookies: [], origins: [] }, serviceWorkers: 'block' })

function okBody(data: unknown) {
  return JSON.stringify({ code: 'SUCCESS', message: 'ok', data })
}

function attachPageErrorGuard(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  return errors
}

test.describe('critical business mock regression · 关键业务路径', () => {
  test('未认证访问受保护页面时重定向至登录页并渲染登录入口', async ({ page }) => {
    const pageErrors = attachPageErrorGuard(page)
    await page.route('**/api/console/auth/me', (route) =>
      route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'UNAUTHORIZED', message: 'unauthenticated' }),
      }),
    )
    await page.route('**/api/console/auth/capabilities**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: okBody({
          passwordEnabled: true,
          passkeyEnabled: false,
          totpEnabled: false,
          oidcProviders: [],
        }),
      }),
    )

    await page.goto('/approvals')
    await expect(page).toHaveURL(/\/login/)
    await expect(page.locator('form')).toBeVisible()
    expect(pageErrors).toEqual([])
  })

  test('租户切换后触发新租户作用域查询且审批与审计数据按租户隔离', async ({ page }) => {
    const pageErrors = attachPageErrorGuard(page)
    await installUiHarnessMocks(page, 'light')

    const seenTenants = new Set<string>()
    await page.route('**/api/console/queries/approvals**', (route) => {
      const url = new URL(route.request().url())
      const tenant =
        url.searchParams.get('tenantId') || route.request().headers()['x-tenant-id'] || 'ta'
      seenTenants.add(tenant)
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: okBody({
          items: [
            {
              approvalNo: `APR-${tenant.toUpperCase()}-001`,
              approvalType: 'TENANT_CONFIG',
              actionType: 'UPDATE',
              approvalStatus: 'PENDING',
              targetType: 'TENANT',
              targetId: tenant,
              requesterId: 'alice',
              createdAt: '2026-12-29T01:00:00Z',
            },
          ],
          total: 1,
          page: 1,
          pageSize: 15,
        }),
      })
    })

    await page.goto('/approvals')
    await expect(page.getByText('APR-TA-001')).toBeVisible()
    expect(seenTenants.has('ta')).toBe(true)

    // 切换顶栏租户选择器至 tb，无条件验证重新发起 tb 作用域查询并替换页面数据
    const tenantTrigger = page.locator('[data-onboarding="tenant"] .tenant-chip__select').first()
    await expect(tenantTrigger).toBeVisible()
    await tenantTrigger.click()
    const tbOption = page.getByRole('option', { name: /\btb\b/i }).first()
    await expect(tbOption).toBeVisible()
    await tbOption.click()
    await expect(page.getByText('APR-TB-001').first()).toBeVisible()
    await expect(page.getByText('APR-TA-001')).toHaveCount(0)
    expect(seenTenants.has('tb')).toBe(true)
    expect(pageErrors).toEqual([])
  })

  test('作业定义、工作流编排、实例监控与审计查询四大核心页面无错渲染', async ({ page }) => {
    const pageErrors = attachPageErrorGuard(page)
    await installUiHarnessMocks(page, 'light')

    await page.route('**/api/console/queries/job-definitions**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: okBody({
          items: [
            {
              id: 201,
              tenantId: 'ta',
              jobCode: 'JOB_CRITICAL_SYNC',
              jobName: '关键同步作业',
              workerGroup: 'default-pool',
              enabled: true,
              version: 3,
              updatedAt: '2026-12-29T02:00:00Z',
            },
          ],
          total: 1,
          page: 1,
          pageSize: 15,
        }),
      }),
    )

    await page.route('**/api/console/queries/workflow-definitions**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: okBody({
          items: [
            {
              id: 301,
              tenantId: 'ta',
              workflowCode: 'WF_CRITICAL_PIPELINE',
              workflowName: '关键编排工作流',
              enabled: true,
              scheduleEnabled: true,
              version: 2,
              updatedAt: '2026-12-29T02:00:00Z',
            },
          ],
          total: 1,
          page: 1,
          pageSize: 15,
        }),
      }),
    )

    await page.route('**/api/console/queries/operation-audits**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: okBody({
          items: [
            {
              id: 401,
              tenantId: 'ta',
              operatorId: 'ops-audit-admin',
              operatorRole: 'ROLE_ADMIN',
              action: 'JOB_DEFINITION_ROLLBACK',
              aggregateType: 'job_definition',
              aggregateId: 'AUDIT_CRITICAL_TARGET_001',
              result: 'SUCCESS',
              traceId: 'trc-critical-001',
              createdAt: '2026-12-29T02:05:00Z',
            },
          ],
          total: 1,
          pageNo: 1,
          pageSize: 15,
        }),
      }),
    )

    // 1. 作业定义列表（真实业务行渲染）
    await page.goto('/jobs/definitions')
    await expect(page.getByRole('link', { name: 'JOB_CRITICAL_SYNC' })).toBeVisible({
      timeout: 15_000,
    })

    // 2. 工作流定义列表（真实工作流编码渲染）
    await page.goto('/workflow/definitions')
    await expect(page.getByText('WF_CRITICAL_PIPELINE').first()).toBeVisible({ timeout: 15_000 })

    // 3. 实例监控列表（真实实例关联作业渲染）
    await page.goto('/monitor/job-instances')
    await expect(page.getByRole('link', { name: 'JOB_DEMO', exact: true })).toBeVisible({
      timeout: 15_000,
    })

    // 4. 审计中心（真实操作审计动作与目标行渲染）
    await page.goto('/observability/audit')
    await expect(page.getByRole('cell', { name: 'JOB_DEFINITION_ROLLBACK' })).toBeVisible({
      timeout: 15_000,
    })
    await expect(page.getByRole('cell', { name: /AUDIT_CRITICAL_TARGET_001/ })).toBeVisible({
      timeout: 15_000,
    })

    expect(pageErrors).toEqual([])
  })
})
