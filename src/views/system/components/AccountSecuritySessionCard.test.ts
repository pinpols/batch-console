// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import AccountSecuritySessionCard from './AccountSecuritySessionCard.vue'
import { resetAccountSecurityState, useAccountSecurityState } from './useAccountSecurityState'
import { authApi } from '@/api/auth'
import { passkeyApi, totpApi } from '@/api/authFactors'

vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>()
  return {
    ...actual,
    useI18n: () => ({
      t: (key: string, params?: Record<string, unknown>) =>
        params?.count !== undefined ? `${key}:${params.count}` : key,
    }),
  }
})

describe('AccountSecuritySessionCard', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    resetAccountSecurityState()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    resetAccountSecurityState()
  })

  it('reflects actual account binding counts from shared factor state (F4)', async () => {
    vi.spyOn(authApi, 'capabilities').mockResolvedValue({
      passwordEnabled: true,
      oidcEnabled: false,
      passkeyEnabled: true,
      totpEnabled: true,
      trustedDeviceEnabled: false,
    })
    vi.spyOn(passkeyApi, 'list').mockResolvedValue([
      {
        id: 1,
        label: 'MacBook Touch ID',
        transports: ['internal'],
        backupEligible: true,
        backupState: true,
      },
    ])
    vi.spyOn(totpApi, 'status').mockResolvedValue({
      enabled: true,
      remainingRecoveryCodes: 8,
    })

    const wrapper = mount(AccountSecuritySessionCard, {
      props: {
        sessionCreatedAt: '2026-12-26T08:00:00Z',
        authenticatedAt: '2026-12-26T08:00:00Z',
        lastStrongAuthAt: '2026-12-26T08:00:00Z',
        authMethods: ['pwd', 'totp'],
        authLevel: 'STRONG',
      },
      global: {
        stubs: {
          'el-tag': { template: '<span class="tag-stub"><slot /></span>' },
        },
      },
    })

    await flushPromises()
    const tags = wrapper.findAll('.tag-stub').map((n) => n.text())
    expect(tags).toEqual([
      'myAccount.authLevelStrong',
      'myAccount.authMethodPassword',
      'myAccount.authMethodTotp',
    ])
    expect(wrapper.text()).toContain('myAccount.enrolledPasskeyCount:1')
    expect(wrapper.text()).toContain('myAccount.enrolledBound')
    wrapper.unmount()
  })

  it('distinguishes load failure from genuinely unbound and shows unknown when authMethods missing (F4)', async () => {
    vi.spyOn(authApi, 'capabilities').mockResolvedValue({
      passwordEnabled: true,
      oidcEnabled: false,
      passkeyEnabled: true,
      totpEnabled: true,
      trustedDeviceEnabled: false,
    })
    vi.spyOn(passkeyApi, 'list').mockRejectedValue(new Error('network down'))
    vi.spyOn(totpApi, 'status').mockResolvedValue({
      enabled: false,
      remainingRecoveryCodes: 0,
    })

    const wrapper = mount(AccountSecuritySessionCard, {
      props: {},
      global: {
        stubs: {
          'el-tag': { template: '<span class="tag-stub"><slot /></span>' },
        },
      },
    })

    await flushPromises()
    const tags = wrapper.findAll('.tag-stub').map((n) => n.text())
    expect(tags).toEqual(['myAccount.authLevelUnknown', 'myAccount.authMethodUnknown'])
    expect(wrapper.text()).toContain('myAccount.enrolledLoadFailed')
    expect(wrapper.text()).toContain('myAccount.enrolledNotBound')
    wrapper.unmount()
  })

  it('prevents stale refreshAll response from overwriting newer passkey/totp state (P2-03)', async () => {
    const { useAccountSecurityState } = await import('./useAccountSecurityState')
    const state = useAccountSecurityState()

    vi.spyOn(authApi, 'capabilities').mockResolvedValue({
      passwordEnabled: true,
      oidcEnabled: false,
      passkeyEnabled: true,
      totpEnabled: true,
      trustedDeviceEnabled: false,
    })

    let resolveOldPasskeys!: (v: never[]) => void
    let resolveOldTotp!: (v: { enabled: boolean; remainingRecoveryCodes: number }) => void

    vi.spyOn(passkeyApi, 'list')
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveOldPasskeys = resolve
          }),
      )
      .mockResolvedValueOnce([
        {
          id: 9,
          label: 'New Touch ID',
          transports: ['internal'],
          backupEligible: true,
          backupState: true,
        },
      ])

    vi.spyOn(totpApi, 'status')
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveOldTotp = resolve
          }),
      )
      .mockResolvedValueOnce({ enabled: true, remainingRecoveryCodes: 10 })

    // 1. 发起全量刷新（慢响应）
    const fullRefresh = state.refreshAll('alice::t1')
    await flushPromises()

    // 2. 在旧响应回来前，发起单项刷新并拿到最新状态
    await state.refreshPasskeys()
    await state.refreshTotp()
    expect(state.passkeys.value).toHaveLength(1)
    expect(state.totpStatus.value?.enabled).toBe(true)

    // 3. 旧的全量刷新响应迟到返回，不得覆盖最新状态
    resolveOldPasskeys([])
    resolveOldTotp({ enabled: false, remainingRecoveryCodes: 0 })
    await fullRefresh

    expect(state.passkeys.value).toHaveLength(1)
    expect(state.totpStatus.value?.enabled).toBe(true)
  })

  it('deduplicates concurrent refreshAll calls within the same account scope', async () => {
    const state = useAccountSecurityState()
    const capsSpy = vi.spyOn(authApi, 'capabilities').mockResolvedValue({
      passwordEnabled: true,
      oidcEnabled: false,
      passkeyEnabled: false,
      totpEnabled: false,
      trustedDeviceEnabled: false,
    })

    // 模拟桌面/移动端多卡片及 KeepAlive 同时触发 refreshAll
    await Promise.all([
      state.refreshAll('alice::t1'),
      state.refreshAll('alice::t1'),
      state.refreshAll('alice::t1'),
    ])
    expect(capsSpy).toHaveBeenCalledTimes(1)

    // 切换作用域后应重新拉取
    await state.refreshAll('bob::t2')
    expect(capsSpy).toHaveBeenCalledTimes(2)
  })
})
