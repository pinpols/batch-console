import { ROUTE_PATHS } from '@/constants/routes'
import { AUTHORITY_ROLES } from '@/constants/role'

/**
 * 全站 Hub 页面的二级 / 三级子功能直达索引。
 *
 * 同时驱动两个入口：
 * 1. CommandPalette（⌘K 全局搜索）：输入关键字或别名即可一键直达对应 Tab/子页。
 * 2. LayoutSidebar（侧边栏悬停速览）：对包含多个子功能的 Hub 菜单项展示快捷子入口浮层。
 *
 * 所有展示文案均复用既有 i18n key；权限严格复用父路径或子功能自身路由的 canOpenPath 校验。
 */
export interface CommandSubEntry {
  /** 唯一标识 */
  id: string
  /** 所属侧边栏主菜单路径（用于侧栏悬停分组与权限兜底） */
  parentPath: string
  /** 权限校验目标路径（不填则使用 parentPath） */
  accessPath?: string
  /** 额外角色要求（如仅 ADMIN 可见的取证包导出） */
  authorities?: readonly string[]
  /** 跳转目标（含 query 深链参数） */
  to: string
  /** 子功能标题 i18n key */
  titleKey: string
  /** 面包屑路径 i18n keys（按父 -> 子顺序展示） */
  breadcrumbKeys: readonly string[]
  /** 搜索别名（中英文缩写/业务常用词，不直接展示，仅用于模糊匹配） */
  keywords: readonly string[]
  /** 是否在侧边栏悬停菜单中展示（默认 true；三级细分项可设为 false 避免浮层过长） */
  showInSidebar?: boolean
}

