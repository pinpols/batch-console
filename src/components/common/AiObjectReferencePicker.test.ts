// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import aiZh from '@/locales/aiAssistant.zh-CN'
import AiObjectReferencePicker from './AiObjectReferencePicker.vue'

const mockWorkflowRuns = vi.fn()
const mockJobInstances = vi.fn()
const mockDeadLetters = vi.fn()

vi.mock('@/api/instance', () => ({
  instanceApi: {
    workflowRuns: (...args: unknown[]) => mockWorkflowRuns(...args),
    list: (...args: unknown[]) => mockJobInstances(...args),
  },
}))

vi.mock('@/api/observabilityQueries', () => ({
  queryDeadLetters: (...args: unknown[]) => mockDeadLetters(...args),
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
        { id: 1025, currentNodeCode: 'NODE_SETTLE', bizDate: '2026-12-11', runStatus: 'WAITING' },
      ],
    })
    mockJobInstances.mockResolvedValue({
      records: [
        { id: 2048, jobCode: 'JOB_IMPORT', bizDate: '2026-12-11', instanceStatus: 'FAILED' },
      ],
    })
    mockDeadLetters.mockResolvedValue([
      { id: 88, sourceType: 'DISPATCH', deadLetterReason: 'E_TIMEOUT', replayStatus: 'PENDING' },
    ])
  })

  it('打开浮层后按租户懒加载异常对象，支持过滤与键盘选择并派发标准引用载荷', async () => {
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
          ElTooltip: { template: '<div><slot /></div>' },
          ElPopover: {
            template: '<div><slot name="reference" /><slot /></div>',
            emits: ['show', 'update:visible'],
          },
          ElInput: {
            props: ['modelValue', 'size', 'clearable', 'prefixIcon', 'placeholder'],
            emits: ['update:modelValue'],
            template:
              '<input class="picker-filter" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
          },
          ElSegmented: {
            props: ['modelValue', 'options'],
            emits: ['update:modelValue'],
            template:
              '<div><button v-for="o in options" :key="o.value" class="seg-btn" @click="$emit(\'update:modelValue\', o.value)">{{ o.label }}</button></div>',
          },
          ElButton: {
            template: '<button type="button" @click="$emit(\'click\')"><slot /></button>',
            emits: ['click'],
          },
        },
      },
    })

    // 初始未打开时不发请求
    expect(mockWorkflowRuns).not.toHaveBeenCalled()

    // 触发刷新按钮加载候选
    await wrapper.find('.ai-object-picker__head button').trigger('click')
    await flushPromises()

    expect(mockWorkflowRuns).toHaveBeenCalledWith({ tenantId: 'TENANT_A', page: 1, pageSize: 8 })
    expect(mockJobInstances).toHaveBeenCalledWith({
      tenantId: 'TENANT_A',
      page: 1,
      pageSize: 8,
      instanceStatus: 'FAILED',
    })
    expect(mockDeadLetters).toHaveBeenCalledWith('TENANT_A')

    // 标签展示实时候选数量
    const tabs = wrapper.findAll('.seg-btn')
    expect(tabs[0].text()).toContain('(2)')

    // 键盘 ArrowDown + Enter 选中第二条工作流
    await wrapper.find('.ai-object-picker').trigger('keydown', { key: 'ArrowDown' })
    await wrapper.find('.ai-object-picker').trigger('keydown', { key: 'Enter' })
    expect(wrapper.emitted('select')?.[0]?.[0]).toMatchObject({
      objectType: 'WORKFLOW_RUN',
      objectId: '1025',
      pageType: 'workflow-run',
    })

    // 关键词过滤后仅剩匹配项
    await wrapper.find('.picker-filter').setValue('NODE_DAILY')
    expect(wrapper.findAll('.ai-object-picker__item')).toHaveLength(1)
    await wrapper.find('.ai-object-picker__item').trigger('click')
    expect(wrapper.emitted('select')?.[1]?.[0]).toMatchObject({
      objectType: 'WORKFLOW_RUN',
      objectId: '1024',
    })

    // Escape 关闭并通知宿主恢复焦点
    await wrapper.find('.ai-object-picker').trigger('keydown', { key: 'Escape' })
    expect(wrapper.emitted('close')).toHaveLength(1)

    // 切到死信 Tab 并点击
    await wrapper.find('.picker-filter').setValue('')
    await tabs[2].trigger('click')
    await wrapper.find('.ai-object-picker__item').trigger('click')
    expect(wrapper.emitted('select')?.[2]?.[0]).toMatchObject({
      objectType: 'DEAD_LETTER',
      objectId: '88',
    })
  })
})
