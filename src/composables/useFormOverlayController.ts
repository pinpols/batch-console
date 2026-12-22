import { computed, ref } from 'vue'
import { ElMessageBox } from 'element-plus'
import { useI18n } from 'vue-i18n'
import { focusFirstEditableOverlayInput } from '@/composables/useKeyboardShortcuts'

export interface FormOverlayCloseState {
  readonly?: boolean
  saving?: boolean
  dirty?: boolean
  submitDisabled?: boolean
  beforeClose?: () => boolean | Promise<boolean>
}

export interface FormOverlayControllerOptions {
  state: FormOverlayCloseState
  /** 当前弹窗/抽屉的根选择器，用于打开时聚焦首个可编辑控件及判断先前焦点 */
  selector: string
  visible: { value: boolean }
  emitSubmit: () => void
  emitCancel: () => void
  emitOpened: () => void
  emitClosed: () => void
}

/**
 * FormDialog 与 FormDrawer 共用的自动脏检测、关闭拦截、提交守卫和焦点恢复。
 * 不额外添加窗口卸载或租户监听，保持各浮层既有事件顺序。
 */
export function useFormOverlayController(options: FormOverlayControllerOptions) {
  const { t } = useI18n()
  const autoDirty = ref(false)
  let previouslyFocusedEl: HTMLElement | null = null
  const isDirty = computed(() => {
    if (options.state.readonly || options.state.saving) return false
    return options.state.dirty !== undefined ? options.state.dirty : autoDirty.value
  })

  function markDirty() {
    if (!options.state.readonly && !options.state.saving) autoDirty.value = true
  }

  async function confirmDiscardIfDirty(): Promise<boolean> {
    if (!isDirty.value) return true
    try {
      await ElMessageBox.confirm(
        t('common.unsavedChangesMessage'),
        t('common.unsavedChangesTitle'),
        {
          confirmButtonText: t('common.discardChanges'),
          cancelButtonText: t('common.cancel'),
          type: 'warning',
        },
      )
      autoDirty.value = false
      return true
    } catch {
      return false
    }
  }

  async function canClose(): Promise<boolean> {
    if (options.state.saving) return false
    if (!(await confirmDiscardIfDirty())) return false
    return options.state.beforeClose ? (await options.state.beforeClose()) !== false : true
  }

  async function handleBeforeClose(done: () => void) {
    if (await canClose()) done()
  }

  async function cancel() {
    if (!(await canClose())) return
    options.visible.value = false
    options.emitCancel()
  }

  function submit() {
    if (options.state.saving || options.state.submitDisabled || options.state.readonly) return
    options.emitSubmit()
  }

  function onOpened() {
    autoDirty.value = false
    const active = document.activeElement
    if (active instanceof HTMLElement && !active.closest(options.selector)) {
      previouslyFocusedEl = active
    }
    if (!options.state.readonly) {
      focusFirstEditableOverlayInput(options.selector)
    }
    options.emitOpened()
  }

  function onClosed() {
    autoDirty.value = false
    if (previouslyFocusedEl?.isConnected) {
      previouslyFocusedEl.focus()
    }
    previouslyFocusedEl = null
    options.emitClosed()
  }

  return { markDirty, handleBeforeClose, cancel, submit, onOpened, onClosed }
}
