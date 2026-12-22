import { i18n } from '@/locales'
import { captureActiveElement, focusIfConnected } from './mobileFocus'

/**
 * iOS Action Sheet — 从底部滑上来的选项面板，替代 ElMessageBox.confirm 在移动端的居中弹窗。
 *
 * 用法：
 *   import { presentActionSheet } from '@/layout-mobile/MActionSheet'
 *   const ok = await presentActionSheet({
 *     title: '审批通过',
 *     message: '确定通过 #A123?',
 *     confirmText: '通过',
 *     confirmStyle: 'default', // 'destructive' 红字
 *   })
 *   if (!ok) return  // 用户点了取消、Esc 或背景
 */

interface ActionSheetOptions {
  title?: string
  message?: string
  confirmText?: string
  cancelText?: string
  confirmStyle?: 'default' | 'destructive'
}

interface ActiveSheetState {
  sheet: HTMLElement
  dismissImmediately: () => void
}

let activeSheet: ActiveSheetState | null = null
let titleCounter = 0

export function presentActionSheet(opts: ActionSheetOptions): Promise<boolean> {
  // 同一时刻只允许一个 sheet；替换前清理旧遮罩、事件监听并结束上一个 Promise。
  if (activeSheet) {
    activeSheet.dismissImmediately()
    activeSheet = null
  }

  const previouslyFocused = captureActiveElement()

  return new Promise((resolve) => {
    const backdrop = document.createElement('div')
    backdrop.className = 'm-action-sheet-backdrop'

    const sheet = document.createElement('div')
    sheet.className = 'm-action-sheet'
    sheet.setAttribute('role', 'dialog')
    sheet.setAttribute('aria-modal', 'true')

    const card = document.createElement('div')
    card.className = 'm-action-sheet__card'

    if (opts.title || opts.message) {
      const header = document.createElement('div')
      header.className = 'm-action-sheet__header'
      if (opts.title) {
        const titleEl = document.createElement('div')
        const titleId = `m-action-sheet-title-${++titleCounter}`
        titleEl.id = titleId
        titleEl.className = 'm-action-sheet__title'
        titleEl.textContent = opts.title
        sheet.setAttribute('aria-labelledby', titleId)
        header.appendChild(titleEl)
      }
      if (opts.message) {
        const msgEl = document.createElement('div')
        msgEl.className = 'm-action-sheet__message'
        msgEl.textContent = opts.message
        header.appendChild(msgEl)
      }
      card.appendChild(header)
    }

    const confirmBtn = document.createElement('button')
    confirmBtn.type = 'button'
    confirmBtn.className =
      'm-action-sheet__btn ' +
      (opts.confirmStyle === 'destructive'
        ? 'm-action-sheet__btn--destructive'
        : 'm-action-sheet__btn--default')
    confirmBtn.textContent = opts.confirmText || i18n.global.t('common.confirm')
    confirmBtn.setAttribute(
      'data-track',
      `actionSheet.confirm:${opts.title || opts.message || 'unknown'}`,
    )
    card.appendChild(confirmBtn)

    const cancelCard = document.createElement('div')
    cancelCard.className = 'm-action-sheet__cancel-card'
    const cancelBtn = document.createElement('button')
    cancelBtn.type = 'button'
    cancelBtn.className = 'm-action-sheet__btn m-action-sheet__btn--cancel'
    cancelBtn.textContent = opts.cancelText || i18n.global.t('common.cancel')
    cancelBtn.setAttribute(
      'data-track',
      `actionSheet.cancel:${opts.title || opts.message || 'unknown'}`,
    )
    cancelCard.appendChild(cancelBtn)

    sheet.appendChild(card)
    sheet.appendChild(cancelCard)
    document.body.appendChild(backdrop)
    document.body.appendChild(sheet)

    let settled = false
    let closeTimer: ReturnType<typeof setTimeout> | null = null

    function finalize(result: boolean) {
      if (settled) return
      settled = true
      if (closeTimer) {
        clearTimeout(closeTimer)
        closeTimer = null
      }
      window.removeEventListener('keydown', onKeydown)
      backdrop.remove()
      sheet.remove()
      if (activeSheet?.sheet === sheet) activeSheet = null
      focusIfConnected(previouslyFocused)
      resolve(result)
    }

    function close(result: boolean) {
      if (settled || activeSheet?.sheet !== sheet) return
      window.removeEventListener('keydown', onKeydown)
      backdrop.classList.remove('m-action-sheet-backdrop--open')
      sheet.classList.remove('m-action-sheet--open')
      closeTimer = setTimeout(() => finalize(result), 240)
    }

    function onKeydown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        close(false)
      }
    }

    activeSheet = {
      sheet,
      dismissImmediately: () => finalize(false),
    }

    window.addEventListener('keydown', onKeydown)
    confirmBtn.addEventListener('click', () => close(true))
    cancelBtn.addEventListener('click', () => close(false))
    backdrop.addEventListener('click', () => close(false))

    // 强制 reflow 以触发入场过渡
    void sheet.offsetHeight
    backdrop.classList.add('m-action-sheet-backdrop--open')
    sheet.classList.add('m-action-sheet--open')

    // 破坏性确认优先聚焦取消键，降低误按回车风险。
    if (opts.confirmStyle === 'destructive') cancelBtn.focus()
    else confirmBtn.focus()
  })
}

/**
 * ElMessageBox.confirm 的 drop-in 替代：
 *   - 参数顺序 (message, title, opts) 同 ElMessageBox.confirm
 *   - 取消时 reject('cancel')，业务代码现有 try/catch 流程不动
 *   - opts.type='warning'/'error' 自动映射为 destructive 红色按钮
 */
export async function confirmActionSheet(
  message: string,
  title?: string,
  opts: {
    confirmButtonText?: string
    cancelButtonText?: string
    type?: 'info' | 'warning' | 'error' | 'success'
  } = {},
): Promise<'confirm'> {
  const ok = await presentActionSheet({
    title,
    message,
    confirmText: opts.confirmButtonText,
    cancelText: opts.cancelButtonText,
    confirmStyle: opts.type === 'warning' || opts.type === 'error' ? 'destructive' : 'default',
  })
  if (!ok) throw new Error('cancel')
  return 'confirm'
}
