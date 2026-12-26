import type { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios'
import { ElMessage } from 'element-plus'
import type { CommonResponse } from '@/types'
import { setLastApiMeta } from '@/utils/lastApiMeta'
import { logApi } from '@/utils/logger'
import { sanitizeParams, sanitizeRequestBody, sanitizeResponseBody } from '@/utils/logRedact'
import { showErrorToast } from '@/utils/errorToast'
import { suggestionForBizKey } from '@/utils/errorCatalog'
import { i18n } from '@/locales'
import { getActivePinia } from 'pinia'
import {
  isAppWritesFrozen,
  notifyAppDegradationSource,
  notifyAppMaintenance,
} from './appRuntimeBridge'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import { LOCALE_STORAGE_KEY } from '@/constants/locale'
import { readActiveTenantId, readTenantContext } from '@/utils/tenantContext'
import {
  currentAuthSession,
  isSharedAuthRevisionCurrent,
  staleAuthSessionError,
} from './authSession'
import { coordinateAuthCookieRequest } from './authCookieLock'
import {
  getAutoIdempotencyKey,
  markAutoIdempotencyCompleted,
  resolveMutationSignature,
} from './interceptorIdempotency'
import {
  extractErrorCorrelation,
  extractErrorTrace,
  extractHttpErrorMessage,
  showApiErrorToast,
  suggestionFromError,
  translateBizMessage,
} from './interceptorErrors'
import {
  MUTATING_METHODS,
  RETRY_MAX,
  isMaintenanceWriteAllowed,
  isRetryableError,
  isSessionAuthRequest,
  isSuccessCode,
  isTokenExchangeRequest,
  nextRetryDelay,
  tryRefreshToken,
} from './interceptorRetry'

export { isMaintenanceWriteAllowed }

function trackDegradationHeader(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) return
  const headerSources = value.split(',').map((source) => source.trim())
  const sources = headerSources.filter((source) => /^[a-z0-9._-]{1,64}$/i.test(source))
  if (!sources.length) return
  for (const source of sources) notifyAppDegradationSource(source)
}

/** 认证因子写操作（TOTP / Passkey / MFA / 改密）严禁在 401 时自动静默换票并重放，避免一次性验证码被重复提交。 */
function isAuthFactorMutationRequest(cfg?: InternalAxiosRequestConfig): boolean {
  if (!cfg) return false
  const method = (cfg.method ?? 'get').toLowerCase()
  if (method === 'get' || method === 'head' || method === 'options') return false
  const path = (cfg.url ?? '').split('?')[0] ?? ''
  return (
    path.startsWith('/api/console/auth/totp/') ||
    path.startsWith('/api/console/auth/passkeys/') ||
    path.startsWith('/api/console/auth/mfa/') ||
    path === '/api/console/auth/devices' ||
    path.startsWith('/api/console/auth/devices/') ||
    path === '/api/console/auth/change-password'
  )
}

/**
 * 识别敏感操作重验 / 认证强度不足响应（401 或 403）。
 * 命中后不得静默换票或自动重放原写请求，必须交由调用方引导重新验证并复核目标与权限。
 */
export function isStepUpAuthError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const respData = (error as { response?: { data?: unknown } }).response?.data
  if (!respData || typeof respData !== 'object') return false
  const body = respData as {
    code?: unknown
    message?: unknown
    data?: { authStatus?: unknown } | null
  }
  const code = typeof body.code === 'string' ? body.code.toUpperCase() : ''
  const msg = typeof body.message === 'string' ? body.message : ''
  const status = typeof body.data?.authStatus === 'string' ? body.data.authStatus : ''
  return (
    code === 'STEP_UP_REQUIRED' ||
    code === 'AUTH_LEVEL_INSUFFICIENT' ||
    status === 'STEP_UP_REQUIRED' ||
    msg.includes('error.auth.step_up_required') ||
    msg.includes('error.auth.strong_auth_required')
  )
}

/**
 * 成功响应只记 envelope 的 `{ code, message }`(通常几十字节),不记 `data`。
 * 失败响应由错误拦截器记完整 body(含后端错误 message、meta.traceId 等)。
 * 非 CommonResponse 形态(直接字符串/数组/null)不记 response 字段。
 */
