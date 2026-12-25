import { expect, test, type Page } from '@playwright/test'
import { e2eText } from './support/i18n'
import { installUiHarnessMocks } from './support/ui-harness-mocks'
import {
  enableTaskPerformanceTelemetry,
  readTaskPerformanceEntries,
  writeTaskPerformanceEntries,
} from './support/task-performance'

test.use({ storageState: { cookies: [], origins: [] }, serviceWorkers: 'block' })

const APPROVAL_SECRET = 'private-approval-keyword'
const FILE_SECRET = 'private-file-name.csv'
const TRACE_SECRET = 'private-trace-id'

async function waitForTaskEvent(page: Page, name: string): Promise<void> {
  await expect
    .poll(
      async () => {
        const events = await readTaskPerformanceEntries(page)
        return events.some((entry) => (entry as { name?: string }).name === name)
      },
      { timeout: 8_000 },
    )
    .toBe(true)
}

async function triggerVisibleSearch(page: Page, responsePart: string): Promise<void> {
  const form = page.locator('.query-form:visible')
  const response = page.waitForResponse(
    (candidate) =>
      candidate.url().includes(responsePart) &&
      candidate.request().method() === 'GET' &&
      candidate.status() === 200,
  )
  await form.getByRole('button', { name: e2eText('common.search') }).click()
  await response
}

