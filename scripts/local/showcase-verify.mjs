#!/usr/bin/env node
// 用途：验证组件展示页的交互、状态、计算样式、隔离边界与生产包无依赖；可输出对照截图与证据 JSON。
// 用法：node scripts/local/showcase-verify.mjs [--output-dir=docs/reports/assets/component-showcase-2026-12-22]
//      设置 SHOWCASE_VERIFY_URL 可复用已启动的 dev server，例如 http://127.0.0.1:5173/showcase.html。
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const outputArg = process.argv.find((arg) => arg.startsWith('--output-dir='))
const outputDir = outputArg ? resolve(root, outputArg.slice('--output-dir='.length)) : null

const expectedScenarios = [
  'approval-actions',
  'approval-query-bar',
  'job-progress-bars',
  'danger-confirm-revoke-api-key',
  'mobile-approvals-wallet-stack',
]
const results = {
  generatedAt: new Date().toISOString(),
  dataVersion: null,
  checks: [],
  screenshots: [],
  computedProbes: {},
  events: {},
  reducedMotion: null,
  responsive: null,
  storage: null,
  consoleMessages: [],
  pageErrors: [],
  apiRequests: [],
}
const failures = []

/** 记录断言结果，失败时仍继续收集其余证据并在末尾统一阻断。 */
function check(name, passed, detail) {
  const entry =
    detail === undefined
      ? { name, passed: passed === true }
      : { name, passed: passed === true, detail }
  results.checks.push(entry)
  if (!entry.passed) failures.push(name)
}

async function countEvent(page, name) {
  return page.evaluate((eventName) => {
    const el = document.querySelector(`[data-event="${CSS.escape(eventName)}"] strong`)
    return el ? Number(el.textContent ?? 0) : 0
  }, name)
}

async function attachDiagnostics(page) {
  page.on('console', (message) => {
    if (message.type() === 'warning' || message.type() === 'error') {
      results.consoleMessages.push(`${message.type()}: ${message.text()}`)
    }
  })
  page.on('pageerror', (error) => results.pageErrors.push(String(error)))
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname.startsWith('/api/'))
      results.apiRequests.push(`${request.method()} ${url.pathname}`)
  })
}

