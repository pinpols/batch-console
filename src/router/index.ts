import { ROUTE_PATHS } from '@/constants/routes'
import {
  createRouter,
  createWebHistory,
  type RouteLocationNormalized,
  type RouteRecordRaw,
} from 'vue-router'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import { usePermissionStore } from '@/stores/permission'
import { useRouteProgressStore } from '@/stores/routeProgress'
import { ElMessage } from 'element-plus'
import { logError, logRoute } from '@/utils/logger'
import { isMobile } from '@/layout-mobile/composables/useMobileDetect'
import { applyPageMetaToRoutes } from '@/constants/pageMeta'
import { AUTHORITY_ROLES } from '@/constants/role'
import { i18n } from '@/locales'
import type { Role } from '@/types'
import { offlineStatusRedirect, permissionFallback } from './permissionFallback'
import { resolveAuthenticatedLoginRedirect } from './loginGuard'
import { mobileMenuAccess } from './mobileMenuAccess'
import { installRouterErrorHandler } from './errorHandler'
import { beginRouteTaskPerformance } from '@/utils/taskPerformance'

import {
  legacyMobileWorkflowRunRedirect,
  MOBILE_AUTO_REDIRECT_PATHS,
  MOBILE_HOME,
  resolveMobileTarget,
} from './mobileDeepLinks'

export { legacyMobileWorkflowRunRedirect, resolveMobileTarget } from './mobileDeepLinks'

