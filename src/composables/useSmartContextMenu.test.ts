// @vitest-environment jsdom
import { describe, expect, it, afterEach } from 'vitest'
import {
  clampMenuPosition,
  mergeQuoteIntoPrompt,
  resolveContextMenuTarget,
  shouldBypassSmartContextMenu,
} from './useSmartContextMenu'

function makeMouseEvent(target: EventTarget | null, init: MouseEventInit = {}): MouseEvent {
  const event = new MouseEvent('contextmenu', init)
  Object.defineProperty(event, 'target', { value: target, configurable: true })
  return event
}

describe('useSmartContextMenu', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    window.getSelection()?.removeAllRanges()
  })

  it('仅 Shift+右键与 data-native-contextmenu 放行原生菜单，输入框也接入统一菜单', () => {
    const div = document.createElement('div')
    const input = document.createElement('input')
    input.value = '2026-12-18'
    const nativeZone = document.createElement('div')
    nativeZone.setAttribute('data-native-contextmenu', '')
    const nativeChild = document.createElement('span')
    nativeZone.appendChild(nativeChild)

    document.body.append(div, input, nativeZone)

    expect(shouldBypassSmartContextMenu(makeMouseEvent(div, { shiftKey: true }))).toBe(true)
    expect(shouldBypassSmartContextMenu(makeMouseEvent(nativeChild))).toBe(true)
    expect(shouldBypassSmartContextMenu(makeMouseEvent(input))).toBe(false)
    expect(shouldBypassSmartContextMenu(makeMouseEvent(div))).toBe(false)

    const passwordInput = document.createElement('input')
    passwordInput.type = 'password'
    const overlayMask = document.createElement('div')
    overlayMask.className = 'el-overlay-dialog'
    document.body.append(passwordInput, overlayMask)
    expect(shouldBypassSmartContextMenu(makeMouseEvent(passwordInput))).toBe(true)
    expect(shouldBypassSmartContextMenu(makeMouseEvent(overlayMask))).toBe(true)

    const editResult = resolveContextMenuTarget(makeMouseEvent(input))
    expect(editResult.kind).toBe('editable')
    expect(editResult.editableEl).toBe(input)
  })

  it('按目标智能识别链接、表格单元格与常规页面', () => {
    const link = document.createElement('a')
    link.href = 'https://example.com/jobs/123'
    link.textContent = 'JOB_001'
    document.body.appendChild(link)

    const linkResult = resolveContextMenuTarget(makeMouseEvent(link))
    expect(linkResult.kind).toBe('link')
    expect(linkResult.href).toBe('https://example.com/jobs/123')

    const td = document.createElement('div')
    td.className = 'el-table__cell'
    const cell = document.createElement('div')
    cell.className = 'cell'
    cell.textContent = '  TRACE-9981  '
    td.appendChild(cell)
    document.body.appendChild(td)

    const cellResult = resolveContextMenuTarget(makeMouseEvent(cell))
    expect(cellResult.kind).toBe('cell')
    expect(cellResult.cellText).toBe('TRACE-9981')
    expect(cellResult.contextSnippet).toContain('TRACE-9981')

    const section = document.createElement('section')
    const h3 = document.createElement('h3')
    h3.textContent = '维护窗口'
    const alert = document.createElement('div')
    alert.className = 'el-alert'
    alert.textContent = '写操作已冻结'
    section.append(h3, alert)
    document.body.appendChild(section)

    const regionResult = resolveContextMenuTarget(makeMouseEvent(alert))
    expect(regionResult.areaLabel).toBe('维护窗口')
    expect(regionResult.contextSnippet).toBe('写操作已冻结')

    const kpiCard = document.createElement('div')
    kpiCard.className = 'usage-kpi'
    const kpiLabel = document.createElement('span')
    kpiLabel.className = 'usage-kpi__label'
    kpiLabel.textContent = '总耗时'
    const kpiValue = document.createElement('strong')
    kpiValue.textContent = '0 ms'
    kpiCard.append(kpiLabel, kpiValue)
    document.body.appendChild(kpiCard)

    const kpiResult = resolveContextMenuTarget(makeMouseEvent(kpiValue))
    expect(kpiResult.areaLabel).toBe('总耗时')
    expect(kpiResult.contextSnippet).toContain('0 ms')

    const blank = document.createElement('div')
    document.body.appendChild(blank)
    expect(resolveContextMenuTarget(makeMouseEvent(blank)).kind).toBe('page')
  })

  it('clampMenuPosition 防止菜单在视口右下边缘溢出', () => {
    expect(clampMenuPosition(100, 120, 220, 300, 1440, 900)).toEqual({ left: 100, top: 120 })
    expect(clampMenuPosition(1400, 860, 220, 300, 1440, 900)).toEqual({ left: 1212, top: 592 })
    expect(clampMenuPosition(-10, -5, 220, 300, 1440, 900)).toEqual({ left: 8, top: 8 })
  })

  it('mergeQuoteIntoPrompt 在用户输入存在时保留问题并附带引用，空输入时使用默认分析文案', () => {
    expect(
      mergeQuoteIntoPrompt('为什么是0？', '总耗时 0 ms', '用量与容量 · 总耗时', 'fallback'),
    ).toBe('[用量与容量 · 总耗时]\n> 总耗时 0 ms\n\n为什么是0？')
    expect(mergeQuoteIntoPrompt('  ', '总耗时 0 ms', '用量与容量 · 总耗时', 'fallback')).toBe(
      'fallback',
    )
    expect(mergeQuoteIntoPrompt('你好', undefined, '用量与容量', 'fallback')).toBe('你好')
  })

  it('带 data-native-contextmenu 容器的密码框在隐藏与明文切换两种状态下均放行原生右键菜单', () => {
    const fields = ['current-password', 'new-password', 'confirm-password']
    for (const fieldName of fields) {
      const container = document.createElement('div')
      container.setAttribute('data-native-contextmenu', '')
      const input = document.createElement('input')
      input.name = fieldName
      input.type = 'password'
      container.appendChild(input)
      document.body.appendChild(container)

      expect(shouldBypassSmartContextMenu(makeMouseEvent(input)), `${fieldName} masked`).toBe(true)

      // 切换显示明文后（type="text"）仍由容器标记放行原生菜单
      input.type = 'text'
      expect(shouldBypassSmartContextMenu(makeMouseEvent(input)), `${fieldName} revealed`).toBe(
        true,
      )
    }
  })
})
