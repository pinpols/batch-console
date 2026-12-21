// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { enableAutoUnmount, flushPromises, shallowMount } from '@vue/test-utils'
import UserAccountList from './UserAccountList.vue'

const mocks = vi.hoisted(() => ({ listUsers: vi.fn() }))
vi.mock('@/api/userAccounts', () => ({
  listUsers: mocks.listUsers,
  createUser: vi.fn(),
  updateUser: vi.fn(),
  enableUser: vi.fn(),
  disableUser: vi.fn(),
  resetUserPassword: vi.fn(),
}))
vi.mock('@/stores/tenant', () => ({
  useTenantStore: () => ({
    tenantId: 'tenant-a',
    registerTenantChangeGuard: vi.fn(() => vi.fn()),
  }),
}))
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    hasPermission: () => true,
    userInfo: { username: 'admin', permissions: ['ROLE_ADMIN'] },
  }),
}))
vi.mock('@/composables/useWriteAvailability', () => ({
  useWriteAvailability: () => ({ writesFrozen: { value: false }, ensureWriteAvailable: () => true }),
}))
vi.mock('@/composables/useDangerConfirm', () => ({ confirmDanger: vi.fn() }))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), warning: vi.fn() }),
  ElMessageBox: { confirm: vi.fn() },
}))
vi.mock('@/composables/useBriefActionLoading', () => ({
  useBriefActionLoading: () => {
    const busy = { value: false }
    return {
      busy,
      run: async <T,>(fn: () => T | Promise<T>): Promise<T> => {
        busy.value = true
        try {
          return await fn()
        } finally {
          busy.value = false
        }
      },
    }
  },
}))

enableAutoUnmount(afterEach)

const table = defineComponent({ name: 'ElTable', props: ['data'], template: '<div />' })
const dataState = defineComponent({
  name: 'DataState',
  props: ['loading', 'error', 'hasData'],
  template: '<div><slot /></div>',
})
const statusSegment = defineComponent({
  name: 'StatusSegment',
  props: ['modelValue'],
  emits: ['update:modelValue'],
  template: '<div class="status-segment" />',
})
function page(items: { id: number; username: string; enabled: boolean }[], total = items.length) {
  return { total, pageNo: 1, pageSize: 15, items }
}
function pending<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: Error) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}
function render() {
  return shallowMount(UserAccountList, {
    global: {
      stubs: {
        ElTable: table,
        DataState: dataState,
        StatusSegment: statusSegment,
        ListPageQueryBar: { template: '<div />' },
        TablePagerBar: true,
        PageContainer: { template: '<div><slot /></div>' },
        ElTableColumn: true,
        ElInput: true,
        ElButton: true,
        ElTag: true,
        ElTooltip: true,
        ElDialog: true,
      },
    },
  })
}

beforeEach(() => {
  mocks.listUsers
    .mockReset()
    .mockResolvedValue(page([{ id: 1, username: 'initial', enabled: true }]))
})

describe('用户账号列表请求乱序', () => {
  it('旧请求晚到失败不清空新列表、不覆盖错误与加载状态', async () => {
    const enabledRequest = pending<ReturnType<typeof page>>()
    const disabledRequest = pending<ReturnType<typeof page>>()
    mocks.listUsers.mockImplementation((query: { enabled?: boolean }) => {
      if (query.enabled === true) return enabledRequest.promise
      if (query.enabled === false) return disabledRequest.promise
      return Promise.resolve(page([]))
    })
    const wrapper = render()
    await flushPromises()
    const segment = wrapper.findComponent(statusSegment)
    segment.vm.$emit('update:modelValue', 'enabled')
    await flushPromises()
    segment.vm.$emit('update:modelValue', 'disabled')
    await flushPromises()

    const current = page([{ id: 2, username: 'disabled-user', enabled: false }])
    disabledRequest.resolve(current)
    await flushPromises()
    expect(wrapper.findComponent(table).props('data')).toEqual(current.items)
    expect(wrapper.findComponent(dataState).props('error')).toBeNull()
    expect(wrapper.findComponent(dataState).props('loading')).toBe(false)

    enabledRequest.reject(new Error('old enabled request failed'))
    await flushPromises()
    expect(wrapper.findComponent(table).props('data')).toEqual(current.items)
    expect(wrapper.findComponent(dataState).props('error')).toBeNull()
    expect(wrapper.findComponent(dataState).props('loading')).toBe(false)
  })
})
