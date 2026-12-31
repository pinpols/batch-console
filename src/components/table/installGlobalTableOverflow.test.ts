// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import {
  attachTableOverflowObserver,
  isPlainTextTableCell,
  scanTablePlainTextOverflow,
} from './installGlobalTableOverflow'
import {
  closeGlobalTableTextPopover,
  globalTableTextPopoverState,
  openGlobalTableTextPopover,
} from './tableTextPopoverBus'
import GlobalTableTextPopover from './GlobalTableTextPopover.vue'

vi.mock('vue-router', () => ({
  useRoute: () => ({ fullPath: '/jobs' }),
}))

vi.mock('@/composables/useCopy', () => ({
  useCopy: () => ({ copy: vi.fn().mockResolvedValue(true) }),
}))

const testI18n = createI18n({
  legacy: false,
  locale: 'zh-CN',
  messages: {
    'zh-CN': {
      common: {
        copy: '复制',
        copied: '已复制',
        viewFullValue: '查看完整内容',
        charCount: '{n} 字符',
        structuredView: '结构化',
        rawText: '原文',
      },
    },
  },
})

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
    // 遥测红线：aria-label 禁止包含业务原文，只含列名与固定动作文案
    const ariaLabel = plainLongCell.getAttribute('aria-label') ?? ''
    expect(ariaLabel).toContain('详细说明')
    expect(ariaLabel).not.toContain('超长业务说明内容')

    // 未溢出的纯文本列仍设单行防撑高，但不挂按钮角色
    expect(plainShortCell.dataset.tableTextCell).toBe('plain')
    expect(plainShortCell.dataset.tableTextTruncated).toBeUndefined()
    expect(plainShortCell.getAttribute('role')).toBeNull()
  })

  it('点击或回车激活被截断单元格时打开全局共享浮层并自动带入表头列名，再次点击收起且释放 anchor', () => {
    const { table, plainLongCell } = buildMockElTable()
    cleanup = attachTableOverflowObserver(table)
    scanTablePlainTextOverflow(table)

    plainLongCell.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(globalTableTextPopoverState.visible).toBe(true)
    expect(globalTableTextPopoverState.anchor).toBe(plainLongCell)
    expect(globalTableTextPopoverState.title).toBe('详细说明')
    expect(globalTableTextPopoverState.text).toContain('超长业务说明内容')

    // 再次点击同一单元格收起浮层并立即释放 anchor 引用
    plainLongCell.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(globalTableTextPopoverState.visible).toBe(false)
    expect(globalTableTextPopoverState.anchor).toBeNull()

    // 键盘 Enter 同样可打开
    plainLongCell.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(globalTableTextPopoverState.visible).toBe(true)

    // 表格卸载清理时自动关闭并释放 anchor
    cleanup()
    cleanup = undefined
    expect(globalTableTextPopoverState.visible).toBe(false)
    expect(globalTableTextPopoverState.anchor).toBeNull()
  })

  it('捕获阶段拦截截断单元格点击以阻断 @row-click，非截断单元格仍正常触发行点击', () => {
    const { table, plainLongCell, plainShortCell } = buildMockElTable()
    const row = table.querySelector<HTMLElement>('tr.el-table__row')!
    const onRowClick = vi.fn()
    row.addEventListener('click', onRowClick)

    cleanup = attachTableOverflowObserver(table)
    scanTablePlainTextOverflow(table)

    // 点击被截断单元格：只弹浮层，不触发行点击
    plainLongCell.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(globalTableTextPopoverState.visible).toBe(true)
    expect(onRowClick).not.toHaveBeenCalled()

    // 点击未截断单元格：正常冒泡触发行点击
    plainShortCell.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(onRowClick).toHaveBeenCalledTimes(1)
  })

  it('GlobalTableTextPopover 响应捕获阶段外部滚动与 focusout 收起并释放 anchor，内部滚动不误关', async () => {
    const { table, plainLongCell } = buildMockElTable()
    const outsideButton = document.createElement('button')
    document.body.appendChild(outsideButton)

    const wrapper = mount(GlobalTableTextPopover, {
      global: {
        plugins: [testI18n],
        stubs: {
          ElPopover: {
            props: ['visible'],
            template: '<div class="el-popper" v-if="visible"><slot /></div>',
          },
          ElIcon: { template: '<span><slot /></span>' },
        },
      },
    })

    openGlobalTableTextPopover({
      anchor: plainLongCell,
      text: '很长的详细说明文本',
      title: '详细说明',
    })
    await wrapper.vm.$nextTick()
    expect(globalTableTextPopoverState.visible).toBe(true)

    // 浮层内部正文滚动不关闭浮层
    const bodyEl = wrapper.get('.text-inspect-card__body').element
    bodyEl.dispatchEvent(new Event('scroll', { bubbles: false }))
    expect(globalTableTextPopoverState.visible).toBe(true)

    // 表格容器滚动（不冒泡，依赖捕获阶段监听）关闭浮层并释放 anchor
    const bodyWrapper = table.querySelector<HTMLElement>('.el-table__body-wrapper')!
    bodyWrapper.dispatchEvent(new Event('scroll', { bubbles: false }))
    expect(globalTableTextPopoverState.visible).toBe(false)
    expect(globalTableTextPopoverState.anchor).toBeNull()

    // focusout 离开浮层与锚点时收起并释放 anchor
    openGlobalTableTextPopover({
      anchor: plainLongCell,
      text: '很长的详细说明文本',
      title: '详细说明',
    })
    await wrapper.vm.$nextTick()
    const panel = wrapper.get('.el-popper > div')
    await panel.trigger('focusout', { relatedTarget: outsideButton })
    expect(globalTableTextPopoverState.visible).toBe(false)
    expect(globalTableTextPopoverState.anchor).toBeNull()

    wrapper.unmount()
  })
})
