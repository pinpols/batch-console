/**
 * 运行诊断 Harness 受控字典码的人类可读标签映射。
 * 未收录的未来字典码优雅回退为空字符串，由调用方直接展示原始 code。
 */

interface LocalizedLabel {
  zh: string
  en: string
}

const FACT_LABELS: Record<string, LocalizedLabel> = {
  INSTANCE_STATUS: { zh: '实例运行状态', en: 'Instance status' },
  CURRENT_ATTEMPT_NO: { zh: '当前执行轮次', en: 'Current attempt' },
  FAILURE_CLASS: { zh: '失败分类', en: 'Failure class' },
  ERROR_CODE: { zh: '错误码', en: 'Error code' },
  FAILED_STEP_CODE: { zh: '失败步骤', en: 'Failed step' },
  HAS_NEWER_ATTEMPT: { zh: '是否存在更新重跑', en: 'Newer attempt exists' },
  READY_TASK_COUNT: { zh: '待派发任务数', en: 'Ready tasks' },
  RUNNING_TASK_COUNT: { zh: '运行中任务数', en: 'Running tasks' },
  FAILED_TASK_COUNT: { zh: '失败任务数', en: 'Failed tasks' },
  EXPIRED_LEASE_COUNT: { zh: '租约过期任务数', en: 'Expired task leases' },
  OUTBOX_PENDING_COUNT: { zh: 'Outbox 待投递数', en: 'Pending outbox messages' },
  OUTBOX_FAILED_COUNT: { zh: 'Outbox 失败数', en: 'Failed outbox messages' },
  TARGET_GROUP_ONLINE_WORKERS: { zh: '目标分组在线节点', en: 'Target group online workers' },
  SHARED_POOL_FALLBACK_ONLINE_WORKERS: {
    zh: '共享池兜底在线节点',
    en: 'Shared pool fallback workers',
  },
  UPSTREAM_UNMET_COUNT: { zh: '未就绪上游依赖数', en: 'Unmet upstream dependencies' },
  WORKFLOW_RUN_STATUS: { zh: '工作流运行状态', en: 'Workflow run status' },
  WORKFLOW_CURRENT_NODE_CODE: { zh: '当前节点编码', en: 'Current node' },
  WORKFLOW_TOTAL_NODE_COUNT: { zh: '节点运行总数', en: 'Total node runs' },
  WORKFLOW_FAILED_NODE_COUNT: { zh: '失败节点数', en: 'Failed nodes' },
  WORKFLOW_RUNNING_NODE_COUNT: { zh: '运行中节点数', en: 'Running nodes' },
  WORKFLOW_WAITING_NODE_COUNT: { zh: '等待/暂停节点数', en: 'Waiting nodes' },
  WORKFLOW_SKIPPED_NODE_COUNT: { zh: '已跳过节点数', en: 'Skipped nodes' },
  WORKFLOW_FAILED_NODE_CODE: { zh: '首个失败节点', en: 'First failed node' },
  WORKFLOW_FAILED_NODE_ERROR_CODE: { zh: '失败节点错误码', en: 'Failed node error code' },
  DLQ_SOURCE_TYPE: { zh: '死信来源类型', en: 'Dead letter source type' },
  DLQ_REPLAY_STATUS: { zh: '重放状态', en: 'Replay status' },
  DLQ_REPLAY_COUNT: { zh: '已重放次数', en: 'Replay attempts' },
  DLQ_ERROR_CLASS: { zh: '异常分类', en: 'Error class' },
  DLQ_HAS_LAST_REPLAY_RESULT: { zh: '存在上次重放回执', en: 'Has last replay result' },
  DLQ_PAYLOAD_AVAILABLE: { zh: '重放载荷引用就绪', en: 'Payload reference available' },
  FILE_STATUS: { zh: '文件流水线状态', en: 'File pipeline status' },
  FILE_STORAGE_TYPE: { zh: '存储介质类型', en: 'Storage type' },
  FILE_BIZ_TYPE: { zh: '业务文件分类', en: 'Business file type' },
  FILE_CHECKSUM_STATUS: { zh: '校验和核验状态', en: 'Checksum verification' },
  FILE_DQ_REJECTED_COUNT: { zh: 'DQ 拒收行数', en: 'DQ rejected rows' },
  FILE_QUARANTINE_REASON_CODE: { zh: '隔离原因码', en: 'Quarantine reason code' },
  CONFIG_RELEASE_STATUS: { zh: '发布单状态', en: 'Release status' },
  CONFIG_TYPE: { zh: '配置类型', en: 'Config type' },
  CONFIG_VERSION_NO: { zh: '配置版本号', en: 'Version number' },
  CONFIG_ACTIVATION_MODE: { zh: '生效方式', en: 'Activation mode' },
  CONFIG_RESTART_REQUIRED: { zh: '是否需要重启生效', en: 'Restart required' },
  CONFIG_APPLY_CONFIRMATION_STATUS: { zh: '应用确认状态', en: 'Apply confirmation' },
  CONFIG_PAYLOAD_CHANGED: { zh: '载荷内容是否变更', en: 'Payload changed' },
  CONFIG_GRAY_SCOPE_CHANGED: { zh: '灰度范围是否变更', en: 'Gray scope changed' },
  CONFIG_STATUS_CHANGED: { zh: '发布状态是否变更', en: 'Status changed' },
  CONFIG_DRY_RUN_VALIDATION_PASSED: { zh: 'Dry-run 校验是否通过', en: 'Dry-run validation passed' },
  DAILY_SCHEDULED_DEFINITIONS: { zh: '当日计划定义数', en: 'Scheduled definitions' },
  DAILY_UNCOVERED_DEFINITIONS: { zh: '当日未覆盖定义数', en: 'Uncovered definitions' },
  DAILY_FAILED_JOBS: { zh: '当日失败作业数', en: 'Failed jobs' },
  DAILY_RUNNING_JOBS: { zh: '当前运行中作业数', en: 'Running jobs' },
  DAILY_SLA_BREACHES: { zh: 'SLA 违约数', en: 'SLA breaches' },
  DAILY_OPEN_ALERTS: { zh: '未关闭告警数', en: 'Open alerts' },
  DAILY_CRITICAL_ALERTS: { zh: '严重告警数', en: 'Critical alerts' },
  DAILY_PENDING_APPROVALS: { zh: '待审批数', en: 'Pending approvals' },
  DAILY_OFFLINE_WORKERS: { zh: '离线 Worker 数', en: 'Offline workers' },
  DAILY_OUTBOX_FAILURES: { zh: 'Outbox 投递失败数', en: 'Outbox delivery failures' },
}

