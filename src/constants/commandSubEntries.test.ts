import { describe, expect, it } from 'vitest'
import zhCN from '@/locales/zh-CN'
import enUS from '@/locales/en-US'
import { COMMAND_SUB_ENTRIES, subEntriesForSidebarPath } from './commandSubEntries'

function resolveNestedKey(dict: Record<string, unknown>, key: string): unknown {
  return key.split('.').reduce<unknown>((acc, part) => {
    if (acc && typeof acc === 'object' && part in acc) {
      return (acc as Record<string, unknown>)[part]
    }
    return undefined
  }, dict)
}

describe('commandSubEntries', () => {
  it('所有子入口 ID 唯一且目标路径均指向自身父路由或显式授权路由', () => {
    const ids = new Set<string>()
    for (const entry of COMMAND_SUB_ENTRIES) {
      expect(ids.has(entry.id), `重复 id: ${entry.id}`).toBe(false)
      ids.add(entry.id)
      const basePath = entry.to.split(/[?#]/, 1)[0]
      const validTarget =
        basePath === entry.parentPath || (entry.accessPath != null && basePath === entry.accessPath)
      expect(validTarget, `${entry.id} 目标路径 ${entry.to} 应匹配 parentPath 或 accessPath`).toBe(
        true,
      )
      expect(entry.keywords.length, `${entry.id} 至少包含一个搜索关键词`).toBeGreaterThan(0)
    }
  })

  it('所有 titleKey 与 breadcrumbKeys 在 zh-CN 和 en-US 词典中均有定义', () => {
    const missing: string[] = []
    for (const entry of COMMAND_SUB_ENTRIES) {
      for (const key of [entry.titleKey, ...entry.breadcrumbKeys]) {
        if (typeof resolveNestedKey(zhCN as unknown as Record<string, unknown>, key) !== 'string') {
          missing.push(`zh-CN:${entry.id}:${key}`)
        }
        if (typeof resolveNestedKey(enUS as unknown as Record<string, unknown>, key) !== 'string') {
          missing.push(`en-US:${entry.id}:${key}`)
        }
      }
    }
    expect(missing).toEqual([])
  })

  it('subEntriesForSidebarPath 仅返回该父路径下允许在侧栏悬浮展示的子入口', () => {
    const notif = subEntriesForSidebarPath('/system/notifications')
    expect(notif.length).toBeGreaterThanOrEqual(5)
    expect(notif.every((item) => item.parentPath === '/system/notifications')).toBe(true)
    expect(notif.every((item) => item.showInSidebar !== false)).toBe(true)
    // 三级子 Tab（catalogTab）不在侧栏一级悬浮列表中重复展开
    expect(notif.some((item) => item.id === 'notifications-event-types')).toBe(false)
  })
})
