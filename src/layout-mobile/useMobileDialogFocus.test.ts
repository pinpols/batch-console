// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { useMobileDialogFocus } from './useMobileDialogFocus'

vi.mock('tabbable', async (importOriginal) => {
  const actual = await importOriginal<typeof import('tabbable')>()
  return {
    ...actual,
    tabbable: (container: HTMLElement) => actual.tabbable(container, { displayCheck: 'none' }),
  }
})

let root: HTMLDivElement
let dialog: HTMLDivElement
let opener: HTMLButtonElement
let close: HTMLButtonElement
let action: HTMLButtonElement
let scope: ReturnType<typeof effectScope>

beforeEach(() => {
  scope = effectScope()
  root = document.createElement('div')
  dialog = document.createElement('div')
  opener = document.createElement('button')
  close = document.createElement('button')
  action = document.createElement('button')
  dialog.tabIndex = -1
  dialog.append(close, action)
  root.append(opener, dialog)
  document.body.append(root)
})

afterEach(() => {
  scope.stop()
  root.remove()
})

describe('移动弹层键盘焦点', () => {
  it('打开后聚焦弹层，关闭后焦点归还给触发按钮', async () => {
    const isOpen = ref(false)
    scope.run(() =>
      useMobileDialogFocus(
        () => isOpen.value,
        ref(dialog),
        () => opener,
      ),
    )
    opener.focus()

    isOpen.value = true
    await nextTick()
    expect(document.activeElement).toBe(dialog)

    isOpen.value = false
    await nextTick()
    expect(document.activeElement).toBe(opener)
  })

  it('重复打开关闭都归还焦点，作用域停止后不再接管焦点', async () => {
    const localScope = effectScope()
    const localDialog = document.createElement('div')
    localDialog.tabIndex = -1
    const localOpener = document.createElement('button')
    document.body.append(localOpener, localDialog)
    const isOpen = ref(false)
    localScope.run(() =>
      useMobileDialogFocus(
        () => isOpen.value,
        ref(localDialog),
        () => localOpener,
      ),
    )
    try {
      localOpener.focus()
      for (let i = 0; i < 2; i++) {
        isOpen.value = true
        await nextTick()
        expect(document.activeElement).toBe(localDialog)
        isOpen.value = false
        await nextTick()
        expect(document.activeElement).toBe(localOpener)
      }
      localScope.stop()
      localOpener.focus()
      isOpen.value = true
      await nextTick()
      expect(document.activeElement).toBe(localOpener)
    } finally {
      localScope.stop()
      localOpener.remove()
      localDialog.remove()
    }
  })

  it('在可用按钮间循环，并在没有可用按钮时将焦点留在弹层', () => {
    const { onTab } = scope.run(() =>
      useMobileDialogFocus(
        () => true,
        ref(dialog),
        () => opener,
      ),
    )!
    dialog.focus()

    const backward = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      cancelable: true,
    })
    onTab(backward)
    expect(backward.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(action)

    const forward = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true })
    onTab(forward)
    expect(forward.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(close)

    close.setAttribute('aria-disabled', 'true')
    action.disabled = true
    const noControls = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true })
    onTab(noControls)
    expect(noControls.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(dialog)
  })
})
