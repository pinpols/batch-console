// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { ElButton, ElForm, ElFormItem, ElInput } from 'element-plus'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SystemParameterList from './SystemParameterList.vue'

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  upsert: vi.fn(),
  remove: vi.fn(),
  writesFrozen: false,
}))

vi.mock('@/api/systemParameters', () => ({
  listSystemParameters: mocks.list,
  upsertSystemParameter: mocks.upsert,
  deleteSystemParameter: mocks.remove,
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => ({ tenantId: 'tenant-a' }) }))
vi.mock('@/composables/useTenantReload', () => ({ useTenantReload: (load: () => void) => load() }))
vi.mock('@/composables/useWriteAvailability', () => ({
  useWriteAvailability: () => ({
    writesFrozen: ref(mocks.writesFrozen),
    ensureWriteAvailable: () => !mocks.writesFrozen,
  }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))

const slots = { template: '<div><slot /><slot name="actions" /><slot name="query" /></div>' }
const rowData = { key: 'batch.timeout.ms', value: '3000' }

const column = defineComponent({
  props: ['label'],
  setup(props, { slots: colSlots }) {
    return () =>
      props.label === 'systemParameterList.colValue'
        ? h('div', { class: 'test-value-col' }, colSlots.default?.({ row: rowData }))
        : null
  },
})

function mountPage() {
  return mount(SystemParameterList, {
    global: {
      components: { ElForm, ElFormItem, ElInput, ElButton },
      stubs: {
        PageContainer: slots,
        PageHeader: slots,
        SectionCard: slots,
        ProTable: slots,
        ListPageQueryBar: slots,
        CopyableText: {
          props: ['text'],
          template: '<span>{{ text }}</span>',
        },
        RowActions: true,
        ElTableColumn: column,
        FormDialog: true,
      },
    },
  })
}

describe('SystemParameterList 行内编辑', () => {
  beforeEach(() => {
    mocks.writesFrozen = false
    mocks.list.mockReset().mockResolvedValue([{ paramKey: rowData.key, paramValue: rowData.value }])
    mocks.upsert.mockReset().mockResolvedValue(undefined)
    mocks.remove.mockReset().mockResolvedValue(undefined)
  })

  it('行内编辑修改参数值后直接保存并刷新', async () => {
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('button[aria-label="systemParameterList.actionInlineEdit"]').trigger('click')
    const input = wrapper.find('.param-inline-editor input')
    expect(input.exists()).toBe(true)
    await input.setValue('6000')
    await wrapper.find('button[aria-label="systemParameterList.inlineSave"]').trigger('click')
    await flushPromises()

    expect(mocks.upsert).toHaveBeenCalledWith('tenant-a', {
      key: 'batch.timeout.ms',
      value: '6000',
    })
    expect(mocks.list).toHaveBeenCalledTimes(2)
    expect(wrapper.find('.param-inline-editor').exists()).toBe(false)
    wrapper.unmount()
  })

  it('取消行内编辑回滚草稿且不发请求', async () => {
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('button[aria-label="systemParameterList.actionInlineEdit"]').trigger('click')
    await wrapper.find('.param-inline-editor input').setValue('9999')
    await wrapper.find('button[aria-label="systemParameterList.inlineCancel"]').trigger('click')

    expect(mocks.upsert).not.toHaveBeenCalled()
    expect(wrapper.find('.param-inline-editor').exists()).toBe(false)
    wrapper.unmount()
  })

  it('参数值超过长度上限时显示行内错误并阻止提交', async () => {
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('button[aria-label="systemParameterList.actionInlineEdit"]').trigger('click')
    await wrapper.find('.param-inline-editor input').setValue('x'.repeat(4097))
    await wrapper.find('button[aria-label="systemParameterList.inlineSave"]').trigger('click')
    await flushPromises()

    expect(mocks.upsert).not.toHaveBeenCalled()
    expect(wrapper.find('.param-inline-editor__error').text()).toBe(
      'systemParameterList.valueTooLong',
    )
    wrapper.unmount()
  })

  it('写冻结态下隐藏行内编辑触发器并阻止进入编辑', async () => {
    mocks.writesFrozen = true
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.find('button[aria-label="systemParameterList.actionInlineEdit"]').exists()).toBe(
      false,
    )
    await wrapper.find('.param-value-display__text').trigger('click')
    expect(wrapper.find('.param-inline-editor').exists()).toBe(false)
    wrapper.unmount()
  })
})
