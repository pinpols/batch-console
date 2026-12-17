// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { patchSanitizedHtml } from './safeDomPatch'

describe('patchSanitizedHtml', () => {
  it('流式增量更新表格与段落时复用既有 DOM 节点引用，仅原地更新尾部变化', () => {
    const container = document.createElement('div')
    patchSanitizedHtml(
      container,
      '<table><tbody><tr><td>row-1</td></tr></tbody></table><p>正在分析</p>',
    )
    const tableEl = container.querySelector('table')
    const firstRow = container.querySelector('tr')
    const paraEl = container.querySelector('p')

    patchSanitizedHtml(
      container,
      '<table><tbody><tr><td>row-1</td></tr><tr><td>row-2</td></tr></tbody></table><p>正在分析根因</p>',
    )

    expect(container.querySelector('table')).toBe(tableEl)
    expect(container.querySelector('tr')).toBe(firstRow)
    expect(container.querySelectorAll('tr')).toHaveLength(2)
    expect(container.querySelector('p')).toBe(paraEl)
    expect(paraEl?.textContent).toBe('正在分析根因')
  })

  it('经过 DOMPurify 净化，阻断 script 与内联事件属性', () => {
    const container = document.createElement('div')
    patchSanitizedHtml(
      container,
      '<p onclick="alert(1)">安全正文</p><script>window.__xss=1</script>',
    )
    expect(container.querySelector('script')).toBeNull()
    expect(container.querySelector('p')?.getAttribute('onclick')).toBeNull()
    expect(container.textContent).toBe('安全正文')
  })

  it('空值时清空容器', () => {
    const container = document.createElement('div')
    patchSanitizedHtml(container, '<p>hello</p>')
    patchSanitizedHtml(container, '')
    expect(container.innerHTML).toBe('')
  })
})
