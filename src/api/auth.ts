import axios, { type AxiosRequestConfig } from 'axios'
import { get, post } from '@/api/client'
import { clearPublicKeyCache, encryptLoginBody } from '@/utils/loginCrypto'
import { currentAuthSession, staleAuthSessionError } from './authSession'

import type { ConsoleAuthLevel, MenuGroup, Role, UserInfo } from '@/types'
import type { components } from '@/types/api.generated'

export type ConsoleAuthCapabilities = components['schemas']['ConsoleAuthCapabilitiesResponse']

/** 统一登录状态模型：仅 AUTHENTICATED 允许建立已登录会话，其余状态必须分流至对应验证/引导流程。 */
export type ConsoleAuthStatus =
  | 'AUTHENTICATED'
  | 'MFA_REQUIRED'
  | 'MFA_ENROLLMENT_REQUIRED'
  | 'PASSWORD_CHANGE_REQUIRED'
  | 'STEP_UP_REQUIRED'

/** 后端返回待验证状态（非 AUTHENTICATED）时抛出，阻断误建立登录态。 */
export class ConsoleAuthChallengeError extends Error {
  readonly authStatus: Exclude<ConsoleAuthStatus, 'AUTHENTICATED'>
  readonly payload: ConsoleAuthTokenPayload

  constructor(
    authStatus: Exclude<ConsoleAuthStatus, 'AUTHENTICATED'>,
    payload: ConsoleAuthTokenPayload,
  ) {
    super(`Authentication challenge required: ${authStatus}`)
    this.name = 'ConsoleAuthChallengeError'
    this.authStatus = authStatus
    this.payload = payload
  }
}

/** 兼容 Vite HMR 或跨分包加载场景的认证挑战错误识别，避免 instanceof 误判。 */
export function isConsoleAuthChallengeError(error: unknown): error is ConsoleAuthChallengeError {
  if (error instanceof ConsoleAuthChallengeError) return true
  return (
    Boolean(error) &&
    typeof error === 'object' &&
    (error as { name?: unknown }).name === 'ConsoleAuthChallengeError' &&
    typeof (error as { authStatus?: unknown }).authStatus === 'string' &&
    Boolean((error as { payload?: unknown }).payload)
  )
}

export interface LoginParams {
  username: string
  password: string
  /**
   * 可选验证码 token。登录失败计数达阈值后 BE 返回 code=CAPTCHA_REQUIRED,
   * FE 让用户过验证拿到 token 后带此字段重新登录。各 provider 形态见 captcha.ts。
   * 放在登录请求**外层**(不进加密体),BE 解密后会带到请求里。
   */
  captchaToken?: string
}

/** POST /api/console/auth/login 解包后的 data */
export interface ConsoleAuthTokenPayload {
  tokenType: string
  issuedAt: string
  expiresAt: string
  username: string
  tenantId: string
  authorities: string[]
  mustChangePassword: boolean
  authStatus?: ConsoleAuthStatus
  sessionCreatedAt?: string | null
  authenticatedAt?: string | null
  lastStrongAuthAt?: string | null
  authMethods?: string[] | null
  authLevel?: ConsoleAuthLevel | null
  challengeId?: string | null
  trustedDeviceEligible?: boolean | null
}

export interface ConsoleAuthProfilePayload {
  username: string
  tenantId: string
  authorities: string[]
  /** 后端结合功能开关与用户/角色白名单计算出的动态能力。 */
  capabilities?: string[]
  /** 后端 ConsoleMenuRegistry 按 authorities 过滤后的菜单树；老版本后端可能无该字段 */
  menus?: MenuGroup[]
  /**
   * BE 登录响应已带此字段；/auth/me 老版本可能无该字段。
   * 字段缺失时 auth store 复用本次登录的会话级提示状态。
   */
  mustChangePassword?: boolean
  /**
   * P3 待 BE 实施:密码距离过期天数,< 7 时 FE banner 提示。
   * 字段缺失时 FE 不显 banner。
   */
  passwordExpiringIn?: number
  /** 平台会话创建时间（UTC）。 */
  sessionCreatedAt?: string | null
  /** 实际身份验证时间（UTC）；缺失时为未知。 */
  authenticatedAt?: string | null
  /** 最近一次强认证时间（UTC）；普通换票不更新此值。 */
  lastStrongAuthAt?: string | null
  /** 当前会话实际通过的认证因子标识（pwd / oidc / passkey / totp）；缺失时为未知。 */
  authMethods?: string[] | null
  /** 后端判定的认证强度等级。 */
  authLevel?: ConsoleAuthLevel | null
  /** 当前会话凭据到期时间（UTC）。 */
  expiresAt?: string | null
}

/** POST /api/console/auth/change-password */
export interface ChangePasswordBody {
  currentPassword: string
  newPassword: string
}

function mapAuthoritiesToRole(authorities: string[]): Role {
  const a = authorities.join(' ')
  if (a.includes('ROLE_ADMIN')) return 'ADMIN'
  if (a.includes('ROLE_TENANT_ADMIN')) return 'OPERATOR'
  if (a.includes('ROLE_TENANT_USER')) return 'VIEWER'
  if (a.includes('ROLE_AUDITOR')) return 'VIEWER'
  return 'VIEWER'
}