// 桌面主流程：计算值、事件计数、键盘、弹层、只读/禁用/重试与危险确认。
async function verifyDesktop(browser, url, output) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    colorScheme: 'light',
  })
  const page = await context.newPage()
  await attachDiagnostics(page)
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60_000 })
  await page.waitForSelector('[data-testid="showcase-page"]', { timeout: 30_000 })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(800)

  results.dataVersion = await page
    .locator('[data-testid="showcase-page"]')
    .getAttribute('data-data-version')
  check(
    '数据版本为 2026-12-22.v1',
    results.dataVersion === '2026-12-22.v1',
    results.dataVersion ?? 'missing',
  )

  const scenarioIds = await page.evaluate(() =>
    Array.from(document.querySelectorAll('[data-scenario]')).map((el) =>
      el.getAttribute('data-scenario'),
    ),
  )
  assert.deepEqual([...scenarioIds].sort(), [...expectedScenarios].sort())
  check('业务场景 ID 与 ⑥ 对齐', true)

  const inventoryIds = await page.evaluate(() =>
    Array.from(
      document.querySelectorAll('[data-testid="showcase-inventory-table"] tbody tr td:first-child'),
    ).map((el) => el.textContent?.trim()),
  )
  assert.deepEqual(inventoryIds, ['AT01', 'AT02', 'AT03', 'AT04', 'AT05', 'AT06'])
  check('AT01–AT06 盘点表完整', true)

  results.computedProbes = await page.evaluate(() => {
    const out = {}
    for (const el of document.querySelectorAll('[data-probe-value]')) {
      out[el.getAttribute('data-probe-value')] = el.textContent?.trim() ?? ''
    }
    return out
  })
  check('圆角探针为胶囊 999px', results.computedProbes['pill:border-radius'] === '999px')
  check('手机按钮高度 40px', results.computedProbes['mobileButton:height'] === '40px')
  check('LiveMonitorBar 分割线 12px', results.computedProbes['dividerLive:height'] === '12px')
  check('ListPageQueryBar 分割线 16px', results.computedProbes['dividerQuery:height'] === '16px')
  check(
    '基础控件探针无 missing',
    Object.values(results.computedProbes).every((value) => value !== 'missing'),
  )

  // 初始截图：控件、通用状态、业务组合与移交表。
  if (output) {
    const shots = [
      ['#controls', 'showcase-controls-light-zh-1280x720.png'],
      ['#states', 'showcase-states-light-zh-1280x720.png'],
      ['#business', 'showcase-business-light-zh-1280x720.png'],
      ['#handoff', 'showcase-handoff-light-zh-1280x720.png'],
    ]
    for (const [selector, filename] of shots) {
      const path = join(output, filename)
      await page.locator(selector).screenshot({ path })
      results.screenshots.push(filename)
    }
  }

  // AT01：禁用不触发事件，正常按钮与手机按钮计数。
  const rowDetail = page
    .locator('[data-showcase-control="AT01"] .row-actions button')
    .filter({ hasText: '详情' })
  const beforeDetail = await countEvent(page, 'row-action:detail')
  await rowDetail.click()
  check(
    'RowActions 正常动作递增事件计数',
    (await countEvent(page, 'row-action:detail')) === beforeDetail + 1,
  )

  const disabledApprove = page
    .locator('[data-showcase-control="AT01"] .row-actions button')
    .filter({ hasText: '通过' })
  check('RowActions 禁用态不可点击', await disabledApprove.isDisabled())
  check(
    'RowActions 禁用原因可访问',
    (await disabledApprove.getAttribute('title')) === '不能批准自己的申请',
  )
  const beforeDisabledApprove = await countEvent(page, 'row-action:approve')
  await disabledApprove.click({ force: true }).catch(() => {})
  check(
    'RowActions 禁用点击不产生事件',
    (await countEvent(page, 'row-action:approve')) === beforeDisabledApprove,
  )

  const beforeMobilePrimary = await countEvent(page, 'mobile-button:primary')
  await page.locator('[data-showcase-control="AT01"] .m-btn--primary').click()
  check(
    '手机按钮点击事件计数',
    (await countEvent(page, 'mobile-button:primary')) === beforeMobilePrimary + 1,
  )

  // AT02：桌面下拉连续交互 + 手机 MPickerSheet 搜索/空态/选择/关闭。
  await page.locator('[data-probe="select"]').click()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(150)
  check('MetaSelect 键盘选择产生 change 事件', (await countEvent(page, 'select:change')) >= 1)

  await page.locator('[data-testid="open-mobile-picker"]').click()
  await page.locator('.m-picker__mask').waitFor({ state: 'visible' })
  check('MPickerSheet 打开', (await page.locator('.m-picker__option').count()) === 3)
  await page.locator('.m-picker__search-input').fill('ZZZ_NO_MATCH')
  check(
    'MPickerSheet 搜索无结果空态',
    (await page.locator('.m-picker__state').textContent())?.includes('没有匹配项'),
  )
  await page.locator('.m-picker__search-input').fill('作业')
  check('MPickerSheet 本地过滤生效', (await page.locator('.m-picker__option').count()) === 1)
  await page.locator('.m-picker__option').first().click()
  await page.locator('.m-picker__mask').waitFor({ state: 'detached', timeout: 3000 })
  check('MPickerSheet 选择后关闭', true)
  check(
    'MPickerSheet 选择写回展示值',
    (await page.locator('[data-testid="open-mobile-picker"]').textContent())?.includes(
      '作业重跑',
    ) === true,
  )

  // AT03：输入计数、TraceIdInput 不跳转、手机搜索栏事件。
  await page.locator('[data-probe="input"] input').fill('abc')
  check('文本输入事件计数', (await countEvent(page, 'input:keyword')) === 1)
  const traceInput = page.locator('[data-showcase-control="AT03"] .trace-id-input input')
  await traceInput.fill('trc-demo-123')
  await traceInput.press('Enter')
  await page.waitForTimeout(80)
  check('TraceIdInput 回车不跳离展示页', page.url().includes('/showcase.html'))
  await page.locator('[data-showcase-control="AT03"] .m-searchbar__input').fill('APR-2026')
  check('MSearchBar 搜索事件计数', (await countEvent(page, 'mobile-search:APR-2026')) === 1)

  // AT04：一级/二级页签、StatusSegment 方向键与焦点跟随、手机页签。
  const beforePrimaryTab = await countEvent(page, 'tabs:primary:change')
  await page.locator('[data-showcase-control="AT04"] .pill-tabs .el-tabs__item').nth(1).click()
  check(
    '一级页签切换事件计数',
    (await countEvent(page, 'tabs:primary:change')) === beforePrimaryTab + 1,
  )
  await page
    .locator('[data-showcase-control="AT04"] .sub-tabs-underline .el-tabs__item')
    .nth(1)
    .click()
  check('二级页签切换事件计数', (await countEvent(page, 'tabs:sub:change')) === 1)
  const segment = page.locator('[data-showcase-control="AT04"] .status-segment__item').first()
  await segment.focus()
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(80)
  check(
    'StatusSegment 方向键更新值',
    (await page.locator('[data-testid="segment-value"]').textContent())?.trim() === 'APPROVED',
  )
  const focusState = await page.evaluate(() => {
    const el = document.activeElement
    if (!el) return null
    const style = getComputedStyle(el)
    return {
      text: el.textContent?.replace(/\s+/g, ' ').trim(),
      focusVisible: el.matches(':focus-visible'),
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
    }
  })
  check(
    'StatusSegment 键盘焦点跟随',
    focusState?.text?.includes('已通过') === true,
    focusState?.text,
  )
  check(
    '焦点环可见',
    focusState?.focusVisible === true && focusState?.outlineStyle === 'solid',
    focusState?.outlineWidth,
  )
  await page.locator('[data-showcase-control="AT04"] .m-tab').nth(1).click()
  check('手机页签切换事件计数', (await countEvent(page, 'tabs:mobile:APPROVED')) === 1)

  // 通用状态样例：空态、筛选无结果、异常重试、加载、长文案。
  const states = page.locator('[data-testid="showcase-states"]')
  check('通用状态样例齐全', (await states.locator('[data-showcase-state]').count()) === 5)
  await states.locator('[data-showcase-state="filter-empty"] button').click()
  check('筛选无结果重置事件', (await countEvent(page, 'state:reset-filter')) === 1)
  check(
    '异常状态提供重试入口',
    await states.locator('[data-showcase-state="error"] button').isVisible(),
  )

  // 业务组合：审批操作列、查询栏、进度条、危险确认、手机叠卡。
  const approvalSection = page.locator('[data-testid="scenario-approval-actions"]')
  check('审批固定行数量为 4', (await approvalSection.locator('tbody tr').count()) === 4)
  const selfApprove = page
    .locator('[data-testid="approval-row-self-pending"] button')
    .filter({ hasText: '通过' })
  const otherApprove = page
    .locator('[data-testid="approval-row-other-pending"] button')
    .filter({ hasText: '通过' })
  check('本人申请通过禁用', await selfApprove.isDisabled())
  check('本人申请禁用原因', (await selfApprove.getAttribute('title')) === '不能批准自己的申请')
  check('他人待审通过可用', await otherApprove.isEnabled())
  const readonlyButtons = page.locator('[data-testid="approval-row-readonly"] button')
  check('只读行禁用审批动作但可看详情', await readonlyButtons.nth(0).isEnabled())
  check('只读行通过禁用', await readonlyButtons.nth(1).isDisabled())
  check('只读行拒绝禁用', await readonlyButtons.nth(2).isDisabled())
  const beforeApprovalRetry = await countEvent(page, 'approval:retry-partial')
  await page.locator('[data-testid="approval-retry"]').click()
  check(
    '审批部分失败重试计数',
    (await countEvent(page, 'approval:retry-partial')) === beforeApprovalRetry + 1,
  )

  const queryBar = page.locator('[data-testid="scenario-approval-query-bar"]')
  await queryBar.locator('.query-actions button').filter({ hasText: '搜索' }).click()
  check('查询栏搜索事件计数', (await countEvent(page, 'query:search')) === 1)
  await page.locator('[data-testid="query-busy-toggle"]').click()
  check(
    '查询栏 loading 状态切换',
    (await page.locator('[data-testid="query-busy-toggle"]').textContent())?.includes('on') ===
      true,
  )
  await page.locator('[data-testid="query-busy-toggle"]').click()
  await queryBar.locator('.query-actions button').filter({ hasText: '重置' }).click()
  const queryState = (await page.locator('[data-testid="query-state"]').textContent())
    ?.replace(/\s+/g, ' ')
    .trim()
  check(
    '查询栏重置清空本地状态',
    queryState?.includes('状态=ALL') === true && queryState?.includes('关键字=—') === true,
    queryState,
  )
  await queryBar.locator('.query-actions button[aria-label="刷新"]').click()
  check('查询栏刷新事件计数', (await countEvent(page, 'query:refresh')) === 1)

  const progressSection = page.locator('[data-testid="scenario-job-progress-bars"]')
  check('进度条数量为 2', (await progressSection.locator('.el-progress').count()) === 2)
  check(
    '进度条分区 50%',
    (await page.locator('[data-testid="progress-partition"]').textContent())?.includes('50%') ===
      true,
  )
  check(
    '进度条任务 67%',
    (await page.locator('[data-testid="progress-task"]').textContent())?.includes('67%') === true,
  )
  await page.locator('[data-testid="progress-retry"]').click()
  check('进度部分失败重试计数', (await countEvent(page, 'progress:retry')) === 1)

  const dangerTrigger = page.locator('[data-testid="danger-open"]')
  await dangerTrigger.focus()
  await dangerTrigger.click()
  const dialog = page.locator('.el-message-box')
  await dialog.waitFor({ state: 'visible' })
  const dialogText = (await dialog.textContent())?.replace(/\s+/g, ' ').trim() ?? ''
  check(
    '危险确认展示不可恢复后果',
    dialogText.includes('不可恢复') && dialogText.includes('ops-service-key-1'),
  )
  if (output) {
    const path = join(output, 'danger-confirm-revoke-api-key-light-zh.png')
    await dialog.screenshot({ path })
    results.screenshots.push('danger-confirm-revoke-api-key-light-zh.png')
  }
  await dialog.getByRole('button', { name: '取消' }).click()
  await page.waitForTimeout(300)
  check('危险确认取消计数', (await countEvent(page, 'danger:cancel')) === 1)
  const focusAfterCancel = await page.evaluate(() =>
    document.activeElement?.getAttribute('data-testid'),
  )
  check(
    '危险确认取消后焦点归还触发行',
    focusAfterCancel === 'danger-open',
    focusAfterCancel ?? 'missing',
  )
  await dangerTrigger.click()
  await dialog.waitFor({ state: 'visible' })
  await dialog.getByRole('button', { name: /确认吊销/ }).click()
  await page.waitForTimeout(150)
  check('危险确认演示确认计数', (await countEvent(page, 'danger:confirmed')) === 1)

  const walletStack = page.locator('[data-testid="showcase-wallet-stack"]')
  check('手机叠卡 3 张', (await walletStack.locator('.m-wallet-card').count()) === 3)
  check(
    '手机叠卡初始全部折叠',
    (await walletStack.locator('.m-wallet-card[aria-expanded="false"]').count()) === 3,
  )
  const firstCard = walletStack.locator('.m-wallet-card').first()
  const collapsedInert = await firstCard
    .locator('.m-wallet-card__collapse')
    .evaluate((el) => ({ inert: el.inert, hidden: el.getAttribute('aria-hidden') }))
  check(
    '折叠体 inert 与 aria-hidden 同步',
    collapsedInert.inert === true && collapsedInert.hidden === 'true',
  )
  await firstCard.focus()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(450)
  check('叠卡 Enter 展开', (await firstCard.getAttribute('aria-expanded')) === 'true')
  const expandedState = await firstCard
    .locator('.m-wallet-card__collapse')
    .evaluate((el) => ({ inert: el.inert, hidden: el.getAttribute('aria-hidden') }))
  check(
    '展开后解除 inert 与 aria-hidden',
    expandedState.inert === false && expandedState.hidden === 'false',
  )
  const walletTargetLabel = (
    await firstCard.locator('.m-card__meta-key').first().textContent()
  )?.trim()
  check(
    '手机叠卡标签复用生产文案',
    walletTargetLabel === '审批对象',
    walletTargetLabel ?? 'missing',
  )
  await page.keyboard.press('Space')
  await page.waitForTimeout(450)
  check('叠卡 Space 收起', (await firstCard.getAttribute('aria-expanded')) === 'false')

  // 明暗 / 语言 / 密度控制，且不写入浏览器持久化存储。
  await page.locator('[data-testid="showcase-theme-dark"]').click()
  await page.waitForTimeout(200)
  check(
    '切换深色主题',
    await page.evaluate(() => document.documentElement.classList.contains('dark')),
  )
  await page.locator('[data-testid="showcase-locale-en"]').click()
  await page.waitForTimeout(200)
  check('切换英文语言', (await page.evaluate(() => document.documentElement.lang)) === 'en-US')
  check(
    '生产控件文案随语言切换',
    (
      await page
        .locator('[data-showcase-control="AT04"] .pill-tabs .el-tabs__item')
        .first()
        .textContent()
    )?.trim() === 'General approvals',
  )
  await page.locator('[data-testid="showcase-density-compact"]').click()
  await page.waitForTimeout(200)
  check(
    '切换紧凑密度',
    (await page.evaluate(() => document.documentElement.dataset.density)) === 'compact',
  )

  results.events = await page.evaluate(() => {
    const out = {}
    for (const el of document.querySelectorAll('[data-event]')) {
      out[el.getAttribute('data-event')] = Number(el.querySelector('strong')?.textContent ?? 0)
    }
    return out
  })
  results.storage = await page.evaluate(() => ({
    storageClass: window.localStorage?.constructor?.name,
    length: window.localStorage?.length,
    themeValue: window.localStorage?.getItem('batch-console:theme'),
    persistedKeys: Object.keys(localStorage),
  }))
  const state = await context.storageState()
  results.storage.origins = state.origins.length
  results.storage.cookies = state.cookies.length
  check(
    '危险确认后主题仍为深色',
    await page.evaluate(() => document.documentElement.classList.contains('dark')),
  )
  check('浏览器持久化存储未写入', state.origins.length === 0 && state.cookies.length === 0)
  check(
    '展示页使用空写隔离 Storage',
    results.storage.storageClass === 'IsolatedStorage',
    results.storage.storageClass,
  )
  check(
    '展示页 Storage 无存储条目',
    results.storage.length === 0 && results.storage.persistedKeys.length === 0,
    JSON.stringify(results.storage),
  )
  check(
    '展示页 Storage 读取恒为空',
    results.storage.themeValue === null,
    results.storage.themeValue,
  )

  await page.waitForTimeout(250)
  await context.close()
}

