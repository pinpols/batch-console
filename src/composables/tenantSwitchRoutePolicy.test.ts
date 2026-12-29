import { describe, expect, it } from 'vitest'
import { resolveTenantSwitchNavigation } from './tenantSwitchRoutePolicy'

describe('tenantSwitchRoutePolicy', () => {
  it('租户详情页和设计器切换后回落到目标租户同类列表页', () => {
    expect(resolveTenantSwitchNavigation('/monitor/job-instances/1001', {})).toEqual({
      path: '/monitor/job-instances',
      query: {},
    })
    expect(resolveTenantSwitchNavigation('/monitor/workflow-runs/26718', {})).toEqual({
      path: '/monitor/workflow-runs',
      query: {},
    })
    expect(resolveTenantSwitchNavigation('/workflow/designer/42', {})).toEqual({
      path: '/workflow/definitions',
      query: {},
    })
    expect(resolveTenantSwitchNavigation('/workflow/designer/42/diff/1/2', {})).toEqual({
      path: '/workflow/definitions',
      query: {},
    })
    expect(resolveTenantSwitchNavigation('/m/jobs/1001', {})).toEqual({
      path: '/m/jobs',
      query: {},
    })
    expect(resolveTenantSwitchNavigation('/m/workflow/run/7', {})).toEqual({
      path: '/m/workflow-runs',
      query: {},
    })
    expect(resolveTenantSwitchNavigation('/m/workflow/3', {})).toEqual({
      path: '/m/workflow-runs',
      query: {},
    })
  })

  it('列表页保留任务意图筛选并清除原租户精确对象参数', () => {
    expect(
      resolveTenantSwitchNavigation('/monitor/job-instances', {
        status: 'FAILED',
        bizDate: '2026-12-28',
        exactJobCode: 'TA_DAILY_IMPORT',
        traceId: 'abc123',
        page: '3',
      }),
    ).toEqual({
      path: '/monitor/job-instances',
      query: { status: 'FAILED', bizDate: '2026-12-28' },
    })
    expect(
      resolveTenantSwitchNavigation('/config/management', {
        tab: 'releases',
        id: '102',
      }),
    ).toEqual({
      path: '/config/management',
      query: { tab: 'releases' },
    })
    expect(
      resolveTenantSwitchNavigation('/observability/audit', {
        aggregateType: 'config_release',
        aggregateId: '102',
      }),
    ).toEqual({
      path: '/observability/audit',
      query: { aggregateType: 'config_release' },
    })
    expect(
      resolveTenantSwitchNavigation('/monitor/job-steps', {
        jobInstanceId: '23866',
        status: 'FAILED',
      }),
    ).toEqual({
      path: '/monitor/job-steps',
      query: { status: 'FAILED' },
    })
    expect(
      resolveTenantSwitchNavigation('/files/pipeline-obs', {
        tab: 'pipelines',
        pipelineInstanceId: '9001',
      }),
    ).toEqual({
      path: '/files/pipeline-obs',
      query: { tab: 'pipelines' },
    })
    expect(
      resolveTenantSwitchNavigation('/observability/queries', {
        tab: 'deadLetters',
        deadLetterId: '501',
        workerCode: 'worker-a',
        key: 'daily_report',
      }),
    ).toEqual({
      path: '/observability/queries',
      query: { tab: 'deadLetters' },
    })
  })

  it('无对象上下文的列表页与平台级管理页保持原位不动', () => {
    expect(resolveTenantSwitchNavigation('/monitor/job-instances', { status: 'FAILED' })).toBeNull()
    expect(resolveTenantSwitchNavigation('/system/tenants', { page: '2' })).toBeNull()
    expect(resolveTenantSwitchNavigation('/ops/summary', { tab: 'platform' })).toBeNull()
  })
})
