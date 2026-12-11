// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import TablePagerBar from './TablePagerBar.vue'

describe('TablePagerBar', () => {
  const stubs = {
    ElPagination: {
      props: ['total', 'pageSize', 'currentPage', 'layout'],
      template:
        '<div class="el-pagination" :data-total="total" :data-size="pageSize" :data-layout="layout" />',
    },
  }

  it('0 条或单页数据时默认常驻显示右下角分页条，保持页面结构不跳跃', () => {
    const emptyWrapper = mount(TablePagerBar, {
      props: { page: 1, pageSize: 15, total: 0 },
      global: { stubs },
    })
    expect(emptyWrapper.find('.table-pager-bar').isVisible()).toBe(true)

    const fewWrapper = mount(TablePagerBar, {
      props: { page: 1, pageSize: 15, total: 5 },
      global: { stubs },
    })
    expect(fewWrapper.find('.table-pager-bar').isVisible()).toBe(true)
  })

  it('显式传 hideWhenSinglePage=true 时仍按单页隐藏', () => {
    const wrapper = mount(TablePagerBar, {
      props: { page: 1, pageSize: 15, total: 5, hideWhenSinglePage: true },
      global: { stubs },
    })
    expect(wrapper.find('.table-pager-bar').isVisible()).toBe(false)
  })

  it('固定页大小（仅单档 pageSizes）时自动收起条数下拉与跳页', () => {
    const fixed = mount(TablePagerBar, {
      props: { page: 1, pageSize: 10, pageSizes: [10], total: 25 },
      global: { stubs },
    })
    expect(fixed.find('.el-pagination').attributes('data-layout')).toBe('total, prev, pager, next')

    const standard = mount(TablePagerBar, {
      props: { page: 1, pageSize: 15, total: 25 },
      global: { stubs },
    })
    expect(standard.find('.el-pagination').attributes('data-layout')).toBe(
      'total, sizes, prev, pager, next, jumper',
    )
  })
})
