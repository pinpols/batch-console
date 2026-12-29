/**
 * 租户切换路由与查询参数连续性策略：
 * - 平台级管理页保持原地不动；
 * - 租户对象详情/设计器/查看页自动回落到目标租户的同类列表页（不拿旧对象 ID 查新租户）；
 * - 列表页留在原模块，保留通用任务意图参数（状态、页签、业务日、排序、SLA 等），清除旧租户对象上下文（精确编码、实例 ID、链路 ID、页码等）。
 */

export interface TenantSwitchNavigationTarget {
  path: string
  query: Record<string, string>
}

const PLATFORM_PATH_PREFIXES = ['/system/', '/platform/']

const DETAIL_FALLBACK_RULES: Array<{ pattern: RegExp; fallbackPath: string }> = [
  { pattern: /^\/monitor\/job-instances\/[^/]+$/, fallbackPath: '/monitor/job-instances' },
  { pattern: /^\/monitor\/workflow-runs\/[^/]+$/, fallbackPath: '/monitor/workflow-runs' },
  { pattern: /^\/jobs\/definitions\/[^/]+$/, fallbackPath: '/jobs/definitions' },
  { pattern: /^\/workflow\/designer(\/.*)?$/, fallbackPath: '/workflow/definitions' },
  { pattern: /^\/workflow\/viewer(\/.*)?$/, fallbackPath: '/workflow/definitions' },
  { pattern: /^\/files\/list\/[^/]+$/, fallbackPath: '/files/list' },
  { pattern: /^\/observability\/alerts\/[^/]+$/, fallbackPath: '/observability/alerts' },
  { pattern: /^\/m\/jobs\/[^/]+$/, fallbackPath: '/m/jobs' },
  { pattern: /^\/m\/workflow\/run\/[^/]+$/, fallbackPath: '/m/workflow-runs' },
  { pattern: /^\/m\/workflow\/[^/]+$/, fallbackPath: '/m/workflow-runs' },
  { pattern: /^\/m\/workflows\/[^/]+$/, fallbackPath: '/m/workflow-runs' },
  { pattern: /^\/m\/alerts\/[^/]+$/, fallbackPath: '/m/alerts' },
  { pattern: /^\/m\/files\/[^/]+$/, fallbackPath: '/m/files' },
]

/** 原租户对象级查询参数：切换租户时一律清除，防止误查或空结果。 */
const TENANT_OBJECT_QUERY_KEYS = new Set([
  'id',
  'aggregateId',
  'exactJobCode',
  'jobCode',
  'jobInstanceId',
  'instanceNo',
  'instanceId',
  'pipelineInstanceId',
  'deadLetterId',
  'workerCode',
  'key',
  'traceId',
  'workflowCode',
  'relatedJobCode',
  'workflowDefinitionId',
  'fileId',
  'alertId',
  'editId',
  'action',
  'page',
  'cursor',
  'tenantId',
])

function normalizeQueryString(raw: unknown): string {
  const first = Array.isArray(raw) ? raw[0] : raw
  return typeof first === 'string' ? first.trim() : ''
}

export function resolveTenantSwitchNavigation(
  path: string,
  query: Record<string, unknown> = {},
): TenantSwitchNavigationTarget | null {
  const normalizedPath = path.trim() || '/'

  // 平台级管理页保持当前视图与参数
  if (PLATFORM_PATH_PREFIXES.some((prefix) => normalizedPath.startsWith(prefix))) {
    return null
  }
  if (normalizedPath === '/ops/summary' && normalizeQueryString(query.tab) === 'platform') {
    return null
  }

  // 租户对象详情/设计器/查看页：回落到目标租户同类列表页
  for (const rule of DETAIL_FALLBACK_RULES) {
    if (rule.pattern.test(normalizedPath)) {
      return { path: rule.fallbackPath, query: {} }
    }
  }

  // 列表页：检查是否携带原租户对象上下文参数，若有则剥离并保留任务意图参数
  let removedAny = false
  const cleanedQuery: Record<string, string> = {}
  for (const [key, value] of Object.entries(query)) {
    if (TENANT_OBJECT_QUERY_KEYS.has(key)) {
      if (value !== undefined && value !== null && value !== '') {
        removedAny = true
      }
      continue
    }
    const text = normalizeQueryString(value)
    if (text) cleanedQuery[key] = text
  }

  if (!removedAny) return null
  return { path: normalizedPath, query: cleanedQuery }
}
