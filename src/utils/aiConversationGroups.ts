import type { AiConversation } from '@/api/ai'
import { displayDayBoundaries } from '@/utils/datetime'

export type AiConversationGroupKey = 'today' | 'yesterday' | 'last7Days' | 'older'

export interface AiConversationGroup {
  key: AiConversationGroupKey
  labelKey:
    'aiChat.groupToday' | 'aiChat.groupYesterday' | 'aiChat.groupLast7Days' | 'aiChat.groupOlder'
  items: AiConversation[]
}

const GROUP_META: ReadonlyArray<{
  key: AiConversationGroupKey
  labelKey: AiConversationGroup['labelKey']
}> = [
  { key: 'today', labelKey: 'aiChat.groupToday' },
  { key: 'yesterday', labelKey: 'aiChat.groupYesterday' },
  { key: 'last7Days', labelKey: 'aiChat.groupLast7Days' },
  { key: 'older', labelKey: 'aiChat.groupOlder' },
]

function classifyConversation(
  item: AiConversation,
  now: Date,
  timezone?: string,
): AiConversationGroupKey {
  const raw = item.updatedAt || item.createdAt
  const parsed = raw ? Date.parse(raw) : Number.NaN
  if (Number.isNaN(parsed)) return 'older'
  const { startOfToday } = displayDayBoundaries(now, timezone)
  const dayMs = 24 * 60 * 60 * 1000
  if (parsed >= startOfToday) return 'today'
  if (parsed >= startOfToday - dayMs) return 'yesterday'
  if (parsed >= startOfToday - 7 * dayMs) return 'last7Days'
  return 'older'
}

/** 按展示时区日期将历史会话分组为「今天 / 昨天 / 近 7 天 / 更早」，保持每组原有排序。 */
export function groupAiConversations(
  conversations: readonly AiConversation[],
  now: Date = new Date(),
  timezone?: string,
): AiConversationGroup[] {
  if (!conversations.length) return []
  const buckets: Record<AiConversationGroupKey, AiConversation[]> = {
    today: [],
    yesterday: [],
    last7Days: [],
    older: [],
  }
  for (const item of conversations) {
    buckets[classifyConversation(item, now, timezone)].push(item)
  }
  return GROUP_META.filter((meta) => buckets[meta.key].length > 0).map((meta) => ({
    key: meta.key,
    labelKey: meta.labelKey,
    items: buckets[meta.key],
  }))
}
