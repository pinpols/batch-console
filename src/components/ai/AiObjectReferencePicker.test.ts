// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import aiZh from '@/locales/aiAssistant.zh-CN'
import AiObjectReferencePicker from './AiObjectReferencePicker.vue'

const mockWorkflowRuns = vi.fn()
const mockJobInstances = vi.fn()
const mockDeadLetters = vi.fn()
const mockAlertsPage = vi.fn()
const mockFileList = vi.fn()
const mockOutboxDeliveriesPage = vi.fn()
const mockJobDefinitionsPaged = vi.fn()

vi.mock('@/api/instance', () => ({
  instanceApi: {
    workflowRuns: (...args: unknown[]) => mockWorkflowRuns(...args),
    list: (...args: unknown[]) => mockJobInstances(...args),
  },
}))

vi.mock('@/api/observabilityQueries', () => ({
  queryDeadLettersPage: (...args: unknown[]) => mockDeadLetters(...args),
  queryOutboxDeliveriesPage: (...args: unknown[]) => mockOutboxDeliveriesPage(...args),
}))

vi.mock('@/api/alertsQuery', () => ({
  queryAlertsPage: (...args: unknown[]) => mockAlertsPage(...args),
}))

vi.mock('@/api/file', () => ({
  fileApi: {
    list: (...args: unknown[]) => mockFileList(...args),
  },
}))

vi.mock('@/api/job', () => ({
  jobApi: {
    listDefinitionsPaged: (...args: unknown[]) => mockJobDefinitionsPaged(...args),
  },
}))

vi.mock('@/stores/tenant', () => ({
  useTenantStore: () => ({ tenantId: 'TENANT_A' }),
}))