function summarizeSuccessEnvelope(data: unknown): Record<string, unknown> | undefined {
  if (data == null || typeof data !== 'object') return undefined
  const { code, message } = data as { code?: unknown; message?: unknown }
  if (code === undefined && message === undefined) return undefined
  return {
    ...(code !== undefined ? { code } : {}),
    ...(message !== undefined ? { message } : {}),
  }
}

/** 附加到 axios config 上的内部状态(不会发到后端) */
type LoggedConfig = InternalAxiosRequestConfig & {
  _startTime?: number
  _loggedParams?: unknown
  _loggedRequestBody?: unknown
  /** 重试次数,从 0 开始,最大 RETRY_MAX */
  _retryCount?: number
  /** 401 时已尝试过静默 refresh,避免无限循环 */
  _refreshAttempted?: boolean
  /** 自动生成幂等键时使用的请求签名,供响应阶段收尾短窗口复用。 */
  _autoIdempotencySignature?: string
  /** 首次发送时的认证会话，重试沿用原值。 */
  _authSession?: number
  /** 自动重试必须沿用首次发送时的租户，不能将原幂等键用于新租户。 */
  _requestTenant?: string
  _requestTenantRevision?: number | null
  /**
   * 调用方主动声明该请求"失败也不弹 toast"。日志、reject、redirect 仍照常,
   * 仅抑制 UI 错误提示，适用于调用方自行展示失败状态的场景。
   */
  _silent?: boolean
}

const MUTATING = MUTATING_METHODS

function completeAutoIdempotency(config?: LoggedConfig): void {
  markAutoIdempotencyCompleted(config?._autoIdempotencySignature)
}

