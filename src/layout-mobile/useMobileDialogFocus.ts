import { tabbable } from 'tabbable'
import { watch, type Ref } from 'vue'
import { focusIfConnected, type MobileFocusTarget } from './mobileFocus'

/** 移动弹层打开时接管键盘焦点，关闭后归还给打开它的控件。 */
export function useMobileDialogFocus(
  isOpen: () => boolean,
  panel: Ref<HTMLElement | null>,
  opener: () => MobileFocusTarget | null,
) {
  watch(
    isOpen,
    (open) => {
      const target = open ? panel.value : opener()
      focusIfConnected(target, { preventScroll: true })
    },
    { flush: 'post' },
  )

  function onTab(event: KeyboardEvent) {
    const dialog = panel.value
    if (!dialog) return
    const controls = tabbable(dialog).filter(
      (control) => control.getAttribute('aria-disabled') !== 'true',
    )
    const first = controls[0]
    const last = controls.at(-1)
    const focused = document.activeElement
    if (!first || !last) {
      event.preventDefault()
      dialog.focus()
    } else if (event.shiftKey && (focused === first || focused === dialog)) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && focused === last) {
      event.preventDefault()
      first.focus()
    }
  }

  return { onTab }
}
