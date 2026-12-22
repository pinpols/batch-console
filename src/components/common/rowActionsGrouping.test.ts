import { describe, expect, it } from 'vitest'
import { estimateRowActionsColumnWidth, resolveRowActionGrouping } from './rowActions'

describe('rowActions', () => {
  const actions = [
    { key: 'detail', label: '查看详情', primary: true },
    { key: 'audit', label: '审计' },
    { key: 'redispatch', label: '重新分发' },
    { key: 'archive', label: '归档', danger: true },
  ]

  it('超过 3 个操作时直显 2 项并折叠其余，紧凑态按 3 枚控件计算', () => {
    const grouping = resolveRowActionGrouping(actions)
    expect(grouping.inline.map((item) => item.key)).toEqual(['detail', 'audit'])
    expect(grouping.more.map((item) => item.key)).toEqual(['redispatch', 'archive'])
    expect(grouping.controlCount).toBe(3)
    expect(grouping.compact).toBe(true)
  })

  it('3 个及以下或折叠后仅剩 1 项时全部平铺', () => {
    expect(resolveRowActionGrouping(actions.slice(0, 3)).more).toEqual([])
    expect(resolveRowActionGrouping([...actions.slice(0, 3), actions[3]], 3).more).toEqual([])
  })

  it('列宽估算复用分组结果并随语言、图标与更多入口增长', () => {
    const zh = estimateRowActionsColumnWidth(actions, { moreLabel: '更多' })
    const en = estimateRowActionsColumnWidth(
      actions.map((item) => ({ ...item, label: `${item.label}-extended` })),
      { moreLabel: 'More' },
    )
    const withoutIcons = estimateRowActionsColumnWidth(actions, {
      moreLabel: '更多',
      hasIcon: () => false,
    })
    expect(zh).toBeGreaterThan(0)
    expect(en).toBeGreaterThan(zh)
    expect(zh).toBeGreaterThan(withoutIcons)
  })
})
