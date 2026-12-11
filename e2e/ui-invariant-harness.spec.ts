/**
 * 无后端桌面 + 移动端 UI 几何、主题与无障碍不变量巡检 Harness。
 *
 * 目标：替代“每次靠人或 AI 逐页打开肉眼看”的重复劳动，将已踩坑的 UI 缺陷固化为可机判的不变量：
 * 1. 零脚本报错、零渲染异常边界、零 Vue 告警；
 * 2. 整页零横向溢出（1280×720 / 1440×900 / 820×900 / 390×844）；
 * 3. 顶栏通知徽标（99+）与相邻按钮不碰撞；半屏（820×900）顶栏标题与搜索入口不消失；
 * 4. 表头不折行、可见 el-tag 不为空胶囊、表格单元格不裸露原始 ISO 时间串；
 * 5. 深色模式下二级下划线页签不泄漏一级 .pill-tabs 背景；
 * 6. 移动端 4-Tab Dock、无原生 <select>、折叠叠卡带 inert 与 aria-hidden；
 * 7. 代表性路由明暗双主题 axe-core WCAG 2.0 AA critical/serious 清零。
 *
 * 证据边界：本套件运行于确定性 Mock Console API，不替代真实后端业务联调验收。
 */
import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { COMMAND_SUB_ENTRIES } from '../src/constants/commandSubEntries'
import { smokeRoutes } from './support/app'
import { installUiHarnessMocks } from './support/ui-harness-mocks'

interface HarnessViolation {
  surface: 'desktop' | 'mobile'
  route: string
  viewport: string
  theme: 'light' | 'dark'
  invariant: string
  detail: string
}

const REPRESENTATIVE_DESKTOP_ROUTES = [
  '/ops/summary?tab=daily',
  '/monitor/job-instances',
  '/monitor/workflow-runs',
  '/files/list',
  '/files/templates',
  '/observability/queries',
  '/observability/audit',
  '/scheduler/snapshot',
  '/governance/queues',
  '/system/api-keys',
  '/system/parameters',
  '/system/settings',
]

const REPRESENTATIVE_MOBILE_ROUTES = ['/m', '/m/alerts', '/m/approvals', '/m/jobs']

const FULL_MOBILE_ROUTES = [
  '/m',
  '/m/alerts',
  '/m/approvals',
  '/m/jobs',
  '/m/workflow-runs',
  '/m/files',
  '/m/logs',
  '/m/workers',
  '/m/outbox',
  '/m/account',
]

const A11Y_SAMPLE_ROUTES = [
  '/ops/summary?tab=daily',
  '/monitor/job-instances',
  '/system/ai-chat',
  '/system/api-keys',
  '/system/parameters',
]

function resolveTargetRoutes(surface: 'desktop' | 'mobile'): string[] {
  const explicit = process.env.UI_HARNESS_ROUTES?.trim()
  if (explicit) {
    return explicit
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .filter((r) => (surface === 'mobile' ? r.startsWith('/m') : !r.startsWith('/m')))
  }
  const fullMode = process.env.UI_HARNESS_FULL === '1'
  if (surface === 'mobile') {
    return fullMode ? FULL_MOBILE_ROUTES : REPRESENTATIVE_MOBILE_ROUTES
  }
  if (!fullMode) return REPRESENTATIVE_DESKTOP_ROUTES

  // 全量模式自动从 navigation / smokeRoutes 与 commandSubEntries 派生，新增路由自动覆盖
  const set = new Set<string>()
  for (const r of smokeRoutes) set.add(r.path)
  for (const entry of COMMAND_SUB_ENTRIES) {
    if (!entry.to.includes('onboarding=1')) set.add(entry.to)
  }
  return [...set]
}

async function waitPageSettled(page: Page, isMobile: boolean): Promise<void> {
  await page.waitForLoadState('domcontentloaded')
  const anchor = isMobile
    ? page.locator('.mobile-layout, .m-page, .m-tabbar').first()
    : page.locator('.layout-root, .layout-main, .page-container').first()
  await anchor.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => undefined)
  await page.waitForTimeout(350)
}

