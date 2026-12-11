import { describe, expect, it } from 'vitest'
import {
  aiGuideScene,
  aiJobInstanceIdFromRoute,
  aiPageLabelKey,
  aiPageType,
  aiWorkflowRunIdFromRoute,
} from './aiPageContext'

describe('aiPageType', () => {
  it('allows only reviewed route names', () => {
    expect(aiPageType('job-instance-detail')).toBe('job-instance')
    expect(aiPageType('m-job-detail')).toBe('job-instance')
    expect(aiPageType('m-ops-summary')).toBe('ops-summary')
    expect(aiPageType('m-workflow-viewer')).toBe('workflow-definition')
    expect(aiPageType('m-workflow-run')).toBe('workflow-run')
    expect(aiPageType('observability-trace')).toBe('trace')
    expect(aiPageType('m-files')).toBeUndefined()
    expect(aiPageType('system-parameters')).toBeUndefined()
    expect(aiPageType(null)).toBeUndefined()
  })
})

describe('aiPageLabelKey', () => {
  it('uses a localized page label without changing the request code', () => {
    expect(aiPageLabelKey(aiPageType('m-ops-summary'))).toBe('page.opsSummary.title')
    expect(aiPageLabelKey(aiPageType('m-files'))).toBeUndefined()
  })
})

describe('aiGuideScene 与 aiWorkflowRunIdFromRoute', () => {
  it('为桌面与移动端业务页匹配前端排错场景，并仅从白名单工作流运行详情路由提取正整数 ID', () => {
    expect(aiGuideScene('workflow-run-detail')).toBe('workflow-run')
    expect(aiGuideScene('m-workflow-run')).toBe('workflow-run')
    expect(aiGuideScene('tenant-package-import')).toBe('import-preflight')
    expect(aiGuideScene('m-files')).toBe('files')

    expect(aiWorkflowRunIdFromRoute('workflow-run-detail', { id: '42' })).toBe(42)
    expect(aiWorkflowRunIdFromRoute('m-workflow-run', { id: '108' })).toBe(108)
    expect(aiWorkflowRunIdFromRoute('m-workflow-run', { id: 'abc' })).toBeUndefined()
    expect(aiWorkflowRunIdFromRoute('job-instance-detail', { id: '42' })).toBeUndefined()

    expect(aiJobInstanceIdFromRoute('job-instance-detail', { id: '301' })).toBe(301)
    expect(aiJobInstanceIdFromRoute('m-job-detail', { id: '412' })).toBe(412)
    expect(aiJobInstanceIdFromRoute('m-workflow-run', { id: '412' })).toBeUndefined()
  })
})
