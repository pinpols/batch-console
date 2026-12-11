const PAGE_TYPES: Record<string, string> = {
  'ops-summary': 'ops-summary',
  'm-ops-summary': 'ops-summary',
  'job-definition-detail': 'job-definition',
  'job-instance-detail': 'job-instance',
  'm-job-detail': 'job-instance',
  'workflow-viewer': 'workflow-definition',
  'm-workflow-viewer': 'workflow-definition',
  'workflow-run-detail': 'workflow-run',
  'm-workflow-run': 'workflow-run',
  'observability-trace': 'trace',
}

const PAGE_LABEL_KEYS: Record<string, string> = {
  'ops-summary': 'page.opsSummary.title',
  'job-definition': 'page.jobsDefinitions.title',
  'job-instance': 'page.monitorJobInstances.title',
  'workflow-definition': 'page.workflowViewer.title',
  'workflow-run': 'page.monitorWorkflowRuns.title',
  trace: 'page.observabilityTrace.title',
}

export type AiGuideScene =
  | 'workflow-run'
  | 'job-instance'
  | 'ops-summary'
  | 'workflow-definition'
  | 'trace'
  | 'files'
  | 'import-preflight'
  | 'alerts'
  | 'outbox'

const GUIDE_SCENES: Record<string, AiGuideScene> = {
  'workflow-run-detail': 'workflow-run',
  'm-workflow-run': 'workflow-run',
  'workflow-run-list': 'workflow-run',
  'm-workflow-runs': 'workflow-run',
  'job-instance-detail': 'job-instance',
  'm-job-detail': 'job-instance',
  'job-instance-list': 'job-instance',
  'm-jobs': 'job-instance',
  'ops-summary': 'ops-summary',
  'm-ops-summary': 'ops-summary',
  'workflow-viewer': 'workflow-definition',
  'm-workflow-viewer': 'workflow-definition',
  'observability-trace': 'trace',
  'm-logs': 'trace',
  'file-list': 'files',
  'file-arrival': 'files',
  'file-pipeline-obs': 'files',
  'm-files': 'files',
  'tenant-package-import': 'import-preflight',
  'observability-alerts': 'alerts',
  'm-alerts': 'alerts',
  'observability-outbox': 'outbox',
  'm-outbox': 'outbox',
}

export function aiPageType(routeName: unknown): string | undefined {
  return typeof routeName === 'string' ? PAGE_TYPES[routeName] : undefined
}

export function aiPageLabelKey(pageType: string | undefined): string | undefined {
  return pageType ? PAGE_LABEL_KEYS[pageType] : undefined
}

const NON_CONSOLE_AI_ROUTES = new Set([
  'ai-chat',
  'login',
  'not-found',
  'maintenance',
  'docs-unavailable',
  'setup-initial-tenant',
])

/**
 * 为任意业务路由生成可随 `pageContext.pageType` 发送的页面标识（≤ 64 字符）：
 * - 优先使用带实时诊断卡的专有白名单标识（`aiPageType`）；
 * - 其余受认证控制台页面回退为路由名，确保所有界面均支持「当前页面」模式与功能咨询。
 */
export function aiEffectivePageType(routeName: unknown): string | undefined {
  const specialized = aiPageType(routeName)
  if (specialized) return specialized
  if (typeof routeName !== 'string') return undefined
  const normalized = routeName.trim()
  if (!normalized || NON_CONSOLE_AI_ROUTES.has(normalized)) return undefined
  return normalized.slice(0, 64)
}

/** 解析当前路由的可读页面标题（优先专有页面 i18n，再走 `page.<pathKey>.title`，最后回退 `meta.title`）。 */
export function resolveAiRoutePageLabel(
  route: { name?: unknown; meta?: Record<string, unknown> },
  i18n: { exists: (key: string) => boolean; translate: (key: string) => string },
): string {
  const specializedKey = aiPageLabelKey(aiPageType(route.name))
  if (specializedKey && i18n.exists(specializedKey)) {
    return i18n.translate(specializedKey)
  }
  const pathKey = typeof route.meta?.pathKey === 'string' ? route.meta.pathKey.trim() : ''
  if (pathKey) {
    const titleKey = `page.${pathKey}.title`
    if (i18n.exists(titleKey)) return i18n.translate(titleKey)
  }
  const metaTitle = typeof route.meta?.title === 'string' ? route.meta.title.trim() : ''
  if (metaTitle) return metaTitle
  return typeof route.name === 'string' ? route.name : ''
}

/** 仅用于前端 L1 开场排查问法匹配，不扩大发往后端的 pageType 白名单。 */
export function aiGuideScene(routeName: unknown): AiGuideScene | undefined {
  return typeof routeName === 'string' ? GUIDE_SCENES[routeName] : undefined
}

/** 从已解析的白名单工作流运行详情路由参数中提取运行实例 ID，禁止从任意 query 或 DOM 抓取。 */
export function aiWorkflowRunIdFromRoute(
  routeName: unknown,
  params: Record<string, unknown> | undefined,
): number | undefined {
  if (routeName !== 'workflow-run-detail' && routeName !== 'm-workflow-run') return undefined
  return parsePositiveRouteId(params?.id)
}

/** 从已解析的白名单作业实例详情路由参数中提取作业实例 ID。 */
export function aiJobInstanceIdFromRoute(
  routeName: unknown,
  params: Record<string, unknown> | undefined,
): number | undefined {
  if (routeName !== 'job-instance-detail' && routeName !== 'm-job-detail') return undefined
  return parsePositiveRouteId(params?.id)
}

function parsePositiveRouteId(value: unknown): number | undefined {
  const raw = Array.isArray(value) ? value[0] : value
  const parsed = Number(raw)
  if (!Number.isInteger(parsed) || parsed <= 0) return undefined
  return parsed
}
