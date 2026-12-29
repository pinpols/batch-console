export default {
  opsSummary: {
    title: 'Operations overview',
    description: 'View tenant pending tasks, today runs, run trends, distributions and SLA usage.',
  },
  approvals: {
    title: 'Approvals',
    description: 'Centralized approvals for releases, reruns and catch-up.',
  },
  reports: {
    title: 'Reports',
    description:
      'View 7-day execution trends and SLA overview, and export config, scheduler, runtime and audit reports.',
  },
  selfService: {
    title: 'My services',
    description: 'Check quotas and usage; submit reruns, retries and quota requests.',
  },
  jobsDefinitions: {
    title: 'Job definitions',
    description:
      'Set execution modes, parameters, retries and timeouts. Manage schedules in Workflow definitions.',
  },
  observabilityJobMonitoringPolicies: {
    title: 'Alert policies',
    description: 'Manage job monitoring threshold policies and asset freshness SLA policies.',
  },
  workflowDefinitions: {
    title: 'Workflow definitions',
    description: 'Connect jobs, set schedules and manage workflow versions and status.',
  },
  jobsPipelines: {
    title: 'Pipeline definitions',
    description: 'Maintain pipeline definitions and step ordering.',
  },
  workflowDesigner: {
    title: 'Workflow designer',
    description: 'Edit workflow nodes, conditional edges and join semantics.',
  },
  workflowViewer: {
    title: 'Workflow graph',
    description: 'Read-only DAG view for workflows; edit in the Workflow designer.',
  },
  monitorJobInstances: {
    title: 'Job runs',
    description: 'Inspect job runs and trigger rerun, cancel or terminate.',
  },
  runs: {
    title: 'All runs',
    description: 'Aggregated recent runs across jobs / workflows — a unified oncall entry.',
  },
  monitorJobSteps: {
    title: 'Job steps',
    description: 'Search job steps to locate step-level issues.',
  },
  monitorWorkflowRuns: {
    title: 'Workflow runs',
    description: 'Browse workflow run history and dive into node detail.',
  },
  schedulerSnapshot: {
    title: 'Scheduler overview',
    description:
      'View live effective quotas, queue load, worker samples, snapshot history and dependency waits.',
  },
  filesList: {
    title: 'Files',
    description:
      'Search file records by status and business type, with arrival-group governance and file upload.',
  },
  filesTemplates: {
    title: 'Templates & channels',
    description: 'Maintain file templates, formats, ingress channels and trigger policies.',
  },
  filesChannels: {
    title: 'File channels',
    description: 'Maintain file ingress channels and link them to templates / triggers.',
  },
  filesArrivalGroups: {
    title: 'File arrival groups',
    description: 'Maintain file arrival policies and handle missing/abnormal arrivals.',
  },
  filesPipelineObs: {
    title: 'File processing history',
    description: 'View file pipeline runs, stage details, dispatch records and error records.',
  },
  configReleases: {
    title: 'Config releases',
    description: 'Track release tickets and handle publish, approval and rollback.',
  },
  configManagement: {
    title: 'Configuration',
    description: 'Manage config releases, change logs, secrets and cross-environment sync.',
  },
  systemTags: {
    title: 'Tags',
    description: 'Maintain resource tags and search related objects by tag.',
  },
  configTenantPackage: {
    title: 'Bulk config import',
    description: 'Import tenant config bundles and apply atomically after validation.',
  },
  observabilityAlerts: {
    title: 'Alert events',
    description: 'View alert events and execute ack, silence and close.',
  },
  observabilityAlertRoutings: {
    title: 'Inactive alert routes',
    description: 'View reserved routing records; runtime alert delivery does not consume them.',
  },
  observabilityAudit: {
    title: 'Audit center',
    description: 'Search console operation audits and file operation audits in one place.',
  },
  observabilityAudits: {
    title: 'File audit',
    description: 'Query audit records for file import, export, dispatch and receipt operations.',
  },
  observabilityOperationAudits: {
    title: 'Operation audit',
    description:
      'Trail of all console user write actions (alerts / approvals / jobs / workers / outbox / API keys).',
  },
  observabilityUsage: {
    title: 'Usage & capacity',
    description: 'View daily tenant usage trends and capacity profiles by tenant, job or worker.',
  },
  observabilityOutbox: {
    title: 'Event delivery',
    description: 'View system event Outbox dispatch status and redelivery records.',
  },
  observabilityTrace: {
    title: 'Trace diagnostics',
    description:
      'Aggregate jobs, workflows, file pipelines, execution logs, alerts, Outbox, dead letters and audits by traceId.',
  },
  observabilityLineage: {
    title: 'Data lineage',
    description:
      'Query evidence chains by result_version or businessKey and verify asset partition readiness.',
  },
  systemNotifications: {
    title: 'Notifications',
    description:
      'Manage notification channels, subscriptions, webhooks and route previews; track delivery logs, terminal recovery and the event catalog.',
  },
  observabilityQueries: {
    title: 'Logs & traces',
    description:
      'Search execution logs, traces, dead letters, business retries and channel receipts.',
  },
  systemEventCatalog: {
    title: 'Event catalog',
    description: 'Browse system event types, topics and delivery contracts.',
  },
  workersManagement: {
    title: 'Workers',
    description: 'Inspect worker status and load, version fingerprints, and custom task types.',
  },
  systemTriggers: {
    title: 'Scheduled triggers',
    description: 'Check the next scheduled run and pause or resume workflow schedules.',
  },
  schedulerBatchDays: {
    title: 'Batch days',
    description:
      'Inspect batch-day status in calendar or table view, and run governance or replay.',
  },
  governanceQueues: {
    title: 'Resource queues',
    description: 'Maintain scheduler resource queues, concurrency limits and priorities.',
  },
  governanceQuota: {
    title: 'Tenant quotas',
    description: 'Manage tenant quota policies for concurrency, QPS and shard limits.',
  },
  governanceWindows: {
    title: 'Batch windows',
    description: 'Define time windows in which jobs are schedulable.',
  },
  governanceCalendars: {
    title: 'Business calendars',
    description: 'Maintain business calendars: working days, holidays and special days.',
  },
  systemTenants: {
    title: 'Tenants',
    description: 'Manage tenants: creation, status, bulk initialization and config copy.',
  },
  systemUserAccounts: {
    title: 'User accounts',
    description: 'Console accounts: username, display name, role, enable/disable, password reset.',
  },
  systemMe: {
    title: 'My account',
    description: 'Review the signed-in identity and manage account security.',
  },
  systemSettings: {
    title: 'Platform settings',
    description:
      'Centralize general settings (system parameters, tags, shards), atomic task types and maintenance settings.',
  },
  systemParameters: {
    title: 'System parameters',
    description: 'Maintain system-level key-value params for platform switches.',
  },
  systemMaintenance: {
    title: 'Maintenance settings',
    description: 'Set full freeze or read-only maintenance, with an announcement and recovery ETA.',
  },
  systemStatus: {
    title: 'Service status',
    description:
      'View real-time health of the control plane, worker fleet, and infrastructure along with recent status updates.',
  },
  systemApiKeys: {
    title: 'API keys',
    description: 'Create, view and revoke console API keys.',
  },
  systemAiChat: {
    title: 'AI assistant',
    description: 'Chat with the AI assistant and trace historical calls.',
  },
  opsDiagnostic: {
    title: 'Platform diagnostics',
    description:
      'Diagnose Kafka, Outbox and cluster health, with remediation and forensic bundle export.',
  },
  opsShardCatalog: {
    title: 'Database shards',
    description: 'Manage biz database shard catalog and tenant placement mappings.',
  },
  opsTenantPlacements: {
    title: 'Tenant placements',
    description: 'Maintain tenant-to-shard mapping: assign, move or unassign (fall back to hash).',
  },
  systemUsers: {
    title: 'My permissions',
    description: 'View current account role, permissions and accessible menus.',
  },
  logs: {
    title: 'Execution logs',
    description: 'Search execution/operation logs for audit and troubleshooting.',
  },
  opsBatchDayReplay: {
    title: 'Batch-day replay',
    description: 'Replay a historical batch day to backfill or fix that business day’s jobs.',
  },
  schedulerCatchUpApprovals: {
    title: 'Catch-up approvals',
    description: 'Approve scheduler catch-up requests and control historical backfill ranges.',
  },
  opsCustomTaskTypes: {
    title: 'Custom task types',
    description:
      'View custom task types registered by this tenant’s SDK workers, including descriptor, version and reporting worker.',
  },
  opsWorkerFingerprints: {
    title: 'Worker versions',
    description:
      'Aggregate this tenant’s active workers by build / SDK version to support SDK rollout monitoring and on-call triage.',
  },
  opsCapacityProfile: {
    title: 'Capacity analysis',
    description:
      'Aggregate runtime duration, throughput and file volume by tenant, job or worker for capacity assessment and planning.',
  },
  opsAssetFreshness: {
    title: 'Asset freshness policies',
    description: 'Manage JOB asset freshness SLA policies for missing and stale alerts.',
  },
  systemAtomicTaskTypes: {
    title: 'Built-in task types',
    description:
      'View parameter schema and safety-gate state for the four built-in atomic node types (sql / shell / stored_proc / http).',
  },
}
