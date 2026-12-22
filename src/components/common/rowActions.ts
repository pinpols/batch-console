/**
 * RowActions 分组与列宽估算的共享纯函数。
 *
 * 真实渲染与列宽预算共用同一分组结果，避免按行测量或估算口径漂移导致操作列忽宽忽窄。
 */

export const ROW_ACTION_FLAT_MAX = 3

export interface RowActionGroupItem {
  key: string
  label?: string
  primary?: boolean
  danger?: boolean
  disabled?: boolean
}

export interface RowActionGrouping<T extends RowActionGroupItem> {
  /** 平铺直显的操作 */
  inline: T[]
  /** 折叠进「更多」的操作 */
  more: T[]
  /** 包含「更多」按钮在内的可见控件数量 */
  controlCount: number
  /** 3 枚及以上控件时使用紧凑尺寸 */
  compact: boolean
}

/**
 * 计算行操作分组：
 * - 总数 <= 3 全部平铺；
 * - 总数 > 3 时按 inlineLimit 直显常用操作，其余折叠；
 * - 折叠后仅剩 1 项时直接平铺，避免单一项「更多」菜单。
 */
export function resolveRowActionGrouping<T extends RowActionGroupItem>(
  actions: T[],
  inlineLimit = 2,
): RowActionGrouping<T> {
  const visible = actions.filter(Boolean)
  let inline = visible

  if (visible.length > ROW_ACTION_FLAT_MAX) {
    const limit = Math.max(1, inlineLimit)
    if (visible.length > limit + 1) {
      const explicit = visible.filter((action) => action.primary)
      const picked = explicit.length ? [...explicit] : []
      if (!picked.length) {
        const first = visible.find((action) => !action.danger && !action.disabled)
        if (first) picked.push(first)
      }
      for (const action of visible) {
        if (picked.length >= limit) break
        if (picked.some((item) => item.key === action.key)) continue
        if (action.danger || action.disabled) continue
        picked.push(action)
      }
      const nextInline = picked.slice(0, limit)
      inline = visible.length - nextInline.length <= 1 ? visible : nextInline
    }
  }

  const inlineKeys = new Set(inline.map((action) => action.key))
  const more = visible.filter((action) => !inlineKeys.has(action.key))
  const controlCount = inline.length + (more.length ? 1 : 0)
  return { inline, more, controlCount, compact: controlCount >= 3 }
}

export interface RowActionsWidthOptions<T extends RowActionGroupItem> {
  /** 折叠时最多直显几个操作，需与 RowActions.inlineLimit 一致 */
  inlineLimit?: number
  /** 是否为操作解析图标；默认所有操作都按带图标估算 */
  hasIcon?: (action: T) => boolean
  /** 「更多」按钮文案，默认按中文两字宽度估算 */
  moreLabel?: string
  /** 单元格左右留白总和，默认 24px */
  cellPaddingX?: number
  /** 字号，默认 12px */
  fontSize?: number
  /** 图标宽度，默认 13px */
  iconWidth?: number
}

function estimateTextWidth(text: string, fontSize: number): number {
  let units = 0
  for (const char of text) {
    // 中日韩与全角字符按 1em 估算，其余按约 0.58em 估算
    units += /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(char) ? 1 : 0.58
  }
  return Math.ceil(units * fontSize)
}

/**
 * 估算操作列所需固定宽度：基于同一分组结果，取直显按钮与「更多」入口的最大占用。
 * 调用方应按当前语言、密度、权限组合计算一次并缓存，避免逐行测量。
 */
export function estimateRowActionsColumnWidthForLabels(
  labels: string[],
  options: RowActionsWidthOptions<RowActionGroupItem> & { minWidth?: number } = {},
): number {
  const { minWidth = 0, ...widthOptions } = options
  const estimated = estimateRowActionsColumnWidth(
    labels.map((label, index) => ({ key: `action-${index}`, label })),
    widthOptions,
  )
  return Math.max(minWidth, estimated)
}

export function estimateRowActionsColumnWidth<T extends RowActionGroupItem>(
  actions: T[],
  options: RowActionsWidthOptions<T> = {},
): number {
  const {
    inlineLimit = 2,
    hasIcon = () => true,
    moreLabel = '更多',
    cellPaddingX = 24,
    fontSize = 12,
    iconWidth = 13,
  } = options
  const grouping = resolveRowActionGrouping(actions, inlineLimit)
  const compact = grouping.compact
  const buttonPaddingX = compact ? 6 : 9
  const gap = compact ? 3 : 4
  const iconGap = compact ? 2 : 3

  const buttonWidth = (label: string, withIcon: boolean) => {
    const iconPart = withIcon ? iconWidth + iconGap : 0
    return buttonPaddingX * 2 + iconPart + estimateTextWidth(label, fontSize) + 2
  }

  let total = 0
  for (const action of grouping.inline) {
    total += buttonWidth(action.label ?? '', hasIcon(action))
  }
  if (grouping.more.length) {
    total += buttonWidth(moreLabel, false) + 12
  }
  total += gap * Math.max(0, grouping.controlCount - 1)
  return Math.ceil(total + cellPaddingX)
}
