/**
 * ListPageQueryBar 响应式单行溢出计算工具（方案 A：溢出自动收进「更多筛选」Popover）。
 */

export interface QueryBarOverflowInput {
  /** 筛选表单可用内容宽度（已扣除左右内边距） */
  availableWidth: number
  /** 右侧操作组（搜索/重置/刷新/尾插槽）当前宽度 */
  actionsWidth: number
  /** 各筛选项（不含操作组）的自然宽度数组 */
  itemWidths: number[]
  /** 项间水平间距（column-gap） */
  gap: number
  /** 「更多筛选」触发按钮预留宽度（含自身间距） */
  moreButtonReserve?: number
  /** 低于该宽度走移动端纵向堆叠，不启用桌面溢出折叠 */
  minDesktopWidth?: number
}

/**
 * 计算单行可保留的筛选项数量；返回 `itemWidths.length` 表示无需折叠。
 * 保证桌面端在发生溢出时至少保留第 1 个主筛选项在主行中。
 */
export function computeQueryBarKeepCount(input: QueryBarOverflowInput): number {
  const {
    availableWidth,
    actionsWidth,
    itemWidths,
    gap,
    moreButtonReserve = 108,
    minDesktopWidth = 640,
  } = input

  const total = itemWidths.length
  if (total <= 1 || availableWidth <= minDesktopWidth) return total

  const fullWidth = itemWidths.reduce((sum, w) => sum + w, 0) + gap * total + actionsWidth
  if (fullWidth <= availableWidth + 2) return total

  const budget = Math.max(0, availableWidth - actionsWidth - moreButtonReserve)
  let used = 0
  let keep = 0
  for (let i = 0; i < total; i += 1) {
    const nextUsed = used + itemWidths[i] + (i > 0 ? gap : 0)
    if (i === 0 || nextUsed <= budget) {
      used = nextUsed
      keep = i + 1
    } else {
      break
    }
  }
  return Math.max(1, keep)
}

/** 统计已收进「更多筛选」容器中的有值筛选项个数（用于按钮角标提示）。 */
export function countActiveOverflowFilters(container: HTMLElement | null): number {
  if (!container) return 0
  let active = 0
  const items = container.querySelectorAll<HTMLElement>('.el-form-item')
  items.forEach((item) => {
    const textInputs = item.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
      'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), textarea',
    )
    let hasValue = false
    textInputs.forEach((input) => {
      if (input.value && input.value.trim().length > 0) hasValue = true
    })
    if (!hasValue) {
      const selectedTag = item.querySelector(
        '.el-select__selected-item:not(.is-placeholder):not(.el-select__input-wrapper)',
      )
      if (selectedTag && (selectedTag.textContent || '').trim().length > 0) {
        hasValue = true
      }
    }
    if (hasValue) active += 1
  })
  return active
}
