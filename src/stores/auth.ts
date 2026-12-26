import { defineStore } from 'pinia'
import { ref, computed, watch, onScopeDispose } from 'vue'
import { logError } from '@/utils/logger'
import {
  authApi,
  mapProfileToUserInfo,
  type ConsoleAuthProfilePayload,
  type ConsoleAuthTokenPayload,
} from '@/api/auth'
import { useTenantStore } from '@/stores/tenant'
import { roleOrder } from '@/constants/role'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import { clearUserScopedBrowserCache } from '@/composables/useLocalPreference'
import { resetAccountSecurityState } from '@/composables/useAccountSecurityState'
import type { UserInfo, Role, MenuGroup } from '@/types'
import {
  acceptSharedAuthRevision,
  advanceAuthSession,
  currentAuthSession,
  initializeSharedAuthRevision,
  isSharedAuthRevisionCurrent,
  publishSharedAuthRevision,
} from '@/api/authSession'

/**
 * ADR-030 §D7 Stage B：token 已由后端下发为 HttpOnly cookie（JS 不可读），
 * 前端不再持有 token 字符串。{@code SESSION_FLAG_KEY} 仅作为"已登录"UI 提示位，
 * 内容是常量 "1"，无敏感信息；页面刷新后避免登录态闪烁。真正鉴权靠后端 cookie。
 */
const SESSION_FLAG_KEY = STORAGE_KEYS.session
const PASSWORD_NOTICE_KEY = STORAGE_KEYS.passwordNotice

interface PasswordNoticeState {
  username: string
  mustChangePassword: true
}

function readPasswordNotice(username: string): boolean {
  try {
    const raw = sessionStorage.getItem(PASSWORD_NOTICE_KEY)
    if (!raw) return false
    const state = JSON.parse(raw) as Partial<PasswordNoticeState>
    return state.username === username && state.mustChangePassword === true
  } catch {
    return false
  }
}

function writePasswordNotice(username: string, mustChangePassword: boolean | undefined) {
  if (mustChangePassword === true) {
    sessionStorage.setItem(
      PASSWORD_NOTICE_KEY,
      JSON.stringify({ username, mustChangePassword: true } satisfies PasswordNoticeState),
    )
    return
  }
  if (mustChangePassword === false) sessionStorage.removeItem(PASSWORD_NOTICE_KEY)
}

