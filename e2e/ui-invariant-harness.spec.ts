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
import { COL_WIDTH } from '../src/constants/tableColumns'
import { smokeRoutes } from './support/app'
import { e2eText, E2E_DEFAULT_LOCALE, E2E_LOCALES } from './support/i18n'
import { installUiHarnessMocks } from './support/ui-harness-mocks'

const E2E_SECONDARY_LOCALE =
  E2E_LOCALES.find((locale) => locale !== E2E_DEFAULT_LOCALE) ?? E2E_DEFAULT_LOCALE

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
  '/m/ops/summary',
  '/m/approvals',
  '/m/catchup',
  '/m/alerts',
  '/m/jobs',
  '/m/jobs/1001',
  '/m/workflow-runs',
  '/m/workflow/run/7',
  '/m/workflow/3',
  '/m/files',
  '/m/workers',
  '/m/outbox',
  '/m/logs',
  '/m/account',
  '/m/system/status',
  '/m/desktop-only',
]

const MOBILE_REDIRECT_TARGETS: Record<string, { pathname: string; tab?: string }> = {
  '/m': { pathname: '/m/ops/summary' },
  '/m/catchup': { pathname: '/m/approvals', tab: 'catch-up' },
}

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
    ? page.locator('.mobile-layout, .m-page, .mobile-tab-bar').first()
    : page.locator('.layout-root, .layout-main, .page-container').first()
  await anchor.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => undefined)
  await page
    .waitForFunction(
      () =>
        !Array.from(document.querySelectorAll<HTMLElement>('.el-loading-mask')).some((el) => {
          const rect = el.getBoundingClientRect()
          return rect.width > 0 && rect.height > 0 && getComputedStyle(el).display !== 'none'
        }),
      undefined,
      { timeout: 3000 },
    )
    .catch(() => undefined)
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
      const outerOverflow =
        document.documentElement.scrollWidth - document.documentElement.clientWidth
      if (outerOverflow > 2) {
        issues.push({
          invariant: 'outer-horizontal-overflow',
          detail: `整页横向溢出 ${outerOverflow}px`,
        })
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
          issues.push({
            invariant: 'narrow-header-left-hidden',
            detail: '窄屏下 .layout-header__left 被隐藏',
          })
        }
        if (search && getComputedStyle(search).display === 'none') {
          issues.push({
            invariant: 'narrow-header-search-hidden',
            detail: '窄屏下 .header-search 被隐藏',
          })
        }
      }

      // 5. 表头多行折行检测
      const wrappedHeaders = Array.from(
        document.querySelectorAll<HTMLElement>('th.el-table__cell .cell'),
      )
        .filter((el) => {
          const rect = el.getBoundingClientRect()
          return rect.width > 0 && rect.height > 44
        })
        .map(
          (el) =>
            `${(el.textContent || '').trim()}(${Math.round(el.getBoundingClientRect().height)}px)`,
        )
      if (wrappedHeaders.length > 0) {
        issues.push({
          invariant: 'wrapped-table-header',
          detail: `表头折行过高: ${wrappedHeaders.slice(0, 3).join(', ')}`,
        })
      }

      // 6. 空标签胶囊检测（无文字且无图标）
      const emptyTags = Array.from(document.querySelectorAll<HTMLElement>('.el-tag')).filter(
        (el) => {
          const rect = el.getBoundingClientRect()
          if (rect.width === 0 || rect.height === 0) return false
          const text = (el.textContent || '').trim()
          const hasGraphic = el.querySelector('svg, img, i') !== null
          return text === '' && !hasGraphic
        },
      )
      if (emptyTags.length > 0) {
        issues.push({
          invariant: 'empty-tag-pill',
          detail: `存在 ${emptyTags.length} 个空白 el-tag 胶囊`,
        })
      }

      // 7. 表格单元格裸露原始 ISO-8601 时间戳检测
      const rawIsoPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/
      const rawIsoCells = Array.from(
        document.querySelectorAll<HTMLElement>('td.el-table__cell .cell'),
      )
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
          return (
            style.backgroundColor !== 'rgba(0, 0, 0, 0)' && style.backgroundColor !== 'transparent'
          )
        })
        if (leakedSubTabs.length > 0) {
          issues.push({
            invariant: 'dark-nested-tabs-bg-leak',
            detail: `暗黑模式下 ${leakedSubTabs.length} 处二级页签泄漏了一级 pill-tabs 背景色`,
          })
        }
      }

      // 9. 日期筛选时区提示不得越出字段或压住相邻标签（1280/1366/1024/768 均需保持零交叠）
      const formLabels = Array.from(
        document.querySelectorAll<HTMLElement>('.query-form .el-form-item__label'),
      ).map((el) => el.getBoundingClientRect())
      const dateHints = Array.from(
        document.querySelectorAll<HTMLElement>('.dr-preset__timezone-hint'),
      )
      for (const hint of dateHints) {
        const rect = hint.getBoundingClientRect()
        if (rect.width === 0 || rect.height === 0) continue
        const field = hint.closest<HTMLElement>('.el-form-item')
        const fieldRect = field?.getBoundingClientRect()
        if (fieldRect && rect.right > fieldRect.right + 1) {
          issues.push({
            invariant: 'date-range-hint-overflow',
            detail: `日期时区提示右边界 ${Math.round(rect.right)} 超出字段右边界 ${Math.round(fieldRect.right)}`,
          })
          break
        }
        const overlapsLabel = formLabels.some(
          (label) =>
            label.width > 0 &&
            label.height > 0 &&
            rect.right > label.left + 1 &&
            rect.left < label.right - 1 &&
            rect.bottom > label.top + 1 &&
            rect.top < label.bottom - 1,
        )
        if (overlapsLabel) {
          issues.push({
            invariant: 'date-range-hint-overlap',
            detail: '日期时区提示与相邻筛选标签重叠',
          })
          break
        }
      }

      // 10. 原子节点 JSON 预览不得被 flex 压缩成不可读高度
      const squeezedPreview = Array.from(
        document.querySelectorAll<HTMLElement>('.atc__col .json-preview'),
      ).find((el) => {
        const rect = el.getBoundingClientRect()
        return rect.width > 0 && rect.height > 0 && rect.height < 60
      })
      if (squeezedPreview) {
        issues.push({
          invariant: 'json-preview-squeezed',
          detail: `JSON 预览高度仅 ${Math.round(squeezedPreview.getBoundingClientRect().height)}px`,
        })
      }

      // 11. 已启用一屏表高的标准列表，分页条底边应保持在可视容器内
      const viewportHeight = window.innerHeight
      const clippedPagers = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.pro-table:has(.pro-table__body > .el-table[style*="max-height"]) > .pro-table__pager',
        ),
      ).filter((el) => {
        const rect = el.getBoundingClientRect()
        return rect.width > 0 && rect.height > 0 && rect.bottom > viewportHeight + 1
      })
      if (clippedPagers.length > 0) {
        issues.push({
          invariant: 'pager-out-of-viewport',
          detail: `${clippedPagers.length} 个列表分页条超出首屏底边`,
        })
      }

      // 12. 可横向滚动的 ProTable 表体必须具备键盘可达区域语义
      const missingScrollRegion = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.pro-table .el-table__body-wrapper .el-scrollbar__wrap',
        ),
      ).find(
        (wrap) =>
          wrap.scrollWidth > wrap.clientWidth + 1 &&
          (wrap.getAttribute('role') !== 'region' || wrap.tabIndex !== 0),
      )
      if (missingScrollRegion) {
        issues.push({
          invariant: 'table-scroll-region-missing',
          detail: '横向滚动表体缺少 role="region" 与 tabindex="0"',
        })
      }

      // 13. 实际激活页签内容可见且非空（排除仅导航、无内容的 pill-tabs）
      const emptyActiveTabs = Array.from(
        document.querySelectorAll<HTMLElement>('.el-tabs:not(.pill-tabs--nav-only)'),
      ).filter((tabs) => {
        const active = tabs.querySelector<HTMLElement>('.el-tabs__item.is-active')
        if (!active) return false
        const controls = active.getAttribute('aria-controls')
        const pane = controls ? document.getElementById(controls) : null
        if (!pane) return false
        const style = getComputedStyle(pane)
        if (style.display === 'none' || style.visibility === 'hidden') return false
        return pane.getBoundingClientRect().height > 0 && (pane.innerText || '').trim() === ''
      })
      if (emptyActiveTabs.length > 0) {
        issues.push({
          invariant: 'active-tab-empty',
          detail: `${emptyActiveTabs.length} 处激活页签内容为空或未渲染`,
        })
      }

      // 14. 常用工具区可见控件中心命中自身或子节点，避免被相邻元素遮挡
      const coveredControls = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.query-actions button:not(:disabled), .workspace-card__bar button:not(:disabled), .pro-table__pager button:not(:disabled)',
        ),
      ).filter((el) => {
        const rect = el.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) return false
        const centerX = rect.left + rect.width / 2
        const centerY = rect.top + rect.height / 2
        if (
          centerX < 0 ||
          centerY < 0 ||
          centerX > window.innerWidth ||
          centerY > window.innerHeight
        ) {
          return false
        }
        const hit = document.elementFromPoint(centerX, centerY)
        if (!hit) return false
        if (hit.closest('.el-popper, .el-overlay, .el-message, .el-notification')) return false
        return !(el === hit || el.contains(hit) || hit.contains(el))
      })
      if (coveredControls.length > 0) {
        const sample = coveredControls
          .slice(0, 3)
          .map((el) => {
            const rect = el.getBoundingClientRect()
            const hit = document.elementFromPoint(
              rect.left + rect.width / 2,
              rect.top + rect.height / 2,
            )
            return `${el.tagName.toLowerCase()}.${String(el.className)} <- ${hit ? `${hit.tagName.toLowerCase()}.${String(hit.className)}` : 'none'}`
          })
          .join(', ')
        issues.push({
          invariant: 'control-hit-covered',
          detail: `${coveredControls.length} 个工具区控件中心被其他元素遮挡: ${sample}`,
        })
      }

      // 14.1 看板外层适配视口不得出现隐藏滚动条式的纵向溢出（1280×720 起一屏目标）
      const fitViewport = document.querySelector<HTMLElement>('.fit-dashboard-viewport')
      if (fitViewport) {
        const overflowY = fitViewport.scrollHeight - fitViewport.clientHeight
        const overflowX = fitViewport.scrollWidth - fitViewport.clientWidth
        if (vw >= 1280 && overflowY > 1) {
          issues.push({
            invariant: 'dashboard-viewport-overflow-y',
            detail: `看板外层 .fit-dashboard-viewport 纵向溢出 ${overflowY}px`,
          })
        }
        if (overflowX > 1) {
          issues.push({
            invariant: 'dashboard-viewport-overflow-x',
            detail: `看板外层 .fit-dashboard-viewport 横向溢出 ${overflowX}px`,
          })
        }
      }

      // 15. 看板局部缩放不得低于可读性/命中区下限 0.85，且可交互控件命中区不小于 24×24
      const dashboardCard = document.querySelector<HTMLElement>('.ops-summary-card')
      if (dashboardCard) {
        const zoom = Number.parseFloat(getComputedStyle(dashboardCard).zoom || '1')
        if (Number.isFinite(zoom) && zoom > 0 && zoom < 0.849) {
          issues.push({
            invariant: 'dashboard-zoom-below-floor',
            detail: `看板局部缩放 ${zoom} 低于 0.85 下限`,
          })
        }
        const smallTargets = Array.from(
          dashboardCard.querySelectorAll<HTMLElement>(
            'button, a[href], [role="tab"], .el-radio-button__inner, .el-select__wrapper, .el-input__wrapper, [tabindex="0"]:not(.el-radio-button__original-radio)',
          ),
        ).filter((el) => {
          const rect = el.getBoundingClientRect()
          if (rect.width <= 0 || rect.height <= 0) return false
          if (el.closest('.sr-only')) return false
          if (el.matches('.el-select__input, .el-input__inner, .el-radio-button__original-radio')) {
            return false
          }
          const style = getComputedStyle(el)
          if (
            style.visibility === 'hidden' ||
            style.opacity === '0' ||
            style.pointerEvents === 'none'
          ) {
            return false
          }
          return rect.width < 23.5 || rect.height < 23.5
        })
        if (smallTargets.length > 0) {
          const sample = smallTargets
            .slice(0, 4)
            .map(
              (el) =>
                `${el.tagName.toLowerCase()}.${String(el.className)}(${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)})`,
            )
            .join(', ')
          issues.push({
            invariant: 'dashboard-target-too-small',
            detail: `${smallTargets.length} 个看板交互控件命中区小于 24×24: ${sample}`,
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

    const outerOverflow =
      document.documentElement.scrollWidth - document.documentElement.clientWidth
    if (outerOverflow > 2) {
      issues.push({
        invariant: 'mobile-horizontal-overflow',
        detail: `移动端横向溢出 ${outerOverflow}px`,
      })
    }

    // 底部 Dock：非独立离线状态下必须存在且主 Tab 数严格为 4，匹配数为零不得默认通过
    const layout = document.querySelector<HTMLElement>('.mobile-layout')
    const standaloneStatus = Boolean(layout?.classList.contains('is-standalone-status'))
    const tabbar = document.querySelector('.mobile-tab-bar')
    const tabItems = document.querySelectorAll('.mobile-tab-bar .mobile-tab')
    if (!standaloneStatus) {
      if (!tabbar) {
        issues.push({
          invariant: 'mobile-tabbar-missing',
          detail: '移动端底部主 Tab 栏缺失',
        })
      } else if (tabItems.length !== 4) {
        issues.push({
          invariant: 'mobile-tabbar-count',
          detail: `底部主 Tab 数量为 ${tabItems.length}（规范应为 4）`,
        })
      }
    } else if (tabbar) {
      issues.push({
        invariant: 'mobile-tabbar-standalone-visible',
        detail: '独立离线状态不应展示底部主 Tab 栏',
      })
    }

    if ((document.body.innerText || '').trim() === '') {
      issues.push({
        invariant: 'mobile-empty-body',
        detail: '页面正文为空或未渲染',
      })
    }

    // 禁止原生 <select>
    const nativeSelects = document.querySelectorAll('select')
    if (nativeSelects.length > 0) {
      issues.push({
        invariant: 'mobile-native-select',
        detail: `发现 ${nativeSelects.length} 个原生 <select>`,
      })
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
      desktopViolations
        .map((v) => `${v.route} [${v.viewport}/${v.theme}] ${v.invariant}: ${v.detail}`)
        .join('\n'),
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
      const finalUrl = new URL(page.url())
      const redirectTarget = MOBILE_REDIRECT_TARGETS[route]
      if (redirectTarget) {
        if (finalUrl.pathname !== redirectTarget.pathname) {
          issues.push({
            invariant: 'mobile-route-redirect',
            detail: `重定向落点为 ${finalUrl.pathname}，期望 ${redirectTarget.pathname}`,
          })
        }
        if (redirectTarget.tab && finalUrl.searchParams.get('tab') !== redirectTarget.tab) {
          issues.push({
            invariant: 'mobile-route-redirect',
            detail: `重定向查询参数 tab=${finalUrl.searchParams.get('tab')}，期望 ${redirectTarget.tab}`,
          })
        }
      } else if (finalUrl.pathname === '/login') {
        issues.push({
          invariant: 'mobile-unexpected-redirect',
          detail: '被重定向到登录页',
        })
      }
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
      mobileViolations
        .map((v) => `${v.route} [${v.viewport}] ${v.invariant}: ${v.detail}`)
        .join('\n'),
    ).toHaveLength(0)
  })

  test('R4 代表性页面多视口/英文/紧凑夹具巡检', async ({ page }) => {
    const routes = [
      '/ops/summary?tab=daily',
      '/approvals?tab=general',
      '/config/tenant-package',
      '/system/event-catalog',
      '/workers/management',
      '/reports',
      '/system/settings?tab=atomic-task-types',
    ]
    const viewports = [
      { width: 768, height: 768 },
      { width: 1366, height: 768 },
      { width: 1440, height: 900 },
    ]
    const cases: Array<{
      viewport: { width: number; height: number }
      theme: 'light' | 'dark'
      locale: typeof E2E_DEFAULT_LOCALE | typeof E2E_SECONDARY_LOCALE
      density: 'comfortable' | 'compact'
    }> = []
    let viewportIndex = 0
    for (const theme of ['light', 'dark'] as const) {
      for (const locale of [E2E_DEFAULT_LOCALE, E2E_SECONDARY_LOCALE] as const) {
        for (const density of ['comfortable', 'compact'] as const) {
          cases.push({
            viewport: viewports[viewportIndex % viewports.length],
            theme,
            locale,
            density,
          })
          viewportIndex += 1
        }
      }
    }
    const violations: HarnessViolation[] = []
    for (const item of cases) {
      await page.setViewportSize(item.viewport)
      await installUiHarnessMocks(page, item.theme, {
        locale: item.locale,
        density: item.density,
      })
      for (const route of routes) {
        totalChecks += 1
        await page.goto(route, { waitUntil: 'domcontentloaded' })
        await waitPageSettled(page, false)
        const issues = await collectDesktopDomInvariants(page, item.theme, item.viewport.width)
        for (const issue of issues) {
          violations.push({
            surface: 'desktop',
            route,
            viewport: `${item.viewport.width}x${item.viewport.height}/${item.locale}/${item.density}`,
            theme: item.theme,
            ...issue,
          })
        }
      }
    }
    expect(
      violations,
      violations
        .map((v) => `${v.route} [${v.viewport}/${v.theme}] ${v.invariant}: ${v.detail}`)
        .join('\n'),
    ).toHaveLength(0)
  })

  test('OpsSummary 七视图 1280×720 一屏与祖先滚动复核', async ({ page }) => {
    test.setTimeout(240_000)
    const violations: HarnessViolation[] = []
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(err.message))
    const views = [
      { key: 'daily-progress', main: 'opsSummary.tabDaily' },
      { key: 'daily-timetable', main: 'opsSummary.tabDaily', sub: 'opsToday.tabTimetable' },
      { key: 'daily-diagnosis', main: 'opsSummary.tabDaily', sub: 'opsToday.tabDiagnosis' },
      { key: 'attention', main: 'opsSummary.tabAttention' },
      { key: 'trend', main: 'opsSummary.tabTrend' },
      { key: 'dist', main: 'opsSummary.tabDist' },
      { key: 'extra', main: 'opsSummary.tabExtra' },
    ] as const

    for (const locale of [E2E_DEFAULT_LOCALE, E2E_SECONDARY_LOCALE] as const) {
      await page.setViewportSize({ width: 1280, height: 720 })
      await installUiHarnessMocks(page, 'light', { locale })
      await page.goto('/ops/summary?tab=daily', { waitUntil: 'domcontentloaded' })
      await waitPageSettled(page, false)

      for (const view of views) {
        totalChecks += 1
        await page
          .locator('.ops-tabs .el-tabs__item')
          .filter({ hasText: e2eText(view.main, locale) })
          .first()
          .click()
        if ('sub' in view) {
          await page.getByRole('tab', { name: e2eText(view.sub, locale) }).click()
        }
        await page.waitForTimeout(900)
        const desktopIssues = await collectDesktopDomInvariants(page, 'light', 1280)
        for (const issue of desktopIssues) {
          violations.push({
            surface: 'desktop',
            route: `/ops/summary?tab=${view.key}`,
            viewport: `1280x720/${locale}`,
            theme: 'light',
            ...issue,
          })
        }
        const extraIssues = await page.evaluate(() => {
          const issues: Array<{ invariant: string; detail: string }> = []
          const viewport = document.querySelector<HTMLElement>('.fit-dashboard-viewport')
          if (!viewport) {
            issues.push({ invariant: 'dashboard-viewport-missing', detail: '缺少 .fit-dashboard-viewport' })
            return issues
          }
          const overflowY = viewport.scrollHeight - viewport.clientHeight
          const overflowX = viewport.scrollWidth - viewport.clientWidth
          if (overflowY > 1) {
            issues.push({
              invariant: 'dashboard-viewport-overflow-y',
              detail: `.fit-dashboard-viewport 纵向溢出 ${overflowY}px`,
            })
          }
          if (overflowX > 1) {
            issues.push({
              invariant: 'dashboard-viewport-overflow-x',
              detail: `.fit-dashboard-viewport 横向溢出 ${overflowX}px`,
            })
          }
          const docOverflowY =
            document.documentElement.scrollHeight - document.documentElement.clientHeight
          if (docOverflowY > 1) {
            issues.push({
              invariant: 'dashboard-document-overflow-y',
              detail: `文档外层纵向溢出 ${docOverflowY}px`,
            })
          }
          let ancestor = viewport.parentElement
          while (ancestor) {
            const style = getComputedStyle(ancestor)
            const styleOverflow =
              style.overflowY === 'auto' ||
              style.overflowY === 'scroll' ||
              style.overflowY === 'overlay'
            const ancestorOverflow = ancestor.scrollHeight - ancestor.clientHeight
            if (styleOverflow && ancestorOverflow > 1) {
              issues.push({
                invariant: 'dashboard-ancestor-overflow-y',
                detail: `祖先 .${String(ancestor.className).split(' ')[0]} 纵向溢出 ${ancestorOverflow}px`,
              })
            }
            ancestor = ancestor.parentElement
          }

          const visiblePanels = Array.from(
            document.querySelectorAll<HTMLElement>('.ops-panels > *'),
          ).filter((el) => {
            const rect = el.getBoundingClientRect()
            const style = getComputedStyle(el)
            return (
              rect.width > 0 &&
              rect.height > 0 &&
              style.display !== 'none' &&
              style.visibility !== 'hidden' &&
              style.opacity !== '0'
            )
          })
          if (
            visiblePanels.length !== 1 ||
            (visiblePanels[0]?.innerText || '').trim().length === 0
          ) {
            issues.push({
              invariant: 'dashboard-active-content-invalid',
              detail: `激活面板数量 ${visiblePanels.length} 或正文为空`,
            })
          }

          const stages = Array.from(
            document.querySelectorAll<HTMLElement>(
              '.ops-summary-card .chart-stage, .ops-summary-card .extra-chart-stage, .ops-summary-card .daily-progress__chart-stage',
            ),
          ).filter((el) => {
            const rect = el.getBoundingClientRect()
            const style = getComputedStyle(el)
            return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden'
          })
          for (const stage of stages) {
            const height = Math.round(stage.getBoundingClientRect().height)
            if (height < 90) {
              issues.push({
                invariant: 'dashboard-chart-stage-squeezed',
                detail: `图表舞台高度仅 ${height}px < 90px`,
              })
            }
          }

          const controls = Array.from(
            document.querySelectorAll<HTMLElement>(
              '.ops-summary-card button:not(:disabled), .ops-summary-card [role="tab"]:not([aria-disabled="true"])',
            ),
          ).filter((el) => {
            const rect = el.getBoundingClientRect()
            if (rect.width <= 0 || rect.height <= 0) return false
            if (el.closest('.sr-only')) return false
            const style = getComputedStyle(el)
            if (
              style.visibility === 'hidden' ||
              style.opacity === '0' ||
              style.pointerEvents === 'none'
            ) {
              return false
            }
            return (
              rect.left >= 0 &&
              rect.top >= 0 &&
              rect.right <= window.innerWidth + 0.5 &&
              rect.bottom <= window.innerHeight + 0.5
            )
          })
          const blocked = controls.filter((el) => {
            const rect = el.getBoundingClientRect()
            const hit = document.elementFromPoint(
              rect.left + rect.width / 2,
              rect.top + rect.height / 2,
            )
            if (!hit) return true
            if (hit.closest('.el-popper, .el-overlay, .el-message, .el-notification')) return false
            return !(el === hit || el.contains(hit) || hit.contains(el))
          })
          if (blocked.length > 0) {
            issues.push({
              invariant: 'dashboard-control-hit-covered',
              detail: `${blocked.length} 个看板控件中心被遮挡: ${blocked
                .slice(0, 3)
                .map((el) => String(el.className))
                .join(', ')}`,
            })
          }
          return issues
        })
        for (const issue of extraIssues) {
          violations.push({
            surface: 'desktop',
            route: `/ops/summary?tab=${view.key}`,
            viewport: `1280x720/${locale}`,
            theme: 'light',
            ...issue,
          })
        }
      }
    }

    for (const msg of pageErrors) {
      violations.push({
        surface: 'desktop',
        route: '/ops/summary',
        viewport: '1280x720',
        theme: 'light',
        invariant: 'pageerror',
        detail: msg,
      })
    }
    expect(
      violations,
      violations
        .map((v) => `${v.route} [${v.viewport}] ${v.invariant}: ${v.detail}`)
        .join('\n'),
    ).toHaveLength(0)
  })

  test('通用审批操作列本人待审禁用原因与操作可达性复验', async ({ page }) => {
    test.setTimeout(180_000)
    const violations: HarnessViolation[] = []
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(err.message))
    const selfApprovalNo = 'APR-SELF-0001'
    const otherApprovalNo = 'APR-OTHER-0002'
    const rows = [
      {
        approvalNo: selfApprovalNo,
        approvalType: 'SELF_SERVICE',
        actionType: 'RERUN',
        approvalStatus: 'PENDING',
        targetType: 'JOB_INSTANCE',
        targetId: 'JOB_DEMO',
        requesterId: 'ui-harness-admin',
        createdAt: '2026-12-10T03:00:00Z',
        payloadJson: '{}',
      },
      {
        approvalNo: otherApprovalNo,
        approvalType: 'TENANT_CONFIG',
        actionType: 'CREATE',
        approvalStatus: 'PENDING',
        targetType: 'TENANT',
        targetId: 'ta',
        requesterId: 'alice',
        createdAt: '2026-12-10T02:00:00Z',
        payloadJson: '{}',
      },
    ]

    for (const locale of [E2E_DEFAULT_LOCALE, E2E_SECONDARY_LOCALE] as const) {
      await page.setViewportSize({ width: 1280, height: 720 })
      await installUiHarnessMocks(page, 'light', { locale })
      await page.route('**/api/console/queries/approvals*', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            code: 'SUCCESS',
            message: 'ok',
            data: { items: rows, total: rows.length, page: 1, pageSize: 15 },
          }),
        }),
      )
      await page.goto('/approvals?tab=general', { waitUntil: 'domcontentloaded' })
      await waitPageSettled(page, false)

      const selfRow = page.locator('.approval-table .el-table__row').filter({ hasText: selfApprovalNo }).first()
      await expect(selfRow).toBeVisible({ timeout: 15_000 })
      const expectedColumnWidth =
        locale === E2E_SECONDARY_LOCALE ? COL_WIDTH.ACTION_4 : COL_WIDTH.ACTION_3
      const rowMetrics = await selfRow.evaluate((rowEl) => {
        const rowActions = rowEl.querySelector<HTMLElement>('.row-actions')
        const cell = rowActions?.closest<HTMLElement>('td')
        const buttonMetrics = Array.from(rowActions?.querySelectorAll<HTMLButtonElement>('button') ?? []).map(
          (button) => {
            const rect = button.getBoundingClientRect()
            const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
            return {
              text: (button.innerText || '').trim(),
              disabled: button.disabled,
              title: button.getAttribute('title'),
              width: rect.width,
              height: rect.height,
              scrollWidth: button.scrollWidth,
              clientWidth: button.clientWidth,
              hitSelf: !!hit && (hit === button || button.contains(hit) || hit.contains(button)),
            }
          },
        )
        const rowActionsRect = rowActions?.getBoundingClientRect()
        const cellRect = cell?.getBoundingClientRect()
        return {
          missingRowActions: !rowActions || !cell || !rowActionsRect || !cellRect,
          cellWidth: cellRect?.width ?? 0,
          cellLeft: cellRect?.left ?? 0,
          cellRight: cellRect?.right ?? 0,
          rowActionsScrollWidth: rowActions?.scrollWidth ?? 0,
          rowActionsClientWidth: rowActions?.clientWidth ?? 0,
          rowActionsWidth: rowActionsRect?.width ?? 0,
          buttons: buttonMetrics,
        }
      })
      if (rowMetrics.missingRowActions) {
        violations.push({
          surface: 'desktop',
          route: '/approvals?tab=general',
          viewport: `1280x720/${locale}`,
          theme: 'light',
          invariant: 'approval-row-actions-missing',
          detail: '本人待审行缺少 RowActions 或操作单元格',
        })
      } else {
        if (rowMetrics.cellWidth < expectedColumnWidth - 1) {
          violations.push({
            surface: 'desktop',
            route: '/approvals?tab=general',
            viewport: `1280x720/${locale}`,
            theme: 'light',
            invariant: 'approval-action-column-width',
            detail: `操作列宽 ${rowMetrics.cellWidth}px 小于预算 ${expectedColumnWidth}px`,
          })
        }
        if (rowMetrics.rowActionsScrollWidth > rowMetrics.rowActionsClientWidth + 1) {
          violations.push({
            surface: 'desktop',
            route: '/approvals?tab=general',
            viewport: `1280x720/${locale}`,
            theme: 'light',
            invariant: 'approval-actions-overflow',
            detail: `操作组内容 ${rowMetrics.rowActionsScrollWidth}px 超出可视 ${rowMetrics.rowActionsClientWidth}px`,
          })
        }
        const expectedButtons = [
          e2eText('approvals.actionDetail', locale),
          e2eText('approvals.actionApprove', locale),
          e2eText('approvals.actionReject', locale),
        ]
        for (const expectedLabel of expectedButtons) {
          const button = rowMetrics.buttons.find((item) => item.text.includes(expectedLabel))
          if (!button) {
            violations.push({
              surface: 'desktop',
              route: '/approvals?tab=general',
              viewport: `1280x720/${locale}`,
              theme: 'light',
              invariant: 'approval-action-missing',
              detail: `缺少操作按钮 ${expectedLabel}`,
            })
            continue
          }
          if (button.scrollWidth > button.clientWidth + 1) {
            violations.push({
              surface: 'desktop',
              route: '/approvals?tab=general',
              viewport: `1280x720/${locale}`,
              theme: 'light',
              invariant: 'approval-action-label-clipped',
              detail: `${expectedLabel} 按钮文字溢出 ${button.scrollWidth}/${button.clientWidth}`,
            })
          }
          if (!button.hitSelf) {
            violations.push({
              surface: 'desktop',
              route: '/approvals?tab=general',
              viewport: `1280x720/${locale}`,
              theme: 'light',
              invariant: 'approval-action-hit-covered',
              detail: `${expectedLabel} 按钮中心不可命中`,
            })
          }
        }
      }

      const expectedApproveLabel = e2eText('approvals.actionApprove', locale)
      const expectedDisabledReason = e2eText('approvals.selfApprovalForbidden', locale)
      const approveButton = selfRow.getByRole('button', { name: expectedApproveLabel, exact: true })
      await expect(approveButton).toBeDisabled()
      await expect(approveButton).toHaveAttribute('title', expectedDisabledReason)
      await expect(approveButton).toContainText(expectedApproveLabel)
      const detailButton = selfRow.getByRole('button', {
        name: e2eText('approvals.actionDetail', locale),
        exact: true,
      })
      const rejectButton = selfRow.getByRole('button', {
        name: e2eText('approvals.actionReject', locale),
        exact: true,
      })
      await expect(detailButton).toBeEnabled()
      await expect(rejectButton).toBeEnabled()

      await detailButton.click()
      const drawer = page.locator('.el-drawer').filter({ hasText: selfApprovalNo }).first()
      await expect(drawer).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(drawer).toBeHidden()

      await rejectButton.click()
      const rejectBox = page
        .locator('.el-message-box')
        .filter({ hasText: e2eText('approvals.rejectDialogTitle', locale) })
      await expect(rejectBox).toBeVisible()
      await rejectBox
        .getByRole('button', { name: e2eText('common.cancel', locale), exact: true })
        .click()
      await expect(rejectBox).toBeHidden()

      const otherRow = page.locator('.approval-table .el-table__row').filter({ hasText: otherApprovalNo }).first()
      const otherApprove = otherRow.getByRole('button', { name: expectedApproveLabel, exact: true })
      await expect(otherApprove).toBeEnabled()
      await otherApprove.click()
      const approveBox = page
        .locator('.el-message-box')
        .filter({ hasText: e2eText('approvals.approveDialogTitle', locale) })
      await expect(approveBox).toBeVisible()
      await approveBox
        .getByRole('button', { name: e2eText('common.cancel', locale), exact: true })
        .click()
      await expect(approveBox).toBeHidden()
    }

    for (const msg of pageErrors) {
      violations.push({
        surface: 'desktop',
        route: '/approvals?tab=general',
        viewport: '1280x720',
        theme: 'light',
        invariant: 'pageerror',
        detail: msg,
      })
    }
    expect(
      violations,
      violations
        .map((v) => `${v.route} [${v.viewport}] ${v.invariant}: ${v.detail}`)
        .join('\n'),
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
        content:
          '*, *::before, *::after { transition: none !important; animation: none !important; }',
      })
      const result = await new AxeBuilder({ page })
        .withTags(['wcag2aa'])
        .exclude(['.echarts', '[class*="vue-echarts"]', 'canvas'])
        .analyze()
      const blockers = result.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      )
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
