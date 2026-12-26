// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent } from 'vue'
import OidcIdentityBindingsDrawer from './OidcIdentityBindingsDrawer.vue'
import { parseOidcBatchCsv } from './oidcBatchCsv'

const mocks = vi.hoisted(() => ({
  getProvider: vi.fn(),
  listIdentities: vi.fn(),
  batchBind: vi.fn(),
  bindIdentity: vi.fn(),
  unbindIdentity: vi.fn(),
  msgSuccess: vi.fn(),
  msgError: vi.fn(),
}))

vi.mock('@/api/oidc', () => ({
  getConsoleOidcProvider: mocks.getProvider,
  listConsoleOidcIdentities: mocks.listIdentities,
  batchBindConsoleOidcIdentities: mocks.batchBind,
  bindConsoleOidcIdentity: mocks.bindIdentity,
  unbindConsoleOidcIdentity: mocks.unbindIdentity,
}))

vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: {
    success: mocks.msgSuccess,
    error: mocks.msgError,
  },
}))

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}))

const FormDrawerStub = defineComponent({
  name: 'FormDrawer',
  props: ['visible'],
  template: '<div v-if="visible"><slot /></div>',
})

const ElInputStub = defineComponent({
  name: 'ElInput',
  props: ['modelValue', 'type'],
  emits: ['update:modelValue'],
  template:
    '<textarea v-if="type === \'textarea\'" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" /><input v-else :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
})

const ElButtonStub = defineComponent({
  name: 'ElButton',
  props: ['disabled', 'loading'],
  emits: ['click'],
  template: '<button :disabled="disabled" @click="$emit(\'click\', $event)"><slot /></button>',
})

function mountDrawer(tenantId = 'tenant-a') {
  return mount(OidcIdentityBindingsDrawer, {
    props: {
      modelValue: true,
      tenantId,
      writesFrozen: false,
    },
    global: {
      stubs: {
        FormDrawer: FormDrawerStub,
        ElInput: ElInputStub,
        ElButton: ElButtonStub,
        ElAlert: { props: ['title'], template: '<div class="el-alert-stub">{{ title }}</div>' },
        ElTable: { template: '<div><slot /></div>' },
        ElTableColumn: true,
        ElForm: { template: '<form><slot /></form>' },
        ElFormItem: { template: '<div><slot /></div>' },
        CopyableText: true,
        EmptyState: true,
        DatetimeColumn: true,
      },
    },
  })
}

describe('parseOidcBatchCsv', () => {
  it('保留带逗号和转义引号的 CSV subject 原值', () => {
    const result = parseOidcBatchCsv(
      'username,subject\nalice,"team,42"\nbob,"org""unit,sub;1"\ncarol\ttab-sub-1',
    )
    expect(result.errors).toEqual([])
    expect(result.items).toEqual([
      { lineNumber: 2, username: 'alice', subject: 'team,42' },
      { lineNumber: 3, username: 'bob', subject: 'org"unit,sub;1' },
      { lineNumber: 4, username: 'carol', subject: 'tab-sub-1' },
    ])
  })

  it('校验列数、未闭合引号和空字段并返回准确行号', () => {
    const result = parseOidcBatchCsv(
      [
        'username,subject',
        'alice,"team,42',
        'bob,sub1,extra',
        'onlyone',
        'carol,   ',
        'dave,valid-sub',
      ].join('\n'),
    )
    expect(result.items).toEqual([{ lineNumber: 6, username: 'dave', subject: 'valid-sub' }])
    expect(result.errors).toEqual([
      { lineNumber: 2, reason: 'unclosedQuote' },
      { lineNumber: 3, reason: 'invalidColumnCount' },
      { lineNumber: 4, reason: 'invalidColumnCount' },
      { lineNumber: 5, reason: 'invalidField' },
    ])
  })
})