const FINDING_LABELS: Record<string, LocalizedLabel> = {
  FACT_CONFLICT_DETECTED: { zh: '检测到跨查询状态冲突', en: 'Cross-query fact conflict detected' },
  STALE_EVIDENCE_DETECTED: { zh: '部分诊断证据已过期', en: 'Stale diagnosis evidence detected' },
  NEWER_ATTEMPT_EXISTS: { zh: '存在更新的重跑尝试', en: 'A newer retry attempt exists' },
  INSTANCE_NOT_IN_FAILED_STATUS: {
    zh: '实例当前并非失败状态',
    en: 'Instance is not in failed state',
  },
  INSTANCE_ALREADY_TERMINAL: { zh: '实例已处于终态', en: 'Instance is already terminal' },
  SCENARIO_NOT_ENABLED: { zh: '当前诊断场景未启用', en: 'Diagnosis scenario is not enabled' },
  INSUFFICIENT_EVIDENCE: { zh: '可用诊断证据不足', en: 'Insufficient diagnosis evidence' },
  FAILURE_CLASS_INFRASTRUCTURE: { zh: '基础设施类失败', en: 'Infrastructure failure' },
  FAILURE_CLASS_DATA_QUALITY: { zh: '数据质量类失败', en: 'Data quality failure' },
  FAILURE_CLASS_BUSINESS_RULE: { zh: '业务规则校验失败', en: 'Business rule failure' },
  FAILURE_CLASS_CONFIG: { zh: '配置类失败', en: 'Configuration failure' },
  FAILURE_CLASS_UPSTREAM_DELAY: { zh: '上游依赖延迟导致失败', en: 'Upstream delay failure' },
  FAILURE_CLASS_TIMEOUT: { zh: '执行超时导致失败', en: 'Execution timeout failure' },
  FAILURE_CLASS_EXPLICIT_UNKNOWN: {
    zh: '失败分类标记为未知，需结合日志定位',
    en: 'Failure class explicitly marked unknown',
  },
  FAILURE_CLASS_UNRECOGNIZED: { zh: '未识别的失败分类', en: 'Unrecognized failure class' },
  FAILURE_CLASS_UNAVAILABLE: { zh: '未采集到失败分类', en: 'Failure class unavailable' },
  ERROR_CODE_RECORDED: { zh: '已记录明确错误码', en: 'Explicit error code recorded' },
  FAILED_STEP_IDENTIFIED: { zh: '已定位到失败步骤', en: 'Failed step identified' },
  FAILED_TASKS_PRESENT: { zh: '存在失败子任务', en: 'Failed child tasks present' },
  REPEATED_ATTEMPT_FAILURE: { zh: '多次重跑仍连续失败', en: 'Repeated attempt failure' },
  TERMINAL_INSTANCE_HAS_ACTIVE_CHILDREN: {
    zh: '终态实例仍存在活跃子任务',
    en: 'Terminal instance still has active child tasks',
  },
  UPSTREAM_DEPENDENCY_UNMET: { zh: '上游依赖尚未就绪', en: 'Upstream dependencies unmet' },
  NO_ONLINE_WORKER_FOR_GROUP: {
    zh: '目标执行分组无在线 Worker',
    en: 'No online worker in target group',
  },
  SHARED_POOL_FALLBACK_AVAILABLE: {
    zh: '存在可用共享池兜底 Worker',
    en: 'Shared pool fallback workers available',
  },
  NO_ELIGIBLE_WORKER_CONFIRMED: {
    zh: '确认无可用路由 Worker 节点',
    en: 'Confirmed no eligible worker nodes',
  },
  SHARED_POOL_FALLBACK_UNVERIFIED: {
    zh: '共享池兜底能力尚未核实',
    en: 'Shared pool fallback unverified',
  },
  WORKER_AVAILABILITY_UNVERIFIED: {
    zh: 'Worker 在线状态尚未核实',
    en: 'Worker availability unverified',
  },
  EXPIRED_TASK_LEASES_DETECTED: {
    zh: '存在租约过期的执行任务',
    en: 'Expired task leases detected',
  },
  OUTBOX_PENDING_BACKLOG: { zh: 'Outbox 存在待投递积压', en: 'Outbox pending backlog' },
  OUTBOX_DELIVERY_FAILED: {
    zh: 'Outbox 存在投递失败记录',
    en: 'Outbox delivery failures detected',
  },
  READY_TASKS_WAITING: { zh: '存在待派发任务等待执行', en: 'Ready tasks waiting for dispatch' },
  TASKS_CURRENTLY_RUNNING: { zh: '仍有任务正在执行中', en: 'Tasks currently running' },
  WORKFLOW_RUN_FAILED: { zh: '工作流运行已失败', en: 'Workflow run failed' },
  WORKFLOW_FAILED_NODES_PRESENT: { zh: '存在失败工作流节点', en: 'Failed workflow nodes present' },
  WORKFLOW_NODE_ERROR_CODE_RECORDED: {
    zh: '失败节点已记录明确错误码',
    en: 'Failed node recorded an explicit error code',
  },
  WORKFLOW_RUN_PAUSED: {
    zh: '工作流已暂停，等待人工介入或恢复',
    en: 'Workflow run is paused awaiting operator action',
  },
  WORKFLOW_NODES_WAITING: { zh: '存在等待中的工作流节点', en: 'Workflow nodes waiting' },
  WORKFLOW_NODES_RUNNING: {
    zh: '仍有工作流节点正在执行中',
    en: 'Workflow nodes currently running',
  },
  WORKFLOW_RUN_ALREADY_TERMINAL: {
    zh: '工作流已处于非失败终态',
    en: 'Workflow run is already in a non-failed terminal state',
  },
  DLQ_PENDING_REPLAY: { zh: '死信待重放，请先核查幂等前置条件', en: 'Dead letter pending replay' },
  DLQ_REPLAY_IN_PROGRESS: { zh: '死信正在重放执行中', en: 'Dead letter replay in progress' },
  DLQ_REPLAY_GIVE_UP: { zh: '死信已放弃重试，需排查源端根因', en: 'Dead letter replay gave up' },
  DLQ_REPLAY_ALREADY_SUCCEEDED: { zh: '死信已成功重放完结', en: 'Dead letter replay succeeded' },
  DLQ_REPEATED_REPLAY_ATTEMPTS: {
    zh: '多次重放仍未恢复',
    en: 'Repeated dead letter replay attempts',
  },
  FILE_PIPELINE_FAILED: { zh: '文件流水线处理失败', en: 'File pipeline processing failed' },
  FILE_CHECKSUM_MISMATCH: { zh: '文件校验和不匹配或损坏', en: 'File checksum mismatch' },
  FILE_DQ_VIOLATIONS_PRESENT: {
    zh: '存在数据质量（DQ）拒收行',
    en: 'Data quality violations present',
  },
  FILE_QUARANTINED: { zh: '文件已进入隔离区', en: 'File quarantined' },
  FILE_STILL_PROCESSING: { zh: '文件仍在流转或已就绪', en: 'File in pipeline or ready' },
  CONFIG_DRY_RUN_VALIDATION_FAILED: {
    zh: '配置 Dry-run 契约校验未通过',
    en: 'Config dry-run validation failed',
  },
  CONFIG_RESTART_WINDOW_REQUIRED: {
    zh: '该配置变更需要安排重启窗口生效',
    en: 'Config change requires a restart window',
  },
  CONFIG_GRAY_SCOPE_CHANGED: {
    zh: '灰度放量范围发生变更',
    en: 'Gray rollout scope changed',
  },
  CONFIG_PAYLOAD_MODIFIED: {
    zh: '配置载荷内容存在差异',
    en: 'Config payload diff detected',
  },
  CONFIG_APPLY_UNCONFIRMED: {
    zh: '配置应用确认尚未完成',
    en: 'Config apply confirmation pending or failed',
  },
  CONFIG_READY_FOR_REVIEW: {
    zh: '配置发布单基础校验通过，可进入常规复核',
    en: 'Config release passed baseline checks for review',
  },
  DAILY_CRITICAL_ALERTS_OPEN: {
    zh: '当日存在未关闭严重告警',
    en: 'Open critical alerts detected',
  },
  DAILY_FAILED_JOBS_PRESENT: {
    zh: '当日存在失败作业实例',
    en: 'Failed job instances present',
  },
  DAILY_SLA_BREACHES_PRESENT: {
    zh: '当日存在 SLA 违约风险/记录',
    en: 'SLA breaches detected',
  },
  DAILY_UNCOVERED_DEFINITIONS_PRESENT: {
    zh: '当日存在尚未触发的计划定义',
    en: 'Scheduled definitions not yet covered',
  },
  DAILY_OUTBOX_FAILURES_PRESENT: {
    zh: '当日存在 Outbox 投递失败记录',
    en: 'Outbox delivery failures detected',
  },
  DAILY_PENDING_APPROVALS_PRESENT: {
    zh: '存在待人工处理的审批单',
    en: 'Pending approvals awaiting action',
  },
  DAILY_OFFLINE_WORKERS_PRESENT: {
    zh: '存在离线执行器节点',
    en: 'Offline worker nodes detected',
  },
  DAILY_HANDOVER_NOMINAL: {
    zh: '当前业务日未检出显著阻塞或故障，运行平稳',
    en: 'Business day is nominal with no major blockers',
  },
}

