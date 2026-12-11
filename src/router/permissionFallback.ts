/** 没有已确认的首页权限时，使用所有登录角色均可访问的个人账户页。 */
export function permissionFallback(
  profileLoaded: boolean,
  summaryVisible: boolean,
  canView: boolean,
) {
  return profileLoaded && summaryVisible && canView ? '/' : '/system/me'
}

/**
 * 后端不可达导致 `/auth/me` 拉取失败时的落地页：
 * 跳往 `/system/status` 明确提示控制台服务离线并携带原路径供恢复后自动返回，
 * 避免误把用户带进「我的账户 / 修改密码」页。
 */
export function offlineStatusRedirect(targetPath: string, targetFullPath: string) {
  const exemptPaths = new Set(['/system/status', '/m/system/status', '/maintenance', '/login'])
  if (exemptPaths.has(targetPath)) {
    return null
  }
  const safeRedirect = sanitizeRecoveryRedirect(targetFullPath)
  if (targetPath.startsWith('/m/')) {
    return {
      path: '/m/system/status',
      query: {
        offline: '1',
        ...(safeRedirect !== '/' && safeRedirect !== '/m/ops/summary'
          ? { redirect: safeRedirect }
          : {}),
      },
    }
  }
  return {
    path: '/system/status',
    query: {
      offline: '1',
      ...(safeRedirect !== '/' ? { redirect: safeRedirect } : {}),
    },
  }
}

/** 校验离线恢复后的回跳路径，防止开放重定向或回到状态页/登录页形成循环。 */
export function sanitizeRecoveryRedirect(raw: unknown): string {
  if (typeof raw !== 'string') return '/'
  const trimmed = raw.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/'
  const pathname = trimmed.split(/[?#]/, 1)[0] || '/'
  if (
    pathname === '/system/status' ||
    pathname === '/m/system/status' ||
    pathname === '/login' ||
    pathname === '/maintenance'
  ) {
    return '/'
  }
  return trimmed
}
