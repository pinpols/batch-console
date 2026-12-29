/**
 * 移动端路由巡检期望清单。
 *
 * 由 src/router/mobileRouteInventory.test.ts 对照 src/router/index.ts 的真实路由、重定向、
 * 权限元数据和 mobileMenuAccess 做全量覆盖校验；e2e/ui-invariant-harness.spec.ts 使用同一清单
 * 验证最终落点、正文与底栏权限，避免在测试里另维护一份截断的路由数组。
 */
export type MobileRouteKind = 'page' | 'redirect'
export type MobileRouteMinRole = 'VIEWER' | 'OPERATOR' | 'ADMIN'

export interface MobileRouteExpectation {
  id: string
  /** 页面路由名；重定向条目为空 */
  routeName?: string
  /** 路由表中的完整 path 模式（含动态参数） */
  routePattern: string
  /** 巡检实际访问地址（动态参数已替换为固定夹具 ID） */
  visitPath: string
  kind: MobileRouteKind
  expectedPath: string
  expectedSearch: string
  contentSelector: string
  contentTextKey?: string
  contentText?: string
  /** 对应 router/mobileMenuAccess.ts 的后端菜单路径；allowWithoutMenu 页面为空 */
  menuAccessPath?: string
  minRole?: MobileRouteMinRole
  /** 路由 meta.permissions；存在时必须与路由定义一致 */
  permissions?: readonly string[]
  /** 主 Tab 根页或应高亮的底部 Tab 路径 */
  tabRoot?: string
  dynamicFixture?: string
}

export const MOBILE_TAB_ROOT_PATHS = [
  '/m/ops/summary',
  '/m/alerts',
  '/m/approvals',
  '/m/jobs',
] as const

export const MOBILE_FIXTURES = {
  jobInstanceId: 1001,
  workflowRunId: 7,
  workflowId: 3,
} as const