const CHECK_LABELS: Record<string, LocalizedLabel> = {
  REFRESH_STALE_OR_CONFLICTED_SNAPSHOT: {
    zh: '刷新过期或冲突的诊断快照',
    en: 'Refresh stale or conflicted snapshot',
  },
  INSPECT_LATEST_ATTEMPT: { zh: '核查最新一次重跑实例', en: 'Inspect latest retry attempt' },
  VERIFY_CURRENT_INSTANCE_STATUS: {
    zh: '核实当前实例最新状态',
    en: 'Verify current instance status',
  },
  COLLECT_MISSING_DIAGNOSIS_FACTS: {
    zh: '补采缺失的诊断事实',
    en: 'Collect missing diagnosis facts',
  },
  INSPECT_EXECUTION_LOGS: {
    zh: '排查执行日志与错误堆栈',
    en: 'Inspect execution logs and stack trace',
  },
  CHECK_DOWNSTREAM_INFRA_HEALTH: {
    zh: '检查下游基础设施健康状态',
    en: 'Check downstream infrastructure health',
  },
  INSPECT_DATA_QUALITY_VIOLATIONS: {
    zh: '核查数据质量校验失败明细',
    en: 'Inspect data quality violation details',
  },
  INSPECT_BUSINESS_RULE_REJECTION: {
    zh: '核查业务规则拒绝原因',
    en: 'Inspect business rule rejection details',
  },
  VERIFY_JOB_AND_CHANNEL_CONFIG: {
    zh: '核对作业定义与通道配置',
    en: 'Verify job definition and channel config',
  },
  CHECK_UPSTREAM_DEPENDENCIES: {
    zh: '核查上游依赖就绪状态',
    en: 'Check upstream dependency readiness',
  },
  CHECK_TIMEOUT_AND_WORKER_HEALTH: {
    zh: '核查超时阈值与 Worker 健康度',
    en: 'Check timeout limits and worker health',
  },
  INSPECT_FAILED_STEP_CONTEXT: {
    zh: '查看失败步骤上下文与入参',
    en: 'Inspect failed step context',
  },
  INSPECT_FAILED_TASKS: {
    zh: '查看失败分区与技术任务明细',
    en: 'Inspect failed tasks and partitions',
  },
  COMPARE_ATTEMPT_HISTORY: { zh: '对比历史重试记录差异', en: 'Compare attempt history' },
  CHECK_TERMINAL_ACTIVE_CHILDREN: {
    zh: '核查终态实例残留的活跃子任务',
    en: 'Check active child tasks under terminal instance',
  },
  CHECK_WORKER_GROUP_CAPACITY: {
    zh: '检查目标 Worker 分组在线容量',
    en: 'Check target worker group capacity',
  },
  CHECK_SHARED_POOL_ROUTING: {
    zh: '核查共享池路由与兜底策略',
    en: 'Check shared pool routing policy',
  },
  CHECK_ELIGIBLE_ROUTES: {
    zh: '检查作业可用执行路由与节点',
    en: 'Check eligible execution routes',
  },
  VERIFY_WORKER_REGISTRY_STATUS: {
    zh: '核实 Worker 注册心跳状态',
    en: 'Verify worker registry heartbeat status',
  },
  CHECK_EXPIRED_TASK_LEASES: { zh: '核查租约过期任务回收情况', en: 'Check expired task leases' },
  CHECK_OUTBOX_DELIVERY_STATUS: {
    zh: '核查 Outbox 投递失败记录',
    en: 'Check outbox delivery failures',
  },
  CHECK_OUTBOX_BACKLOG: { zh: '核查 Outbox 待投递队列积压', en: 'Check outbox pending backlog' },
  CHECK_READY_TASK_DISPATCH: { zh: '核查待派发任务调度消费情况', en: 'Check ready task dispatch' },
  CHECK_RUNNING_TASK_PROGRESS: {
    zh: '核查运行中任务心跳与进度',
    en: 'Check running task progress',
  },
  INSPECT_WORKFLOW_FAILED_NODES: {
    zh: '排查失败工作流节点明细与错误码',
    en: 'Inspect failed workflow nodes and error codes',
  },
  INSPECT_WORKFLOW_NODE_JOB_INSTANCE: {
    zh: '下钻失败节点关联的作业实例详情',
    en: 'Inspect job instance linked to failed node',
  },
  CHECK_WORKFLOW_PAUSE_OR_GATE: {
    zh: '核查工作流暂停状态与审批/人工门控',
    en: 'Check workflow pause state and manual gate',
  },
  CHECK_WORKFLOW_RUNNING_NODES: {
    zh: '核查运行中节点进度与关联作业',
    en: 'Check running workflow node progress',
  },
  VERIFY_WORKFLOW_RUN_STATUS: {
    zh: '核实工作流当前最新运行状态',
    en: 'Verify current workflow run status',
  },
  INSPECT_DLQ_SOURCE_EXECUTION: {
    zh: '排查死信来源任务与失败根因日志',
    en: 'Inspect dead letter source execution logs',
  },
  CHECK_DLQ_REPLAY_PREREQUISITES: {
    zh: '核查重放幂等与外部副作用前置条件',
    en: 'Check replay idempotency and external side-effect prerequisites',
  },
  CHECK_DLQ_REPLAY_PROGRESS: {
    zh: '跟进当前重放任务进度与结果回执',
    en: 'Check ongoing replay progress and receipt',
  },
  VERIFY_DLQ_REPLAY_STATUS: {
    zh: '核实死信重放终态与下游一致性',
    en: 'Verify dead letter replay terminal status',
  },
  INSPECT_FILE_PIPELINE_LOGS: {
    zh: '排查文件导入/解析流水线执行日志',
    en: 'Inspect file pipeline execution logs',
  },
  VERIFY_FILE_CHECKSUM_AND_ARRIVAL: {
    zh: '核对文件到达回执与校验和完整性',
    en: 'Verify file arrival receipt and checksum integrity',
  },
  INSPECT_FILE_DQ_VIOLATIONS: {
    zh: '查看数据质量（DQ）拒收明细与规则阈值',
    en: 'Inspect data quality violation details and thresholds',
  },
  VERIFY_FILE_RECORD_STATUS: {
    zh: '核实文件当前流水线状态与下游消费',
    en: 'Verify current file pipeline status',
  },
  INSPECT_CONFIG_DRY_RUN_VALIDATION: {
    zh: '逐项核对 Dry-run 校验报错与字段契约',
    en: 'Inspect dry-run validation errors and schema rules',
  },
  VERIFY_CONFIG_RESTART_WINDOW: {
    zh: '确认非热更新配置对应的重启窗口与影响范围',
    en: 'Confirm restart window and blast radius',
  },
  REVIEW_CONFIG_GRAY_SCOPE: {
    zh: '复核灰度范围变更覆盖的租户与作业边界',
    en: 'Review updated gray rollout scope boundaries',
  },
  REVIEW_CONFIG_PAYLOAD_DIFF: {
    zh: '逐字段复核配置载荷差异与回滚预案',
    en: 'Review payload diff and rollback plan',
  },
  VERIFY_CONFIG_APPLY_CONFIRMATION: {
    zh: '核查配置应用确认回执与同步日志',
    en: 'Verify config apply confirmation and sync logs',
  },
  VERIFY_CONFIG_RELEASE_VERSION: {
    zh: '确认目标版本号与审批上下文一致',
    en: 'Verify release version matches approval context',
  },
  TRIAGE_DAILY_CRITICAL_ALERTS: {
    zh: '优先处置未关闭的严重告警并核对根因',
    en: 'Triage open critical alerts first',
  },
  INSPECT_DAILY_FAILED_JOBS: {
    zh: '核查当日失败作业实例的失败分类与重跑前置条件',
    en: 'Inspect failed job instances and rerun prerequisites',
  },
  VERIFY_DAILY_SLA_DEADLINES: {
    zh: '复核 SLA 违约作业的下游截止时间与通知状态',
    en: 'Verify SLA deadlines and downstream impact',
  },
  CHECK_DAILY_UNCOVERED_SCHEDULE: {
    zh: '核对未覆盖计划定义是否属于延迟触发或窗口未开',
    en: 'Check whether uncovered definitions are waiting on windows or missed',
  },
  CHECK_DAILY_OUTBOX_FAILURES: {
    zh: '核查 Outbox 投递失败记录与下游回调完整性',
    en: 'Check outbox delivery failures and callbacks',
  },
  REVIEW_DAILY_PENDING_APPROVALS: {
    zh: '跟进待审批单据避免阻塞发布或补跑流程',
    en: 'Review pending approvals before shift handover',
  },
  CHECK_DAILY_WORKER_AVAILABILITY: {
    zh: '核实离线 Worker 节点状态与可用槽位余量',
    en: 'Verify offline worker status and slot capacity',
  },
  CONFIRM_DAILY_HANDOVER_SUMMARY: {
    zh: '核对当日关键指标并完成平稳值班交接',
    en: 'Confirm key metrics and complete nominal handover',
  },
}

