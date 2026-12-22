// @vitest-environment jsdom

import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import FormDialog from './FormDialog.vue'

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))

const confirmMock = vi.hoisted(() => vi.fn())
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessageBox: { confirm: confirmMock },
}))

const ElDialogStub = defineComponent({
  name: 'ElDialog',
  props: {
    modelValue: Boolean,
    title: String,
    width: String,
    beforeClose: Function,
    closeOnClickModal: Boolean,
  },
  setup(props, { slots }) {
    return () =>
      props.modelValue
        ? h('div', { class: 'dialog-stub', 'data-width': props.width, 'data-title': props.title }, [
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

function mountDialog(props: Record<string, unknown> = {}, slots: Record<string, string> = {}) {
  return mount(FormDialog, {
    props: { visible: true, title: '编辑系统参数', ...props },
    slots: { default: '<div class="field">body</div>', ...slots },
    global: { stubs: { ElDialog: ElDialogStub, ElButton: ElButtonStub } },
  })
}

describe('FormDialog', () => {
  it('默认 sm 流体宽度并展示说明与正文，取消在前、主操作在后且不附加图标', async () => {
    const wrapper = mountDialog({ description: '保存后立即生效', submitText: '保存' })
    expect(wrapper.find('.dialog-stub').attributes('data-width')).toBe('var(--dialog-w-sm)')
    expect(mountDialog({ size: 'md' }).find('.dialog-stub').attributes('data-width')).toBe(
      'var(--dialog-w-md)',
    )
    expect(mountDialog({ size: 'lg' }).find('.dialog-stub').attributes('data-width')).toBe(
      'var(--dialog-w-lg)',
    )
    expect(wrapper.find('.dialog-help').text()).toBe('保存后立即生效')
    const buttons = wrapper.findAll('.stub-footer button')
    expect(buttons.map((b) => b.text())).toEqual(['common.cancel', '保存'])
    expect(buttons[1].attributes('data-has-icon')).toBe('false')
    await buttons[1].trigger('click')
    expect(wrapper.emitted('submit')).toHaveLength(1)
  })

  it('保存中禁止重复提交与关闭', () => {
    const wrapper = mountDialog({ saving: true })
    const [cancel, submit] = wrapper.findAll('.stub-footer button')
    expect(cancel.attributes('disabled')).toBeDefined()
    expect(submit.attributes('disabled')).toBeDefined()
    ;(wrapper.vm as unknown as { submit: () => void }).submit()
    expect(wrapper.emitted('submit')).toBeUndefined()

    const dialog = wrapper.findComponent(ElDialogStub)
    let closed = false
    ;(dialog.props('beforeClose') as (done: () => void) => void)(() => {
      closed = true
    })
    expect(closed).toBe(false)
  })

  it('点取消关闭弹窗并发出 cancel', async () => {
    const wrapper = mountDialog()
    await wrapper.findAll('.stub-footer button')[0].trigger('click')
    expect(wrapper.emitted('update:visible')?.[0]).toEqual([false])
    expect(wrapper.emitted('cancel')).toHaveLength(1)
  })

  it('未保存修改取消确认时保持打开，确认后继续关闭且可传入额外判断', async () => {
    confirmMock.mockReset().mockRejectedValue(new Error('keep'))
    const wrapper = mountDialog({}, { default: '<input class="field-input" />' })
    await wrapper.get('.field-input').trigger('input')
    const dialog = wrapper.findComponent(ElDialogStub)
    let closed = false
    await (dialog.props('beforeClose') as (done: () => void) => Promise<void>)(() => {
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
    const dialog2 = wrapper.findComponent(ElDialogStub)
    await (dialog2.props('beforeClose') as (done: () => void) => Promise<void>)(() => {
      closed = true
    })
    expect(beforeClose).toHaveBeenCalledOnce()
    expect(closed).toBe(false)

    await wrapper.setProps({ beforeClose: undefined })
    const dialog3 = wrapper.findComponent(ElDialogStub)
    await (dialog3.props('beforeClose') as (done: () => void) => Promise<void>)(() => {
      closed = true
    })
    expect(closed).toBe(true)
  })
})
