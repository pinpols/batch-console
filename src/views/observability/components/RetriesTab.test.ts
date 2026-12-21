// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, reactive } from 'vue'
import { enableAutoUnmount, flushPromises, shallowMount } from '@vue/test-utils'
import RetriesTab from './RetriesTab.vue'

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  state: null as unknown as { tenantId: string },
}))

vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.state }))
vi.mock('@/api/observabilityQueries', () => ({ queryRetriesPage: mocks.query }))
vi.mock('@/composables/useEnumLabel', () => ({
  useEnumLabel: () => ({ resolveEnumLabel: (_group: string, value?: string | null) => value ?? '—' }),
}))
vi.mock('@/composables/useBriefActionLoading', () => ({
  useBriefActionLoading: () => {
    const busy = { value: false }
    return {
      busy,
      run: async <T,>(fn: () => T | Promise<T>): Promise<T> => {
        busy.value = true
        try {
          return await fn()
        } finally {
          busy.value = false
        }
      },
    }
  },
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), warning: vi.fn() }),
}))

enableAutoUnmount(afterEach)

const pass = { template: '<div><slot /></div>' }
const queryBar = defineComponent({
  name: 'ListPageQueryBar',
  emits: ['search', 'reset', 'refresh'],
  template: '<div><slot /></div>',
})
const inputStub = defineComponent({
  name: 'ElInput',
  props: ['modelValue'],
  emits: ['update:modelValue'],
  template:
    '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
})
const pager = defineComponent({
  name: 'TablePagerBar',
  props: ['total', 'page', 'pageSize'],
  template: '<div class="pager-probe" />',
})
const dataState = defineComponent({
  name: 'DataState',
  props: ['loading', 'error', 'hasData'],
  template: '<div><slot /></div>',
})

function render() {
  return shallowMount(RetriesTab, {
    global: {
      stubs: {
        ListPageQueryBar: queryBar,
        TablePagerBar: pager,
        DataState: dataState,
        SplitDetailInspector: pass,
        ElFormItem: pass,
        ElSelect: pass,
        ElOption: pass,
        ElInput: inputStub,
        ElTable: { props: ['data'], template: '<div />' },
        ElTableColumn: true,
        ElTag: true,
        ElButton: true,
        DatetimeColumn: true,
        CopyableText: true,
      },
    },
  })
}

function retryRow(id = 1) {
  return {
    id,
    relatedType: 'JOB_INSTANCE',
    relatedId: 701,
    retryStatus: 'WAITING',
    retryCount: 1,
    maxRetryCount: 3,
  }
}

beforeEach(() => {
  mocks.state = reactive({ tenantId: 'tenant-a' })
  mocks.query.mockReset().mockResolvedValue({ items: [], total: 0 })
})

describe('重试记录服务端筛选与租户作用域', () => {
  it('relatedId 下推服务端且分页总数使用服务端 total', async () => {
    mocks.query.mockResolvedValue({ items: [retryRow()], total: 31 })
    const wrapper = render()
    await flushPromises()
    await wrapper.get('input').setValue('701')
    wrapper.findComponent(queryBar).vm.$emit('search')
    await flushPromises()
    expect(mocks.query).toHaveBeenLastCalledWith('tenant-a', 1, 15, {
      relatedType: undefined,
      relatedId: '701',
      retryStatus: undefined,
    })
    expect(wrapper.findComponent(pager).props('total')).toBe(31)
  })

  it('旧租户失败响应不污染新租户错误态且保留新结果', async () => {
    let rejectOld!: (reason: Error) => void
    const current = { ...retryRow(2), relatedId: 802 }
    mocks.query.mockImplementation((tenantId: string) => {
      if (tenantId === 'tenant-a') {
        return new Promise((_resolve, reject) => {
          rejectOld = reject
        })
      }
      return Promise.resolve({ items: [current], total: 1 })
    })
    const wrapper = render()
    await flushPromises()
    mocks.state.tenantId = 'tenant-b'
    await flushPromises()
    const state = wrapper.findComponent(dataState)
    expect(state.props('error')).toBeNull()
    expect(state.props('hasData')).toBe(true)

    rejectOld(new Error('old tenant unavailable'))
    await flushPromises()
    expect(wrapper.findComponent(dataState).props('error')).toBeNull()
    expect(wrapper.findComponent(dataState).props('hasData')).toBe(true)
    expect(wrapper.findComponent(dataState).props('loading')).toBe(false)
  })
})
