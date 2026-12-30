// @vitest-environment jsdom
import { defineComponent, h, KeepAlive, reactive, ref } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia } from 'pinia'
import { i18n } from '@/locales'
import { resolveTenantSwitchNavigation } from '@/composables/tenantSwitchRoutePolicy'

const tenantState = reactive({
  tenantId: 'tenant-a',
  revision: 1,
  tenantSwitching: false,
  tenantSwitchError: null as string | null,
})

const mocks = vi.hoisted(() => ({
  queryOperationAudits: vi.fn(),
}))

vi.mock('@/stores/tenant', () => ({
  useTenantStore: () => tenantState,
}))

vi.mock('@/api/operationAudits', () => ({
  queryOperationAudits: (...args: unknown[]) => mocks.queryOperationAudits(...args),
}))

import OperationAuditList from './OperationAuditList.vue'

enableAutoUnmount(afterEach)

const ProTableStub = defineComponent({
  name: 'ProTable',
  props: ['page', 'pageSize', 'data', 'total'],
  emits: ['update:page', 'update:pageSize', 'change', 'reset'],
  setup(props, { emit, slots }) {
    return () =>
      h('div', { class: 'pro-table-harness' }, [
        slots.query?.(),
        h(
          'button',
          {
            class: 'btn-page-2',
            onClick: () => {
              emit('update:page', 2)
              emit('change')
            },
          },
          'page-2',
        ),
        h('span', { class: 'current-page' }, String(props.page)),
      ])
  },
})

const ListPageQueryBarStub = defineComponent({
  name: 'ListPageQueryBar',
  emits: ['search', 'reset', 'refresh'],
  setup(_, { emit, slots }) {
    return () =>
      h('div', { class: 'query-bar-harness' }, [
        slots.default?.(),
        h('button', { class: 'btn-refresh', onClick: () => emit('refresh') }, 'refresh'),
        h('button', { class: 'btn-reset', onClick: () => emit('reset') }, 'reset'),
      ])
  },
})

const ConfigReleaseStub = defineComponent({
  name: 'ConfigReleaseStub',
  setup() {
    return () => h('div', { class: 'release-stub' }, 'release')
  },
})

