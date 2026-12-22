const PLUS_DRAG_THRESHOLD = 5

export function isPlusAppendClick(
  event: Pick<MouseEvent, 'clientX' | 'clientY'>,
  down: { x: number; y: number },
): boolean {
  return Math.hypot(event.clientX - down.x, event.clientY - down.y) <= PLUS_DRAG_THRESHOLD
}

/** 节点加号点击判定：记录按下坐标，移动超过 5px 或不可编辑时不触发追加。 */
export function usePlusAppendDrag(options: {
  editable: () => boolean
  append: (event: MouseEvent) => void
}) {
  let downX = 0
  let downY = 0

  function onPlusPointerDown(event: PointerEvent) {
    downX = event.clientX
    downY = event.clientY
  }

  function onPlusClick(event: MouseEvent) {
    if (!options.editable()) return
    if (!isPlusAppendClick(event, { x: downX, y: downY })) return
    options.append(event)
  }

  return { onPlusPointerDown, onPlusClick }
}
