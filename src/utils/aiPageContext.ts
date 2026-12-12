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

export interface AiPageRegistryEntry {
  /** 匹配此场景/页面类型的桌面与移动端路由名。 */
  readonly routeNames: readonly string[]
  /** 发往后端实时诊断上下文的专有白名单标识（仅已评审页面配置）。 */
  readonly pageType?: string
  /** 专有页面标题 i18n key（与 pageType 一一对应）。 */
  readonly labelKey?: string
  /** 前端 L1 开场排查问法与快捷引用场景。 */
  readonly scene: AiGuideScene
}

/**
 * AI 页面上下文单一注册表：收敛「路由 → pageType → labelKey → 引导场景」事实源，
 * 避免新增页面时在多张映射表之间漂移。
 */
export const AI_PAGE_REGISTRY: readonly AiPageRegistryEntry[] = [
  {
    routeNames: ['ops-summary', 'm-ops-summary'],
    pageType: 'ops-summary',
    labelKey: 'page.opsSummary.title',
    scene: 'ops-summary',
  },
  {
    routeNames: ['job-definition-detail'],
    pageType: 'job-definition',
    labelKey: 'page.jobsDefinitions.title',
    scene: 'job-instance',
  },
  {
    routeNames: ['job-instance-detail', 'm-job-detail'],
    pageType: 'job-instance',
    labelKey: 'page.monitorJobInstances.title',
    scene: 'job-instance',
  },
  {
    routeNames: ['job-instance-list', 'm-jobs'],
    scene: 'job-instance',
  },
  {
    routeNames: ['workflow-viewer', 'm-workflow-viewer'],
    pageType: 'workflow-definition',
    labelKey: 'page.workflowViewer.title',
    scene: 'workflow-definition',
  },
  {
    routeNames: ['workflow-run-detail', 'm-workflow-run'],
    pageType: 'workflow-run',
    labelKey: 'page.monitorWorkflowRuns.title',
    scene: 'workflow-run',
  },
  {
    routeNames: ['workflow-run-list', 'm-workflow-runs'],
    scene: 'workflow-run',
  },
  {
    routeNames: ['observability-trace'],
    pageType: 'trace',
    labelKey: 'page.observabilityTrace.title',
    scene: 'trace',
  },
  {
    routeNames: ['m-logs'],
    scene: 'trace',
  },
  {
    routeNames: ['file-list', 'file-arrival', 'file-pipeline-obs', 'm-files'],
    scene: 'files',
  },
  {
    routeNames: ['tenant-package-import'],
    scene: 'import-preflight',
  },
  {
    routeNames: ['observability-alerts', 'm-alerts'],
    scene: 'alerts',
  },
  {
    routeNames: ['observability-outbox', 'm-outbox'],
    scene: 'outbox',
  },
] as const

const PAGE_TYPES: Record<string, string> = {}
const PAGE_LABEL_KEYS: Record<string, string> = {}
const GUIDE_SCENES: Record<string, AiGuideScene> = {}

for (const entry of AI_PAGE_REGISTRY) {
  if (entry.pageType && entry.labelKey) {
    PAGE_LABEL_KEYS[entry.pageType] = entry.labelKey
  }
  for (const routeName of entry.routeNames) {
    if (entry.pageType) {
      PAGE_TYPES[routeName] = entry.pageType
    }
    if (routeName !== 'job-definition-detail') {
      GUIDE_SCENES[routeName] = entry.scene
    }
  }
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
