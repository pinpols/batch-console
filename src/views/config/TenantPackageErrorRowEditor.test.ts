// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import TenantPackageErrorRowEditor from './TenantPackageErrorRowEditor.vue'
import type { TenantPackageColumnGuide } from '@/api/tenantPackageExcel'
import type { PreviewErrorRow } from '@/composables/useImportWizard'

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))

const ElSelectStub = {
  name: 'ElSelect',
  props: ['modelValue', 'disabled', 'clearable', 'allowCreate', 'filterable'],
  template:
    '<div class="el-select-stub" :data-disabled="String(Boolean(disabled))" :data-clearable="String(Boolean(clearable))" :data-allow-create="String(Boolean(allowCreate))"><slot /></div>',
}

const ElInputStub = {
  name: 'ElInput',
  props: ['modelValue', 'disabled', 'clearable'],
  template:
    '<div class="el-input-stub" :data-disabled="String(Boolean(disabled))" :data-clearable="String(Boolean(clearable))" />',
}

const stubs = {
  ElAlert: { template: '<div class="el-alert-stub" />' },
  ElForm: { template: '<form><slot /></form>' },
  ElFormItem: { template: '<div class="el-form-item-stub"><slot name="label" /><slot /></div>' },
  ElTag: { template: '<span><slot /></span>' },
  ElOption: { template: '<span />' },
  ElSelect: ElSelectStub,
  ElInput: ElInputStub,
  ElButton: {
    props: ['disabled', 'loading'],
    emits: ['click'],
    template:
      '<button type="button" :disabled="disabled || loading" @click="$emit(\'click\')"><slot /></button>',
  },
}

function makeGuide(overrides: Partial<TenantPackageColumnGuide>): TenantPackageColumnGuide {
  return {
    columnName: 'col',
    required: false,
    readOnly: false,
    guideLevel: 'CORE',
    format: 'string',
    allowedValues: [],
    description: '',
    example: '',
    fillExample: '',
    defaultBehavior: '',
    appliesTo: 'ALL',
    ...overrides,
  }
}

describe('TenantPackageErrorRowEditor', () => {
  const row: PreviewErrorRow = {
    sheetName: 'jobs',
    rowNo: 2,
    values: {
      tenantId: 'ta',
      triggerType: 'MANUAL',
      jobCode: 'JOB_A',
    },
    messages: ['invalid row'],
  }

  const sheetGuides = new Map<string, TenantPackageColumnGuide>([
    ['tenantId', makeGuide({ columnName: 'tenantId', readOnly: true })],
    [
      'triggerType',
      makeGuide({
        columnName: 'triggerType',
        readOnly: false,
        allowedValues: ['MANUAL', 'CRON'],
      }),
    ],
    ['jobCode', makeGuide({ columnName: 'jobCode', readOnly: false })],
  ])

  it('只读列禁用编辑与一键清空，枚举下拉移除 allow-create', () => {
    const wrapper = mount(TenantPackageErrorRowEditor, {
      props: {
        row,
        draft: { ...row.values },
        sheetGuides,
        saving: false,
        disabled: false,
      },
      global: { stubs },
    })

    const selects = wrapper.findAll('.el-select-stub')
    expect(selects).toHaveLength(1)
    expect(selects[0].attributes('data-disabled')).toBe('false')
    expect(selects[0].attributes('data-clearable')).toBe('true')
    expect(selects[0].attributes('data-allow-create')).toBe('false')

    const inputs = wrapper.findAll('.el-input-stub')
    expect(inputs).toHaveLength(2)
    // tenantId 为只读列，应禁用输入与一键清空
    expect(inputs[0].attributes('data-disabled')).toBe('true')
    expect(inputs[0].attributes('data-clearable')).toBe('false')
    // jobCode 为可编辑列，允许编辑与清空
    expect(inputs[1].attributes('data-disabled')).toBe('false')
    expect(inputs[1].attributes('data-clearable')).toBe('true')
    wrapper.unmount()
  })

  it('外层 disabled=true（如冻结或无权限）时禁用所有输入框与下拉框', () => {
    const wrapper = mount(TenantPackageErrorRowEditor, {
      props: {
        row,
        draft: { ...row.values },
        sheetGuides,
        saving: false,
        disabled: true,
      },
      global: { stubs },
    })

    const select = wrapper.get('.el-select-stub')
    expect(select.attributes('data-disabled')).toBe('true')
    expect(select.attributes('data-clearable')).toBe('false')

    const inputs = wrapper.findAll('.el-input-stub')
    for (const input of inputs) {
      expect(input.attributes('data-disabled')).toBe('true')
      expect(input.attributes('data-clearable')).toBe('false')
    }
    wrapper.unmount()
  })
})