// URL 参数组合与深色危险确认：确认参数可复现且打开生产确认框不会改回主题。
async function verifyUrlParams(browser, baseUrl, output) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: 'light',
  })
  const page = await context.newPage()
  await attachDiagnostics(page)
  const url = `${baseUrl}?theme=dark&locale=en-US&density=compact`
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60_000 })
  await page.waitForSelector('[data-testid="showcase-page"]')
  await page.waitForTimeout(500)
  const initial = await page.evaluate(() => ({
    lang: document.documentElement.lang,
    dark: document.documentElement.classList.contains('dark'),
    density: document.documentElement.dataset.density,
  }))
  check(
    'URL 参数初始化主题/语言/密度',
    initial.lang === 'en-US' && initial.dark === true && initial.density === 'compact',
  )
  await page.locator('[data-testid="danger-open"]').click()
  await page.locator('.el-message-box').waitFor({ state: 'visible' })
  check(
    '英文危险确认文案',
    (await page.locator('.el-message-box').textContent())?.includes(
      'This action cannot be undone',
    ) === true,
  )
  check(
    '打开危险确认保持深色',
    await page.evaluate(() => document.documentElement.classList.contains('dark')),
  )
  await page.locator('.el-message-box').getByRole('button', { name: 'Cancel' }).click()
  await page.waitForTimeout(200)
  if (output) {
    const path = join(output, 'showcase-controls-dark-en-compact-1440x900.png')
    await page.locator('#controls').screenshot({ path })
    results.screenshots.push('showcase-controls-dark-en-compact-1440x900.png')
  }
  await context.close()
}

