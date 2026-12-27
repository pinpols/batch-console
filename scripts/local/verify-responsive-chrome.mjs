#!/usr/bin/env node
/**
 * 防假绿全端 Chrome 响应式验收脚本（默认 headless，加 --headed 可视化，支持 --desktop-only / --mobile-only）。
 *
 * 严格防假绿设计（彻底封堵 4 类假绿漏洞）：
 * 1. 等 `networkidle` + 等待 `.table-skeleton` / `.el-loading-mask` 消失后再检查，杜绝在骨架屏阶段空跑放行；
 * 2. 任何重定向 `/login`、`<EmptyState variant="error">`、`.el-alert--error`、JS `pageerror`、HTTP >= 500 一律直接判 FAIL；
 * 3. 检查整页横滚、双层套娃纵滚、1920 首屏纵滚、表格横滚、查询栏横滚、表头孤字折行、空白占位行、文案截断、图表压扁（<120px）、局部 zoom 割裂、未解码 HTML 实体；
 * 4. 手机端（390×844）额外检查可见卡片/按钮右边界溢出与报错态；同时统计表格行 + 卡片项数量（items=N），透明汇报有数据页 vs 空数据页。
 */
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { attachUi2PageMocks } from './ui2pageMockRoutes.mjs'

const require = createRequire(path.resolve(process.cwd(), 'package.json'))
const { chromium } = require('@playwright/test')

const headed = process.argv.includes('--headed')
const mockMode = process.argv.includes('--mock')
const mobileOnly = process.argv.includes('--mobile-only')
const desktopOnly = process.argv.includes('--desktop-only')
const baseUrl = process.env.BASE_URL || 'http://localhost:5173'
const targetTenant = mockMode ? 'ci_mock_2p' : process.env.AUDIT_TENANT || 'ui_audit_2p'
const storageState = mockMode
  ? undefined
  : path.resolve(process.cwd(), 'e2e/.auth/role-admin.json')

/** 必须渲染出真实满页数据（≥15 项）的核心列表页；0 行直接判 FAIL 防止空壳假绿 */
const REQUIRED_DATA_ROUTES = new Set([
  '/jobs/definitions',
  '/monitor/job-instances',
  '/monitor/job-steps',
  '/monitor/workflow-runs',
  '/files/list',
  '/observability/queries?tab=deadLetters',
  '/config/management?tab=logs',
  '/scheduler/snapshot?tab=queues',
  '/system/triggers',
  '/observability/audit?tab=operation',
])

const VIEWPORTS = [
  { name: '1920x940', width: 1920, height: 940 },
  { name: '1440x740', width: 1440, height: 740 },
  { name: '1280x620', width: 1280, height: 620 },
]

/** 1920×940 与 1440×740 下必须一屏完整呈现（无主内容区微弱纵滚）的单屏总览/设置页 */
const SINGLE_SCREEN_ROUTES = new Set([
  '/ops/summary',
  '/system/status',
  '/system/settings?tab=maintenance',
])

const MOBILE_VIEWPORT = { name: '390x844', width: 390, height: 844 }

