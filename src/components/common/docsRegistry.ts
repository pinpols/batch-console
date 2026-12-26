/**
 * 上下文文档抽屉 docKey → docPath/title 注册表。
 *
 * 业务侧 `<DocsDrawer doc-key="xxx" />`,只需关心稳定 ID,不硬编码 URL。
 * 新增 doc-key 在这里加一行;path 相对文档站 base(/docs/),不带前导 /。
 */
export interface DocRegistryEntry {
  path: string
  title: string
}

export const DOC_REGISTRY: Record<string, DocRegistryEntry> = {
  'first-tenant-config-quickstart': {
    path: 'internal/backend/runbook/first-tenant-config-quickstart',
    title: '首个租户配置与运行自检',
  },
  'worker-sdk-onboarding': {
    path: 'internal/backend/sdk/onboarding-journey',
    title: '自托管 Worker 接入',
  },
  'adr-009-workflow-param-dsl': {
    path: 'internal/backend/architecture/adr/ADR-009-workflow-param-dsl',
    title: 'ADR-009 Workflow 参数 DSL',
  },
  'adr-002-transactional-outbox': {
    path: 'internal/backend/architecture/adr/ADR-002-transactional-outbox',
    title: 'ADR-002 Transactional Outbox',
  },
  'workflow-dependency-guide': {
    path: 'internal/backend/architecture/workflow-dependency-guide',
    title: 'Workflow 依赖规则',
  },
  'pipeline-vs-workflow-boundary': {
    path: 'internal/backend/architecture/pipeline-vs-workflow-boundary',
    title: 'Pipeline vs Workflow 边界',
  },
  'coding-conventions': {
    path: 'internal/backend/coding-conventions',
    title: '代码规范',
  },
  'ai-assistant-guide': {
    path: 'frontend/user-guide/ai-assistant',
    title: 'AI 助手使用指南',
  },
  'ai-diagnosis-harness-runbook': {
    path: 'internal/backend/runbook/console-ai-diagnosis-harness',
    title: 'Console AI 诊断 Harness 运维手册',
  },
  'worker-deployment-models': {
    path: 'internal/backend/design/worker-deployment-models',
    title: '三层部署定位与 Worker 选型边界',
  },
}

export type DocsTheme = 'light' | 'dark'
export type DocsThemeInput = DocsTheme | 'auto' | 'system'
export type DocsThemeParam = DocsTheme | 'system'

/** 将 light / dark / auto / system 统一解析为文档站可消费的具体明暗值。 */
export function resolveDocsTheme(theme?: DocsThemeInput): DocsTheme | undefined {
  if (!theme) return undefined
  if (theme === 'dark' || theme === 'light') return theme
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }
  return 'light'
}

/**
 * 序列化文档站主题查询参数：显式指定 light/dark 时固定对应明暗，
 * 为 auto/system 时保留 system 跟随模式，确保独立文档页在系统主题变化时仍能自动切换。
 */
export function serializeDocsThemeParam(theme?: DocsThemeInput): DocsThemeParam | undefined {
  if (!theme) return undefined
  if (theme === 'dark' || theme === 'light') return theme
  return 'system'
}

/** 文档站在开发和生产环境都与控制台同源；主题通过查询参数同步给独立文档页面。 */
export function getDocsBase(theme?: DocsThemeInput): string {
  const param = serializeDocsThemeParam(theme)
  return param ? `/docs/?theme=${param}` : '/docs/'
}

export function resolveDocUrl(docKey: string, theme?: DocsThemeInput): string {
  const entry = DOC_REGISTRY[docKey]
  if (!entry) return ''
  const url = `/docs/${entry.path}`
  const param = serializeDocsThemeParam(theme)
  return param ? `${url}?theme=${param}` : url
}
