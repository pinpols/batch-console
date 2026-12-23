/**
 * 移动端壳层几何与触控复核辅助。
 *
 * 只读取真实浏览器计算后的矩形、滚动与命中信息，不修改应用样式；
 * 用于 ui-invariant-harness.spec.ts 的壳层复核与联验用例，并写入巡检报告。
 */
import type { Page } from '@playwright/test'

export interface MobileRectInfo {
  x: number
  y: number
  width: number
  height: number
  right: number
  bottom: number
  paddingTop: string
  paddingBottom: string
  position: string
  top: string
  overflowX: string
  overflowY: string
  scrollTop: number
  scrollHeight: number
  clientHeight: number
}

export interface MobileTabInfo {
  href: string
  x: number
  y: number
  width: number
  height: number
  right: number
  bottom: number
  active: boolean
  hitSelf: boolean
  inViewport: boolean
}

export interface MobileLocalScrollerInfo {
  className: string
  scrollWidth: number
  clientWidth: number
  scrollLeft: number
  overflowX: string
}

export interface MobileAppbarControlInfo {
  className: string
  label: string
  x: number
  y: number
  width: number
  height: number
  right: number
  bottom: number
}

export interface MobileShellMetrics {
  viewport: { width: number; height: number }
  url: string
  outerOverflow: number
  appbar: MobileRectInfo | null
  content: MobileRectInfo | null
  tabbar: MobileRectInfo | null
  tabs: MobileTabInfo[]
  appbarControls: MobileAppbarControlInfo[]
  appbarControlOverlaps: string[]
  localScrollers: MobileLocalScrollerInfo[]
  clippedInteractiveOverflow: Array<{ className: string; scrollWidth: number; clientWidth: number }>
  stickyTabs: MobileRectInfo | null
  lastContentBottom: number | null
  standaloneClass: boolean
  appbarPresent: boolean
  tabbarPresent: boolean
}