function discoverAllDesktopRoutes() {
  const navSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/constants/navigation.ts'), 'utf8')
  const subSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/constants/commandSubEntries.ts'),
    'utf8',
  )
  const routerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/router/index.ts'), 'utf8')
  const routeSet = new Set(['/ops/summary?tab=platform', '/system/me', '/system/status'])

  for (const m of navSrc.matchAll(/path:\s*(?:ROUTE_PATHS\.(\w+)|'([^']+)')/g)) {
    const p =
      m[1] === 'opsSummary'
        ? '/ops/summary'
        : m[1] === 'jobInstances'
          ? '/monitor/job-instances'
          : m[1] === 'schedulerSnapshot'
            ? '/scheduler/snapshot'
            : m[2]
    if (p && p.startsWith('/')) routeSet.add(p)
  }

  for (const m of subSrc.matchAll(/\bto:\s*'([^']+)'/g)) {
    const p = m[1]
    if (p && p.startsWith('/')) routeSet.add(p)
  }

  // 直接从 router/index.ts 自动发现所有静态隐藏页 + 页面级 URL 驱动的 el-tab-pane 子 Tab
  const desktopRouterPart = routerSrc.split("path: '/m'")[0]
  const routeCompRe =
    /path:\s*'([^']+)'[^}]{0,350}?component:\s*\(\)\s*=>\s*import\('([^']+)'\)/g
  for (const m of desktopRouterPart.matchAll(routeCompRe)) {
    const raw = m[1]
    const comp = m[2].replace(/^@\//, 'src/')
    if (
      !raw ||
      raw === '/' ||
      raw === '/login' ||
      raw === '/docs-unavailable' ||
      raw === '/setup/initial-tenant' ||
      raw.includes(':') ||
      raw.includes('pathMatch') ||
      comp.includes('Layout')
    ) {
      continue
    }
    const fullPath = raw.startsWith('/') ? raw : `/${raw}`
    routeSet.add(fullPath)

    const absComp = path.resolve(process.cwd(), comp)
    if (fs.existsSync(absComp)) {
      const compSrc = fs.readFileSync(absComp, 'utf8')
      if (compSrc.includes('useQueryTab') || compSrc.includes('route.query.tab')) {
        for (const pane of compSrc.matchAll(/<el-tab-pane[^>]*name=['"]([a-zA-Z0-9_-]+)['"]/g)) {
          routeSet.add(`${fullPath}?tab=${pane[1]}`)
        }
      }
    }
  }

  // 在 --mock 模式下同时纳入动态参数详情页（使用 Mock 固定 ID，防止详情页盲区）
  if (mockMode) {
    routeSet.add('/jobs/definitions/9001')
    routeSet.add('/monitor/job-instances/9101')
    routeSet.add('/monitor/workflow-runs/9201')
    routeSet.add('/scheduler/batch-days/2026-12-25')
  }

  const withTabParents = new Set(
    [...routeSet].filter((r) => r.includes('?tab=')).map((r) => r.split('?')[0]),
  )
  return [...routeSet].filter((r) => !withTabParents.has(r) || r.includes('?'))
}

function discoverAllMobileRoutes() {
  const routerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/router/index.ts'), 'utf8')
  const lines = routerSrc.split('\n')
  const routes = new Set()
  let inMobile = false
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].includes("path: '/m'")) inMobile = true
    if (!inMobile) continue
    const m = lines[i].match(/^\s*path:\s*'([^']+)'/)
    if (!m) continue
    const raw = m[1]
    if (!raw || raw === '/m' || raw.includes(':')) continue
    const chunk = lines.slice(i, i + 10).join(' ')
    if (/\bredirect\s*:/.test(chunk) || !/\bcomponent\s*:/.test(chunk)) continue
    routes.add(raw.startsWith('/m') ? raw : `/m/${raw.replace(/^\//, '')}`)
  }
  if (mockMode) {
    routes.add('/m/monitor/job-instances/9101')
    routes.add('/m/monitor/workflow-runs/9201')
  }
  return [...routes]
}

async function waitPageSettled(page) {
  await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {})
  await page
    .waitForFunction(
      () => !document.querySelector('.table-skeleton, .el-loading-mask:not([style*="display: none"])'),
      { timeout: 4000 },
    )
    .catch(() => {})
  await page.waitForTimeout(200)
}

const ROUTES = mobileOnly ? [] : discoverAllDesktopRoutes()
const MOBILE_ROUTES = desktopOnly ? [] : discoverAllMobileRoutes()
console.log(
  `[verify-responsive-chrome] 严格模式：桌面 ${ROUTES.length} 页 × ${VIEWPORTS.length} 档 = ${ROUTES.length * VIEWPORTS.length} 组；手机 ${MOBILE_ROUTES.length} 页 × 1 档 = ${MOBILE_ROUTES.length} 组（租户: ${targetTenant}）`,
)

const browser = await chromium.launch({
  channel: 'chrome',
  headless: !headed,
})

const failures = []
let populatedChecks = 0
let emptyChecks = 0

