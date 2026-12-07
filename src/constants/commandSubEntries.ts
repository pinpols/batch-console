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
  // ── 调度快照 (/scheduler/snapshot) ──
  {
    id: 'snapshot-queues',
    parentPath: '/scheduler/snapshot',
    to: '/scheduler/snapshot?tab=queues',
    titleKey: 'schedulerSnapshot.kpiQueues',
    breadcrumbKeys: ['page.schedulerSnapshot.title'],
    keywords: ['queue', 'queues', '队列', '并发', '突发', 'burst'],
  },
  {
    id: 'snapshot-policies',
    parentPath: '/scheduler/snapshot',
    to: '/scheduler/snapshot?tab=policies',
    titleKey: 'schedulerSnapshot.kpiPolicies',
    breadcrumbKeys: ['page.schedulerSnapshot.title'],
    keywords: ['policy', 'policies', '策略', '配额', 'fairshare'],
  },
  {
    id: 'snapshot-workers',
    parentPath: '/scheduler/snapshot',
    to: '/scheduler/snapshot?tab=workers',
    titleKey: 'schedulerSnapshot.kpiWorkers',
    breadcrumbKeys: ['page.schedulerSnapshot.title'],
    keywords: ['worker', 'workers', '节点', '执行器', '负载', '心跳'],
  },
  {
    id: 'snapshot-history',
    parentPath: '/scheduler/snapshot',
    to: '/scheduler/snapshot?tab=history',
    titleKey: 'schedulerSnapshot.kpiHistory',
    breadcrumbKeys: ['page.schedulerSnapshot.title'],
    keywords: ['history', '历史', '采样', '快照历史'],
  },
  {
    id: 'snapshot-waits-graph',
    parentPath: '/scheduler/snapshot',
    authorities: [AUTHORITY_ROLES.ADMIN, AUTHORITY_ROLES.AUDITOR, AUTHORITY_ROLES.TENANT_ADMIN],
    to: '/scheduler/snapshot?tab=waits&waitTab=graph',
    titleKey: 'dependencyWaits.graph.title',
    breadcrumbKeys: ['page.schedulerSnapshot.title', 'dependencyWaits.title'],
    keywords: ['wait', 'dependency', 'graph', 'topology', '依赖等待', '等待关系图', '拓扑', '阻塞'],
  },
  {
    id: 'snapshot-waits-calendar',
    parentPath: '/scheduler/snapshot',
    authorities: [AUTHORITY_ROLES.ADMIN, AUTHORITY_ROLES.AUDITOR, AUTHORITY_ROLES.TENANT_ADMIN],
    to: '/scheduler/snapshot?tab=waits&waitTab=calendar',
    titleKey: 'dependencyWaits.calendarTab',
    breadcrumbKeys: ['page.schedulerSnapshot.title', 'dependencyWaits.title'],
    keywords: ['calendar', 'wait', '跨日历', '日历等待', '放行', '跳过'],
    showInSidebar: false,
  },
  {
    id: 'snapshot-waits-job',
    parentPath: '/scheduler/snapshot',
    authorities: [AUTHORITY_ROLES.ADMIN, AUTHORITY_ROLES.AUDITOR, AUTHORITY_ROLES.TENANT_ADMIN],
    to: '/scheduler/snapshot?tab=waits&waitTab=job',
    titleKey: 'dependencyWaits.jobTab',
    breadcrumbKeys: ['page.schedulerSnapshot.title', 'dependencyWaits.title'],
    keywords: ['job', 'wait', '作业依赖', '上游依赖'],
    showInSidebar: false,
  },
  {
    id: 'snapshot-waits-persistent',
    parentPath: '/scheduler/snapshot',
    authorities: [AUTHORITY_ROLES.ADMIN, AUTHORITY_ROLES.AUDITOR, AUTHORITY_ROLES.TENANT_ADMIN],
    to: '/scheduler/snapshot?tab=waits&waitTab=persistent',
    titleKey: 'dependencyWaits.persistentTab',
    breadcrumbKeys: ['page.schedulerSnapshot.title', 'dependencyWaits.title'],
    keywords: ['persistent', 'readiness', 'capacity', '持久化等待', '容量准入'],
    showInSidebar: false,
  },

  // ── 通知与投递 (/system/notifications) ──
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
  },
  {
    id: 'notify-route-preview',
    parentPath: '/system/notifications',
    authorities: [AUTHORITY_ROLES.ADMIN, AUTHORITY_ROLES.TENANT_ADMIN],
    to: '/system/notifications?tab=routePreview',
    titleKey: 'notificationManagement.tabRoutePreview',
    breadcrumbKeys: ['page.systemNotifications.title'],
    keywords: ['route', 'simulate', 'preview', '路由模拟', '演练'],
  },
  {
    id: 'notify-delivery-logs',
    parentPath: '/system/notifications',
    to: '/system/notifications?tab=deliveryLogs',
    titleKey: 'notificationManagement.tabDeliveryLogs',
    breadcrumbKeys: ['page.systemNotifications.title'],
    keywords: ['delivery', 'log', '投递日志', '发送记录'],
  },
  {
    id: 'notify-terminal-deliveries',
    parentPath: '/system/notifications',
    to: '/system/notifications?tab=terminalDeliveries',
    titleKey: 'notificationManagement.tabTerminalDeliveries',
    breadcrumbKeys: ['page.systemNotifications.title'],
    keywords: ['terminal', 'recover', 'replay', '终态通知', '终态恢复', '重发'],
  },
  {
    id: 'notify-event-catalog',
    parentPath: '/system/notifications',
    to: '/system/notifications?tab=eventCatalog',
    titleKey: 'notificationManagement.tabEventCatalog',
    breadcrumbKeys: ['page.systemNotifications.title'],
    keywords: ['event', 'catalog', 'kafka', '事件目录'],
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
    to: '/system/settings?tab=general&section=parameters',
    titleKey: 'page.systemParameters.title',
    breadcrumbKeys: ['page.systemSettings.title', 'platformSettingsHub.tabGeneral'],
    keywords: ['parameter', 'param', 'config', '系统参数', '全局参数'],
  },
  {
    id: 'settings-tags',
    parentPath: '/system/settings',
    accessPath: '/system/tags',
    to: '/system/settings?tab=general&section=tags',
    titleKey: 'page.systemTags.title',
    breadcrumbKeys: ['page.systemSettings.title', 'platformSettingsHub.tabGeneral'],
    keywords: ['tag', 'tags', 'label', '标签管理', '资源标签'],
  },
  {
    id: 'settings-tags-search',
    parentPath: '/system/settings',
    accessPath: '/system/tags',
    to: '/system/settings?tab=general&section=tags&tagTab=search',
    titleKey: 'tagManagement.tabSearch',
    breadcrumbKeys: ['page.systemSettings.title', 'page.systemTags.title'],
    keywords: ['tag', 'search', '搜索标签', '按标签查找'],
    showInSidebar: false,
  },
  {
    id: 'settings-shard-catalog',
    parentPath: '/system/settings',
    accessPath: '/ops/shard-catalog',
    to: '/system/settings?tab=general&section=shard-catalog',
    titleKey: 'shardManagementCenter.tabCatalog',
    breadcrumbKeys: ['page.systemSettings.title', 'platformSettingsHub.tabGeneral'],
    keywords: ['shard', 'catalog', '分片目录', '分片'],
  },
  {
    id: 'settings-shard-placements',
    parentPath: '/system/settings',
    accessPath: '/ops/tenant-placements',
    to: '/system/settings?tab=general&section=shard-placements',
    titleKey: 'shardManagementCenter.tabPlacements',
    breadcrumbKeys: ['page.systemSettings.title', 'platformSettingsHub.tabGeneral'],
    keywords: ['shard', 'placement', 'tenant', '租户分片', '分片分配'],
  },
  {
    id: 'settings-atomic-task-types',
    parentPath: '/system/settings',
    accessPath: '/system/atomic-task-types',
    to: '/system/settings?tab=atomic-task-types',
    titleKey: 'page.systemAtomicTaskTypes.title',
    breadcrumbKeys: ['page.systemSettings.title'],
    keywords: ['atomic', 'task', '原子节点', '原子任务'],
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
    to: '/files/templates?tab=templates',
    titleKey: 'fileTemplateList.tabTemplates',
    breadcrumbKeys: ['page.filesTemplates.title'],
    keywords: ['template', 'csv', 'excel', 'xml', 'json', '文件模板', '字段映射'],
  },
  {
    id: 'files-channels-tab',
    parentPath: '/files/templates',
    accessPath: '/files/channels',
    to: '/files/templates?tab=channels',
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
    keywords: ['pipeline', '流水线', '文件流水线'],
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
    keywords: ['fingerprint', 'capability', '指纹看板', '版本指纹'],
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
    keywords: ['sla', 'runtime', 'deadline', '作业监控', '超时告警'],
  },
  {
    id: 'alert-policy-freshness',
    parentPath: '/observability/job-monitoring-policies',
    accessPath: '/ops/asset-freshness-policies',
    to: '/observability/job-monitoring-policies?tab=freshness',
    titleKey: 'alertPolicyCenter.tabFreshness',
    breadcrumbKeys: ['nav.menuJobMonitoring'],
    keywords: ['freshness', 'stale', 'asset', '资产新鲜度', '新鲜度策略'],
  },

  // ── 使用统计与容量画像 (/observability/usage) ──
  {
    id: 'usage-summary-tab',
    parentPath: '/observability/usage',
    to: '/observability/usage?tab=usage',
    titleKey: 'page.observabilityUsage.title',
    breadcrumbKeys: ['page.observabilityUsage.title'],
    keywords: ['usage', 'analytics', '使用统计', '采用趋势'],
  },
  {
    id: 'usage-capacity-tab',
    parentPath: '/observability/usage',
    accessPath: '/ops/capacity-profile',
    to: '/observability/usage?tab=capacity',
    titleKey: 'page.opsCapacityProfile.title',
    breadcrumbKeys: ['page.observabilityUsage.title'],
    keywords: ['capacity', 'p95', 'throughput', '容量画像', '吞吐', '耗时'],
  },

  // ── 资源队列与窗口 (/governance/queues) ──
  {
    id: 'governance-queues-tab',
    parentPath: '/governance/queues',
    to: '/governance/queues?tab=queues',
    titleKey: 'queueConfig.tabQueues',
    breadcrumbKeys: ['page.governanceQueues.title'],
    keywords: ['queue', 'fairshare', '队列配置', '并发上限'],
  },
  {
    id: 'governance-windows-tab',
    parentPath: '/governance/queues',
    to: '/governance/queues?tab=windows',
    titleKey: 'queueConfig.tabWindows',
    breadcrumbKeys: ['page.governanceQueues.title'],
    keywords: ['window', 'time', '执行窗口', '批次窗口', '跨天'],
  },
  {
    id: 'governance-calendars-tab',
    parentPath: '/governance/queues',
    to: '/governance/queues?tab=calendars',
    titleKey: 'queueConfig.tabCalendars',
    breadcrumbKeys: ['page.governanceQueues.title'],
    keywords: ['calendar', 'holiday', '业务日历', '节假日'],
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
]

/** 按父路径分组的侧边栏快捷子入口映射 */
export function subEntriesForSidebarPath(parentPath: string): CommandSubEntry[] {
  const normalized = parentPath.split(/[?#]/, 1)[0] || parentPath
  return COMMAND_SUB_ENTRIES.filter(
    (entry) => entry.parentPath === normalized && entry.showInSidebar !== false,
  )
}