// 390×844 手机视口：无横向溢出，叠卡折叠/展开截图与态属性。
async function verifyMobileViewport(browser, url, output) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    colorScheme: 'light',
  })
  const page = await context.newPage()
  await attachDiagnostics(page)
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60_000 })
  await page.waitForSelector('[data-testid="showcase-page"]')
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(600)
  const layout = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    docScrollWidth: document.documentElement.scrollWidth,
    stageWidth: document.querySelector('.showcase-mobile-stage')?.getBoundingClientRect().width,
  }))
  results.responsive = layout
  check('390 视口无横向滚动', layout.docScrollWidth <= layout.innerWidth, JSON.stringify(layout))
  const stack = page.locator('[data-testid="showcase-wallet-stack"]')
  if (output) {
    const collapsed = join(output, 'mobile-approvals-wallet-stack-collapsed-zh.png')
    await stack.screenshot({ path: collapsed })
    results.screenshots.push('mobile-approvals-wallet-stack-collapsed-zh.png')
  }
  await stack.locator('.m-wallet-card').first().locator('.m-wallet-card__tab').click()
  await page.waitForTimeout(450)
  if (output) {
    const expanded = join(output, 'mobile-approvals-wallet-stack-expanded-zh.png')
    await stack.screenshot({ path: expanded })
    results.screenshots.push('mobile-approvals-wallet-stack-expanded-zh.png')
  }
  check(
    '390 视口叠卡展开',
    (await stack.locator('.m-wallet-card').first().getAttribute('aria-expanded')) === 'true',
  )
  await context.close()
}

