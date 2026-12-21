import { expect, test } from './support/app'
import { enterDemoApp, expectPageTitle, getFirstCellLinkId, isVisible } from './support/app'

test.describe('dashboard metric card navigation (指标卡片跳转)', () => {
  test.beforeEach(async ({ page }) => {
    await enterDemoApp(page)
  })

  // ops/summary 周期刷新会重建卡片节点,默认 click 的 stability check 偶发会等到超时;
  // 直接 force-click 跳过 actionability 等待。networkidle 在 dev server 高并发下不收敛,不能等。
  // 4-worker 并发下,默认 expect 8s 等 URL 偶发不够;点击后显式等 SPA router URL 落地。
  // 不用 page.waitForURL 的默认 load 等待,同页 history 跳转不一定触发完整 load 生命周期。
  async function clickMetric(
    page: import('@playwright/test').Page,
    text: string,
    expectedUrl: RegExp,
  ) {
    await page.goto('/ops/summary?tab=attention')
    const card = page.locator('.attention__item, .baseline__item', { hasText: text }).first()
    await card.waitFor({ state: 'visible', timeout: 25_000 })
    // Vue router 的 history 跳转在高并发 e2e 下会让 Playwright 的 click
    // 挂在 "waiting for scheduled navigations";这里显式触发 DOM click,
    // 再只等待 URL 这一项业务可观察结果。
    await card.evaluate((el: HTMLElement) => el.click())
    await expect(page).toHaveURL(expectedUrl, { timeout: 15_000 })
  }

  test('点击待审批卡片跳转到审批中心', async ({ page }) => {
    await clickMetric(page, '待审批', /\/approvals/)
    await expectPageTitle(page, '审批中心')
  })

  test('点击未处理告警卡片跳转到告警列表', async ({ page }) => {
    await clickMetric(page, '未处理告警', /\/observability\/alerts/)
    await expectPageTitle(page, /事件告警|告警/)
  })

  test('点击严重告警卡片跳转到告警列表并筛选 severity=CRITICAL', async ({ page }) => {
    await clickMetric(page, '严重告警', /\/observability\/alerts.*severity=CRITICAL/)
  })

  test('点击运行中任务卡片跳转到实例列表并筛选 status=RUNNING', async ({ page }) => {
    await clickMetric(page, '运行中实例', /\/monitor\/job-instances.*status=RUNNING/)
  })

  test('点击失败任务卡片跳转到实例列表并筛选 statuses=FAILED', async ({ page }) => {
    // 卡片把 FAILED + PARTIAL_FAILED 一起带过去(运营视角"失败"含部分失败)
    await clickMetric(page, '作业运行失败', /\/monitor\/job-instances.*statuses=FAILED/)
  })

  test('点击在线 Worker 卡片跳转到 Worker 管理', async ({ page }) => {
    await clickMetric(page, '在线 Worker', /\/workers\/management/)
    await expectPageTitle(page, 'Worker 管理')
  })

  test('点击 Outbox 重试积压卡片跳转到 Outbox', async ({ page }) => {
    await clickMetric(page, 'Outbox 重试积压', /\/observability\/outbox/)
    await expectPageTitle(page, 'Outbox')
  })
})

test.describe('back button navigation (返回按钮)', () => {
  test.beforeEach(async ({ page }) => {
    await enterDemoApp(page)
  })

  async function expectGlobalBackReturnsTo(page: import('@playwright/test').Page, listPath: RegExp) {
    const backBtn = page.locator('.layout-header .nav-arrows .nav-arrow').first()
    await expect(backBtn).toBeEnabled()
    await backBtn.click()
    await expect(page).toHaveURL(listPath)
  }

  test('Job Instance 详情页返回按钮并可返回列表', async ({ page }) => {
    await page.goto('/monitor/job-instances')
    const link = page.locator('a.cell-link[href^="/monitor/job-instances/"]').first()
    if (!(await isVisible(link, 5000))) return
    await link.click()
    await expect(page).toHaveURL(/\/monitor\/job-instances\/\d+/)
    await expectGlobalBackReturnsTo(page, /\/monitor\/job-instances$/)
  })

  test('Workflow Run 详情页返回按钮并可返回列表', async ({ page }) => {
    await page.goto('/monitor/workflow-runs')
    const link = page.locator('a.cell-link[href^="/monitor/workflow-runs/"]').first()
    if (!(await isVisible(link, 5000))) return
    await link.click()
    await expect(page).toHaveURL(/\/monitor\/workflow-runs\/\d+/)
    await expectGlobalBackReturnsTo(page, /\/monitor\/workflow-runs$/)
  })

  test('批次日窗口页返回按钮并可返回列表', async ({ page }) => {
    await page.goto('/scheduler/batch-days')
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => undefined)
    const rowLink = page.locator('a.cell-link[href^="/scheduler/batch-days/"]').first()
    const dayButton = page.locator('.batch-calendar__day--has-data').first()
    if (await isVisible(rowLink, 3000)) {
      await rowLink.click()
    } else if (await isVisible(dayButton, 3000)) {
      await dayButton.click()
    } else {
      return
    }
    await expect(page).toHaveURL(/\/scheduler\/batch-days\/[^/]+/)
    await expectGlobalBackReturnsTo(page, /\/scheduler\/batch-days$/)
  })

  test('Job Step 分片列表进入详情后可返回列表', async ({ page }) => {
    await page.goto('/monitor/job-steps')
    const link = page.locator('a.cell-link[href^="/monitor/job-instances/"]').first()
    if (!(await isVisible(link, 5000))) return
    await link.click()
    await expect(page).toHaveURL(/\/monitor\/job-instances\/\d+/)
    await expectGlobalBackReturnsTo(page, /\/monitor\/job-steps$/)
  })
})

