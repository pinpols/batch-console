// @vitest-environment jsdom
import { effectScope } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import {
  formatShortcutLabel,
  formatShortcutTokens,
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
})
