// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { captureActiveElement, focusIfConnected } from './mobileFocus'

afterEach(() => {
  document.body.innerHTML = ''
})

describe('mobileFocus', () => {
  it('捕获当前焦点，并且只在元素仍连接时恢复焦点', () => {
    const button = document.createElement('button')
    const detached = document.createElement('button')
    document.body.appendChild(button)
    button.focus()
    expect(captureActiveElement()).toBe(button)

    expect(focusIfConnected(detached)).toBe(false)
    expect(focusIfConnected(button)).toBe(true)
    expect(document.activeElement).toBe(button)
    expect(focusIfConnected(null)).toBe(false)
  })
})
