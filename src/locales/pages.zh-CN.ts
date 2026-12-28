export default {
  opsSummary: {
    title: '运行概览',
    description: '查看当前租户的待办提醒、今日运行、运行趋势、状态分布与 SLA 用量。',
  },
  approvals: { title: '审批中心', description: '集中处理配置发布、重跑与补跑审批申请。' },
  reports: {
    title: '报表中心',
    description: '查看近 7 日执行趋势与 SLA 概览，并按需导出配置、调度、运行与审计报表。',
  },
  selfService: { title: '我的服务', description: '查询配额与用量，提交重跑、补偿与配额申请。' },
  jobsDefinitions: { title: '作业定义', description: '维护作业定义、执行模式和调度规则。' },
  observabilityJobMonitoringPolicies: {
    title: '告警策略',
    description: '集中维护作业监控阈值策略与资产新鲜度 SLA 策略。',
  },
  workflowDefinitions: { title: '工作流定义', description: '维护工作流定义、版本和启停状态。' },
  jobsPipelines: { title: '流水线定义', description: '维护流水线定义和步骤执行顺序。' },
  workflowDesigner: {
    title: '编排设计器',
    description: '选择工作流后编辑节点、条件边和汇聚关系。',
  },
  workflowViewer: {
    title: '工作流 DAG 视图',
    description: '只读查看工作流依赖图；如需编辑，请进入编排设计器。',
  },
  monitorJobInstances: {
    title: '作业运行',
    description: '查询作业运行记录，执行重跑、取消与终止。',
  },
  runs: {
    title: '全部运行',
    description: '集中查看最近的作业和工作流运行记录，辅助排查问题。',
  },
  monitorJobSteps: { title: '作业步骤', description: '按条件查询作业步骤，定位步骤级执行问题。' },
  monitorWorkflowRuns: {
    title: '工作流运行',
    description: '查询工作流运行历史，并进入节点明细。',
  },
  schedulerSnapshot: {
    title: '调度概览',
    description: '查看调度器生效配额、资源队列负载、Worker 节点采样、快照历史与依赖等待。',
  },
  filesList: {
    title: '文件列表',
    description: '查询文件记录，按状态和业务类型筛选，支持到达组治理与文件上传。',
  },
  filesTemplates: {
    title: '模板与渠道',
    description: '维护文件模板、字段格式及文件接入渠道与触发策略。',
  },
  filesChannels: {
    title: '文件渠道',
    description: '维护文件接入渠道，关联模板与触发策略。',
  },
  filesArrivalGroups: {
    title: '到达组治理',
    description: '维护文件组到达策略，处理缺失和异常到达。',
  },
  filesPipelineObs: {
    title: '流水线观测',
    description: '查看文件流水线运行列表、阶段明细、投递记录与错误记录。',
  },
  configReleases: {
    title: '发布管理',
    description: '跟踪配置发布单状态，处理发布、审批和回滚。',
  },
  configManagement: {
    title: '配置发布与同步',
    description: '集中管理配置发布单、变更日志、密钥版本与跨环境配置同步。',
  },
  systemTags: { title: '标签管理', description: '维护资源标签，并按标签检索关联对象。' },
  configTenantPackage: {
    title: '配置批量导入',
    description: '导入租户配置包，预览校验结果后一次性应用。',
  },
  observabilityAlerts: {
    title: '告警事件',
    description: '查看告警事件，并执行确认、静默和关闭。',
  },
  observabilityAlertRoutings: {
    title: '告警路由（预留）',
    description: '查看预留路由配置；当前告警投递不读取这些记录。',
  },
  observabilityAudit: {
    title: '审计中心',
    description: '集中检索控制台操作审计与文件操作审计记录。',
  },
  observabilityAudits: {
    title: '文件审计',
    description: '查询文件导入、导出、分发与回执等文件操作审计记录。',
  },
  observabilityOperationAudits: {
    title: '操作审计',
    description: '查询控制台用户操作记录，包括告警、审批、作业和执行器等操作。',
  },
  observabilityUsage: {
    title: '用量与容量',
    description: '查看租户按日使用量与采用趋势，以及按租户、作业或 Worker 聚合的容量画像。',
  },
  observabilityOutbox: {
    title: '事件投递',
    description: '查看系统事件 Outbox 投递状态与重投记录。',
  },
  observabilityTrace: {
    title: '链路诊断',
    description:
      '按链路 ID 跨域聚合查询作业、工作流、文件流水线、执行日志、告警、Outbox、死信与审计记录。',
  },
  observabilityLineage: {
    title: '血缘证据',
    description: '按结果版本或业务键查询证据链，并校验资产分区就绪状态。',
  },
  systemNotifications: {
    title: '通知配置与投递',
    description: '管理通知渠道、订阅规则、Webhook 与路由模拟，追踪投递日志、终态恢复和事件目录。',
  },
  observabilityQueries: {
    title: '日志与链路',
    description: '集中查询执行日志、链路追踪、死信队列、业务重试记录与渠道回执。',
  },
  systemEventCatalog: {
    title: '事件目录',
    description: '查看系统事件类型、Topic 和投递约定。',
  },
  workersManagement: {
    title: 'Worker 管理',
    description: '查看 Worker 节点状态与负载、版本指纹分布及自定义任务类型。',
  },
  systemTriggers: {
    title: '触发器',
    description: '管理工作流定时触发器的开启、暂停与调度设置。',
  },
  schedulerBatchDays: {
    title: '批次日管理',
    description: '按日历或明细查看批次日运行状态，执行批次日治理与历史重放。',
  },
  governanceQueues: {
    title: '资源队列',
    description: '维护调度资源队列，控制并发与优先级。',
  },
  governanceQuota: {
    title: '租户配额',
    description: '维护租户配额策略，管控并发、QPS 与分片上限。',
  },
  governanceWindows: {
    title: '批次窗口',
    description: '维护批次时间窗口，定义作业可调度的时间段。',
  },
  governanceCalendars: {
    title: '业务日历',
    description: '维护业务日历，标注工作日、节假日与特殊日。',
  },
  systemTenants: {
    title: '租户管理',
    description: '管理租户的创建、状态、批量初始化和配置复制。',
  },
  systemUserAccounts: {
    title: '登录账户',
    description: '管理控制台登录账户，包含角色分配、启停与密码重置。',
  },
  systemMe: {
    title: '我的账户',
    description: '查看当前登录身份并管理账户安全。',
  },
  systemSettings: {
    title: '平台设置',
    description: '集中维护基础配置（系统参数、标签管理、分片管理）、原子节点与维护设置。',
  },
  systemParameters: {
    title: '系统参数',
    description: '维护系统级参数键值，控制平台运行开关。',
  },
  systemMaintenance: {
    title: '维护设置',
    description: '切换全冻结或只读维护，设置维护公告和预计恢复时间。',
  },
  systemStatus: {
    title: '服务状态',
    description: '查看平台控制面、执行器集群与基础设施的实时健康状态与近期状态变更。',
  },
  systemApiKeys: { title: 'API Key', description: '创建、查看和吊销控制台 API Key。' },
  systemAiChat: { title: 'AI 助手', description: '与 AI 助手对话，并追踪历史调用记录。' },
  opsDiagnostic: {
    title: '平台诊断',
    description: '排查 Kafka、Outbox 与集群健康状态，支持应急修复与取证包导出。',
  },
  opsShardCatalog: {
    title: '分片管理',
    description: '维护业务库分片目录与租户分片映射。',
  },
  opsTenantPlacements: {
    title: '租户分片',
    description: '管理租户与分片映射，支持指派、迁移及恢复默认哈希路由。',
  },
  systemUsers: { title: '权限自查', description: '查看当前账户的角色、权限与可访问菜单。' },
  logs: { title: '执行日志', description: '查询执行操作日志，辅助审计和问题定位。' },
  opsBatchDayReplay: {
    title: '批次日重放',
    description: '对历史批次日发起重放，补跑或修正某业务日的作业。',
  },
  schedulerCatchUpApprovals: {
    title: '补跑审批',
    description: '审批历史区间补跑申请，管控补登调度执行。',
  },
  opsCustomTaskTypes: {
    title: '自定义任务类型',
    description: '查看当前租户通过 SDK 注册的任务类型、描述、版本和上报执行器。',
  },
  opsWorkerFingerprints: {
    title: 'Worker 指纹看板',
    description: '按构建标识和 SDK 版本汇总当前租户的活跃执行器，辅助灰度发布和故障定位。',
  },
  opsCapacityProfile: {
    title: '容量画像',
    description: '按租户、作业或 Worker 聚合运行耗时、吞吐和文件处理量，用于容量评估和资源规划。',
  },
  opsAssetFreshness: {
    title: '资产新鲜度策略',
    description: '管理作业资产新鲜度策略，并对缺失或过期资产触发告警。',
  },
  systemAtomicTaskTypes: {
    title: '原子节点',
    description: '查看内置 SQL / Shell / 存储过程 / HTTP 原子节点的参数结构与安全策略。',
  },
} as const