describe('AiObjectReferencePicker', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockWorkflowRuns.mockResolvedValue({
      records: [
        { id: 1024, currentNodeCode: 'NODE_DAILY', bizDate: '2026-12-11', runStatus: 'FAILED' },
      ],
    })
    mockJobInstances.mockResolvedValue({
      records: [
        { id: 2048, jobCode: 'JOB_IMPORT', bizDate: '2026-12-11', instanceStatus: 'FAILED' },
      ],
    })
    mockDeadLetters.mockResolvedValue({
      items: [
        { id: 88, sourceType: 'DISPATCH', deadLetterReason: 'E_TIMEOUT', replayStatus: 'PENDING' },
      ],
      total: 1,
    })
    mockAlertsPage.mockResolvedValue({
      items: [
        {
          id: 7674,
          alertType: 'ASSET_FRESHNESS_STALE',
          severity: 'CRITICAL',
          alertStatus: 'OPEN',
          traceId: 'trace-1',
        },
      ],
    })
    mockFileList.mockResolvedValue({
      records: [
        {
          id: 501,
          fileId: 'F501',
          fileName: 'orders_20261211.csv',
          bizType: 'IMPORT_ORDER',
          bizDate: '2026-12-11',
          fileStatus: 'FAILED',
        },
      ],
    })
    mockOutboxDeliveriesPage.mockResolvedValue({
      items: [
        {
          id: 301,
          eventType: 'JOB_TERMINAL',
          eventKey: 'ta:job:1',
          deliveryStatus: 'FAILED',
        },
      ],
    })
    mockJobDefinitionsPaged.mockResolvedValue({
      records: [
        {
          id: 901,
          jobCode: 'TA_IMPORT',
          jobName: '客户导入作业',
          jobType: 'IMPORT',
          enabled: true,
        },
      ],
    })
  })

  it('打开浮层后按租户懒加载核心对象与扩展告警/文件对象，点击后派发标准引用载荷', async () => {
    const i18n = createI18n({
      legacy: false,
      locale: 'zh-CN',
      messages: { 'zh-CN': { ...aiZh, common: { refresh: '刷新' } } },
    })
    const wrapper = mount(AiObjectReferencePicker, {
      global: {
        plugins: [i18n],
        directives: { loading: () => undefined },
        stubs: {
          ElPopover: {
            template: '<div><slot name="reference" /><slot /></div>',
          },
          ElButton: {
            template: '<button type="button" @click="$emit(\'click\', $event)"><slot /></button>',
            emits: ['click'],
          },
        },
      },
    })

    // 初始未打开时不发请求
    expect(mockWorkflowRuns).not.toHaveBeenCalled()

    // 点击 @ 按钮展开面板并加载核心候选
    await wrapper.find('.ai-object-picker__trigger').trigger('click')
    await flushPromises()

    expect(mockWorkflowRuns).toHaveBeenCalledWith({ tenantId: 'TENANT_A', page: 1, pageSize: 30 })
    expect(mockJobInstances).toHaveBeenCalledWith({
      tenantId: 'TENANT_A',
      page: 1,
      pageSize: 30,
      instanceStatus: 'FAILED',
    })
    expect(mockDeadLetters).toHaveBeenCalledWith('TENANT_A', 1, 30, undefined)

    await wrapper.find('.ai-object-picker__item').trigger('click')
    expect(wrapper.emitted('select')?.[0]?.[0]).toMatchObject({
      objectType: 'WORKFLOW_RUN',
      objectId: '1024',
      pageType: 'workflow-run',
    })

    // 再次展开并切到死信 Tab 点击
    await wrapper.find('.ai-object-picker__trigger').trigger('click')
    await flushPromises()
    await wrapper.findAll('.ai-object-picker__tab')[2].trigger('click')
    await flushPromises()
    await wrapper.find('.ai-object-picker__item').trigger('click')
    expect(wrapper.emitted('select')?.[1]?.[0]).toMatchObject({
      objectType: 'DEAD_LETTER',
      objectId: '88',
    })

    // 再次展开并切到告警 Tab 懒加载告警并派发 ALERT 引用
    await wrapper.find('.ai-object-picker__trigger').trigger('click')
    await flushPromises()
    await wrapper.findAll('.ai-object-picker__tab')[3].trigger('click')
    await flushPromises()
    expect(mockAlertsPage).toHaveBeenCalledWith('TENANT_A', 1, 30, { status: 'OPEN' })
    await wrapper.find('.ai-object-picker__item').trigger('click')
    expect(wrapper.emitted('select')?.[2]?.[0]).toMatchObject({
      objectType: 'ALERT',
      objectId: '7674',
    })

    // 再次展开并切到作业定义 Tab 验证 records 字段读取
    await wrapper.find('.ai-object-picker__trigger').trigger('click')
    await flushPromises()
    await wrapper.findAll('.ai-object-picker__tab')[6].trigger('click')
    await flushPromises()
    expect(mockJobDefinitionsPaged).toHaveBeenCalledWith({
      tenantId: 'TENANT_A',
      pageNo: 1,
      pageSize: 30,
    })
    await wrapper.find('.ai-object-picker__item').trigger('click')
    expect(wrapper.emitted('select')?.[3]?.[0]).toMatchObject({
      objectType: 'JOB_DEFINITION',
      objectId: '901',
    })
  })

  it('单领域业务页（如告警页）只展示当前页对应对象并隐藏多余分组 Tab', async () => {
    const i18n = createI18n({
      legacy: false,
      locale: 'zh-CN',
      messages: { 'zh-CN': { ...aiZh, common: { refresh: '刷新' } } },
    })
    const wrapper = mount(AiObjectReferencePicker, {
      props: { scene: 'alerts' },
      global: {
        plugins: [i18n],
        directives: { loading: () => undefined },
        stubs: {
          ElButton: {
            template: '<button type="button" @click="$emit(\'click\', $event)"><slot /></button>',
            emits: ['click'],
          },
        },
      },
    })

    await wrapper.find('.ai-object-picker__trigger').trigger('click')
    await flushPromises()

    expect(wrapper.find('.ai-object-picker__tabs').exists()).toBe(false)
    expect(wrapper.find('.ai-object-picker__single-tag').text()).toContain('告警')
    expect(mockAlertsPage).toHaveBeenCalledTimes(1)
    expect(mockWorkflowRuns).not.toHaveBeenCalled()
  })

  it('无具体可引用实体的页面（如报表中心）自动隐藏 @ 入口按钮', () => {
    const i18n = createI18n({
      legacy: false,
      locale: 'zh-CN',
      messages: { 'zh-CN': { ...aiZh, common: { refresh: '刷新' } } },
    })
    const wrapper = mount(AiObjectReferencePicker, {
      props: { routeName: 'reports', routePath: '/reports' },
      global: { plugins: [i18n], directives: { loading: () => undefined } },
    })
    expect(wrapper.find('.ai-object-picker__trigger').exists()).toBe(false)
  })

  it('明确区分支持服务端诊断上下文的对象与仅文本引用对象', async () => {
    const i18n = createI18n({
      legacy: false,
      locale: 'zh-CN',
      messages: { 'zh-CN': { ...aiZh, common: { refresh: '刷新', close: '关闭' } } },
    })
    const wrapper = mount(AiObjectReferencePicker, {
      global: {
        plugins: [i18n],
        directives: { loading: () => undefined },
        stubs: {
          ElButton: {
            template: '<button type="button" @click="$emit(\'click\', $event)"><slot /></button>',
            emits: ['click'],
          },
          ElInput: {
            props: ['modelValue'],
            template: '<input :value="modelValue" />',
          },
        },
      },
    })

    await wrapper.find('.ai-object-picker__trigger').trigger('click')
    await flushPromises()

    // 默认在 workflow（WORKFLOW_RUN），属于服务端诊断上下文
    const tabs = wrapper.findAll('.ai-object-picker__tab')
    expect(tabs[0].attributes('data-capability')).toBe('server-context')
    expect(tabs[1].attributes('data-capability')).toBe('server-context')
    expect(tabs[2].attributes('data-capability')).toBe('server-context')
    expect(tabs[3].attributes('data-capability')).toBe('text-reference')
    expect(wrapper.find('.ai-object-picker__capability').classes()).toContain('is-server')
    expect(wrapper.find('.ai-object-picker__capability-badge').text()).toBe('服务端诊断上下文')

    // 切换到告警（ALERT），切换为仅文本引用
    await tabs[3].trigger('click')
    await flushPromises()
    expect(wrapper.find('.ai-object-picker__capability').classes()).toContain('is-text-only')
    expect(wrapper.find('.ai-object-picker__capability-badge').text()).toBe('仅文本引用')
  })

  it('在作业 Tab 远端搜索时不会把关键词透传给死信查询，也不会清空已加载死信候选', async () => {
    vi.useFakeTimers()
    try {
      mockDeadLetters.mockImplementation(
        (_tenantId: string, _page: number, _pageSize: number, params?: { keyword?: string }) =>
          Promise.resolve(
            params?.keyword
              ? { items: [], total: 0 }
              : {
                  items: [
                    {
                      id: 88,
                      sourceType: 'DISPATCH',
                      deadLetterReason: 'E_TIMEOUT',
                      replayStatus: 'PENDING',
                    },
                  ],
                  total: 1,
                },
          ),
      )

      const i18n = createI18n({
        legacy: false,
        locale: 'zh-CN',
        messages: { 'zh-CN': { ...aiZh, common: { refresh: '刷新', close: '关闭' } } },
      })
      const wrapper = mount(AiObjectReferencePicker, {
        global: {
          plugins: [i18n],
          directives: { loading: () => undefined },
          stubs: {
            ElButton: {
              template: '<button type="button" @click="$emit(\'click\', $event)"><slot /></button>',
              emits: ['click'],
            },
            ElInput: {
              props: ['modelValue'],
              emits: ['update:modelValue'],
              template:
                '<input class="ai-object-picker__search-input" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
            },
          },
        },
      })

      await wrapper.find('.ai-object-picker__trigger').trigger('click')
      await flushPromises()

      // 切到作业 Tab 并输入作业编码关键词触发远端搜索
      const tabs = wrapper.findAll('.ai-object-picker__tab')
      await tabs[1].trigger('click')
      await flushPromises()

      const searchInput = wrapper.find('.ai-object-picker__search-input')
      await searchInput.setValue('JOB_IMPORT')
      await vi.advanceTimersByTimeAsync(250)
      await flushPromises()

      expect(mockJobInstances).toHaveBeenLastCalledWith({
        tenantId: 'TENANT_A',
        page: 1,
        pageSize: 30,
        instanceStatus: 'FAILED',
        jobCode: 'JOB_IMPORT',
      })
      expect(mockDeadLetters.mock.calls.some((call) => call[3]?.keyword === 'JOB_IMPORT')).toBe(
        false,
      )

      // 清空搜索词并切到死信 Tab，原死信候选 #88 仍完整保留
      await searchInput.setValue('')
      await vi.advanceTimersByTimeAsync(250)
      await flushPromises()
      await tabs[2].trigger('click')
      await flushPromises()

      expect(wrapper.find('.ai-object-picker__item').exists()).toBe(true)
      await wrapper.find('.ai-object-picker__item').trigger('click')
      expect(wrapper.emitted('select')?.[0]?.[0]).toMatchObject({
        objectType: 'DEAD_LETTER',
        objectId: '88',
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('在死信 Tab 搜索时触发带关键词的远端死信查询并合并保留已加载候选', async () => {
    vi.useFakeTimers()
    try {
      mockDeadLetters.mockImplementation(
        (_tenantId: string, _page: number, _pageSize: number, params?: { keyword?: string }) => {
          if (params?.keyword === 'E_REMOTE') {
            return Promise.resolve({
              items: [
                {
                  id: 99,
                  sourceType: 'CALLBACK',
                  deadLetterReason: 'E_REMOTE',
                  replayStatus: 'PENDING',
                },
              ],
              total: 1,
            })
          }
          if (params?.keyword === 'E_TIMEOUT') {
            return Promise.resolve({ items: [], total: 0 })
          }
          return Promise.resolve({
            items: [
              {
                id: 88,
                sourceType: 'DISPATCH',
                deadLetterReason: 'E_TIMEOUT',
                replayStatus: 'PENDING',
              },
            ],
            total: 1,
          })
        },
      )

      const i18n = createI18n({
        legacy: false,
        locale: 'zh-CN',
        messages: { 'zh-CN': { ...aiZh, common: { refresh: '刷新', close: '关闭' } } },
      })
      const wrapper = mount(AiObjectReferencePicker, {
        global: {
          plugins: [i18n],
          directives: { loading: () => undefined },
          stubs: {
            ElButton: {
              template: '<button type="button" @click="$emit(\'click\', $event)"><slot /></button>',
              emits: ['click'],
            },
            ElInput: {
              props: ['modelValue'],
              emits: ['update:modelValue'],
              template:
                '<input class="ai-object-picker__search-input" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
            },
          },
        },
      })

      await wrapper.find('.ai-object-picker__trigger').trigger('click')
      await flushPromises()

      const tabs = wrapper.findAll('.ai-object-picker__tab')
      await tabs[2].trigger('click')
      await flushPromises()

      // 输入关键词触发死信远端搜索，且不透传给作业实例查询
      const searchInput = wrapper.find('.ai-object-picker__search-input')
      await searchInput.setValue('E_REMOTE')
      await vi.advanceTimersByTimeAsync(250)
      await flushPromises()

      expect(mockDeadLetters).toHaveBeenLastCalledWith('TENANT_A', 1, 30, { keyword: 'E_REMOTE' })
      expect(mockJobInstances.mock.calls.some((call) => call[0]?.jobCode === 'E_REMOTE')).toBe(
        false,
      )

      await wrapper.find('.ai-object-picker__item').trigger('click')
      expect(wrapper.emitted('select')?.[0]?.[0]).toMatchObject({
        objectType: 'DEAD_LETTER',
        objectId: '99',
      })

      // 再次打开并在死信 Tab 搜索仅命中本地已有候选的关键词（远端返回空），mergeCandidates 保留 #88
      await wrapper.find('.ai-object-picker__trigger').trigger('click')
      await flushPromises()
      await wrapper.findAll('.ai-object-picker__tab')[2].trigger('click')
      await flushPromises()

      const searchInputAgain = wrapper.find('.ai-object-picker__search-input')
      await searchInputAgain.setValue('E_TIMEOUT')
      await vi.advanceTimersByTimeAsync(250)
      await flushPromises()

      expect(mockDeadLetters).toHaveBeenLastCalledWith('TENANT_A', 1, 30, { keyword: 'E_TIMEOUT' })
      await wrapper.find('.ai-object-picker__item').trigger('click')
      expect(wrapper.emitted('select')?.[1]?.[0]).toMatchObject({
        objectType: 'DEAD_LETTER',
        objectId: '88',
      })
    } finally {
      vi.useRealTimers()
    }
  })
})
