// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import TableTextCell from './TableTextCell.vue'

const copy = vi.hoisted(() => vi.fn())
const hide = vi.hoisted(() => vi.fn())
vi.mock('@/composables/useCopy', () => ({ useCopy: () => ({ copy }) }))

const i18n = createI18n({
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
        clickToInspect: '点击查看完整内容',
      },
    },
  },
})

function mountCell(props: Record<string, unknown>) {
  return mount(TableTextCell, {
    props,
    global: {
      plugins: [i18n],
      stubs: {
        ElPopover: {
          name: 'ElPopover',
          props: ['width', 'popperClass'],
          setup(_props, { expose }) {
            expose({ hide })
          },
          template:
            '<div class="stub-popover" :data-width="width"><slot name="reference" /><div class="el-popper"><slot /></div></div>',
        },
        ElIcon: { template: '<span><slot /></span>' },
      },
    },
  })
}

describe('TableTextCell 统一表格长文本组件', () => {
  beforeEach(() => {
    copy.mockReset()
    hide.mockReset()
  })

  it('空值显示默认占位符，不挂载交互浮层', () => {
    const wrapper = mountCell({ text: '' })
    expect(wrapper.text()).toBe('—')
    expect(wrapper.find('.stub-popover').exists()).toBe(false)
  })

  it('JSON 文本在单元格内渲染精简键值摘要 + 角标，浮层内默认结构化清单并可切换原文与复制', async () => {
    const json = '{"jobCode":"TB_IMPORT","status":"FAILED","retryMax":3,"queue":"q-main"}'
    const wrapper = mountCell({ text: json, title: '执行摘要' })

    expect(wrapper.find('.table-text-cell__summary').text()).toContain('jobCode: TB_IMPORT')
    expect(wrapper.find('.table-text-cell__more').text()).toBe('+2')
    // 浮层宽度严格受控（数字像素，绝不吃满整屏）
    const width = Number(wrapper.get('.stub-popover').attributes('data-width'))
    expect(width).toBeGreaterThanOrEqual(320)
    expect(width).toBeLessThanOrEqual(520)

    // 默认结构化 Key-Value 视图
    expect(wrapper.findAll('.text-inspect-kv__row')).toHaveLength(4)
    expect(wrapper.find('.text-inspect-card__title').text()).toBe('执行摘要')

    // 切换至原文 JSON 视图并复制
    const buttons = wrapper.findAll('.text-inspect-card__btn')
    await buttons[0].trigger('click')
    expect(wrapper.find('.text-inspect-card__body--code').text()).toContain(
      '"jobCode": "TB_IMPORT"',
    )
    await buttons[1].trigger('click')
    expect(copy).toHaveBeenCalledOnce()
  })

  it('错误码 + 堆栈自动在单元格拆分为错误码徽章 + 首行摘要，浮层独立呈现堆栈代码区', () => {
    const errText = '[TIMEOUT] Upstream did not respond\n  at DispatchWorker.call(Dispatch.java:88)'
    const wrapper = mountCell({ text: errText, title: '错误信息' })

    expect(wrapper.find('.table-text-cell__code-chip').text()).toBe('TIMEOUT')
    expect(wrapper.find('.table-text-cell__summary').text()).toBe('Upstream did not respond')
    expect(wrapper.find('.text-inspect-error__code').text()).toBe('TIMEOUT')
    expect(wrapper.find('.text-inspect-error__detail').text()).toContain('DispatchWorker.call')
  })

  it('路径在 auto 模式下自动启用纯 CSS 中间省略保留末尾文件名', () => {
    const wrapper = mountCell({
      text: 's3://batch-prod/tenant-a/2026-12-31/reconcile_statement.csv',
    })

    expect(wrapper.find('.table-text-cell__start').text()).toBe(
      's3://batch-prod/tenant-a/2026-12-31',
    )
    expect(wrapper.find('.table-text-cell__end').text()).toBe('/reconcile_statement.csv')
  })

  it('未溢出的短文本保持安静纯文本，不渲染交互按钮或浮层', () => {
    const wrapper = mountCell({ text: '普通短说明' })
    expect(wrapper.find('.stub-popover').exists()).toBe(false)
    expect(wrapper.find('[role="button"]').exists()).toBe(false)
  })
})
