// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { resolveProTableBottomGap, resolveProTableFillHeight } from './proTableLayout'

describe('resolveProTableFillHeight', () => {
  it('按实际分页条高度扣除可用空间', () => {
    expect(
      resolveProTableFillHeight({
        top: 200,
        viewportBottom: 720,
        pagerHeight: 52,
        showPager: true,
        bottomGap: 24,
      }),
    ).toBe(444)
  })

  it('分页条尚未挂载时使用统一占位高度', () => {
    expect(
      resolveProTableFillHeight({
        top: 200,
        viewportBottom: 720,
        pagerHeight: 0,
        showPager: true,
        bottomGap: 16,
      }),
    ).toBe(460)
    expect(
      resolveProTableFillHeight({
        top: 200,
        viewportBottom: 720,
        pagerHeight: 0,
        showPager: false,
        bottomGap: 16,
      }),
    ).toBe(504)
  })

  it('极矮窗口不强行撑高，保留自然滚动兜底', () => {
    expect(
      resolveProTableFillHeight({
        top: 200,
        viewportBottom: 450,
        pagerHeight: 44,
        showPager: true,
        bottomGap: 24,
      }),
    ).toBeUndefined()
  })
})

describe('resolveProTableBottomGap', () => {
  it('按承载容器真实底部留白与分页负边距接缝计算，避免硬编码 24px 造成底部悬空', () => {
    const scrollWrap = document.createElement('div')
    const pageContainer = document.createElement('div')
    pageContainer.style.paddingBottom = '8px'
    const card = document.createElement('div')
    card.className = 'workspace-card'
    card.style.borderBottom = '1px solid transparent'
    const body = document.createElement('div')
    body.className = 'workspace-card__body'
    body.style.paddingBottom = '12px'
    const root = document.createElement('div')
    const pager = document.createElement('div')
    pager.style.marginTop = '-1px'

    root.appendChild(pager)
    body.appendChild(root)
    card.appendChild(body)
    pageContainer.appendChild(card)
    scrollWrap.appendChild(pageContainer)
    document.body.appendChild(scrollWrap)

    // 12 + 1 + 8 - 1 = 20px（而非硬编码 24px）
    expect(resolveProTableBottomGap(root, scrollWrap, pager)).toBe(20)
    scrollWrap.remove()
  })
})
