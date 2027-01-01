// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SelfServicePanel from './SelfServicePanel.vue'

const state = vi.hoisted(() => ({
  query: {} as Record<string, string>,
  push: vi.fn(),
  replace: vi.fn(),
  permissions: new Set<string>(),
  canManageSystem: false,
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: state.query }),
  useRouter: () => ({ push: state.push, replace: state.replace }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => ({ tenantId: 'ta' }) }))
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    userInfo: { userId: 'u1' },
    hasPermission: (perm: string) => state.permissions.has(perm),
    canAccess: (role: string) => state.permissions.has(`ROLE_${role}`),
  }),
}))
vi.mock('@/composables/useRouteAccess', () => ({
  useRouteAccess: () => ({ canOpenPath: () => true }),
}))
vi.mock('@/composables/usePermission', () => ({
  usePermission: () => ({ canManageSystem: ref(state.canManageSystem) }),
}))
vi.mock('@/composables/useTenantReload', () => ({ useTenantReload: vi.fn() }))
vi.mock('@/composables/useDrawerAutoClose', () => ({ useDrawerAutoClose: vi.fn() }))
vi.mock('@/api/approvals', () => ({
  queryApprovalsPage: vi.fn().mockResolvedValue({ total: 0, items: [] }),
}))

const slot = { template: '<div><slot name="actions" /><slot /></div>' }

function mountPanel() {
  return mount(SelfServicePanel, {
    global: {
      stubs: {
        PageContainer: slot,
        PageHeader: slot,
        SectionCard: slot,
        ElButton: slot,
        ElIcon: slot,
        ElTag: slot,
        ElCollapseTransition: slot,
        ElDrawer: {
          props: ['modelValue'],
          template:
            '<div class="drawer" :data-open="modelValue"><slot /><slot name="footer" /></div>',
        },
        ElDialog: {
          props: ['modelValue'],
          template:
            '<div class="dialog" :data-open="modelValue"><slot /><slot name="footer" /></div>',
        },
        SelfServiceQuotaTab: true,
        SelfServiceQuotaChangeTab: true,
        SelfServiceRerunTab: true,
        SelfServiceCompensationTab: true,
        SelfServiceNotifSubsTab: true,
        SelfServiceMyAuditsTab: true,
        SelfServiceTriggerPauseTab: true,
      },
    },
  })
}

describe('SelfServicePanel 失败作业卡片跳转', () => {
  beforeEach(() => {
    state.query = {}
    state.push.mockReset()
    state.replace.mockReset()
    state.permissions = new Set(['ROLE_TENANT_USER'])
    state.canManageSystem = false
  })

  it('点击失败作业快捷直达卡片跳转到带失败筛选的作业运行列表', async () => {
    const wrapper = mountPanel()
    await flushPromises()
    const failedCard = wrapper
      .findAll('.service-shortcut-card')
      .find((card) => card.text().includes('selfServicePanel.tabFailedJobs'))!

    await failedCard.trigger('click')
    expect(state.push).toHaveBeenCalledWith({
      path: '/monitor/job-instances',
      query: { statuses: 'FAILED,PARTIAL_FAILED', range: 'all' },
    })
    expect(wrapper.get('.drawer').attributes('data-open')).toBe('false')
  })

  it('旧深链 ?action=failedJobs 重定向到带失败筛选的作业运行列表', async () => {
    state.query = { action: 'failedJobs' }
    mountPanel()
    await flushPromises()
    expect(state.replace).toHaveBeenCalledWith({
      path: '/monitor/job-instances',
      query: { statuses: 'FAILED,PARTIAL_FAILED', range: 'all' },
    })
  })

  it('租户用户点击重跑/补偿在右侧抽屉打开申请表单；管理员不展示重跑/补偿与触发器卡片，快捷直达包含账号与安全', async () => {
    const tenantUserWrapper = mountPanel()
    await flushPromises()
    const rerunCard = tenantUserWrapper
      .findAll('.service-card')
      .find((card) => card.text().includes('selfServicePanel.tabRerun'))!
    await rerunCard.trigger('click')
    const drawers = tenantUserWrapper.findAll('.drawer')
    expect(drawers[0].attributes('data-open')).toBe('false')
    expect(drawers[1].attributes('data-open')).toBe('true')

    state.permissions = new Set(['ROLE_ADMIN'])
    state.canManageSystem = true
    state.push.mockReset()
    const adminWrapper = mountPanel()
    await flushPromises()
    expect(
      adminWrapper
        .findAll('.service-card, .service-shortcut-card')
        .some((card) => card.text().includes('selfServicePanel.tabRerun')),
    ).toBe(false)
    expect(
      adminWrapper
        .findAll('.service-card, .service-shortcut-card')
        .some((card) => card.text().includes('selfServicePanel.tabCompensation')),
    ).toBe(false)
    expect(
      adminWrapper
        .findAll('.service-card, .service-shortcut-card')
        .some((card) => card.text().includes('selfServicePanel.tabTriggerPause')),
    ).toBe(false)

    const accountCard = adminWrapper
      .findAll('.service-shortcut-card')
      .find((card) => card.text().includes('selfServicePanel.tabAccountSecurity'))!
    await accountCard.trigger('click')
    expect(state.push).toHaveBeenCalledWith({ path: '/system/me' })
  })

  it('点击我的配额用量卡片在右侧抽屉打开配额面板并同步 action 深链', async () => {
    const wrapper = mountPanel()
    await flushPromises()
    const quotaCard = wrapper
      .findAll('.service-card')
      .find((card) => card.text().includes('selfServicePanel.tabQuota'))!

    await quotaCard.trigger('click')
    expect(wrapper.get('.drawer').attributes('data-open')).toBe('true')
    expect(wrapper.find('self-service-quota-tab-stub').exists()).toBe(true)
    expect(wrapper.find('.service-catalog__inline').exists()).toBe(false)
    expect(state.replace).toHaveBeenCalledWith({ query: { action: 'quota' } })
  })

  it('深链 ?action=quota 直接打开配额用量抽屉', async () => {
    state.query = { action: 'quota' }
    const wrapper = mountPanel()
    await flushPromises()
    expect(wrapper.get('.drawer').attributes('data-open')).toBe('true')
    expect(wrapper.find('self-service-quota-tab-stub').exists()).toBe(true)
  })
})
