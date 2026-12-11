import { ROUTE_PATHS } from '@/constants/routes'
import type { RouteLocationRaw } from 'vue-router'
import type { ReportHubItemKey } from '@/api/reports'

export type ReportCategory = 'all' | 'runtime' | 'audit' | 'config'
export type DateRangeMode = 'date' | 'instant'

export type ReportCard = {
  key: ReportHubItemKey
  category: Exclude<ReportCategory, 'all'>
  label: string
  desc: string
  file: string
  badge: string
  badgeType?: 'success' | 'warning' | 'danger' | 'info'
  sourcePath?: string
  sourceTo?: RouteLocationRaw
  /** 后端接受的日期筛选模式：date -> startDate/endDate，instant -> startTime/endTime */
  dateRangeMode?: DateRangeMode
  /** 分页查询类导出显式携带 pageSize=500（后端上限） */
  paginated?: boolean
  /** 仅 ADMIN / TENANT_ADMIN / AUDITOR 可访问 */
  privileged?: boolean
}

type Translator = (key: string) => string

/** 导出中心报表目录：文案与源页面跳转集中维护，组件只负责筛选和下载。 */
export function buildReportCards(t: Translator): ReportCard[] {
  return [
    {
      key: 'job-instances',
      category: 'runtime',
      label: t('reportExportHub.labelJobInstances'),
      desc: t('reportExportHub.descJobInstances'),
      file: 'job-instances.xlsx',
      badge: t('reportExportHub.badgeRuntime'),
      sourcePath: ROUTE_PATHS.jobInstances,
      dateRangeMode: 'date',
      paginated: true,
    },
    {
      key: 'workflow-runs',
      category: 'runtime',
      label: t('reportExportHub.labelWorkflowRuns'),
      desc: t('reportExportHub.descWorkflowRuns'),
      file: 'workflow-runs.xlsx',
      badge: t('reportExportHub.badgeRuntime'),
      sourcePath: '/monitor/workflow-runs',
      paginated: true,
    },
    {
      key: 'alerts',
      category: 'runtime',
      label: t('reportExportHub.labelAlerts'),
      desc: t('reportExportHub.descAlerts'),
      file: 'alert-events.xlsx',
      badge: t('reportExportHub.badgeObservability'),
      badgeType: 'warning',
      sourcePath: '/observability/alerts',
      dateRangeMode: 'date',
      paginated: true,
    },
    {
      key: 'operation-audits',
      category: 'audit',
      label: t('reportExportHub.labelOperationAudits'),
      desc: t('reportExportHub.descOperationAudits'),
      file: 'operation-audits.xlsx',
      badge: t('reportExportHub.badgeAudit'),
      sourcePath: '/observability/audit',
      sourceTo: { path: '/observability/audit', query: { tab: 'operation' } },
      dateRangeMode: 'instant',
      paginated: true,
      privileged: true,
    },
    {
      key: 'audits',
      category: 'audit',
      label: t('reportExportHub.labelAudits'),
      desc: t('reportExportHub.descAudits'),
      file: 'audits.xlsx',
      badge: t('reportExportHub.badgeAudit'),
      sourcePath: '/observability/audit',
      sourceTo: { path: '/observability/audit', query: { tab: 'file' } },
      dateRangeMode: 'instant',
      paginated: true,
    },
    {
      key: 'change-logs',
      category: 'audit',
      label: t('reportExportHub.labelChangeLogs'),
      desc: t('reportExportHub.descChangeLogs'),
      file: 'change-logs.xlsx',
      badge: t('reportExportHub.badgeAudit'),
      sourcePath: '/config/management',
      sourceTo: { path: '/config/management', query: { tab: 'logs' } },
    },
    {
      key: 'config-releases',
      category: 'config',
      label: t('reportExportHub.labelConfigReleases'),
      desc: t('reportExportHub.descConfigReleases'),
      file: 'config-releases.xlsx',
      badge: t('reportExportHub.badgeConfig'),
      sourcePath: '/config/releases',
    },
    {
      key: 'secrets',
      category: 'config',
      label: t('reportExportHub.labelSecrets'),
      desc: t('reportExportHub.descSecrets'),
      file: 'secrets.xlsx',
      badge: t('reportExportHub.badgeConfig'),
      sourcePath: '/config/management',
      sourceTo: { path: '/config/management', query: { tab: 'secrets' } },
      privileged: true,
    },
    {
      key: 'tenant-config-package',
      category: 'config',
      label: t('reportExportHub.labelTenantConfigPackage'),
      desc: t('reportExportHub.descTenantConfigPackage'),
      file: 'tenant-config-package.xlsx',
      badge: t('reportExportHub.badgePackage'),
      badgeType: 'success',
      sourcePath: '/config/tenant-package',
      privileged: true,
    },
    {
      key: 'scheduler-snapshot',
      category: 'config',
      label: t('reportExportHub.labelSchedulerSnapshot'),
      desc: t('reportExportHub.descSchedulerSnapshot'),
      file: 'scheduler-snapshot.xlsx',
      badge: t('reportExportHub.badgeSchedule'),
      sourcePath: ROUTE_PATHS.schedulerSnapshot,
    },
    {
      key: 'scheduler-history',
      category: 'config',
      label: t('reportExportHub.labelSchedulerHistory'),
      desc: t('reportExportHub.descSchedulerHistory'),
      file: 'scheduler-history.xlsx',
      badge: t('reportExportHub.badgeSchedule'),
      sourcePath: ROUTE_PATHS.schedulerSnapshot,
      sourceTo: { path: ROUTE_PATHS.schedulerSnapshot, query: { tab: 'history' } },
    },
    {
      key: 'workers',
      category: 'runtime',
      label: t('reportExportHub.labelWorkers'),
      desc: t('reportExportHub.descWorkers'),
      file: 'workers.xlsx',
      badge: t('reportExportHub.badgeRuntime'),
      sourcePath: '/workers/management',
      paginated: true,
    },
    {
      key: 'outbox-retries',
      category: 'runtime',
      label: t('reportExportHub.labelOutboxRetries'),
      desc: t('reportExportHub.descOutboxRetries'),
      file: 'outbox-retries.xlsx',
      badge: t('reportExportHub.badgeObservability'),
      sourcePath: '/observability/outbox',
      paginated: true,
    },
    {
      key: 'outbox-deliveries',
      category: 'runtime',
      label: t('reportExportHub.labelOutboxDeliveries'),
      desc: t('reportExportHub.descOutboxDeliveries'),
      file: 'outbox-deliveries.xlsx',
      badge: t('reportExportHub.badgeObservability'),
      sourcePath: '/observability/outbox',
      paginated: true,
    },
  ]
}
