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

/** 将 Tab / Shift+Tab 焦点循环限制在底部弹层内的可用按钮中，避免焦点逃逸至背景页面。 */
function trapSheetFocusTab(event: KeyboardEvent, container: HTMLElement) {
  const focusables = Array.from(
    container.querySelectorAll<HTMLButtonElement>('button:not([disabled])'),
  )
  if (focusables.length === 0) {
    event.preventDefault()
    return
  }
  const first = focusables[0]
  const last = focusables[focusables.length - 1]
  const current = document.activeElement
  if (event.shiftKey) {
    if (current === first || !container.contains(current)) {
      event.preventDefault()
      last.focus()
    }
    return
  }
  if (current === last || !container.contains(current)) {
    event.preventDefault()
    first.focus()
  }
}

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
        return
      }
      if (event.key === 'Tab') {
        trapSheetFocusTab(event, sheet)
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

export interface ActionMenuItem<T extends string = string> {
  id: T
  label: string
  style?: 'default' | 'destructive'
  disabled?: boolean
}

export interface ActionMenuOptions<T extends string = string> {
  title?: string
  message?: string
  items: ReadonlyArray<ActionMenuItem<T>>
  cancelText?: string
}

/**
 * 多操作底部 Action Sheet（用于收纳低频/危险操作如静默、关闭、终止、重跑等），
 * 返回用户选中的动作 id，取消 / Escape / 点击遮罩返回 null。
 */
export function presentActionMenu<T extends string = string>(
  opts: ActionMenuOptions<T>,
): Promise<T | null> {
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

    let settled = false
    let closeTimer: ReturnType<typeof setTimeout> | null = null

    function finalize(result: T | null) {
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

    function close(result: T | null) {
      if (settled || activeSheet?.sheet !== sheet) return
      window.removeEventListener('keydown', onKeydown)
      backdrop.classList.remove('m-action-sheet-backdrop--open')
      sheet.classList.remove('m-action-sheet--open')
      closeTimer = setTimeout(() => finalize(result), 240)
    }

    function onKeydown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        close(null)
        return
      }
      if (event.key === 'Tab') {
        trapSheetFocusTab(event, sheet)
      }
    }

    const actionButtons: HTMLButtonElement[] = []
    for (const item of opts.items) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className =
        'm-action-sheet__btn m-action-sheet__menu-btn ' +
        (item.style === 'destructive'
          ? 'm-action-sheet__btn--destructive'
          : 'm-action-sheet__btn--default')
      btn.textContent = item.label
      btn.disabled = Boolean(item.disabled)
      btn.setAttribute('data-track', `actionMenu.select:${item.id}`)
      btn.addEventListener('click', () => {
        if (!item.disabled) close(item.id)
      })
      card.appendChild(btn)
      actionButtons.push(btn)
    }

    const cancelCard = document.createElement('div')
    cancelCard.className = 'm-action-sheet__cancel-card'
    const cancelBtn = document.createElement('button')
    cancelBtn.type = 'button'
    cancelBtn.className = 'm-action-sheet__btn m-action-sheet__btn--cancel'
    cancelBtn.textContent = opts.cancelText || i18n.global.t('common.cancel')
    cancelBtn.setAttribute('data-track', `actionMenu.cancel:${opts.title || 'menu'}`)
    cancelCard.appendChild(cancelBtn)

    sheet.appendChild(card)
    sheet.appendChild(cancelCard)
    document.body.appendChild(backdrop)
    document.body.appendChild(sheet)

    activeSheet = {
      sheet,
      dismissImmediately: () => finalize(null),
    }

    window.addEventListener('keydown', onKeydown)
    cancelBtn.addEventListener('click', () => close(null))
    backdrop.addEventListener('click', () => close(null))

    void sheet.offsetHeight
    backdrop.classList.add('m-action-sheet-backdrop--open')
    sheet.classList.add('m-action-sheet--open')

    // 若菜单包含破坏性选项或没有可用主选项，优先聚焦取消键防误按回车
    const hasDestructive = opts.items.some((item) => item.style === 'destructive')
    const firstEnabled = actionButtons.find((btn) => !btn.disabled)
    if (hasDestructive || !firstEnabled) cancelBtn.focus()
    else firstEnabled.focus()
  })
}
