import { ROUTE_PATHS } from '@/constants/routes'
import type { RouteLocationNormalized } from 'vue-router'

/**
 * 移动端兜底首页：没有对应移动页时的最终回退目标。
 */
export const MOBILE_HOME = '/m/ops/summary'
const MOBILE_CATCH_UP_APPROVALS = '/m/approvals?tab=catch-up'

/**
 * 移动端覆盖 on-call 高频查看/审批路径。桌面其它路径默认保持桌面版；
 * 首次落到根路径 / /ops/summary 时会被判断为"首页场景"引导到 /m。
 */
export const MOBILE_AUTO_REDIRECT_PATHS = new Set<string>(['/', ROUTE_PATHS.opsSummary])

/**
 * 桌面深链 → 移动页的降级映射。
 *
 * 移动设备访问桌面深链时（手机上桌面 20 列表格几乎不可用），按下表把常见列表/详情
 * 降级到对应 `/m/*` 移动页；表里没有的桌面路径回退到移动首页 `MOBILE_HOME`，
 * 而不是渲染桌面页。?desktop=1 仍可强制留在桌面版（与 MOBILE_AUTO_REDIRECT 同约定）。
 *
 * - 字符串键：桌面路径前缀（精确或 startsWith 命中）。
 * - 函数值：从 to 路径中解析 :id 等参数，返回移动目标 path；返回 null 则回退首页。
 */
type MobileMapper = (to: RouteLocationNormalized) => string | null

const MOBILE_DEEPLINK_MAP: { prefix: string; to: string | MobileMapper }[] = [
  // 作业实例：列表 + 详情（详情带 :id → /m/jobs/:id）
  {
    prefix: ROUTE_PATHS.jobInstances,
    to: (to) => {
      const m = /^\/monitor\/job-instances\/([^/]+)/.exec(to.path)
      // 分片子页 /:id/partitions 等移动端无对应页，降级到作业详情
      return m ? `/m/jobs/${m[1]}` : '/m/jobs'
    },
  },
  { prefix: '/runs', to: '/m/jobs' },
  { prefix: '/monitor/job-steps', to: '/m/jobs' },
  // 工作流运行使用运行 ID，定义查看使用定义 ID，不能混用。
  {
    prefix: '/monitor/workflow-runs',
    to: (to) => {
      const m = /^\/monitor\/workflow-runs\/([^/]+)/.exec(to.path)
      return m ? `/m/workflow/run/${m[1]}` : '/m/workflow-runs'
    },
  },
  {
    prefix: '/workflow/viewer',
    to: (to) => {
      const m = /^\/workflow\/viewer\/([^/]+)/.exec(to.path)
      return m ? `/m/workflow/${m[1]}` : null
    },
  },
  // 作业/工作流/流水线定义：移动端无编辑/管理体验，明确提示切桌面版。
  { prefix: '/jobs/definitions', to: '/m/desktop-only' },
  { prefix: '/observability/job-monitoring-policies', to: '/m/desktop-only' },
  { prefix: '/workflow/definitions', to: '/m/desktop-only' },
  // 文件模板、渠道、到达组与流水线观测在移动端无完整维护/对象定位能力，显式提示切桌面并保留原地址
  { prefix: '/files/templates', to: '/m/desktop-only' },
  { prefix: '/files/channels', to: '/m/desktop-only' },
  { prefix: '/files/arrival-groups', to: '/m/desktop-only' },
  { prefix: '/files/pipeline-obs', to: '/m/desktop-only' },
  // 文件列表：降级到移动文件页
  { prefix: '/files', to: '/m/files' },
  // 告警
  { prefix: '/observability/alerts', to: '/m/alerts' },
  { prefix: '/alerts', to: '/m/alerts' },
  // 审批 / 补跑审批：桌面 tab=catch-up 对应手机审批中心的补跑分段
  { prefix: '/scheduler/catch-up-approvals', to: MOBILE_CATCH_UP_APPROVALS },
  {
    prefix: '/approvals',
    to: (to) => (to.query.tab === 'catch-up' ? MOBILE_CATCH_UP_APPROVALS : '/m/approvals'),
  },
  // 投递失败 Outbox：移动端仅支持重试日志，显式 tab=delivery 保留原链接提示桌面查看
  {
    prefix: '/observability/outbox',
    to: (to) => {
      const tab = typeof to.query?.tab === 'string' ? to.query.tab.trim().toLowerCase() : ''
      return tab === 'delivery' ? '/m/desktop-only' : '/m/outbox'
    },
  },
  // 执行日志（仅执行日志视图映射移动日志页；死信、重试、渠道回执保留原链接提示桌面办理）
  {
    prefix: '/observability/queries',
    to: (to) => {
      const tab = typeof to.query?.tab === 'string' ? to.query.tab.trim() : ''
      return !tab || tab === 'logs' ? '/m/logs' : '/m/desktop-only'
    },
  },
  { prefix: '/observability/trace', to: '/m/logs' },
  { prefix: '/logs', to: '/m/logs' },
  // Worker 节点
  { prefix: '/workers', to: '/m/workers' },
  // 个人账户与服务状态页保留在移动端壳层内
  { prefix: '/system/me', to: '/m/account' },
  { prefix: '/system/status', to: '/m/system/status' },
  // 运维快照/控制面板
  { prefix: ROUTE_PATHS.opsSummary, to: MOBILE_HOME },
]

/**
 * 解析移动设备访问桌面路径时应降级到的 `/m/*` 目标；无映射返回 null（不分流，保持原行为）。
 */
export function resolveMobileTarget(to: RouteLocationNormalized): string | null {
  for (const rule of MOBILE_DEEPLINK_MAP) {
    if (to.path === rule.prefix || to.path.startsWith(`${rule.prefix}/`)) {
      const target = typeof rule.to === 'function' ? rule.to(to) : rule.to
      return target ?? MOBILE_HOME
    }
  }
  return null
}

/** 旧地址携带运行 ID 时转到冻结快照，避免在当前定义图上叠加历史状态。 */
export function legacyMobileWorkflowRunRedirect(to: RouteLocationNormalized) {
  if (to.name !== 'm-workflow-viewer' || !('runId' in to.query)) return null
  const { runId, ...query } = to.query
  const value = Array.isArray(runId) ? runId[0] : runId
  return { name: 'm-workflow-run', params: { id: value || '0' }, query, replace: true }
}
