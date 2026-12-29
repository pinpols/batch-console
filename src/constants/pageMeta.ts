import type { RouteRecordRaw } from 'vue-router'
import { pathToKey } from '@/constants/pathKey'

export interface PageMetaItem {
  /** 中文兜底 title(单测 / non-vue 上下文 / i18n 缺 key 时用) */
  title: string
  /** 中文兜底 description */
  description: string
}

/**
 * 中文兜底文案表(canonical zh-CN);英文 + 实际渲染走 i18n `page.<pathToKey(path)>`。
 *
 * 添加新页面时,要同时:
 * 1. 在这里加一项中文兜底
 * 2. 在 `src/locales/zh-CN.ts` 和 `en-US.ts` 的 `page.<pathToKey(path)>` 加双语
 *    (zh-CN 跟这里保持一致,en-US 必须同步)
 *
 * pathToKey 转换规则:`/ops/summary` → `opsSummary`、`/system/api-keys` → `systemApiKeys`。
 */
export const pageMetaByPath = {
  '/ops/summary': {
    title: '运行概览',
    description: '查看当前租户的待办提醒、今日运行、运行趋势、状态分布与 SLA 用量。',
  },
  '/approvals': {
    title: '审批中心',
    description: '集中处理配置发布、重跑与补跑审批申请。',
  },
  '/reports': {
    title: '报表中心',
    description: '查看近 7 日执行趋势与 SLA 概览，并按需导出配置、调度、运行与审计报表。',
  },
  '/self-service': {
    title: '我的服务',
    description: '查询配额与用量，提交重跑、补偿与配额申请。',
  },
  '/jobs/definitions': {
    title: '作业定义',
    description: '设置作业的执行方式、参数、重试和超时。定时计划在工作流定义中维护。',
  },
  '/workflow/definitions': {
    title: '工作流定义',
    description: '编排作业依赖，设置定时计划，管理工作流版本和启停状态。',
  },
  '/workflow/designer': {
    title: '工作流设计器',
    description: '选择工作流后编辑节点、条件边和汇聚关系。',
  },
  '/workflow/viewer': {
    title: '工作流图',
    description: '查看节点和依赖关系，编辑请前往工作流设计器。',
  },
  '/runs': {
    title: '全部运行',
    description: '集中查看最近的作业和工作流运行记录，辅助排查问题。',
  },
  '/monitor/job-instances': {
    title: '作业运行',
    description: '查询作业运行记录，执行重跑、取消与终止。',
  },
  '/monitor/job-steps': {
    title: '作业步骤',
    description: '按条件查询作业步骤，定位步骤级执行问题。',
  },
  '/monitor/workflow-runs': {
    title: '工作流运行',
    description: '查询工作流运行历史，并进入节点明细。',
  },
  '/scheduler/snapshot': {
    title: '调度概览',
    description: '查看生效配额、队列和 Worker 负载，排查依赖等待，管理定时触发。',
  },
  '/files/list': {
    title: '文件列表',
    description: '上传和查找文件，检查文件到达组是否收齐。',
  },
  '/files/templates': {
    title: '模板渠道',
    description: '维护文件模板、字段格式及文件接入渠道与触发策略。',
  },
  '/files/channels': {
    title: '文件渠道',
    description: '维护文件接入渠道，关联模板与触发策略。',
  },
  '/files/arrival-groups': {
    title: '文件到达组',
    description: '维护文件组到达策略，处理缺失和异常到达。',
  },
  '/files/pipeline-obs': {
    title: '文件处理记录',
    description: '查看文件流水线运行列表、阶段明细、投递记录与错误记录。',
  },
  '/config/releases': {
    title: '配置发布',
    description: '跟踪配置发布单状态，处理发布、审批和回滚。',
  },
  '/config/management': {
    title: '配置管理',
    description: '集中管理配置发布单、变更日志、密钥版本与跨环境配置同步。',
  },
  '/system/tags': {
    title: '标签管理',
    description: '维护资源标签，并按标签检索关联对象。',
  },
  '/config/tenant-package': {
    title: '批量导入配置',
    description: '导入租户配置包，预览校验结果后一次性应用。',
  },
  '/observability/alerts': {
    title: '告警事件',
    description: '查看告警事件，并执行确认、静默和关闭。',
  },
  '/observability/job-monitoring-policies': {
    title: '告警策略',
    description: '集中维护作业监控阈值策略与资产新鲜度 SLA 策略。',
  },
  '/observability/alert-routings': {
    title: '告警路由（停用）',
    description: '查看预留路由配置；当前告警投递不读取这些记录。',
  },
  '/observability/trace': {
    title: '链路诊断',
    description:
      '按链路 ID 跨域聚合查询作业、工作流、文件流水线、执行日志、告警、Outbox、死信与审计记录。',
  },
  '/observability/lineage': {
    title: '数据血缘',
    description: '按结果版本或业务键查询证据链，并校验资产分区就绪状态。',
  },
  '/observability/audit': {
    title: '审计中心',
    description: '集中检索控制台操作审计与文件操作审计记录。',
  },
  '/observability/audits': {
    title: '文件审计',
    description: '查询文件导入、导出、分发与回执等文件操作审计记录。',
  },
  '/observability/operation-audits': {
    title: '操作审计',
    description: '查询控制台用户操作记录，包括告警、审批、作业和执行器等操作。',
  },
  '/observability/usage': {
    title: '用量容量',
    description: '查看每日用量，按租户、作业或 Worker 分析容量。',
  },
  '/observability/outbox': {
    title: '事件投递',
    description: '查询系统事件的投递结果，重投失败事件。',
  },
  '/system/notifications': {
    title: '通知管理',
    description: '设置通知渠道和订阅规则，验证通知路由，查看发送记录并处理失败通知。',
  },
  '/observability/queries': {
    title: '日志链路',
    description: '集中查询执行日志、链路追踪、死信队列、业务重试记录与渠道回执。',
  },
  '/system/event-catalog': {
    title: '事件目录',
    description: '查看系统事件类型、Topic 和投递约定。',
  },
  '/workers/management': {
    title: 'Worker 管理',
    description: '查看 Worker 节点状态与负载、版本指纹分布及自定义任务类型。',
  },
  '/system/triggers': {
    title: '定时触发',
    description: '查看工作流下次触发时间，暂停或恢复定时调度。',
  },
  '/scheduler/batch-days': {
    title: '批次日管理',
    description: '按日历或明细查看批次日运行状态，执行批次日治理与历史重放。',
  },
  '/governance/queues': {
    title: '资源队列',
    description: '维护调度资源队列，控制并发与优先级。',
  },
  '/governance/windows': {
    title: '批次窗口',
    description: '维护批次时间窗口，定义作业可调度的时间段。',
  },
  '/governance/calendars': {
    title: '业务日历',
    description: '维护业务日历，标注工作日、节假日与特殊日。',
  },
  '/governance/quota': {
    title: '租户配额',
    description: '维护租户配额策略，管控并发、QPS 与分片上限。',
  },
  '/system/tenants': {
    title: '租户管理',
    description: '管理租户的创建、状态、批量初始化和配置复制。',
  },
  '/system/user-accounts': {
    title: '登录账户',
    description: '管理控制台登录账户，包含角色分配、启停与密码重置。',
  },
  '/system/me': {
    title: '我的账户',
    description: '查看当前登录身份并管理账户安全。',
  },
  '/system/settings': {
    title: '平台设置',
    description: '管理系统参数、标签和数据库分片，查看内置任务类型，设置维护模式。',
  },
  '/system/parameters': {
    title: '系统参数',
    description: '维护系统级参数键值，控制平台运行开关。',
  },
  '/system/maintenance': {
    title: '维护设置',
    description: '切换全冻结或只读维护，设置维护公告和预计恢复时间。',
  },
  '/system/status': {
    title: '服务状态',
    description: '查看平台控制面、执行器集群与基础设施的实时健康状态与近期状态变更。',
  },
  '/system/api-keys': {
    title: 'API 密钥',
    description: '创建、查看和吊销控制台 API 密钥。',
  },
  '/system/ai-chat': {
    title: 'AI 助手',
    description: '与 AI 助手对话，并追踪历史调用记录。',
  },
  '/ops/diagnostic': {
    title: '平台诊断',
    description: '排查 Kafka、Outbox 与集群健康状态，支持应急修复与取证包导出。',
  },
  '/ops/shard-catalog': {
    title: '数据库分片',
    description: '维护业务库分片目录与租户分片映射。',
  },
  '/ops/tenant-placements': {
    title: '租户分片',
    description: '管理租户与分片映射，支持指派、迁移及恢复默认哈希路由。',
  },
  '/system/users': {
    title: '权限自查',
    description: '查看当前账户的角色、权限与可访问菜单。',
  },
  '/logs': {
    title: '执行日志',
    description: '查询执行操作日志，辅助审计和问题定位。',
  },
  '/ops/batch-day-replay': {
    title: '批次日重放',
    description: '对历史批次日发起重放，补跑或修正某业务日的作业。',
  },
  '/scheduler/catch-up-approvals': {
    title: '补跑审批',
    description: '审批历史区间补跑申请，管控补登调度执行。',
  },
  '/ops/custom-task-types': {
    title: '自定义任务',
    description: '查看当前租户通过 SDK 注册的任务类型、描述、版本和上报执行器。',
  },
  '/ops/worker-fingerprints': {
    title: 'Worker 版本',
    description: '按构建标识和 SDK 版本汇总当前租户的活跃执行器，辅助灰度发布和故障定位。',
  },
  '/ops/capacity-profile': {
    title: '容量分析',
    description: '按租户、作业或 Worker 聚合运行耗时、吞吐和文件处理量，用于容量评估和资源规划。',
  },
  '/ops/asset-freshness': {
    title: '资产新鲜度策略',
    description: '管理作业资产新鲜度策略，并对缺失或过期资产触发告警。',
  },
  '/system/atomic-task-types': {
    title: '内置任务',
    description: '查看内置 SQL / Shell / 存储过程 / HTTP 原子节点的参数结构与安全策略。',
  },
} satisfies Record<string, PageMetaItem>

