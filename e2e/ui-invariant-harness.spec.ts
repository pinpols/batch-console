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
import { devices, expect, test, type Page, type Route } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { COMMAND_SUB_ENTRIES } from '../src/constants/commandSubEntries'
import { COL_WIDTH } from '../src/constants/tableColumns'
import {
  MOBILE_ROUTE_EXPECTATIONS,
  MOBILE_STANDALONE_OFFLINE_ENTRY,
  MOBILE_TAB_ROOT_PATHS,
} from '../src/router/mobileRouteInventory'
import { adminMenus, smokeRoutes } from './support/app'
import { e2eText, E2E_DEFAULT_LOCALE, E2E_LOCALES } from './support/i18n'
import {
  collectMobileShellMetrics,
  installStandaloneEmulation,
  validateMobileShellMetrics,
} from './support/mobile-shell-checks'
import { installUiHarnessMocks } from './support/ui-harness-mocks'

const E2E_SECONDARY_LOCALE =
  E2E_LOCALES.find((locale) => locale !== E2E_DEFAULT_LOCALE) ?? E2E_DEFAULT_LOCALE

interface HarnessViolation {
  surface: 'desktop' | 'mobile'
  route: string
  viewport: string
  theme: 'light' | 'dark' | 'mixed'
  invariant: string
  detail: string
}

const REPRESENTATIVE_DESKTOP_ROUTES = [
  '/ops/summary?tab=daily',
  '/ops/summary?tab=attention',
  '/monitor/job-instances',
  '/monitor/workflow-runs',
  '/jobs/definitions',
  '/workers/management?tab=fingerprints',
  '/files/list',
  '/files/arrival-groups',
  '/files/pipeline-obs',
  '/files/templates',
  '/observability/queries',
  '/observability/alerts',
  '/observability/job-monitoring-policies',
  '/observability/lineage',
  '/observability/audit',
  '/scheduler/snapshot',
  '/scheduler/snapshot?tab=triggers',
  '/governance/queues',
  '/governance/windows',
  '/governance/calendars',
  '/config/management?tab=releases',
  '/config/management?tab=sync',
  '/system/notifications',
  '/system/notifications?tab=routePreview',
  '/system/api-keys',
  '/system/parameters',
  '/system/settings?tab=maintenance',
  '/system/ai-chat',
  '/system/status',
]

const NARROW_DESKTOP_KEY_ROUTES = [
  '/ops/summary?tab=daily',
  '/monitor/job-instances',
  '/jobs/definitions',
  '/workers/management?tab=fingerprints',
  '/scheduler/snapshot',
  '/governance/queues',
  '/config/management?tab=sync',
  '/system/settings?tab=maintenance',
]

const NO_TENANT_DESKTOP_ROUTES = [
  '/governance/queues',
  '/governance/windows',
  '/jobs/definitions',
  '/scheduler/snapshot',
  '/config/management?tab=sync',
  '/system/settings?tab=maintenance',
]

const REPRESENTATIVE_MOBILE_ROUTES = ['/m', '/m/alerts', '/m/approvals', '/m/jobs']

const FULL_MOBILE_ROUTES = MOBILE_ROUTE_EXPECTATIONS.map((entry) => entry.visitPath)
const MOBILE_ADMIN_TAB_HREFS = [...MOBILE_TAB_ROOT_PATHS]
const MOBILE_RESTRICTED_TAB_HREFS = ['/m/ops/summary', '/m/alerts', '/m/jobs']
const MOBILE_RESTRICTED_MENU_PATHS = [
  '/ops/summary',
  '/observability/alerts',
  '/monitor/job-instances',
  '/files/list',
  '/observability/queries',
  '/monitor/workflow-runs',
  '/workflow/definitions',
]
const IPHONE_SAFARI_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'

function fulfillOk(route: Route, data: unknown) {
  return route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ code: 'SUCCESS', message: 'ok', data }),
  })
}

