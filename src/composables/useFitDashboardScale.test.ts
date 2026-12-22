import { describe, expect, it } from 'vitest'
import { resolveFitDashboardScale } from './useFitDashboardScale'

const base = {
  baseWidth: 1160,
  baseHeight: 760,
  minScale: 0.85,
  minReadableFontPx: 11,
  baseMinFontPx: 12,
}

describe('resolveFitDashboardScale', () => {
  it('按可用宽高比取最小缩放系数', () => {
    expect(resolveFitDashboardScale(1400, 1000, base)).toEqual({ scale: 1, fallback: false })
    expect(resolveFitDashboardScale(1160, 700, base)).toEqual({
      scale: 700 / 760,
      fallback: false,
    })
  })

  it('低于可读性/命中区下限时关闭局部缩放并回退自然滚动', () => {
    expect(resolveFitDashboardScale(768, 768, base)).toEqual({ scale: 1, fallback: true })
    expect(resolveFitDashboardScale(1100, 650, base)).toEqual({ scale: 1, fallback: true })
  })

  it('容器尺寸尚未测量时保持原比例', () => {
    expect(resolveFitDashboardScale(0, 0, base)).toEqual({ scale: 1, fallback: false })
  })
})