export type PageMetaPath = keyof typeof pageMetaByPath

/**
 * 取页面 i18n key(只取 pathKey 部分,完整 key = `page.<pathKey>.title`)。
 */
export function pageKey(path: PageMetaPath): string {
  return pathToKey(path)
}

/**
 * 统一生成页面标题的 i18n key；显式 pathKey 由路由元数据提供，未提供时按纯 path 推导。
 */
/** 把带动态段的详情路径归一到 pageMetaByPath 中登记的最长基础路径。 */
function resolvePageBasePath(path: string): string {
  const normalizedPath = path.split(/[?#]/, 1)[0] || path
  let matched = normalizedPath
  let matchedLength = 0
  for (const candidate of Object.keys(pageMetaByPath)) {
    if (
      (normalizedPath === candidate || normalizedPath.startsWith(`${candidate}/`)) &&
      candidate.length > matchedLength
    ) {
      matched = candidate
      matchedLength = candidate.length
    }
  }
  return matched
}

export function pageTitleKey(path: string, explicitPathKey?: string): string {
  if (explicitPathKey) {
    return `page.${explicitPathKey}.title`
  }
  return `page.${pathToKey(resolvePageBasePath(path))}.title`
}

/**
 * 取页面标题(中文兜底)。
 *
 * 注:此函数总是返回中文,**不走 i18n**。原因是 `navigation.ts` 顶层一次性
 * 调用此函数填充 `navigationGroups[].children[].title`,模块求值时 i18n locale
 * 是冻结的,放在这里做 i18n 反而无法响应语言切换。
 *
 * 想随语言切换实时更新的 UI(Sidebar / LayoutTabs / CommandPalette / breadcrumb)
 * 响应语言切换的 UI 通过 `pageTitleKey()` 生成 i18n key，缺 key 时回退本函数。
 */
export function pageTitle(path: PageMetaPath): string {
  return pageMetaByPath[path].title
}

export function pageDescription(path: PageMetaPath): string {
  return pageMetaByPath[path].description
}

function normalizeRoutePath(path: string, parentPath = '') {
  const routePath = path.startsWith('/') ? path : `${parentPath}/${path}`
  const collapsedSlashes = routePath.replace(/\/+/g, '/')
  const withoutOptionalParams = collapsedSlashes.replace(/\/:\w+\?/g, '')
  const withoutParams = withoutOptionalParams.replace(/\/:\w+/g, '')
  const withoutTrailingSlash = withoutParams.replace(/\/$/, '')
  return withoutTrailingSlash || '/'
}

export function applyPageMetaToRoutes(routes: RouteRecordRaw[], parentPath = '') {
  for (const route of routes) {
    const fullPath = normalizeRoutePath(String(route.path), parentPath)
    const meta = pageMetaByPath[fullPath as PageMetaPath]
    if (meta) {
      route.meta = {
        ...route.meta,
        title: meta.title,
        description: meta.description,
        // 存路径键供面板/标签栏在切语言时实时解析(meta.title 是冻结的中文兜底)
        pathKey: pathToKey(fullPath),
      }
    }
    if (route.children) {
      applyPageMetaToRoutes(route.children, fullPath)
    }
  }
}