const KNOWLEDGE_LABELS: Record<string, LocalizedLabel> = {
  'KB-06-INFRASTRUCTURE': { zh: '基础设施故障排查指南', en: 'Infrastructure failure triage guide' },
  'KB-06-DATA-QUALITY': { zh: '数据质量异常排查指南', en: 'Data quality failure triage guide' },
  'KB-06-BUSINESS-RULE': { zh: '业务规则拒绝排查指南', en: 'Business rule rejection guide' },
  'KB-06-CONFIG': { zh: '作业与通道配置排查指南', en: 'Job and channel configuration guide' },
  'KB-06-UPSTREAM-DELAY': {
    zh: '上游依赖延迟排查指南',
    en: 'Upstream delay troubleshooting guide',
  },
  'KB-06-TIMEOUT': { zh: '作业执行超时排查指南', en: 'Execution timeout troubleshooting guide' },
  'KB-06-UNKNOWN': { zh: '未知失败分类排查指南', en: 'Unknown failure classification guide' },
  'KB-07-NO-WORKER': {
    zh: '分组无在线 Worker 排查指南',
    en: 'No online worker troubleshooting guide',
  },
  'KB-07-SHARED-POOL-FALLBACK': {
    zh: '共享池兜底路由说明',
    en: 'Shared pool fallback routing guide',
  },
  'KB-07-EXPIRED-LEASE': { zh: '任务租约过期恢复指南', en: 'Expired task lease recovery guide' },
  'KB-07-OUTBOX-BACKLOG': { zh: 'Outbox 积压排查指南', en: 'Outbox backlog troubleshooting guide' },
  'KB-07-OUTBOX-FAILED': { zh: 'Outbox 投递失败排查指南', en: 'Outbox delivery failure guide' },
  'KB-07-TERMINAL-ACTIVE-CHILDREN': {
    zh: '终态实例活跃子任务排查指南',
    en: 'Terminal instance active children guide',
  },
  'KB-07-UPSTREAM-DEPENDENCY': {
    zh: '上游依赖阻塞排查指南',
    en: 'Upstream dependency wait guide',
  },
  'KB-08-WORKFLOW-FAILED': {
    zh: '工作流节点失败排查指南',
    en: 'Workflow failed node troubleshooting guide',
  },
  'KB-08-WORKFLOW-PAUSED': {
    zh: '工作流暂停与人工门控排查指南',
    en: 'Workflow pause and manual gate guide',
  },
  'KB-08-WORKFLOW-WAITING': {
    zh: '工作流节点等待阻塞排查指南',
    en: 'Workflow waiting node troubleshooting guide',
  },
  'KB-09-DLQ-GIVE-UP': {
    zh: '死信放弃重试根因排查指南',
    en: 'Dead letter give-up troubleshooting guide',
  },
  'KB-09-DLQ-PENDING': {
    zh: '死信安全重放前置核查指南',
    en: 'Dead letter safe replay checklist',
  },
  'KB-09-DLQ-REPLAYING': {
    zh: '死信重放中状态跟进指南',
    en: 'Dead letter replaying status guide',
  },
  'KB-10-FILE-CHECKSUM': {
    zh: '文件校验和不匹配排查指南',
    en: 'File checksum mismatch troubleshooting guide',
  },
  'KB-10-FILE-DQ-VIOLATION': {
    zh: '数据质量（DQ）拒收异常排查指南',
    en: 'Data quality violation troubleshooting guide',
  },
  'KB-10-FILE-QUARANTINED': {
    zh: '文件隔离与人工放行排查指南',
    en: 'File quarantine troubleshooting guide',
  },
  'KB-11-CONFIG-DRY-RUN-FAILED': {
    zh: '配置发布 Dry-run 预检失败核查指南',
    en: 'Config release dry-run failure review guide',
  },
  'KB-11-CONFIG-RESTART-WINDOW': {
    zh: '配置重启生效窗口与发布顺序指南',
    en: 'Config restart window and rollout guide',
  },
  'KB-11-CONFIG-GRAY-SCOPE': {
    zh: '灰度配置放量范围复核指南',
    en: 'Gray rollout scope review guide',
  },
  'KB-12-DAILY-CRITICAL-ALERTS': {
    zh: '值班交接严重告警优先处置指南',
    en: 'Shift handover critical alert triage guide',
  },
  'KB-12-DAILY-FAILED-AND-SLA': {
    zh: '日批失败作业与 SLA 风险核查指南',
    en: 'Daily failed jobs and SLA risk guide',
  },
  'KB-12-DAILY-UNCOVERED-SCHEDULE': {
    zh: '当日未覆盖计划定义与窗口核对指南',
    en: 'Uncovered daily schedule verification guide',
  },
  'KB-12-DAILY-OUTBOX-AND-WORKERS': {
    zh: 'Outbox 失败与离线 Worker 交接核查指南',
    en: 'Outbox failure and offline worker handover guide',
  },
}