function restrictedAdminMenus() {
  return adminMenus
    .map((group) => ({
      ...group,
      children: group.children.filter((item) =>
        MOBILE_RESTRICTED_MENU_PATHS.includes(item.path.split('?')[0]),
      ),
    }))
    .filter((group) => group.children.length > 0)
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
      .filter((r) => {
        const isMobileRoute = r === '/m' || r.startsWith('/m/')
        return surface === 'mobile' ? isMobileRoute : !isMobileRoute
      })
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

      // 11.1 工作卡内主表分页条应贴齐所在内框底边，防止 flex 撑高链断裂或 autoFillHeight 残留导致底部悬空大白板
      if (vw >= 1280) {
        const floatingPagers: string[] = []
        const workspacePagers = Array.from(
          document.querySelectorAll<HTMLElement>(
            '.workspace-card .table-pager-bar, .workspace-card .pro-pagination',
          ),
        )
        for (const pager of workspacePagers) {
          const pr = pager.getBoundingClientRect()
          if (pr.width <= 0 || pr.height <= 0 || getComputedStyle(pager).display === 'none') {
            continue
          }
          // 跳过侧栏分栏或多块上下堆叠中并非末尾块的分页条
          if (pager.closest('.split-inspector, .el-dialog, .el-drawer')) continue
          const panel = pager.closest<HTMLElement>('.workspace-card__panel, .workspace-card__body')
          if (!panel) continue
          // 若同层内框在分页条之后还有其他可见内容块，则不要求分页条贴底
          const hasFollowingContent = Array.from(panel.querySelectorAll<HTMLElement>('*')).some(
            (node) => {
              if (node === pager || pager.contains(node) || node.contains(pager)) return false
              const nr = node.getBoundingClientRect()
              return nr.width > 0 && nr.height > 0 && nr.top >= pr.bottom + 4
            },
          )
          if (hasFollowingContent) continue
          const panelStyle = getComputedStyle(panel)
          const padB = Number.parseFloat(panelStyle.paddingBottom || '0')
          const borderB = Number.parseFloat(panelStyle.borderBottomWidth || '0')
          const innerBottom = panel.getBoundingClientRect().bottom - padB - borderB
          const gap = Math.round(innerBottom - pr.bottom)
          if (gap > 16) {
            floatingPagers.push(`${pager.className.split(' ')[0]}(gap=${gap}px)`)
          }
        }
        if (floatingPagers.length > 0) {
          issues.push({
            invariant: 'workspace-pager-bottom-gap',
            detail: `工作卡内分页条底部悬空留白过大: ${floatingPagers.slice(0, 3).join(', ')}`,
          })
        }
      }

      // 11.2 禁止 .workspace-card 嵌套重复外框/重复内边距，以及页面内嵌套多个 <main> 语义壳
      const nestedCardIssues = Array.from(
        document.querySelectorAll<HTMLElement>('.workspace-card .workspace-card'),
      ).filter((el) => {
        const rect = el.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) return false
        const style = getComputedStyle(el)
        if (Number.parseFloat(style.borderTopWidth || '0') > 0) return true
        const innerBody = el.querySelector<HTMLElement>(':scope > .workspace-card__body')
        if (innerBody) {
          const bStyle = getComputedStyle(innerBody)
          if (
            Number.parseFloat(bStyle.paddingLeft || '0') > 1 ||
            Number.parseFloat(bStyle.paddingRight || '0') > 1
          ) {
            return true
          }
        }
        return false
      })
      if (nestedCardIssues.length > 0) {
        issues.push({
          invariant: 'nested-workspace-card-shell',
          detail: `发现 ${nestedCardIssues.length} 处 .workspace-card 嵌套重复边框或内边距`,
        })
      }

      const nestedPageContainers = Array.from(
        document.querySelectorAll<HTMLElement>('.page-container .page-container'),
      ).filter((el) => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.height > 0
      })
      if (nestedPageContainers.length > 0) {
        issues.push({
          invariant: 'nested-page-container',
          detail: `发现 ${nestedPageContainers.length} 处嵌套 .page-container（子面板嵌入时应使用 embedded 避免套娃 PageContainer）`,
        })
      }

      // 11.3 两层边界与三边对齐不变量（以「事件投递」为黄金基准）：
      //  - .pill-tabs > .el-tabs__content 不得残留额外边框
      //  - 全宽 Hub 页签头、筛选条与主内容区左右边缘齐平（<= 3px）
      //  - 工作卡内独立空态必须落在有框内容舞台（.workspace-stage / .cr-timeline / 卡片等）内，禁止裸奔
      //  - 桌面宽屏主工作卡保持满屏高度（防止切 Tab 外卡忽高忽低跳动）
      const primaryWorkspaceCard = document.querySelector<HTMLElement>(
        '.page-container > .workspace-card, .fit-dashboard-viewport > .workspace-card',
      )
      if (primaryWorkspaceCard && vw >= 1280) {
        const cardRect = primaryWorkspaceCard.getBoundingClientRect()
        if (cardRect.width > 0 && cardRect.height > 0) {
          // 11.3a 禁止 .el-tabs__content 多余边框
          const extraBorderTabs = Array.from(
            primaryWorkspaceCard.querySelectorAll<HTMLElement>(
              '.el-tabs.pill-tabs > .el-tabs__content',
            ),
          ).filter((el) => {
            const r = el.getBoundingClientRect()
            if (r.width <= 0 || r.height <= 0) return false
            return Number.parseFloat(getComputedStyle(el).borderTopWidth || '0') > 0
          })
          if (extraBorderTabs.length > 0) {
            issues.push({
              invariant: 'tabs-content-extra-border',
              detail: `发现 ${extraBorderTabs.length} 处 .pill-tabs > .el-tabs__content 残留多余边框`,
            })
          }

          // 11.3b 全宽 Hub 页签头与筛选条/主表格/内容舞台左右边缘齐平（排除左分栏侧轨布局）
          const tabsHdr = primaryWorkspaceCard.querySelector<HTMLElement>(
            '.el-tabs.pill-tabs:not(.pill-tabs--nav-only) > .el-tabs__header',
          )
          const hasSideRail = Boolean(
            primaryWorkspaceCard.querySelector('.tm-sidebar, .shard-split__nav, .access-split__nav'),
          )
          if (tabsHdr && !hasSideRail) {
            const tr = tabsHdr.getBoundingClientRect()
            if (tr.width > 400) {
              const queryEl = primaryWorkspaceCard.querySelector<HTMLElement>('.query-form')
              const primaryContent = primaryWorkspaceCard.querySelector<HTMLElement>(
                '.el-table:not(.detail-table), .workspace-stage, .cr-timeline, .sync__workbench',
              )
              for (const [label, el] of [
                ['query-form', queryEl],
                ['content-stage', primaryContent],
              ] as const) {
                if (!el) continue
                const r = el.getBoundingClientRect()
                if (r.width <= 200 || r.height <= 20) continue
                const dL = Math.abs(Math.round(r.left - tr.left))
                const dR = Math.abs(Math.round(r.right - tr.right))
                if (dL > 3 || dR > 3) {
                  issues.push({
                    invariant: 'tabs-content-edge-misaligned',
                    detail: `页签头与 ${label} 左右边缘未齐平 (dL=${dL}px, dR=${dR}px)`,
                  })
                }
              }
            }
          }

          // 11.3c 独立空态不得裸奔无外框
          const bareEmpties = Array.from(
            primaryWorkspaceCard.querySelectorAll<HTMLElement>('.empty-state'),
          ).filter((el) => {
            const r = el.getBoundingClientRect()
            if (r.width <= 40 || r.height <= 40) return false
            if (
              el.closest(
                '.el-table, .workspace-stage, .cr-timeline, .el-card, .section-card, .split-pane-card, .sync__pane, .wk-grid',
              )
            ) {
              return false
            }
            const parent = el.parentElement
            const pBorder = parent ? Number.parseFloat(getComputedStyle(parent).borderTopWidth || '0') : 0
            return pBorder === 0
          })
          if (bareEmpties.length > 0) {
            issues.push({
              invariant: 'workspace-unframed-empty-state',
              detail: `发现 ${bareEmpties.length} 处独立空态缺少内容外框（应包裹 .workspace-stage）`,
            })
          }

          // 11.3d 主工作卡贴底连续性：顶置主卡必须吃满视口底边，避免切页/切 Tab 外卡突然变矮跳动
          if (cardRect.top < 120 && cardRect.bottom < viewportHeight - 24) {
            issues.push({
              invariant: 'workspace-card-height-drop',
              detail: `主工作卡高度未贴合视口底边 (cardBottom=${Math.round(cardRect.bottom)}, viewportH=${viewportHeight})`,
            })
          }
        }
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

      // 16. 可见 MetricCard 卡片体必须保留有效内边距（防后代 :deep(.el-card__body) 误清零内边距）
      const collapsedMetricBodies = Array.from(
        document.querySelectorAll<HTMLElement>('.metric-card .el-card__body'),
      ).filter((el) => {
        const rect = el.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) return false
        const style = getComputedStyle(el)
        if (style.display === 'none' || style.visibility === 'hidden') return false
        const padTop = Number.parseFloat(style.paddingTop || '0')
        const padLeft = Number.parseFloat(style.paddingLeft || '0')
        return padTop < 8 || padLeft < 8
      })
      if (collapsedMetricBodies.length > 0) {
        const firstStyle = getComputedStyle(collapsedMetricBodies[0])
        issues.push({
          invariant: 'metric-card-padding-collapsed',
          detail: `${collapsedMetricBodies.length} 个可见 .metric-card .el-card__body 内边距塌陷（paddingTop=${firstStyle.paddingTop}, paddingLeft=${firstStyle.paddingLeft}）`,
        })
      }

      // 17. Worker 指纹 KPI 卡片条（.wfb__metrics）卡片不得越出容器或视口边界
      const wfbMetrics = document.querySelector<HTMLElement>('.wfb__metrics')
      if (wfbMetrics) {
        const containerRect = wfbMetrics.getBoundingClientRect()
        if (containerRect.width > 0 && containerRect.height > 0) {
          const clippedCards = Array.from(wfbMetrics.children)
            .filter((el): el is HTMLElement => el instanceof HTMLElement)
            .filter((el) => {
              const rect = el.getBoundingClientRect()
              if (rect.width <= 0 || rect.height <= 0) return false
              return (
                rect.right > containerRect.right + 2 ||
                rect.right > vw + 2 ||
                rect.left < containerRect.left - 2
              )
            })
          if (clippedCards.length > 0) {
            const firstRect = clippedCards[0].getBoundingClientRect()
            issues.push({
              invariant: 'wfb-metric-card-clipped',
              detail: `${clippedCards.length} 张 .wfb__metrics 卡片越界裁切（cardRight=${Math.round(firstRect.right)}, containerRight=${Math.round(containerRect.right)}, vw=${vw}）`,
            })
          }
        }
      }

      // 18. .hub-tabs-shell 右侧操作按钮不得越出容器或视口右缘
      const hubActionButtons = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.hub-tabs-shell__actions button, .hub-tabs-shell__actions a',
        ),
      )
      for (const btn of hubActionButtons) {
        const rect = btn.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) continue
        const style = getComputedStyle(btn)
        if (style.display === 'none' || style.visibility === 'hidden') continue
        const shell =
          btn.closest<HTMLElement>('.workspace-card') ?? btn.closest<HTMLElement>('.hub-tabs-shell')
        const containerRight = shell ? shell.getBoundingClientRect().right : vw
        if (rect.right > containerRight + 2 || rect.right > vw + 2) {
          issues.push({
            invariant: 'hub-tabs-action-clipped',
            detail: `.hub-tabs-shell 操作控件「${(btn.textContent || '').trim()}」右缘越界（right=${Math.round(rect.right)}, containerRight=${Math.round(containerRight)}, vw=${vw}）`,
          })
          break
        }
      }

      // 19. 覆层滚动条容器（.app-overlay-scrollbar）不得泄漏原生滚动条槽宽
      const overlayWraps = Array.from(
        document.querySelectorAll<HTMLElement>('.app-overlay-scrollbar > .el-scrollbar__wrap'),
      )
      for (const wrap of overlayWraps) {
        const rect = wrap.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) continue
        const gutter = wrap.offsetWidth - wrap.clientWidth
        if (gutter > 1) {
          issues.push({
            invariant: 'overlay-scrollbar-native-gutter',
            detail: `.app-overlay-scrollbar > .el-scrollbar__wrap 泄漏原生滚动条槽宽 ${gutter}px`,
          })
          break
        }
      }

      return issues
    },
    { currentTheme: theme, vw: viewportWidth },
  )
}

