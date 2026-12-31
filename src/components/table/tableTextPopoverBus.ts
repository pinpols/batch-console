import { shallowReactive } from 'vue'

export interface GlobalTableTextPopoverPayload {
  anchor: HTMLElement
  text: string
  title?: string
  code?: boolean
}

export interface GlobalTableTextPopoverState {
  visible: boolean
  anchor: HTMLElement | null
  text: string
  title: string
  code: boolean
}

/**
 * 全局唯一的表格长文本查看浮层状态：
 * 全站所有表格的普通纯文本单元格共享同一个 Popover 实例，零每格组件挂载开销。
 */
export const globalTableTextPopoverState = shallowReactive<GlobalTableTextPopoverState>({
  visible: false,
  anchor: null,
  text: '',
  title: '',
  code: false,
})

export function openGlobalTableTextPopover(payload: GlobalTableTextPopoverPayload): void {
  const nextText = payload.text.trim()
  if (!nextText) {
    closeGlobalTableTextPopover()
    return
  }
  // 再次点击当前已打开的同一单元格时收起浮层
  if (
    globalTableTextPopoverState.visible &&
    globalTableTextPopoverState.anchor === payload.anchor
  ) {
    closeGlobalTableTextPopover()
    return
  }
  globalTableTextPopoverState.anchor = payload.anchor
  globalTableTextPopoverState.text = nextText
  globalTableTextPopoverState.title = payload.title?.trim() ?? ''
  globalTableTextPopoverState.code = Boolean(payload.code)
  globalTableTextPopoverState.visible = true
}

export function closeGlobalTableTextPopover(restoreFocus = false): void {
  const prevAnchor = globalTableTextPopoverState.anchor
  globalTableTextPopoverState.visible = false
  if (restoreFocus && prevAnchor && prevAnchor.isConnected) {
    prevAnchor.focus()
  }
}