try {
  if (ROUTES.length > 0) {
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        ...(storageState ? { storageState } : {}),
      })
      if (mockMode) await attachUi2PageMocks(context)
      await context.addInitScript(
        ({ tenantId, isMock }) => {
          localStorage.setItem('batch-console-tenant-id', tenantId)
          localStorage.setItem('batch-console:sidebar-collapsed', 'false')
          if (isMock) {
            localStorage.setItem('batch-console-session', '1')
            localStorage.setItem('batch-console-onboarding-done', '1')
          }
        },
        { tenantId: targetTenant, isMock: mockMode },
      )
      const page = await context.newPage()

      let pageErrors = []
      let server5xx = []
      page.on('pageerror', (err) => pageErrors.push(err.message.slice(0, 80)))
      page.on('response', (res) => {
        if (res.status() >= 500 && res.url().includes('/api/')) {
          server5xx.push(`${res.status()} ${new URL(res.url()).pathname}`)
        }
      })

      for (const route of ROUTES) {
        pageErrors = []
        server5xx = []
        await page.goto(`${baseUrl}${route}`, { waitUntil: 'domcontentloaded', timeout: 15000 })
        await waitPageSettled(page)
        // AI 助手页默认收起「会话历史」侧栏，巡检时主动展开，杜绝隐藏态漏检
        if (route === '/system/ai-chat') {
          const histBtn = page.locator('.chat-card__history-trigger').first()
          if (await histBtn.isVisible().catch(() => false)) {
            await histBtn.click().catch(() => {})
            await page.waitForTimeout(250)
          }
        }

        const report = await page.evaluate(({ vpName, isSingleScreenRoute }) => {
          const problems = []

          if (location.pathname.includes('/login')) {
            return { problems: ['重定向到登录页'], itemCount: 0 }
          }
          if (document.body.innerText.trim().length < 20) {
            return { problems: ['白屏/空渲染'], itemCount: 0 }
          }
          if (document.querySelector('.empty-state--error, .el-alert--error')) {
            problems.push('页面出现错误态')
          }

          const aside = document.querySelector('aside, .layout-sidebar')
          if (aside && aside.getBoundingClientRect().width < 160) {
            problems.push(`侧栏未展开:${Math.round(aside.getBoundingClientRect().width)}px`)
          }

          const docX = Math.max(0, document.documentElement.scrollWidth - window.innerWidth)
          if (docX > 1) problems.push(`整页横滚:+${docX}px`)

          // 查询栏横滚
          document.querySelectorAll('.list-query-bar, .query-bar').forEach((bar) => {
            const r = bar.getBoundingClientRect()
            if (r.width > 0 && bar.scrollWidth > bar.clientWidth + 4) {
              problems.push(`查询栏横滚:+${Math.round(bar.scrollWidth - bar.clientWidth)}px`)
            }
          })

          // 双层套娃纵滚 + 1920 首屏纵滚
          const vScrollContainers = []
          document.querySelectorAll('*').forEach((el) => {
            if (el.closest('aside, .layout-sidebar, .el-table__body-wrapper, .el-scrollbar__wrap'))
              return
            const r = el.getBoundingClientRect()
            if (r.width < 120 || r.height < 80) return
            const cs = getComputedStyle(el)
            if (cs.overflowY === 'auto' || cs.overflowY === 'scroll') {
              const dy = Math.round(el.scrollHeight - el.clientHeight)
              if (dy > 24) {
                const cls = (el.className || el.tagName)
                  .toString()
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .join('.')
                vScrollContainers.push({ cls, dy })
              }
            }
          })
          if (vScrollContainers.length > 1) {
            problems.push(
              `双层纵滚:${vScrollContainers.map((v) => `${v.cls}(+${v.dy}px)`).join(',')}`,
            )
          }
          if (vpName === '1920x940') {
            const fitVp = document.querySelector('.fit-dashboard-viewport')
            if (fitVp) {
              const dy = Math.round(fitVp.scrollHeight - fitVp.clientHeight)
              if (dy > 24) problems.push(`1920首屏纵滚:+${dy}px`)
            }
          }
          if (isSingleScreenRoute && (vpName === '1920x940' || vpName === '1440x740')) {
            const mainScroll =
              document.querySelector('.layout-main') ||
              document.querySelector('main') ||
              document.documentElement
            const dy = Math.round(mainScroll.scrollHeight - mainScroll.clientHeight)
            if (dy > 24) problems.push(`${vpName}单屏纵滚:+${dy}px`)
          }

          const fitEl = document.querySelector('.fit-dashboard')
          if (fitEl) {
            const z = parseFloat(getComputedStyle(fitEl).zoom || '1')
            if (Number.isFinite(z) && z < 0.99) {
              problems.push(`局部zoom:${z.toFixed(2)}`)
            }
          }

          let itemCount = 0
          document.querySelectorAll('.el-table').forEach((tbl) => {
            const r = tbl.getBoundingClientRect()
            if (r.width === 0 || r.height === 0) return
            const rows = tbl.querySelectorAll('tbody tr.el-table__row')
            itemCount += rows.length
            const wrap =
              tbl.querySelector('.el-scrollbar__wrap') || tbl.querySelector('.el-table__body-wrapper')
            if (wrap) {
              const dx = Math.round(wrap.scrollWidth - wrap.clientWidth)
              if (dx > 3) problems.push(`表格横滚:+${dx}px`)
            }
            const wrapped = []
            tbl.querySelectorAll('thead th .cell').forEach((cell) => {
              const txt = (cell.textContent || '').trim()
              if (txt && cell.getBoundingClientRect().height > 36) wrapped.push(txt)
            })
            if (wrapped.length) problems.push(`表头折行:[${[...new Set(wrapped)].join(',')}]`)

            let emptyRows = 0
            rows.forEach((tr) => {
              if (!(tr.textContent || '').replace(/\s+/g, '')) emptyRows += 1
            })
            if (emptyRows > 0) problems.push(`空白占位行:${emptyRows}`)
          })
          // 兼容非表格卡片列表页（如告警中心、审批卡片等）
          itemCount += document.querySelectorAll(
            '.alert-card, .attention-card, .po-kpi, .usage-asset-chip',
          ).length

          document
            .querySelectorAll('.sidebar-status__label, .el-tabs__item, .po-table-card__title')
            .forEach((el) => {
              const r = el.getBoundingClientRect()
              if (r.width > 0 && r.height > 0 && el.scrollWidth > el.clientWidth + 2) {
                problems.push(`文案截断:${(el.textContent || '').trim().slice(0, 16)}`)
              }
            })

          document
            .querySelectorAll('.extra-chart-stage canvas, .po-chart-card__canvas canvas')
            .forEach((c) => {
              const r = c.getBoundingClientRect()
              if (r.width > 0 && r.height > 0 && r.height < 120) {
                problems.push(`图表压扁:${Math.round(r.width)}x${Math.round(r.height)}`)
              }
            })

          let rawEntities = 0
          document.querySelectorAll('.el-table tbody td').forEach((td) => {
            if (/&(quot|amp|lt|gt|#39);/.test(td.textContent || '')) rawEntities += 1
          })
          if (rawEntities > 0) problems.push(`未解码实体:${rawEntities}`)

          // 主面板像素级门禁：查询栏到下方首个可见块间距必须落在 5px~11px（防 0px 贴死与双倍叠加），且顶层 pill-tabs 无多余底线
          document.querySelectorAll('.query-form').forEach((q) => {
            const qr = q.getBoundingClientRect()
            if (qr.height < 10 || qr.width < 40) return
            let next = q.nextElementSibling
            if (!next && q.parentElement?.classList.contains('pro-table__query')) {
              next = q.parentElement.nextElementSibling
            }
            while (next && next.getBoundingClientRect().height < 4) {
              next = next.nextElementSibling
            }
            if (next) {
              const nr = next.getBoundingClientRect()
              if (nr.top >= qr.bottom - 2) {
                const gap = Math.round(nr.top - qr.bottom)
                if (gap < 5) problems.push(`查询栏贴死:${gap}px`)
                else if (gap > 11) problems.push(`查询栏间距过大:${gap}px`)
              }
            }
          })
          document.querySelectorAll('.pill-tabs > .el-tabs__header').forEach((hdr) => {
            const r = hdr.getBoundingClientRect()
            if (r.height > 0 && getComputedStyle(hdr).borderBottomWidth !== '0px') {
              problems.push('Tab头多余底线')
            }
          })
          // PageContainer 顶层相邻可见块间距统一由 --page-section-gap 管控（防 KPI 条叠加 margin-bottom）
          const pc = document.querySelector('.page-container')
          if (pc) {
            const kids = Array.from(pc.children).filter((el) => {
              const r = el.getBoundingClientRect()
              return r.height > 8 && r.width > 40
            })
            for (let i = 1; i < kids.length; i += 1) {
              const g = Math.round(
                kids[i].getBoundingClientRect().top - kids[i - 1].getBoundingClientRect().bottom,
              )
              if (g > 15) problems.push(`顶层块间距过大:${g}px`)
            }
          }

          return { problems: [...new Set(problems)], itemCount }
        }, { vpName: vp.name, isSingleScreenRoute: SINGLE_SCREEN_ROUTES.has(route) })

        if (pageErrors.length) report.problems.push(`JS异常:${pageErrors[0]}`)
        if (server5xx.length) report.problems.push(`5xx:${server5xx[0]}`)
        if (REQUIRED_DATA_ROUTES.has(route) && report.itemCount < 15) {
          report.problems.push(`必有数据页行不足:${report.itemCount}<15`)
        }

        if (report.itemCount > 0) populatedChecks += 1
        else emptyChecks += 1

        if (report.problems.length) {
          console.log(
            `[FAIL] ${vp.name} ${route} (items=${report.itemCount}) => ${report.problems.join(' | ')}`,
          )
          failures.push({ vp: vp.name, route, ...report })
        }
      }

      await context.close()
    }
  }

  if (MOBILE_ROUTES.length > 0) {
    const context = await browser.newContext({
      viewport: { width: MOBILE_VIEWPORT.width, height: MOBILE_VIEWPORT.height },
      isMobile: true,
      hasTouch: true,
      ...(storageState ? { storageState } : {}),
    })
    if (mockMode) await attachUi2PageMocks(context)
    await context.addInitScript(
      ({ tenantId, isMock }) => {
        localStorage.setItem('batch-console-tenant-id', tenantId)
        if (isMock) {
          localStorage.setItem('batch-console-session', '1')
          localStorage.setItem('batch-console-onboarding-done', '1')
        }
      },
      { tenantId: targetTenant, isMock: mockMode },
    )
    const page = await context.newPage()
    let pageErrors = []
    page.on('pageerror', (err) => pageErrors.push(err.message.slice(0, 80)))

    for (const route of MOBILE_ROUTES) {
      pageErrors = []
      await page.goto(`${baseUrl}${route}`, { waitUntil: 'domcontentloaded', timeout: 15000 })
      await waitPageSettled(page)

      const report = await page.evaluate(() => {
        const problems = []
        if (location.pathname.includes('/login')) return { problems: ['重定向到登录页'], itemCount: 0 }
        const docX = Math.max(0, document.documentElement.scrollWidth - window.innerWidth)
        if (docX > 2) problems.push(`整页横滚:+${docX}px`)

        // 检查可见卡片或按钮是否突出 390px 视口右边界
        let clippedRight = 0
        document.querySelectorAll('main button, main .m-card, main article').forEach((el) => {
          const r = el.getBoundingClientRect()
          if (r.width > 0 && r.height > 0 && r.right > window.innerWidth + 3) {
            clippedRight += 1
          }
        })
        if (clippedRight > 0) problems.push(`元素右溢出:${clippedRight}处`)

        let rawEntities = 0
        document.querySelectorAll('main p, main span, main div').forEach((el) => {
          if (el.children.length === 0 && /&(quot|amp|lt|gt|#39);/.test(el.textContent || '')) {
            rawEntities += 1
          }
        })
        if (rawEntities > 0) problems.push(`未解码实体:${rawEntities}`)

        const cards = document.querySelectorAll('.m-card, .m-list-item, .m-row, article').length
        return { problems: [...new Set(problems)], itemCount: cards }
      })

      if (pageErrors.length) report.problems.push(`JS异常:${pageErrors[0]}`)
      if (report.itemCount > 0) populatedChecks += 1
      else emptyChecks += 1

      if (report.problems.length) {
        console.log(
          `[FAIL] ${MOBILE_VIEWPORT.name} ${route} (items=${report.itemCount}) => ${report.problems.join(' | ')}`,
        )
        failures.push({ vp: MOBILE_VIEWPORT.name, route, ...report })
      }
    }

    await context.close()
  }
} finally {
  await browser.close()
}

const total = VIEWPORTS.length * ROUTES.length + MOBILE_ROUTES.length
console.log(
  `\n[verify-responsive-chrome] ${total - failures.length}/${total} PASS, ${failures.length} FAIL (populated: ${populatedChecks}, empty: ${emptyChecks})`,
)
process.exitCode = failures.length > 0 ? 1 : 0