function assertFixedEventShape(events: unknown[]): Array<{ name: string; props: Record<string, unknown> }> {
  const allowed = new Set([
    'kind',
    'metricVersion',
    'task',
    'phase',
    'outcome',
    'durationMs',
    'appVersion',
    'appGitSha',
    'deviceClass',
    'networkType',
    'route',
  ])
  const normalized = events as Array<{ name: string; props: Record<string, unknown> }>
  expect(normalized.length).toBeGreaterThan(0)
  for (const event of normalized) {
    expect(event.name.startsWith('task-perf:')).toBe(true)
    expect(Object.keys(event.props).every((key) => allowed.has(key))).toBe(true)
    expect(event.props.route).toMatch(/^\/[a-z0-9/_:.-]*$/)
    expect(event.props.route).not.toMatch(/[?#]/)
    expect(event.props.route).not.toMatch(/\d/)
    expect(typeof event.props.durationMs).toBe('number')
    expect(event.props.durationMs as number).toBeGreaterThanOrEqual(0)
    expect(typeof event.props.appVersion).toBe('string')
    expect(typeof event.props.appGitSha).toBe('string')
  }
  return normalized
}

async function fillQueryInput(page: Page, placeholder: string, value: string): Promise<void> {
  const inlineInput = page.locator('.query-form:visible').getByPlaceholder(placeholder).first()
  if (await inlineInput.isVisible()) {
    await inlineInput.fill(value)
    return
  }
  const moreTrigger = page.locator('.query-form:visible .query-more-trigger').first()
  await moreTrigger.click()
  const popoverInput = page.getByPlaceholder(placeholder).first()
  await expect(popoverInput).toBeVisible({ timeout: 5_000 })
  await popoverInput.fill(value)
}

test.describe('task performance · 三条核心任务基线', () => {
  test('桌面端记录排障、审批、文件到达首批数据/搜索/详情阶段且不采集业务内容', async ({
    page,
  }) => {
    test.setTimeout(120_000)
    await page.setViewportSize({ width: 1280, height: 720 })
    await installUiHarnessMocks(page, 'light')
    await enableTaskPerformanceTelemetry(page)

    // 审批：首批数据 → 搜索到结果 → 详情可操作
    await page.goto('/approvals?tab=general', { waitUntil: 'domcontentloaded' })
    const approvalRow = page.locator('.approval-table .el-table__row').first()
    await expect(approvalRow).toBeVisible({ timeout: 15_000 })
    await waitForTaskEvent(page, 'task-perf:approval:first-data')

    await fillQueryInput(page, e2eText('approvals.keywordPlaceholder'), APPROVAL_SECRET)
    await triggerVisibleSearch(page, '/api/console/queries/approvals')
    await waitForTaskEvent(page, 'task-perf:approval:search-result')

    await approvalRow.getByRole('button', { name: e2eText('approvals.actionDetail') }).click()
    const approvalDrawer = page.locator('.el-drawer').filter({ visible: true }).first()
    await expect(approvalDrawer).toBeVisible({ timeout: 5_000 })
    await waitForTaskEvent(page, 'task-perf:approval:detail-actionable')
    await page.keyboard.press('Escape')
    await expect(approvalDrawer).toBeHidden({ timeout: 5_000 })

    // 文件到达：首批数据 → 搜索到结果 → 详情可操作
    await page.goto('/files/list', { waitUntil: 'domcontentloaded' })
    const fileLink = page.locator('.file-name-link').first()
    await expect(fileLink).toBeVisible({ timeout: 15_000 })
    await waitForTaskEvent(page, 'task-perf:file-arrival:first-data')

    await fillQueryInput(page, e2eText('fileList.fileNamePlaceholder'), FILE_SECRET)
    await triggerVisibleSearch(page, '/api/console/queries/files')
    await waitForTaskEvent(page, 'task-perf:file-arrival:search-result')

    await fileLink.click()
    const fileDrawer = page.locator('.el-drawer').filter({ visible: true }).first()
    await expect(fileDrawer).toBeVisible({ timeout: 5_000 })
    await waitForTaskEvent(page, 'task-perf:file-arrival:detail-actionable')
    await page.keyboard.press('Escape')
    await expect(fileDrawer).toBeHidden({ timeout: 5_000 })

    // 排障：作业实例首批数据 → 搜索到结果 → 实例详情可操作
    await page.goto('/monitor/job-instances', { waitUntil: 'domcontentloaded' })
    const instanceRow = page.locator('.el-table__row').filter({ hasText: 'JOB_DEMO' }).first()
    await expect(instanceRow).toBeVisible({ timeout: 15_000 })
    await waitForTaskEvent(page, 'task-perf:troubleshoot:first-data')

    await fillQueryInput(page, e2eText('jobInstanceList.traceIdPlaceholder'), TRACE_SECRET)
    await triggerVisibleSearch(page, '/api/console/queries/instances')
    await waitForTaskEvent(page, 'task-perf:troubleshoot:search-result')

    await instanceRow.getByRole('button', { name: e2eText('jobInstanceList.actionDetail') }).click()
    await expect(page).toHaveURL(/\/monitor\/job-instances\/\d+$/, { timeout: 10_000 })
    await waitForTaskEvent(page, 'task-perf:troubleshoot:detail-actionable')

    const events = assertFixedEventShape(await readTaskPerformanceEntries(page))
    const names = events.map((event) => event.name)
    for (const required of [
      'task-perf:approval:first-data',
      'task-perf:approval:search-result',
      'task-perf:approval:detail-actionable',
      'task-perf:file-arrival:first-data',
      'task-perf:file-arrival:search-result',
      'task-perf:file-arrival:detail-actionable',
      'task-perf:troubleshoot:first-data',
      'task-perf:troubleshoot:search-result',
      'task-perf:troubleshoot:detail-actionable',
    ]) {
      expect(names).toContain(required)
    }
    expect(events.every((event) => event.props.deviceClass === 'desktop')).toBe(true)
    const troubleshootDetail = events.find(
      (event) => event.name === 'task-perf:troubleshoot:detail-actionable',
    )
    expect(troubleshootDetail?.props.route).toBe('/monitor/job-instances/:id')
    const serialized = JSON.stringify(events)
    expect(serialized).not.toContain(APPROVAL_SECRET)
    expect(serialized).not.toContain(FILE_SECRET)
    expect(serialized).not.toContain(TRACE_SECRET)
    expect(serialized).not.toContain('tenantId')
    await writeTaskPerformanceEntries(page, 'desktop.json')
  })

  test('手机端样本带设备标记，记录审批首批数据、文件首批数据与作业详情阶段', async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width: 390, height: 844 })
    await installUiHarnessMocks(page, 'light')
    await enableTaskPerformanceTelemetry(page)

    await page.goto('/m/approvals', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.m-card').first()).toBeVisible({ timeout: 15_000 })
    await waitForTaskEvent(page, 'task-perf:approval:first-data')

    await page.goto('/m/files', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.m-card').first()).toBeVisible({ timeout: 15_000 })
    await waitForTaskEvent(page, 'task-perf:file-arrival:first-data')

    await page.goto('/m/jobs/1001', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.mobile-layout')).toBeVisible({ timeout: 15_000 })
    await waitForTaskEvent(page, 'task-perf:troubleshoot:detail-actionable')

    const events = assertFixedEventShape(await readTaskPerformanceEntries(page))
    expect(events.every((event) => event.props.deviceClass === 'mobile')).toBe(true)
    expect(events.map((event) => event.name)).toEqual(
      expect.arrayContaining([
        'task-perf:approval:first-data',
        'task-perf:file-arrival:first-data',
        'task-perf:troubleshoot:detail-actionable',
      ]),
    )
    await writeTaskPerformanceEntries(page, 'mobile.json')
  })
})
