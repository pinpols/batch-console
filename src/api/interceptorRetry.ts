import type { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios'

/** 静默 refresh token 并发去重锁。 */
let refreshInFlight: { session: number; promise: Promise<boolean> } | null = null

async function performRefresh(client: AxiosInstance): Promise<boolean> {
  try {
    // 响应拦截器已核对业务成功码；新令牌仅由浏览器接收 HttpOnly Cookie。
    await client.post('/api/console/auth/token')
    return true
  } catch {
    return false
  }
}

/** 401 时按当前会话去重发起静默 refresh。 */
export function tryRefreshToken(client: AxiosInstance, session: number): Promise<boolean> {
  if (!refreshInFlight || refreshInFlight.session !== session) {
    const entry = { session, promise: Promise.resolve(false) }
    entry.promise = performRefresh(client).finally(() => {
      if (refreshInFlight === entry) refreshInFlight = null
    })
    refreshInFlight = entry
  }
  return refreshInFlight.promise
}

/** 幂等 GET 重试策略常量：指数退避 + jitter，最多重试 2 次。 */
export const RETRY_MAX = 2
const RETRY_BASE_DELAY = 500
const RETRYABLE_STATUS = new Set([429, 502, 503, 504])

export function isRetryableError(error: AxiosError, cfg?: InternalAxiosRequestConfig): boolean {
  if (!cfg) return false
  const method = (cfg.method ?? 'get').toLowerCase()
  if (method !== 'get') return false
  if (!error.response) return true
  const status = error.response.status
  return RETRYABLE_STATUS.has(status)
}

export function nextRetryDelay(attempt: number): number {
  const exp = RETRY_BASE_DELAY * Math.pow(2, attempt)
  const jitter = Math.random() * 200
  return exp + jitter
}

export function isSuccessCode(code: string | number | undefined): boolean {
  if (code === undefined) return true
  if (typeof code === 'number') return code === 0 || code === 200
  return code === 'SUCCESS' || code === '0' || code === '200'
}

export function isTokenExchangeRequest(config?: { url?: string } | null): boolean {
  const u = config?.url ?? ''
  return u.includes('/api/console/auth/login') || u.includes('/api/console/auth/token')
}

/**
 * 只有这些路径的 401 才能判断"session 真正失效"。
 * 业务接口的 401 可能源自后端代理鉴权失败 / RBAC 不足，不应清 token 把用户踢回登录页。
 */
export function isSessionAuthRequest(config?: { url?: string } | null): boolean {
  const u = config?.url ?? ''
  return (
    u.includes('/api/console/auth/me') ||
    u.includes('/api/console/auth/token') ||
    u.includes('/api/console/auth/login')
  )
}

export const MUTATING_METHODS = new Set(['post', 'put', 'patch', 'delete'])

const MAINTENANCE_WRITE_ALLOWLIST = ['/api/console/auth/', '/api/console/admin/system/maintenance']

/** 维护写入冻结期间放行的认证与维护开关管理路径。 */
export function isMaintenanceWriteAllowed(url = ''): boolean {
  return MAINTENANCE_WRITE_ALLOWLIST.some((prefix) => url.startsWith(prefix))
}
