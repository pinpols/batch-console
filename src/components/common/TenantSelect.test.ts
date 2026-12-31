// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import TenantSelect from './TenantSelect.vue'
import { useTenantStore } from '@/stores/tenant'

const listTenantsMock = vi.fn()

vi.mock('@/api/tenants', () => ({
  listTenants: (...args: unknown[]) => listTenantsMock(...args),
}))

vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>()
  return {
    ...actual,
    useI18n: () => ({ t: (key: string) => key }),
  }
})

vi.mock('@/composables/useEnumLabel', () => ({
  useEnumLabel: () => ({ resolveEnumLabel: (_name: string, val: string) => val }),
}))

function mountTenantSelect(props: Record<string, unknown>) {
  return mount(TenantSelect, {
    props,
    global: {
      stubs: {
        'el-select': {
          template: '<div class="el-select-stub"><slot name="prefix" /><slot /></div>',
        },
        'el-option-group': {
          template: '<div class="el-option-group-stub"><slot /></div>',
        },
        'el-option': {
          props: ['label', 'value'],
          template: '<div class="el-option-stub" :data-value="value"><slot /></div>',
        },
      },
    },
  })
}

describe('TenantSelect 图标标注（不占独立分组行）', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    listTenantsMock.mockReset()
    listTenantsMock.mockResolvedValue({
      items: [
        { tenantId: 'ta', tenantName: 'ta', status: 'ACTIVE' },
        { tenantId: 'tb', tenantName: 'tb', status: 'ACTIVE' },
        { tenantId: 'tc', tenantName: 'tc', status: 'ACTIVE' },
        { tenantId: 'td', tenantName: '金融清算', status: 'ACTIVE' },
      ],
      total: 4,
    })
  })

  it('开启 groupRecent 时保持当前→最近→其余排序，并以行内小图标标注而不渲染分组标题行', async () => {
    const store = useTenantStore()
    store.recentTenantIds = ['tc', 'tb', 'ta']

    const wrapper = mountTenantSelect({
      modelValue: 'tc',
      groupRecent: true,
      showName: true,
    })
    await flushPromises()

    expect(wrapper.findAll('.el-option-group-stub')).toHaveLength(0)

    const options = wrapper.findAll('.el-option-stub')
    expect(options.map((node) => node.attributes('data-value'))).toEqual(['tc', 'tb', 'ta', 'td'])

    const markers = options.map((node) => node.find('.tenant-option__marker'))
    expect(markers[0].classes()).toContain('is-current')
    expect(markers[0].attributes('title')).toBe('common.tenantGroupCurrent')
    expect(markers[1].classes()).toContain('is-recent')
    expect(markers[1].attributes('title')).toBe('common.tenantGroupRecent')
    expect(markers[2].classes()).toContain('is-recent')
    expect(markers[3].classes()).not.toContain('is-current')
    expect(markers[3].classes()).not.toContain('is-recent')

    wrapper.unmount()
  })

  it('关闭 groupRecent 时不渲染图标标注列', async () => {
    const wrapper = mountTenantSelect({
      modelValue: 'tc',
      groupRecent: false,
      showName: true,
    })
    await flushPromises()

    expect(wrapper.findAll('.tenant-option__marker')).toHaveLength(0)
    wrapper.unmount()
  })
})