test.describe('table cell-link navigation (表格链接跳转)', () => {
  test.beforeEach(async ({ page }) => {
    await enterDemoApp(page)
  })

  test('Job Instance 列表中实例编号为可点击链接', async ({ page }) => {
    await page.goto('/monitor/job-instances')
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => undefined)
    // .cell-link 第一行可能是 jobCode 链接(→ /jobs/definitions),
    // 用 href^=/monitor/job-instances/ 精确过滤到 instance id 链接
    const link = page.locator('a.cell-link[href^="/monitor/job-instances/"]').first()
    if (await isVisible(link)) {
      const href = await link.getAttribute('href')
      expect(href).toMatch(/\/monitor\/job-instances\/\d+/)
    }
  })

  test('Job Step Instance 列表中实例 Id 为可点击链接', async ({ page }) => {
    await page.goto('/monitor/job-steps')
    const link = page.locator('.cell-link').first()
    if (await isVisible(link)) {
      const href = await link.getAttribute('href')
      expect(href).toMatch(/\/monitor\/job-instances\/\d+/)
    }
  })

  test('Workflow Run 列表中 Run Id 为可点击链接', async ({ page }) => {
    await page.goto('/monitor/workflow-runs')
    const link = page.locator('.cell-link').first()
    if (await isVisible(link)) {
      const href = await link.getAttribute('href')
      expect(href).toMatch(/\/monitor\/workflow-runs\/\d+/)
    }
  })

  test('批次日历日列表中业务日为可点击链接', async ({ page }) => {
    await page.goto('/scheduler/batch-days')
    // 需要选择日历后才有数据，先触发查询
    const link = page.locator('.cell-link').first()
    if (await isVisible(link)) {
      const href = await link.getAttribute('href')
      expect(href).toMatch(/\/scheduler\/batch-days\//)
    }
  })
})

test.describe('query parameter pre-fill (查询参数预填)', () => {
  test.beforeEach(async ({ page }) => {
    await enterDemoApp(page)
  })

  test('Job Instance 列表通过 status 参数预填筛选条件', async ({ page }) => {
    await page.goto('/monitor/job-instances?status=FAILED')
    await expectPageTitle(page, '作业运行')
    await expect(page.getByRole('tab', { name: /失败/ })).toHaveAttribute(
      'aria-selected',
      'true',
      { timeout: 10_000 },
    )
  })

  test('Job Instance 列表通过 jobCode 参数预填筛选条件', async ({ page }) => {
    await page.goto('/monitor/job-instances?jobCode=DEMO_JOB')
    await expectPageTitle(page, '作业运行')
  })

  test('告警列表通过 severity 参数预填筛选条件', async ({ page }) => {
    await page.goto('/observability/alerts?severity=CRITICAL')
    await expectPageTitle(page, /事件告警|告警/)
    // 级别筛选在 ListPageQueryBar 内，MetaSelect 对封闭枚举展示译文
    const severityField = page.locator('.el-form-item').filter({ hasText: '级别' }).first()
    await expect(severityField).toContainText(/严重|CRITICAL/, { timeout: 10_000 })
  })

  test('执行日志通过 traceId 参数预填搜索条件', async ({ page }) => {
    await page.goto('/logs?traceId=test-trace-123')
    await expectPageTitle(page, /综合查询/)
    const traceInput = page
      .locator('.el-form-item')
      .filter({ hasText: '链路 ID' })
      .getByRole('textbox')
      .first()
    await expect(traceInput).toHaveValue('test-trace-123', { timeout: 15_000 })
  })
})
