// @vitest-environment jsdom
import { reactive, nextTick } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const routeState = reactive<{
  path: string
  meta: Record<string, unknown>
  query: Record<string, string | undefined>
}>({
  path: '/observability/audit',
  meta: {},
  query: { aggregateType: 'config_release', aggregateId: '42' },
})

const tenantState = reactive({
  tenantId: 'tenant-a',
  revision: 1,
  tenantSwitching: false,
  tenantSwitchError: null as string | null,
})

const mocks = vi.hoisted(() => ({
  queryOperationAudits: vi.fn(),
  push: vi.fn(),
}))

import { createPinia } from 'pinia'
import { i18n } from '@/locales'

vi.mock('vue-router', () => ({
  RouterLink: { template: '<a><slot /></a>' },
  useRoute: () => routeState,
  useRouter: () => ({ push: mocks.push }),
}))

vi.mock('@/stores/tenant', () => ({
  useTenantStore: () => tenantState,
}))

vi.mock('@/api/operationAudits', () => ({
  queryOperationAudits: (...args: unknown[]) => mocks.queryOperationAudits(...args),
}))

import OperationAuditList from './OperationAuditList.vue'

describe('OperationAuditList route & tenant context sync', () => {
  beforeEach(() => {
    routeState.path = '/observability/audit'
    routeState.query = { aggregateType: 'config_release', aggregateId: '42' }
    tenantState.tenantId = 'tenant-a'
    tenantState.revision = 1
    tenantState.tenantSwitching = false
    tenantState.tenantSwitchError = null
    mocks.queryOperationAudits.mockReset()
    mocks.queryOperationAudits.mockResolvedValue({ items: [], total: 0 })
  })

  it('syncs aggregateId when navigating from release #42 to #99 and clears on tenant switch', async () => {
    mount(OperationAuditList, {
      global: {
        plugins: [createPinia(), i18n],
        stubs: {
          ListPageLayout: {
            template: '<div><slot /><slot name="query" /><slot name="table" /></div>',
          },
          ListPageQueryBar: { template: '<div><slot /></div>' },
          ProTable: { template: '<div />' },
          TablePagerBar: { template: '<div />' },
          ActionFeedbackBanner: { template: '<div />' },
          CopyableText: { template: '<span />' },
          ElFormItem: { template: '<div><slot /></div>' },
          ElInput: { template: '<input />' },
          ElSelect: { template: '<select />' },
          ElOption: { template: '<option />' },
          ElDatePicker: { template: '<input />' },
          ElTableColumn: { template: '<div />' },
          ElTag: { template: '<span />' },
          ElTooltip: { template: '<span><slot /></span>' },
        },
      },
    })

    await flushPromises()
    expect(mocks.queryOperationAudits).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-a',
        aggregateType: 'config_release',
        aggregateId: '42',
        pageNo: 1,
      }),
    )

    // 模拟 keep-alive 复用页面时，从发布 #99 再次进入审计页
    routeState.query = { aggregateType: 'config_release', aggregateId: '99' }
    await nextTick()
    await flushPromises()
    expect(mocks.queryOperationAudits).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-a',
        aggregateType: 'config_release',
        aggregateId: '99',
        pageNo: 1,
      }),
    )

    // 模拟切换租户后 URL 已清除 aggregateId，本地缓存筛选同步清除
    routeState.query = { aggregateType: 'config_release' }
    tenantState.tenantId = 'tenant-b'
    tenantState.revision = 2
    await nextTick()
    await flushPromises()
    expect(mocks.queryOperationAudits).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-b',
        aggregateType: 'config_release',
        aggregateId: undefined,
        pageNo: 1,
      }),
    )
  })
})