export async function collectMobileShellMetrics(page: Page): Promise<MobileShellMetrics> {
  return page.evaluate(async () => {
    const rectInfo = (el: HTMLElement | null): MobileRectInfo | null => {
      if (!el) return null
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      return {
        x: +r.x.toFixed(2),
        y: +r.y.toFixed(2),
        width: +r.width.toFixed(2),
        height: +r.height.toFixed(2),
        right: +r.right.toFixed(2),
        bottom: +r.bottom.toFixed(2),
        paddingTop: cs.paddingTop,
        paddingBottom: cs.paddingBottom,
        position: cs.position,
        top: cs.top,
        overflowX: cs.overflowX,
        overflowY: cs.overflowY,
        scrollTop: el.scrollTop,
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
      }
    }
    const bySelector = (selector: string) =>
      rectInfo(document.querySelector<HTMLElement>(selector))

    const content = document.querySelector<HTMLElement>('.mobile-layout__content')
    const tabbarEl = document.querySelector<HTMLElement>('.mobile-tab-bar')
    const appbarEl = document.querySelector<HTMLElement>('.mobile-appbar')

    const tabs = Array.from(
      document.querySelectorAll<HTMLElement>('.mobile-tab-bar .mobile-tab'),
    ).map((el) => {
      const r = el.getBoundingClientRect()
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      return {
        href: el.getAttribute('href') || '',
        x: +r.x.toFixed(2),
        y: +r.y.toFixed(2),
        width: +r.width.toFixed(2),
        height: +r.height.toFixed(2),
        right: +r.right.toFixed(2),
        bottom: +r.bottom.toFixed(2),
        active: el.classList.contains('mobile-tab--active'),
        hitSelf: !!hit && (hit === el || el.contains(hit)),
        inViewport:
          r.width > 0 &&
          r.height > 0 &&
          r.left >= -0.5 &&
          r.top >= -0.5 &&
          r.right <= window.innerWidth + 0.5 &&
          r.bottom <= window.innerHeight + 0.5,
      }
    })

    const appbarControls = Array.from(
      document.querySelectorAll<HTMLElement>(
        '.mobile-appbar button, .mobile-appbar a, .mobile-appbar [role="button"]',
      ),
    )
      .filter((el) => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.height > 0
      })
      .map((el) => {
        const r = el.getBoundingClientRect()
        return {
          className: typeof el.className === 'string' ? el.className : '',
          label: el.getAttribute('aria-label') || (el.textContent || '').trim().slice(0, 20),
          x: +r.x.toFixed(2),
          y: +r.y.toFixed(2),
          width: +r.width.toFixed(2),
          height: +r.height.toFixed(2),
          right: +r.right.toFixed(2),
          bottom: +r.bottom.toFixed(2),
        }
      })

    const appbarControlOverlaps: string[] = []
    for (let i = 0; i < appbarControls.length; i += 1) {
      for (let j = i + 1; j < appbarControls.length; j += 1) {
        const a = appbarControls[i]
        const b = appbarControls[j]
        const intersects =
          a.right > b.x + 0.5 &&
          a.x < b.right - 0.5 &&
          a.bottom > b.y + 0.5 &&
          a.y < b.bottom - 0.5
        if (intersects) appbarControlOverlaps.push(`${a.label || a.className} <> ${b.label || b.className}`)
      }
    }

    const localScrollers: MobileLocalScrollerInfo[] = Array.from(
      document.querySelectorAll<HTMLElement>('.mobile-layout *'),
    )
      .filter((el) => {
        const r = el.getBoundingClientRect()
        if (r.width === 0 || r.height === 0) return false
        const cs = getComputedStyle(el)
        return (
          (cs.overflowX === 'auto' || cs.overflowX === 'scroll') &&
          el.scrollWidth > el.clientWidth + 1
        )
      })
      .map((el) => {
        const cs = getComputedStyle(el)
        return {
          className: typeof el.className === 'string' ? el.className : '',
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
          scrollLeft: el.scrollLeft,
          overflowX: cs.overflowX,
        }
      })

    const clippedInteractiveOverflow = Array.from(
      document.querySelectorAll<HTMLElement>('.mobile-layout *'),
    )
      .filter((el) => {
        const r = el.getBoundingClientRect()
        if (r.width === 0 || r.height === 0) return false
        if (el.closest('[inert]') || el.closest('.sr-only')) return false
        const cs = getComputedStyle(el)
        if (cs.overflowX !== 'hidden' && cs.overflowX !== 'clip') return false
        if (el.scrollWidth <= el.clientWidth + 1) return false
        return !!el.querySelector('a,button,input,select,textarea,[tabindex]')
      })
      .map((el) => ({
        className: typeof el.className === 'string' ? el.className : '',
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      }))

    let stickyTabs: MobileRectInfo | null = null
    let lastContentBottom: number | null = null
    if (content) {
      content.scrollTop = content.scrollHeight
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      )
      stickyTabs = bySelector('.m-tabs')
      const nodes = Array.from(document.querySelectorAll<HTMLElement>('.m-page > *')).filter(
        (el) => {
          const r = el.getBoundingClientRect()
          return r.width > 0 && r.height > 0 && !el.classList.contains('sr-only')
        },
      )
      if (nodes.length > 0) {
        lastContentBottom = +Math.max(
          ...nodes.map((el) => el.getBoundingClientRect().bottom),
        ).toFixed(2)
      }
      content.scrollTop = 0
    }

    return {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      url: location.pathname + location.search,
      outerOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      appbar: bySelector('.mobile-appbar'),
      content: bySelector('.mobile-layout__content'),
      tabbar: bySelector('.mobile-tab-bar'),
      tabs,
      appbarControls,
      appbarControlOverlaps,
      localScrollers,
      clippedInteractiveOverflow,
      stickyTabs,
      lastContentBottom,
      standaloneClass: !!document.querySelector('.mobile-layout.is-standalone-status'),
      appbarPresent: !!appbarEl,
      tabbarPresent: !!tabbarEl,
    }
  })
}

/** 用 matchMedia + navigator.standalone 桩模拟 iOS 主屏 PWA 独立模式（仅验证 JS 分支）。 */
export async function installStandaloneEmulation(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const originalMatchMedia = window.matchMedia.bind(window)
    window.matchMedia = ((query: string) => {
      if (query.includes('(display-mode: standalone)')) {
        return {
          matches: true,
          media: query,
          onchange: null,
          addListener: () => undefined,
          removeListener: () => undefined,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
          dispatchEvent: () => false,
        } as MediaQueryList
      }
      return originalMatchMedia(query)
    }) as typeof window.matchMedia
    Object.defineProperty(navigator, 'standalone', {
      configurable: true,
      get: () => true,
    })
  })
}

