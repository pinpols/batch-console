// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { RouteRecordRaw } from 'vue-router'
import { routes } from './index'
import { mobileMenuAccess } from './mobileMenuAccess'
import {
  MOBILE_ROUTE_EXPECTATIONS,
  validateMobileRouteCoverage,
  type MobileRouteCoverageInput,
  type MobileRouteKind,
} from './mobileRouteInventory'

function joinPath(parent: string, child: string): string {
  if (child.startsWith('/')) return child
  return `${parent.replace(/\/$/, '')}/${child}`.replace(/\/+/g, '/')
}

function flatten(
  records: readonly RouteRecordRaw[],
  parent = '',
): Array<{ path: string; record: RouteRecordRaw }> {
  return records.flatMap((record) => {
    const path = joinPath(parent, record.path)
    return [{ path, record }, ...flatten(record.children ?? [], path)]
  })
}

function mobileRouterInventory(): MobileRouteCoverageInput[] {
  return flatten(routes)
    .filter((item) => item.path === '/m' || item.path.startsWith('/m/'))
    .map((item) => ({
      routePattern: item.path,
      kind: (item.record.redirect ? 'redirect' : 'page') satisfies MobileRouteKind,
    }))
}

function visitMatchesPattern(pattern: string, visitPath: string): boolean {
  const patternSegments = pattern.split('/')
  const visitSegments = visitPath.split('/')
  if (patternSegments.length !== visitSegments.length) return false
  return patternSegments.every((segment, index) =>
    segment.startsWith(':') ? visitSegments[index].length > 0 : segment === visitSegments[index],
  )
}

describe('mobileRouteInventory', () => {
  const actualRoutes = mobileRouterInventory()
  const inventory = flatten(routes)

  it('清单覆盖 /m/* 的 15 个页面与 2 个重定向', () => {
    const pages = MOBILE_ROUTE_EXPECTATIONS.filter((item) => item.kind === 'page')
    const redirects = MOBILE_ROUTE_EXPECTATIONS.filter((item) => item.kind === 'redirect')
    expect(pages).toHaveLength(15)
    expect(redirects).toHaveLength(2)
    expect(validateMobileRouteCoverage(actualRoutes, MOBILE_ROUTE_EXPECTATIONS)).toEqual({
      missing: [],
      extra: [],
    })
  })

  it('故意缺失一项时覆盖校验必须失败', () => {
    const missingFixture = MOBILE_ROUTE_EXPECTATIONS.filter(
      (item) => item.routePattern !== '/m/files',
    )
    const result = validateMobileRouteCoverage(actualRoutes, missingFixture)
    expect(result.missing).toEqual(['/m/files'])
    expect(result.extra).toEqual([])
  })

  it('每条清单与真实路由名、访问夹具、落点和权限元数据一致', () => {
    for (const expectation of MOBILE_ROUTE_EXPECTATIONS) {
      const record = inventory.find((item) => item.path === expectation.routePattern)?.record
      expect(record, `${expectation.id} route exists`).toBeDefined()
      expect(
        visitMatchesPattern(expectation.routePattern, expectation.visitPath),
        `${expectation.id} visit matches pattern`,
      ).toBe(true)

      if (expectation.kind === 'redirect') {
        expect(record?.redirect, `${expectation.id} redirect`).toBeTruthy()
        if (typeof record?.redirect === 'string') {
          expect(record.redirect).toBe(expectation.expectedPath)
        } else {
          const redirect = record?.redirect as (to: { query: Record<string, string> }) => {
            path?: string
            query?: Record<string, string>
          }
          expect(redirect({ query: {} }).path).toBe(expectation.expectedPath)
          expect(redirect({ query: {} }).query?.tab).toBe('catch-up')
          expect(expectation.expectedSearch).toBe('?tab=catch-up')
        }
        continue
      }

      expect(record?.component, `${expectation.id} component`).toBeTruthy()
      expect(record?.name, `${expectation.id} route name`).toBe(expectation.routeName)
      expect(expectation.expectedPath).toBe(expectation.visitPath)
      expect(expectation.expectedSearch).toBe('')
      expect(record?.meta?.minRole, `${expectation.id} minRole`).toBe(expectation.minRole)
      expect(record?.meta?.permissions, `${expectation.id} permissions`).toEqual(
        expectation.permissions,
      )
      if (expectation.routeName) {
        expect(
          expectation.menuAccessPath,
          `${expectation.id} menu access mapping`,
        ).toBe(mobileMenuAccess[expectation.routeName])
      }
      if (expectation.tabRoot) {
        expect(expectation.tabRoot, `${expectation.id} tab root`).toBe(expectation.visitPath)
      }
    }
  })
})
