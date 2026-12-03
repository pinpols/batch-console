// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import router, { resolveMobileTarget } from './index'
import type { RouteLocationNormalized } from 'vue-router'

function location(path: string): RouteLocationNormalized {
  return { path } as RouteLocationNormalized
}

describe('移动端深链映射', () => {
  it('工作流运行详情映射到运行进度页', () => {
    expect(resolveMobileTarget(location('/monitor/workflow-runs/42'))).toBe('/m/workflow/run/42')
  })

  it('工作流运行列表无运行 ID 时回到移动端列表而不是作业页', () => {
    expect(resolveMobileTarget(location('/monitor/workflow-runs'))).toBe('/m/workflow-runs')
  })

  it('工作流运行列表路由可解析并懒加载页面', async () => {
    const record = router.resolve('/m/workflow-runs').matched.at(-1)
    const loader = record?.components?.default
    if (typeof loader === 'function') await (loader as () => Promise<unknown>)()
    expect(router.getRoutes().some((route) => route.name === 'm-workflow-runs')).toBe(true)
  })
})
