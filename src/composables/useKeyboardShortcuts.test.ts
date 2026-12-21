// @vitest-environment jsdom
import { effectScope } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import {
  aiLauncherToggleSeq,
  blurActiveMainInput,
  findTopBlockingOverlay,
  focusFirstEditableOverlayInput,
  focusPrimarySearchInput,
  formatShortcutLabel,
  formatShortcutTokens,
  hasBlockingOverlay,
  moveActiveTableRow,
  moveActiveTableRowEdge,
  notificationToggleSeq,
  openActiveTableRow,
  readActiveTableRowIdentifier,
  restoreActiveTableRowFocus,
  shortcutModalOpen,
  submitActiveFormOverlay,
  switchPrimaryTabByIndex,
  tenantSwitcherToggleSeq,
  toggleActiveTableRowSelection,
  toggleShortcutModal,
  triggerAiLauncherToggle,
  triggerNotificationToggle,
  triggerPrimaryCreate,
  triggerPrimaryPagination,
  triggerPrimaryRefresh,
  triggerPrimaryReset,
  triggerTenantSwitcherToggle,
  useKeyboardShortcut,
} from './useKeyboardShortcuts'
import {
  setHoldPeekEnabled,
  setSingleCharShortcutsEnabled,
  singleCharShortcutsEnabled,
} from './keyboardPreferences'

