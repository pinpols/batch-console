import { describe, expect, it } from 'vitest'
import {
  buildParentWorkflowRunLocation,
  extractJobInstanceWorkflowProvenance,
  isManagedSingleJobDefinition,
  isPreInstanceManagedWorkflowRun,
} from './jobInstanceProvenance'

describe('jobInstanceProvenance (ADR-048 / §9.6)', () => {
  it('识别工作流节点派发实例（rootTriggerType / EVENT / paramsSnapshot）', () => {
    expect(
      extractJobInstanceWorkflowProvenance({
        triggerType: 'EVENT',
        rootTriggerType: 'SCHEDULED',
        paramsSnapshot: '{"workflowRunId":88,"nodeCode":"STEP_PAY"}',
      }),
    ).toEqual({
      origin: 'workflow',
      workflowRunId: 88,
      nodeCode: 'STEP_PAY',
    })

    expect(
      extractJobInstanceWorkflowProvenance({
        triggerType: 'EVENT',
        rootTriggerType: 'MANUAL',
        paramsSnapshot: '{"effectiveParams":{"bizDate":"2026-12-30"}}',
      }),
    ).toEqual({
      origin: 'workflow',
      workflowRunId: null,
      nodeCode: null,
    })
  })

  it('无 rootTriggerType 且非 EVENT/无 workflowRunId 归类为独立执行，损坏 JSON 不抛错', () => {
    expect(
      extractJobInstanceWorkflowProvenance({
        triggerType: 'MANUAL',
        rootTriggerType: null,
        paramsSnapshot: '{broken-json',
      }),
    ).toEqual({
      origin: 'standalone',
      workflowRunId: null,
      nodeCode: null,
    })
  })

  it('构造父工作流跳转地址时按需携带 nodeCode 以便回退精准定位节点', () => {
    expect(buildParentWorkflowRunLocation(55, 'RUN_SETTLE')).toEqual({
      path: '/monitor/workflow-runs/55',
      query: { nodeCode: 'RUN_SETTLE' },
    })
    expect(buildParentWorkflowRunLocation(55, '')).toEqual({
      path: '/monitor/workflow-runs/55',
    })
  })

  it('仅依据 singleJobDefinitionId 判定受管单作业及未生成作业实例的顶层运行', () => {
    expect(isManagedSingleJobDefinition({ singleJobDefinitionId: 101 })).toBe(true)
    expect(isManagedSingleJobDefinition({ singleJobDefinitionId: null })).toBe(false)
    expect(
      isPreInstanceManagedWorkflowRun(
        { relatedJobInstanceId: null },
        { singleJobDefinitionId: 101 },
      ),
    ).toBe(true)
    expect(
      isPreInstanceManagedWorkflowRun(
        { relatedJobInstanceId: 9001 },
        { singleJobDefinitionId: 101 },
      ),
    ).toBe(false)
    expect(
      isPreInstanceManagedWorkflowRun(
        { relatedJobInstanceId: null },
        { singleJobDefinitionId: null },
      ),
    ).toBe(false)
  })
})