const SOURCE_LABELS: Record<string, LocalizedLabel> = {
  job_instance: { zh: '作业实例', en: 'Job instance' },
  job_step_instance: { zh: '作业步骤', en: 'Job step' },
  job_attempt: { zh: '重跑记录', en: 'Attempt history' },
  cluster_diagnostic: { zh: '集群诊断', en: 'Cluster diagnostic' },
  dependency_wait: { zh: '依赖等待', en: 'Dependency wait' },
  workflow_run: { zh: '工作流运行', en: 'Workflow run' },
  workflow_node_run: { zh: '工作流节点', en: 'Workflow node' },
  dead_letter_task: { zh: '死信任务', en: 'Dead letter task' },
  file_record: { zh: '文件记录', en: 'File record' },
  config_release: { zh: '配置发布单', en: 'Config release' },
  daily_progress: { zh: '业务日进度', en: 'Daily progress' },
  ops_summary: { zh: '运行态势摘要', en: 'Ops summary' },
}

function pickLocalized(map: Record<string, LocalizedLabel>, key: string, locale: string): string {
  const entry = map[key]
  if (!entry) return ''
  return locale.toLowerCase().startsWith('en') ? entry.en : entry.zh
}

export function resolveDiagnosisFactLabel(code: string, locale: string): string {
  return pickLocalized(FACT_LABELS, code, locale)
}