export function applyApiInterceptors(client: AxiosInstance): void {
  client.interceptors.request.use(
    (config) => {
      if (!isSharedAuthRevisionCurrent()) throw staleAuthSessionError(config)
      if (config.data instanceof FormData) {
        delete config.headers['Content-Type']
      }

      // D7 Stage B: HttpOnly cookie 由浏览器自动随请求带，不再注入 Authorization header。
      // (后端 ConsoleAuthenticationFilter 优先读 cookie，header fallback 也仍兼容老客户端)
      // 2026-05-16:后端 Set-Cookie 已落地,dev fallback 已删,前端纯 cookie 路径生效。

      const { tenantId, revision } = readTenantContext()
      const loggable = config as LoggedConfig
      if (loggable._authSession !== undefined && loggable._authSession !== currentAuthSession()) {
        throw staleAuthSessionError(config)
      }
      if (
        loggable._requestTenant !== undefined &&
        (loggable._requestTenant !== tenantId || loggable._requestTenantRevision !== revision)
      ) {
        loggable._silent = true
        throw Object.assign(new Error('Tenant context changed'), {
          config,
          code: 'ERR_TENANT_CONTEXT_CHANGED',
          silenced: true,
        })
      }
      loggable._requestTenant = tenantId
      loggable._requestTenantRevision = revision
      if (tenantId) {
        config.headers['X-Tenant-Id'] = tenantId
      } else {
        config.headers.delete('X-Tenant-Id')
      }

      // 后端 /meta/enums 可按 Accept-Language 返回不同语言 label;FE 缺失 i18n key 时
      // 用 BE label 兜底。读 localStorage 而不是 vue-i18n 实例,避免请求拦截器在
      // i18n init 之前触发(token-refresh / SSE init 等)时拿不到 locale。
      const locale =
        (typeof localStorage !== 'undefined' && localStorage.getItem(LOCALE_STORAGE_KEY)) || 'zh-CN'
      config.headers['Accept-Language'] = locale === 'en-US' ? 'en-US,en;q=0.9' : 'zh-CN,zh;q=0.9'

      loggable._authSession ??= currentAuthSession()
      const method = (config.method ?? 'get').toLowerCase()
      const pinia = getActivePinia()
      const isMutatingMethod = MUTATING.has(method)
      const maintenanceGuardApplies = isMutatingMethod && !isMaintenanceWriteAllowed(config.url)
      if (maintenanceGuardApplies && pinia) {
        if (isAppWritesFrozen(pinia)) {
          loggable._silent = true
          ElMessage.warning(i18n.global.t('maintenance.writeBlocked'))
          const errorMessage = i18n.global.t('maintenance.writeBlocked')
          const maintenanceError = Object.assign(new Error(errorMessage), {
            config,
            code: 'ERR_MAINTENANCE_WRITE_FROZEN',
            maintenance: true,
            silenced: true,
          })
          throw maintenanceError
        }
      }
      // 登出处理当前 Cookie；相同请求体可能属于不同登录会话，不能复用自动幂等键。
      const isLogout = method === 'post' && config.url === '/api/console/auth/logout'
      if (isMutatingMethod && !isLogout && !config.headers['Idempotency-Key']) {
        const signature = resolveMutationSignature(config, method, tenantId, loggable._authSession)
        config.headers['Idempotency-Key'] = getAutoIdempotencyKey(signature)
        loggable._autoIdempotencySignature = signature
      }

      coordinateAuthCookieRequest(config)

      // 记录请求发起时间 + 脱敏后的 params/body,供响应 / 错误拦截器写日志
      loggable._startTime = Date.now()
      loggable._loggedParams = sanitizeParams(config.params)
      loggable._loggedRequestBody = sanitizeRequestBody(config.data)

      return config
    },
    (error) => {
      throw error
    },
    { synchronous: true },
  )

  client.interceptors.response.use(
    (response) => {
      const cfg = response.config as LoggedConfig
      completeAutoIdempotency(cfg)
      const duration = cfg._startTime ? Date.now() - cfg._startTime : undefined
      const method = (cfg.method ?? 'get').toUpperCase()
      const url = cfg.url ?? ''
      const isBlob = response.config.responseType === 'blob'
      // X-Maintenance: admin-bypass / read-only — 由 MaintenanceModeFilter 在维护期透传
      // 给 admin 时打的标志,前端据此渲染顶部 "维护中,你是 admin 旁路" 提醒
      const xMaint = response.headers?.['x-maintenance']
      const xMaintVersion = Number(response.headers?.['x-maintenance-version'])
      if (xMaint === 'admin-bypass' || xMaint === 'read-only') {
        notifyAppMaintenance({
          enabled: true,
          active: true,
          readOnly: xMaint === 'read-only',
          adminBypass: xMaint === 'admin-bypass',
          version: Number.isFinite(xMaintVersion) ? xMaintVersion : null,
        })
      }
      // X-Degraded-Source:BE Resilience4j 触发 fallback 时透传降级源(如 trigger / push)。
      // 写进 store,DegradationBanner 顶部展示;axios header 名大小写不敏感 → 同时容忍逗号分隔多源。
      trackDegradationHeader(response.headers?.['x-degraded-source'])
      // 成功路径:response 只留 envelope 的 code/message(必要时可从后端 meta 拿 traceId),
      // 不拖 data 字段,防止列表接口一次性塞几 KB。失败路径(error 分支)仍记完整 body。
      let responseField: unknown
      if (isBlob) {
        responseField = `[Blob responseType,${response.headers['content-length'] ?? '?'} bytes]`
      } else {
        responseField = summarizeSuccessEnvelope(response.data)
      }
      logApi(`${method} ${url} → ${response.status}`, 'info', {
        kind: 'api',
        method,
        url,
        status: response.status,
        ...(duration != null ? { durationMs: duration } : {}),
        ...(cfg._loggedParams !== undefined ? { params: cfg._loggedParams } : {}),
        ...(cfg._loggedRequestBody !== undefined ? { request: cfg._loggedRequestBody } : {}),
        ...(responseField !== undefined ? { response: responseField } : {}),
      })

      if (isBlob) {
        return response
      }

      const body = response.data as CommonResponse | unknown
      const hasCommonResponseEnvelopeShape =
        body !== null &&
        typeof body === 'object' &&
        'code' in body &&
        'data' in body &&
        'message' in body
      if (hasCommonResponseEnvelopeShape) {
        const envelope = body as CommonResponse<unknown>
        setLastApiMeta(envelope.meta ?? null)
        if (!isSuccessCode(envelope.code as string | number)) {
          // RATE_LIMITED:后端在 envelope 里下发限流码(HTTP 200 包),轻提示即可,
          // 不走通用红错 toast,避免各页都弹大红错。
          if (String(envelope.code) === 'RATE_LIMITED') {
            ElMessage.warning(i18n.global.t('apiError.rateLimited'))
            const rateLimitMessage = i18n.global.t('apiError.rateLimited')
            const rateLimitError = Object.assign(new Error(rateLimitMessage), {
              rateLimited: true,
              traceId: envelope.meta?.traceId,
              requestId: envelope.meta?.requestId,
            })
            return Promise.reject(rateLimitError)
          }
          const msg =
            translateBizMessage(envelope.message) ||
            envelope.message ||
            i18n.global.t('apiError.requestFailed')
          const tid = envelope.meta?.traceId || envelope.meta?.requestId
          const title = i18n.global.t('apiError.requestFailed')
          const traceId = tid ? String(tid) : undefined
          const suggestion = suggestionForBizKey(envelope.message)
          showErrorToast({
            title,
            message: msg,
            traceId,
            suggestion,
          })
          const requestError = Object.assign(new Error(msg), {
            traceId: envelope.meta?.traceId,
            requestId: envelope.meta?.requestId,
          })
          return Promise.reject(requestError)
        }
        response.data = envelope.data
      }

      return response
    },
    async (error) => {
      const status = error.response?.status as number | undefined
      const cfg = error.config as LoggedConfig | undefined
      completeAutoIdempotency(cfg)
      if (cfg?._authSession != null && cfg._authSession !== currentAuthSession()) {
        return Promise.reject(
          Object.assign(error as object, { staleSession: true, silenced: true }),
        )
      }
      const raw = error.response?.data

      // L2/L3 协同的"幂等重放"识别:
      //   只有服务端明确返回 idempotentReplay=true 才能确认这是幂等重放。
      //   自动注入过 Idempotency-Key 只说明请求可幂等，不代表 STATE_CONFLICT
      //   是重放；它也可能是业务状态冲突，必须走正常错误提示。
      //   明确重放只记 info、不弹 toast，仍 reject 并标记，供调用方按需识别。
      //   未提供明确标记的冲突进入错误提示，不能把业务失败静默掉。
      const idempotentReplayFlag =
        raw && typeof raw === 'object' && 'idempotentReplay' in raw
          ? (raw as { idempotentReplay?: unknown }).idempotentReplay
          : false
      const idempotentReplay = status === 409 && idempotentReplayFlag === true
      if (idempotentReplay) {
        const method = (cfg?.method ?? 'get').toUpperCase()
        const url = cfg?.url ?? ''
        logApi(`${method} ${url} → 409 idempotent replay (silenced)`, 'info', {
          kind: 'api-idempotent-replay',
          method,
          url,
          status,
        })
        const idempotentReplayError = Object.assign(error as object, {
          idempotentReplay: true,
          silenced: true,
        })
        return Promise.reject(idempotentReplayError)
      }

      {
        const duration = cfg?._startTime ? Date.now() - cfg._startTime : undefined
        const method = (cfg?.method ?? 'get').toUpperCase()
        const url = cfg?.url ?? ''
        const correlation = extractErrorCorrelation(error)
        const axErr = error as AxiosError & { code?: string }
        const logMessage = `${method} ${url} → ${status ?? 'ERR'}`
        const errorMessage = extractHttpErrorMessage(error)
        logApi(logMessage, 'error', {
          kind: 'api',
          method,
          url,
          status,
          error: errorMessage,
          ...(duration != null ? { durationMs: duration } : {}),
          ...(correlation.traceId ? { traceId: correlation.traceId } : {}),
          ...(correlation.requestId ? { requestId: correlation.requestId } : {}),
          ...(axErr.code ? { errorCode: axErr.code } : {}),
          ...(cfg?._loggedParams !== undefined ? { params: cfg._loggedParams } : {}),
          ...(cfg?._loggedRequestBody !== undefined ? { request: cfg._loggedRequestBody } : {}),
          ...(raw !== undefined ? { response: sanitizeResponseBody(raw) } : {}),
        })
      }
      if (raw && typeof raw === 'object' && 'meta' in raw) {
        setLastApiMeta((raw as CommonResponse<unknown>).meta ?? null)
      }

      if ((error as AxiosError).code === 'ERR_CANCELED') {
        return Promise.reject(error)
      }

      // 维护模式 503:BE MaintenanceModeFilter 返 {maintenance:true, readOnly, message, etaAt} +
      // X-Maintenance header。识别到就把状态写进 appStore,后续 banner / 写按钮禁用 / 跳降级页
      // 由 UI 层消费;此处不弹通用错误 toast,避免一堆 503 提示淹没用户视线。
      trackDegradationHeader(error.response?.headers?.['x-degraded-source'])
      if (status === 503) {
        const maint = raw as
          | {
              maintenance?: boolean
              readOnly?: boolean
              message?: string
              etaAt?: string
              affectedServices?: string[]
              version?: number
              updatedAt?: string
            }
          | undefined
        const xMaint = error.response?.headers?.['x-maintenance']
        // 仅后端明确声明主动维护（maintenance=true，或携带 X-Maintenance 且未声明 maintenance=false）才进入维护态；
        // 被动基础设施降级（如共享状态查库失败返回 degraded=true / maintenance=false）走普通 503 与降级横幅，不得误跳「系统维护中」页。
        const isPlannedMaintenance =
          maint?.maintenance === true || (Boolean(xMaint) && maint?.maintenance !== false)
        if (isPlannedMaintenance) {
          const readOnly = !!maint?.readOnly || xMaint === 'read-only'
          notifyAppMaintenance({
            enabled: true,
            active: true,
            readOnly,
            message: maint?.message ?? null,
            etaAt: maint?.etaAt ?? null,
            affectedServices: Array.isArray(maint?.affectedServices) ? maint.affectedServices : [],
            version: maint?.version ?? null,
            updatedAt: maint?.updatedAt ?? null,
            adminBypass: false,
          })
          if (!readOnly && typeof window !== 'undefined') {
            const redirect = `${window.location.pathname}${window.location.search}${window.location.hash}`
            void import('@/router').then(({ default: router }) => {
              if (router.currentRoute.value.name !== 'maintenance') {
                void router.replace({ name: 'maintenance', query: { redirect } })
              }
            })
          }
          const maintenanceError = Object.assign(error as object, {
            maintenance: true,
            silenced: true,
          })
          return Promise.reject(maintenanceError)
        }
      }

      // 幂等 GET 在网络错 / 5xx / 429 时静默重试(指数退避),用户感知不到瞬时抖动
      const retryCount = cfg?._retryCount ?? 0
      if (cfg && retryCount < RETRY_MAX && isRetryableError(error as AxiosError, cfg)) {
        cfg._retryCount = retryCount + 1
        const delay = nextRetryDelay(retryCount)
        logApi(`retry ${retryCount + 1}/${RETRY_MAX} in ${Math.round(delay)}ms`, 'warn', {
          kind: 'api-retry',
          method: (cfg.method ?? 'get').toUpperCase(),
          url: cfg.url ?? '',
          status,
          attempt: retryCount + 1,
        })
        return new Promise((resolve, reject) => {
          setTimeout(() => {
            client.request(cfg).then(resolve).catch(reject)
          }, delay)
        })
      }

      const silent = cfg?._silent === true
      if (silent) {
        return Promise.reject(error)
      }

      // 冷启动静音:未选租户时业务接口会被后端以 400 "tenantId is required" 拒绝。
      // 这是预期的"先选租户"状态(NoTenantBanner 已显著提示并提供内嵌选择器/自动选),
      // 不该把同一句开发者级英文错误 + traceId 反复 toast 堆满屏幕。只在确实没选租户时
      // 静音这一类 400,其余 400(真实参数错)照常提示。
      if (status === 400 && !readActiveTenantId()) {
        const rawMsg =
          raw && typeof raw === 'object'
            ? String((raw as { message?: unknown }).message ?? '')
            : typeof raw === 'string'
              ? raw
              : ''
        if (/tenant\s*id|tenantId|租户/i.test(rawMsg)) {
          logApi(
            `${(cfg?.method ?? 'get').toUpperCase()} ${cfg?.url ?? ''} → 400 missing-tenant (silenced)`,
            'info',
            { kind: 'api-missing-tenant', url: cfg?.url ?? '', status },
          )
          // 把开发者级英文(Request failed with status code 400 / tenantId is required)替换成人话,
          // 让页面级错误态(ProTable error slot 等读 err.message)显示"请先选择租户"而非吓人的英文。
          const friendly = i18n.global.t('apiError.selectTenantFirst')
          const missingTenantError = Object.assign(error as object, {
            missingTenant: true,
            silenced: true,
            message: friendly,
          })
          return Promise.reject(missingTenantError)
        }
      }

      if (status === 401) {
        if (!isTokenExchangeRequest(cfg) && localStorage.getItem(STORAGE_KEYS.session) !== '1') {
          return Promise.reject(Object.assign(error as object, { silenced: true }))
        }
        if (isTokenExchangeRequest(cfg)) {
          // 登录 / 刷 token 本身 401：用户名密码错 或 refresh 失败，提示不登出
          const rawCode =
            raw && typeof raw === 'object' && 'code' in raw
              ? String((raw as { code?: unknown }).code ?? '')
              : ''
          // CAPTCHA_REQUIRED:登录失败计数达阈值,需用户过验证码重试。
          // 不弹通用红错 toast —— 由 Login.vue 捕获此 code 后展示验证码组件引导用户;
          // 仍 reject 把 code 挂到 error 上供登录页识别。
          if (rawCode === 'CAPTCHA_REQUIRED') {
            const captchaRequiredError = Object.assign(error as object, { captchaRequired: true })
            return Promise.reject(captchaRequiredError)
          }
          const rawMsg =
            raw && typeof raw === 'object' && 'message' in raw
              ? String((raw as CommonResponse<unknown>).message || '')
              : ''
          const msg = translateBizMessage(rawMsg) || rawMsg
          showApiErrorToast(msg || i18n.global.t('apiError.invalidCredentials'))
        } else if (isSessionAuthRequest(cfg)) {
          // /auth/me 401:session 真正失效 → 清登录 flag 跳登录
          // (HttpOnly cookie 由后端 max-age=0 或服务端 token 已过期;前端只需清 UI flag)
          localStorage.removeItem(STORAGE_KEYS.session)
          // 带上 redirect 参数,登录后 router.replace 回原页面,
          // 否则用户深页面 session 过期 → 登录后被踢回首页 → 工作上下文全丢。
          // Login.vue 已实现 `route.query.redirect` 跳转逻辑。
          // 排除 /login 自身,避免循环;只带相对路径 + query,丢弃 hash 防 XSS。
          const pathname =
            typeof window.location.pathname === 'string' ? window.location.pathname : ''
          const search = typeof window.location.search === 'string' ? window.location.search : ''
          const here = pathname + search
          const isOnLogin = pathname === '/login'
          const target =
            !here || isOnLogin || here === '/'
              ? '/login'
              : `/login?redirect=${encodeURIComponent(here)}`
          window.location.href = target
        } else if (isStepUpAuthError(error)) {
          // 敏感操作重验 / 认证强度不足：严禁自动静默换票或自动重放原写请求，交由调用方引导重新验证并复核目标与权限。
          const msg =
            extractHttpErrorMessage(error) || i18n.global.t('apiError.stepUpRequiredMessage')
          const title = i18n.global.t('apiError.stepUpRequiredTitle')
          const traceId = extractErrorTrace(error)
          showErrorToast({ title, message: msg, traceId })
          return Promise.reject(Object.assign(error as object, { stepUpRequired: true }))
        } else if (isAuthFactorMutationRequest(cfg)) {
          // 认证因子写操作（如 TOTP 绑定确认、Passkey 注册/登录验证、MFA 验证）严禁自动换票重放
          const msg =
            extractHttpErrorMessage(error) || i18n.global.t('apiError.unauthorizedMessage')
          const title = i18n.global.t('apiError.unauthorizedTitle')
          const traceId = extractErrorTrace(error)
          showErrorToast({ title, message: msg, traceId })
          return Promise.reject(error)
        } else if (cfg && !cfg._refreshAttempted) {
          // 业务接口 401:先静默 refresh 一次,成功则 retry 原请求。
          // refresh 失败 ≠ session 一定过期(可能是后端 RBAC 不足、refresh 端点限流等);
          // 真正的 session 失效由后续 /auth/me 401 路径处理,这里只 toast 不踢人,
          // 避免单个权限不足的接口把整个会话清掉(典型如 SchedulerSnapshot:
          // 后端 @PreAuthorize 比路由 minRole 严)。
          cfg._refreshAttempted = true
          const refreshed = await tryRefreshToken(client, cfg._authSession ?? currentAuthSession())
          if (cfg._authSession !== currentAuthSession()) {
            return Promise.reject(
              Object.assign(error as object, { staleSession: true, silenced: true }),
            )
          }
          if (refreshed) {
            // 用新 token 重发(cookie 已被后端 Set-Cookie 更新，浏览器自动带最新值)
            return client.request(cfg)
          }
          const msg =
            extractHttpErrorMessage(error) || i18n.global.t('apiError.unauthorizedMessage')
          const title = i18n.global.t('apiError.unauthorizedTitle')
          const traceId = extractErrorTrace(error)
          const suggestion = suggestionFromError(error)
          showErrorToast({
            title,
            message: msg,
            traceId,
            suggestion,
          })
        } else {
          // 已尝试过 refresh 仍 401:权限真不够 / 接口 RBAC 限制,不登出,toast 提示
          const msg =
            extractHttpErrorMessage(error) || i18n.global.t('apiError.unauthorizedMessage')
          const title = i18n.global.t('apiError.unauthorizedTitle')
          const traceId = extractErrorTrace(error)
          const suggestion = suggestionFromError(error)
          showErrorToast({
            title,
            message: msg,
            traceId,
            suggestion,
          })
        }
      } else if (status === 403) {
        if (isStepUpAuthError(error)) {
          // 403 携带 STEP_UP_REQUIRED / AUTH_LEVEL_INSUFFICIENT 同样属于敏感操作重验，与普通无权限区分。
          const msg =
            extractHttpErrorMessage(error) || i18n.global.t('apiError.stepUpRequiredMessage')
          const title = i18n.global.t('apiError.stepUpRequiredTitle')
          const traceId = extractErrorTrace(error)
          showErrorToast({ title, message: msg, traceId })
          return Promise.reject(Object.assign(error as object, { stepUpRequired: true }))
        }
        const title = i18n.global.t('apiError.permissionDeniedTitle')
        const message = i18n.global.t('apiError.permissionDeniedMessage')
        const traceId = extractErrorTrace(error)
        const suggestion = suggestionFromError(error)
        showErrorToast({
          title,
          message,
          traceId,
          suggestion,
        })
      } else if (status === 429) {
        // 限流超额:轻提示即可,不弹通用红错 toast 干扰用户。
        // (幂等 GET 已在上面 isRetryableError 重试过 RETRY_MAX 次仍 429 才走到这里)
        ElMessage.warning(i18n.global.t('apiError.rateLimited'))
      } else {
        const msg = extractHttpErrorMessage(error)
        const isDevelopmentServerFailure = import.meta.env.DEV && status != null && status >= 500
        if (isDevelopmentServerFailure) {
          const cfg = error.config
          const m = (cfg?.method ?? 'get').toUpperCase()
          const path = cfg?.url ? `${cfg.baseURL ?? ''}${cfg.url}` : ''
          console.error('[API]', m, path, status, raw)
        }
        if (status === 400 && /Required request parameter 'jobCode'/i.test(msg)) {
          const title = i18n.global.t('apiError.missingJobCodeTitle')
          const message = i18n.global.t('apiError.missingJobCodeMessage')
          const traceId = extractErrorTrace(error)
          showErrorToast({
            title,
            message,
            traceId,
            duration: 7500,
          })
        } else if (status === 404) {
          // 区分两类 404:
          //   a) 后端 BizException(NOT_FOUND) — 路由 OK,但资源(分区/实例/租户)不存在,
          //      响应体形如 { code:"NOT_FOUND", message:"partition not found", data:null }。
          //      这种应该把领域 message 直接展示给用户,不是吓人的"接口不存在"。
          //   b) Spring 默认 404(No static resource) — 路由真的没注册,
          //      由 extractHttpErrorMessage() 改写为「接口不存在或后端版本不匹配(...)」。
          const body = (error as AxiosError)?.response?.data as
            { code?: unknown; message?: unknown; data?: unknown } | undefined
          const isBizNotFound =
            body != null &&
            typeof body === 'object' &&
            typeof body.code === 'string' &&
            body.code.length > 0 &&
            'data' in body
          if (isBizNotFound) {
            const title = i18n.global.t('apiError.resourceNotFoundTitle')
            const message = msg || i18n.global.t('apiError.resourceNotFoundMessage')
            const traceId = extractErrorTrace(error)
            showErrorToast({
              title,
              message,
              traceId,
            })
          } else {
            const title = i18n.global.t('apiError.endpointNotFoundTitle')
            const message = i18n.global.t('apiError.endpointNotFoundMessage')
            const traceId = extractErrorTrace(error)
            showErrorToast({
              title,
              message,
              traceId,
              duration: 7500,
            })
          }
        } else {
          const title = i18n.global.t('apiError.requestFailed')
          const traceId = extractErrorTrace(error)
          showErrorToast({
            title,
            message: msg,
            traceId,
          })
        }
      }
      return Promise.reject(error)
    },
  )
}
