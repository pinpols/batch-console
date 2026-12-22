import { describe, expect, it, vi } from 'vitest'
import { isPlusAppendClick, usePlusAppendDrag } from './usePlusAppendDrag'

describe('usePlusAppendDrag', () => {
  it('拖拽距离超过 5px 不触发追加，阈值内点击时触发一次', () => {
    const append = vi.fn()
    const state = { editable: true }
    const { onPlusPointerDown, onPlusClick } = usePlusAppendDrag({
      editable: () => state.editable,
      append,
    })
    const down = { clientX: 100, clientY: 100 } as PointerEvent
    onPlusPointerDown(down)
    onPlusClick({ clientX: 105, clientY: 100 } as MouseEvent)
    expect(append).toHaveBeenCalledOnce()

    append.mockClear()
    onPlusPointerDown(down)
    onPlusClick({ clientX: 106, clientY: 100 } as MouseEvent)
    expect(append).not.toHaveBeenCalled()

    state.editable = false
    onPlusPointerDown(down)
    onPlusClick({ clientX: 100, clientY: 100 } as MouseEvent)
    expect(append).not.toHaveBeenCalled()
  })

  it('边界距离计算包含 5px', () => {
    expect(isPlusAppendClick({ clientX: 3, clientY: 4 }, { x: 0, y: 0 })).toBe(true)
    expect(isPlusAppendClick({ clientX: 3, clientY: 5 }, { x: 0, y: 0 })).toBe(false)
  })
})
