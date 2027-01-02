// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { reactive, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import TagManagement from './TagManagement.vue'

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  upsert: vi.fn(),
  delete: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  success: vi.fn(),
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => reactive({ tenantId: 'tenant-a' }) }))
vi.mock('@/api/tags', () => ({
  listResourceTags: mocks.list,
  upsertResourceTag: mocks.upsert,
  deleteResourceTag: mocks.delete,
}))
vi.mock('@/composables/queries/useConsoleMeta', () => ({
  useConsoleMetaEnumsQuery: () => ({ data: ref([]) }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: { error: mocks.error, warning: mocks.warning, success: mocks.success },
}))

const input = {
  inheritAttrs: false,
  props: ['modelValue', 'placeholder'],
  emits: ['update:modelValue'],
  template:
    '<input :value="modelValue" :placeholder="placeholder" @input="$emit(\'update:modelValue\', $event.target.value)" />',
}
const stubs = {
  PageContainer: { template: '<main><slot /></main>' },
  PageHeader: true,
  TagSearchTab: {
    setup() {
      return { loadKeys: vi.fn().mockResolvedValue(true) }
    },
    template: '<div />',
  },
  SplitPaneCard: {
    template: '<aside><slot name="actions" /><slot name="subhead" /><slot /></aside>',
  },
  MetaSelect: input,
  ElInput: input,
  ElForm: { template: '<form><slot /></form>' },
  ElFormItem: { template: '<div><slot /></div>' },
  ElTooltip: { template: '<span><slot /></span>' },
  ElSkeleton: true,
  CopyableText: true,
  FormDialog: {
    props: ['visible'],
    emits: ['update:visible', 'submit'],
    template:
      '<div v-if="visible" role="dialog"><slot /><button type="button" data-test="submit-new" @click="$emit(\'submit\')">save</button></div>',
  },
  ElButton: {
    inheritAttrs: false,
    props: ['disabled'],
    emits: ['click'],
    template: '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
  },
}

describe('TagManagement', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.list.mockResolvedValue([])
  })

  it('未选资源时空态说明先选资源类型和编码，选好后回到默认空态', async () => {
    const wrapper = mount(TagManagement, { global: { stubs } })
    await flushPromises()
    expect(wrapper.get('.split-pane-card__state-text').text()).toBe(
      'tagResourceTab.emptyNeedResource',
    )
    await wrapper.findAll('input')[0]!.setValue('JOB')
    await wrapper.findAll('input')[1]!.setValue('job-1')
    expect(wrapper.get('.split-pane-card__state-text').text()).toBe('common.noData')
    wrapper.unmount()
  })

  it('保存失败后保留弹窗和输入，便于修正或重试', async () => {
    mocks.upsert.mockRejectedValue(new Error('offline'))
    const wrapper = mount(TagManagement, { global: { stubs } })
    await wrapper.findAll('input')[0]!.setValue('JOB')
    await wrapper.findAll('input')[1]!.setValue('job-1')
    await wrapper
      .findAll('button')
      .find((button) => button.text().includes('tagResourceTab.btnAddTag'))!
      .trigger('click')
    await flushPromises()
    const dialog = wrapper.get('[role="dialog"]')
    await dialog.get('input[placeholder="tagResourceTab.tagKeyPlaceholder"]').setValue('team')
    await dialog
      .get('input[placeholder="tagResourceTab.tagValueOptionalPlaceholder"]')
      .setValue('billing')
    await dialog.get('[data-test="submit-new"]').trigger('click')
    await flushPromises()
    expect(mocks.upsert).toHaveBeenCalledOnce()
    expect(mocks.error).toHaveBeenCalledWith('tagResourceTab.saveFailed')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(true)
    expect(
      (
        dialog.get('input[placeholder="tagResourceTab.tagKeyPlaceholder"]')
          .element as HTMLInputElement
      ).value,
    ).toBe('team')
    expect(
      (
        dialog.get('input[placeholder="tagResourceTab.tagValueOptionalPlaceholder"]')
          .element as HTMLInputElement
      ).value,
    ).toBe('billing')
    mocks.upsert.mockResolvedValueOnce(undefined)
    await dialog.get('[data-test="submit-new"]').trigger('click')
    await flushPromises()
    expect(mocks.upsert).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(mocks.success).toHaveBeenCalledWith('tagResourceTab.savedToast')
    wrapper.unmount()
  })
})
