import type { LocationQuery } from 'vue-router'
import { sanitizeRecoveryRedirect } from './permissionFallback'

export interface LoginGuardAuthLike {
  readonly isLoggedIn: boolean
  readonly profileLoaded: boolean
  fetchMe: () => Promise<void>
  probeCookieSession?: () => Promise<boolean>
  logout: () => Promise<boolean | void>
}

/**
 * 已登录态访问 `/login` 时的自动回跳守卫：
 * - 带 `authError`（如企业 OIDC 回调失败）时保留登录页以展示错误提示；
 * - 本地无 session 标记时先静默探测 HttpOnly Cookie（覆盖 OIDC 回调首登场景）；
 * - 尚未拉取 profile（如新开 Tab 仅命中 localStorage 标志）时先向后端 `/auth/me` 确认会话真实有效；
 * - 仅在后端确认有效后才回跳至安全的 `redirect` 目标页（缺省 `/`）；
 * - 若后端返回 401 说明会话已过期，清理本地登录态并留在 `/login`，避免 `/login ↔ /` 死循环。
 */
export async function resolveAuthenticatedLoginRedirect(
  query: LocationQuery,
  auth: LoginGuardAuthLike,
): Promise<string | null> {
  if (query.authError) return null

  if (!auth.isLoggedIn) {
    const recovered = await auth.probeCookieSession?.()
    if (!recovered) return null
  }

  if (!auth.profileLoaded) {
    try {
      await auth.fetchMe()
    } catch (err) {
      const status = (err as { response?: { status?: number } } | null)?.response?.status
      if (status === 401) {
        await auth.logout()
      }
      return null
    }
  }

  if (!auth.isLoggedIn || !auth.profileLoaded) return null
  const rawRedirect = Array.isArray(query.redirect) ? query.redirect[0] : query.redirect
  return sanitizeRecoveryRedirect(rawRedirect)
}
