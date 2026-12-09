import { describe, expect, it } from 'vitest'
import { resolveFluidDrawerSize } from './fluidOverlaySize'

describe('resolveFluidDrawerSize', () => {
  it('将固定像素字符串与数字转为随视口收缩的流体宽度并限制在安全边界内', () => {
    expect(resolveFluidDrawerSize('720px')).toBe(
      'min(clamp(468px, 50vw, 720px), calc(100vw - 2 * var(--drawer-inset)))',
    )
    expect(resolveFluidDrawerSize(640)).toBe(
      'min(clamp(416px, 44.4vw, 640px), calc(100vw - 2 * var(--drawer-inset)))',
    )
  })

  it('将 min(Npx/Nrem, Mvw) 形式升级为带流体收缩的 min(clamp(...), Mvw)', () => {
    expect(resolveFluidDrawerSize('min(1080px, 92vw)')).toBe(
      'min(clamp(560px, 75vw, 1080px), 92vw)',
    )
    expect(resolveFluidDrawerSize('min(40rem, 92vw)')).toBe(
      'min(clamp(416px, 44.4vw, 640px), 92vw)',
    )
  })

  it('保留已经是 CSS 变量、clamp 或百分比的尺寸表达式', () => {
    expect(resolveFluidDrawerSize('var(--drawer-w-md)')).toBe('var(--drawer-w-md)')
    expect(resolveFluidDrawerSize('80%')).toBe('80%')
    expect(resolveFluidDrawerSize('clamp(400px, 50vw, 700px)')).toBe('clamp(400px, 50vw, 700px)')
  })
})
