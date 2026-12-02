// 兼容只记录暂存行数的 COMPUTE 摘要。
const COUNT_KEY_FALLBACK = ['stagedCount'] as const

/** 历史步骤仅使用对应阶段的产出，避免重复显示上下游累计值。 */
const STAGE_COUNT_KEYS: Record<string, readonly string[]> = {
  PARSE: ['parsedCount'],
  VALIDATE: ['validatedCount', 'processedCount'],
  LOAD: ['loadedCount'],
  GENERATE: ['recordCount'],
  COMPUTE: ['processedCount', ...COUNT_KEY_FALLBACK],
  COMMIT: ['publishedCount'],
}

export function processedCountFromSummary(
  stageCode: string | null | undefined,
  outputSummary: string | Record<string, unknown> | null | undefined,
): number | null {
  const keys = STAGE_COUNT_KEYS[stageCode ?? '']
  if (!keys || !outputSummary) return null
  try {
    const summary = typeof outputSummary === 'string' ? JSON.parse(outputSummary) : outputSummary
    if (!summary || typeof summary !== 'object') return null
    for (const key of keys) {
      const value: unknown = summary[key]
      if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return value
    }
  } catch {
    return null
  }
  return null
}
