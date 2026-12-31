// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  attachTableOverflowObserver,
  isPlainTextTableCell,
  scanTablePlainTextOverflow,
} from './installGlobalTableOverflow'
import { closeGlobalTableTextPopover, globalTableTextPopoverState } from './tableTextPopoverBus'

function buildMockElTable(): {
  table: HTMLElement
  plainLongCell: HTMLElement
  plainShortCell: HTMLElement
  tagCell: HTMLElement
  stackedCell: HTMLElement
  copyableCell: HTMLElement
} {
  const table = document.createElement('div')
  table.className = 'el-table'
  table.innerHTML = `
    <div class="el-table__header-wrapper">
      <table class="el-table__header">
        <thead>
          <tr>
            <th class="el-table__cell el-table_1_column_1"><div class="cell">详细说明</div></th>
            <th class="el-table__cell el-table_1_column_2"><div class="cell">简述</div></th>
            <th class="el-table__cell el-table_1_column_3"><div class="cell">状态</div></th>
            <th class="el-table__cell el-table_1_column_4"><div class="cell">名称</div></th>
            <th class="el-table__cell el-table_1_column_5"><div class="cell">编码</div></th>
          </tr>
        </thead>
      </table>
    </div>
    <div class="el-table__body-wrapper">
      <table class="el-table__body">
        <tbody>
          <tr class="el-table__row">
            <td class="el-table__cell el-table_1_column_1"><div class="cell">这是一段超过列宽的超长业务说明内容，用来验证自动单行省略与点击浮层预览。</div></td>
            <td class="el-table__cell el-table_1_column_2"><div class="cell">短文本</div></td>
            <td class="el-table__cell el-table_1_column_3"><div class="cell"><span class="el-tag">已启用</span></div></td>
            <td class="el-table__cell el-table_1_column_4"><div class="cell"><div>主标题</div><div>副说明</div></div></td>
            <td class="el-table__cell el-table_1_column_5"><div class="cell"><span class="copyable-text">JOB_001</span></div></td>
          </tr>
        </tbody>
      </table>
    </div>
  `
  document.body.appendChild(table)
  const cells = table.querySelectorAll<HTMLElement>('.el-table__body td > .cell')
  const [plainLongCell, plainShortCell, tagCell, stackedCell, copyableCell] = Array.from(cells)
  Object.defineProperty(plainLongCell, 'clientWidth', { configurable: true, get: () => 120 })
  Object.defineProperty(plainLongCell, 'scrollWidth', { configurable: true, get: () => 420 })
  Object.defineProperty(plainShortCell, 'clientWidth', { configurable: true, get: () => 120 })
  Object.defineProperty(plainShortCell, 'scrollWidth', { configurable: true, get: () => 48 })
  return { table, plainLongCell, plainShortCell, tagCell, stackedCell, copyableCell }
}

describe('installGlobalTableOverflow 全局表格长文本接管', () => {
  let cleanup: (() => void) | undefined

  beforeEach(() => {
    closeGlobalTableTextPopover(false)
    globalTableTextPopoverState.anchor = null
    globalTableTextPopoverState.text = ''
    globalTableTextPopoverState.title = ''
  })

  afterEach(() => {
    cleanup?.()
    cleanup = undefined
    document.body.innerHTML = ''
  })

  it('仅接管纯文本单元格，自动跳过标签、多行堆叠和 CopyableText 列', () => {
    const { table, plainLongCell, plainShortCell, tagCell, stackedCell, copyableCell } =
      buildMockElTable()

    expect(isPlainTextTableCell(plainLongCell)).toBe(true)
    expect(isPlainTextTableCell(plainShortCell)).toBe(true)
    expect(isPlainTextTableCell(tagCell)).toBe(false)
    expect(isPlainTextTableCell(stackedCell)).toBe(false)
    expect(isPlainTextTableCell(copyableCell)).toBe(false)

    scanTablePlainTextOverflow(table)

    expect(plainLongCell.dataset.tableTextCell).toBe('plain')
    expect(plainLongCell.dataset.tableTextTruncated).toBe('true')
    expect(plainLongCell.getAttribute('role')).toBe('button')
    expect(plainLongCell.getAttribute('tabindex')).toBe('0')

    // 未溢出的纯文本列仍设单行防撑高，但不挂按钮角色
    expect(plainShortCell.dataset.tableTextCell).toBe('plain')
    expect(plainShortCell.dataset.tableTextTruncated).toBeUndefined()
    expect(plainShortCell.getAttribute('role')).toBeNull()
  })

  it('点击或回车激活被截断单元格时打开全局共享浮层并自动带入表头列名，再次点击收起', () => {
    const { table, plainLongCell } = buildMockElTable()
    cleanup = attachTableOverflowObserver(table)
    scanTablePlainTextOverflow(table)

    plainLongCell.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(globalTableTextPopoverState.visible).toBe(true)
    expect(globalTableTextPopoverState.anchor).toBe(plainLongCell)
    expect(globalTableTextPopoverState.title).toBe('详细说明')
    expect(globalTableTextPopoverState.text).toContain('超长业务说明内容')

    // 再次点击同一单元格收起浮层
    plainLongCell.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(globalTableTextPopoverState.visible).toBe(false)

    // 键盘 Enter 同样可打开
    plainLongCell.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(globalTableTextPopoverState.visible).toBe(true)
  })
})
