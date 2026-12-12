import { describe, expect, it } from 'vitest'
import zhCN from '@/locales/zh-CN'
import enUS from '@/locales/en-US'
import {
  AI_PAGE_REGISTRY,
  aiGuideScene,
  aiJobInstanceIdFromRoute,
  aiPageLabelKey,
  aiPageType,
  aiWorkflowRunIdFromRoute,
} from './aiPageContext'

function hasLocaleKey(root: Record<string, unknown>, dottedKey: string): boolean {
  let current: unknown = root
  for (const segment of dottedKey.split('.')) {
    if (!current || typeof current !== 'object' || !(segment in current)) {
      return false
    }
    current = (current as Record<string, unknown>)[segment]
  }
  return typeof current === 'string' && current.trim().length > 0
}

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

describe('AI_PAGE_REGISTRY 单一注册表一致性', () => {
  it('每个路由不重复注册、专有 pageType 具备有效双语 labelKey 且所有引导场景均有覆盖', () => {
    const seenRoutes = new Set<string>()
    const seenScenes = new Set<string>()
    for (const entry of AI_PAGE_REGISTRY) {
      expect(entry.routeNames.length).toBeGreaterThan(0)
      seenScenes.add(entry.scene)
      if (entry.pageType) {
        expect(entry.labelKey).toBeTruthy()
        expect(hasLocaleKey(zhCN as unknown as Record<string, unknown>, entry.labelKey!)).toBe(true)
        expect(hasLocaleKey(enUS as unknown as Record<string, unknown>, entry.labelKey!)).toBe(true)
      }
      for (const routeName of entry.routeNames) {
        expect(seenRoutes.has(routeName)).toBe(false)
        seenRoutes.add(routeName)
      }
    }
    expect(seenScenes).toEqual(
      new Set([
        'workflow-run',
        'job-instance',
        'ops-summary',
        'workflow-definition',
        'trace',
        'files',
        'import-preflight',
        'alerts',
        'outbox',
      ]),
    )
  })
})
