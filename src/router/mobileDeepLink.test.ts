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

  it('作业运行列表与详情映射到对应移动端页面', () => {
    expect(resolveMobileTarget(location('/monitor/job-instances'))).toBe('/m/jobs')
    expect(resolveMobileTarget(location('/monitor/job-instances/123'))).toBe('/m/jobs/123')
  })

  it('文件模板、渠道、到达组与流水线观测不伪装成普通文件列表', () => {
    expect(resolveMobileTarget(location('/files/templates'))).toBe('/m/desktop-only')
    expect(resolveMobileTarget(location('/files/channels'))).toBe('/m/desktop-only')
    expect(resolveMobileTarget(location('/files/arrival-groups'))).toBe('/m/desktop-only')
    expect(resolveMobileTarget(location('/files/pipeline-obs'))).toBe('/m/desktop-only')
    expect(resolveMobileTarget(location('/files/list'))).toBe('/m/files')
  })

  it('综合查询仅执行日志落移动日志页，死信/重试/渠道回执保留桌面提示', () => {
    expect(resolveMobileTarget(location('/observability/queries'))).toBe('/m/logs')
    expect(
      resolveMobileTarget({
        path: '/observability/queries',
        query: { tab: 'logs' },
      } as unknown as RouteLocationNormalized),
    ).toBe('/m/logs')
    expect(
      resolveMobileTarget({
        path: '/observability/queries',
        query: { tab: 'deadLetters' },
      } as unknown as RouteLocationNormalized),
    ).toBe('/m/desktop-only')
    expect(resolveMobileTarget(location('/system/status'))).toBe('/m/system/status')
  })
})
