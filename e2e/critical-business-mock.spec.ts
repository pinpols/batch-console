import { expect, test, type Page } from '@playwright/test'
import { e2eText } from './support/i18n'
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

  test('批次日治理抽屉：桌面取消无写入、暂停恢复回读闭环与窄屏操作可达性', async ({ page }) => {
    const pageErrors = attachPageErrorGuard(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await installUiHarnessMocks(page, 'light')

    let catchupPaused = false
    let pauseReason = ''
    const writes: Array<{ body: Record<string, unknown>; idempotencyKey?: string }> = []

    await page.route('**/api/console/meta/calendars**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: okBody([{ value: 'CN_BIZ', label: 'CN_BIZ' }]),
      }),
    )
    await page.route('**/api/console/queries/batch-days/20**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: okBody({
          tenantId: 'ta',
          calendarCode: 'CN_BIZ',
          bizDate: '2026-12-30',
          dayStatus: 'OPEN',
          frozen: false,
        }),
      }),
    )
    await page.route('**/api/console/queries/batch-days?*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: okBody({
          items: [
            {
              bizDate: '2026-12-30',
              dayStatus: 'OPEN',
              slaStatus: 'NORMAL',
              totalJobCount: 4,
              successJobCount: 3,
              failedJobCount: 0,
              inFlightJobCount: 1,
              lateCount: 0,
              catchupCount: 0,
            },
          ],
          total: 1,
          pageNo: 1,
          pageSize: 100,
        }),
      }),
    )
    await page.route('**/api/console/batch-days/catch-up-preview**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: okBody({
          currentBizDate: '2026-12-30',
          lastScannedBizDate: '2026-12-29',
          cursorSource: 'PERSISTED_CURSOR',
          remainingRawDateCount: 1,
          nextScanRawBizDates: ['2026-12-30'],
          catchupPaused,
          catchupPauseReason: pauseReason,
        }),
      }),
    )
    await page.route('**/api/console/batch-days/catch-up-control**', (route) => {
      const body = route.request().postDataJSON() as Record<string, unknown>
      writes.push({ body, idempotencyKey: route.request().headers()['idempotency-key'] })
      catchupPaused = body.action === 'PAUSE'
      pauseReason = catchupPaused ? String(body.reason ?? '') : ''
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: okBody({
          currentBizDate: '2026-12-30',
          lastScannedBizDate: '2026-12-29',
          cursorSource: 'PERSISTED_CURSOR',
          remainingRawDateCount: 1,
          nextScanRawBizDates: ['2026-12-30'],
          catchupPaused,
          catchupPauseReason: pauseReason,
        }),
      })
    })

    const governanceTitle = e2eText('batchDayGovernance.title')
    const confirmTitle = e2eText('batchDayGovernance.confirmTitle')
    const pauseLabel = e2eText('batchDayGovernance.pause')
    const resumeLabel = e2eText('batchDayGovernance.resume')
    const confirmLabel = e2eText('common.confirm')
    const cancelLabel = e2eText('common.cancel')

    await page.goto('/scheduler/batch-days')
    await page.getByRole('button', { name: governanceTitle, exact: true }).click()
    const drawer = page.getByRole('dialog', { name: governanceTitle, exact: true })
    await expect(drawer).toBeVisible()
    await expect(drawer.getByRole('button', { name: pauseLabel, exact: true })).toBeEnabled()

    // 1. 取消确认：零写请求且状态保持原值
    await drawer.getByRole('button', { name: pauseLabel, exact: true }).click()
    const confirmDialog = page.getByRole('dialog', { name: confirmTitle, exact: true })
    await expect(confirmDialog).toBeVisible()
    await expect(
      confirmDialog.getByRole('button', { name: confirmLabel, exact: true }),
    ).toBeDisabled()
    await confirmDialog.getByRole('button', { name: cancelLabel, exact: true }).click()
    await expect(confirmDialog).not.toBeVisible()
    expect(writes).toHaveLength(0)

    // 2. 暂停 -> 权威回读 -> 状态切换为已暂停
    await drawer.getByRole('button', { name: pauseLabel, exact: true }).click()
    await confirmDialog.getByRole('textbox').fill('desktop governance pause')
    await confirmDialog.getByRole('button', { name: confirmLabel, exact: true }).click()
    await expect(confirmDialog).not.toBeVisible()
    await expect(drawer.getByRole('button', { name: resumeLabel, exact: true })).toBeVisible()
    expect(writes).toHaveLength(1)
    expect(writes[0]?.body).toEqual({
      tenantId: 'ta',
      calendarCode: 'CN_BIZ',
      action: 'PAUSE',
      reason: 'desktop governance pause',
    })
    expect(writes[0]?.idempotencyKey).toBeTruthy()

    // 3. 恢复 -> 权威回读 -> 状态回到运行中
    await drawer.getByRole('button', { name: resumeLabel, exact: true }).click()
    await confirmDialog.getByRole('textbox').fill('desktop governance resume')
    await confirmDialog.getByRole('button', { name: confirmLabel, exact: true }).click()
    await expect(confirmDialog).not.toBeVisible()
    await expect(drawer.getByRole('button', { name: pauseLabel, exact: true })).toBeVisible()
    expect(writes).toHaveLength(2)
    expect(writes[1]?.body).toEqual({
      tenantId: 'ta',
      calendarCode: 'CN_BIZ',
      action: 'RESUME',
      reason: 'desktop governance resume',
    })

    // 4. 窄屏（390×844）核对抽屉滚动、无横向溢出及弹窗/操作按钮可达性
    await page.setViewportSize({ width: 390, height: 844 })
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(2)
    const pauseBtnNarrow = drawer.getByRole('button', { name: pauseLabel, exact: true })
    await pauseBtnNarrow.scrollIntoViewIfNeeded()
    await expect(pauseBtnNarrow).toBeVisible()
    await pauseBtnNarrow.click()
    await expect(confirmDialog).toBeVisible()
    const cancelBtnNarrow = confirmDialog.getByRole('button', { name: cancelLabel, exact: true })
    const confirmBtnNarrow = confirmDialog.getByRole('button', { name: confirmLabel, exact: true })
    const [cancelBox, confirmBox] = await Promise.all([
      cancelBtnNarrow.boundingBox(),
      confirmBtnNarrow.boundingBox(),
    ])
    expect(cancelBox).not.toBeNull()
    expect(confirmBox).not.toBeNull()
    expect((cancelBox?.x ?? -1) >= 0 && (cancelBox?.x ?? 0) + (cancelBox?.width ?? 0) <= 392).toBe(
      true,
    )
    expect(
      (confirmBox?.x ?? -1) >= 0 && (confirmBox?.x ?? 0) + (confirmBox?.width ?? 0) <= 392,
    ).toBe(true)
    await cancelBtnNarrow.click()
    await expect(confirmDialog).not.toBeVisible()
    expect(writes).toHaveLength(2)

    expect(pageErrors).toEqual([])
  })
})
