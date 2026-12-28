// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import {
  filterNavigationByBackendMenus,
  hasBackendMenuAccess,
  usePermissionStore,
} from './permission'
import { useAuthStore } from './auth'
import { useAiAssistantStore } from './aiAssistant'
import { navigationGroups } from '@/constants/navigation'
import type { MenuGroup } from '@/types'

describe('permission navigation filtering', () => {
  it('treats an explicit empty menu as denying menu-controlled routes', () => {
    expect(hasBackendMenuAccess([], '/ops/summary')).toBe(false)
    expect(hasBackendMenuAccess(undefined, '/ops/summary')).toBe(true)
  })
  it('keeps local menu copy when backend menus only define visibility', () => {
    const backendMenus: MenuGroup[] = [
      {
        key: 'workspace',
        title: 'Workspace',
        icon: 'Box',
        minRole: 'VIEWER',
        children: [
          {
            title: 'Dashboard',
            path: '/ops/summary',
            icon: 'Box',
            minRole: 'VIEWER',
          },
        ],
      },
    ]

    const result = filterNavigationByBackendMenus(navigationGroups, backendMenus)

    expect(result).toHaveLength(1)
    expect(result[0].key).toBe('workspace')
    expect(result[0].title).toBe('工作台')
    expect(result[0].children).toHaveLength(1)
    expect(result[0].children[0].title).toBe('控制面板')
  })

  it('drops backend-visible paths that are not in local navigation', () => {
    const backendMenus: MenuGroup[] = [
      {
        key: 'workspace',
        title: '工作台',
        icon: 'Histogram',
        minRole: 'VIEWER',
        children: [
          {
            title: 'Unknown',
            path: '/unknown',
            icon: 'Box',
            minRole: 'VIEWER',
          },
        ],
      },
    ]

    expect(filterNavigationByBackendMenus(navigationGroups, backendMenus)).toEqual([])
  })

  it('keeps a capability path even when the static backend menu omits it', () => {
    const result = filterNavigationByBackendMenus(navigationGroups, [], ['/system/ai-chat'])

    const paths = result.flatMap((group) => group.children.map((item) => item.path))
    expect(paths).toEqual(['/system/ai-chat'])
  })

  it('allows local IA regrouping while preserving backend path visibility', () => {
    const backendMenus: MenuGroup[] = [
      {
        key: 'system',
        title: 'System',
        icon: 'Setting',
        minRole: 'OPERATOR',
        children: [
          {
            title: 'Notifications',
            path: '/system/notifications',
            icon: 'Bell',
            minRole: 'OPERATOR',
          },
        ],
      },
    ]

    const result = filterNavigationByBackendMenus(navigationGroups, backendMenus)

    expect(result).toHaveLength(1)
    // 后端菜单配置仍由前端按产品任务分组呈现。
    expect(result[0].key).toBe('alerting')
    expect(result[0].title).toBe('告警与通知')
    expect(result[0].children.map((c) => c.path)).toEqual(['/system/notifications'])
    expect(result[0].children[0].title).toBe('通知投递')
  })

  it('keeps compatibility paths while consolidating sidebar ownership', () => {
    const groupFor = (key: string) => navigationGroups.find((group) => group.key === key)
    const definitions = groupFor('definitions')
    const scheduling = groupFor('scheduling')

    expect(definitions?.children.map((item) => item.path)).toEqual([
      '/jobs/definitions',
      '/workflow/definitions',
      '/workflow/designer',
      '/config/tenant-package',
    ])
    expect(scheduling?.children.map((item) => item.path)).toContain('/scheduler/snapshot')
    expect(scheduling?.children.map((item) => item.path)).toContain('/governance/quota')
    expect(groupFor('monitor')?.children.find((item) => item.path === '/runs')).toBeUndefined()

    for (const path of [
      '/monitor/job-steps',
      '/files/pipeline-obs',
      '/files/channels',
      '/workflow/designer',
      '/config/tenant-package',
      '/files/arrival-groups',
      '/ops/batch-day-replay',
      '/system/maintenance',
      '/ops/shard-catalog',
      '/governance/windows',
      '/governance/queues',
    ]) {
      const item = navigationGroups
        .flatMap((group) => group.children)
        .find((it) => it.path === path)
      expect(item?.hidden, `${path} should remain command-palette only`).toBe(true)
    }

    const visiblePaths = navigationGroups.flatMap((group) =>
      group.children.filter((item) => !item.hidden).map((item) => item.path),
    )
    expect(visiblePaths).toHaveLength(27)
    expect(visiblePaths).toContain('/system/settings')
    expect(visiblePaths).toContain('/observability/audit')
    expect(visiblePaths).toContain('/ops/diagnostic')
    expect(visiblePaths).toContain('/governance/quota')
    expect(visiblePaths).not.toContain('/system/maintenance')
    expect(visiblePaths).not.toContain('/system/ai-chat')
    expect(new Set(visiblePaths).size).toBe(visiblePaths.length)

    const hiddenPaths = navigationGroups.flatMap((group) =>
      group.children.filter((item) => item.hidden).map((item) => item.path),
    )
    expect(hiddenPaths).toHaveLength(21)
    expect(hiddenPaths).toContain('/system/ai-chat')
  })

  it('AI 关闭或预算耗尽时自动从侧边栏菜单隐藏 /system/ai-chat', () => {
    setActivePinia(createPinia())
    const auth = useAuthStore()
    const aiAssistant = useAiAssistantStore()
    aiAssistant.resetAll()
    auth.profileLoaded = true
    vi.spyOn(auth, 'canAccess').mockReturnValue(true)
    vi.spyOn(auth, 'hasCapability').mockImplementation((cap) => cap === 'AI_ASSISTANT_USE')
    const permission = usePermissionStore()
    const pathsWhenAvailable = permission.visibleGroups.flatMap((g) =>
      g.children.map((c) => c.path),
    )
    expect(pathsWhenAvailable).toContain('/system/ai-chat')

    aiAssistant.markUnavailable('quota_exhausted')
    const pathsWhenExhausted = permission.visibleGroups.flatMap((g) =>
      g.children.map((c) => c.path),
    )
    expect(pathsWhenExhausted).not.toContain('/system/ai-chat')

    aiAssistant.resetAll()
  })
})
