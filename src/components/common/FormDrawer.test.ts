// @vitest-environment jsdom

import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import FormDrawer from './FormDrawer.vue'

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))

const confirmMock = vi.hoisted(() => vi.fn())
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessageBox: { confirm: confirmMock },
}))

// 只保留 el-drawer 的 header / default / footer 插槽与 size、before-close 契约
const ElDrawerStub = defineComponent({
  name: 'ElDrawer',
  props: {
    modelValue: Boolean,
    size: [String, Number],
    beforeClose: Function,
    closeOnClickModal: Boolean,
  },
  setup(props, { slots }) {
    return () =>
      props.modelValue
        ? h('div', { class: 'drawer-stub', 'data-size': String(props.size) }, [
            h('div', { class: 'stub-header' }, slots.header?.({ titleId: 't1', titleClass: 'tc' })),
            h('div', { class: 'stub-body' }, slots.default?.()),
            h('div', { class: 'stub-footer' }, slots.footer?.()),
          ])
        : null
  },
})

const ElButtonStub = defineComponent({
  name: 'ElButton',
  props: { type: String, loading: Boolean, disabled: Boolean, icon: [Object, Function, String] },
  emits: ['click'],
  setup(props, { slots, emit }) {
    return () =>
      h(
        'button',
        {
          class: ['btn', props.type ? `btn--${props.type}` : 'btn--default'],
          'data-has-icon': props.icon ? 'true' : 'false',
          disabled: props.disabled || props.loading,
          onClick: () => emit('click'),
        },
        slots.default?.(),
      )
  },
})

function mountDrawer(props: Record<string, unknown> = {}, slots: Record<string, string> = {}) {
  return mount(FormDrawer, {
    props: { visible: true, title: '新增 Webhook', ...props },
    slots: { default: '<div class="field">body</div>', ...slots },
    global: { stubs: { ElDrawer: ElDrawerStub, ElButton: ElButtonStub } },
  })
}

describe('FormDrawer', () => {
  it('标题、说明和正文都在抽屉内，默认中档宽度', () => {
    const wrapper = mountDrawer({ description: '回调地址需可从平台访问' })
    expect(wrapper.find('.stub-header').text()).toContain('新增 Webhook')
    expect(wrapper.find('.stub-header').text()).toContain('回调地址需可从平台访问')
    expect(wrapper.find('.field').exists()).toBe(true)
    expect(wrapper.find('.drawer-stub').attributes('data-size')).toBe('var(--drawer-w-md)')
  })

  it('宽度只接受三档流体 token', () => {
    expect(mountDrawer({ size: 'sm' }).find('.drawer-stub').attributes('data-size')).toBe(
      'var(--drawer-w-sm)',
    )
    expect(mountDrawer({ size: 'lg' }).find('.drawer-stub').attributes('data-size')).toBe(
      'var(--drawer-w-lg)',
    )
  })

  it('取消在前、主操作在后；主操作默认不附加图标，点主操作发出 submit', async () => {
    const wrapper = mountDrawer({ submitText: '创建' })
    const buttons = wrapper.findAll('.stub-footer button')
    expect(buttons.map((b) => b.text())).toEqual(['common.cancel', '创建'])
    expect(buttons[1].attributes('data-has-icon')).toBe('false')
    await buttons[1].trigger('click')
    expect(wrapper.emitted('submit')).toHaveLength(1)
  })

  it('保存中不重复提交，也不能关闭', async () => {
    const wrapper = mountDrawer({ saving: true })
    const [cancel, submit] = wrapper.findAll('.stub-footer button')
    expect(cancel.attributes('disabled')).toBeDefined()
    expect(submit.attributes('disabled')).toBeDefined()
    // 直接调用组件对外暴露的提交入口也被拦截
    ;(wrapper.vm as unknown as { submit: () => void }).submit()
    expect(wrapper.emitted('submit')).toBeUndefined()

    const drawer = wrapper.findComponent(ElDrawerStub)
    let closed = false
    ;(drawer.props('beforeClose') as (done: () => void) => void)(() => {
      closed = true
    })
    expect(closed).toBe(false)
  })

  it('点取消关闭抽屉并发出 cancel', async () => {
    const wrapper = mountDrawer()
    await wrapper.findAll('.stub-footer button')[0].trigger('click')
    expect(wrapper.emitted('update:visible')?.[0]).toEqual([false])
    expect(wrapper.emitted('cancel')).toHaveLength(1)
  })

  it('只读模式只有关闭按钮', () => {
    const wrapper = mountDrawer({ readonly: true })
    const buttons = wrapper.findAll('.stub-footer button')
    expect(buttons.map((b) => b.text())).toEqual(['common.close'])
  })

  it('footer-extra 插槽放在按钮左侧', () => {
    const wrapper = mountDrawer({}, { 'footer-extra': '<span class="extra">测试连接</span>' })
    const footer = wrapper.find('.stub-footer')
    expect(footer.find('.form-drawer__footer-extra .extra').exists()).toBe(true)
  })

  it('未保存修改取消确认时保持打开，确认后继续关闭且可传入额外判断', async () => {
    confirmMock.mockReset().mockRejectedValue(new Error('keep'))
    const wrapper = mountDrawer({}, { default: '<input class="field-input" />' })
    await wrapper.get('.field-input').trigger('input')
    const drawer = wrapper.findComponent(ElDrawerStub)
    let closed = false
    await (drawer.props('beforeClose') as (done: () => void) => Promise<void>)(() => {
      closed = true
    })
    expect(closed).toBe(false)
    expect(confirmMock).toHaveBeenCalledWith(
      'common.unsavedChangesMessage',
      'common.unsavedChangesTitle',
      expect.objectContaining({ type: 'warning' }),
    )
    await wrapper.findAll('.stub-footer button')[0].trigger('click')
    expect(wrapper.emitted('cancel')).toBeUndefined()

    confirmMock.mockReset().mockResolvedValue(undefined)
    const beforeClose = vi.fn(() => false)
    await wrapper.setProps({ beforeClose })
    const drawer2 = wrapper.findComponent(ElDrawerStub)
    await (drawer2.props('beforeClose') as (done: () => void) => Promise<void>)(() => {
      closed = true
    })
    expect(beforeClose).toHaveBeenCalledOnce()
    expect(closed).toBe(false)

    await wrapper.setProps({ beforeClose: undefined })
    const drawer3 = wrapper.findComponent(ElDrawerStub)
    await (drawer3.props('beforeClose') as (done: () => void) => Promise<void>)(() => {
      closed = true
    })
    expect(closed).toBe(true)
  })
})