export const MOBILE_ROUTE_EXPECTATIONS: readonly MobileRouteExpectation[] = [
  {
    id: 'm-home',
    routePattern: '/m',
    visitPath: '/m',
    kind: 'redirect',
    expectedPath: '/m/ops/summary',
    expectedSearch: '',
    contentSelector: '.m-hero',
    contentTextKey: 'mobile.summary.title',
    tabRoot: '/m/ops/summary',
  },
  {
    id: 'm-ops-summary',
    routeName: 'm-ops-summary',
    routePattern: '/m/ops/summary',
    visitPath: '/m/ops/summary',
    kind: 'page',
    expectedPath: '/m/ops/summary',
    expectedSearch: '',
    contentSelector: '.m-hero',
    contentTextKey: 'mobile.summary.title',
    menuAccessPath: '/ops/summary',
    minRole: 'VIEWER',
    tabRoot: '/m/ops/summary',
  },
  {
    id: 'm-approvals',
    routeName: 'm-approvals',
    routePattern: '/m/approvals',
    visitPath: '/m/approvals',
    kind: 'page',
    expectedPath: '/m/approvals',
    expectedSearch: '',
    contentSelector: '.m-header-tabs',
    contentTextKey: 'mobile.approvals.title',
    menuAccessPath: '/approvals',
    minRole: 'OPERATOR',
    permissions: ['ROLE_ADMIN', 'ROLE_TENANT_ADMIN'],
    tabRoot: '/m/approvals',
  },
  {
    id: 'm-catchup',
    routePattern: '/m/catchup',
    visitPath: '/m/catchup',
    kind: 'redirect',
    expectedPath: '/m/approvals',
    expectedSearch: '?tab=catch-up',
    contentSelector: '.m-catchup-panel',
    contentTextKey: 'mobile.approvals.title',
    tabRoot: '/m/approvals',
  },
  {
    id: 'm-alerts',
    routeName: 'm-alerts',
    routePattern: '/m/alerts',
    visitPath: '/m/alerts',
    kind: 'page',
    expectedPath: '/m/alerts',
    expectedSearch: '',
    contentSelector: '.m-tabs',
    contentTextKey: 'mobile.alerts.title',
    menuAccessPath: '/observability/alerts',
    minRole: 'VIEWER',
    tabRoot: '/m/alerts',
  },
  {
    id: 'm-jobs',
    routeName: 'm-jobs',
    routePattern: '/m/jobs',
    visitPath: '/m/jobs',
    kind: 'page',
    expectedPath: '/m/jobs',
    expectedSearch: '',
    contentSelector: '.m-tabs',
    contentTextKey: 'mobile.jobs.title',
    menuAccessPath: '/monitor/job-instances',
    minRole: 'VIEWER',
    tabRoot: '/m/jobs',
  },
  {
    id: 'm-job-detail',
    routeName: 'm-job-detail',
    routePattern: '/m/jobs/:id',
    visitPath: `/m/jobs/${MOBILE_FIXTURES.jobInstanceId}`,
    kind: 'page',
    expectedPath: `/m/jobs/${MOBILE_FIXTURES.jobInstanceId}`,
    expectedSearch: '',
    contentSelector: '.m-card__title',
    contentText: 'JOB_DEMO',
    menuAccessPath: '/monitor/job-instances',
    minRole: 'VIEWER',
    dynamicFixture: 'FIXTURES.instances[0].id = 1001',
  },
  {
    id: 'm-workflow-runs',
    routeName: 'm-workflow-runs',
    routePattern: '/m/workflow-runs',
    visitPath: '/m/workflow-runs',
    kind: 'page',
    expectedPath: '/m/workflow-runs',
    expectedSearch: '',
    contentSelector: '.m-tabs',
    contentTextKey: 'mobile.workflowRuns.title',
    menuAccessPath: '/monitor/workflow-runs',
    minRole: 'VIEWER',
  },
  {
    id: 'm-workflow-run',
    routeName: 'm-workflow-run',
    routePattern: '/m/workflow/run/:id',
    visitPath: `/m/workflow/run/${MOBILE_FIXTURES.workflowRunId}`,
    kind: 'page',
    expectedPath: `/m/workflow/run/${MOBILE_FIXTURES.workflowRunId}`,
    expectedSearch: '',
    contentSelector: '.m-wf-summary',
    contentTextKey: 'mobile.workflowRuns.title',
    menuAccessPath: '/monitor/workflow-runs',
    minRole: 'VIEWER',
    dynamicFixture: 'workflowRunId = 7',
  },
  {
    id: 'm-workflow-viewer',
    routeName: 'm-workflow-viewer',
    routePattern: '/m/workflow/:id',
    visitPath: `/m/workflow/${MOBILE_FIXTURES.workflowId}`,
    kind: 'page',
    expectedPath: `/m/workflow/${MOBILE_FIXTURES.workflowId}`,
    expectedSearch: '',
    contentSelector: '.m-graph',
    contentTextKey: 'mobile.workflowViewer.dag',
    menuAccessPath: '/workflow/definitions',
    minRole: 'VIEWER',
    dynamicFixture: 'workflowId = 3',
  },
  {
    id: 'm-files',
    routeName: 'm-files',
    routePattern: '/m/files',
    visitPath: '/m/files',
    kind: 'page',
    expectedPath: '/m/files',
    expectedSearch: '',
    contentSelector: '.m-tabs[role="group"] .m-tab[aria-pressed="true"]',
    contentTextKey: 'mobile.files.title',
    menuAccessPath: '/files/list',
    minRole: 'VIEWER',
  },
  {
    id: 'm-workers',
    routeName: 'm-workers',
    routePattern: '/m/workers',
    visitPath: '/m/workers',
    kind: 'page',
    expectedPath: '/m/workers',
    expectedSearch: '',
    contentSelector: '.m-tabs',
    contentTextKey: 'mobile.workers.title',
    menuAccessPath: '/workers/management',
    minRole: 'OPERATOR',
  },
  {
    id: 'm-outbox',
    routeName: 'm-outbox',
    routePattern: '/m/outbox',
    visitPath: '/m/outbox',
    kind: 'page',
    expectedPath: '/m/outbox',
    expectedSearch: '',
    contentSelector: '.m-tabs',
    contentTextKey: 'mobile.outbox.title',
    menuAccessPath: '/observability/outbox',
    minRole: 'OPERATOR',
  },
  {
    id: 'm-logs',
    routeName: 'm-logs',
    routePattern: '/m/logs',
    visitPath: '/m/logs',
    kind: 'page',
    expectedPath: '/m/logs',
    expectedSearch: '',
    contentSelector: '.m-filter-row',
    contentTextKey: 'mobile.executionLog.title',
    menuAccessPath: '/observability/queries',
    minRole: 'VIEWER',
  },
  {
    id: 'm-account',
    routeName: 'm-account',
    routePattern: '/m/account',
    visitPath: '/m/account',
    kind: 'page',
    expectedPath: '/m/account',
    expectedSearch: '',
    contentSelector: '.m-settings-row__val',
    contentText: 'ui-harness-admin',
    minRole: 'VIEWER',
  },
  {
    id: 'm-system-status',
    routeName: 'm-system-status',
    routePattern: '/m/system/status',
    visitPath: '/m/system/status',
    kind: 'page',
    expectedPath: '/m/system/status',
    expectedSearch: '',
    contentSelector: '.m-status-hero',
    contentTextKey: 'systemStatus.overall.OPERATIONAL',
    minRole: 'VIEWER',
  },
  {
    id: 'm-desktop-only',
    routeName: 'm-desktop-only',
    routePattern: '/m/desktop-only',
    visitPath: '/m/desktop-only',
    kind: 'page',
    expectedPath: '/m/desktop-only',
    expectedSearch: '',
    contentSelector: '.m-desktop-only',
    contentTextKey: 'mobile.desktopOnly.title',
    minRole: 'VIEWER',
  },
]

/** 独立离线状态壳层与普通路由分开验证：隐藏顶栏和底栏，只保留离线恢复面板。 */
export const MOBILE_STANDALONE_OFFLINE_ENTRY = {
  visitPath: '/m/system/status?offline=1',
  expectedPath: '/m/system/status',
  expectedSearch: '?offline=1',
  contentSelector: '.offline-status',
  contentTextKey: 'systemStatus.overall.OFFLINE',
} as const

export interface MobileRouteCoverageInput {
  routePattern: string
  kind: MobileRouteKind
}

export interface MobileRouteCoverageResult {
  missing: string[]
  extra: string[]
}

/** 比较路由表与巡检清单，返回缺失和多余条目。 */
export function validateMobileRouteCoverage(
  actualRoutes: readonly MobileRouteCoverageInput[],
  expectations: readonly MobileRouteCoverageInput[],
): MobileRouteCoverageResult {
  const actual = new Map(actualRoutes.map((item) => [item.routePattern, item.kind]))
  const expected = new Map(expectations.map((item) => [item.routePattern, item.kind]))
  const missing: string[] = []
  const extra: string[] = []
  for (const [pattern, kind] of actual) {
    const expectedKind = expected.get(pattern)
    if (!expectedKind || expectedKind !== kind) missing.push(pattern)
  }
  for (const [pattern] of expected) {
    if (!actual.has(pattern)) extra.push(pattern)
  }
  return { missing, extra }
}