/** 对移动端壳层几何做红线阈值检查，返回违规描述。 */
export function validateMobileShellMetrics(
  metrics: MobileShellMetrics,
  options: { expectedTabHrefs: readonly string[]; label: string },
): string[] {
  const issues: string[] = []
  const { label, expectedTabHrefs } = options
  const vw = metrics.viewport.width
  const vh = metrics.viewport.height

  if (!metrics.appbarPresent) issues.push(`${label}: 缺少 .mobile-appbar`)
  if (expectedTabHrefs.length > 0) {
    if (!metrics.tabbarPresent) {
      issues.push(`${label}: 缺少 .mobile-tab-bar`)
    } else {
      const actualHrefs = metrics.tabs.map((tab) => tab.href.split('?')[0])
      if (metrics.tabs.length === 0) {
        issues.push(`${label}: .mobile-tab-bar 下 .mobile-tab 匹配数为 0`)
      } else if (
        actualHrefs.length !== expectedTabHrefs.length ||
        actualHrefs.some((href, index) => href !== expectedTabHrefs[index])
      ) {
        issues.push(
          `${label}: 底栏入口顺序或权限不符 expected=${expectedTabHrefs.join(',')} actual=${actualHrefs.join(',')}`,
        )
      }
    }
  } else if (metrics.tabbarPresent) {
    issues.push(`${label}: 独立离线壳层不应展示 .mobile-tab-bar`)
  }

  if (metrics.outerOverflow > 1) {
    issues.push(`${label}: 整页横向溢出 ${metrics.outerOverflow}px`)
  }
  if (metrics.clippedInteractiveOverflow.length > 0) {
    issues.push(
      `${label}: ${metrics.clippedInteractiveOverflow.length} 处 overflow-x 裁切内层交互控件 (${metrics.clippedInteractiveOverflow[0].className})`,
    )
  }
  if (metrics.appbarControlOverlaps.length > 0) {
    issues.push(`${label}: 顶栏控件相互重叠 ${metrics.appbarControlOverlaps.join('; ')}`)
  }
  if (metrics.appbar) {
    if (metrics.appbar.position !== 'fixed') {
      issues.push(`${label}: 顶栏非 fixed（${metrics.appbar.position}）`)
    }
    if (metrics.appbar.y > 0.5) issues.push(`${label}: 顶栏未贴合视口顶部 y=${metrics.appbar.y}`)
  }
  for (const control of metrics.appbarControls) {
    if (control.height < 28) {
      issues.push(`${label}: 顶栏控件触控高度过小 ${control.height}px (${control.label})`)
    }
  }
  if (metrics.tabbar) {
    if (metrics.tabbar.position !== 'fixed') {
      issues.push(`${label}: 底栏非 fixed（${metrics.tabbar.position}）`)
    }
    if (metrics.tabbar.bottom > vh + 0.5) {
      issues.push(`${label}: 底栏超出视口 bottom=${metrics.tabbar.bottom} > ${vh}`)
    }
    if (metrics.tabbar.x < -0.5 || metrics.tabbar.right > vw + 0.5) {
      issues.push(`${label}: 底栏横向超出视口 [${metrics.tabbar.x}, ${metrics.tabbar.right}]`)
    }
  }
  for (const tab of metrics.tabs) {
    if (!tab.hitSelf) issues.push(`${label}: 底栏入口中心命中失败 ${tab.href}`)
    if (!tab.inViewport) issues.push(`${label}: 底栏入口超出视口 ${tab.href}`)
    if (tab.height < 42) issues.push(`${label}: 底栏入口触控高度过小 ${tab.height}px`)
  }
  if (metrics.stickyTabs) {
    const appbarBottom = metrics.appbar?.bottom ?? 0
    if (metrics.stickyTabs.y < appbarBottom - 1) {
      issues.push(
        `${label}: 吸顶筛选条被顶栏遮挡 top=${metrics.stickyTabs.y} appbarBottom=${appbarBottom}`,
      )
    }
  }
  if (metrics.tabbar && metrics.lastContentBottom != null) {
    if (metrics.lastContentBottom > metrics.tabbar.y + 1) {
      issues.push(
        `${label}: 滚到底后末项仍被底栏遮挡 lastBottom=${metrics.lastContentBottom} tabbarTop=${metrics.tabbar.y}`,
      )
    }
  }
  return issues
}
