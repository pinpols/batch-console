import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { usePermissionStore } from '@/stores/permission'
import { navigationGroups } from '@/constants/navigation'
import type { Role } from '@/types'

const auth = vi.hoisted(() => ({
  role: 'VIEWER' as Role,
  profileLoaded: true,
  authorities: [] as string[],
  capabilities: [] as string[],
  menus: [] as Array<{ children: Array<{ path: string }> }>,
}))

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    get role() {
      return auth.role
    },
    get profileLoaded() {
      return auth.profileLoaded
    },
    get menus() {
      return auth.menus
    },
    hasPermission: (value: string) => auth.authorities.includes(value),
    hasCapability: (value: string) => auth.capabilities.includes(value),
    canAccess: (minRole: Role) => {
      const order: Role[] = ['VIEWER', 'OPERATOR', 'ADMIN']
      return order.indexOf(auth.role) >= order.indexOf(minRole)
    },
  }),
}))

vi.mock('@/stores/aiAssistant', () => ({
  useAiAssistantStore: () => ({ available: true }),
}))

// 按后端 batch-console-api/src/main/resources/menu.yml 构造四类岗位的后端可见路径快照
const ALL_NAV_PATHS = navigationGroups.flatMap((group) => group.children.map((item) => item.path))

function visibleSidebarPathsFor(role: Role, authorities: string[], backendPaths: string[]) {
  setActivePinia(createPinia())
  auth.role = role
  auth.authorities = authorities
  auth.capabilities = authorities.includes('ROLE_ADMIN') ? ['AI_ASSISTANT_USE'] : []
  auth.menus = [{ children: backendPaths.map((path) => ({ path })) }]
  const store = usePermissionStore()
  return {
    groups: store.visibleGroups
      .filter((g) => g.children.some((item) => !item.hidden))
      .map((g) => g.key),
    visiblePaths: store.visibleGroups.flatMap((g) =>
      g.children.filter((item) => !item.hidden).map((item) => item.path),
    ),
  }
}

describe('按岗位评审侧栏菜单矩阵 (FE-IA-1228-02 ⑤)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('四类正式岗位均不展示历史告警路由，且各自可见分组与入口符合最小权限边界', () => {
    const admin = visibleSidebarPathsFor('ADMIN', ['ROLE_ADMIN'], ALL_NAV_PATHS)
    expect(admin.groups).toEqual([
      'workspace',
      'definitions',
      'files',
      'scheduling',
      'monitor',
      'alerting',
      'system',
    ])
    expect(admin.visiblePaths).toHaveLength(27)
    expect(admin.visiblePaths).not.toContain('/observability/alert-routings')
    expect(admin.visiblePaths).not.toContain('/system/triggers')
    expect(admin.visiblePaths).not.toContain('/config/releases')
    expect(admin.visiblePaths).not.toContain('/system/ai-chat')

    const tenantAdmin = visibleSidebarPathsFor('OPERATOR', ['ROLE_TENANT_ADMIN'], ALL_NAV_PATHS)
    expect(tenantAdmin.visiblePaths).toHaveLength(25)
    expect(tenantAdmin.visiblePaths).toContain('/approvals')
    expect(tenantAdmin.visiblePaths).toContain('/self-service')
    expect(tenantAdmin.visiblePaths).toContain('/observability/outbox')
    expect(tenantAdmin.visiblePaths).not.toContain('/ops/diagnostic')
    expect(tenantAdmin.visiblePaths).not.toContain('/governance/quota')
    expect(tenantAdmin.visiblePaths).not.toContain('/observability/alert-routings')

    const auditor = visibleSidebarPathsFor('VIEWER', ['ROLE_AUDITOR'], ALL_NAV_PATHS)
    expect(auditor.visiblePaths).toHaveLength(15)
    expect(auditor.visiblePaths).toContain('/observability/audit')
    expect(auditor.visiblePaths).toContain('/config/management')
    expect(auditor.visiblePaths).toContain('/observability/usage')
    expect(auditor.visiblePaths).not.toContain('/self-service')
    expect(auditor.visiblePaths).not.toContain('/approvals')
    expect(auditor.visiblePaths).not.toContain('/observability/alert-routings')

    const tenantUser = visibleSidebarPathsFor('VIEWER', ['ROLE_TENANT_USER'], ALL_NAV_PATHS)
    expect(tenantUser.visiblePaths).toHaveLength(12)
    expect(tenantUser.groups).not.toContain('system')
    expect(tenantUser.visiblePaths).toContain('/self-service')
    expect(tenantUser.visiblePaths).not.toContain('/approvals')
    expect(tenantUser.visiblePaths).not.toContain('/observability/audit')
    expect(tenantUser.visiblePaths).not.toContain('/observability/alert-routings')
  })
})