interface MobileDomInvariantOptions {
  expectedTabHrefs: readonly string[]
  expectedActiveTab?: string
  expectedPath?: string
  expectedSearch?: string
  contentSelector?: string
  contentText?: string
}

async function collectMobileDomInvariants(
  page: Page,
  options: MobileDomInvariantOptions,
): Promise<Array<{ invariant: string; detail: string }>> {
  return page.evaluate((expected) => {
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

    if (expected.expectedPath || expected.expectedSearch) {
      const actualPath = location.pathname
      const actualSearch = location.search
      if (
        (expected.expectedPath && actualPath !== expected.expectedPath) ||
        (expected.expectedSearch !== undefined && actualSearch !== expected.expectedSearch)
      ) {
        issues.push({
          invariant: 'mobile-route-url-mismatch',
          detail: `最终落点不符 expected=${expected.expectedPath ?? actualPath}${expected.expectedSearch ?? ''} actual=${actualPath}${actualSearch}`,
        })
      }
    }

    if (expected.contentSelector) {
      const content = document.querySelector<HTMLElement>(expected.contentSelector)
      const rect = content?.getBoundingClientRect()
      if (!content || !rect || rect.width <= 0 || rect.height <= 0) {
        issues.push({
          invariant: 'mobile-route-content-missing',
          detail: `页面正文锚点不可见: ${expected.contentSelector}`,
        })
      }
    }
    if (expected.contentText) {
      const text = document.body.innerText || ''
      if (!text.includes(expected.contentText)) {
        issues.push({
          invariant: 'mobile-route-content-text-missing',
          detail: `页面正文缺少期望文案: ${expected.contentText.slice(0, 40)}`,
        })
      }
    }

    // 底栏按权限核对 order/href；禁止选择器失配导致匹配数为 0 也默认通过。
    const tabbar = document.querySelector<HTMLElement>('.mobile-tab-bar')
    const tabItems = Array.from(
      document.querySelectorAll<HTMLElement>('.mobile-tab-bar .mobile-tab'),
    )
    const expectedTabHrefs = [...expected.expectedTabHrefs]
    if (expectedTabHrefs.length > 0) {
      if (!tabbar) {
        issues.push({ invariant: 'mobile-tabbar-missing', detail: '缺少 .mobile-tab-bar' })
      }
      if (tabItems.length === 0) {
        issues.push({
          invariant: 'mobile-tabbar-zero-match',
          detail: '.mobile-tab-bar 下 .mobile-tab 匹配数为 0',
        })
      } else {
        // 任务 Tab 会按徽标给 /m/jobs 追加状态查询串，入口身份只比较 pathname 与顺序。
        const actualHrefs = tabItems.map((item) => (item.getAttribute('href') || '').split('?')[0])
        if (
          actualHrefs.length !== expectedTabHrefs.length ||
          actualHrefs.some((href, index) => href !== expectedTabHrefs[index])
        ) {
          issues.push({
            invariant: 'mobile-tabbar-mismatch',
            detail: `底栏入口顺序或权限不符 expected=${expectedTabHrefs.join(',')} actual=${actualHrefs.join(',')}`,
          })
        }
      }
    } else if (tabbar || tabItems.length > 0) {
      issues.push({ invariant: 'mobile-tabbar-unexpected', detail: '当前状态不应展示底部 Dock' })
    }

    if (expected.expectedActiveTab) {
      const activeHrefs = tabItems
        .filter((item) => item.classList.contains('mobile-tab--active'))
        .map((item) => (item.getAttribute('href') || '').split('?')[0])
      if (activeHrefs.length !== 1 || activeHrefs[0] !== expected.expectedActiveTab) {
        issues.push({
          invariant: 'mobile-tabbar-active-mismatch',
          detail: `底栏选中态不符 expected=${expected.expectedActiveTab} actual=${activeHrefs.join(',') || 'none'}`,
        })
      }
    }

    // 普通页面必须有 .m-page 根；独立离线壳层另测。
    if (expectedTabHrefs.length > 0 && !document.querySelector('.m-page')) {
      issues.push({ invariant: 'mobile-page-root-missing', detail: '页面缺少 .m-page 根节点' })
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
  }, options)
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
      if (route === '/config/management?tab=sync') {
        const syncTab = page.locator('#tab-sync, [role="tab"][id$="sync"]').first()
        if (await syncTab.isVisible().catch(() => false)) {
          if ((await syncTab.getAttribute('aria-selected')) !== 'true') {
            await syncTab.click()
            await page.waitForTimeout(250)
          }
        }
      }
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

    // 2. 半屏桌面 820×900 + 浅色模式：抽检核心路由（含 Worker 指纹、配置同步、维护设置与调度概览），守住窄屏不裁切与顶栏可读
    await page.setViewportSize({ width: 820, height: 900 })
    await installUiHarnessMocks(page, 'light')
    const narrowRoutes = process.env.UI_HARNESS_ROUTES?.trim()
      ? routes
      : NARROW_DESKTOP_KEY_ROUTES.filter((r) => routes.includes(r))
    for (const route of narrowRoutes) {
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

  test('无租户态与 NoTenantBanner 桌面不变量巡检（1280×720 + 820×900 浅色）', async ({ page }) => {
    const explicit = process.env.UI_HARNESS_ROUTES?.trim()
    const targetRoutes = explicit
      ? explicit
          .split(',')
          .map((s) => s.trim())
          .filter((r) => NO_TENANT_DESKTOP_ROUTES.includes(r))
      : NO_TENANT_DESKTOP_ROUTES
    if (targetRoutes.length === 0) return

    const violations: HarnessViolation[] = []
    const pageErrors: string[] = []
    let activeRoute = targetRoutes[0]
    let activeViewport = '1280x720'
    let tenantScopedHits: string[] = []
    page.on('pageerror', (err) =>
      pageErrors.push(`[${activeRoute} @ ${activeViewport}] pageerror: ${err.message}`),
    )

    for (const vp of [
      { width: 1280, height: 720, label: '1280x720' },
      { width: 820, height: 900, label: '820x900' },
    ]) {
      activeViewport = vp.label
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await page.unrouteAll({ behavior: 'ignoreErrors' })
      await installUiHarnessMocks(page, 'light', {
        tenantId: '',
        onTenantScopedRequest: (pathname) => {
          tenantScopedHits.push(pathname)
        },
      })

      for (const route of targetRoutes) {
        activeRoute = route
        totalChecks += 1
        tenantScopedHits = []
        await page.goto(route, { waitUntil: 'domcontentloaded' })
        await waitPageSettled(page, false)
        await page
          .locator('.no-tenant-banner')
          .first()
          .waitFor({ state: 'visible', timeout: 5000 })
          .catch(() => undefined)
        await page.waitForTimeout(250)

        // 治理配置页额外切换一次子页签，覆盖 KeepAlive / watch(activeTab) 切页签时漏判 tenantId 的回归（Screenshot 3/6）
        if (route === '/governance/queues') {
          const windowsTab = page.locator('#tab-windows, [role="tab"][id$="windows"]').first()
          if (await windowsTab.isVisible().catch(() => false)) {
            await windowsTab.click()
            await page.waitForTimeout(250)
          }
        }

        // 配置同步页冷启动时 auth 尚未就绪可能先落回 logs，确认切到 sync 页签以真实检验 .sync__foot
        if (route === '/config/management?tab=sync') {
          const syncTab = page.locator('#tab-sync, [role="tab"][id$="sync"]').first()
          if (await syncTab.isVisible().catch(() => false)) {
            const isSelected = await syncTab.getAttribute('aria-selected')
            if (isSelected !== 'true') {
              await syncTab.click()
              await page.waitForTimeout(250)
            }
          }
        }

        if (tenantScopedHits.length > 0) {
          violations.push({
            surface: 'desktop',
            route,
            viewport: vp.label,
            theme: 'light',
            invariant: 'no-tenant-scoped-api-call',
            detail: `无租户态意外触发租户作用域请求: ${[...new Set(tenantScopedHits)].join(', ')}`,
          })
        }

        const domIssues = await collectDesktopDomInvariants(page, 'light', vp.width)
        for (const issue of domIssues) {
          violations.push({
            surface: 'desktop',
            route,
            viewport: vp.label,
            theme: 'light',
            ...issue,
          })
        }

        const noTenantChecks = await page.evaluate(
          ({ checkSyncFooter, vh }) => {
            const found: Array<{ invariant: string; detail: string }> = []

            // 0. 确认 NoTenantBanner 确实已渲染并计入视口高度，避免无横幅假绿
            const banner = document.querySelector<HTMLElement>('.no-tenant-banner')
            const bannerRect = banner?.getBoundingClientRect()
            if (!banner || !bannerRect || bannerRect.width <= 0 || bannerRect.height <= 0) {
              found.push({
                invariant: 'no-tenant-banner-missing',
                detail: '无租户态未渲染可见的 .no-tenant-banner，无法校验带顶部横幅时的高度与布局',
              })
            }

            // 1. 禁止出现红色错误告警（如治理配置加载失败）
            const errorAlerts = Array.from(
              document.querySelectorAll<HTMLElement>('.el-alert--error'),
            ).filter((el) => {
              const rect = el.getBoundingClientRect()
              return rect.width > 0 && rect.height > 0 && getComputedStyle(el).display !== 'none'
            })
            if (errorAlerts.length > 0) {
              const text = (errorAlerts[0].innerText || '').trim().slice(0, 80)
              found.push({
                invariant: 'no-tenant-error-alert',
                detail: `无租户态出现 ${errorAlerts.length} 个红色错误横幅: ${text}`,
              })
            }

            // 2. 禁止残留卡死的骨架屏占位（如 TanStack Query isPending 锁死）
            const stuckSkeletons = Array.from(
              document.querySelectorAll<HTMLElement>('.el-skeleton, .table-skeleton'),
            ).filter((el) => {
              const rect = el.getBoundingClientRect()
              return rect.width > 0 && rect.height > 0 && getComputedStyle(el).display !== 'none'
            })
            if (stuckSkeletons.length > 0) {
              found.push({
                invariant: 'no-tenant-stuck-skeleton',
                detail: `无租户态稳定后仍存在 ${stuckSkeletons.length} 处未消散骨架屏`,
              })
            }

            // 3. 工作区主卡片应自然填满视口，避免半屏以上大片灰白留空（含误用独立 SectionCard 脱离 workspace-card 的回归）
            const primaryCards = Array.from(
              document.querySelectorAll<HTMLElement>(
                '.workspace-card, .page-container > .el-card, .page-container > .section-card',
              ),
            ).filter((el) => {
              const rect = el.getBoundingClientRect()
              return rect.width > 0 && rect.height > 0 && getComputedStyle(el).display !== 'none'
            })
            const minFillHeight = Math.min(360, Math.round(vh * 0.55))
            if (primaryCards.length > 0) {
              const tallest = Math.max(
                ...primaryCards.map((el) => el.getBoundingClientRect().height),
              )
              if (tallest < minFillHeight) {
                found.push({
                  invariant: 'no-tenant-workspace-void',
                  detail: `无租户态主内容卡高度仅 ${Math.round(tallest)}px（低于 ${minFillHeight}px，底部存在大块灰白空洞）`,
                })
              }
            }

            // 4. ConfigSync 在 1280×720 且顶部显示 NoTenantBanner 时，底栏操作按钮不得裁出视口
            if (checkSyncFooter) {
              const footerBtns = Array.from(
                document.querySelectorAll<HTMLElement>('.sync__foot button'),
              ).filter((el) => {
                const rect = el.getBoundingClientRect()
                return rect.width > 0 && rect.height > 0 && getComputedStyle(el).display !== 'none'
              })
              if (footerBtns.length === 0) {
                found.push({
                  invariant: 'sync-footer-missing',
                  detail: '配置同步页未渲染可见的 .sync__foot 操作按钮',
                })
              } else {
                const clippedFooter = footerBtns.find(
                  (el) => el.getBoundingClientRect().bottom > vh + 1,
                )
                if (clippedFooter) {
                  found.push({
                    invariant: 'sync-footer-clipped-with-banner',
                    detail: `带 NoTenantBanner 时 .sync__foot 按钮「${(clippedFooter.textContent || '').trim()}」底边 ${Math.round(clippedFooter.getBoundingClientRect().bottom)}px 超出视口 ${vh}px`,
                  })
                }
              }
              const outerWrap = document.querySelector<HTMLElement>(
                '.app-overlay-scrollbar > .el-scrollbar__wrap',
              )
              if (outerWrap) {
                const overflowY = outerWrap.scrollHeight - outerWrap.clientHeight
                if (overflowY > 2) {
                  found.push({
                    invariant: 'sync-outer-overflow-with-banner',
                    detail: `带 NoTenantBanner 时 ConfigSync 触发外层纵向溢出 ${overflowY}px（底栏与滚动条双挤出）`,
                  })
                }
              }
            }

            return found
          },
          {
            checkSyncFooter: route === '/config/management?tab=sync' && vp.width >= 1280,
            vh: vp.height,
          },
        )

        for (const issue of noTenantChecks) {
          violations.push({
            surface: 'desktop',
            route,
            viewport: vp.label,
            theme: 'light',
            ...issue,
          })
        }
      }
    }

    for (const msg of pageErrors) {
      violations.push({
        surface: 'desktop',
        route: activeRoute,
        viewport: activeViewport,
        theme: 'light',
        invariant: 'pageerror',
        detail: msg,
      })
    }

    allViolations.push(...violations)
    expect(
      violations,
      violations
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
    await installUiHarnessMocks(page, 'light', { mobileFixtures: true })

    for (const route of routes) {
      activeRoute = route
      totalChecks += 1
      const expectation = MOBILE_ROUTE_EXPECTATIONS.find((entry) => entry.visitPath === route)
      await page.goto(route, { waitUntil: 'domcontentloaded' })
      await waitPageSettled(page, true)
      if (expectation?.expectedPath) {
        await page
          .waitForURL(
            (url) =>
              url.pathname === expectation.expectedPath &&
              url.search === expectation.expectedSearch,
            { timeout: 8_000 },
          )
          .catch(() => undefined)
      }
      if (expectation?.contentSelector) {
        await page
          .locator(expectation.contentSelector)
          .first()
          .waitFor({ state: 'visible', timeout: 12_000 })
          .catch(() => undefined)
      }
      const contentText =
        expectation?.contentText ??
        (expectation?.contentTextKey ? e2eText(expectation.contentTextKey) : undefined)
      const expectedActiveTab =
        expectation?.tabRoot && expectation.expectedPath === expectation.tabRoot
          ? expectation.tabRoot
          : undefined
      const issues = await collectMobileDomInvariants(page, {
        expectedTabHrefs: MOBILE_ADMIN_TAB_HREFS,
        expectedActiveTab,
        expectedPath: expectation?.expectedPath,
        expectedSearch: expectation?.expectedSearch,
        contentSelector: expectation?.contentSelector,
        contentText,
      })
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

  test('移动端权限落点、底栏可见性与独立离线壳层巡检（390×844）', async ({ page }) => {
    const violations: HarnessViolation[] = []
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(err.message))
    const recordIssues = (route: string, issues: Array<{ invariant: string; detail: string }>) => {
      for (const issue of issues) {
        violations.push({ surface: 'mobile', route, viewport: '390x844', theme: 'light', ...issue })
      }
    }

    await page.setViewportSize({ width: 390, height: 844 })
    await installUiHarnessMocks(page, 'light', { mobileFixtures: true })
    await page.route('**/api/console/auth/me', (route) =>
      fulfillOk(route, {
        username: 'ui-harness-viewer',
        displayName: 'UI Harness Viewer',
        tenantId: 'ta',
        authorities: ['ROLE_TENANT_USER'],
        capabilities: [],
        menus: restrictedAdminMenus(),
      }),
    )

    const restrictedCases: Array<{
      visit: string
      expectedPath: string
      contentSelector?: string
      contentTextKey: string
      expectedActiveTab?: string
    }> = [
      {
        visit: '/m/approvals',
        expectedPath: '/m/ops/summary',
        contentSelector: '.m-hero',
        contentTextKey: 'mobile.summary.title',
        expectedActiveTab: '/m/ops/summary',
      },
      {
        visit: '/m/catchup',
        expectedPath: '/m/ops/summary',
        contentSelector: '.m-hero',
        contentTextKey: 'mobile.summary.title',
        expectedActiveTab: '/m/ops/summary',
      },
      {
        visit: '/m/workers',
        expectedPath: '/m/ops/summary',
        contentSelector: '.m-hero',
        contentTextKey: 'mobile.summary.title',
        expectedActiveTab: '/m/ops/summary',
      },
      {
        visit: '/m/outbox',
        expectedPath: '/m/ops/summary',
        contentSelector: '.m-hero',
        contentTextKey: 'mobile.summary.title',
        expectedActiveTab: '/m/ops/summary',
      },
      {
        visit: '/m/files',
        expectedPath: '/m/files',
        contentSelector: `.m-tabs[role="group"][aria-label="${e2eText('mobile.files.arrivalSummary')}"]`,
        contentTextKey: 'mobile.files.title',
      },
    ]

    for (const item of restrictedCases) {
      totalChecks += 1
      await page.goto(item.visit, { waitUntil: 'domcontentloaded' })
      await waitPageSettled(page, true)
      await page
        .waitForURL((url) => url.pathname === item.expectedPath && url.search === '', {
          timeout: 8_000,
        })
        .catch(() => undefined)
      if (item.contentSelector) {
        await page
          .locator(item.contentSelector)
          .first()
          .waitFor({ state: 'visible', timeout: 12_000 })
          .catch(() => undefined)
      }
      const issues = await collectMobileDomInvariants(page, {
        expectedTabHrefs: MOBILE_RESTRICTED_TAB_HREFS,
        expectedActiveTab: item.expectedActiveTab,
        expectedPath: item.expectedPath,
        expectedSearch: '',
        contentSelector: item.contentSelector,
        contentText: e2eText(item.contentTextKey),
      })
      recordIssues(item.visit, issues)
    }

    // 独立离线壳层：独立于上面的权限巡检，隐藏顶栏/底栏并保留离线恢复面板。
    totalChecks += 1
    await page.route('**/api/console/system/status**', (route) => route.abort('failed'))
    await page.goto(MOBILE_STANDALONE_OFFLINE_ENTRY.visitPath, { waitUntil: 'domcontentloaded' })
    await page
      .locator('.mobile-layout.is-standalone-status')
      .waitFor({ state: 'visible', timeout: 15_000 })
      .catch(() => undefined)
    await page
      .locator(MOBILE_STANDALONE_OFFLINE_ENTRY.contentSelector)
      .waitFor({ state: 'visible', timeout: 15_000 })
      .catch(() => undefined)
    const offlineDomIssues = await collectMobileDomInvariants(page, {
      expectedTabHrefs: [],
      expectedPath: MOBILE_STANDALONE_OFFLINE_ENTRY.expectedPath,
      expectedSearch: MOBILE_STANDALONE_OFFLINE_ENTRY.expectedSearch,
      contentSelector: MOBILE_STANDALONE_OFFLINE_ENTRY.contentSelector,
      contentText: e2eText(MOBILE_STANDALONE_OFFLINE_ENTRY.contentTextKey),
    })
    recordIssues(MOBILE_STANDALONE_OFFLINE_ENTRY.visitPath, offlineDomIssues)
    const offlineChrome = await page.evaluate(() => ({
      standalone: !!document.querySelector('.mobile-layout.is-standalone-status'),
      appbar: !!document.querySelector('.mobile-appbar'),
      tabbar: !!document.querySelector('.mobile-tab-bar'),
    }))
    if (!offlineChrome.standalone) {
      recordIssues(MOBILE_STANDALONE_OFFLINE_ENTRY.visitPath, [
        { invariant: 'mobile-offline-shell', detail: '离线落点缺少 is-standalone-status 壳层类' },
      ])
    }
    if (offlineChrome.appbar || offlineChrome.tabbar) {
      recordIssues(MOBILE_STANDALONE_OFFLINE_ENTRY.visitPath, [
        {
          invariant: 'mobile-offline-chrome',
          detail: `离线壳层不应展示顶栏或底栏 appbar=${offlineChrome.appbar} tabbar=${offlineChrome.tabbar}`,
        },
      ])
    }

    await page.setViewportSize({ width: 844, height: 390 })
    await page.waitForTimeout(300)
    const offlineLandscape = await page.evaluate(() => ({
      outerOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      panelVisible: !!document.querySelector('.offline-status'),
      contentScrollable:
        (document.querySelector<HTMLElement>('.mobile-layout__content')?.scrollHeight ?? 0) >=
        (document.querySelector<HTMLElement>('.mobile-layout__content')?.clientHeight ?? 0),
    }))
    if (offlineLandscape.outerOverflow > 1) {
      recordIssues(MOBILE_STANDALONE_OFFLINE_ENTRY.visitPath, [
        {
          invariant: 'mobile-offline-overflow',
          detail: `离线壳层横屏横向溢出 ${offlineLandscape.outerOverflow}px`,
        },
      ])
    }
    if (!offlineLandscape.panelVisible || !offlineLandscape.contentScrollable) {
      recordIssues(MOBILE_STANDALONE_OFFLINE_ENTRY.visitPath, [
        {
          invariant: 'mobile-offline-landscape',
          detail: `离线壳层横屏内容不可达 panel=${offlineLandscape.panelVisible} scrollable=${offlineLandscape.contentScrollable}`,
        },
      ])
    }

    for (const msg of pageErrors) {
      violations.push({
        surface: 'mobile',
        route: 'mobile-permissions-and-offline',
        viewport: '390x844',
        theme: 'light',
        invariant: 'pageerror',
        detail: msg,
      })
    }
    allViolations.push(...violations)
    expect(
      violations,
      violations.map((v) => `${v.route} ${v.invariant}: ${v.detail}`).join('\n'),
    ).toHaveLength(0)
  })

  test('移动端壳层几何、安全区与滚动承载复核（320/390/430/844×390 明暗）', async ({ page }) => {
    test.setTimeout(180_000)
    const violations: string[] = []
    const scenarios: Array<{
      route: string
      width: number
      height: number
      theme: 'light' | 'dark'
    }> = [
      { route: '/m/ops/summary', width: 320, height: 568, theme: 'light' },
      { route: '/m/jobs', width: 320, height: 568, theme: 'light' },
      { route: '/m/outbox', width: 320, height: 568, theme: 'light' },
      { route: '/m/files', width: 320, height: 568, theme: 'light' },
      { route: '/m/ops/summary', width: 390, height: 844, theme: 'light' },
      { route: '/m/account', width: 390, height: 844, theme: 'light' },
      { route: '/m/alerts', width: 390, height: 844, theme: 'light' },
      { route: '/m/ops/summary', width: 390, height: 844, theme: 'dark' },
      { route: '/m/outbox', width: 390, height: 844, theme: 'dark' },
      { route: '/m/ops/summary', width: 430, height: 932, theme: 'light' },
      { route: '/m/ops/summary', width: 844, height: 390, theme: 'light' },
      { route: '/m/account', width: 844, height: 390, theme: 'light' },
      { route: '/m/outbox', width: 844, height: 390, theme: 'dark' },
    ]

    for (const scenario of scenarios) {
      totalChecks += 1
      await page.setViewportSize({ width: scenario.width, height: scenario.height })
      await installUiHarnessMocks(page, scenario.theme, { mobileFixtures: true })
      await page.goto(scenario.route, { waitUntil: 'domcontentloaded' })
      await waitPageSettled(page, true)
      const metrics = await collectMobileShellMetrics(page)
      const label = `${scenario.route}@${scenario.width}x${scenario.height}/${scenario.theme}`
      violations.push(
        ...validateMobileShellMetrics(metrics, {
          expectedTabHrefs: MOBILE_ADMIN_TAB_HREFS,
          label,
        }),
      )
      if (scenario.route === '/m/outbox' && scenario.width === 320) {
        if (!metrics.localScrollers.some((item) => item.className.includes('m-tabs'))) {
          violations.push(`${label}: Outbox 五项筛选未保留合法局部横滑容器`)
        }
      }
    }

    for (const detail of violations) {
      allViolations.push({
        surface: 'mobile',
        route: 'mobile-shell-geometry',
        viewport: '320/390/430/844x390',
        theme: 'mixed',
        invariant: 'mobile-shell-geometry',
        detail,
      })
    }
    expect(violations, violations.join('\n')).toHaveLength(0)
  })

  test('移动端局部横滑、搜索吸顶、弹层焦点与横幅复核', async ({ page, browser }) => {
    test.setTimeout(180_000)
    const violations: string[] = []

    // 1. Outbox 320px 局部横滑：保留横滑设计，末项可滚动可达并可点击。
    await page.setViewportSize({ width: 320, height: 568 })
    await installUiHarnessMocks(page, 'light', { mobileFixtures: true })
    await page.goto('/m/outbox', { waitUntil: 'domcontentloaded' })
    await waitPageSettled(page, true)
    await page.evaluate(() => {
      const wrap = document.querySelector<HTMLElement>('.m-tabs')
      if (wrap) wrap.scrollLeft = 0
    })
    let reachedLastByTab = false
    for (let attempt = 0; attempt < 60; attempt += 1) {
      await page.keyboard.press('Tab')
      const isLast = await page.evaluate(() => {
        const last = document.querySelector<HTMLElement>('.m-tabs .m-tab:last-child')
        return Boolean(last && document.activeElement === last)
      })
      if (isLast) {
        reachedLastByTab = true
        break
      }
    }
    const outboxScroll = await page.evaluate(async () => {
      const wrap = document.querySelector<HTMLElement>('.m-tabs')
      if (!wrap) return null
      const tabs = Array.from(wrap.querySelectorAll<HTMLElement>('.m-tab'))
      const last = tabs.at(-1)
      if (!last) return null
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      )
      const wr = wrap.getBoundingClientRect()
      const lr = last.getBoundingClientRect()
      const style = getComputedStyle(last)
      const outlineWidth = Number.parseFloat(style.outlineWidth) || 0
      const outlineOffset = Number.parseFloat(style.outlineOffset) || 0
      const ringInset = outlineWidth + outlineOffset
      const fullyVisible = lr.left >= wr.left - 0.5 && lr.right <= wr.right + 0.5
      const ringFullyVisible =
        outlineWidth > 0 &&
        lr.left - ringInset >= wr.left - 0.5 &&
        lr.right + ringInset <= wr.right + 0.5
      const focused = document.activeElement === last
      const visibleWidth = Math.max(0, Math.min(wr.right, lr.right) - Math.max(wr.left, lr.left))
      return {
        overflowX: getComputedStyle(wrap).overflowX,
        scrollable: wrap.scrollWidth > wrap.clientWidth + 1,
        fullyVisible,
        ringFullyVisible,
        outlineWidth,
        outlineOffset,
        focused,
        visibleWidth,
      }
    })
    if (!reachedLastByTab) {
      violations.push('Outbox 320px 键盘 Tab 未到达末项筛选')
    }
    if (!outboxScroll) {
      violations.push('Outbox 320px 缺少 .m-tabs 筛选容器')
    } else {
      if (outboxScroll.overflowX !== 'auto' && outboxScroll.overflowX !== 'scroll') {
        violations.push(`Outbox 筛选横滑 overflow-x 非 auto/scroll: ${outboxScroll.overflowX}`)
      }
      if (!outboxScroll.scrollable) violations.push('Outbox 320px 预期保留局部横滑但内容未溢出')
      if (!outboxScroll.fullyVisible) violations.push('Outbox 320px 键盘聚焦后末项未完整可见')
      if (!outboxScroll.ringFullyVisible) {
        violations.push(
          `Outbox 320px 末项焦点环未完整可见（outline=${outboxScroll.outlineWidth}+${outboxScroll.outlineOffset}px，可见宽=${outboxScroll.visibleWidth.toFixed(2)}px）`,
        )
      }
      if (!outboxScroll.focused) violations.push('Outbox 320px 键盘焦点无法落到末项筛选')
    }
    const lastOutboxTab = page.locator('.m-tabs .m-tab').last()
    await lastOutboxTab.scrollIntoViewIfNeeded()
    await lastOutboxTab.click()
    await expect(lastOutboxTab).toHaveAttribute('aria-pressed', 'true')

    // 2. 告警搜索展开：搜索胶囊 + 快捷筛选 + 吸顶状态条不重叠，无整页溢出。
    await page.goto('/m/alerts', { waitUntil: 'domcontentloaded' })
    await waitPageSettled(page, true)
    await page.locator('.mobile-appbar__search-btn').click()
    await page.locator('.m-searchbar input[type="search"]').first().waitFor({ state: 'visible' })
    await page.waitForTimeout(300)
    const searchLayout = await page.evaluate(() => {
      const rect = (selector: string) => {
        const el = document.querySelector<HTMLElement>(selector)
        if (!el) return null
        const r = el.getBoundingClientRect()
        return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width }
      }
      return {
        appbar: rect('.mobile-appbar'),
        search: rect('.m-searchbar'),
        input: rect('.m-searchbar input[type="search"]'),
        tabs: rect('.m-tabs'),
        outerOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }
    })
    if (!searchLayout.search || !searchLayout.tabs || !searchLayout.appbar) {
      violations.push('告警搜索展开后缺少搜索区/状态条/顶栏')
    } else {
      if (
        searchLayout.tabs.top <
        Math.max(searchLayout.search.bottom, searchLayout.appbar.bottom) - 1
      ) {
        violations.push(
          `告警搜索展开后状态条与搜索/顶栏重叠 tabsTop=${searchLayout.tabs.top} searchBottom=${searchLayout.search.bottom}`,
        )
      }
      if (!searchLayout.input || searchLayout.input.width <= 0) {
        violations.push('告警搜索展开后输入框不可见')
      }
      if (searchLayout.outerOverflow > 1) {
        violations.push(`告警搜索展开后整页横向溢出 ${searchLayout.outerOverflow}px`)
      }
    }

    // 3. 横屏账号底部弹层：宽度/高度在视口内、可滚动、焦点进入并归还。
    await page.setViewportSize({ width: 844, height: 390 })
    await installUiHarnessMocks(page, 'light', { mobileFixtures: true })
    await page.goto('/m/account', { waitUntil: 'domcontentloaded' })
    await waitPageSettled(page, true)
    const accountMenuLabel = e2eText('mobile.appBar.accountMenu')
    const opener = page.getByRole('button', { name: accountMenuLabel })
    await opener.focus()
    await page.keyboard.press('Enter')
    const accountDialog = page.getByRole('dialog', { name: accountMenuLabel })
    await expect(accountDialog).toBeVisible()
    await page.waitForTimeout(350)
    const sheetMetrics = await page.evaluate(() => {
      const sheet = document.querySelector<HTMLElement>('.mobile-appbar__sheet')
      if (!sheet) return null
      const r = sheet.getBoundingClientRect()
      const cs = getComputedStyle(sheet)
      return {
        top: r.top,
        bottom: r.bottom,
        left: r.left,
        right: r.right,
        height: r.height,
        maxHeight: cs.maxHeight,
        overflowY: cs.overflowY,
        scrollHeight: sheet.scrollHeight,
        clientHeight: sheet.clientHeight,
        focusInSheet: sheet.contains(document.activeElement),
      }
    })
    if (!sheetMetrics) {
      violations.push('账号弹层未渲染 .mobile-appbar__sheet')
    } else {
      if (sheetMetrics.top < -0.5 || sheetMetrics.bottom > 390.5) {
        violations.push(
          `账号弹层纵向超出视口 top=${sheetMetrics.top} bottom=${sheetMetrics.bottom}`,
        )
      }
      if (sheetMetrics.left < -0.5 || sheetMetrics.right > 844.5) {
        violations.push(
          `账号弹层横向超出视口 left=${sheetMetrics.left} right=${sheetMetrics.right}`,
        )
      }
      if (
        sheetMetrics.overflowY !== 'auto' &&
        sheetMetrics.scrollHeight > sheetMetrics.clientHeight
      ) {
        violations.push('账号弹层内容超出但不可纵向滚动')
      }
      if (!sheetMetrics.focusInSheet) violations.push('账号弹层打开后焦点未进入弹层')
    }
    await page.keyboard.press('Shift+Tab')
    await expect(
      accountDialog.getByRole('button', { name: e2eText('mobile.appBar.logout') }),
    ).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(accountDialog).toBeHidden()
    await expect(opener).toBeFocused()

    // 4. 顶部通知横幅：密码提示 / 降级横幅位于顶栏下方，正文不被遮挡。
    await page.setViewportSize({ width: 390, height: 844 })
    await installUiHarnessMocks(page, 'light', { mobileFixtures: true })
    await page.route('**/api/console/auth/me', (route) =>
      fulfillOk(route, {
        username: 'ui-harness-admin',
        displayName: 'UI Harness Admin',
        tenantId: 'ta',
        authorities: ['ROLE_ADMIN'],
        capabilities: ['AI_ASSISTANT_USE'],
        mustChangePassword: true,
        menus: adminMenus,
      }),
    )
    for (const scenario of [
      { selector: '.password-notice', label: '密码提示横幅' },
      { selector: '.degradation-banner', label: '降级横幅' },
    ]) {
      if (scenario.selector === '.degradation-banner') {
        await page.route('**/api/console/auth/me', (route) =>
          route.fulfill({
            status: 200,
            headers: { 'x-degraded-source': 'trigger' },
            contentType: 'application/json',
            body: JSON.stringify({
              code: 'SUCCESS',
              message: 'ok',
              data: {
                username: 'ui-harness-admin',
                displayName: 'UI Harness Admin',
                tenantId: 'ta',
                authorities: ['ROLE_ADMIN'],
                capabilities: ['AI_ASSISTANT_USE'],
                menus: adminMenus,
              },
            }),
          }),
        )
      }
      await page.goto('/m/ops/summary', { waitUntil: 'domcontentloaded' })
      await waitPageSettled(page, true)
      await page.locator(scenario.selector).first().waitFor({ state: 'visible', timeout: 5_000 })
      const banner = await page.evaluate((selector) => {
        const rect = (target: string) => {
          const el = document.querySelector<HTMLElement>(target)
          if (!el) return null
          const r = el.getBoundingClientRect()
          return { top: r.top, bottom: r.bottom }
        }
        return {
          appbar: rect('.mobile-appbar'),
          notice: rect(selector),
          stack: rect('.mobile-notification-stack'),
          firstContent: rect('.m-page > *'),
          outerOverflow:
            document.documentElement.scrollWidth - document.documentElement.clientWidth,
        }
      }, scenario.selector)
      if (!banner.notice || !banner.appbar || !banner.firstContent || !banner.stack) {
        violations.push(`${scenario.label}缺少必要布局节点`)
      } else {
        if (banner.notice.top < banner.appbar.bottom - 1) {
          violations.push(
            `${scenario.label}压住顶栏 noticeTop=${banner.notice.top} appbarBottom=${banner.appbar.bottom}`,
          )
        }
        if (banner.firstContent.top < banner.stack.bottom - 1) {
          violations.push(
            `${scenario.label}压住正文 firstTop=${banner.firstContent.top} stackBottom=${banner.stack.bottom}`,
          )
        }
        if (banner.outerOverflow > 1) {
          violations.push(`${scenario.label}导致整页横向溢出 ${banner.outerOverflow}px`)
        }
      }
    }

    // 5. iOS Safari 安装提示：延迟 12s 出现并位于底栏上方；独立模式下即使越过 12s 也不出现。
    const iosContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      userAgent: IPHONE_SAFARI_UA,
    })
    try {
      const iosPage = await iosContext.newPage()
      await iosPage.clock.install()
      await installUiHarnessMocks(iosPage, 'light', { mobileFixtures: true })
      await iosPage.goto('/m/ops/summary', { waitUntil: 'domcontentloaded' })
      await waitPageSettled(iosPage, true)
      await iosPage.clock.fastForward(12_500)
      await iosPage.locator('.m-install-hint').waitFor({ state: 'visible', timeout: 5_000 })
      const hint = await iosPage.evaluate(() => {
        const rect = (selector: string) => {
          const el = document.querySelector<HTMLElement>(selector)
          if (!el) return null
          const r = el.getBoundingClientRect()
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }
        }
        return { hint: rect('.m-install-hint'), tabbar: rect('.mobile-tab-bar') }
      })
      if (!hint.hint || !hint.tabbar) {
        violations.push('iOS Safari 安装提示或底栏缺失')
      } else {
        if (hint.hint.bottom > hint.tabbar.top - 1) {
          violations.push(
            `安装提示压住底栏 hintBottom=${hint.hint.bottom} tabbarTop=${hint.tabbar.top}`,
          )
        }
        if (hint.hint.left < -0.5 || hint.hint.right > 390.5) {
          violations.push('安装提示横向超出视口')
        }
      }
      const closeHint = iosPage.locator('.m-install-hint__close')
      await closeHint.click()
      await expect(iosPage.locator('.m-install-hint')).toBeHidden()
    } finally {
      await iosContext.close()
    }

    const standaloneContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      userAgent: IPHONE_SAFARI_UA,
    })
    try {
      const standalonePage = await standaloneContext.newPage()
      await standalonePage.clock.install()
      await installStandaloneEmulation(standalonePage)
      await installUiHarnessMocks(standalonePage, 'light', { mobileFixtures: true })
      await standalonePage.goto('/m/ops/summary', { waitUntil: 'domcontentloaded' })
      await waitPageSettled(standalonePage, true)
      await standalonePage.clock.fastForward(12_500)
      const standaloneState = await standalonePage.evaluate(() => ({
        matches: matchMedia('(display-mode: standalone)').matches,
        hintCount: document.querySelectorAll('.m-install-hint').length,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }))
      if (!standaloneState.matches) violations.push('独立模式桩未生效')
      if (standaloneState.hintCount > 0) violations.push('PWA 独立模式不应展示安装提示')
      if (standaloneState.overflow > 1) {
        violations.push(`PWA 独立模式整页横向溢出 ${standaloneState.overflow}px`)
      }
    } finally {
      await standaloneContext.close()
    }

    for (const detail of violations) {
      allViolations.push({
        surface: 'mobile',
        route: 'mobile-shell-interaction',
        viewport: '320x568/844x390',
        theme: 'light',
        invariant: 'mobile-shell-interaction',
        detail,
      })
    }
    expect(violations, violations.join('\n')).toHaveLength(0)
  })

  test('移动端设备模拟、横竖屏、软键盘与减少动效联验', async ({ browser }) => {
    test.setTimeout(180_000)
    const violations: string[] = []
    const pageErrors: string[] = []

    // 1. Android Chrome 参数模拟（Pixel 5）与 iPhone Safari UA 视口模拟。
    for (const profile of [
      { name: 'Pixel 5 / Android Chrome 参数模拟', context: { ...devices['Pixel 5'] } },
      {
        name: 'iPhone Safari UA 视口模拟',
        context: {
          viewport: { width: 390, height: 844 },
          userAgent: IPHONE_SAFARI_UA,
          isMobile: true,
          hasTouch: true,
        },
      },
    ] as const) {
      const context = await browser.newContext(profile.context)
      try {
        const profilePage = await context.newPage()
        profilePage.on('pageerror', (err) => pageErrors.push(`${profile.name}: ${err.message}`))
        await installUiHarnessMocks(profilePage, 'light', { mobileFixtures: true })
        await profilePage.goto('/m/ops/summary', { waitUntil: 'domcontentloaded' })
        await waitPageSettled(profilePage, true)
        const metrics = await collectMobileShellMetrics(profilePage)
        violations.push(
          ...validateMobileShellMetrics(metrics, {
            expectedTabHrefs: MOBILE_ADMIN_TAB_HREFS,
            label: profile.name,
          }),
        )
      } finally {
        await context.close()
      }
    }

    // 2. 横竖屏与软键盘升降（视口高度变化）：筛选保留且不重新取数。
    const interactionContext = await browser.newContext({ ...devices['Pixel 5'] })
    try {
      const interactionPage = await interactionContext.newPage()
      interactionPage.on('pageerror', (err) => pageErrors.push(`alerts: ${err.message}`))
      let alertRequests = 0
      interactionPage.on('request', (request) => {
        if (request.url().includes('/api/console/queries/alerts')) alertRequests += 1
      })
      await installUiHarnessMocks(interactionPage, 'light', { mobileFixtures: true })
      await interactionPage.goto('/m/alerts', { waitUntil: 'domcontentloaded' })
      await waitPageSettled(interactionPage, true)
      const statusGroup = interactionPage.getByRole('group', {
        name: e2eText('common.status'),
        exact: true,
      })
      const acked = statusGroup.getByRole('button', { name: e2eText('mobile.alerts.filterAcked') })
      await acked.click()
      await expect(acked).toHaveAttribute('aria-pressed', 'true')
      await interactionPage.waitForTimeout(500)
      const requestsBeforeResize = alertRequests
      const viewport = interactionPage.viewportSize()!
      const portrait = { width: viewport.width, height: viewport.height }

      await interactionPage.locator('.mobile-appbar__search-btn').click()
      const searchInput = interactionPage
        .getByRole('searchbox', { name: e2eText('mobile.alerts.searchPlaceholder') })
        .first()
      await expect(searchInput).toBeVisible()
      await searchInput.focus()

      const landscape = { width: portrait.height, height: portrait.width }
      await interactionPage.setViewportSize(landscape)
      await interactionPage.waitForTimeout(400)
      await expect(acked).toHaveAttribute('aria-pressed', 'true')
      if (alertRequests !== requestsBeforeResize) {
        violations.push(`横屏切换触发列表重新取数 ${requestsBeforeResize} -> ${alertRequests}`)
      }

      await interactionPage.setViewportSize(portrait)
      await interactionPage.waitForTimeout(400)
      await expect(acked).toHaveAttribute('aria-pressed', 'true')
      if (alertRequests !== requestsBeforeResize) {
        violations.push(`恢复竖屏触发列表重新取数 ${requestsBeforeResize} -> ${alertRequests}`)
      }

      await interactionPage.setViewportSize({ width: portrait.width, height: 420 })
      await interactionPage.waitForTimeout(400)
      const focusedAfterShrink = await interactionPage.evaluate(() => {
        const el = document.activeElement as HTMLElement | null
        const rect = el?.getBoundingClientRect()
        return {
          tag: el?.tagName ?? '',
          type: el?.getAttribute('type') ?? '',
          top: rect?.top ?? -1,
          bottom: rect?.bottom ?? -1,
          visible: !!rect && rect.top >= -0.5 && rect.bottom <= window.innerHeight + 0.5,
          outerOverflow:
            document.documentElement.scrollWidth - document.documentElement.clientWidth,
        }
      })
      if (focusedAfterShrink.type !== 'search') {
        violations.push(`软键盘视口缩放后焦点丢失 tag=${focusedAfterShrink.tag}`)
      }
      if (!focusedAfterShrink.visible) {
        violations.push(
          `软键盘视口缩放后聚焦输入框不可见 top=${focusedAfterShrink.top} bottom=${focusedAfterShrink.bottom}`,
        )
      }
      if (focusedAfterShrink.outerOverflow > 1) {
        violations.push(`软键盘视口缩放后整页横向溢出 ${focusedAfterShrink.outerOverflow}px`)
      }
      await expect(acked).toHaveAttribute('aria-pressed', 'true')
      if (alertRequests !== requestsBeforeResize) {
        violations.push(
          `软键盘视口变化触发列表重新取数 ${requestsBeforeResize} -> ${alertRequests}`,
        )
      }
    } finally {
      await interactionContext.close()
    }

    // 3. 减少动态效果：全局过渡降级为近零时长，弹层仍可正常开关。
    const reducedContext = await browser.newContext({
      ...devices['Pixel 5'],
      reducedMotion: 'reduce',
    })
    try {
      const reducedPage = await reducedContext.newPage()
      reducedPage.on('pageerror', (err) => pageErrors.push(`reduced-motion: ${err.message}`))
      await installUiHarnessMocks(reducedPage, 'light', { mobileFixtures: true })
      await reducedPage.goto('/m/account', { waitUntil: 'domcontentloaded' })
      await waitPageSettled(reducedPage, true)
      const reduced = await reducedPage.evaluate(() => {
        const toMs = (value: string) =>
          Math.max(
            ...value.split(',').map((part) => {
              const text = part.trim()
              const numeric = Number.parseFloat(text)
              if (!Number.isFinite(numeric)) return 0
              return text.endsWith('ms') ? numeric : numeric * 1000
            }),
          )
        const targets = ['.mobile-tab', '.m-tab', '.m-card', '.mobile-appbar__sheet']
        return {
          matches: matchMedia('(prefers-reduced-motion: reduce)').matches,
          durations: targets.map((selector) => {
            const el = document.querySelector<HTMLElement>(selector)
            if (!el) return { selector, ms: 0 }
            const cs = getComputedStyle(el)
            return {
              selector,
              ms: Math.max(toMs(cs.transitionDuration), toMs(cs.animationDuration)),
            }
          }),
        }
      })
      if (!reduced.matches) violations.push('减少动态效果媒体查询未生效')
      for (const item of reduced.durations) {
        if (item.ms > 0.02) {
          violations.push(`减少动态效果下 ${item.selector} 动效时长未降级: ${item.ms}ms`)
        }
      }
      const accountMenuLabel = e2eText('mobile.appBar.accountMenu')
      await reducedPage.getByRole('button', { name: accountMenuLabel }).click()
      const reducedDialog = reducedPage.getByRole('dialog', { name: accountMenuLabel })
      await expect(reducedDialog).toBeVisible()
      await reducedPage.keyboard.press('Escape')
      await expect(reducedDialog).toBeHidden()
    } finally {
      await reducedContext.close()
    }

    // 4. 大字体/缩放等效视口：320×568 下内容可达、无横向溢出，保留 4 个底栏入口。
    const zoomContext = await browser.newContext({
      ...devices['Pixel 5'],
      viewport: { width: 320, height: 568 },
    })
    try {
      const zoomPage = await zoomContext.newPage()
      zoomPage.on('pageerror', (err) => pageErrors.push(`large-text-320: ${err.message}`))
      await installUiHarnessMocks(zoomPage, 'light', { mobileFixtures: true })
      await zoomPage.goto('/m/outbox', { waitUntil: 'domcontentloaded' })
      await waitPageSettled(zoomPage, true)
      const metrics = await collectMobileShellMetrics(zoomPage)
      violations.push(
        ...validateMobileShellMetrics(metrics, {
          expectedTabHrefs: MOBILE_ADMIN_TAB_HREFS,
          label: '大字体等效 320×568 视口',
        }),
      )
    } finally {
      await zoomContext.close()
    }

    for (const msg of pageErrors) violations.push(`pageerror: ${msg}`)
    for (const detail of violations) {
      allViolations.push({
        surface: 'mobile',
        route: 'mobile-device-simulation',
        viewport: 'Pixel5/390x844/320x568',
        theme: 'light',
        invariant: 'mobile-device-simulation',
        detail,
      })
    }
    expect(violations, violations.join('\n')).toHaveLength(0)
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
            issues.push({
              invariant: 'dashboard-viewport-missing',
              detail: '缺少 .fit-dashboard-viewport',
            })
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
      violations.map((v) => `${v.route} [${v.viewport}] ${v.invariant}: ${v.detail}`).join('\n'),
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

      const selfRow = page
        .locator('.approval-table .el-table__row')
        .filter({ hasText: selfApprovalNo })
        .first()
      await expect(selfRow).toBeVisible({ timeout: 15_000 })
      const expectedColumnWidth =
        locale === E2E_SECONDARY_LOCALE ? COL_WIDTH.ACTION_4 : COL_WIDTH.ACTION_3
      const rowMetrics = await selfRow.evaluate((rowEl) => {
        const rowActions = rowEl.querySelector<HTMLElement>('.row-actions')
        const cell = rowActions?.closest<HTMLElement>('td')
        const buttonMetrics = Array.from(
          rowActions?.querySelectorAll<HTMLButtonElement>('button') ?? [],
        ).map((button) => {
          const rect = button.getBoundingClientRect()
          const hit = document.elementFromPoint(
            rect.left + rect.width / 2,
            rect.top + rect.height / 2,
          )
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
        })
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

      const otherRow = page
        .locator('.approval-table .el-table__row')
        .filter({ hasText: otherApprovalNo })
        .first()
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
      violations.map((v) => `${v.route} [${v.viewport}] ${v.invariant}: ${v.detail}`).join('\n'),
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
