import { computed, ref, type Ref } from 'vue'

export type WalletDisplayGroup<T> =
  { type: 'single'; key: string; row: T } | { type: 'wallet'; key: string; rows: T[] }

/**
 * 方案 A（Apple Wallet 露顶檐抽文件）：
 * 连续 >= 2 张非异常、非警告、非运行中的"安静卡片"自动合并为物理叠放组；
 * 单张或异常 / 警告 / 运行中的卡片保持原样展开。
 */
export function useWalletStack<T, K extends string | number = number>(options: {
  rows: Ref<T[]>
  getId: (row: T) => K
  isQuiet: (row: T) => boolean
}) {
  const expandedId = ref<K | null>(null) as Ref<K | null>

  const groups = computed<WalletDisplayGroup<T>[]>(() => {
    const result: WalletDisplayGroup<T>[] = []
    let buffer: T[] = []
    const flush = () => {
      if (buffer.length >= 2) {
        result.push({
          type: 'wallet',
          key: `wallet-${String(options.getId(buffer[0]))}`,
          rows: buffer,
        })
      } else if (buffer.length === 1) {
        result.push({
          type: 'single',
          key: `single-${String(options.getId(buffer[0]))}`,
          row: buffer[0],
        })
      }
      buffer = []
    }
    for (const row of options.rows.value) {
      if (options.isQuiet(row)) {
        buffer.push(row)
      } else {
        flush()
        result.push({
          type: 'single',
          key: `single-${String(options.getId(row))}`,
          row,
        })
      }
    }
    flush()
    return result
  })

  function isExpanded(id: K): boolean {
    return expandedId.value === id
  }

  function toggle(id: K) {
    expandedId.value = expandedId.value === id ? null : id
  }

  function collapseAll() {
    expandedId.value = null
  }

  return { groups, expandedId, isExpanded, toggle, collapseAll }
}
