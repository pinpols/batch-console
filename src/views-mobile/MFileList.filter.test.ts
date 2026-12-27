// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import MFileList from './MFileList.vue'

const mocks = vi.hoisted(() => ({
  list: vi.fn().mockResolvedValue({ records: [], total: 0 }),
  summary: vi.fn().mockResolvedValue({ arrivedToday: 3, pending: 1, processed: 2, failed: 0 }),
  copy: vi.fn(),
}))
let provideEnums = true
vi.mock('@/composables/useCopy', () => ({ useCopy: () => ({ copy: mocks.copy }) }))
vi.mock('@/api/file', () => ({ fileApi: { list: mocks.list, summary: mocks.summary } }))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => ({ tenantId: 'tenant-a' }) }))
vi.mock('@/composables/useTenantReload', () => ({ useTenantReload: (load: () => void) => load() }))
vi.mock('@/composables/queries/useConsoleMeta', () => ({
  useConsoleMetaEnumsQuery: () => ({
    data: ref(
      provideEnums
        ? {
            fileStatus: [
              { value: 'RECEIVED', label: 'Received' },
              { value: 'LOADED', label: 'Loaded' },
              { value: 'DISPATCHED', label: 'Dispatched' },
              { value: 'FAILED', label: 'Failed' },
            ],
          }
        : undefined,
    ),
  }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))
const pickerSheet = {
  props: ['open', 'modelValue', 'options'],
  emits: ['update:open', 'select'],
  template:
    '<select :value="modelValue" @change="$emit(\'select\', $event.target.value)"><option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</option></select>',
}

describe('移动文件状态筛选', () => {
  it('直接显示并复制完整 Trace，空值不显示入口', async () => {
    const traceId = 'trace-' + 'a'.repeat(80)
    mocks.list.mockResolvedValueOnce({
      records: [
        { id: 11, fileName: 'with-trace.csv', traceId },
        { id: 12, fileName: 'without-trace.csv', traceId: null },
      ],
      total: 2,
    })
    const wrapper = mount(MFileList, {
      global: {
        stubs: {
          MPullRefresh: { template: '<div><slot /></div>' },
          MSkeleton: true,
          MPickerSheet: pickerSheet,
          ElIcon: true,
        },
      },
    })
    try {
      await flushPromises()
      const cards = wrapper.findAll('.m-card')
      const trace = cards[0].get('.m-file-trace')
      expect(cards[0].find('details').exists()).toBe(false)
      expect(trace.get('.m-file-trace__full-value').text()).toBe(traceId)
      const copyButton = trace.get('button')
      expect(copyButton.attributes('aria-label')).toContain('common.copy')
      await copyButton.trigger('click')
      expect(mocks.copy).toHaveBeenCalledExactlyOnceWith(traceId)
      expect(cards[1].find('.m-file-trace').exists()).toBe(false)
    } finally {
      wrapper.unmount()
    }
  })

  it('字典不可用时仍可按真实状态筛选', async () => {
    provideEnums = false
    const wrapper = mount(MFileList, {
      global: {
        stubs: {
          MPullRefresh: { template: '<div><slot /></div>' },
          MSkeleton: true,
          MPickerSheet: pickerSheet,
        },
      },
    })
    try {
      await flushPromises()
      const filter = wrapper.get('select')
      expect(filter.findAll('option').map((item) => item.attributes('value'))).toContain('LOADED')
      await filter.setValue('LOADED')
      await flushPromises()
      expect(mocks.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ tenantId: 'tenant-a', fileStatus: 'LOADED' }),
      )
    } finally {
      wrapper.unmount()
      provideEnums = true
    }
  })

  it('展示服务端状态并按所选真实状态请求文件', async () => {
    const wrapper = mount(MFileList, {
      global: {
        stubs: {
          MPullRefresh: { template: '<div><slot /></div>' },
          MSkeleton: true,
          MPickerSheet: pickerSheet,
        },
      },
    })
    await flushPromises()
    const filter = wrapper.get('select')
    const values = filter.findAll('option').map((item) => item.attributes('value'))
    expect(values).toEqual(['', 'RECEIVED', 'LOADED', 'FAILED', 'DISPATCHED'])
    await filter.setValue('LOADED')
    await flushPromises()
    expect(mocks.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ tenantId: 'tenant-a', page: 1, fileStatus: 'LOADED' }),
    )
    await filter.setValue('')
    await flushPromises()
    expect(mocks.list).toHaveBeenLastCalledWith({ tenantId: 'tenant-a', page: 1, pageSize: 15 })
    wrapper.unmount()
  })

  it('从今日到达切回细分状态「全部」时仅触发一次不带 arrivalToday 的列表请求', async () => {
    mocks.list.mockClear()
    const wrapper = mount(MFileList, {
      global: {
        stubs: {
          MPullRefresh: { template: '<div><slot /></div>' },
          MSkeleton: true,
          MPickerSheet: pickerSheet,
        },
      },
    })
    try {
      await flushPromises()
      mocks.list.mockClear()

      // 点击快筛栏「今日到达」芯片
      const todayCard = wrapper.findAll('.m-file-subfilters .m-quick-filter').at(0)
      expect(todayCard).toBeDefined()
      await todayCard!.trigger('click')
      await flushPromises()
      expect(mocks.list).toHaveBeenCalledTimes(1)
      expect(mocks.list).toHaveBeenLastCalledWith({
        tenantId: 'tenant-a',
        page: 1,
        pageSize: 15,
        arrivalToday: true,
      })

      // 在细分状态里选择「全部」（值为空字符串），此时 statusFilter 原本即为空
      mocks.list.mockClear()
      const filter = wrapper.get('select')
      await filter.setValue('')
      await filter.trigger('change')
      await flushPromises()
      expect(mocks.list).toHaveBeenCalledTimes(1)
      expect(mocks.list).toHaveBeenLastCalledWith({
        tenantId: 'tenant-a',
        page: 1,
        pageSize: 15,
      })

      // 点击「今日到达」再点「清除筛选」，同样只触发一次不带 arrivalToday 的请求
      mocks.list.mockClear()
      await todayCard!.trigger('click')
      await flushPromises()
      expect(mocks.list).toHaveBeenCalledTimes(1)
      mocks.list.mockClear()
      await wrapper.get('.m-file-filter-bar__clear').trigger('click')
      await flushPromises()
      expect(mocks.list).toHaveBeenCalledTimes(1)
      expect(mocks.list).toHaveBeenLastCalledWith({
        tenantId: 'tenant-a',
        page: 1,
        pageSize: 15,
      })
    } finally {
      wrapper.unmount()
    }
  })

  it('按实际文件状态呈现阶段颜色，未知状态保持中性', async () => {
    mocks.list.mockResolvedValueOnce({
      records: [
        { id: 1, fileName: 'loading.csv', fileStatus: 'PARSING' },
        { id: 2, fileName: 'loaded.csv', fileStatus: 'LOADED' },
        { id: 3, fileName: 'failed.csv', fileStatus: 'FAILED' },
        { id: 4, fileName: 'future.csv', fileStatus: 'FUTURE_STATUS' },
      ],
      total: 4,
    })
    const wrapper = mount(MFileList, {
      global: {
        stubs: {
          MPullRefresh: { template: '<div><slot /></div>' },
          MSkeleton: true,
          MPickerSheet: pickerSheet,
        },
      },
    })
    await flushPromises()
    const cards = wrapper.findAll('.m-card')
    expect(cards[0].get('.m-chip').classes()).toContain('m-chip--info')
    expect(cards[1].get('.m-chip').classes()).toContain('m-chip--success')
    expect(cards[2].get('.m-chip').classes()).toContain('m-chip--danger')
    expect(cards[3].get('.m-chip').classes()).toEqual(['m-chip'])
    wrapper.unmount()
  })

  it('空状态点击清除筛选时仅发起一次列表请求，不重复查询（M04）', async () => {
    mocks.list.mockResolvedValue({ records: [], total: 0 })
    const wrapper = mount(MFileList, {
      global: {
        stubs: {
          MPullRefresh: { template: '<div><slot /></div>' },
          MSkeleton: true,
          MPickerSheet: pickerSheet,
          ElIcon: true,
        },
      },
    })
    try {
      await flushPromises()
      const todayBtn = wrapper
        .findAll('.m-quick-filter')
        .find((btn) => btn.text().includes('mobile.files.arrivedToday'))
      expect(todayBtn).toBeDefined()
      await todayBtn!.trigger('click')
      await flushPromises()

      mocks.list.mockClear()
      const clearBtn = wrapper.get('.m-empty-state__btn')
      await clearBtn.trigger('click')
      await flushPromises()

      expect(mocks.list).toHaveBeenCalledTimes(1)
      expect(mocks.list).toHaveBeenLastCalledWith(
        expect.not.objectContaining({ arrivalToday: true }),
      )
    } finally {
      wrapper.unmount()
    }
  })

  it('按后端权威契约展示文件大小与失败原因，空值不占位（M03）', async () => {
    mocks.list.mockResolvedValueOnce({
      records: [
        {
          id: 401,
          fileName: 'settlement_20261227_detail.csv',
          fileStatus: 'FAILED',
          bizDate: '2026-12-27',
          createdAt: '2026-12-27T01:00:00Z',
          fileSizeBytes: 2_516_582,
          failureReason: '第 12 行金额列格式非法',
        },
        {
          id: 402,
          fileName: 'empty_meta.csv',
          fileStatus: 'RECEIVED',
          bizDate: '2026-12-27',
          createdAt: '2026-12-27T01:05:00Z',
          fileSizeBytes: null,
          failureReason: null,
        },
      ],
      total: 2,
    })
    const wrapper = mount(MFileList, {
      global: {
        stubs: {
          MPullRefresh: { template: '<div><slot /></div>' },
          MSkeleton: true,
          MPickerSheet: pickerSheet,
          ElIcon: true,
        },
      },
    })
    try {
      await flushPromises()
      const cards = wrapper.findAll('.m-card')
      expect(cards[0].get('.m-file-size').text()).toBe('2.4 MB')
      expect(cards[0].get('.m-file-failure-reason').text()).toBe('第 12 行金额列格式非法')
      expect(cards[1].find('.m-file-size').exists()).toBe(false)
      expect(cards[1].find('.m-file-failure-reason').exists()).toBe(false)
    } finally {
      wrapper.unmount()
    }
  })
})
