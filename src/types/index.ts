// ─── 统一响应体（对齐 console-api CommonResponse）────────────────
export interface CommonMeta {
  requestId: string
  traceId: string
  timestamp: string
}

export interface CommonResponse<T = unknown> {
  code: string | number
  message: string
  data: T
  meta?: CommonMeta
}

/** OpenAPI 分页请求 */
export interface PageRequest {
  pageNo: number
  pageSize: number
}

/** OpenAPI PageResponse(ADR-031 双轨:cursor 模式下 total=0,看 nextCursor/hasMore) */
export interface PageResponse<T> {
  total: number
  pageNo: number
  pageSize: number
  items: T[]
  /** ADR-031:cursor 模式响应字段;offset 模式 null */
  nextCursor?: string | null
  /** ADR-031:offset 模式据 total 计算,cursor 模式据本次取到 size==pageSize 判定 */
  hasMore?: boolean
}

/** 列表页兼容（records/page 命名 — 逐步迁到 PageResponse） */
export interface PageResult<T> {
  records: T[]
  total: number
  page: number
  pageSize: number
  /** ADR-031:cursor 模式回填 */
  nextCursor?: string | null
  hasMore?: boolean
}

// ─── 权限 ─────────────────────────────────────────────────────
export type Role = 'ADMIN' | 'OPERATOR' | 'VIEWER'

/** 由后端 ConsoleMenuRegistry 下发（已按 authorities 过滤）。icon 为字符串标识，前端解析成 Component。 */
export interface MenuItem {
  title: string
  path: string
  icon: string
  minRole: Role
}

export interface MenuGroup {
  key: string
  title: string
  icon: string
  minRole: Role
  children: MenuItem[]
}

export type ConsoleAuthLevel = 'STRONG' | 'STANDARD' | 'UNKNOWN'

export interface UserInfo {
  userId: string
  username: string
  role: Role
  permissions: string[]
  /** 后端结合功能开关与用户/角色白名单计算出的动态能力。 */
  capabilities: string[]
  /** 后端下发的侧边栏菜单（已按当前 authorities 过滤） */
  menus?: MenuGroup[]
  /**
   * 首次登录 / admin reset 后提示用户修改密码。
   * BE 在 /auth/login + /auth/me response 带此字段。
   * 字段缺失时 auth store 可复用本次登录的会话级提示状态。
   */
  mustChangePassword?: boolean
  /**
   * P3 待 BE 实施:密码距离过期剩余天数。
   * BE schema 加 password_expires_at,login response 计算返回。
   * <= 7 时 FE 以非阻断 banner 提醒修改密码。
   */
  passwordExpiringIn?: number
  /** 平台会话创建时间（ISO-8601 UTC）。 */
  sessionCreatedAt?: string | null
  /** 实际身份验证时间（ISO-8601 UTC）；OIDC 未返回 auth_time 或旧令牌缺失时为空（未知）。 */
  authenticatedAt?: string | null
  /** 最近一次满足强认证策略（Passkey 或 MFA）的时间（ISO-8601 UTC）；普通换票不刷新此值。 */
  lastStrongAuthAt?: string | null
  /** 当前会话实际通过的认证因子列表（如 pwd / oidc / passkey / totp）；缺失时为 undefined（未知）。 */
  authMethods?: string[]
  /** 后端判定的当前会话认证强度等级。 */
  authLevel?: ConsoleAuthLevel | null
  /** 当前会话凭据到期时间（ISO-8601 UTC）。 */
  expiresAt?: string | null
}

// ─── 文件中心 ─────────────────────────────────────────────────
export type FileStatus =
  | 'RECEIVED'
  | 'PARSING'
  | 'PARSED'
  | 'VALIDATED'
  | 'LOADED'
  | 'GENERATED'
  | 'DISPATCHING'
  | 'DISPATCHED'
  | 'ARCHIVED'
  | 'FAILED'
  | 'DELETED'

// ─── 任务管理 ─────────────────────────────────────────────────
export type WorkflowStatus = 'DRAFT' | 'PUBLISHED' | 'DISABLED'

export interface WorkflowDefinition {
  id: number
  tenantId: string
  workflowCode: string
  workflowName: string
  workflowStatus: WorkflowStatus
  version: number
  dagJson: string
  enabled: boolean
  createdAt: string
  updatedAt: string
}

// ─── 执行监控 ─────────────────────────────────────────────────
export type InstanceStatus =
  | 'CREATED'
  | 'WAITING'
  | 'READY'
  | 'RUNNING'
  | 'RETRYING'
  | 'SUCCESS'
  | 'PARTIAL_FAILED'
  | 'FAILED'
  | 'FAILED_DRY_RUN'
  | 'CANCELLED'
  | 'TERMINATED'

export type PartitionStatus =
  | 'CREATED'
  | 'READY'
  | 'WAITING'
  | 'RUNNING'
  | 'RETRYING'
  | 'SUCCESS'
  | 'FAILED'
  | 'CANCELLED'
  | 'TERMINATED'

export type WorkflowRunStatus =
  'CREATED' | 'RUNNING' | 'SUCCESS' | 'PARTIAL_FAILED' | 'FAILED' | 'CANCELLED' | 'TERMINATED'

// ─── 日志 & 告警 ──────────────────────────────────────────────
export type LogLevel = 'INFO' | 'WARN' | 'ERROR'
export type LogType = 'SYSTEM' | 'BUSINESS' | 'ALARM'

// ─── Worker 管理 ──────────────────────────────────────────────
export type WorkerStatus = 'ONLINE' | 'DRAINING' | 'OFFLINE' | 'DECOMMISSIONED'

// ─── 调度治理 ─────────────────────────────────────────────────
export interface SchedulerSnapshot {
  tenantId: string
  generatedAt: string
  activeJobs: number
  activePartitions: number
  effectiveTenantJobCap: number
  groupActiveJobs: number
  onlineWorkerCount: number
}