export function mapProfileToUserInfo(p: ConsoleAuthProfilePayload): UserInfo {
  return {
    userId: p.username,
    username: p.username,
    role: mapAuthoritiesToRole(p.authorities ?? []),
    permissions: p.authorities ?? [],
    capabilities: p.capabilities ?? [],
    menus: p.menus,
    // 字段缺失保持 undefined,由 auth store 按本次登录的会话级提示状态补齐。
    mustChangePassword: p.mustChangePassword,
    passwordExpiringIn: p.passwordExpiringIn,
    sessionCreatedAt: p.sessionCreatedAt ?? null,
    authenticatedAt: p.authenticatedAt ?? null,
    lastStrongAuthAt: p.lastStrongAuthAt ?? null,
    authMethods: p.authMethods ?? undefined,
    authLevel: p.authLevel ?? null,
    expiresAt: p.expiresAt ?? null,
  }
}

async function postLoginWithEncryption(
  plaintext: {
    username: string
    password: string
  },
  loginSession: number,
  captchaToken?: string,
): Promise<ConsoleAuthTokenPayload> {
  const send = async () => {
    if (loginSession !== currentAuthSession()) throw staleAuthSessionError()
    const encrypted = await encryptLoginBody(plaintext)
    if (loginSession !== currentAuthSession()) throw staleAuthSessionError()
    const body: Record<string, unknown> = { ...(encrypted ?? plaintext) }
    // captchaToken 放外层(不进加密体);BE 解密后会带到请求里。
    if (captchaToken) body.captchaToken = captchaToken
    return post<ConsoleAuthTokenPayload>('/api/console/auth/login', body, {
      _authSession: loginSession,
    } as AxiosRequestConfig)
  }
  try {
    return await send()
  } catch (err) {
    if (isEncryptionFailedError(err)) {
      clearPublicKeyCache()
      return await send()
    }
    throw err
  }
}

function isEncryptionFailedError(err: unknown): boolean {
  if (!axios.isAxiosError(err) || err.response?.status !== 401) return false
  const raw = err.response.data as { message?: unknown } | undefined
  const msg = typeof raw?.message === 'string' ? raw.message : ''
  return msg.includes('error.auth.encryption_failed') || msg.includes('登录请求解密失败')
}

export const authApi = {
  login: async (params: LoginParams) => {
    // 2026-05-18: 优先 RSA+AES 混合加密 body;Web Crypto 不可用 / 公钥取失败时
    // 回退明文 (BE 默认 required=false 接受双形态)。
    // prod profile 强制 required=true 时,明文路径会被 401 error.auth.encryption_required
    // 拦下,登录页捕获错误码提示用户。
    const loginSession = currentAuthSession()
    const plaintext = { username: params.username, password: params.password }
    // BE 重启会重新生成 RSA keypair,FE sessionStorage 缓存的旧公钥导致解密失败。
    // 命中 error.auth.encryption_failed 时清缓存重取公钥再试一次,避免 5 分钟 TTL 内死循环。
    const payload = await postLoginWithEncryption(plaintext, loginSession, params.captchaToken)
    if (payload.authStatus && payload.authStatus !== 'AUTHENTICATED') {
      throw new ConsoleAuthChallengeError(payload.authStatus, payload)
    }
    return {
      userInfo: mapProfileToUserInfo({
        username: payload.username,
        tenantId: payload.tenantId,
        authorities: payload.authorities,
        mustChangePassword: payload.mustChangePassword,
        sessionCreatedAt: payload.sessionCreatedAt,
        authenticatedAt: payload.authenticatedAt,
        lastStrongAuthAt: payload.lastStrongAuthAt,
        authMethods: payload.authMethods,
        authLevel: payload.authLevel,
        expiresAt: payload.expiresAt,
      }),
      tenantId: payload.tenantId,
    }
  },

  /** GET /api/console/auth/capabilities — 公开查询认证因子能力开关 */
  capabilities: async (): Promise<ConsoleAuthCapabilities> => {
    const res = await get<ConsoleAuthCapabilities | null>('/api/console/auth/capabilities')
    return (
      res ?? {
        passwordEnabled: true,
        oidcEnabled: false,
        passkeyEnabled: false,
        totpEnabled: false,
        trustedDeviceEnabled: false,
      }
    )
  },

  /** GET /api/console/auth/me（会话与离线状态由路由守卫/状态页统一处理，不弹全局红框报错） */
  profile: () =>
    get<ConsoleAuthProfilePayload>('/api/console/auth/me', undefined, {
      _silent: true,
    } as AxiosRequestConfig),

  /** GET /api/console/auth/me，并映射为页面使用的用户信息。 */
  me: async () => {
    const profile = await authApi.profile()
    return mapProfileToUserInfo(profile)
  },

  /** POST /api/console/auth/token — 将当前会话换取为 JWT */
  token: () => post<ConsoleAuthTokenPayload>('/api/console/auth/token', undefined),

  /**
   * POST /api/console/auth/logout — 后端 Set-Cookie max-age=0 清 HttpOnly
   * token cookie，成功返回 204（无响应体）。失败由调用方处理。
   */
  logout: (config?: AxiosRequestConfig) =>
    post<void>('/api/console/auth/logout', undefined, config),

  /**
   * POST /api/console/auth/change-password — 自助改密码
   *
   * - 四类正式角色全部可调
   * - currentPassword 错 → 401
   * - newPassword 不合规(< 12 位)→ 400
   * - newPassword == currentPassword 时返回 409 STATE_CONFLICT
   * - 成功后 BE 自动清 password_must_change flag
   */
  changePassword: (body: ChangePasswordBody) =>
    post<void>('/api/console/auth/change-password', body),
}
