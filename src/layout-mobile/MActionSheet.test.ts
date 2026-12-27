// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { i18n } from '@/locales'
import { presentActionMenu, presentActionSheet } from './MActionSheet'

describe('MActionSheet', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    document.body.innerHTML = ''
  })

  afterEach(() => {
    vi.runOnlyPendingTimers()
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('uses active i18n defaults and supports Escape dismissal', async () => {
    const prevLocale = i18n.global.locale.value
    i18n.global.locale.value = 'en-US'
    try {
      const pending = presentActionSheet({ title: 'Confirm action', confirmStyle: 'destructive' })
      const dialog = document.querySelector<HTMLElement>('.m-action-sheet')
      expect(dialog?.getAttribute('role')).toBe('dialog')
      expect(dialog?.getAttribute('aria-modal')).toBe('true')
      expect(dialog?.getAttribute('aria-labelledby')).toBeTruthy()
      const buttons = Array.from(
        document.querySelectorAll<HTMLButtonElement>('.m-action-sheet__btn'),
      )
      expect(buttons.map((b) => b.textContent)).toEqual([
        i18n.global.t('common.confirm'),
        i18n.global.t('common.cancel'),
      ])
      // 破坏性确认默认聚焦取消键
      expect(document.activeElement).toBe(buttons[1])

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      vi.advanceTimersByTime(250)
      await expect(pending).resolves.toBe(false)
      expect(document.querySelector('.m-action-sheet')).toBeNull()
      expect(document.querySelector('.m-action-sheet-backdrop')).toBeNull()
    } finally {
      i18n.global.locale.value = prevLocale
    }
  })

  it('cleans up previous sheet and backdrop and resolves false when opened concurrently', async () => {
    const first = presentActionSheet({ title: 'First' })
    const second = presentActionSheet({ title: 'Second' })

    await expect(first).resolves.toBe(false)
    expect(document.querySelectorAll('.m-action-sheet')).toHaveLength(1)
    expect(document.querySelectorAll('.m-action-sheet-backdrop')).toHaveLength(1)

    document.querySelector<HTMLButtonElement>('.m-action-sheet__btn--default')!.click()
    vi.advanceTimersByTime(250)
    await expect(second).resolves.toBe(true)
    expect(document.querySelectorAll('.m-action-sheet')).toHaveLength(0)
    expect(document.querySelectorAll('.m-action-sheet-backdrop')).toHaveLength(0)
  })

  it('关闭后归还焦点给触发按钮，重复打开释放旧监听', async () => {
    const trigger = document.createElement('button')
    document.body.appendChild(trigger)
    trigger.focus()
    const pending = presentActionSheet({ title: 'Restore focus' })
    document.querySelector<HTMLButtonElement>('.m-action-sheet__btn--default')!.click()
    vi.advanceTimersByTime(250)
    await expect(pending).resolves.toBe(true)
    expect(document.activeElement).toBe(trigger)

    const reopened = presentActionSheet({ title: 'Reopened' })
    document.querySelector<HTMLButtonElement>('.m-action-sheet__btn--default')!.click()
    vi.advanceTimersByTime(250)
    await expect(reopened).resolves.toBe(true)
    expect(document.activeElement).toBe(trigger)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(document.querySelector('.m-action-sheet')).toBeNull()
  })

  it('presentActionMenu 支持多操作选项、危险态聚焦取消键与返回选中 id', async () => {
    const pending = presentActionMenu({
      title: '更多操作',
      items: [
        { id: 'silence', label: '静默 1 小时' },
        { id: 'close', label: '关闭告警', style: 'destructive' },
      ],
    })

    const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('.m-action-sheet__btn'))
    expect(buttons.map((b) => b.textContent)).toEqual([
      '静默 1 小时',
      '关闭告警',
      i18n.global.t('common.cancel'),
    ])
    // 含破坏性操作时默认聚焦取消键
    expect(document.activeElement).toBe(buttons[2])

    buttons[1].click()
    vi.advanceTimersByTime(250)
    await expect(pending).resolves.toBe('close')
    expect(document.querySelector('.m-action-sheet')).toBeNull()
  })
})