// 减少动态效果：状态光晕停止，记录框架加载指示器仍存在的现状边界。
async function verifyReducedMotion(browser, url) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  await attachDiagnostics(page)
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60_000 })
  await page.waitForSelector('[data-testid="showcase-page"]')
  await page.waitForTimeout(800)
  results.reducedMotion = await page.evaluate(() => {
    const running = (document.getAnimations?.() ?? [])
      .filter((animation) => animation.playState === 'running')
      .map((animation) => ({
        name: animation.animationName ?? '',
        target: animation.effect?.target?.className ?? '',
      }))
    const liveDot = document.querySelector('.live-status-badge__dot')
    const statusDot = document.querySelector('.status-tag--live .status-tag__dot')
    return {
      prefersReduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      liveDotAnimation: liveDot ? getComputedStyle(liveDot).animationName : null,
      statusDotAnimation: statusDot ? getComputedStyle(statusDot).animationName : null,
      frameworkAnimations: running.map((entry) => entry.name).filter(Boolean),
    }
  })
  check('prefers-reduced-motion 生效', results.reducedMotion.prefersReduced === true)
  check('实时状态点关闭动画', results.reducedMotion.liveDotAnimation === 'none')
  check('运行中状态标签关闭动画', results.reducedMotion.statusDotAnimation === 'none')
  await context.close()
}

