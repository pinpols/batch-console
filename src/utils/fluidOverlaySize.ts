/**
 * 将抽屉/弹窗传入的语义档位（sm/md/lg/xl）或固定像素尺寸（如 720px、800px、min(1080px, 92vw)）
 * 统一转为视口流体宽度，使 13" 笔电、半屏分栏与超宽屏场景下浮层按比例平滑收敛，同时保证不超出安全可视宽度。
 */
const SEMANTIC_DRAWER_SIZES: Record<string, string> = {
  sm: 'var(--drawer-w-sm)',
  md: 'var(--drawer-w-md)',
  lg: 'var(--drawer-w-lg)',
  xl: 'var(--drawer-w-xl)',
}
const PIXEL_SIZE_PATTERN = /^(\d+(?:\.\d+)?)px$/i
const MIN_LENGTH_SIZE_PATTERN = /^min\(\s*(\d+(?:\.\d+)?)(px|rem)\s*,\s*([^)]+)\)$/i

function buildFluidClamp(maxPx: number): string {
  const safeMax = Math.round(maxPx)
  const minPx = Math.round(Math.max(300, Math.min(safeMax * 0.65, 560)))
  const preferredVw = Number(Math.min(82, Math.max(32, safeMax / 14.4)).toFixed(1))
  return `clamp(${minPx}px, ${preferredVw}vw, ${safeMax}px)`
}

export function resolveFluidDrawerSize(size: string | number): string {
  if (typeof size === 'number' && Number.isFinite(size) && size > 0) {
    return `min(${buildFluidClamp(size)}, calc(100vw - 2 * var(--drawer-inset)))`
  }

  const trimmed = String(size).trim()
  const semanticSize = SEMANTIC_DRAWER_SIZES[trimmed]
  if (semanticSize) {
    return semanticSize
  }
  const pxMatch = PIXEL_SIZE_PATTERN.exec(trimmed)
  if (pxMatch) {
    const px = Number(pxMatch[1])
    if (Number.isFinite(px) && px > 0) {
      return `min(${buildFluidClamp(px)}, calc(100vw - 2 * var(--drawer-inset)))`
    }
  }

  const minMatch = MIN_LENGTH_SIZE_PATTERN.exec(trimmed)
  if (minMatch) {
    const value = Number(minMatch[1])
    const unit = minMatch[2].toLowerCase()
    const px = unit === 'rem' ? value * 16 : value
    const fallbackBound = minMatch[3].trim()
    if (Number.isFinite(px) && px > 0 && fallbackBound) {
      return `min(${buildFluidClamp(px)}, ${fallbackBound})`
    }
  }

  return trimmed
}