describe('useKeyboardShortcuts', () => {
  it('formats Mac and Windows/Linux shortcut labels consistently', () => {
    expect(formatShortcutLabel('mod+k', true)).toBe('⌘K')
    expect(formatShortcutLabel('mod+k', false)).toBe('Ctrl+K')
    expect(formatShortcutLabel('mod+shift+o', true)).toBe('⌘⇧O')
    expect(formatShortcutLabel('mod+shift+o', false)).toBe('Ctrl+Shift+O')
    expect(formatShortcutLabel('alt+n', true)).toBe('⌥N')
    expect(formatShortcutLabel('alt+n', false)).toBe('Alt+N')
    expect(formatShortcutTokens('mod+enter', true)).toEqual(['⌘', '↵'])
    expect(formatShortcutTokens('mod+enter', false)).toEqual(['Ctrl', 'Enter'])
  })

  it('toggles cleanly and respects input typing guard by default', () => {
    const scope = effectScope()
    const onSlash = vi.fn()
    const onModK = vi.fn()

    scope.run(() => {
      useKeyboardShortcut({ combo: '/', handler: onSlash })
      useKeyboardShortcut({ combo: 'mod+k', allowInInput: true, handler: onModK })
    })

    // 非输入态触发 /
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true }),
    )
    expect(onSlash).toHaveBeenCalledTimes(1)

    // 焦点在 input 时，单键 / 静默放行，而 allowInInput 的 mod+k 仍生效
    const input = document.createElement('input')
    document.body.appendChild(input)
    input.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true }))
    expect(onSlash).toHaveBeenCalledTimes(1)

    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true, cancelable: true }),
    )
    expect(onModK).toHaveBeenCalledTimes(1)

    input.remove()
    scope.stop()
  })

  it('respects priority so page-scoped shortcuts take precedence over global ones', () => {
    const scope = effectScope()
    const globalHandler = vi.fn()
    const pageHandler = vi.fn()

    scope.run(() => {
      useKeyboardShortcut({ combo: 'r', priority: 0, handler: globalHandler })
      useKeyboardShortcut({ combo: 'r', priority: 10, handler: pageHandler })
    })

    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'r', bubbles: true, cancelable: true }),
    )
    expect(pageHandler).toHaveBeenCalledTimes(1)
    expect(globalHandler).not.toHaveBeenCalled()

    scope.stop()
  })

  it('matches macOS Option+N via event.code even when event.key is dead/tilde', () => {
    const scope = effectScope()
    const onAltN = vi.fn()

    scope.run(() => {
      useKeyboardShortcut({ combo: 'alt+n', allowInInput: true, handler: onAltN })
    })

    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: '˜',
        code: 'KeyN',
        altKey: true,
        bubbles: true,
        cancelable: true,
      }),
    )
    expect(onAltN).toHaveBeenCalledTimes(1)
    scope.stop()
  })

  it('supports keyboard row navigation and Enter detail activation on console tables', () => {
    document.body.innerHTML = `
      <div class="layout-main__content">
        <div class="el-table console-table">
          <div class="el-table__body-wrapper">
            <table>
              <tbody>
                <tr class="el-table__row"><td><a class="cell-link" href="#r1">R1</a></td></tr>
                <tr class="el-table__row"><td><span>R2</span></td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `
    const visibleRect = [new DOMRect(0, 0, 100, 30)] as unknown as DOMRectList
    for (const el of document.querySelectorAll('.el-table, tr.el-table__row, a.cell-link')) {
      vi.spyOn(el, 'getClientRects').mockReturnValue(visibleRect)
    }

    const rows = document.querySelectorAll<HTMLTableRowElement>('tr.el-table__row')
    const link = document.querySelector<HTMLAnchorElement>('a.cell-link')
    const onLinkClick = vi.fn((e: Event) => e.preventDefault())
    const onRow2Click = vi.fn()
    link?.addEventListener('click', onLinkClick)
    rows[1]?.addEventListener('click', onRow2Click)

    expect(moveActiveTableRow(1)).toBe(true)
    expect(rows[0]?.classList.contains('current-row')).toBe(true)
    expect(openActiveTableRow()).toBe(true)
    expect(onLinkClick).toHaveBeenCalledTimes(1)

    expect(moveActiveTableRow(1)).toBe(true)
    expect(rows[0]?.classList.contains('current-row')).toBe(false)
    expect(rows[1]?.classList.contains('current-row')).toBe(true)
    expect(openActiveTableRow()).toBe(true)
    expect(onRow2Click).toHaveBeenCalledTimes(1)

    expect(moveActiveTableRow(-1)).toBe(true)
    expect(rows[0]?.classList.contains('current-row')).toBe(true)

    document.body.innerHTML = ''
  })

  it('P1 回归：Enter 绝不误点行内普通操作按钮（如“设为当前租户”）', () => {
    document.body.innerHTML = `
      <div class="layout-main__content">
        <div class="el-table console-table">
          <div class="el-table__body-wrapper">
            <table>
              <tbody>
                <tr class="el-table__row current-row">
                  <td><button class="el-button el-button--primary" type="button">设为当前租户</button></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `
    const visibleRect = [new DOMRect(0, 0, 100, 30)] as unknown as DOMRectList
    for (const el of document.querySelectorAll('.el-table, tr.el-table__row, button')) {
      vi.spyOn(el, 'getClientRects').mockReturnValue(visibleRect)
    }

    const switchTenantBtn = document.querySelector<HTMLButtonElement>('button')
    const onSwitchTenant = vi.fn()
    switchTenantBtn?.addEventListener('click', onSwitchTenant)

    openActiveTableRow()
    expect(onSwitchTenant).not.toHaveBeenCalled()
    document.body.innerHTML = ''
  })

  it('P1 回归：存在确认弹窗（ElMessageBox）时，⌘Enter 严禁穿透到底层表单提交', () => {
    document.body.innerHTML = `
      <div class="el-overlay">
        <div class="el-dialog form-dialog">
          <form></form>
          <div class="el-dialog__footer">
            <button class="el-button el-button--primary" type="button">提交</button>
          </div>
        </div>
      </div>
      <div class="el-overlay">
        <div class="el-message-box">确认提交？</div>
      </div>
    `
    const visibleRect = [new DOMRect(0, 0, 300, 200)] as unknown as DOMRectList
    for (const el of document.querySelectorAll('.el-dialog, .el-message-box, button')) {
      vi.spyOn(el, 'getClientRects').mockReturnValue(visibleRect)
    }

    const submitBtn = document.querySelector<HTMLButtonElement>('button')
    const onSubmit = vi.fn()
    submitBtn?.addEventListener('click', onSubmit)

    expect(submitActiveFormOverlay()).toBe(false)
    expect(onSubmit).not.toHaveBeenCalled()
    document.body.innerHTML = ''
  })

  it('P1 回归：长按重复触发（event.repeat=true）不会重复执行非方向类快捷键', () => {
    const scope = effectScope()
    const onSubmit = vi.fn()
    scope.run(() => {
      useKeyboardShortcut({ combo: 'mod+enter', allowInInput: true, handler: onSubmit })
    })

    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        metaKey: true,
        repeat: true,
        bubbles: true,
        cancelable: true,
      }),
    )
    expect(onSubmit).not.toHaveBeenCalled()

    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        metaKey: true,
        repeat: false,
        bubbles: true,
        cancelable: true,
      }),
    )
    expect(onSubmit).toHaveBeenCalledTimes(1)
    scope.stop()
  })
})


