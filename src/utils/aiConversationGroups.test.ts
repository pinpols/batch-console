import { describe, expect, it } from 'vitest'
import type { AiConversation } from '@/api/ai'
import { groupAiConversations } from './aiConversationGroups'

function makeConversation(id: string, updatedAt: string): AiConversation {
  return {
    id,
    title: `会话 ${id}`,
    contextVersion: 'v1',
    createdAt: updatedAt,
    updatedAt,
    expiresAt: '2027-01-01T00:00:00Z',
  }
}

describe('groupAiConversations', () => {
  it('按本地日期将会话归类为今天、昨天、近 7 天与更早并省略空分组', () => {
    const now = new Date(2026, 11, 11, 16, 0, 0)
    const todayIso = new Date(2026, 11, 11, 9, 30, 0).toISOString()
    const yesterdayIso = new Date(2026, 11, 10, 21, 0, 0).toISOString()
    const lastWeekIso = new Date(2026, 11, 7, 12, 0, 0).toISOString()
    const olderIso = new Date(2026, 10, 20, 8, 0, 0).toISOString()

    const groups = groupAiConversations(
      [
        makeConversation('c1', todayIso),
        makeConversation('c2', yesterdayIso),
        makeConversation('c3', lastWeekIso),
        makeConversation('c4', olderIso),
      ],
      now,
    )

    expect(groups.map((g) => g.key)).toEqual(['today', 'yesterday', 'last7Days', 'older'])
    expect(groups[0].items.map((item) => item.id)).toEqual(['c1'])
    expect(groups[1].items.map((item) => item.id)).toEqual(['c2'])
    expect(groups[2].items.map((item) => item.id)).toEqual(['c3'])
    expect(groups[3].items.map((item) => item.id)).toEqual(['c4'])
  })

  it('空列表返回空数组，非法时间安全归入更早分组', () => {
    expect(groupAiConversations([])).toEqual([])
    const groups = groupAiConversations([makeConversation('bad', 'not-a-date')])
    expect(groups).toHaveLength(1)
    expect(groups[0].key).toBe('older')
  })
})
