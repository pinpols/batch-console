import { describe, expect, it, vi } from 'vitest'
import { useAiMobileDeck } from './useAiMobileDeck'

function touchEvent(x: number, y: number, kind: 'start' | 'move' | 'end' = 'start') {
  const touch = { clientX: x, clientY: y }
  const event = {
    touches: kind === 'end' ? [] : [touch],
    changedTouches: [touch],
    preventDefault: vi.fn(),
  }
  return event as unknown as TouchEvent
}

function makeDeck(count = vi.fn(() => 3)) {
  const onActivate = vi.fn()
  const deck = useAiMobileDeck({ count, onActivate })
  return { deck, onActivate, count }
}

describe('useAiMobileDeck', () => {
  it('空卡组稳定返回第 0 层且不触发切换', () => {
    const { deck } = makeDeck(vi.fn(() => 0))
    expect(deck.layer(0)).toBe(0)
    deck.onCardClick(1, 'prompt')
    expect(deck.index.value).toBe(0)
  })

  it('按当前索引循环计算卡组层叠位置', () => {
    const { deck } = makeDeck()
    expect(deck.layer(0)).toBe(0)
    expect(deck.layer(1)).toBe(1)
    expect(deck.layer(2)).toBe(2)
    deck.index.value = 1
    expect(deck.layer(0)).toBe(2)
    expect(deck.layer(1)).toBe(0)
  })

  it('拖拽期间按层生成位移与透明度，结束后恢复', () => {
    const { deck } = makeDeck()
    expect(deck.cardStyle(0)).toBeUndefined()
    deck.onTouchStart(touchEvent(100, 100))
    deck.onTouchMove(touchEvent(140, 160))
    const first = deck.cardStyle(0)
    const second = deck.cardStyle(1)
    const third = deck.cardStyle(2)
    expect(first?.transform).toContain('translate3d')
    expect(second?.transform).toContain('scale')
    expect(third?.transform).toContain('scale')
    deck.onTouchCancel()
    expect(deck.dragging.value).toBe(false)
    expect(deck.cardStyle(0)).toBeUndefined()
  })

  it('上滑切换到下一张，下滑回到上一张', () => {
    const { deck } = makeDeck()
    deck.onTouchStart(touchEvent(100, 100))
    deck.onTouchEnd(touchEvent(100, 40, 'end'))
    expect(deck.index.value).toBe(1)
    deck.onTouchStart(touchEvent(100, 100))
    deck.onTouchEnd(touchEvent(100, 170, 'end'))
    expect(deck.index.value).toBe(0)
  })

  it('横向滑动同样切换，且未超过阈值时保持当前索引', () => {
    const { deck } = makeDeck()
    deck.onTouchStart(touchEvent(100, 100))
    deck.onTouchEnd(touchEvent(160, 100, 'end'))
    expect(deck.index.value).toBe(2)
    deck.onTouchStart(touchEvent(100, 100))
    deck.onTouchEnd(touchEvent(110, 104, 'end'))
    expect(deck.index.value).toBe(2)
  })

  it('手指拖动超过 6px 后标记为滑动并阻止默认滚动', () => {
    const { deck } = makeDeck()
    const move = touchEvent(130, 100, 'move')
    deck.onTouchStart(touchEvent(100, 100))
    deck.onTouchMove(move)
    expect(move.preventDefault).toHaveBeenCalled()
    expect(deck.dragOffset.value.x).toBeGreaterThan(0)
  })

  it('点击当前卡触发激活，点击其他层只旋转索引；滑动后的点击被吞掉', () => {
    const { deck, onActivate } = makeDeck()
    deck.onCardClick(0, 'run now')
    expect(onActivate).toHaveBeenCalledWith('run now')
    deck.onCardClick(2, 'other')
    expect(deck.index.value).toBe(2)
    deck.onTouchStart(touchEvent(100, 100))
    deck.onTouchMove(touchEvent(100, 50))
    deck.onTouchEnd(touchEvent(100, 40, 'end'))
    deck.onCardClick(0, 'ignored')
    expect(onActivate).toHaveBeenCalledTimes(1)
  })
})
