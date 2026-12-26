import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  DOC_REGISTRY,
  getDocsBase,
  resolveDocsTheme,
  resolveDocUrl,
  serializeDocsThemeParam,
} from './docsRegistry'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('DOC_REGISTRY', () => {
  it('每个 docKey 对应 path + title 完整,path 不带前导斜杠', () => {
    for (const [key, entry] of Object.entries(DOC_REGISTRY)) {
      expect(entry.path, `${key}.path`).toBeTruthy()
      expect(entry.title, `${key}.title`).toBeTruthy()
      expect(entry.path.startsWith('/'), `${key} path 不应以 / 开头`).toBe(false)
    }
  })

  it('包含核心架构和新手引导 doc-key', () => {
    const expected = [
      'first-tenant-config-quickstart',
      'worker-sdk-onboarding',
      'adr-009-workflow-param-dsl',
      'adr-002-transactional-outbox',
      'workflow-dependency-guide',
      'pipeline-vs-workflow-boundary',
      'coding-conventions',
    ]
    for (const k of expected) {
      expect(DOC_REGISTRY[k]).toBeDefined()
    }
  })

  it('docKey 全为 kebab-case(避免 camelCase / snake_case 混用)', () => {
    for (const k of Object.keys(DOC_REGISTRY)) {
      expect(k).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    }
  })
})

describe('resolveDocUrl', () => {
  it('未知 docKey 返回空字符串(避免 iframe 加载未定义页)', () => {
    expect(resolveDocUrl('nope-not-registered')).toBe('')
  })

  it('已知 docKey 返回 base + path 完整 URL（内部文档落在 /docs/internal/，公开指南落在 /docs/frontend/user-guide/）', () => {
    expect(resolveDocUrl('adr-009-workflow-param-dsl')).toBe(
      '/docs/internal/backend/architecture/adr/ADR-009-workflow-param-dsl',
    )
    expect(resolveDocUrl('ai-assistant-guide')).toBe('/docs/frontend/user-guide/ai-assistant')
  })

  it('开发和生产环境均使用同源路径', () => {
    const url = resolveDocUrl('coding-conventions')
    expect(url).toBe('/docs/internal/backend/coding-conventions')
  })

  it('显式 dark / light 固定查询参数，auto / system 保留跟随系统模式', () => {
    expect(getDocsBase('dark')).toBe('/docs/?theme=dark')
    expect(getDocsBase('light')).toBe('/docs/?theme=light')
    expect(serializeDocsThemeParam('auto')).toBe('system')
    expect(serializeDocsThemeParam('system')).toBe('system')
    expect(getDocsBase('auto')).toBe('/docs/?theme=system')
    expect(getDocsBase('system')).toBe('/docs/?theme=system')
    expect(resolveDocUrl('ai-assistant-guide', 'system')).toBe(
      '/docs/frontend/user-guide/ai-assistant?theme=system',
    )
    expect(resolveDocUrl('ai-assistant-guide', 'dark')).toBe(
      '/docs/frontend/user-guide/ai-assistant?theme=dark',
    )
    vi.stubGlobal('window', {
      matchMedia: vi.fn().mockReturnValue({ matches: true }),
    })
    expect(resolveDocsTheme('auto')).toBe('dark')
    vi.stubGlobal('window', {
      matchMedia: vi.fn().mockReturnValue({ matches: false }),
    })
    expect(resolveDocsTheme('auto')).toBe('light')
  })
})
