import type { Role } from '@/types'

export const roleOrder: Role[] = ['VIEWER', 'OPERATOR', 'ADMIN']

export const roleLabelKeyMap: Record<Role, string> = {
  VIEWER: 'userRole.capabilityViewer',
  OPERATOR: 'userRole.capabilityOperator',
  ADMIN: 'userRole.capabilityAdmin',
}

/**
 * 后端权威角色常量，统一供页面与组件引用，避免散落 'ROLE_*' 字符串字面量。
 */
export const AUTHORITY_ROLES = {
  ADMIN: 'ROLE_ADMIN',
  AUDITOR: 'ROLE_AUDITOR',
  TENANT_ADMIN: 'ROLE_TENANT_ADMIN',
  TENANT_USER: 'ROLE_TENANT_USER',
} as const

export const authorityRoles = [
  AUTHORITY_ROLES.ADMIN,
  AUTHORITY_ROLES.AUDITOR,
  AUTHORITY_ROLES.TENANT_ADMIN,
  AUTHORITY_ROLES.TENANT_USER,
] as const

export type AuthorityRole = (typeof authorityRoles)[number]

/** 平台管理员或租户管理员（具备常规租户内管理/写权限的角色集合）。 */
export const ADMIN_OR_TENANT_ADMIN_ROLES: readonly AuthorityRole[] = [
  AUTHORITY_ROLES.ADMIN,
  AUTHORITY_ROLES.TENANT_ADMIN,
]

/** 具备审计/治理类只读或调度诊断权限的角色集合（排除普通租户用户）。 */
export const PRIVILEGED_READ_ROLES: readonly AuthorityRole[] = [
  AUTHORITY_ROLES.ADMIN,
  AUTHORITY_ROLES.TENANT_ADMIN,
  AUTHORITY_ROLES.AUDITOR,
]

export const authorityRoleLabelKeyMap: Record<AuthorityRole, string> = {
  [AUTHORITY_ROLES.ADMIN]: 'roleOptions.admin',
  [AUTHORITY_ROLES.AUDITOR]: 'roleOptions.auditor',
  [AUTHORITY_ROLES.TENANT_ADMIN]: 'roleOptions.tenantAdmin',
  [AUTHORITY_ROLES.TENANT_USER]: 'roleOptions.tenantUser',
}

/** 判断权限检查函数是否命中给定角色集合中的任一角色。 */
export function hasAnyAuthorityRole(
  hasPermission: (role: string) => boolean,
  roles: readonly AuthorityRole[],
): boolean {
  return roles.some((role) => hasPermission(role))
}

/**
 * 将后端 authority 归一为四类正式角色。
 */
export function resolveAuthorityRole(permissions: string[] = []): AuthorityRole | undefined {
  if (permissions.includes(AUTHORITY_ROLES.ADMIN)) return AUTHORITY_ROLES.ADMIN
  if (permissions.includes(AUTHORITY_ROLES.AUDITOR)) return AUTHORITY_ROLES.AUDITOR
  if (permissions.includes(AUTHORITY_ROLES.TENANT_ADMIN)) return AUTHORITY_ROLES.TENANT_ADMIN
  if (permissions.includes(AUTHORITY_ROLES.TENANT_USER)) return AUTHORITY_ROLES.TENANT_USER
  return undefined
}