export const useAuthStore = defineStore('auth', () => {
  initializeSharedAuthRevision()
  const sessionActive = ref<boolean>(localStorage.getItem(SESSION_FLAG_KEY) === '1')
  const userInfoInternal = ref<UserInfo | null>(null)
  const profileLoaded = ref(false)
  // 在飞 fetchMe 的目标 tenantId,用于切租户竞态时识别"应丢弃"的旧响应
  let fetchMePromise: Promise<void> | null = null
  let inflightTenantId: string | null = null
  let profileRequestRevision = 0

  /** 会话切换使旧资料失效，旧请求的 finally 也不能清理新请求的复用记录。 */
  function invalidateProfileRequests() {
    ++profileRequestRevision
    fetchMePromise = null
    inflightTenantId = null
  }
  onScopeDispose(invalidateProfileRequests)

  const userInfo = computed(() => userInfoInternal.value)

  const isLoggedIn = computed(() => sessionActive.value)
  const role = computed<Role | null>(() => userInfo.value?.role ?? null)
  /** 后端下发的侧边栏菜单（已按 authorities 过滤） */
  const menus = computed<MenuGroup[]>(() => userInfo.value?.menus ?? [])

  /**
   * 当前用户是否「租户级」角色(TENANT_ADMIN / TENANT_USER),不可切换租户。
   * ADMIN / AUDITOR 是跨租户角色,允许切换。
   */
  const isTenantUser = computed(() => {
    const perms = userInfoInternal.value?.permissions ?? []
    const hasTenantRole = perms.includes('ROLE_TENANT_USER') || perms.includes('ROLE_TENANT_ADMIN')
    if (!hasTenantRole) return false
    const hasCrossTenantRole = perms.includes('ROLE_ADMIN') || perms.includes('ROLE_AUDITOR')
    return !hasCrossTenantRole
  })

  function hasPermission(permission: string): boolean {
    const list = userInfoInternal.value?.permissions ?? []
    if (list.includes('*')) return true
    return list.includes(permission)
  }
  function hasCapability(capability: string): boolean {
    return userInfoInternal.value?.capabilities.includes(capability) ?? false
  }

  function canAccess(minRole: Role): boolean {
    const current = role.value ? roleOrder.indexOf(role.value) : -1
    return current >= roleOrder.indexOf(minRole)
  }

  function commitAuthenticatedSession(userInfo: UserInfo, tenantId?: string) {
    invalidateProfileRequests()
    sessionActive.value = true
    userInfoInternal.value = userInfo
    profileLoaded.value = false
    localStorage.setItem(SESSION_FLAG_KEY, '1')
    publishSharedAuthRevision()
    writePasswordNotice(userInfo.username, userInfo.mustChangePassword)
    const tenant = useTenantStore()
    // 'system' 是 admin 账号宿主,不是业务工作租户;落地到 system 会让所有业务页空白。
    // 保留 localStorage 里上次选的业务租户;首次登录 localStorage 为空时走右上角租户切换器手动选。
    if (tenantId && tenantId !== 'system') {
      tenant.setTenantId(tenantId)
    }
  }

  function completeAuthPayload(
    payload: ConsoleAuthTokenPayload,
    expectedSession?: number,
  ): boolean {
    if (payload.authStatus && payload.authStatus !== 'AUTHENTICATED') {
      return false
    }
    if (!isSharedAuthRevisionCurrent()) {
      reconcileExternalSession()
      return false
    }
    if (expectedSession !== undefined && expectedSession !== currentAuthSession()) {
      return false
    }
    const mapped = mapProfileToUserInfo({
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
    })
    if (expectedSession === undefined) {
      advanceAuthSession()
    }
    commitAuthenticatedSession(mapped, payload.tenantId)
    return true
  }

  async function login(username: string, password: string, captchaToken?: string) {
    // D7 Stage B: token 由后端写入 HttpOnly cookie，浏览器自动维护；前端只标"已登录"flag。
    // 2026-05-16 后端 ConsoleAuthController.login 已落 Set-Cookie(batch_console_token,
    // HttpOnly + SameSite=Lax + 8h Max-Age),dev fallback 已删。
    if (!isSharedAuthRevisionCurrent()) {
      reconcileExternalSession()
      return false
    }
    const loginSession = advanceAuthSession()
    invalidateProfileRequests()
    let result
    try {
      result = await authApi.login({ username, password, captchaToken })
    } catch (error) {
      if (loginSession !== currentAuthSession()) return false
      throw error
    }
    if (loginSession !== currentAuthSession()) return false
    // 登录等待期间也可能启动资料请求，成功切换身份时再次使这些请求失效。
    commitAuthenticatedSession(result.userInfo, result.tenantId)
    return true
  }

  async function logout(expectedSession = currentAuthSession()) {
    if (expectedSession !== currentAuthSession()) return false
    if (!isSharedAuthRevisionCurrent()) {
      reconcileExternalSession()
      return false
    }
    const logoutSession = advanceAuthSession()
    sessionActive.value = false
    localStorage.removeItem(SESSION_FLAG_KEY)
    publishSharedAuthRevision()
    invalidateProfileRequests()
    // 后端 /logout 端点会 Set-Cookie max-age=0 清除 token cookie。
    await authApi.logout().catch((e) => {
      if (import.meta.env.DEV) console.warn('[auth] logout request failed:', e)
    })
    if (logoutSession !== currentAuthSession()) return false
    invalidateProfileRequests()
    userInfoInternal.value = null
    profileLoaded.value = false
    sessionStorage.removeItem(PASSWORD_NOTICE_KEY)
    // 退出后重新登录仍应看到改密提示
    sessionStorage.removeItem(STORAGE_KEYS.passwordNoticeDismissed)
    // 清理业务草稿、认证因子共享缓存与最近访问记录，防止多账号共用浏览器时串数据（保留纯展示偏好）
    resetAccountSecurityState()
    clearUserScopedBrowserCache()
    return true
  }

  async function fetchMe() {
    const tenant = useTenantStore()
    const requestedTenantId = tenant.tenantId
    // 同一目标 tenantId 的并发调用复用 promise；切租户立即换 tenant 时
    // inflight tenantId 不一致 → 启新 fetch,旧响应回来时按 requestedTenantId 校验丢弃
    if (fetchMePromise && inflightTenantId === requestedTenantId) {
      return fetchMePromise
    }
    const requestRevision = ++profileRequestRevision
    inflightTenantId = requestedTenantId
    fetchMePromise = (async () => {
      try {
        const profile: ConsoleAuthProfilePayload = await authApi.profile()
        // 落地前再校验一次:如果用户切租户在响应回来前发生,丢弃当前响应,
        // 避免 A 租户的 profile 写到 B 租户上下文里(role / menus / permissions 错配)
        if (requestRevision === profileRequestRevision && tenant.tenantId === requestedTenantId) {
          const nextUserInfo = mapProfileToUserInfo(profile)
          if (
            nextUserInfo.mustChangePassword == null &&
            readPasswordNotice(nextUserInfo.username)
          ) {
            nextUserInfo.mustChangePassword = true
          }
          userInfoInternal.value = nextUserInfo
          profileLoaded.value = true
          writePasswordNotice(nextUserInfo.username, nextUserInfo.mustChangePassword)
        }
        // 注意：不要在这里 setTenantId(profile.tenantId)。
        // 客户端是 tenant 选择的唯一真源（login/localStorage/切换都走 tenant store），
        // /auth/me 返回的是账号归属 tenant，会把系统管理员的切换结果覆盖回去。
      } finally {
        // 只清自己负责的那次 inflight,避免清掉后来更新的 fetch 状态
        if (requestRevision === profileRequestRevision) {
          fetchMePromise = null
          inflightTenantId = null
        }
      }
    })()
    return fetchMePromise
  }

  /** 共享 Cookie 被其他标签切换后，先撤销旧界面权限，再向服务端确认身份。 */
  function reconcileExternalSession() {
    if (!acceptSharedAuthRevision()) return
    const session = advanceAuthSession()
    invalidateProfileRequests()
    sessionActive.value = false
    userInfoInternal.value = null
    profileLoaded.value = false
    sessionStorage.removeItem(PASSWORD_NOTICE_KEY)
    if (localStorage.getItem(SESSION_FLAG_KEY) !== '1') return
    void fetchMe()
      .then(() => {
        if (
          session === currentAuthSession() &&
          isSharedAuthRevisionCurrent() &&
          profileLoaded.value
        ) {
          sessionActive.value = true
        }
      })
      .catch(() => {
        logError('auth-profile-refresh-failed', { kind: 'authProfile' })
      })
  }

  if (typeof window !== 'undefined') {
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEYS.authSessionRevision || event.key == null)
        reconcileExternalSession()
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') reconcileExternalSession()
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener('pageshow', reconcileExternalSession)
    document.addEventListener('visibilitychange', onVisibilityChange)
    onScopeDispose(() => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('pageshow', reconcileExternalSession)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    })
  }

  // P3:auth store 自动跟随 tenant 切换刷新 profile,
  // 任何路径(Header / TenantList / Mobile / 未来 deep-link)切了租户都会触发,
  // 不再依赖每个调用方手动调 fetchMe。watch 默认非 immediate,初始值不触发。
  const tenantStore = useTenantStore()
  // 失效同步执行以识别租户往返；实际刷新仍在原异步 watch 中，等租户存储更新完成。
  watch(
    () => tenantStore.tenantId,
    () => {
      invalidateProfileRequests()
      if (sessionActive.value) profileLoaded.value = false
    },
    { flush: 'sync' },
  )
  watch(
    () => tenantStore.tenantId,
    () => {
      if (!sessionActive.value) return
      void fetchMe().catch(() => {
        // HTTP 层已处理请求错误，此处承接后台拒绝并记录失败，不让异常脱离生命周期。
        logError('auth-profile-refresh-failed', { kind: 'authProfile' })
      })
    },
  )

  /**
   * 探测服务端 HttpOnly Cookie 会话（用于企业 OIDC SSO 回调回跳后首次建立前端登录态）：
   * - 本地无 session 标记时，`interceptors.ts` 会静默拦截 401，不会弹窗或死循环；
   * - 若服务端返回 200 profile，则提交前端会话并标记 profileLoaded=true，让路由守卫直接进入控制台。
   */
  async function probeCookieSession(): Promise<boolean> {
    if (sessionActive.value) return true
    const probeSession = currentAuthSession()
    try {
      const profile = await authApi.profile()
      if (probeSession !== currentAuthSession()) return false
      const mapped = mapProfileToUserInfo(profile)
      commitAuthenticatedSession(mapped, profile.tenantId)
      profileLoaded.value = true
      return true
    } catch {
      return false
    }
  }

  function clearPasswordReminder() {
    sessionStorage.removeItem(PASSWORD_NOTICE_KEY)
    if (userInfoInternal.value) {
      userInfoInternal.value = { ...userInfoInternal.value, mustChangePassword: false }
    }
  }

  return {
    userInfo,
    profileLoaded,
    isLoggedIn,
    role,
    menus,
    isTenantUser,
    hasPermission,
    hasCapability,
    canAccess,
    login,
    completeAuthPayload,
    logout,
    fetchMe,
    probeCookieSession,
    clearPasswordReminder,
  }
})
