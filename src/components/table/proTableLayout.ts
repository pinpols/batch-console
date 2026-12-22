/**
 * ProTable 自适应高度计算：页码分页与游标分页共用同一套占位口径。
 */

export const PRO_TABLE_DEFAULT_PAGER_HEIGHT = 44
export const PRO_TABLE_MIN_FILL_HEIGHT = 200

export interface ProTableFillHeightInput {
  /** 表格/骨架顶边（含滚动偏移补偿） */
  top: number
  /** 可用视口底边 */
  viewportBottom: number
  /** 实测分页条高度；未挂载时传 0 */
  pagerHeight: number
  showPager: boolean
  /** 表格下方间距（工作卡/页签内 24px，其他 16px） */
  bottomGap: number
  minHeight?: number
}

export function resolveProTableFillHeight(input: ProTableFillHeightInput): number | undefined {
  const pagerHeight =
    input.pagerHeight > 0
      ? Math.ceil(input.pagerHeight)
      : input.showPager
        ? PRO_TABLE_DEFAULT_PAGER_HEIGHT
        : 0
  const available = Math.floor(input.viewportBottom - input.top - pagerHeight - input.bottomGap)
  const minHeight = input.minHeight ?? PRO_TABLE_MIN_FILL_HEIGHT
  return available > minHeight ? available : undefined
}
