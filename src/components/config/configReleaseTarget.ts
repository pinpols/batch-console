import { readQueryText } from '@/utils/queryValue'

export interface ParsedConfigReleaseTarget {
  rawText: string
  hasTarget: boolean
  targetId: number | null
}

/**
 * 解析配置发布深链中的 `?id=...` 参数：
 * 只要 URL 显式指定了非空 `id`，即使值非法（非数字 / 负数 / 越界），也标记 `hasTarget=true`，
 * 禁止页面静默回退到首行记录，避免审计和回滚面板误指向其他发布。
 */
export function parseConfigReleaseTargetId(raw: unknown): ParsedConfigReleaseTarget {
  const rawText = readQueryText(raw)
  if (!rawText) {
    return { rawText: '', hasTarget: false, targetId: null }
  }
  if (!/^\d+$/.test(rawText)) {
    return { rawText, hasTarget: true, targetId: null }
  }
  const parsed = Number(rawText)
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return { rawText, hasTarget: true, targetId: null }
  }
  return { rawText, hasTarget: true, targetId: parsed }
}

/** 计算指定发布 ID 在当前筛选列表中的所在页码（1-based）。 */
export function locateConfigReleasePage(
  list: ReadonlyArray<{ id: number }>,
  targetId: number,
  pageSize: number,
): { found: boolean; page: number } {
  const idx = list.findIndex((row) => row.id === targetId)
  if (idx < 0) return { found: false, page: 1 }
  return { found: true, page: Math.floor(idx / Math.max(1, pageSize)) + 1 }
}
