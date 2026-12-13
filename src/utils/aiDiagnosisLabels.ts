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