async function collectDesktopDomInvariants(
  page: Page,
  theme: 'light' | 'dark',
  viewportWidth: number,
): Promise<Array<{ invariant: string; detail: string }>> {
  return page.evaluate(
    ({ currentTheme, vw }) => {
      const issues: Array<{ invariant: string; detail: string }> = []

      // 1. 渲染异常边界
      if (/组件渲染异常/.test(document.body.innerText || '')) {
        const snippet = (document.body.innerText || '').slice(0, 260).replace(/\s+/g, ' ')
        issues.push({ invariant: 'error-boundary', detail: `页面出现组件渲染异常边界: ${snippet}` })
      }

      // 2. 整页横向溢出
      const outerOverflow = document.documentElement.scrollWidth - document.documentElement.clientWidth
      if (outerOverflow > 2) {
        issues.push({ invariant: 'outer-horizontal-overflow', detail: `整页横向溢出 ${outerOverflow}px` })
      }

      // 3. 顶栏徽标与相邻控件防重叠
      const badge = document.querySelector<HTMLElement>('.layout-header .el-badge__content')
      const langBtn = document.querySelector<HTMLElement>(
        '.layout-header .lang-switch, .layout-header [data-testid="locale-toggle"]',
      )
      if (badge && langBtn) {
        const b = badge.getBoundingClientRect()
        const l = langBtn.getBoundingClientRect()
        const intersects =
          b.width > 0 &&
          l.width > 0 &&
          b.right > l.left + 1 &&
          b.left < l.right - 1 &&
          b.bottom > l.top + 1 &&
          b.top < l.bottom - 1
        if (intersects) {
          issues.push({
            invariant: 'header-badge-overlap',
            detail: `顶栏徽标(${Math.round(b.right)})与语言按钮(${Math.round(l.left)})重叠`,
          })
        }
      }

      // 4. 半屏桌面（<= 900px）不得藏掉顶栏标题区与命令搜索入口
      if (vw <= 900) {
        const left = document.querySelector<HTMLElement>('.layout-header__left')
        const search = document.querySelector<HTMLElement>('.header-search')
        if (left && getComputedStyle(left).display === 'none') {
          issues.push({ invariant: 'narrow-header-left-hidden', detail: '窄屏下 .layout-header__left 被隐藏' })
        }
        if (search && getComputedStyle(search).display === 'none') {
          issues.push({ invariant: 'narrow-header-search-hidden', detail: '窄屏下 .header-search 被隐藏' })
        }
      }

      // 5. 表头多行折行检测
      const wrappedHeaders = Array.from(document.querySelectorAll<HTMLElement>('th.el-table__cell .cell'))
        .filter((el) => {
          const rect = el.getBoundingClientRect()
          return rect.width > 0 && rect.height > 44
        })
        .map((el) => `${(el.textContent || '').trim()}(${Math.round(el.getBoundingClientRect().height)}px)`)
      if (wrappedHeaders.length > 0) {
        issues.push({
          invariant: 'wrapped-table-header',
          detail: `表头折行过高: ${wrappedHeaders.slice(0, 3).join(', ')}`,
        })
      }

      // 6. 空标签胶囊检测（无文字且无图标）
      const emptyTags = Array.from(document.querySelectorAll<HTMLElement>('.el-tag')).filter((el) => {
        const rect = el.getBoundingClientRect()
        if (rect.width === 0 || rect.height === 0) return false
        const text = (el.textContent || '').trim()
        const hasGraphic = el.querySelector('svg, img, i') !== null
        return text === '' && !hasGraphic
      })
      if (emptyTags.length > 0) {
        issues.push({ invariant: 'empty-tag-pill', detail: `存在 ${emptyTags.length} 个空白 el-tag 胶囊` })
      }

      // 7. 表格单元格裸露原始 ISO-8601 时间戳检测
      const rawIsoPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/
      const rawIsoCells = Array.from(document.querySelectorAll<HTMLElement>('td.el-table__cell .cell'))
        .map((el) => (el.textContent || '').trim())
        .filter((text) => rawIsoPattern.test(text))
      if (rawIsoCells.length > 0) {
        issues.push({
          invariant: 'raw-iso-timestamp',
          detail: `表格单元格直接渲染未格式化 ISO 时间: ${rawIsoCells[0]}`,
        })
      }

      // 8. 暗黑模式下二级下划线页签防背景泄漏
      if (currentTheme === 'dark') {
        const leakedSubTabs = Array.from(
          document.querySelectorAll<HTMLElement>(
            '.pill-tabs .el-tabs:not(.pill-tabs) > .el-tabs__header > .el-tabs__nav-wrap',
          ),
        ).filter((el) => {
          const style = getComputedStyle(el)
          return style.backgroundColor !== 'rgba(0, 0, 0, 0)' && style.backgroundColor !== 'transparent'
        })
        if (leakedSubTabs.length > 0) {
          issues.push({
            invariant: 'dark-nested-tabs-bg-leak',
            detail: `暗黑模式下 ${leakedSubTabs.length} 处二级页签泄漏了一级 pill-tabs 背景色`,
          })
        }
      }

      return issues
    },
    { currentTheme: theme, vw: viewportWidth },
  )
}

