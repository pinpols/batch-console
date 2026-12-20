// @vitest-environment jsdom
import { effectScope } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import {
  formatShortcutLabel,
  formatShortcutTokens,
  moveActiveTableRow,
  openActiveTableRow,
  submitActiveFormOverlay,
  useKeyboardShortcut,
} from './useKeyboardShortcuts'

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