function mockVisible(selector: string, rect = new DOMRect(0, 0, 120, 32)) {
  const rects = [rect] as unknown as DOMRectList
  for (const el of document.querySelectorAll(selector)) {
    vi.spyOn(el, 'getClientRects').mockReturnValue(rects)
  }
}

describe('键盘外壳与列表快捷行为', () => {
  it('格式化方向键并支持 macOS Option+数字的死键码匹配', () => {
    expect(formatShortcutTokens('shift+arrowup', false)).toEqual(['Shift', '↑'])
    expect(formatShortcutTokens('shift+arrowdown', true)).toEqual(['⇧', '↓'])
    const scope = effectScope()
    const onAltDigit = vi.fn()
    const onTab = vi.fn()
    scope.run(() => {
      useKeyboardShortcut({ combo: 'alt+1', handler: onAltDigit })
      useKeyboardShortcut({ combo: 'alt+2', handler: onTab })
    })
    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: '¡',
        code: 'Digit1',
        altKey: true,
        bubbles: true,
        cancelable: true,
      }),
    )
    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: '2',
        code: 'Digit2',
        altKey: true,
        bubbles: true,
        cancelable: true,
      }),
    )
    expect(onAltDigit).toHaveBeenCalledTimes(1)
    expect(onTab).toHaveBeenCalledTimes(1)
    scope.stop()
  })

  it('全局壳层总线递增序号并切换速查弹窗', () => {
    const aiBefore = aiLauncherToggleSeq.value
    const notifyBefore = notificationToggleSeq.value
    const tenantBefore = tenantSwitcherToggleSeq.value
    triggerAiLauncherToggle()
    triggerNotificationToggle()
    triggerTenantSwitcherToggle()
    expect(aiLauncherToggleSeq.value).toBe(aiBefore + 1)
    expect(notificationToggleSeq.value).toBe(notifyBefore + 1)
    expect(tenantSwitcherToggleSeq.value).toBe(tenantBefore + 1)
    const before = shortcutModalOpen.value
    toggleShortcutModal()
    expect(shortcutModalOpen.value).toBe(!before)
    toggleShortcutModal()
    expect(shortcutModalOpen.value).toBe(before)
  })

  it('跳过已消费事件、放行方向键长按并忽略 when=false 的注册项', () => {
    const scope = effectScope()
    const onDefaultPrevented = vi.fn()
    const onRepeatKey = vi.fn()
    const onArrow = vi.fn()
    const onDisabled = vi.fn()
    scope.run(() => {
      useKeyboardShortcut({ combo: 'e', handler: onDefaultPrevented })
      useKeyboardShortcut({ combo: 'r', handler: onRepeatKey })
      useKeyboardShortcut({ combo: 'arrowdown', handler: onArrow })
      useKeyboardShortcut({ combo: 'k', when: () => false, handler: onDisabled })
    })
    const prevented = new KeyboardEvent('keydown', {
      key: 'e',
      bubbles: true,
      cancelable: true,
    })
    prevented.preventDefault()
    window.dispatchEvent(prevented)
    expect(onDefaultPrevented).not.toHaveBeenCalled()

    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'r', repeat: true, bubbles: true, cancelable: true }),
    )
    expect(onRepeatKey).not.toHaveBeenCalled()

    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        repeat: true,
        bubbles: true,
        cancelable: true,
      }),
    )
    expect(onArrow).toHaveBeenCalledTimes(1)

    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'k', bubbles: true, cancelable: true }),
    )
    expect(onDisabled).not.toHaveBeenCalled()
    scope.stop()
  })

  it('定位主搜索、主刷新与主新建入口', () => {
    document.body.innerHTML = ''
    expect(focusPrimarySearchInput()).toBe(false)
    expect(triggerPrimaryRefresh()).toBe(false)
    expect(triggerPrimaryCreate()).toBe(false)
    expect(triggerPrimaryReset()).toBe(false)

    document.body.innerHTML = `
      <div class="layout-main__content">
        <div data-shortcut-search><input id="search" /></div>
        <div class="page-header"><button class="el-button el-button--primary" id="create">新建</button></div>
        <button data-shortcut-refresh id="refresh">刷新</button>
        <button data-shortcut-reset id="reset">重置</button>
      </div>
    `
    mockVisible('input, button')
    expect(focusPrimarySearchInput()).toBe(true)
    expect(document.activeElement?.id).toBe('search')
    const refresh = document.querySelector<HTMLButtonElement>('#refresh')!
    const create = document.querySelector<HTMLButtonElement>('#create')!
    const reset = document.querySelector<HTMLButtonElement>('#reset')!
    const onRefresh = vi.fn()
    const onCreate = vi.fn()
    const onReset = vi.fn()
    refresh.addEventListener('click', onRefresh)
    create.addEventListener('click', onCreate)
    reset.addEventListener('click', onReset)
    expect(triggerPrimaryRefresh()).toBe(true)
    expect(triggerPrimaryCreate()).toBe(true)
    expect(triggerPrimaryReset()).toBe(true)
    expect(onRefresh).toHaveBeenCalledTimes(1)
    expect(onCreate).toHaveBeenCalledTimes(1)
    expect(onReset).toHaveBeenCalledTimes(1)
    document.body.innerHTML = ''
  })

  it('主搜索/刷新/新建/重置在无显式标记时回退到可见控件', () => {
    document.body.innerHTML = `
      <div class="layout-main__content">
        <div class="workspace-card"><input class="el-input__inner" id="fallback-search" /></div>
        <div class="page-header"><button class="el-button el-button--primary" id="fallback-create">创建</button></div>
        <button id="fallback-refresh">刷新</button>
        <div class="query-bar"><button id="fallback-reset">Reset</button></div>
      </div>
    `
    mockVisible('input, button')
    const onRefresh = vi.fn()
    const onCreate = vi.fn()
    const onReset = vi.fn()
    document.querySelector('#fallback-refresh')!.addEventListener('click', onRefresh)
    document.querySelector('#fallback-create')!.addEventListener('click', onCreate)
    document.querySelector('#fallback-reset')!.addEventListener('click', onReset)
    expect(focusPrimarySearchInput()).toBe(true)
    expect(triggerPrimaryRefresh()).toBe(true)
    expect(triggerPrimaryCreate()).toBe(true)
    expect(triggerPrimaryReset()).toBe(true)
    expect(onRefresh).toHaveBeenCalledTimes(1)
    expect(onCreate).toHaveBeenCalledTimes(1)
    expect(onReset).toHaveBeenCalledTimes(1)
    document.body.innerHTML = ''
  })

  it('提交表单时尊重显式提交按钮、顶层浮层与下拉浮层', () => {
    document.body.innerHTML = ''
    expect(submitActiveFormOverlay()).toBe(false)

    document.body.innerHTML = `
      <div class="el-overlay">
        <div class="el-dialog form-dialog">
          <button data-shortcut-submit id="submit">提交</button>
        </div>
      </div>
    `
    mockVisible('.el-dialog, #submit')
    const onSubmit = vi.fn()
    document.querySelector('#submit')!.addEventListener('click', onSubmit)
    expect(submitActiveFormOverlay()).toBe(true)
    expect(onSubmit).toHaveBeenCalledTimes(1)

    document.body.innerHTML += '<div class="el-popper" aria-hidden="false">下拉</div>'
    mockVisible('.el-popper')
    expect(submitActiveFormOverlay()).toBe(false)

    document.body.innerHTML = `
      <div class="el-overlay">
        <div class="el-dialog form-dialog"><button data-shortcut-submit>提交</button></div>
      </div>
    `
    mockVisible('.el-dialog, button')
    expect(submitActiveFormOverlay()).toBe(true)
    document.body.innerHTML = ''
  })

  it('表格边缘跳转、勾选当前行、复制对象 ID 与打开行详情', () => {
    document.body.innerHTML = `
      <div class="layout-main__content">
        <div class="pro-table">
          <div class="el-table console-table">
            <div class="el-table__body-wrapper">
              <table><tbody>
                <tr class="el-table__row">
                  <td class="el-table-column--selection"><input type="checkbox" id="row-check" /></td>
                  <td><a class="cell-link" href="#r1">ROW-1</a></td>
                </tr>
                <tr class="el-table__row">
                  <td class="el-table-column--selection"><input type="checkbox" id="row-check-2" /></td>
                  <td><span class="copyable-text__value">ROW-2</span></td>
                </tr>
              </tbody></table>
            </div>
          </div>
        </div>
      </div>
    `
    mockVisible('.el-table, tr.el-table__row, a.cell-link, input')
    const rows = document.querySelectorAll<HTMLTableRowElement>('tr.el-table__row')
    expect(moveActiveTableRowEdge('last')).toBe(true)
    expect(rows[1]?.classList.contains('current-row')).toBe(true)
    expect(readActiveTableRowIdentifier()).toBe('ROW-2')
    const checkbox2 = document.querySelector<HTMLInputElement>('#row-check-2')!
    const onCheck = vi.fn()
    checkbox2.addEventListener('click', onCheck)
    expect(toggleActiveTableRowSelection()).toBe(true)
    expect(onCheck).toHaveBeenCalledTimes(1)

    const link = document.querySelector<HTMLAnchorElement>('a.cell-link')!
    const onLink = vi.fn((e: Event) => e.preventDefault())
    link.addEventListener('click', onLink)
    expect(moveActiveTableRowEdge('first')).toBe(true)
    expect(readActiveTableRowIdentifier()).toBe('ROW-1')
    expect(openActiveTableRow()).toBe(true)
    expect(onLink).toHaveBeenCalledTimes(1)

    const focusedButton = document.createElement('button')
    document.body.appendChild(focusedButton)
    focusedButton.focus()
    expect(toggleActiveTableRowSelection()).toBe(false)
    expect(openActiveTableRow()).toBe(false)
    expect(readActiveTableRowIdentifier()).toBe('ROW-1')
    document.body.innerHTML = ''
  })

  it('焦点表格优先、无高亮行/无表格/有下拉浮层时返回空结果', () => {
    document.body.innerHTML = ''
    expect(moveActiveTableRow(1)).toBe(false)
    expect(moveActiveTableRowEdge('first')).toBe(false)
    expect(toggleActiveTableRowSelection()).toBe(false)
    expect(readActiveTableRowIdentifier()).toBeNull()
    expect(openActiveTableRow()).toBe(false)
    expect(triggerPrimaryPagination(1)).toBe(false)
    expect(findTopBlockingOverlay()).toBeNull()
    expect(switchPrimaryTabByIndex(1)).toBe(false)
    expect(switchPrimaryTabByIndex(0)).toBe(false)
    expect(blurActiveMainInput()).toBe(false)
    expect(focusFirstEditableOverlayInput('.el-dialog')).toBe(false)

    document.body.innerHTML = `
      <div class="layout-main__content">
        <div class="el-table console-table"><div class="el-table__body-wrapper">
          <table><tbody><tr class="el-table__row"><td>FIRST</td></tr></tbody></table>
        </div></div>
        <div class="section-card">
          <div class="el-table console-table"><div class="el-table__body-wrapper">
            <table><tbody><tr class="el-table__row" data-kb-active="true" tabindex="-1"><td>SECOND</td></tr></tbody></table>
          </div></div>
        </div>
        <div class="el-popper" aria-hidden="false">打开的下拉</div>
      </div>
    `
    mockVisible('.el-table, tr.el-table__row, .el-popper')
    expect(moveActiveTableRow(1)).toBe(false)
    expect(moveActiveTableRowEdge('last')).toBe(false)
    expect(toggleActiveTableRowSelection()).toBe(false)
    expect(readActiveTableRowIdentifier()).toBeNull()
    expect(openActiveTableRow()).toBe(false)
    expect(triggerPrimaryPagination(-1)).toBe(false)
    expect(switchPrimaryTabByIndex(1)).toBe(false)

    document.querySelector('.el-popper')!.setAttribute('aria-hidden', 'true')
    const rows = document.querySelectorAll<HTMLTableRowElement>('tr.el-table__row')
    rows[1]?.focus()
    expect(moveActiveTableRow(1)).toBe(true)
    expect(rows[1]?.classList.contains('current-row')).toBe(true)
    document.body.innerHTML = ''
  })

  it('分页、Tab 切换、顶层浮层与输入失焦/浮层首焦点', () => {
    document.body.innerHTML = `
      <div class="layout-main__content">
        <div class="pro-table">
          <table><tbody><tr class="el-table__row" data-kb-active="true"><td>A</td></tr></tbody></table>
          <div class="pro-pagination">
            <button class="btn-prev">上一页</button>
            <button class="btn-next">下一页</button>
          </div>
          <div class="pill-tabs"><div class="el-tabs__nav">
            <div class="el-tabs__item" id="tab-1">1</div>
            <div class="el-tabs__item" id="tab-2">2</div>
            <div class="el-tabs__item is-disabled" id="tab-3">3</div>
          </div></div>
          <div class="workspace-card">
            <div class="el-tabs__nav"><div class="el-tabs__item" id="tab-4">4</div></div>
          </div>
        </div>
        <div class="query-bar"><input id="main-input" /></div>
      </div>
    `
    mockVisible(
      'tr.el-table__row, .pro-pagination button, .el-tabs__nav, .el-tabs__item, input',
    )
    const onPrev = vi.fn()
    const onNext = vi.fn()
    const onTab1 = vi.fn()
    const onTab2 = vi.fn()
    document.querySelector('.btn-prev')!.addEventListener('click', onPrev)
    document.querySelector('.btn-next')!.addEventListener('click', onNext)
    document.querySelector('#tab-1')!.addEventListener('click', onTab1)
    document.querySelector('#tab-2')!.addEventListener('click', onTab2)
    expect(triggerPrimaryPagination(-1)).toBe(true)
    expect(triggerPrimaryPagination(1)).toBe(true)
    expect(onPrev).toHaveBeenCalledTimes(1)
    expect(onNext).toHaveBeenCalledTimes(1)
    expect(switchPrimaryTabByIndex(2)).toBe(true)
    expect(onTab1).not.toHaveBeenCalled()
    expect(switchPrimaryTabByIndex(2)).toBe(true)
    expect(onTab2).toHaveBeenCalledTimes(2)

    document.body.insertAdjacentHTML(
      'beforeend',
      `<div class="el-overlay"><div class="el-dialog form-dialog">
        <input id="overlay-input" />
        <button data-shortcut-submit id="overlay-submit">提交</button>
      </div></div>`,
    )
    mockVisible('.el-dialog, input')

    const overlay = findTopBlockingOverlay()
    expect(overlay?.classList.contains('el-dialog')).toBe(true)
    expect(hasBlockingOverlay()).toBe(true)
    const overlayInput = document.querySelector<HTMLInputElement>('#overlay-input')!
    expect(focusFirstEditableOverlayInput('.el-dialog')).toBe(true)
    expect(document.activeElement).toBe(overlayInput)
    expect(focusFirstEditableOverlayInput('.el-dialog')).toBe(false)

    const mainInput = document.querySelector<HTMLInputElement>('#main-input')!
    mainInput.focus()
    expect(hasBlockingOverlay()).toBe(true)
    expect(blurActiveMainInput()).toBe(false)
    document.body.innerHTML = ''
  })

  it('K04 双表分页不跨表回退，排序与行消失后按稳定行标识继续巡航', () => {
    document.body.innerHTML = `
      <div class="layout-main__content">
        <div class="pro-table" id="table-a">
          <div class="el-table console-table"><div class="el-table__body-wrapper">
            <table><tbody>
              <tr class="el-table__row" data-row-key="A1"><td><a class="cell-link">A1</a></td></tr>
              <tr class="el-table__row" data-row-key="A2"><td><a class="cell-link">A2</a></td></tr>
            </tbody></table>
          </div></div>
          <div class="pro-pagination">
            <button class="btn-prev">A-</button><button class="btn-next">A+</button>
          </div>
        </div>
        <div class="pro-table" id="table-b">
          <div class="el-table console-table"><div class="el-table__body-wrapper">
            <table><tbody>
              <tr class="el-table__row" data-row-key="B1"><td><a class="cell-link" href="#b1">B1</a></td></tr>
            </tbody></table>
          </div></div>
          <div class="pro-pagination">
            <button class="btn-prev">B-</button><button class="btn-next">B+</button>
          </div>
        </div>
      </div>
    `
    mockVisible('.el-table, tr.el-table__row, a.cell-link, .pro-pagination button')
    const tableA = document.querySelector<HTMLElement>('#table-a')!
    const tbodyA = tableA.querySelector<HTMLTableSectionElement>('tbody')!
    const rowsA = tableA.querySelectorAll<HTMLTableRowElement>('tr.el-table__row')
    const [rowA1, rowA2] = Array.from(rowsA)
    const onNextA = vi.fn()
    const onNextB = vi.fn()
    tableA.querySelector('.btn-next')!.addEventListener('click', onNextA)
    document.querySelector('#table-b .btn-next')!.addEventListener('click', onNextB)

    expect(moveActiveTableRow(1)).toBe(true)
    expect(rowA1?.classList.contains('current-row')).toBe(true)
    expect(triggerPrimaryPagination(1)).toBe(true)
    expect(onNextA).toHaveBeenCalledTimes(1)
    expect(onNextB).not.toHaveBeenCalled()

    // 排序：DOM 行顺序互换，仍按 row-key 跟踪原活动行 A1 并向上移动到 A2
    tbodyA.appendChild(rowA1!)
    expect(moveActiveTableRow(-1)).toBe(true)
    expect(rowA2?.classList.contains('current-row')).toBe(true)
    expect(rowA2?.dataset.kbActive).toBe('true')

    // 活动行被移除后按原位置继续，不抛错也不跳到另一张表
    rowA2?.remove()
    expect(moveActiveTableRow(1)).toBe(true)
    expect(rowA1?.classList.contains('current-row')).toBe(true)
    expect(document.querySelector('#table-b .current-row')).toBeNull()

    // 焦点进入第二张表后，分页只驱动第二张表
    const linkB = document.querySelector<HTMLAnchorElement>('#table-b a.cell-link')!
    linkB.focus()
    expect(triggerPrimaryPagination(1)).toBe(true)
    expect(onNextB).toHaveBeenCalledTimes(1)
    expect(onNextA).toHaveBeenCalledTimes(1)

    // 活动表没有分页按钮时不得回退到另一张表的分页器
    tableA.querySelector('.pro-pagination')?.remove()
    rowA1?.focus()
    expect(triggerPrimaryPagination(1)).toBe(false)
    expect(onNextB).toHaveBeenCalledTimes(1)
    document.body.innerHTML = ''
  })

  it('K04 关闭详情后归还焦点到触发行，原行消失时回到相邻稳定行', () => {
    document.body.innerHTML = `
      <div class="layout-main__content">
        <div class="pro-table">
          <div class="el-table console-table"><div class="el-table__body-wrapper">
            <table><tbody>
              <tr class="el-table__row" data-row-key="R1"><td><a class="cell-link">R1</a></td></tr>
              <tr class="el-table__row" data-row-key="R2"><td><a class="cell-link">R2</a></td></tr>
            </tbody></table>
          </div></div>
        </div>
      </div>
    `
    mockVisible('.el-table, tr.el-table__row, a.cell-link')
    const rows = document.querySelectorAll<HTMLTableRowElement>('tr.el-table__row')
    expect(moveActiveTableRow(1)).toBe(true)
    expect(moveActiveTableRow(1)).toBe(true)
    expect(document.activeElement).toBe(rows[1])
    expect(restoreActiveTableRowFocus()).toBe(true)
    expect(document.activeElement).toBe(rows[1])
    rows[1]?.remove()
    expect(restoreActiveTableRowFocus()).toBe(true)
    expect(document.activeElement).toBe(rows[0])
    document.body.innerHTML = ''
  })

  it('K06 关闭单字符键后字母快捷键静默，组合键仍生效且偏好可恢复', () => {
    const scope = effectScope()
    const onRefresh = vi.fn()
    const onPalette = vi.fn()
    scope.run(() => {
      useKeyboardShortcut({ combo: 'r', handler: onRefresh })
      useKeyboardShortcut({ combo: 'mod+k', allowInInput: true, handler: onPalette })
    })
    try {
      setSingleCharShortcutsEnabled(false)
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'r', bubbles: true, cancelable: true }),
      )
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true, cancelable: true }),
      )
      expect(onRefresh).not.toHaveBeenCalled()
      expect(onPalette).toHaveBeenCalledTimes(1)

      setSingleCharShortcutsEnabled(true)
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'r', bubbles: true, cancelable: true }),
      )
      expect(onRefresh).toHaveBeenCalledTimes(1)
    } finally {
      setSingleCharShortcutsEnabled(true)
      setHoldPeekEnabled(true)
      scope.stop()
    }
  })

  it('Space 快捷键可正确匹配并触发当前行多选', () => {
    document.body.innerHTML = `
      <div class="layout-main__content">
        <div class="pro-table">
          <div class="el-table console-table"><div class="el-table__body-wrapper">
            <table><tbody><tr class="el-table__row" data-row-key="S1">
              <td class="el-table-column--selection"><input type="checkbox" id="space-check" /></td>
              <td>S1</td>
            </tr></tbody></table>
          </div></div>
        </div>
      </div>
    `
    mockVisible('.el-table, tr.el-table__row, input')
    const onCheck = vi.fn()
    document.querySelector('#space-check')!.addEventListener('click', onCheck)
    expect(moveActiveTableRow(1)).toBe(true)
    const scope = effectScope()
    scope.run(() => {
      useKeyboardShortcut({ combo: ' ', handler: () => toggleActiveTableRowSelection() })
    })
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }),
    )
    expect(onCheck).toHaveBeenCalledTimes(1)
    expect(singleCharShortcutsEnabled.value).toBe(true)
    scope.stop()
    document.body.innerHTML = ''
  })

  it('对话框关闭后输入失焦可退出表格输入态', () => {
    document.body.innerHTML = `
      <div class="layout-main__content"><input id="search-input" /></div>
    `
    const input = document.querySelector<HTMLInputElement>('#search-input')!
    input.focus()
    expect(blurActiveMainInput()).toBe(true)
    expect(document.activeElement).not.toBe(input)
    document.body.innerHTML = ''
  })
})