export function resolveDiagnosisFindingLabel(code: string, locale: string): string {
  return pickLocalized(FINDING_LABELS, code, locale)
}

export function resolveDiagnosisCheckLabel(code: string, locale: string): string {
  return pickLocalized(CHECK_LABELS, code, locale)
}

export function resolveDiagnosisKnowledgeLabel(ref: string, locale: string): string {
  return pickLocalized(KNOWLEDGE_LABELS, ref, locale)
}

export function resolveDiagnosisSourceLabel(source: string, locale: string): string {
  return pickLocalized(SOURCE_LABELS, source, locale) || source
}

/**
 * 排序降级 / 门控 / 状态冲突原因码到 i18n key 的映射。
 */
export const RANKING_DEGRADATION_REASON_KEYS = new Map<string, string>([
  ['MODEL_RANKING_DISABLED', 'aiDiag.harness.rankingReasonDisabled'],
  ['AI_ASSISTANT_DISABLED', 'aiDiag.harness.rankingReasonAssistantDisabled'],
  ['AI_ASSISTANT_ACCESS_NOT_GRANTED', 'aiDiag.harness.rankingReasonAccessNotGranted'],
  ['AI_MONTHLY_BUDGET_EXCEEDED', 'aiDiag.harness.rankingReasonMonthlyBudgetExceeded'],
  ['AI_BUDGET_UNAVAILABLE', 'aiDiag.harness.rankingReasonBudgetUnavailable'],
  [
    'ATTEMPT_CONFLICT_REFRESH_REQUIRED',
    'aiDiag.harness.rankingReasonAttemptConflictRefreshRequired',
  ],
  ['RANKING_CONCURRENCY_LIMITED', 'aiDiag.harness.rankingReasonConcurrencyLimited'],
  ['RANKING_CIRCUIT_OPEN', 'aiDiag.harness.rankingReasonCircuitOpen'],
  ['MODEL_RANKING_UNAVAILABLE', 'aiDiag.harness.rankingReasonUnavailable'],
])

