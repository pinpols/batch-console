import { describe, expect, it } from 'vitest'
import { resolveProTableFillHeight } from './proTableLayout'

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
