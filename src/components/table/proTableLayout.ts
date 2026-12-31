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

/**
 * 实测表格容器至外层滚动视口底部的真实内边距、边框与外边距之和，并补偿分页条负上边距接缝，
 * 避免硬编码 bottomGap 与 .workspace-card__body / .workspace-card__panel 实际留白不一致导致分页条下方悬空。
 */
export function resolveProTableBottomGap(
  rootEl: HTMLElement | null | undefined,
  scrollWrap: HTMLElement | null | undefined,
  pagerEl: HTMLElement | null | undefined,
): number {
  const fallback = rootEl?.closest('.el-tabs__content, .workspace-card') ? 24 : 16
  if (!rootEl || typeof getComputedStyle !== 'function') return fallback
  const stopAt = scrollWrap ?? document.body
  let chrome = 0
  let cur: HTMLElement | null = rootEl.parentElement
  while (cur && cur !== stopAt && cur !== document.documentElement) {
    const style = getComputedStyle(cur)
    const padB = Number.parseFloat(style.paddingBottom || '0')
    const borderB = Number.parseFloat(style.borderBottomWidth || '0')
    const marginB = Number.parseFloat(style.marginBottom || '0')
    if (Number.isFinite(padB) && padB > 0) chrome += padB
    if (Number.isFinite(borderB) && borderB > 0) chrome += borderB
    if (Number.isFinite(marginB) && marginB > 0) chrome += marginB
    cur = cur.parentElement
  }
  if (pagerEl) {
    const pagerMarginTop = Number.parseFloat(getComputedStyle(pagerEl).marginTop || '0')
    if (Number.isFinite(pagerMarginTop) && pagerMarginTop < 0) {
      chrome += pagerMarginTop
    }
  }
  if (chrome <= 0) return fallback
  return Math.max(8, Math.ceil(chrome))
}
