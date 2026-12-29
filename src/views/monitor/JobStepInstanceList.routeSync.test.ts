// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { reactive, ref } from 'vue'
import JobStepInstanceList from './JobStepInstanceList.vue'

const state = vi.hoisted(() => ({
  tenant: {
    tenantId: 'tenant-a',
    tenantSwitching: false,
    tenantSwitchError: null as unknown,
  },
  route: { path: '/monitor/job-steps', query: {} as Record<string, string> },
  querySteps: vi.fn(),
  reloadCallbacks: [] as Array<() => unknown>,
}))

vi.mock('vue-router', () => ({
  useRoute: () => state.route,
}))
vi.mock('@/stores/tenant', () => ({
  useTenantStore: () => state.tenant,
}))
vi.mock('@/composables/useTenantReload', () => ({
  useTenantReload: (fn: () => unknown) => {
    state.reloadCallbacks.push(fn)
    void fn()
  },
}))
vi.mock('@/composables/queries/useConsoleMeta', () => ({
  useConsoleMetaEnumsQuery: () => ({ data: ref({}) }),
}))
vi.mock('@/api/jobStepInstances', () => ({
  queryJobStepInstancePage: state.querySteps,
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))

enableAutoUnmount(afterEach)

const stubs = {
  PageContainer: { template: '<div><slot /></div>' },
  ListPageQueryBar: { template: '<div><slot /></div>' },
  ProTable: { template: '<div><slot /></div>' },
  MetaSelect: true,
  StatusTag: true,
  DatetimeText: true,
  CopyableText: true,
  ErrorDetailsText: true,
  ElAlert: true,
  ElFormItem: { template: '<div><slot /></div>' },
  ElInput: true,
  ElTableColumn: true,
}

describe('JobStepInstanceList 路由同步与切租户筛选清理', () => {
  beforeEach(() => {
    state.tenant = reactive({
      tenantId: 'tenant-a',
      tenantSwitching: false,
      tenantSwitchError: null as unknown,
    })
    state.route = reactive({
      path: '/monitor/job-steps',
      query: { jobInstanceId: '101' } as Record<string, string>,
    })
    state.reloadCallbacks = []
    state.querySteps.mockReset().mockResolvedValue({ items: [], total: 0 })
  })

  it('响应二次深链、普通菜单返回清空、失活路由隔离与切租户静默清理', async () => {
    mount(JobStepInstanceList, { global: { stubs } })
    await flushPromises()
    expect(state.querySteps).toHaveBeenLastCalledWith(
      expect.objectContaining({ tenantId: 'tenant-a', jobInstanceId: '101' }),
    )

    // 离开本页前往其他携带 instanceId 的页面，失活缓存页不得串读
    state.route.path = '/monitor/job-instances'
    state.route.query = { instanceId: '999' }
    await flushPromises()
    expect(state.querySteps).toHaveBeenCalledTimes(1)

    // 二次深链回到本页：同步为 202
    state.route.path = '/monitor/job-steps'
    state.route.query = { jobInstanceId: '202' }
    await flushPromises()
    expect(state.querySteps).toHaveBeenLastCalledWith(
      expect.objectContaining({ tenantId: 'tenant-a', jobInstanceId: '202' }),
    )

    // 从普通菜单返回（无 query）：清空上次深链残留
    state.route.query = {}
    await flushPromises()
    expect(state.querySteps).toHaveBeenLastCalledWith(
      expect.objectContaining({ tenantId: 'tenant-a', jobInstanceId: undefined }),
    )

    // 模拟真实切租户时序：先进入 tenantSwitching=true 并剥离 URL 参数，不得对旧租户多发请求
    state.route.query = { jobInstanceId: '303' }
    await flushPromises()
    const callsBeforeSwitch = state.querySteps.mock.calls.length
    state.tenant.tenantSwitching = true
    state.route.query = {}
    await flushPromises()
    expect(state.querySteps).toHaveBeenCalledTimes(callsBeforeSwitch)

    // 权限就绪后切换到 tenant-b，仅对新租户发起一次无旧对象 ID 的查询
    state.tenant.tenantId = 'tenant-b'
    state.tenant.tenantSwitching = false
    await Promise.all(state.reloadCallbacks.map((cb) => cb()))
    await flushPromises()
    expect(state.querySteps).toHaveBeenCalledTimes(callsBeforeSwitch + 1)
    expect(state.querySteps).toHaveBeenLastCalledWith(
      expect.objectContaining({ tenantId: 'tenant-b', jobInstanceId: undefined }),
    )
  })
})