describe('OidcIdentityBindingsDrawer 批量解析与上下文隔离', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getProvider.mockResolvedValue({ enabled: true })
    mocks.listIdentities.mockResolvedValue([])
  })

  it('批量导入保留引号内逗号并展示预览，存在格式错误行时阻止提交', async () => {
    mocks.batchBind.mockResolvedValue({ total: 1, succeeded: 1, skipped: 0, failed: 0, items: [] })
    const wrapper = mountDrawer('tenant-a')
    try {
      await flushPromises()
      const batchTabBtn = wrapper.findAll('button').find((b) => b.text().includes('modeBatch'))
      expect(batchTabBtn).toBeDefined()
      await batchTabBtn!.trigger('click')

      const textarea = wrapper.get('textarea')
      await textarea.setValue('alice,"team,42"\nbadline')
      await flushPromises()

      const submitBtn = wrapper.findAll('button').find((b) => b.text().includes('batchSubmit'))
      expect(submitBtn!.attributes('disabled')).toBeDefined()
      expect(wrapper.text()).toContain('#2')

      await textarea.setValue('alice,"team,42"')
      await flushPromises()
      expect(wrapper.get('.oidc-bindings__batch-preview-sub').text()).toBe('team,42')
      expect(submitBtn!.attributes('disabled')).toBeUndefined()

      await submitBtn!.trigger('click')
      await flushPromises()
      expect(mocks.batchBind).toHaveBeenCalledWith('tenant-a', [
        { username: 'alice', subject: 'team,42' },
      ])
    } finally {
      wrapper.unmount()
    }
  })

  it('切换租户后清空草稿并忽略旧租户迟到批量绑定响应及迟到文件读取', async () => {
    let resolveBind!: (value: unknown) => void
    mocks.batchBind.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveBind = resolve
        }),
    )

    const wrapper = mountDrawer('tenant-a')
    try {
      await flushPromises()
      const batchTabBtn = wrapper.findAll('button').find((b) => b.text().includes('modeBatch'))
      await batchTabBtn!.trigger('click')

      const textarea = wrapper.get('textarea')
      await textarea.setValue('alice,sub-a')
      await flushPromises()

      const submitBtn = wrapper.findAll('button').find((b) => b.text().includes('batchSubmit'))
      await submitBtn!.trigger('click')

      // 切换租户：旧草稿必须清空
      await wrapper.setProps({ tenantId: 'tenant-b' })
      await flushPromises()
      expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('')

      // 旧租户请求迟到返回：不得更新当前租户结果或弹成功提示
      resolveBind({ total: 1, succeeded: 1, skipped: 0, failed: 0, items: [] })
      await flushPromises()
      expect(mocks.msgSuccess).not.toHaveBeenCalled()
      expect(wrapper.find('.el-alert-stub').exists()).toBe(false)

      // 模拟异步文件读取过程中切换租户：旧文件内容不得写入新租户草稿
      let resolveFileText!: (value: string) => void
      const fileInput = wrapper.get('input[type="file"]')
      const fakeFile = {
        text: () =>
          new Promise<string>((resolve) => {
            resolveFileText = resolve
          }),
      }
      Object.defineProperty(fileInput.element, 'files', {
        value: [fakeFile],
        configurable: true,
      })
      await fileInput.trigger('change')

      await wrapper.setProps({ tenantId: 'tenant-c' })
      await flushPromises()
      resolveFileText('stale,sub-stale')
      await flushPromises()
      expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('')
    } finally {
      wrapper.unmount()
    }
  })

  it('同租户内文件乱序读取与手动编辑不互相覆盖，读取中禁用提交，读取失败保留草稿并提示', async () => {
    const wrapper = mountDrawer('tenant-a')
    try {
      await flushPromises()
      const batchTabBtn = wrapper.findAll('button').find((b) => b.text().includes('modeBatch'))
      await batchTabBtn!.trigger('click')

      const textarea = wrapper.get('textarea')
      await textarea.setValue('existing,sub-existing')
      await flushPromises()

      // 1) 选择文件 A 后，在 A 未返回时再选择文件 B；读取中禁止提交旧预览
      let resolveFileA!: (v: string) => void
      let resolveFileB!: (v: string) => void
      const fileInput = wrapper.get('input[type="file"]')

      Object.defineProperty(fileInput.element, 'files', {
        value: [{ text: () => new Promise<string>((r) => (resolveFileA = r)) }],
        configurable: true,
      })
      await fileInput.trigger('change')
      await flushPromises()

      const submitBtn = wrapper.findAll('button').find((b) => b.text().includes('batchSubmit'))
      expect(submitBtn!.attributes('disabled')).toBeDefined()

      Object.defineProperty(fileInput.element, 'files', {
        value: [{ text: () => new Promise<string>((r) => (resolveFileB = r)) }],
        configurable: true,
      })
      await fileInput.trigger('change')
      await flushPromises()

      // B 先返回，A 晚到不得覆盖 B
      resolveFileB('bob,sub-b')
      await flushPromises()
      expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('bob,sub-b')

      resolveFileA('alice,sub-a')
      await flushPromises()
      expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('bob,sub-b')

      // 2) 选择文件 C 期间手动修改文本：C 晚到不得覆盖手动草稿
      let resolveFileC!: (v: string) => void
      Object.defineProperty(fileInput.element, 'files', {
        value: [{ text: () => new Promise<string>((r) => (resolveFileC = r)) }],
        configurable: true,
      })
      await fileInput.trigger('change')
      await flushPromises()

      await textarea.setValue('manual,sub-manual')
      await flushPromises()
      expect(submitBtn!.attributes('disabled')).toBeUndefined()

      resolveFileC('late-c,sub-c')
      await flushPromises()
      expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe(
        'manual,sub-manual',
      )

      // 3) 文件读取失败：保留现有草稿并给出本地错误提示
      Object.defineProperty(fileInput.element, 'files', {
        value: [{ text: () => Promise.reject(new Error('read failed')) }],
        configurable: true,
      })
      await fileInput.trigger('change')
      await flushPromises()
      expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe(
        'manual,sub-manual',
      )
      expect(mocks.msgError).toHaveBeenCalledWith('oidcIdentityBindings.batchImportReadError')
    } finally {
      wrapper.unmount()
    }
  })
})
