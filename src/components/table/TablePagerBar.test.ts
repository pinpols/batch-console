// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import TablePagerBar from './TablePagerBar.vue'

describe('TablePagerBar', () => {
  const stubs = {
    ElPagination: {
      props: ['total', 'pageSize', 'currentPage'],
      template: '<div class="el-pagination" :data-total="total" :data-size="pageSize" />',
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
})