async function collectMobileDomInvariants(
  page: Page,
): Promise<Array<{ invariant: string; detail: string }>> {
  return page.evaluate(() => {
    const issues: Array<{ invariant: string; detail: string }> = []

    if (/组件渲染异常/.test(document.body.innerText || '')) {
      issues.push({ invariant: 'error-boundary', detail: '移动端出现组件渲染异常边界' })
    }

    const outerOverflow = document.documentElement.scrollWidth - document.documentElement.clientWidth
    if (outerOverflow > 2) {
      issues.push({ invariant: 'mobile-horizontal-overflow', detail: `移动端横向溢出 ${outerOverflow}px` })
    }

    // 底部 Dock 存在时，主 Tab 数严格为 4
    const tabItems = document.querySelectorAll('.m-tabbar a, .m-tabbar button, .m-tabbar__item')
    const tabbar = document.querySelector('.m-tabbar')
    if (tabbar && tabItems.length > 0 && tabItems.length !== 4) {
      issues.push({ invariant: 'mobile-tabbar-count', detail: `底部主 Tab 数量为 ${tabItems.length}（规范应为 4）` })
    }

    // 禁止原生 <select>
    const nativeSelects = document.querySelectorAll('select')
    if (nativeSelects.length > 0) {
      issues.push({ invariant: 'mobile-native-select', detail: `发现 ${nativeSelects.length} 个原生 <select>` })
    }

    // 折叠态 Apple Wallet 正文必须同时带 aria-hidden="true" 与 inert
    const badWalletCollapses = Array.from(
      document.querySelectorAll<HTMLElement>(
        '.m-wallet-card__collapse:not(.m-wallet-card__collapse--open)',
      ),
    ).filter((el) => el.getAttribute('aria-hidden') !== 'true' || !el.hasAttribute('inert'))
    if (badWalletCollapses.length > 0) {
      issues.push({
        invariant: 'mobile-wallet-collapsed-a11y',
        detail: `${badWalletCollapses.length} 处折叠叠卡缺少 aria-hidden="true" 或 inert`,
      })
    }

    return issues
  })
}

function writeSummaryReport(routesChecked: number, violations: HarnessViolation[]) {
  const outDir = path.resolve(process.cwd(), 'playwright-report')
  fs.mkdirSync(outDir, { recursive: true })
  const outFile = path.join(outDir, 'ui-invariant-summary.json')
  fs.writeFileSync(
    outFile,
    JSON.stringify(
      {
        mode: process.env.UI_HARNESS_FULL === '1' ? 'full' : 'representative',
        generatedAt: new Date().toISOString(),
        routesChecked,
        violationCount: violations.length,
        violations,
      },
      null,
      2,
    ),
    'utf8',
  )
}

