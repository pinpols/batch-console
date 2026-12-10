import type { ConsoleConfigReleaseResponse } from '@/types/console-api'

export interface ConfigReleaseStackGroup {
  /** 同配置分组唯一标识（优先 configKey，空时回退主记录 id） */
  key: string
  /** 顶部展示的最新版本 */
  primary: ConsoleConfigReleaseResponse
  /** 该配置下所有版本（按原始时间线顺序，最新在前） */
  versions: ConsoleConfigReleaseResponse[]
  /** 除顶部外折叠在卡叠中的历史版本 */
  history: ConsoleConfigReleaseResponse[]
  /** 是否存在多版本可叠放展开 */
  hasStack: boolean
}

/**
 * 将同页配置发布记录按 configKey 归并成版本叠卡组，保留首次出现的时间线顺序。
 */
export function groupReleaseStacks(
  rows: readonly ConsoleConfigReleaseResponse[],
): ConfigReleaseStackGroup[] {
  const map = new Map<string, ConsoleConfigReleaseResponse[]>()
  const order: string[] = []
  for (const row of rows) {
    const key = row.configKey?.trim() || String(row.id)
    const bucket = map.get(key)
    if (bucket) {
      bucket.push(row)
    } else {
      map.set(key, [row])
      order.push(key)
    }
  }
  return order.map((key) => {
    const versions = map.get(key) ?? []
    const [primary, ...history] = versions
    return {
      key,
      primary,
      versions,
      history,
      hasStack: history.length > 0,
    }
  })
}