async function main() {
  if (outputDir && !existsSync(outputDir)) mkdirSync(outputDir, { recursive: true })
  let server
  let baseUrl = process.env.SHOWCASE_VERIFY_URL
  if (!baseUrl) {
    server = await createServer({
      root,
      logLevel: 'error',
      server: { host: '127.0.0.1', port: 5199 },
    })
    await server.listen()
    const address = server.httpServer?.address()
    const port = typeof address === 'object' && address ? address.port : 5199
    baseUrl = `http://127.0.0.1:${port}/showcase.html`
  }
  const browser = await chromium.launch({ headless: true })
  try {
    await verifyDesktop(browser, baseUrl, outputDir)
    await verifyUrlParams(browser, baseUrl, outputDir)
    await verifyMobileViewport(browser, baseUrl, outputDir)
    await verifyReducedMotion(browser, baseUrl)
  } finally {
    await browser.close()
    if (server) await server.close()
  }
  results.consoleMessages = [...new Set(results.consoleMessages)]
  check(
    '无控制台 warning/error',
    results.consoleMessages.length === 0,
    results.consoleMessages.join(' | '),
  )
  check('无页面异常', results.pageErrors.length === 0, results.pageErrors.join(' | '))
  check('无 API 请求', results.apiRequests.length === 0, results.apiRequests.join(' | '))
  results.assertions = {
    total: results.checks.length,
    passed: results.checks.filter((entry) => entry.passed).length,
    failed: results.checks.filter((entry) => !entry.passed).map((entry) => entry.name),
  }
  if (outputDir) {
    writeFileSync(join(outputDir, 'evidence.json'), `${JSON.stringify(results, null, 2)}\n`)
  }
  console.log(
    JSON.stringify(
      {
        ok: failures.length === 0,
        assertions: results.assertions,
        computedProbes: results.computedProbes,
        events: results.events,
        reducedMotion: results.reducedMotion,
        responsive: results.responsive,
        storage: results.storage,
        screenshots: results.screenshots,
      },
      null,
      2,
    ),
  )
  if (failures.length > 0) {
    console.error(`[showcase-verify] 失败 ${failures.length} 项：${failures.join('；')}`)
    process.exitCode = 1
  }
}

await main()