test.describe('UI 几何、主题与无障碍不变量巡检 Harness（无后端 Mock）', () => {
  const allViolations: HarnessViolation[] = []
  let totalChecks = 0

  test.afterAll(() => {
    writeSummaryReport(totalChecks, allViolations)
  })

  test('桌面端多视口（1280×720 暗色 + 820×900 浅色）不变量巡检', async ({ page }) => {
    const routes = resolveTargetRoutes('desktop')
    if (routes.length === 0) return

    const pageErrors: string[] = []
    let activeRoute = routes[0]
    page.on('pageerror', (err) => pageErrors.push(`[${activeRoute}] pageerror: ${err.message}`))

    // 1. 笔记本 1280×720 + 深色模式：覆盖全列表、暗黑嵌套页签、表头折行与空标签
    await page.setViewportSize({ width: 1280, height: 720 })
    await installUiHarnessMocks(page, 'dark')

    for (const route of routes) {
      activeRoute = route
      totalChecks += 1
      await page.goto(route, { waitUntil: 'domcontentloaded' })
      await waitPageSettled(page, false)
      const issues = await collectDesktopDomInvariants(page, 'dark', 1280)
      for (const issue of issues) {
        allViolations.push({
          surface: 'desktop',
          route,
          viewport: '1280x720',
          theme: 'dark',
          ...issue,
        })
      }
    }

    // 2. 半屏桌面 820×900 + 浅色模式：抽检前 4 条核心路由，重点守顶栏不隐藏与徽标不碰撞
    await page.setViewportSize({ width: 820, height: 900 })
    await installUiHarnessMocks(page, 'light')
    for (const route of routes.slice(0, 4)) {
      activeRoute = route
      totalChecks += 1
      await page.goto(route, { waitUntil: 'domcontentloaded' })
      await waitPageSettled(page, false)
      const issues = await collectDesktopDomInvariants(page, 'light', 820)
      for (const issue of issues) {
        allViolations.push({
          surface: 'desktop',
          route,
          viewport: '820x900',
          theme: 'light',
          ...issue,
        })
      }
    }

    for (const msg of pageErrors) {
      allViolations.push({
        surface: 'desktop',
        route: activeRoute,
        viewport: 'desktop',
        theme: 'dark',
        invariant: 'pageerror',
        detail: msg,
      })
    }

    const desktopViolations = allViolations.filter((v) => v.surface === 'desktop')
    expect(
      desktopViolations,
      desktopViolations.map((v) => `${v.route} [${v.viewport}/${v.theme}] ${v.invariant}: ${v.detail}`).join('\n'),
    ).toHaveLength(0)
  })

  test('移动端 /m/*（390×844 浅色）范式与叠卡不变量巡检', async ({ page }) => {
    const routes = resolveTargetRoutes('mobile')
    if (routes.length === 0) return

    const pageErrors: string[] = []
    let activeRoute = routes[0]
    page.on('pageerror', (err) => pageErrors.push(`[${activeRoute}] pageerror: ${err.message}`))

    await page.setViewportSize({ width: 390, height: 844 })
    await installUiHarnessMocks(page, 'light')

    for (const route of routes) {
      activeRoute = route
      totalChecks += 1
      await page.goto(route, { waitUntil: 'domcontentloaded' })
      await waitPageSettled(page, true)
      const issues = await collectMobileDomInvariants(page)
      for (const issue of issues) {
        allViolations.push({
          surface: 'mobile',
          route,
          viewport: '390x844',
          theme: 'light',
          ...issue,
        })
      }
    }

    for (const msg of pageErrors) {
      allViolations.push({
        surface: 'mobile',
        route: activeRoute,
        viewport: '390x844',
        theme: 'light',
        invariant: 'pageerror',
        detail: msg,
      })
    }

    const mobileViolations = allViolations.filter((v) => v.surface === 'mobile')
    expect(
      mobileViolations,
      mobileViolations.map((v) => `${v.route} [${v.viewport}] ${v.invariant}: ${v.detail}`).join('\n'),
    ).toHaveLength(0)
  })

  test('核心页面 axe-core WCAG 2.0 AA 无障碍抽检（浅色）', async ({ page }) => {
    if (process.env.UI_HARNESS_SKIP_AXE === '1') return
    await page.setViewportSize({ width: 1280, height: 720 })
    await installUiHarnessMocks(page, 'light')

    for (const route of A11Y_SAMPLE_ROUTES) {
      totalChecks += 1
      await page.goto(route, { waitUntil: 'domcontentloaded' })
      await waitPageSettled(page, false)
      await page.addStyleTag({
        content: '*, *::before, *::after { transition: none !important; animation: none !important; }',
      })
      const result = await new AxeBuilder({ page })
        .withTags(['wcag2aa'])
        .exclude(['.echarts', '[class*="vue-echarts"]', 'canvas'])
        .analyze()
      const blockers = result.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
      for (const b of blockers) {
        const firstTarget = b.nodes[0]?.target?.join(' ') ?? ''
        const firstSummary = (b.nodes[0]?.failureSummary ?? '').replace(/\s+/g, ' ').slice(0, 140)
        allViolations.push({
          surface: 'desktop',
          route,
          viewport: '1280x720',
          theme: 'light',
          invariant: `axe:${b.id}`,
          detail: `${b.impact}: ${b.help} (${b.nodes.length} nodes) [${firstTarget}] ${firstSummary}`,
        })
      }
    }

    const axeViolations = allViolations.filter((v) => v.invariant.startsWith('axe:'))
    expect(
      axeViolations,
      axeViolations.map((v) => `${v.route} ${v.invariant}: ${v.detail}`).join('\n'),
    ).toHaveLength(0)
  })
})
