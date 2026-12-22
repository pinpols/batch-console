import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { CSSProperties, Ref } from 'vue'

export interface FitDashboardScaleOptions {
  /** 看板设计基准宽度 */
  baseWidth: number
  /** 看板设计基准高度（按语言可不同） */
  baseHeight: number
  /** 局部缩放系数下限 */
  minScale?: number
  /** 缩放后辅助文字最小可读字号 */
  minReadableFontPx?: number
  /** 基准最小文字字号，用于换算缩放下限 */
  baseMinFontPx?: number
  /** 可交互控件最小命中区 */
  minHitPx?: number
  /** 基准最小控件命中区，用于换算缩放下限 */
  baseMinHitPx?: number
}

export interface FitDashboardScaleResult {
  scale: number
  fallback: boolean
}

/**
 * 计算看板局部缩放：取 1、可用宽高比中的最小值；低于可读性/命中区/最小缩放下限时
 * 关闭局部缩放（scale=1，fallback=true），由外层容器自然滚动保证内容可达。
 */
export function resolveFitDashboardScale(
  width: number,
  height: number,
  options: FitDashboardScaleOptions,
): FitDashboardScaleResult {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { scale: 1, fallback: false }
  }
  const minScale = options.minScale ?? 0.85
  const minReadableFontPx = options.minReadableFontPx ?? 11
  const baseMinFontPx = options.baseMinFontPx ?? 12
  const minHitPx = options.minHitPx ?? 24
  const baseMinHitPx = options.baseMinHitPx ?? 30
  const effectiveMin = Math.max(
    minScale,
    baseMinFontPx > 0 ? minReadableFontPx / baseMinFontPx : minScale,
    baseMinHitPx > 0 ? minHitPx / baseMinHitPx : minScale,
  )
  const raw = Math.min(1, width / options.baseWidth, height / options.baseHeight)
  if (raw < effectiveMin - 0.001) {
    return { scale: 1, fallback: true }
  }
  return { scale: Math.max(0.01, raw), fallback: false }
}

/**
 * 看板局部缩放组合函数：只负责测量容器与计算缩放/回退边界，
 * 视觉样式由公共 `.fit-dashboard` 层提供。
 */
export function useFitDashboardScale(
  viewportRef: Ref<HTMLElement | null>,
  getOptions: () => FitDashboardScaleOptions,
) {
  const scale = ref(1)
  const fallback = ref(false)
  let observer: ResizeObserver | undefined
  let frame: number | undefined

  function measure() {
    const el = viewportRef.value
    if (!el) return
    const next = resolveFitDashboardScale(el.clientWidth, el.clientHeight, getOptions())
    scale.value = next.scale
    fallback.value = next.fallback
  }

  function scheduleMeasure() {
    if (frame !== undefined) return
    frame = requestAnimationFrame(() => {
      frame = undefined
      measure()
    })
  }

  onMounted(() => {
    measure()
    if (typeof ResizeObserver !== 'undefined' && viewportRef.value) {
      observer = new ResizeObserver(scheduleMeasure)
      observer.observe(viewportRef.value)
    }
    window.addEventListener('resize', scheduleMeasure)
  })

  watch(getOptions, scheduleMeasure, { deep: true })

  onBeforeUnmount(() => {
    observer?.disconnect()
    if (frame !== undefined) cancelAnimationFrame(frame)
    window.removeEventListener('resize', scheduleMeasure)
  })

  const style = computed<CSSProperties>(() => ({
    '--fit-dashboard-scale': String(scale.value),
  }))

  return { scale, fallback, style }
}