export const COMMAND_SUB_ENTRIES: readonly CommandSubEntry[] = [
  // ── 控制面板 (/ops/summary) ──
  {
    id: 'ops-summary-daily',
    parentPath: ROUTE_PATHS.opsSummary,
    to: '/ops/summary?tab=daily',
    titleKey: 'opsSummary.tabDaily',
    breadcrumbKeys: ['page.opsSummary.title'],
    keywords: ['today', 'daily', 'timeline', '今日运行', '计划与执行', '运行时间线'],
  },
  {
    id: 'ops-summary-attention',
    parentPath: ROUTE_PATHS.opsSummary,
    to: '/ops/summary?tab=attention',
    titleKey: 'opsSummary.tabAttention',
    breadcrumbKeys: ['page.opsSummary.title'],
    keywords: ['attention', 'todo', 'task', '我的待办', '待办', '异常提醒'],
  },
  {
    id: 'ops-summary-trend',
    parentPath: ROUTE_PATHS.opsSummary,
    to: '/ops/summary?tab=trend',
    titleKey: 'opsSummary.tabTrend',
    breadcrumbKeys: ['page.opsSummary.title'],
    keywords: ['trend', 'chart', '运行趋势', '趋势'],
  },
  {
    id: 'ops-summary-dist',
    parentPath: ROUTE_PATHS.opsSummary,
    to: '/ops/summary?tab=dist',
    titleKey: 'opsSummary.tabDist',
    breadcrumbKeys: ['page.opsSummary.title'],
    keywords: ['distribution', 'status', '状态分布', '分布'],
  },
  {
    id: 'ops-summary-extra',
    parentPath: ROUTE_PATHS.opsSummary,
    to: '/ops/summary?tab=extra',
    titleKey: 'opsSummary.tabExtra',
    breadcrumbKeys: ['page.opsSummary.title'],
    keywords: ['sla', 'usage', 'SLA 与用量', '达标率'],
  },
  {
    id: 'ops-summary-onboarding',
    parentPath: ROUTE_PATHS.opsSummary,
    to: '/ops/summary?onboarding=1',
    titleKey: 'opsSummary.tabOnboarding',
    breadcrumbKeys: ['page.opsSummary.title'],
    keywords: ['onboarding', 'guide', '快速开始', '引导'],
    showInSidebar: false,
  },

  // ── 报表中心 (/reports) ──
  {
    id: 'reports-trend',
    parentPath: '/reports',
    to: '/reports?tab=trend',
    titleKey: 'reportExportHub.tabTrend',
    breadcrumbKeys: ['page.reports.title'],
    keywords: ['report', 'trend', 'sla', '趋势分析', '近7日'],
  },
  {
    id: 'reports-exports',
    parentPath: '/reports',
    to: '/reports?tab=exports',
    titleKey: 'reportExportHub.tabExports',
    breadcrumbKeys: ['page.reports.title'],
    keywords: ['report', 'export', 'excel', 'xlsx', '导出中心', '报表导出'],
  },

  // ── 调度快照 (/scheduler/snapshot) ──
  {
    id: 'snapshot-policies',
    parentPath: ROUTE_PATHS.schedulerSnapshot,
    to: '/scheduler/snapshot?tab=policies',
    titleKey: 'schedulerSnapshot.subEffectiveQuota',
    breadcrumbKeys: ['page.schedulerSnapshot.title'],
    keywords: ['policy', 'policies', '策略', '生效配额', '配额策略', 'fairshare'],
  },
  {
    id: 'snapshot-queues',
    parentPath: ROUTE_PATHS.schedulerSnapshot,
    to: '/scheduler/snapshot?tab=queues',
    titleKey: 'schedulerSnapshot.subQueuesLoad',
    breadcrumbKeys: ['page.schedulerSnapshot.title'],
    keywords: [
      'queue',
      'queues',
      '队列',
      '查看队列负载',
      '队列负载',
      '资源队列',
      '并发',
      '突发',
      'burst',
    ],
  },
  {
    id: 'snapshot-workers',
    parentPath: ROUTE_PATHS.schedulerSnapshot,
    to: '/scheduler/snapshot?tab=workers',
    titleKey: 'schedulerSnapshot.kpiWorkers',
    breadcrumbKeys: ['page.schedulerSnapshot.title'],
    keywords: ['worker', 'workers', '节点', 'Worker 节点', '执行器', '负载', '心跳'],
  },
  {
    id: 'snapshot-history',
    parentPath: ROUTE_PATHS.schedulerSnapshot,
    to: '/scheduler/snapshot?tab=history',
    titleKey: 'schedulerSnapshot.kpiHistory',
    breadcrumbKeys: ['page.schedulerSnapshot.title'],
    keywords: ['history', '历史', '采样', '快照历史'],
  },
  {
    id: 'snapshot-waits',
    parentPath: ROUTE_PATHS.schedulerSnapshot,
    authorities: [AUTHORITY_ROLES.ADMIN, AUTHORITY_ROLES.AUDITOR, AUTHORITY_ROLES.TENANT_ADMIN],
    to: '/scheduler/snapshot?tab=waits',
    titleKey: 'dependencyWaits.title',
    breadcrumbKeys: ['page.schedulerSnapshot.title'],
    keywords: ['wait', 'dependency', '依赖等待', '阻塞'],
  },
  {
    id: 'snapshot-triggers',
    parentPath: ROUTE_PATHS.schedulerSnapshot,
    accessPath: '/system/triggers',
    to: '/scheduler/snapshot?tab=triggers',
    titleKey: 'page.systemTriggers.title',
    breadcrumbKeys: ['page.schedulerSnapshot.title'],
    keywords: [
      'trigger',
      'triggers',
      'cron',
      '定时',
      '触发器',
      '定时触发',
      '调度资源',
      '暂停',
      '恢复',
    ],
  },
  {
    id: 'snapshot-waits-graph',
    parentPath: ROUTE_PATHS.schedulerSnapshot,
    authorities: [AUTHORITY_ROLES.ADMIN, AUTHORITY_ROLES.AUDITOR, AUTHORITY_ROLES.TENANT_ADMIN],
    to: '/scheduler/snapshot?tab=waits&waitTab=graph',
    titleKey: 'dependencyWaits.graph.title',
    breadcrumbKeys: ['page.schedulerSnapshot.title', 'dependencyWaits.title'],
    keywords: ['wait', 'dependency', 'graph', 'topology', '依赖等待', '等待关系图', '拓扑', '阻塞'],
    showInSidebar: false,
  },
  {
    id: 'snapshot-waits-calendar',
    parentPath: ROUTE_PATHS.schedulerSnapshot,
    authorities: [AUTHORITY_ROLES.ADMIN, AUTHORITY_ROLES.AUDITOR, AUTHORITY_ROLES.TENANT_ADMIN],
    to: '/scheduler/snapshot?tab=waits&waitTab=calendar',
    titleKey: 'dependencyWaits.calendarTab',
    breadcrumbKeys: ['page.schedulerSnapshot.title', 'dependencyWaits.title'],
    keywords: ['calendar', 'wait', '跨日历', '日历等待', '放行', '跳过'],
    showInSidebar: false,
  },
  {
    id: 'snapshot-waits-job',
    parentPath: ROUTE_PATHS.schedulerSnapshot,
    authorities: [AUTHORITY_ROLES.ADMIN, AUTHORITY_ROLES.AUDITOR, AUTHORITY_ROLES.TENANT_ADMIN],
    to: '/scheduler/snapshot?tab=waits&waitTab=job',
    titleKey: 'dependencyWaits.jobTab',
    breadcrumbKeys: ['page.schedulerSnapshot.title', 'dependencyWaits.title'],
    keywords: ['job', 'wait', '作业依赖', '上游依赖'],
    showInSidebar: false,
  },
  {
    id: 'snapshot-waits-persistent',
    parentPath: ROUTE_PATHS.schedulerSnapshot,
    authorities: [AUTHORITY_ROLES.ADMIN, AUTHORITY_ROLES.AUDITOR, AUTHORITY_ROLES.TENANT_ADMIN],
    to: '/scheduler/snapshot?tab=waits&waitTab=persistent',
    titleKey: 'dependencyWaits.persistentTab',
    breadcrumbKeys: ['page.schedulerSnapshot.title', 'dependencyWaits.title'],
    keywords: ['persistent', 'readiness', 'capacity', '持久化等待', '容量准入'],
    showInSidebar: false,
  },

  // ── 通知投递 (/system/notifications) ──
  {
    id: 'notify-channels',
    parentPath: '/system/notifications',
    to: '/system/notifications?tab=channels',
    titleKey: 'notificationManagement.tabChannels',
    breadcrumbKeys: ['page.systemNotifications.title'],
    keywords: ['channel', 'email', 'dingtalk', 'feishu', '通知渠道', '邮件', '钉钉', '飞书'],
  },
  {
    id: 'notify-rules',
    parentPath: '/system/notifications',
    to: '/system/notifications?tab=rules',
    titleKey: 'notificationManagement.tabRules',
    breadcrumbKeys: ['page.systemNotifications.title'],
    keywords: ['rule', 'subscription', '订阅规则', '告警订阅'],
  },
  {
    id: 'notify-webhooks',
    parentPath: '/system/notifications',
    to: '/system/notifications?tab=webhooks',
    titleKey: 'notificationManagement.tabWebhooks',
    breadcrumbKeys: ['page.systemNotifications.title'],
    keywords: ['webhook', 'callback', '回调', '签名'],
    showInSidebar: false,
  },
  {
    id: 'notify-route-preview',
    parentPath: '/system/notifications',
    authorities: [AUTHORITY_ROLES.ADMIN, AUTHORITY_ROLES.TENANT_ADMIN],
    to: '/system/notifications?tab=routePreview',
    titleKey: 'notificationManagement.tabRoutePreview',
    breadcrumbKeys: ['page.systemNotifications.title'],
    keywords: ['route', 'simulate', 'preview', '路由模拟', '演练', 'Route preview'],
    showInSidebar: false,
  },
  {
    id: 'notify-delivery-logs',
    parentPath: '/system/notifications',
    to: '/system/notifications?tab=deliveryLogs',
    titleKey: 'notificationManagement.tabDeliveryLogs',
    breadcrumbKeys: ['page.systemNotifications.title'],
    keywords: ['delivery', 'log', '投递日志', '发送记录', 'Delivery logs'],
  },
  {
    id: 'notify-terminal-deliveries',
    parentPath: '/system/notifications',
    to: '/system/notifications?tab=terminalDeliveries',
    titleKey: 'notificationManagement.tabTerminalDeliveries',
    breadcrumbKeys: ['page.systemNotifications.title'],
    keywords: [
      'terminal',
      'recover',
      'replay',
      '终态通知',
      '终态通知恢复',
      '终态恢复',
      'Terminal delivery recovery',
      '重发',
    ],
    showInSidebar: false,
  },
  {
    id: 'notify-event-catalog',
    parentPath: '/system/notifications',
    to: '/system/notifications?tab=eventCatalog',
    titleKey: 'notificationManagement.tabEventCatalog',
    breadcrumbKeys: ['page.systemNotifications.title'],
    keywords: ['event', 'catalog', 'kafka', '事件目录'],
    showInSidebar: false,
  },
  {
    id: 'notify-event-types',
    parentPath: '/system/notifications',
    to: '/system/notifications?tab=eventCatalog&catalogTab=eventTypes',
    titleKey: 'observability.eventCatalogTabEventTypes',
    breadcrumbKeys: ['page.systemNotifications.title', 'notificationManagement.tabEventCatalog'],
    keywords: ['event', 'catalog', 'schema', '事件目录', '事件类型'],
    showInSidebar: false,
  },
  {
    id: 'notify-kafka-topics',
    parentPath: '/system/notifications',
    to: '/system/notifications?tab=eventCatalog&catalogTab=topics',
    titleKey: 'observability.eventCatalogTabTopics',
    breadcrumbKeys: ['page.systemNotifications.title', 'notificationManagement.tabEventCatalog'],
    keywords: ['kafka', 'topic', 'topics', '主题', '分区', '事件目录'],
    showInSidebar: false,
  },

  // ── 平台设置 (/system/settings) ──
  {
    id: 'settings-parameters',
    parentPath: '/system/settings',
    accessPath: '/system/parameters',
    to: '/system/settings?tab=parameters',
    titleKey: 'page.systemParameters.title',
    breadcrumbKeys: ['page.systemSettings.title'],
    keywords: ['parameter', 'param', 'config', '系统参数', '全局参数'],
  },
  {
    id: 'settings-tags',
    parentPath: '/system/settings',
    accessPath: '/system/tags',
    to: '/system/settings?tab=tags',
    titleKey: 'page.systemTags.title',
    breadcrumbKeys: ['page.systemSettings.title'],
    keywords: ['tag', 'tags', 'label', '标签管理', '资源标签'],
  },
  {
    id: 'settings-tags-search',
    parentPath: '/system/settings',
    accessPath: '/system/tags',
    to: '/system/settings?tab=tags&tagTab=search',
    titleKey: 'tagManagement.tabSearch',
    breadcrumbKeys: ['page.systemSettings.title', 'page.systemTags.title'],
    keywords: ['tag', 'search', '搜索标签', '按标签查找'],
    showInSidebar: false,
  },
  {
    id: 'settings-shard-catalog',
    parentPath: '/system/settings',
    accessPath: '/ops/shard-catalog',
    to: '/system/settings?tab=shards',
    titleKey: 'shardManagementCenter.tabMerged',
    breadcrumbKeys: ['page.systemSettings.title'],
    keywords: ['shard', 'catalog', 'placement', 'tenant', '分片管理', '分片目录', '租户分片'],
  },
  {
    id: 'settings-shard-placements',
    parentPath: '/system/settings',
    accessPath: '/ops/shard-catalog',
    to: '/system/settings?tab=shards&focus=placements',
    titleKey: 'shardManagementCenter.tabPlacements',
    breadcrumbKeys: ['page.systemSettings.title', 'shardManagementCenter.tabMerged'],
    keywords: ['shard', 'placement', 'tenant', '租户分片', '分片分配'],
    showInSidebar: false,
  },
  {
    id: 'settings-atomic-task-types',
    parentPath: '/system/settings',
    accessPath: '/system/atomic-task-types',
    to: '/system/settings?tab=atomic-task-types',
    titleKey: 'page.systemAtomicTaskTypes.title',
    breadcrumbKeys: ['page.systemSettings.title'],
    keywords: ['atomic', 'task', '原子节点', '原子任务', 'Atomic task types'],
  },
  {
    id: 'settings-maintenance',
    parentPath: '/system/settings',
    accessPath: '/system/maintenance',
    to: '/system/settings?tab=maintenance',
    titleKey: 'page.systemMaintenance.title',
    breadcrumbKeys: ['page.systemSettings.title'],
    keywords: ['maintenance', 'freeze', '维护设置', '维护模式', '写冻结'],
  },

  // ── 文件模板与通道 (/files/templates) ──
  {
    id: 'files-templates-tab',
    parentPath: '/files/templates',
    to: '/files/templates',
    titleKey: 'fileTemplateList.tabTemplates',
    breadcrumbKeys: ['page.filesTemplates.title'],
    keywords: ['template', 'csv', 'excel', 'xml', 'json', '文件模板', '字段映射'],
  },
  {
    id: 'files-channels-tab',
    parentPath: '/files/templates',
    accessPath: '/files/channels',
    to: '/files/channels',
    titleKey: 'fileTemplateList.tabChannels',
    breadcrumbKeys: ['page.filesTemplates.title'],
    keywords: ['channel', 'sftp', 'oss', 'http', '文件通道', '传输通道'],
  },

  // ── 流水线观测 (/files/pipeline-obs) ──
  {
    id: 'pipeline-instances',
    parentPath: '/files/pipeline-obs',
    to: '/files/pipeline-obs?tab=pipelines',
    titleKey: 'filePipelineObservability.tabPipelines',
    breadcrumbKeys: ['page.filesPipelineObs.title'],
    keywords: ['pipeline', '流水线', '文件流水线', '运行列表'],
  },
  {
    id: 'pipeline-steps',
    parentPath: '/files/pipeline-obs',
    to: '/files/pipeline-obs?tab=steps',
    titleKey: 'filePipelineObservability.tabSteps',
    breadcrumbKeys: ['page.filesPipelineObs.title'],
    keywords: ['step', 'stage', '步骤', '阶段进度'],
  },
  {
    id: 'pipeline-dispatches',
    parentPath: '/files/pipeline-obs',
    to: '/files/pipeline-obs?tab=dispatches',
    titleKey: 'filePipelineObservability.tabDispatches',
    breadcrumbKeys: ['page.filesPipelineObs.title'],
    keywords: ['dispatch', '分发', '外发'],
  },
  {
    id: 'pipeline-errors',
    parentPath: '/files/pipeline-obs',
    to: '/files/pipeline-obs?tab=errors',
    titleKey: 'filePipelineObservability.tabErrors',
    breadcrumbKeys: ['page.filesPipelineObs.title'],
    keywords: ['error', 'fail', '异常', '错误明细'],
  },

  // ── Worker 管理 (/workers/management) ──
  {
    id: 'workers-list',
    parentPath: '/workers/management',
    to: '/workers/management?tab=workers',
    titleKey: 'workerManagement.tabWorkers',
    breadcrumbKeys: ['page.workersManagement.title'],
    keywords: ['worker', 'node', 'heartbeat', '执行器', '节点列表', '预热', '下线'],
  },
  {
    id: 'workers-fingerprints',
    parentPath: '/workers/management',
    to: '/workers/management?tab=fingerprints',
    titleKey: 'page.opsWorkerFingerprints.title',
    breadcrumbKeys: ['page.workersManagement.title'],
    keywords: [
      'fingerprint',
      'capability',
      'Worker 指纹看板',
      '版本指纹',
      'Worker fingerprint board',
    ],
  },
  {
    id: 'workers-custom-task-types',
    parentPath: '/workers/management',
    to: '/workers/management?tab=customTaskTypes',
    titleKey: 'page.opsCustomTaskTypes.title',
    breadcrumbKeys: ['page.workersManagement.title'],
    keywords: ['custom', 'task', 'plugin', '自定义任务类型'],
  },

  // ── 作业监控与新鲜度策略 (/observability/job-monitoring-policies) ──
  {
    id: 'alert-policy-monitoring',
    parentPath: '/observability/job-monitoring-policies',
    to: '/observability/job-monitoring-policies?tab=job-monitoring',
    titleKey: 'alertPolicyCenter.tabJobMonitoring',
    breadcrumbKeys: ['nav.menuJobMonitoring'],
    keywords: ['sla', 'runtime', 'deadline', '作业监控策略', '超时告警', 'Job monitoring policies'],
  },
  {
    id: 'alert-policy-freshness',
    parentPath: '/observability/job-monitoring-policies',
    to: '/observability/job-monitoring-policies?tab=freshness',
    titleKey: 'alertPolicyCenter.tabFreshness',
    breadcrumbKeys: ['nav.menuJobMonitoring'],
    keywords: [
      'freshness',
      'stale',
      'asset',
      '资产新鲜度策略',
      '新鲜度策略',
      'Asset freshness policies',
    ],
  },

  // ── 用量与容量 (/observability/usage) ──
  {
    id: 'usage-summary-tab',
    parentPath: '/observability/usage',
    to: '/observability/usage?tab=usage',
    titleKey: 'usageAnalyticsCenter.tabUsage',
    breadcrumbKeys: ['page.observabilityUsage.title'],
    keywords: ['usage', 'analytics', '使用统计', '用量与容量', '采用趋势'],
  },
  {
    id: 'usage-capacity-tab',
    parentPath: '/observability/usage',
    to: '/observability/usage?tab=capacity',
    titleKey: 'page.opsCapacityProfile.title',
    breadcrumbKeys: ['page.observabilityUsage.title'],
    keywords: ['capacity', 'p95', 'throughput', '容量画像', 'Capacity profile', '吞吐', '耗时'],
  },

  // ── 批次日管理 (/scheduler/batch-days) ──
  {
    id: 'batch-days-calendar',
    parentPath: '/scheduler/batch-days',
    to: '/scheduler/batch-days?tab=calendar',
    titleKey: 'batchDayList.viewCalendar',
    breadcrumbKeys: ['page.schedulerBatchDays.title'],
    keywords: ['batch', 'day', 'calendar', '批次日', '批次日管理', '日历视图'],
    showInSidebar: false,
  },
  {
    id: 'batch-days-table',
    parentPath: '/scheduler/batch-days',
    to: '/scheduler/batch-days?tab=table',
    titleKey: 'batchDayList.viewTable',
    breadcrumbKeys: ['page.schedulerBatchDays.title'],
    keywords: ['batch', 'day', 'table', '批次日', '明细表格'],
    showInSidebar: false,
  },
  {
    id: 'batch-days-replay',
    parentPath: '/scheduler/batch-days',
    accessPath: '/ops/batch-day-replay',
    to: '/scheduler/batch-days?tab=replay',
    titleKey: 'batchDayList.replayAction',
    breadcrumbKeys: ['page.schedulerBatchDays.title'],
    keywords: ['replay', 'backfill', '重放', '历史批次重放', '批次日重放', '补跑'],
  },
  {
    id: 'batch-days-replay-operations',
    parentPath: '/scheduler/batch-days',
    accessPath: '/ops/batch-day-replay',
    to: '/scheduler/batch-days?tab=replay&replayTab=operations',
    titleKey: 'batchDayReplay.tabOperations',
    breadcrumbKeys: ['page.schedulerBatchDays.title', 'page.opsBatchDayReplay.title'],
    keywords: ['replay', 'range', '区间重放', '日期区间重放'],
    showInSidebar: false,
  },
  {
    id: 'batch-days-replay-versions',
    parentPath: '/scheduler/batch-days',
    accessPath: '/ops/batch-day-replay',
    to: '/scheduler/batch-days?tab=replay&replayTab=versions',
    titleKey: 'batchDayReplay.tabVersions',
    breadcrumbKeys: ['page.schedulerBatchDays.title', 'page.opsBatchDayReplay.title'],
    keywords: ['version', 'result', 'promote', '结果版本', '结果版本治理'],
    showInSidebar: false,
  },

  // ── 队列与日历三联工作区（侧栏母入口为 /governance/calendars） ──
  {
    id: 'governance-queues-tab',
    parentPath: '/governance/calendars',
    accessPath: '/governance/queues',
    to: '/governance/queues',
    titleKey: 'queueConfig.tabQueues',
    breadcrumbKeys: ['nav.menuSchedulingRules'],
    keywords: ['queue', 'fairshare', '队列配置', '配置资源队列', '并发上限', '资源队列'],
  },
  {
    id: 'governance-windows-tab',
    parentPath: '/governance/calendars',
    accessPath: '/governance/windows',
    to: '/governance/windows',
    titleKey: 'queueConfig.tabWindows',
    breadcrumbKeys: ['nav.menuSchedulingRules'],
    keywords: ['window', 'time', '执行窗口', '批次窗口', '跨天'],
  },
  {
    id: 'governance-calendars-tab',
    parentPath: '/governance/calendars',
    accessPath: '/governance/calendars',
    to: '/governance/calendars',
    titleKey: 'queueConfig.tabCalendars',
    breadcrumbKeys: ['nav.menuSchedulingRules'],
    keywords: ['calendar', 'holiday', '业务日历', '节假日'],
  },

  // ── Outbox (/observability/outbox) ──
  {
    id: 'outbox-events-tab',
    parentPath: '/observability/outbox',
    to: '/observability/outbox?tab=events&status=FAILED,GIVE_UP',
    titleKey: 'observability.outboxTabEvents',
    breadcrumbKeys: ['page.observabilityOutbox.title'],
    keywords: ['outbox', 'event', 'republish', '待补发事件', '失败事件', '无重试记录', '补发'],
  },
  {
    id: 'outbox-retry-tab',
    parentPath: '/observability/outbox',
    to: '/observability/outbox?tab=retry',
    titleKey: 'observability.outboxTabRetry',
    breadcrumbKeys: ['page.observabilityOutbox.title'],
    keywords: ['outbox', 'retry', 'republish', '重试记录', '重投'],
  },
  {
    id: 'outbox-delivery-tab',
    parentPath: '/observability/outbox',
    to: '/observability/outbox?tab=delivery',
    titleKey: 'observability.outboxTabDelivery',
    breadcrumbKeys: ['page.observabilityOutbox.title'],
    keywords: ['outbox', 'delivery', 'topic', '投递记录', '发送记录'],
  },

  // ── 审批中心 (/approvals) ──
  {
    id: 'approvals-general-tab',
    parentPath: '/approvals',
    to: '/approvals?tab=general',
    titleKey: 'approvals.tabGeneral',
    breadcrumbKeys: ['page.approvals.title'],
    keywords: ['approval', 'general', '通用审批', '发布审批', '重跑审批'],
  },
  {
    id: 'approvals-catchup-tab',
    parentPath: '/approvals',
    to: '/approvals?tab=catch-up',
    titleKey: 'approvals.tabCatchUp',
    breadcrumbKeys: ['page.approvals.title'],
    keywords: ['approval', 'catchup', 'catch-up', '补跑审批', '批次补跑'],
  },

  // ── 综合查询 (/observability/queries) ──
  {
    id: 'obs-queries-exec-logs',
    parentPath: '/observability/queries',
    to: '/observability/queries?tab=executionLogs',
    titleKey: 'observability.tabExecLogs',
    breadcrumbKeys: ['page.observabilityQueries.title'],
    keywords: ['log', 'execution', '执行日志', '运行日志'],
  },
  {
    id: 'obs-queries-dead-letters',
    parentPath: '/observability/queries',
    to: '/observability/queries?tab=deadLetters',
    titleKey: 'observability.tabDeadLetters',
    breadcrumbKeys: ['page.observabilityQueries.title'],
    keywords: ['dlq', 'dead', 'letter', '死信', '死信队列'],
  },
  {
    id: 'obs-queries-retries',
    parentPath: '/observability/queries',
    to: '/observability/queries?tab=retries',
    titleKey: 'observability.tabRetries',
    breadcrumbKeys: ['page.observabilityQueries.title'],
    keywords: ['retry', 'retries', '重试', '重试记录'],
  },
  {
    id: 'obs-queries-receipts',
    parentPath: '/observability/queries',
    to: '/observability/queries?tab=channelReceipts',
    titleKey: 'observability.tabChannelReceipts',
    breadcrumbKeys: ['page.observabilityQueries.title'],
    keywords: ['receipt', 'channel', '回执', '渠道回执'],
  },

  // ── 数据血缘与证据 (/observability/lineage) ──
  {
    id: 'obs-lineage-evidence',
    parentPath: '/observability/lineage',
    to: '/observability/lineage?tab=evidence',
    titleKey: 'lineageEvidence.tabEvidence',
    breadcrumbKeys: ['page.observabilityLineage.title'],
    keywords: ['lineage', 'evidence', '证据链', '血缘证据'],
  },
  {
    id: 'obs-lineage-readiness',
    parentPath: '/observability/lineage',
    to: '/observability/lineage?tab=readiness',
    titleKey: 'lineageEvidence.tabReadiness',
    breadcrumbKeys: ['page.observabilityLineage.title'],
    keywords: ['readiness', 'partition', '分区就绪', '就绪检查'],
  },

  // ── 审计中心 (/observability/audit) ──
  {
    id: 'obs-audit-operation',
    parentPath: '/observability/audit',
    to: '/observability/audit?tab=operation',
    titleKey: 'page.observabilityOperationAudits.title',
    breadcrumbKeys: ['page.observabilityAudit.title'],
    keywords: ['audit', 'operation', '操作审计', '行为审计'],
  },
  {
    id: 'obs-audit-file',
    parentPath: '/observability/audit',
    to: '/observability/audit?tab=file',
    titleKey: 'page.observabilityAudits.title',
    breadcrumbKeys: ['page.observabilityAudit.title'],
    keywords: ['audit', 'file', '文件审计', '敏感操作'],
  },
  {
    id: 'obs-audit-ai',
    parentPath: '/observability/audit',
    to: '/observability/audit?tab=ai',
    titleKey: 'aiChat.tabAudits',
    breadcrumbKeys: ['page.observabilityAudit.title'],
    keywords: ['ai', 'audit', 'AI 审计', '模型审计', '调用记录'],
  },

  // ── 配置发布与同步 (/config/management) ──
  {
    id: 'config-releases-tab',
    parentPath: '/config/management',
    accessPath: '/config/releases',
    to: '/config/management?tab=releases',
    titleKey: 'page.configReleases.title',
    breadcrumbKeys: ['page.configManagement.title'],
    keywords: ['release', 'publish', 'rollback', '发布', '发布管理', '配置发布'],
  },
  {
    id: 'config-mgmt-logs',
    parentPath: '/config/management',
    to: '/config/management?tab=logs',
    titleKey: 'configManagement.tabLogs',
    breadcrumbKeys: ['page.configManagement.title'],
    keywords: ['config', 'changelog', '变更日志', '配置变更'],
  },
  {
    id: 'config-mgmt-secrets',
    parentPath: '/config/management',
    to: '/config/management?tab=secrets',
    titleKey: 'configManagement.tabSecrets',
    breadcrumbKeys: ['page.configManagement.title'],
    keywords: ['secret', 'secrets', '密钥', '凭据'],
  },
  {
    id: 'config-mgmt-sync',
    parentPath: '/config/management',
    authorities: [AUTHORITY_ROLES.ADMIN],
    to: '/config/management?tab=sync',
    titleKey: 'configManagement.tabSync',
    breadcrumbKeys: ['page.configManagement.title'],
    keywords: ['sync', 'export', 'import', '配置同步', '跨环境同步'],
  },
  {
    id: 'config-mgmt-sync-logs',
    parentPath: '/config/management',
    authorities: [AUTHORITY_ROLES.ADMIN],
    to: '/config/management?tab=syncLogs',
    titleKey: 'configManagement.tabSyncLogs',
    breadcrumbKeys: ['page.configManagement.title'],
    keywords: ['sync', 'log', '同步日志', '同步记录'],
  },

  // ── 标签管理（收敛至平台设置 /system/settings?tab=tags，保留原权限 accessPath） ──
  {
    id: 'tags-resource-tab',
    parentPath: '/system/settings',
    accessPath: '/system/tags',
    to: '/system/settings?tab=tags&tagTab=resource',
    titleKey: 'tagManagement.tabResource',
    breadcrumbKeys: ['page.systemSettings.title', 'page.systemTags.title'],
    keywords: ['tag', 'resource', '资源标签', '绑定标签'],
    showInSidebar: false,
  },
  {
    id: 'tags-search-tab',
    parentPath: '/system/settings',
    accessPath: '/system/tags',
    to: '/system/settings?tab=tags&tagTab=search',
    titleKey: 'tagManagement.tabSearch',
    breadcrumbKeys: ['page.systemSettings.title', 'page.systemTags.title'],
    keywords: ['tag', 'search', '搜索标签', '反查资源'],
    showInSidebar: false,
  },

  // ── 运维诊断 (/ops/diagnostic) ──
  {
    id: 'ops-diagnostic-forensic',
    parentPath: '/ops/diagnostic',
    authorities: [AUTHORITY_ROLES.ADMIN],
    to: '/ops/diagnostic?section=forensic',
    titleKey: 'opsDiagnostic.forensicTitle',
    breadcrumbKeys: ['page.opsDiagnostic.title'],
    keywords: ['forensic', 'zip', 'sha256', 'audit', '取证', '取证包导出'],
  },

  // ── AI 助手 (/system/ai-chat) ──
  {
    id: 'ai-chat-workspace',
    parentPath: '/system/ai-chat',
    to: '/system/ai-chat',
    titleKey: 'aiChat.tabChat',
    breadcrumbKeys: ['page.systemAiChat.title'],
    keywords: ['ai', 'chat', 'assistant', 'llm', 'AI 助手', '对话', '问答'],
    showInSidebar: false,
  },
  {
    id: 'ai-chat-audits',
    parentPath: '/system/ai-chat',
    accessPath: '/observability/audit',
    authorities: [AUTHORITY_ROLES.ADMIN, AUTHORITY_ROLES.TENANT_ADMIN, AUTHORITY_ROLES.AUDITOR],
    to: '/observability/audit?tab=ai',
    titleKey: 'aiChat.tabAudits',
    breadcrumbKeys: ['page.systemAiChat.title'],
    keywords: ['ai', 'audit', 'AI 审计', '模型审计', '调用记录'],
    showInSidebar: false,
  },

  // ── 独立业务/账号入口（不占侧栏菜单，但在 ⌘K 权限范围内可直达） ──
  {
    id: 'job-definition-quick-create',
    parentPath: '/jobs/definitions',
    accessPath: '/jobs/definitions',
    authorities: [AUTHORITY_ROLES.ADMIN, AUTHORITY_ROLES.TENANT_ADMIN],
    to: '/jobs/definitions?action=create',
    titleKey: 'jobDefinitionList.headerNew',
    breadcrumbKeys: ['page.jobsDefinitions.title'],
    keywords: ['job', 'new', 'create', 'quick', '新建作业', '快速新建', '新增作业'],
    showInSidebar: false,
  },
  {
    id: 'job-definition-wizard',
    parentPath: '/jobs/definitions',
    accessPath: '/jobs/definitions/new',
    authorities: [AUTHORITY_ROLES.ADMIN],
    to: '/jobs/definitions/new',
    titleKey: 'jobDefinitionWizard.pageTitle',
    breadcrumbKeys: ['page.jobsDefinitions.title'],
    keywords: ['job', 'new', 'wizard', 'create', '新建作业', '新建作业向导', '作业向导'],
    showInSidebar: false,
  },
  {
    id: 'system-me-profile',
    parentPath: '/system/me',
    to: '/system/me',
    titleKey: 'nav.profile',
    breadcrumbKeys: ['nav.group.system'],
    keywords: ['me', 'profile', 'account', 'password', '个人中心', '我的账号', '修改密码'],
    showInSidebar: false,
  },
  {
    id: 'system-me-permissions',
    parentPath: '/system/me',
    to: '/system/me?tab=permissions',
    titleKey: 'page.systemUsers.title',
    breadcrumbKeys: ['nav.profile'],
    keywords: ['permission', 'role', 'self-check', '权限自查', '我的权限', '角色'],
    showInSidebar: false,
  },
  {
    id: 'system-status-page',
    parentPath: '/system/status',
    to: '/system/status',
    titleKey: 'page.systemStatus.title',
    breadcrumbKeys: ['nav.group.system'],
    keywords: ['status', 'health', 'service', 'uptime', '服务状态', '系统状态', '健康检查'],
    showInSidebar: false,
  },
]

/** 按父路径分组的侧边栏快捷子入口映射 */
export function subEntriesForSidebarPath(parentPath: string): CommandSubEntry[] {
  const normalized = parentPath.split(/[?#]/, 1)[0] || parentPath
  return COMMAND_SUB_ENTRIES.filter(
    (entry) => entry.parentPath === normalized && entry.showInSidebar !== false,
  )
}
