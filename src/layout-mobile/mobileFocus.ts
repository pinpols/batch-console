export type MobileFocusTarget = HTMLElement | SVGElement

/** 记录当前页面焦点元素，供浮层关闭后归还。 */
export function captureActiveElement(): HTMLElement | null {
  return document.activeElement instanceof HTMLElement ? document.activeElement : null
}

/** 仅当目标仍挂载在文档中时恢复焦点，避免离页/卸载后操作失效节点。 */
export function focusIfConnected(
  target: MobileFocusTarget | null | undefined,
  options?: FocusOptions,
): boolean {
  if (!target?.isConnected) return false
  target.focus(options)
  return true
}