/**
 * 顶部诊断降级原因码到 i18n key 的映射。
 */
export const TOP_DEGRADATION_REASON_KEYS = new Map<string, string>([
  ...RANKING_DEGRADATION_REASON_KEYS.entries(),
  ['DIAGNOSIS_TIMEOUT', 'aiDiag.harness.degradedReasonTimeout'],
  ['PARTIAL_FACT_COLLECTION', 'aiDiag.harness.degradedReasonPartial'],
  ['SNAPSHOT_PARTIAL', 'aiDiag.harness.degradedReasonPartial'],
])

/**
 * 本控制台已登记的只读运维/作业路由前缀白名单（与 src/router/index.ts 精确对齐）。
 * 仅允许导航至站内只读查看/排查视图，禁止跳往外部地址、协议相对地址或写操作向导。
 */
const SAFE_INTERNAL_ROUTE_PREFIXES: readonly string[] = [
  '/ops/summary',
  '/ops/diagnostic',
  '/ops/custom-task-types',
  '/ops/worker-fingerprints',
  '/ops/capacity-profile',
  '/ops/asset-freshness',
  '/ops/shard-catalog',
  '/ops/tenant-placements',
  '/monitor/job-instances',
  '/monitor/job-steps',
  '/monitor/workflow-runs',
  '/monitor/instances',
  '/runs',
  '/observability/alerts',
  '/observability/trace',
  '/observability/lineage',
  '/observability/audit',
  '/observability/audits',
  '/observability/operation-audits',
  '/observability/usage',
  '/observability/outbox',
  '/observability/queries',
  '/observability/job-monitoring-policies',
  '/alerts',
  '/logs',
  '/jobs/definitions',
  '/workflow/definitions',
  '/workflow/viewer',
  '/files',
  '/workers',
  '/scheduler/snapshot',
  '/scheduler/batch-days',
  '/reports',
  '/system/status',
  '/m/ops/summary',
  '/m/alerts',
  '/m/jobs',
  '/m/workflow-runs',
  '/m/workflow',
  '/m/files',
  '/m/workers',
  '/m/outbox',
  '/m/logs',
  '/m/system/status',
]

