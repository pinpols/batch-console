import type { ConsoleJobInstanceResponse } from '@/types/console-api'
import { safeParseJson } from '@/utils/safeJson'

/**
 * 返回权威分区进度统计（优先读取后端 DTO 投影字段 completedPartitions / totalPartitions）。
 * 严禁将 successPartitions + failedPartitions 误拼为总分区数。
 */
export function jobPartitionSummary(
  row: ConsoleJobInstanceResponse,
): { completed: number; total: number } | null {
  if (
    typeof row.totalPartitions === 'number' &&
    row.totalPartitions > 0 &&
    typeof row.completedPartitions === 'number' &&
    row.completedPartitions >= 0
  ) {
    return {
      completed: Math.min(row.completedPartitions, row.totalPartitions),
      total: row.totalPartitions,
    }
  }
  const raw = row.resultSummary?.trim()
  if (!raw || !raw.startsWith('{')) return null
  const parsed = safeParseJson(raw)
  if (!parsed || typeof parsed !== 'object') return null
  const obj = parsed as Record<string, unknown>
  const done = obj.completedPartitions
  const totalParts = obj.totalPartitions
  if (typeof done === 'number' && typeof totalParts === 'number' && totalParts > 0) {
    return { completed: Math.max(0, Math.min(done, totalParts)), total: totalParts }
  }
  return null
}

/**
 * 优先按后端权威分区数计算运行进度百分比，其次兼容 resultSummary.progressPercent；
 * 仅当已完成分区数达到总数时显示 100%，未完成前向下取整并上限 99%，避免 999/1000 误报 100%。
 * 无总分区数时返回 null，卡片展示不确定态进度条 + 真实已耗时。
 */
export function jobProgressPercent(row: ConsoleJobInstanceResponse): number | null {
  const partitions = jobPartitionSummary(row)
  if (partitions) {
    if (partitions.completed >= partitions.total) return 100
    if (partitions.completed <= 0) return 0
    const floored = Math.floor((partitions.completed / partitions.total) * 100)
    return Math.max(0, Math.min(99, floored))
  }
  const raw = row.resultSummary?.trim()
  if (!raw || !raw.startsWith('{')) return null
  const parsed = safeParseJson(raw)
  if (!parsed || typeof parsed !== 'object') return null
  const obj = parsed as Record<string, unknown>
  const progress = obj.progressPercent
  if (typeof progress === 'number' && Number.isFinite(progress)) {
    const rounded = Math.round(progress)
    const capped = Math.min(100, rounded)
    return Math.max(0, capped)
  }
  return null
}

export function jobElapsedText(row: ConsoleJobInstanceResponse): string {
  if (!row.startedAt) return ''
  const startMs = new Date(row.startedAt).getTime()
  if (!Number.isFinite(startMs)) return ''
  const endMs = row.finishedAt ? new Date(row.finishedAt).getTime() : Date.now()
  if (!Number.isFinite(endMs) || endMs < startMs) return ''
  const totalSeconds = Math.floor((endMs - startMs) / 1000)
  if (totalSeconds < 60) return `${totalSeconds}s`
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  if (minutes < 60) return `${minutes}m ${seconds}s`
  const hours = Math.floor(minutes / 60)
  if (hours >= 24) {
    const days = Math.floor(hours / 24)
    const remHours = hours % 24
    return remHours ? `${days}d ${remHours}h` : `${days}d`
  }
  return `${hours}h ${minutes % 60}m`
}