export const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/login/Login.vue'),
    meta: { requiresAuth: false },
  },
  {
    path: '/',
    component: () => import('@/layout/DefaultLayout.vue'),
    meta: { requiresAuth: true },
    redirect: { path: ROUTE_PATHS.opsSummary, query: { tab: 'daily' } },
    children: [
      {
        path: 'ops/summary',
        name: 'ops-summary',
        component: () => import('@/views/ops/OpsSummary.vue'),
        meta: {
          activeMenu: ROUTE_PATHS.opsSummary,
          minRole: 'VIEWER',
          // 应用入口/首页:不展示返回按钮(向"上层"无可去)
          hideBackButton: true,
        },
      },
      {
        path: 'approvals',
        name: 'approvals',
        component: () => import('@/views/approvals/ApprovalList.vue'),
        meta: {
          activeMenu: '/approvals',
          minRole: 'OPERATOR',
          permissions: [AUTHORITY_ROLES.ADMIN, AUTHORITY_ROLES.TENANT_ADMIN],
        },
      },
      {
        path: 'config/releases',
        name: 'config-releases',
        component: () => import('@/views/config/ConfigReleaseList.vue'),
        meta: {
          activeMenu: '/config/releases',
          minRole: 'VIEWER',
          permissions: [
            AUTHORITY_ROLES.ADMIN,
            AUTHORITY_ROLES.TENANT_ADMIN,
            AUTHORITY_ROLES.AUDITOR,
          ],
        },
      },
      {
        path: 'config/tenant-package',
        name: 'tenant-package-import',
        component: () => import('@/views/config/TenantPackageImportWizard.vue'),
        meta: {
          activeMenu: '/config/tenant-package',
          minRole: 'OPERATOR',
        },
      },
      {
        path: 'reports',
        name: 'reports',
        component: () => import('@/views/reports/ReportExportHub.vue'),
        meta: {
          activeMenu: '/reports',
          minRole: 'VIEWER',
        },
      },
      {
        path: 'ops/custom-task-types',
        redirect: (to: RouteLocationNormalized) => ({
          path: '/workers/management',
          query: { ...to.query, tab: 'customTaskTypes' },
        }),
      } as RouteRecordRaw,
      {
        path: 'ops/worker-fingerprints',
        redirect: (to: RouteLocationNormalized) => ({
          path: '/workers/management',
          query: { ...to.query, tab: 'fingerprints' },
        }),
      } as RouteRecordRaw,
      {
        path: 'ops/capacity-profile',
        redirect: (to: RouteLocationNormalized) => ({
          path: '/observability/usage',
          query: { ...to.query, tab: 'capacity' },
        }),
      } as RouteRecordRaw,
      {
        path: 'ops/asset-freshness',
        redirect: (to: RouteLocationNormalized) => ({
          path: '/observability/job-monitoring-policies',
          query: { ...to.query, tab: 'freshness' },
        }),
      } as RouteRecordRaw,
      {
        path: 'system/atomic-task-types',
        name: 'atomic-task-types',
        component: () => import('@/views/system/AtomicTaskTypeCenter.vue'),
        meta: {
          activeMenu: '/system/atomic-task-types',
          minRole: 'OPERATOR',
        },
      },
      { path: 'files', redirect: '/files/list' },
      {
        path: 'files/list',
        name: 'file-list',
        component: () => import('@/views/file-center/FileList.vue'),
        meta: {
          activeMenu: '/files/list',
          minRole: 'VIEWER',
        },
      },
      {
        path: 'files/templates',
        name: 'file-template-list',
        component: () => import('@/views/file-center/FileTemplateList.vue'),
        meta: {
          activeMenu: '/files/templates',
          minRole: 'VIEWER',
          permissions: [
            AUTHORITY_ROLES.ADMIN,
            AUTHORITY_ROLES.TENANT_ADMIN,
            AUTHORITY_ROLES.AUDITOR,
          ],
          mode: 'all',
        },
      },
      {
        path: 'files/channels',
        name: 'file-channel-list',
        component: () => import('@/views/file-center/FileTemplateList.vue'),
        meta: {
          activeMenu: '/files/channels',
          menuAccessFallbacks: ['/files/templates'],
          minRole: 'VIEWER',
          permissions: [
            AUTHORITY_ROLES.ADMIN,
            AUTHORITY_ROLES.TENANT_ADMIN,
            AUTHORITY_ROLES.AUDITOR,
          ],
          mode: 'channels',
        },
      },
      {
        path: 'files/arrival-groups',
        name: 'file-arrival',
        component: () => import('@/views/file-center/ArrivalGroupList.vue'),
        meta: {
          activeMenu: '/files/arrival-groups',
          minRole: 'VIEWER',
        },
      },
      {
        path: 'files/pipeline-obs',
        name: 'file-pipeline-obs',
        component: () => import('@/views/file-center/FilePipelineObservability.vue'),
        meta: {
          activeMenu: '/files/pipeline-obs',
          minRole: 'VIEWER',
        },
      },
      {
        path: 'jobs/definitions',
        name: 'job-definitions',
        component: () => import('@/views/job/JobDefinitionList.vue'),
        meta: {
          activeMenu: '/jobs/definitions',
          minRole: 'VIEWER',
        },
      },
      {
        path: 'jobs/definitions/new',
        name: 'job-definition-wizard',
        component: () => import('@/views/job/JobDefinitionWizard.vue'),
        meta: {
          title: '新建作业',
          // 向导提交走 /api/console/jobs/bundle/create，后端仅平台管理员可用
          activeMenu: '/jobs/definitions',
          minRole: 'OPERATOR',
          permissions: [AUTHORITY_ROLES.ADMIN],
        },
      },
      {
        path: 'jobs/definitions/:id',
        name: 'job-definition-detail',
        component: () => import('@/views/job/JobDefinitionDetail.vue'),
        meta: {
          title: '作业详情',
          activeMenu: '/jobs/definitions',
          minRole: 'VIEWER',
        },
      },
      {
        path: 'workflow/definitions',
        name: 'workflow-definitions',
        component: () => import('@/views/workflow/WorkflowDefinitionList.vue'),
        meta: {
          activeMenu: '/workflow/definitions',
          minRole: 'VIEWER',
        },
      },
      {
        path: 'workflow/viewer/:id',
        name: 'workflow-viewer',
        component: () => import('@/views/workflow/WorkflowMermaidViewer.vue'),
        meta: {
          title: '工作流图',
          activeMenu: '/workflow/definitions',
          minRole: 'VIEWER',
        },
      },
      {
        // Workflow DAG 编辑器：:id 可选，空 = 新建；保存走后端接口 + 单人锁。
        path: 'workflow/designer/:id?',
        name: 'workflow-designer',
        component: () => import('@/views/workflow/designer/WorkflowDesigner.vue'),
        meta: {
          title: '工作流设计器',
          activeMenu: '/workflow/designer',
          minRole: 'OPERATOR',
        },
      },
      {
        // Workflow 版本对比。两侧快照都存在时才生成差异，
        // 历史版本不可用时显式告知用户，不降级为“当前版本对空”。
        path: 'workflow/designer/:id/diff/:fromVersion/:toVersion',
        name: 'workflow-designer-diff',
        component: () => import('@/views/workflow/designer/diff/WorkflowDesignerDiff.vue'),
        meta: {
          title: '工作流版本对比',
          activeMenu: '/workflow/designer',
          minRole: 'VIEWER',
        },
      },
      {
        path: 'monitor/instances',
        redirect: () => (isMobile() ? '/m/jobs' : ROUTE_PATHS.jobInstances),
      },
      {
        path: 'runs',
        redirect: (to: RouteLocationNormalized) => ({
          path: ROUTE_PATHS.jobInstances,
          query: { ...to.query },
        }),
      } as RouteRecordRaw,
      {
        path: 'monitor/job-instances',
        name: 'job-instance-list',
        component: () => import('@/views/monitor/JobInstanceList.vue'),
        meta: {
          activeMenu: ROUTE_PATHS.jobInstances,
          minRole: 'VIEWER',
        },
      },
      {
        path: 'monitor/job-instances/:id',
        name: 'job-instance-detail',
        component: () => import('@/views/monitor/JobInstanceDetail.vue'),
        meta: {
          title: '作业实例详情',
          activeMenu: ROUTE_PATHS.jobInstances,
          minRole: 'VIEWER',
        },
      },
      {
        path: 'monitor/job-instances/:id/partitions',
        name: 'partition-view',
        redirect: (to) => ({
          path: `/monitor/job-instances/${String(to.params.id ?? '')}`,
          query: { ...to.query, tab: 'partitions' },
        }),
        meta: {
          title: '作业分片',
          activeMenu: ROUTE_PATHS.jobInstances,
          minRole: 'VIEWER',
        },
      },
      {
        path: 'monitor/job-steps',
        name: 'job-step-list',
        component: () => import('@/views/monitor/JobStepInstanceList.vue'),
        meta: {
          activeMenu: '/monitor/job-steps',
          minRole: 'VIEWER',
        },
      },
      {
        path: 'monitor/workflow-runs',
        name: 'workflow-run-list',
        component: () => import('@/views/monitor/WorkflowRunList.vue'),
        meta: {
          activeMenu: '/monitor/workflow-runs',
          minRole: 'VIEWER',
        },
      },
      {
        path: 'monitor/workflow-runs/:id',
        name: 'workflow-run-detail',
        component: () => import('@/views/monitor/WorkflowRunDetail.vue'),
        meta: {
          title: '工作流运行详情',
          activeMenu: '/monitor/workflow-runs',
          minRole: 'VIEWER',
        },
      },
      // 执行日志已合到"综合查询"的 ExecutionLogs Tab,顶级 /logs 撤掉。
      // route 保留 redirect 兼容旧书签。函数式 redirect 透传 query(traceId 等)。
      // 函数式 redirect:透传原 query(traceId 等),并强制带 tab=executionLogs。
      // 整条 route 标 as RouteRecordRaw 避免 vue-router 严格类型上的 union 投影问题。
      {
        path: 'logs',
        redirect: (to: RouteLocationNormalized) => ({
          path: '/observability/queries',
          query: { ...to.query, tab: 'executionLogs' },
        }),
      } as RouteRecordRaw,
      { path: 'alerts', redirect: '/observability/alerts' },
      { path: 'alerts/list', redirect: '/observability/alerts' },
      {
        path: 'observability/job-monitoring-policies',
        name: 'job-monitoring-policies',
        component: () => import('@/views/observability/AlertPolicyCenter.vue'),
        meta: {
          activeMenu: '/observability/job-monitoring-policies',
          menuAccessFallbacks: ['/ops/asset-freshness'],
          minRole: 'OPERATOR',
        },
      },
      {
        path: 'observability/alerts',
        name: 'observability-alerts',
        component: () => import('@/views/observability/AlertList.vue'),
        meta: {
          activeMenu: '/observability/alerts',
          minRole: 'VIEWER',
        },
      },
      {
        path: 'observability/alert-routings',
        name: 'observability-alert-routings',
        component: () => import('@/views/observability/AlertRoutingPanel.vue'),
        meta: {
          activeMenu: '/observability/alerts',
          minRole: 'OPERATOR',
        },
      },
      {
        path: 'observability/trace',
        name: 'observability-trace',
        component: () => import('@/views/observability/TraceDiagnostic.vue'),
        meta: {
          activeMenu: '/observability/trace',
          minRole: 'VIEWER',
        },
      },
      {
        path: 'observability/lineage',
        name: 'observability-lineage',
        component: () => import('@/views/observability/LineageEvidence.vue'),
        meta: {
          activeMenu: '/observability/lineage',
          minRole: 'VIEWER',
        },
      },
      {
        path: 'observability/audit',
        name: 'observability-audit',
        component: () => import('@/views/observability/AuditCenter.vue'),
        meta: {
          activeMenu: '/observability/audit',
          menuAccessFallbacks: ['/observability/audits', '/observability/operation-audits'],
          minRole: 'VIEWER',
          permissions: [
            AUTHORITY_ROLES.ADMIN,
            AUTHORITY_ROLES.TENANT_ADMIN,
            AUTHORITY_ROLES.AUDITOR,
          ],
        },
      },
      {
        path: 'observability/audits',
        redirect: (to: RouteLocationNormalized) => ({
          path: '/observability/audit',
          query: { ...to.query, tab: 'file' },
        }),
      } as RouteRecordRaw,
      {
        path: 'observability/operation-audits',
        redirect: (to: RouteLocationNormalized) => ({
          path: '/observability/audit',
          query: { ...to.query, tab: 'operation' },
        }),
      } as RouteRecordRaw,
      {
        path: 'observability/usage',
        name: 'observability-usage',
        component: () => import('@/views/observability/UsageAnalyticsCenter.vue'),
        meta: {
          activeMenu: '/observability/usage',
          menuAccessFallbacks: ['/ops/capacity-profile'],
          minRole: 'VIEWER',
        },
      },
      {
        path: 'observability/outbox',
        name: 'observability-outbox',
        component: () => import('@/views/observability/OutboxList.vue'),
        meta: {
          activeMenu: '/observability/outbox',
          minRole: 'OPERATOR',
        },
      },
      { path: 'workers', redirect: '/workers/management' },
      {
        path: 'workers/management',
        name: 'worker-management',
        component: () => import('@/views/worker/WorkerManagement.vue'),
        meta: {
          activeMenu: '/workers/management',
          minRole: 'OPERATOR',
        },
      },
      {
        path: 'workers/my-workers',
        name: 'my-workers',
        component: () => import('@/views/worker/MyWorkers.vue'),
        meta: {
          title: '我的 Worker',
          activeMenu: '/workers/my-workers',
          minRole: 'VIEWER',
        },
      },
      { path: 'workers/list', redirect: '/workers/management' },
      { path: 'workers/channels', redirect: '/workers/management' },
      {
        path: 'scheduler/snapshot',
        name: 'scheduler-snapshot',
        component: () => import('@/views/scheduler/SchedulerSnapshot.vue'),
        meta: {
          activeMenu: ROUTE_PATHS.schedulerSnapshot,
          minRole: 'VIEWER',
        },
      },
      {
        path: 'scheduler/batch-days',
        name: 'batch-day-list',
        component: () => import('@/views/scheduler/BatchDayList.vue'),
        meta: {
          activeMenu: '/scheduler/batch-days',
          minRole: 'VIEWER',
        },
      },
      {
        path: 'scheduler/batch-days/:bizDate',
        name: 'batch-day-window',
        component: () => import('@/views/scheduler/BatchDayWindow.vue'),
        meta: {
          title: '批次日详情',
          activeMenu: '/scheduler/batch-days',
          minRole: 'VIEWER',
        },
      },
      // Catch-up 审批已合并到 /approvals?tab=catch-up;旧链接 redirect 兼容
      { path: 'scheduler/catch-up-approvals', redirect: '/approvals?tab=catch-up' },
      {
        path: 'governance/quota',
        name: 'quota-panel',
        component: () => import('@/views/governance/QuotaPanel.vue'),
        meta: {
          activeMenu: '/governance/quota',
          // 后端 /api/console/quota-policies 仅平台管理员可用，租户管理员进入只会 403
          minRole: 'ADMIN',
        },
      },
      {
        path: 'governance/queues',
        name: 'queue-config',
        component: () => import('@/views/governance/QueueConfig.vue'),
        meta: {
          activeMenu: '/governance/queues',
          minRole: 'ADMIN',
          mode: 'queues',
        },
      },
      {
        path: 'governance/windows',
        name: 'governance-windows',
        component: () => import('@/views/governance/QueueConfig.vue'),
        meta: {
          activeMenu: '/governance/windows',
          menuAccessFallbacks: ['/governance/queues'],
          minRole: 'ADMIN',
          mode: 'windows',
        },
      },
      {
        path: 'governance/calendars',
        name: 'governance-calendars',
        component: () => import('@/views/governance/QueueConfig.vue'),
        meta: {
          activeMenu: '/governance/calendars',
          menuAccessFallbacks: ['/governance/queues'],
          minRole: 'OPERATOR',
          permissions: [AUTHORITY_ROLES.ADMIN, AUTHORITY_ROLES.TENANT_ADMIN],
          mode: 'calendars',
        },
      },
      {
        path: 'system/tenants',
        name: 'tenant-list',
        component: () => import('@/views/system/TenantList.vue'),
        meta: {
          activeMenu: '/system/tenants',
          minRole: 'OPERATOR',
        },
      },
      {
        path: 'system/user-accounts',
        name: 'user-account-list',
        component: () => import('@/views/system/UserAccountList.vue'),
        meta: {
          activeMenu: '/system/user-accounts',
          minRole: 'OPERATOR',
          permissions: [AUTHORITY_ROLES.ADMIN, AUTHORITY_ROLES.TENANT_ADMIN],
        },
      },
      {
        path: 'system/users',
        redirect: (to: RouteLocationNormalized) => ({
          path: '/system/me',
          query: { ...to.query, tab: 'permissions' },
        }),
      } as RouteRecordRaw,
      {
        path: 'system/settings',
        name: 'platform-settings',
        component: () => import('@/views/system/PlatformSettingsHub.vue'),
        meta: {
          activeMenu: '/system/settings',
          menuAccessFallbacks: [
            '/system/parameters',
            '/system/tags',
            '/system/atomic-task-types',
            '/system/maintenance',
            '/ops/shard-catalog',
          ],
          minRole: 'OPERATOR',
        },
      },
      {
        // 自助账号 / 改密码 — 所有登录角色都可访问。
        path: 'system/me',
        name: 'my-account',
        component: () => import('@/views/system/MyAccount.vue'),
        meta: {
          activeMenu: '/system/me',
        },
      },
      {
        path: 'system/ai-chat',
        name: 'ai-chat',
        component: () => import('@/views/system/AiChat.vue'),
        meta: {
          activeMenu: '/system/ai-chat',
          minRole: 'VIEWER',
          capabilities: ['AI_ASSISTANT_USE'],
        },
      },
      {
        path: 'system/ai-chat/shared/:shareToken',
        name: 'ai-chat-shared',
        component: () => import('@/views/system/AiSharedConversation.vue'),
        meta: {
          title: '分享的 AI 会话',
          activeMenu: '/system/ai-chat',
          hidden: true,
          minRole: 'VIEWER',
          capabilities: ['AI_ASSISTANT_USE'],
        },
      },
      {
        path: 'system/api-keys',
        name: 'api-key-list',
        component: () => import('@/views/system/ApiKeyList.vue'),
        meta: {
          activeMenu: '/system/api-keys',
          minRole: 'VIEWER',
          permissions: [
            AUTHORITY_ROLES.ADMIN,
            AUTHORITY_ROLES.TENANT_ADMIN,
            AUTHORITY_ROLES.TENANT_USER,
          ],
        },
      },
      {
        path: 'system/triggers',
        name: 'trigger-list',
        component: () => import('@/views/system/TriggerList.vue'),
        meta: {
          activeMenu: '/system/triggers',
          minRole: 'OPERATOR',
        },
      },
      {
        path: 'system/parameters',
        name: 'system-parameters',
        component: () => import('@/views/system/SystemParameterList.vue'),
        meta: {
          activeMenu: '/system/parameters',
          minRole: 'ADMIN',
        },
      },
      {
        path: 'system/maintenance',
        name: 'system-maintenance',
        component: () => import('@/views/system/MaintenanceSettings.vue'),
        meta: {
          activeMenu: '/system/maintenance',
          menuAccessFallbacks: ['/system/parameters'],
          minRole: 'ADMIN',
          permissions: [AUTHORITY_ROLES.ADMIN],
        },
      },
      {
        path: 'system/status',
        name: 'system-status',
        component: () => import('@/views/system/SystemStatusPage.vue'),
        meta: {
          title: '服务状态',
          description: '查看平台控制面、执行器集群与基础设施的实时健康状态与近期状态变更。',
          activeMenu: '/system/status',
          minRole: 'VIEWER',
        },
      },
      { path: 'system/webhooks', redirect: '/system/notifications' },
      {
        path: 'system/tags',
        name: 'tag-management',
        component: () => import('@/views/system/TagManagement.vue'),
        meta: {
          activeMenu: '/system/tags',
          minRole: 'OPERATOR',
        },
      },
      {
        path: 'system/event-catalog',
        redirect: (to: RouteLocationNormalized) => ({
          path: '/system/notifications',
          query: { ...to.query, tab: 'eventCatalog' },
        }),
      } as RouteRecordRaw,
      {
        path: 'config/management',
        name: 'config-management',
        component: () => import('@/views/system/ConfigManagement.vue'),
        meta: {
          activeMenu: '/config/management',
          minRole: 'VIEWER',
          permissions: [
            AUTHORITY_ROLES.ADMIN,
            AUTHORITY_ROLES.TENANT_ADMIN,
            AUTHORITY_ROLES.AUDITOR,
          ],
        },
      },
      {
        path: 'config/change-logs',
        redirect: (to: RouteLocationNormalized) => ({
          path: '/config/management',
          query: { ...to.query, tab: 'logs' },
        }),
      } as RouteRecordRaw,
      {
        path: 'config/sync',
        redirect: (to: RouteLocationNormalized) => ({
          path: '/config/management',
          query: { ...to.query, tab: 'sync' },
        }),
      } as RouteRecordRaw,
      {
        path: 'ops/diagnostic',
        name: 'ops-diagnostic',
        component: () => import('@/views/ops/OpsDiagnostic.vue'),
        meta: {
          activeMenu: '/ops/diagnostic',
          minRole: 'ADMIN',
        },
      },
      {
        path: 'ops/shard-catalog',
        name: 'shard-catalog',
        component: () => import('@/views/ops/ShardManagementCenter.vue'),
        meta: {
          activeMenu: '/ops/shard-catalog',
          menuAccessFallbacks: ['/ops/tenant-placements'],
          minRole: 'ADMIN',
        },
      },
      {
        path: 'ops/tenant-placements',
        redirect: (to: RouteLocationNormalized) => ({
          path: '/ops/shard-catalog',
          query: { ...to.query, tab: 'placements' },
        }),
      } as RouteRecordRaw,
      { path: 'ops/toolbox', redirect: '/ops/diagnostic' },
      { path: 'system/cluster-diagnostic', redirect: '/ops/diagnostic' },
      {
        path: 'ops/batch-day-replay',
        name: 'batch-day-replay',
        component: () => import('@/components/ops/BatchDayReplay.vue'),
        meta: {
          activeMenu: '/ops/batch-day-replay',
          // TENANT_ADMIN 可以提交+查看(本租户),ADMIN 可以审批
          minRole: 'OPERATOR',
        },
      },
      {
        path: 'system/notifications',
        name: 'notification-management',
        component: () => import('@/views/system/NotificationManagement.vue'),
        meta: {
          activeMenu: '/system/notifications',
          menuAccessFallbacks: ['/system/event-catalog'],
          minRole: 'VIEWER',
        },
      },
      {
        path: 'observability/queries',
        name: 'observability-queries',
        component: () => import('@/views/observability/ObservabilityQueryTabs.vue'),
        meta: {
          activeMenu: '/observability/queries',
          minRole: 'VIEWER',
        },
      },
      {
        path: 'self-service',
        name: 'self-service-panel',
        component: () => import('@/views/system/SelfServicePanel.vue'),
        meta: {
          activeMenu: '/self-service',
          minRole: 'VIEWER',
          permissions: [
            AUTHORITY_ROLES.ADMIN,
            AUTHORITY_ROLES.TENANT_ADMIN,
            AUTHORITY_ROLES.TENANT_USER,
          ],
        },
      },
      { path: 'self-service/tenant', redirect: '/self-service' },
      { path: 'self-service/jobs', redirect: '/self-service' },
    ],
  },
  // ─── Mobile 独立路由（/m/*）—— 桌面层级零耦合，共享 store/api/composables ───
  //
  // 设计:**5 主功能 Tab + 5 应急深链**(共 10 路由,详见 MobileTabBar.vue 注释)。
  //
  // 底部 Tab(5 项,常驻可见):
  //   /m/alerts、/m/approvals、/m/ops/summary、/m/jobs、/m/workers
  //
  // 应急深链(5 项,无 Tab 入口,只从外部链入,删之前先确认产品):
  //   /m/jobs/:id   ← Tab 点击 drill-down
  //   /m/catchup    ← PWA push 通知 / 邮件(重定向到 /m/approvals?tab=catch-up)
  //   /m/files      ← 扫码 / 上游链
  //   /m/outbox     ← PWA push 通知(投递失败)
  //   /m/logs       ← traceId 跨页跳转 / 错误链
  {
    path: '/m',
    component: () => import('@/layout-mobile/MobileLayout.vue'),
    meta: { requiresAuth: true, mobile: true },
    redirect: '/m/ops/summary',
    children: [
      {
        path: 'ops/summary',
        name: 'm-ops-summary',
        component: () => import('@/views-mobile/MOpsSummary.vue'),
        meta: { title: '运行概览', titleKey: 'mobile.summary.title', minRole: 'VIEWER' },
      },
      {
        path: 'approvals',
        name: 'm-approvals',
        component: () => import('@/views-mobile/MApprovals.vue'),
        meta: {
          title: '审批中心',
          titleKey: 'mobile.approvals.title',
          minRole: 'OPERATOR',
          permissions: [AUTHORITY_ROLES.ADMIN, AUTHORITY_ROLES.TENANT_ADMIN],
        },
      },
      {
        path: 'alerts',
        name: 'm-alerts',
        component: () => import('@/views-mobile/MAlerts.vue'),
        meta: { title: '告警', titleKey: 'mobile.alerts.title', minRole: 'VIEWER' },
      },
      {
        path: 'jobs',
        name: 'm-jobs',
        component: () => import('@/views-mobile/MJobInstances.vue'),
        meta: { title: '作业运行', titleKey: 'mobile.jobs.title', minRole: 'VIEWER' },
      },
      {
        path: 'jobs/:id',
        name: 'm-job-detail',
        component: () => import('@/views-mobile/MJobInstanceDetail.vue'),
        meta: { title: '作业运行详情', titleKey: 'mobile.jobDetail.title', minRole: 'VIEWER' },
      },
      {
        path: 'workflow-runs',
        name: 'm-workflow-runs',
        component: () => import('@/views-mobile/MWorkflowRuns.vue'),
        meta: { title: '工作流运行', titleKey: 'mobile.workflowRuns.title', minRole: 'VIEWER' },
      },
      {
        path: 'workflow/run/:id',
        name: 'm-workflow-run',
        component: () => import('@/views-mobile/MWorkflowRunProgress.vue'),
        meta: {
          title: '工作流运行进度',
          titleKey: 'mobile.workflowRuns.progressTitle',
          minRole: 'VIEWER',
        },
      },
      {
        path: 'workflow/:id',
        name: 'm-workflow-viewer',
        component: () => import('@/views-mobile/MWorkflowViewer.vue'),
        meta: { title: '工作流图', titleKey: 'page.workflowViewer.title', minRole: 'VIEWER' },
      },
      {
        path: 'catchup',
        redirect: (to) => ({ path: '/m/approvals', query: { ...to.query, tab: 'catch-up' } }),
      },
      {
        path: 'files',
        name: 'm-files',
        component: () => import('@/views-mobile/MFileList.vue'),
        meta: { title: '文件列表', titleKey: 'mobile.files.title', minRole: 'VIEWER' },
      },
      {
        path: 'workers',
        name: 'm-workers',
        component: () => import('@/views-mobile/MWorkers.vue'),
        meta: { title: 'Worker 节点', titleKey: 'mobile.workers.title', minRole: 'OPERATOR' },
      },
      {
        path: 'outbox',
        name: 'm-outbox',
        component: () => import('@/views-mobile/MOutbox.vue'),
        meta: { title: '事件投递', titleKey: 'mobile.outbox.title', minRole: 'OPERATOR' },
      },
      {
        path: 'logs',
        name: 'm-logs',
        component: () => import('@/views-mobile/MExecutionLog.vue'),
        meta: { title: '执行日志', titleKey: 'mobile.executionLog.title', minRole: 'VIEWER' },
      },
      {
        path: 'account',
        name: 'm-account',
        component: () => import('@/views-mobile/MMyAccount.vue'),
        meta: { title: '我的账户', titleKey: 'nav.myAccount', minRole: 'VIEWER' },
      },
      {
        path: 'system/status',
        name: 'm-system-status',
        component: () => import('@/views-mobile/MSystemStatus.vue'),
        meta: { title: '服务状态', titleKey: 'page.systemStatus.title', minRole: 'VIEWER' },
      },
      {
        path: 'desktop-only',
        name: 'm-desktop-only',
        component: () => import('@/views-mobile/MDesktopOnly.vue'),
        meta: { title: '桌面端功能', titleKey: 'mobile.desktopOnly.shortTitle', minRole: 'VIEWER' },
      },
    ],
  },
  {
    path: '/maintenance',
    name: 'maintenance',
    component: () => import('@/views/MaintenancePage.vue'),
    meta: { requiresAuth: false, title: '系统维护中' },
  },
  {
    path: '/docs-unavailable',
    name: 'docs-unavailable',
    component: () => import('@/views/DocsUnavailable.vue'),
    meta: { requiresAuth: false, title: '文档服务不可用' },
  },
  {
    path: '/setup/initial-tenant',
    name: 'initial-tenant-setup',
    component: () => import('@/views/setup/InitialTenantSetup.vue'),
    meta: { requiresAuth: true, title: '首次部署 · 创建租户' },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/views/NotFound.vue'),
    meta: { requiresAuth: false },
  },
]