const DISALLOWED_INTERNAL_ROUTES = new Set<string>(['/jobs/definitions/new'])

const DESKTOP_TO_MOBILE_EXACT_ROUTES: Record<string, string> = {
  '/ops/summary': '/m/ops/summary',
  '/monitor/job-instances': '/m/jobs',
  '/monitor/instances': '/m/jobs',
  '/monitor/workflow-runs': '/m/workflow-runs',
  '/observability/alerts': '/m/alerts',
  '/alerts': '/m/alerts',
  '/observability/outbox': '/m/outbox',
  '/logs': '/m/logs',
  '/files': '/m/files',
  '/workers': '/m/workers',
  '/system/status': '/m/system/status',
}

function hasWhitespaceOrControl(value: string): boolean {
  if (/\s/.test(value)) return true
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code <= 0x1f || code === 0x7f) return true
  }
  return false
}

function hasUnsafePathSegment(pathname: string): boolean {
  if (pathname.includes('..') || /%2e/i.test(pathname) || pathname.includes('\\')) {
    return true
  }
  const segments = pathname.split('/')
  return segments.some((seg) => seg === '.' || seg === '..')
}

function matchesAllowedRoutePrefix(pathname: string): boolean {
  if (DISALLOWED_INTERNAL_ROUTES.has(pathname)) return false
  return SAFE_INTERNAL_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
}

export function isSafeDiagnosisInternalRoute(route: unknown): route is string {
  if (typeof route !== 'string' || route.length === 0) return false
  if (hasWhitespaceOrControl(route)) return false
  if (!route.startsWith('/') || route.startsWith('//')) return false
  const pathname = route.split(/[?#]/, 1)[0] ?? ''
  if (!pathname || hasUnsafePathSegment(pathname)) return false
  return matchesAllowedRoutePrefix(pathname)
}

function mapDesktopPathnameToMobile(pathname: string): string | null {
  if (pathname.startsWith('/m/')) return pathname
  const exact = DESKTOP_TO_MOBILE_EXACT_ROUTES[pathname]
  if (exact) return exact
  const jobMatch = /^\/monitor\/(?:job-instances|instances)\/([^/]+)$/.exec(pathname)
  if (jobMatch?.[1]) return `/m/jobs/${jobMatch[1]}`
  const wfRunMatch = /^\/monitor\/workflow-runs\/([^/]+)$/.exec(pathname)
  if (wfRunMatch?.[1]) return `/m/workflow/run/${wfRunMatch[1]}`
  const wfViewerMatch = /^\/workflow\/viewer\/([^/]+)$/.exec(pathname)
  if (wfViewerMatch?.[1]) return `/m/workflow/${wfViewerMatch[1]}`
  return null
}

/**
 * 解析诊断检查项的目标路由：
 * - 桌面端返回经白名单校验的原内部路径；
 * - 移动端优先映射至对应的 `/m/*` 路由，无移动等价页时返回 `null` 以隐藏跳转按钮，避免跳出移动壳层。
 */
export function resolveDiagnosisCheckRoute(route: unknown, isMobile: boolean): string | null {
  if (!isSafeDiagnosisInternalRoute(route)) return null
  if (!isMobile) return route
  const splitIndex = route.search(/[?#]/)
  const pathname = splitIndex >= 0 ? route.slice(0, splitIndex) : route
  const suffix = splitIndex >= 0 ? route.slice(splitIndex) : ''
  const mappedPathname = mapDesktopPathnameToMobile(pathname)
  if (!mappedPathname) return null
  return `${mappedPathname}${suffix}`
}
