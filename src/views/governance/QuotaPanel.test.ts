// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, shallowMount } from '@vue/test-utils'
import { reactive, ref } from 'vue'
import QuotaPanel from './QuotaPanel.vue'

const mocks = vi.hoisted(() => ({
  tenant: { tenantId: 'tenant-a', revision: 1 },
  list: vi.fn(),
  refreshSuccess: vi.fn(),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('@/composables/useTenantReload', () => ({
  useTenantReload: (load: () => Promise<void>) => {
    void load()
  },
}))
vi.mock('@/composables/usePermission', () => ({
  usePermission: () => ({ canMutateConfig: ref(false) }),
}))
vi.mock('@/composables/useWriteAvailability', () => ({
  useWriteAvailability: () => ({ writesFrozen: ref(false), ensureWriteAvailable: () => true }),
}))
vi.mock('@/api/governance', () => ({ governanceApi: { listQuotaPolicies: mocks.list } }))
vi.mock('@/composables/useListFilterFeedback', () => ({
  useListFilterFeedback: () => ({
    filterBusy: ref(false),
    runSearch: vi.fn(),
    runReset: vi.fn(),
    runRefresh: async (load: () => Promise<void>) => {
      await load()
      mocks.refreshSuccess()
    },
  }),
}))

const slot = { template: '<div><slot /></div>' }
const stubs = {
  PageContainer: slot,
  ElAlert: { props: ['title'], template: '<div role="alert">{{ title }}<slot /></div>' },
  ElButton: { template: '<button type="button"><slot /></button>' },
  EmptyState: { props: ['description'], template: '<div>{{ description }}</div>' },
  ElSkeleton: { template: '<div data-skeleton="true" />' },
  ListPageQueryBar: {
    template: '<button type="button" @click="$emit(\'refresh\')">refresh</button>',
  },
}

describe('QuotaPanel', () => {
  beforeEach(() => {
    mocks.tenant = reactive({ tenantId: 'tenant-a', revision: 1 })
    mocks.list.mockReset()
    mocks.refreshSuccess.mockReset()
  })

  it('首帧加载中展示骨架屏而不提前闪空态', () => {
    mocks.list.mockReturnValue(new Promise(() => {}))
    const wrapper = shallowMount(QuotaPanel, { global: { stubs } })
    expect(wrapper.find('[data-skeleton="true"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('quotaPanel.empty')
    wrapper.unmount()
  })

  it('加载失败展示错误并可重试，不显示空数据', async () => {
    mocks.list.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce([])
    const wrapper = shallowMount(QuotaPanel, { global: { stubs } })
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('quotaPanel.loadError')
    expect(wrapper.text()).not.toContain('quotaPanel.empty')
    await wrapper.get('[role="alert"] button').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('quotaPanel.empty')
    wrapper.unmount()
  })

  it('刷新失败不提示刷新成功', async () => {
    mocks.list.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('network'))
    const wrapper = shallowMount(QuotaPanel, { global: { stubs } })
    await flushPromises()
    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'refresh')!
      .trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('quotaPanel.loadError')
    expect(mocks.refreshSuccess).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('配额卡片直接平铺展示关键指标与更新时间，不再折叠隐藏明细', async () => {
    mocks.list.mockResolvedValueOnce([
      {
        id: 1,
        tenantId: 'tenant-a',
        policyCode: 'ta-core-settlement',
        maxRunningJobsPerTenant: 24,
        maxPartitionsPerTenant: 64,
        maxQpsPerTenant: 120,
        fairShareWeight: 8,
        enabled: true,
        description: '核心清算配额',
        updatedAt: '2026-12-09T18:37:00+08:00',
      },
    ])
    const wrapper = shallowMount(QuotaPanel, {
      global: {
        stubs: {
          ...stubs,
          ElCard: slot,
          ElTooltip: slot,
          CopyableText: { props: ['text'], template: '<span>{{ text }}</span>' },
          DatetimeText: { props: ['value'], template: '<time>{{ value }}</time>' },
        },
      },
    })
    await flushPromises()
    expect(wrapper.findComponent({ name: 'ElCollapse' }).exists()).toBe(false)
    expect(wrapper.text()).toContain('ta-core-settlement')
    expect(wrapper.text()).toContain('24')
    expect(wrapper.text()).toContain('120')
    expect(wrapper.text()).toContain('64')
    expect(wrapper.text()).toContain('2026-12-09T18:37:00+08:00')
    expect(wrapper.find('el-switch-stub').attributes('disabled')).toBe('true')
    const editBtn = wrapper.find('button[aria-label="quotaPanel.actionEdit"]')
    expect(editBtn.attributes('disabled')).toBeDefined()
    wrapper.unmount()
  })

  it('无租户时不发配额查询、不展示骨架屏或红错横幅，展示选租户空态', async () => {
    mocks.tenant.tenantId = ''
    const wrapper = shallowMount(QuotaPanel, { global: { stubs } })
    await flushPromises()
    expect(mocks.list).not.toHaveBeenCalled()
    expect(wrapper.find('[data-skeleton="true"]').exists()).toBe(false)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('apiError.selectTenantFirst')
    wrapper.unmount()
  })
})