applyPageMetaToRoutes(routes)

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})

router.beforeEach(async (to, from) => {
  if (to.fullPath !== from.fullPath) {
    useRouteProgressStore().start()
  }
  if (to.path !== from.path) beginRouteTaskPerformance(to.path)

  const auth = useAuthStore()
  const permission = usePermissionStore()

  // 未登录用户和普通用户在完整维护期进入维护页；管理员保留后端允许的诊断读取与维护设置入口。
  const app = useAppStore()
  const maintenanceRedirectRequiredBeforeAuthCheck =
    app.maintenance.active &&
    !app.maintenance.readOnly &&
    to.name !== 'maintenance' &&
    to.name !== 'login' &&
    (!auth.isLoggedIn || (auth.userInfo && !auth.hasPermission(AUTHORITY_ROLES.ADMIN)))
  if (maintenanceRedirectRequiredBeforeAuthCheck) {
    return { name: 'maintenance', query: { redirect: to.fullPath } }
  }

  if (to.name === 'login') {
    const redirectTarget = await resolveAuthenticatedLoginRedirect(to.query, auth)
    if (redirectTarget) return { path: redirectTarget }
    return true
  }

  if (to.meta.requiresAuth === false) return true

  if (!auth.isLoggedIn) return { name: 'login', query: { redirect: to.fullPath } }

  const legacyRunTarget = legacyMobileWorkflowRunRedirect(to)
  if (legacyRunTarget) return legacyRunTarget

  // 移动设备访问桌面首页/深链时自动分流到移动端。?desktop=1 可强制留在桌面版。
  // 先处理首页场景，再按 MOBILE_DEEPLINK_MAP 把常见列表/详情降级到对应 /m/* 页，
  // 没有对应移动页的桌面深链回退到 MOBILE_HOME，而不是渲染桌面 20 列页。
  const isAlreadyMobilePath = to.path === '/m' || to.path.startsWith('/m/')
  const shouldResolveMobileRoute = isMobile() && to.query.desktop !== '1' && !isAlreadyMobilePath
  if (shouldResolveMobileRoute) {
    if (MOBILE_AUTO_REDIRECT_PATHS.has(to.path)) {
      return { path: MOBILE_HOME }
    }
    const mobileTarget = resolveMobileTarget(to)
    // 透传原 query（traceId / tab / runId 等），避免降级丢上下文。
    if (mobileTarget && mobileTarget !== to.path) {
      return {
        path: mobileTarget,
        query:
          mobileTarget === '/m/desktop-only' ? { ...to.query, redirect: to.fullPath } : to.query,
      }
    }
  }

  // Workflow 设计器是桌面专属编排工具(X6 画布拖拽,触摸屏不可用)。手机端兜底:
  // 有 id → 转移动只读 DAG 查看器(看同一个 workflow,体验连贯);新建(无 id)→
  // 提示用桌面 + 回移动首页。?desktop=1 强制留桌面版(同上 mobile 重定向约定)。
  const shouldRedirectMobileWorkflowDesigner =
    to.name === 'workflow-designer' && isMobile() && to.query.desktop !== '1'
  if (shouldRedirectMobileWorkflowDesigner) {
    ElMessage.warning(i18n.global.t('workflowDesignerMvp.mobileDesignerGuard'))
    const designerId = Array.isArray(to.params.id) ? to.params.id[0] : to.params.id
    if (designerId) return { name: 'm-workflow-viewer', params: { id: designerId } }
    return { path: '/m/ops/summary' }
  }

  // 离线引导至 /system/status 或 /m/system/status 时直接放行渲染离线恢复页，不再重复打 /auth/me；
  const isStatusPage = to.path === '/system/status' || to.path === '/m/system/status'
  if (isStatusPage && to.query.offline === '1' && !auth.profileLoaded) {
    return true
  }

  let profileFetchFailed = false
  if (!auth.profileLoaded) {
    try {
      await auth.fetchMe()
    } catch (err) {
      // 只有 401 真鉴权过期才登出。5xx / 网络不可达 / 超时等保留登录态,
      // 并将受保护页引导至 /system/status 服务状态页等待恢复，避免误落「我的账户」改密页。
      const status = (err as { response?: { status?: number } } | null)?.response?.status
      if (status === 401) {
        await auth.logout()
        return { name: 'login', query: { redirect: to.fullPath } }
      }
      profileFetchFailed = true
    }
  }

  if (profileFetchFailed && !auth.profileLoaded) {
    if (isStatusPage) return true
    const offlineTarget = offlineStatusRedirect(to.path, to.fullPath)
    if (offlineTarget) return offlineTarget
  }

  const maintenanceRedirectRequiredAfterAuthCheck =
    app.maintenance.active &&
    !app.maintenance.readOnly &&
    !auth.hasPermission(AUTHORITY_ROLES.ADMIN) &&
    to.name !== 'maintenance' &&
    to.name !== 'system-status' &&
    to.name !== 'm-system-status' &&
    to.name !== 'login'
  if (maintenanceRedirectRequiredAfterAuthCheck) {
    return { name: 'maintenance', query: { redirect: to.fullPath } }
  }

  // 首登向导:系统 0 租户时,ADMIN 必须先建第一个租户。其它角色无创建权限,
  // 在登录页 BE 已校验过账户必有 tenant 绑定;到这里依旧 0 租户属于异常,放行让
  // 业务页空态自行提示。检测带内存缓存(系统级状态变化频率极低),向导创建后
  // 主动 invalidate。
  const administratorNeedsInitialTenantSetup =
    auth.profileLoaded &&
    auth.hasPermission(AUTHORITY_ROLES.ADMIN) &&
    to.path !== '/setup/initial-tenant' &&
    to.name !== 'login'
  if (administratorNeedsInitialTenantSetup) {
    try {
      const { systemHasTenants } = await import('@/api/setup')
      const hasTenants = await systemHasTenants()
      if (!hasTenants) {
        return { path: '/setup/initial-tenant' }
      }
    } catch (err) {
      // 探测失败不拦截 —— 让用户继续,避免 BE 抖动把 admin 锁在向导外。
      // 业务页加载失败由各自 loader 处理。
      logError('[router] systemHasTenants probe failed', {
        error: err instanceof Error ? err.message : String(err),
      })
    }
  }

  const minRole = to.meta.minRole as string | undefined
  const deniedLanding = () =>
    permissionFallback(
      auth.profileLoaded,
      permission.hasBackendMenuAccess(ROUTE_PATHS.opsSummary),
      permission.canAccessRole('VIEWER'),
    )
  if (minRole && !permission.canAccessRole(minRole as Role)) {
    return { path: deniedLanding() }
  }

  const permissions = to.meta.permissions as string[] | undefined
  if (permissions && !permission.canAccessPermissions(permissions)) {
    return { path: deniedLanding() }
  }

  const capabilities = to.meta.capabilities as string[] | undefined
  const hasRouteCapability =
    capabilities?.some((capability) => auth.hasCapability(capability)) ?? false
  if (capabilities && !hasRouteCapability) {
    return { path: deniedLanding() }
  }

  // 后端 /auth/me 下发的菜单是当前租户+authorities 的最终可见性来源。
  // 静态 minRole 只表示前端粗粒度等级；当后端菜单存在时，路由也必须按菜单 allowlist 收口，
  // 避免用户通过 URL、历史标签或命令面板进入已被后端隐藏的页面。
  const activeMenu =
    (to.meta.activeMenu as string | undefined) ??
    (typeof to.name === 'string' ? mobileMenuAccess[to.name] : undefined)
  const menuCandidates = [
    activeMenu || to.path,
    ...((to.meta.menuAccessFallbacks as string[] | undefined) ?? []),
  ]
  const allowWithoutMenu =
    to.path === '/system/me' ||
    to.path === '/system/status' ||
    to.name === 'm-account' ||
    to.name === 'm-system-status' ||
    (to.path === '/system/users' && auth.profileLoaded) ||
    to.name === 'm-desktop-only' ||
    (to.name === 'initial-tenant-setup' &&
      auth.profileLoaded &&
      auth.hasPermission(AUTHORITY_ROLES.ADMIN)) ||
    ((to.path === '/system/ai-chat' || to.name === 'ai-chat-shared') &&
      auth.profileLoaded &&
      auth.hasCapability('AI_ASSISTANT_USE'))
  const menuAccessDenied =
    !allowWithoutMenu && !menuCandidates.some((path) => permission.hasBackendMenuAccess(path))
  if (menuAccessDenied) {
    // 空菜单不允许进入默认首页；账户页对所有已登录角色开放，避免重定向循环。
    return { path: deniedLanding() }
  }

  return true
})

router.afterEach((to, from) => {
  useRouteProgressStore().finish()
  const title = (to.meta.title as string) || to.name?.toString() || to.path
  logRoute(`页面切换:${title}`, {
    path: to.fullPath,
    from: from.fullPath,
    name: to.name?.toString(),
  })
})

installRouterErrorHandler(router)

export default router
