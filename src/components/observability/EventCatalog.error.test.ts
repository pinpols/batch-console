// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import EventCatalog from './EventCatalog.vue'

const mocks = vi.hoisted(() => ({ types: vi.fn(), topics: vi.fn(), message: vi.fn() }))
vi.mock('@/api/eventCatalog', () => ({
  listEventTypes: mocks.types,
  listKafkaTopics: mocks.topics,
}))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: mocks.message,
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))
const slot = defineComponent({
  setup:
    (_, { slots }) =>
    () =>
      h('div', [slots.leading?.(), slots.default?.(), slots.prepend?.()]),
})
const empty = defineComponent({
  props: ['variant', 'title'],
  setup:
    (props, { slots }) =>
    () =>
      h('div', { 'data-empty': props.variant || 'empty' }, [props.title, slots.action?.()]),
})
const button = defineComponent({
  emits: ['click'],
  setup:
    (_, { slots, emit }) =>
    () =>
      h('button', { onClick: () => emit('click') }, slots.default?.()),
})
const input = defineComponent({
  props: ['modelValue'],
  emits: ['update:modelValue', 'clear'],
  setup(props, { emit }) {
    return () =>
      h('input', {
        value: props.modelValue,
        onInput: (e: Event) => emit('update:modelValue', (e.target as HTMLInputElement).value),
      })
  },
})

function renderCatalog() {
  return mount(EventCatalog, {
    global: {
      stubs: {
        PageContainer: slot,
        PageHeader: slot,
        ListPageQueryBar: slot,
        EmptyState: empty,
        ElFormItem: slot,
        ElInput: input,
        ElTag: slot,
        ElButton: button,
        ElTooltip: slot,
        DetailDrawer: true,
      },
      directives: { loading: () => {} },
    },
  })
}

describe('事件目录同屏合并视图与错误状态', () => {
  it('首帧请求未完成时不提前闪出空态', () => {
    mocks.types.mockReset().mockReturnValue(new Promise(() => {}))
    mocks.topics.mockReset().mockReturnValue(new Promise(() => {}))
    const wrapper = renderCatalog()
    expect(wrapper.find('[data-empty]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('observability.eventCatalogEmptyTitle')
    wrapper.unmount()
  })

  it('同屏同时展示事件类型与 Kafka 主题，并用统一关键字过滤两边', async () => {
    mocks.types.mockReset().mockResolvedValue([
      { eventType: 'JOB_SUCCESS', category: 'JOB', description: '任务成功', schema: '' },
      { eventType: 'ALERT_FIRED', category: 'ALERT', description: '告警触发', schema: '' },
    ])
    mocks.topics.mockReset().mockResolvedValue([
      { topic: 'batch.task.result', description: '任务执行结果' },
      { topic: 'batch.worker.heartbeat', description: 'Worker 心跳' },
    ])
    const wrapper = renderCatalog()
    await flushPromises()

    const typesSection = wrapper.get('[data-catalog-section="eventTypes"]')
    const topicsSection = wrapper.get('[data-catalog-section="topics"]')
    expect(typesSection.text()).toContain('JOB_SUCCESS')
    expect(typesSection.text()).toContain('ALERT_FIRED')
    expect(topicsSection.text()).toContain('batch.task.result')
    expect(topicsSection.text()).toContain('batch.worker.heartbeat')

    await wrapper.get('input').setValue('任务')
    expect(typesSection.text()).toContain('JOB_SUCCESS')
    expect(typesSection.text()).not.toContain('ALERT_FIRED')
    expect(topicsSection.text()).toContain('batch.task.result')
    expect(topicsSection.text()).not.toContain('batch.worker.heartbeat')
    wrapper.unmount()
  })

  it('事件类型区块请求失败时可独立重试，成功后恢复目录', async () => {
    mocks.message.mockReset()
    mocks.types
      .mockReset()
      .mockRejectedValueOnce(new Error('unavailable'))
      .mockResolvedValueOnce([
        { eventType: 'JOB_SUCCESS', category: 'JOB', description: 'Job completed', schema: '' },
      ])
    mocks.topics.mockReset().mockResolvedValue([])
    const wrapper = renderCatalog()
    await flushPromises()
    const typesSection = wrapper.get('[data-catalog-section="eventTypes"]')
    expect(typesSection.find('[data-empty="error"]').exists()).toBe(true)
    expect(typesSection.text()).not.toContain('observability.eventCatalogEmptyTitle')
    await typesSection.get('[data-empty="error"] button').trigger('click')
    await flushPromises()
    expect(typesSection.find('[data-empty="error"]').exists()).toBe(false)
    expect(typesSection.text()).toContain('JOB_SUCCESS')
    await vi.waitFor(() => expect(mocks.message).toHaveBeenCalledTimes(1))
    wrapper.unmount()
  })

  it('重试再次失败时保留错误状态，不显示刷新成功', async () => {
    vi.useFakeTimers()
    mocks.message.mockReset()
    mocks.types.mockReset().mockRejectedValue(new Error('unavailable'))
    mocks.topics.mockReset().mockResolvedValue([])
    const wrapper = renderCatalog()
    try {
      await vi.advanceTimersByTimeAsync(0)
      const typesSection = wrapper.get('[data-catalog-section="eventTypes"]')
      await typesSection.get('[data-empty="error"] button').trigger('click')
      await vi.advanceTimersByTimeAsync(300)
      expect(typesSection.find('[data-empty="error"]').exists()).toBe(true)
      expect(mocks.message).not.toHaveBeenCalled()
    } finally {
      wrapper.unmount()
      vi.useRealTimers()
    }
  })

  it('Kafka 主题区块独立展示加载错误并可重试，不影响事件类型区块', async () => {
    mocks.message.mockReset()
    mocks.types
      .mockReset()
      .mockResolvedValue([
        { eventType: 'JOB_SUCCESS', category: 'JOB', description: 'Job completed', schema: '' },
      ])
    mocks.topics
      .mockReset()
      .mockRejectedValueOnce(new Error('unavailable'))
      .mockResolvedValueOnce([
        { topic: 'batch.events', description: '', partitions: '1', replicationFactor: '1' },
      ])
    const wrapper = renderCatalog()
    await flushPromises()
    const typesSection = wrapper.get('[data-catalog-section="eventTypes"]')
    const topicsSection = wrapper.get('[data-catalog-section="topics"]')
    expect(typesSection.find('[data-empty="error"]').exists()).toBe(false)
    expect(typesSection.text()).toContain('JOB_SUCCESS')
    expect(topicsSection.find('[data-empty="error"]').exists()).toBe(true)
    await topicsSection.get('[data-empty="error"] button').trigger('click')
    await flushPromises()
    expect(topicsSection.find('[data-empty="error"]').exists()).toBe(false)
    expect(topicsSection.text()).toContain('batch.events')
    await vi.waitFor(() => expect(mocks.message).toHaveBeenCalledTimes(1))
    wrapper.unmount()
  })
})