describe('OperationAuditList KeepAlive route & tenant context sync (FE-IA-1229-01)', () => {
  beforeEach(() => {
    tenantState.tenantId = 'tenant-a'
    tenantState.revision = 1
    tenantState.tenantSwitching = false
    tenantState.tenantSwitchError = null
    mocks.queryOperationAudits.mockReset()
    mocks.queryOperationAudits.mockResolvedValue({ items: [], total: 40 })
  })

  it('同租户在 KeepAlive 缓存下从发布 42→审计→发布 99→审计→翻页/刷新全程请求 aggregateId=99，且重置与切租户不残留旧对象', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/config/management', component: ConfigReleaseStub },
        { path: '/observability/audit', component: OperationAuditList },
      ],
    })

    const AppShell = defineComponent({
      setup() {
        const keyRef = ref(0)
        return () =>
          h(RouterView, null, {
            default: ({ Component, route }: { Component: unknown; route: { path: string } }) =>
              h(
                KeepAlive,
                null,
                Component ? [h(Component as never, { key: `${route.path}-${keyRef.value}` })] : [],
              ),
          })
      },
    })

    await router.push({
      path: '/observability/audit',
      query: { aggregateType: 'config_release', aggregateId: '42' },
    })
    await router.isReady()

    const wrapper = mount(AppShell, {
      global: {
        plugins: [createPinia(), i18n, router],
        stubs: {
          PageContainer: { template: '<div><slot /></div>' },
          PageHeader: { template: '<div><slot /><slot name="actions" /></div>' },
          SectionCard: { template: '<div><slot /></div>' },
          SavedFiltersMenu: true,
          ProTable: ProTableStub,
          ListPageQueryBar: ListPageQueryBarStub,
          DateRangePresetPicker: true,
          DatetimeColumn: true,
          CopyableText: true,
          JsonPreviewPopover: true,
          ElFormItem: { template: '<div><slot /></div>' },
          ElInput: { template: '<input />' },
          ElSelect: { template: '<select />' },
          ElOption: { template: '<option />' },
          ElTableColumn: { template: '<div />' },
          ElTag: { template: '<span />' },
          ElTooltip: { template: '<span><slot /></span>' },
          ElButton: { template: '<button><slot /></button>' },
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

    // 返回配置发布页切换选中 99（审计页进入 KeepAlive 失活态）
    await router.push({ path: '/config/management', query: { tab: 'releases', id: '99' } })
    await flushPromises()

    // 再次进入审计页（aggregateId=99）：激活后必须立即用 99 重查第 1 页
    const callsBefore99 = mocks.queryOperationAudits.mock.calls.length
    await router.push({
      path: '/observability/audit',
      query: { aggregateType: 'config_release', aggregateId: '99' },
    })
    await flushPromises()
    expect(mocks.queryOperationAudits).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-a',
        aggregateType: 'config_release',
        aggregateId: '99',
        pageNo: 1,
      }),
    )

    // 翻至第 2 页：必须携带 aggregateId=99&pageNo=2，绝不能回退到 42
    await wrapper.get('.btn-page-2').trigger('click')
    await flushPromises()
    expect(mocks.queryOperationAudits).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-a',
        aggregateType: 'config_release',
        aggregateId: '99',
        pageNo: 2,
      }),
    )

    // 点击刷新：仍保持 aggregateId=99，不回退 42
    await wrapper.get('.btn-refresh').trigger('click')
    await flushPromises()
    expect(mocks.queryOperationAudits).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-a',
        aggregateType: 'config_release',
        aggregateId: '99',
        pageNo: 2,
      }),
    )

    // 确认切到 99 后所有发出请求无一携带旧 aggregateId=42
    const callsAfter99 = mocks.queryOperationAudits.mock.calls.slice(callsBefore99)
    expect(callsAfter99.length).toBeGreaterThanOrEqual(3)
    expect(callsAfter99.every(([params]) => params.aggregateId === '99')).toBe(true)

    // 点击重置：清除本地筛选并同步剥离 URL 中的 aggregateId，重新进入发布 42 仍可正确回填
    await wrapper.get('.btn-reset').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query.aggregateId).toBeUndefined()
    expect(mocks.queryOperationAudits).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-a',
        aggregateId: undefined,
        pageNo: 1,
      }),
    )
    await router.push({ path: '/config/management', query: { tab: 'releases', id: '42' } })
    await flushPromises()
    await router.push({
      path: '/observability/audit',
      query: { aggregateType: 'config_release', aggregateId: '42' },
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

    // 跨租户切换：模拟 useTenantSwitch 顺序（先 tenantSwitching=true 并经路由策略剥离 aggregateId，再提交新租户）
    const callsBeforeSwitch = mocks.queryOperationAudits.mock.calls.length
    tenantState.tenantSwitching = true
    const cleaned = resolveTenantSwitchNavigation(
      router.currentRoute.value.path,
      router.currentRoute.value.query as Record<string, unknown>,
    )
    expect(cleaned).toEqual({
      path: '/observability/audit',
      query: { aggregateType: 'config_release' },
    })
    await router.replace(cleaned!)
    await flushPromises()
    // 切换进行中不得拿旧租户发空过滤请求
    expect(mocks.queryOperationAudits.mock.calls.length).toBe(callsBeforeSwitch)

    tenantState.tenantId = 'tenant-b'
    tenantState.revision = 2
    tenantState.tenantSwitching = false
    await flushPromises()
    expect(mocks.queryOperationAudits).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-b',
        aggregateType: 'config_release',
        aggregateId: undefined,
        pageNo: 1,
      }),
    )

    // 目标租户翻页同样不携带原租户 aggregateId
    await wrapper.get('.btn-page-2').trigger('click')
    await flushPromises()
    expect(mocks.queryOperationAudits).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-b',
        aggregateId: undefined,
        pageNo: 2,
      }),
    )
  })
})
