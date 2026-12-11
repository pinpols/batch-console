import { ref, type Ref } from 'vue'
import { AlertTriangle, Clock, Inbox, Sparkles } from '@lucide/vue'
import type { StarterIconKind } from '@/utils/aiStarterStrategy'

interface MobileDeckDragOffset {
  x: number
  y: number
}

interface UseAiMobileDeckOptions {
  count: () => number
  onActivate: (prompt: string) => void
}

export interface AiMobileDeck {
  index: Ref<number>
  dragging: Ref<boolean>
  dragOffset: Ref<MobileDeckDragOffset>
  layer: (idx: number) => number
  cardStyle: (idx: number) => Record<string, string> | undefined
  onTouchStart: (event: TouchEvent) => void
  onTouchMove: (event: TouchEvent) => void
  onTouchEnd: (event: TouchEvent) => void
  onTouchCancel: () => void
  onCardClick: (layerIdx: number, prompt: string) => void
}

const MAX_OFFSET = 72
const SWIPE_THRESHOLD = 28

/** 移动端速问卡组的循环层叠、拖拽位移与滑动切换。 */
export function useAiMobileDeck(options: UseAiMobileDeckOptions): AiMobileDeck {
  const index = ref(0)
  const dragging = ref(false)
  const dragOffset = ref<MobileDeckDragOffset>({ x: 0, y: 0 })
  let startX = 0
  let startY = 0
  let swiped = false

  function layer(idx: number): number {
    const len = options.count()
    if (!len) return 0
    return (idx - index.value + len) % len
  }

  function cardStyle(idx: number) {
    if (!dragging.value) return undefined
    const layerIdx = layer(idx)
    const { x, y } = dragOffset.value
    const progress = Math.min(1, Math.hypot(x, y) / 76)
    if (layerIdx === 0) {
      const tilt = x * 0.04
      return {
        transform: `translate3d(${x}px, ${y}px, 0) scale(${1 - progress * 0.03}) rotate(${tilt}deg)`,
        opacity: `${1 - progress * 0.16}`,
      }
    }
    if (layerIdx === 1) {
      const ty = 22 * (1 - progress)
      const sc = 0.95 + 0.05 * progress
      return {
        transform: `translate3d(0, ${ty}px, 0) scale(${sc})`,
        opacity: `${0.72 + 0.28 * progress}`,
      }
    }
    const ty = 42 - 20 * progress
    const sc = 0.9 + 0.05 * progress
    return {
      transform: `translate3d(0, ${ty}px, 0) scale(${sc})`,
      opacity: `${0.42 + 0.3 * progress}`,
    }
  }

  function onTouchStart(event: TouchEvent) {
    const touch = event.touches[0]
    if (!touch) return
    startX = touch.clientX
    startY = touch.clientY
    dragging.value = true
    swiped = false
    dragOffset.value = { x: 0, y: 0 }
  }

  function onTouchMove(event: TouchEvent) {
    if (!dragging.value) return
    const touch = event.touches[0]
    if (!touch) return
    const dx = touch.clientX - startX
    const dy = touch.clientY - startY
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      event.preventDefault()
      swiped = true
    }
    if (Math.abs(dy) >= Math.abs(dx)) {
      dragOffset.value = { x: 0, y: Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, dy * 0.65)) }
    } else {
      dragOffset.value = { x: Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, dx * 0.65)), y: 0 }
    }
  }

  function onTouchEnd(event: TouchEvent) {
    if (!dragging.value) return
    dragging.value = false
    dragOffset.value = { x: 0, y: 0 }
    const touch = event.changedTouches[0]
    if (!touch) return
    const dx = touch.clientX - startX
    const dy = touch.clientY - startY
    const absX = Math.abs(dx)
    const absY = Math.abs(dy)
    if (Math.max(absX, absY) < SWIPE_THRESHOLD) return
    const len = options.count()
    if (!len) return
    const goNext = absY >= absX ? dy < 0 : dx < 0
    index.value = goNext ? (index.value + 1) % len : (index.value - 1 + len) % len
  }

  function onTouchCancel() {
    dragging.value = false
    dragOffset.value = { x: 0, y: 0 }
  }

  function onCardClick(layerIdx: number, prompt: string) {
    if (swiped) {
      swiped = false
      return
    }
    if (layerIdx === 0) {
      options.onActivate(prompt)
      return
    }
    const len = options.count()
    if (!len) return
    index.value = (index.value + layerIdx) % len
  }

  return {
    index,
    dragging,
    dragOffset,
    layer,
    cardStyle,
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onTouchCancel,
    onCardClick,
  }
}

/** 速问卡组图标按业务语义映射，避免模板内多分支判断。 */
export function resolveMobileDeckIcon(kind: StarterIconKind) {
  switch (kind) {
    case 'outage':
    case 'job':
    case 'alert':
      return AlertTriangle
    case 'sla':
    case 'window':
      return Clock
    case 'outbox':
    case 'approval':
      return Inbox
    default:
      return Sparkles
  }
}
