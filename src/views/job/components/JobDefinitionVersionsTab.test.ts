// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { computed, defineComponent, h, inject, provide, reactive, ref, toRef, type Ref } from 'vue'
import { ElMessage } from 'element-plus'
import JobDefinitionVersionsTab from './JobDefinitionVersionsTab.vue'

const mocks = vi.hoisted(() => ({
  tenant: { tenantId: 'tenant-a' },
  writesFrozen: { value: false },
  listVersions: vi.fn(),
  getVersion: vi.fn(),
  diffVersions: vi.fn(),
  rollbackVersion: vi.fn(),
  confirmDanger: vi.fn(),
}))

vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('@/composables/useResponsive', () => ({ useResponsive: () => ({ isMobile: ref(false) }) }))
vi.mock('@/composables/useWriteAvailability', () => ({
  useWriteAvailability: () => ({
    writesFrozen: computed(() => mocks.writesFrozen.value),
    ensureWriteAvailable: () => !mocks.writesFrozen.value,
  }),
}))
vi.mock('@/composables/useDangerConfirm', () => ({
  confirmDanger: mocks.confirmDanger,
}))
vi.mock('@/api/job', () => ({
  jobApi: {
    listVersions: mocks.listVersions,
    getVersion: mocks.getVersion,
    diffVersions: mocks.diffVersions,
    rollbackVersion: mocks.rollbackVersion,
  },
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}${JSON.stringify(params)}` : key,
  }),
}))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
}))

enableAutoUnmount(afterEach)

const stubs = {
  ElButton: { template: '<button><slot /></button>' },
  ElAlert: { props: ['title'], template: '<div class="alert">{{ title }}<slot /></div>' },
  ElTag: { template: '<span><slot /></span>' },
  ElDescriptions: { template: '<dl><slot /></dl>' },
  ElDescriptionsItem: {
    props: ['label'],
    template: '<div><dt>{{ label }}</dt><dd><slot /></dd></div>',
  },
  EmptyState: { props: ['description'], template: '<div class="empty">{{ description }}</div>' },
  CopyableText: { props: ['text'], template: '<span>{{ text }}</span>' },
  DatetimeColumn: true,
  StatusTag: { props: ['value'], template: '<span>{{ value }}</span>' },
  JsonPreview: { props: ['data'], template: '<pre>{{ data }}</pre>' },
  DetailDrawer: {
    props: ['visible', 'title'],
    template: '<aside v-if="visible" :data-title="title"><slot /></aside>',
  },
  RowActions: defineComponent({
    props: { actions: { type: Array, required: true } },
    setup(props) {
      return () =>
        h(
          'div',
          (props.actions as Array<{ key: string; label: string; onClick: () => void }>).map((a) =>
            h('button', { 'data-action': a.key, onClick: a.onClick }, a.label),
          ),
        )
    },
  }),
  ElTable: defineComponent({
    props: ['data'],
    setup(props, { slots }) {
      provide('tableRows', toRef(props, 'data'))
      return () => h('div', { class: 'mock-table' }, slots.default?.())
    },
  }),
  ElTableColumn: defineComponent({
    setup(_, { slots }) {
      const rows = inject<Ref<Record<string, unknown>[]>>('tableRows', ref([]))
      return () =>
        h(
          'div',
          rows.value.map((row) => slots.default?.({ row })),
        )
    },
  }),
}

function mountTab(overrides: Partial<{ canRollback: boolean; active: boolean }> = {}) {
  return mount(JobDefinitionVersionsTab, {
    props: {
      jobId: 42,
      tenantId: 'tenant-a',
      jobCode: 'JOB_DAILY_SETTLE',
      currentVersion: 3,
      canRollback: overrides.canRollback ?? true,
      active: overrides.active ?? true,
    },
    global: { stubs, directives: { loading: () => {} } },
  })
}

describe('JobDefinitionVersionsTab', () => {
  beforeEach(() => {
    mocks.tenant = reactive({ tenantId: 'tenant-a' })
    mocks.writesFrozen.value = false
    mocks.listVersions.mockReset().mockResolvedValue([
      {
        version: 3,
        changeType: 'UPDATE',
        changeReason: 'tune timeout',
        savedBy: 'alice',
        current: true,
      },
      {
        version: 2,
        changeType: 'UPDATE',
        changeReason: 'switch queue',
        savedBy: 'bob',
        current: false,
      },
      { version: 1, changeType: 'CREATE', savedBy: 'alice', current: false },
    ])
    mocks.getVersion.mockReset().mockResolvedValue({
      jobDefinitionId: 42,
      tenantId: 'tenant-a',
      jobCode: 'JOB_DAILY_SETTLE',
      version: 2,
      changeType: 'UPDATE',
      current: false,
      queueCode: 'q-settlement',
      timeoutSeconds: 600,
    })
    mocks.diffVersions.mockReset().mockResolvedValue({
      jobDefinitionId: 42,
      tenantId: 'tenant-a',
      jobCode: 'JOB_DAILY_SETTLE',
      fromVersion: 2,
      toVersion: 3,
      identical: false,
      differences: [{ field: 'timeoutSeconds', fromValue: 600, toValue: 1200 }],
    })
    mocks.rollbackVersion.mockReset().mockResolvedValue({
      jobDefinitionId: 42,
      tenantId: 'tenant-a',
      jobCode: 'JOB_DAILY_SETTLE',
      version: 4,
      changeType: 'ROLLBACK',
      sourceVersion: 2,
      current: true,
    })
    mocks.confirmDanger.mockReset().mockResolvedValue('revert timeout')
    vi.mocked(ElMessage.success).mockClear()
    vi.mocked(ElMessage.warning).mockClear()
    vi.mocked(ElMessage.error).mockClear()
  })

  it('激活时加载版本历史并支持查看快照与字段差异对比', async () => {
    const wrapper = mountTab()
    await flushPromises()
    expect(mocks.listVersions).toHaveBeenCalledWith(42, 'tenant-a')
    expect(wrapper.emitted('loaded')?.[0]).toEqual([3])

    await wrapper.findAll('button[data-action="snapshot"]')[1].trigger('click')
    await flushPromises()
    expect(mocks.getVersion).toHaveBeenCalledWith(42, 2, 'tenant-a')
    expect(wrapper.text()).toContain('q-settlement')

    await wrapper.find('button[data-action="diff-current"]').trigger('click')
    await flushPromises()
    expect(mocks.diffVersions).toHaveBeenCalledWith(42, 'tenant-a', 2, 3)
    expect(wrapper.text()).toContain('1200')
  })

  it('追加式回滚携带 expectedVersion 与原因并通知父级刷新', async () => {
    const wrapper = mountTab()
    await flushPromises()

    await wrapper.find('button[data-action="rollback"]').trigger('click')
    await flushPromises()

    expect(mocks.confirmDanger).toHaveBeenCalledTimes(1)
    expect(mocks.rollbackVersion).toHaveBeenCalledWith(42, 2, {
      tenantId: 'tenant-a',
      expectedVersion: 3,
      reason: 'revert timeout',
    })
    expect(ElMessage.success).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('rolledBack')?.length).toBe(1)
  })

  it('遇到 409 或 CONFLICT 乐观锁冲突时提示刷新并重新拉取版本列表；非冲突错误不重复弹窗', async () => {
    mocks.rollbackVersion.mockRejectedValueOnce({ code: 'CONFLICT' })
    const wrapper = mountTab()
    await flushPromises()

    await wrapper.find('button[data-action="rollback"]').trigger('click')
    await flushPromises()

    expect(ElMessage.warning).toHaveBeenCalledWith('jobDefinitionVersions.rollbackConflict')
    expect(mocks.listVersions).toHaveBeenCalledTimes(2)
    expect(wrapper.emitted('rolledBack')).toBeUndefined()

    mocks.rollbackVersion.mockRejectedValueOnce({ status: 500 })
    await wrapper.find('button[data-action="rollback"]').trigger('click')
    await flushPromises()
    expect(ElMessage.error).not.toHaveBeenCalled()
  })

  it('无写权限时隐藏回滚按钮但保留快照与差异查看', async () => {
    const wrapper = mountTab({ canRollback: false })
    await flushPromises()

    expect(wrapper.find('button[data-action="rollback"]').exists()).toBe(false)
    expect(wrapper.find('button[data-action="snapshot"]').exists()).toBe(true)
    expect(wrapper.find('button[data-action="diff-current"]').exists()).toBe(true)
  })
})
