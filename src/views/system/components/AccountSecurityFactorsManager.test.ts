// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, KeepAlive, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { ElMessage, ElMessageBox } from 'element-plus'
import AccountSecurityFactorsManager from './AccountSecurityFactorsManager.vue'
import { resetAccountSecurityState } from './useAccountSecurityState'
import { authApi } from '@/api/auth'
import { passkeyApi, totpApi, trustedDeviceApi } from '@/api/authFactors'
import * as webauthn from '@/utils/webauthn'
import { useAuthStore } from '@/stores/auth'

const replaceMock = vi.fn()

vi.mock('vue-router', () => ({
  useRouter: () => ({ replace: replaceMock }),
}))

vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>()
  return {
    ...actual,
    useI18n: () => ({
      t: (key: string) => key,
    }),
  }
})

const commonStubs = {
  'el-button': {
    emits: ['click'],
    template: '<button type="button" @click="$emit(\'click\')"><slot /></button>',
  },
  'el-tag': { template: '<span class="tag-stub"><slot /></span>' },
  'el-dialog': {
    props: ['modelValue'],
    template: '<div v-if="modelValue" class="dialog-stub"><slot /></div>',
  },
  'el-input': {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template: '<input />',
  },
}

describe('AccountSecurityFactorsManager lifecycle & state guards (F3, P2-07, P2-08)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    resetAccountSecurityState()
    replaceMock.mockReset()
    vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close: vi.fn() }))
    vi.spyOn(ElMessage, 'info').mockImplementation(() => ({ close: vi.fn() }))
    vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close: vi.fn() }))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    resetAccountSecurityState()
  })

  it('clears TOTP secret on KeepAlive deactivation and ignores late setup responses (F3)', async () => {
    vi.spyOn(authApi, 'capabilities').mockResolvedValue({
      passwordEnabled: true,
      oidcEnabled: false,
      passkeyEnabled: false,
      totpEnabled: true,
      trustedDeviceEnabled: false,
    })
    vi.spyOn(totpApi, 'status').mockResolvedValue({ enabled: false, remainingRecoveryCodes: 0 })

    let resolveSetup!: (val: {
      secret: string
      otpauthUri: string
      issuer: string
      accountName: string
    }) => void
    vi.spyOn(totpApi, 'setup')
      .mockResolvedValueOnce({
        secret: 'SECRET_VISIBLE_ONCE',
        otpauthUri: 'otpauth://totp/OtterFlow:alice?secret=SECRET_VISIBLE_ONCE',
        issuer: 'OtterFlow',
        accountName: 'alice',
      })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSetup = resolve
          }),
      )

    const visible = ref(true)
    const Host = defineComponent({
      components: { KeepAlive, AccountSecurityFactorsManager },
      setup: () => ({ visible }),
      template: '<KeepAlive><AccountSecurityFactorsManager v-if="visible" /></KeepAlive>',
    })

    const wrapper = mount(Host, { global: { stubs: commonStubs } })
    await flushPromises()
    await wrapper.find('button').trigger('click')
    await flushPromises()
    // 弹窗内直接展示本地 QR 二维码与系统验证器直链；展开手动密钥可见原始 secret
    expect(wrapper.find('a[href^="otpauth://totp/"]').exists()).toBe(true)
    expect(wrapper.find('svg path').exists()).toBe(true)
    const manualToggle = wrapper
      .findAll('button')
      .find((b) => b.text().includes('myAccount.totpManualToggle'))
    expect(manualToggle).toBeDefined()
    await manualToggle!.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('SECRET_VISIBLE_ONCE')

    visible.value = false
    await flushPromises()
    visible.value = true
    await flushPromises()
    expect(wrapper.text()).not.toContain('SECRET_VISIBLE_ONCE')
    expect(wrapper.find('a[href^="otpauth://totp/"]').exists()).toBe(false)

    const enableBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('myAccount.btnEnableTotp'))
    await enableBtn!.trigger('click')
    visible.value = false
    await flushPromises()
    resolveSetup({
      secret: 'LATE_STALE_SECRET',
      otpauthUri: 'otpauth://totp/OtterFlow:alice?secret=LATE_STALE_SECRET',
      issuer: 'OtterFlow',
      accountName: 'alice',
    })
    await flushPromises()
    visible.value = true
    await flushPromises()
    expect(wrapper.text()).not.toContain('LATE_STALE_SECRET')
    expect(wrapper.find('a[href^="otpauth://totp/"]').exists()).toBe(false)

    wrapper.unmount()
  })

  it('hides enable button while loading or on load error and offers retry instead (P2-07)', async () => {
    vi.spyOn(authApi, 'capabilities').mockResolvedValue({
      passwordEnabled: true,
      oidcEnabled: false,
      passkeyEnabled: false,
      totpEnabled: true,
      trustedDeviceEnabled: false,
    })

    let rejectStatus!: (err: Error) => void
    const statusSpy = vi
      .spyOn(totpApi, 'status')
      .mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            rejectStatus = reject
          }),
      )
      .mockResolvedValueOnce({ enabled: false, remainingRecoveryCodes: 0 })

    const wrapper = mount(AccountSecurityFactorsManager, { global: { stubs: commonStubs } })
    await flushPromises()

    // 加载中不得展示启用按钮
    expect(wrapper.text()).toContain('common.loading')
    expect(wrapper.text()).not.toContain('myAccount.btnEnableTotp')

    // 加载失败展示重试，不得展示启用按钮
    rejectStatus(new Error('network error'))
    await flushPromises()
    expect(wrapper.text()).toContain('myAccount.enrolledLoadFailed')
    expect(wrapper.text()).toContain('common.retry')
    expect(wrapper.text()).not.toContain('myAccount.btnEnableTotp')

    // 点击重试后成功拿到未绑定状态，才展示启用按钮
    await wrapper.find('button').trigger('click')
    await flushPromises()
    expect(statusSpy).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('myAccount.btnEnableTotp')
    wrapper.unmount()
  })

  it('logs out and skips refreshTotp when disable revokes current session (P2-08)', async () => {
    vi.spyOn(authApi, 'capabilities').mockResolvedValue({
      passwordEnabled: true,
      oidcEnabled: false,
      passkeyEnabled: false,
      totpEnabled: true,
      trustedDeviceEnabled: false,
    })
    const statusSpy = vi
      .spyOn(totpApi, 'status')
      .mockResolvedValue({ enabled: true, remainingRecoveryCodes: 5 })
    vi.spyOn(totpApi, 'disable').mockResolvedValue({
      disabled: true,
      sessionsRevoked: true,
      reauthenticationRequired: true,
    })
    type PromptResult = Awaited<ReturnType<typeof ElMessageBox.prompt>>
    vi.spyOn(ElMessageBox, 'prompt')
      .mockResolvedValueOnce({ value: 'my-password', action: 'confirm' } as PromptResult)
      .mockResolvedValueOnce({ value: '123456', action: 'confirm' } as PromptResult)

    const auth = useAuthStore()
    const logoutSpy = vi.spyOn(auth, 'logout').mockResolvedValue(true)

    const wrapper = mount(AccountSecurityFactorsManager, { global: { stubs: commonStubs } })
    await flushPromises()
    statusSpy.mockClear()

    const disableBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('myAccount.btnDisableTotp'))
    expect(disableBtn).toBeDefined()
    await disableBtn!.trigger('click')
    await flushPromises()

    expect(ElMessage.success).toHaveBeenCalledWith('myAccount.totpDisabledReauth')
    expect(logoutSpy).toHaveBeenCalledTimes(1)
    expect(replaceMock).toHaveBeenCalledWith('/login')
    // 当前会话已被吊销，不得再用失效会话继续拉取 TOTP 状态
    expect(statusSpy).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('skips login redirect when auth.logout returns false due to session change', async () => {
    vi.spyOn(authApi, 'capabilities').mockResolvedValue({
      passwordEnabled: true,
      oidcEnabled: false,
      passkeyEnabled: false,
      totpEnabled: true,
      trustedDeviceEnabled: false,
    })
    vi.spyOn(totpApi, 'status').mockResolvedValue({
      enabled: true,
      enrolledAt: '2026-12-26T00:00:00Z',
      remainingRecoveryCodes: 8,
    })
    vi.spyOn(totpApi, 'disable').mockResolvedValue({
      disabled: true,
      sessionsRevoked: true,
      reauthenticationRequired: true,
    })
    type PromptResult = Awaited<ReturnType<typeof ElMessageBox.prompt>>
    vi.spyOn(ElMessageBox, 'prompt')
      .mockResolvedValueOnce({ value: 'my-password', action: 'confirm' } as PromptResult)
      .mockResolvedValueOnce({ value: '123456', action: 'confirm' } as PromptResult)

    const auth = useAuthStore()
    const logoutSpy = vi.spyOn(auth, 'logout').mockResolvedValue(false)

    const wrapper = mount(AccountSecurityFactorsManager, { global: { stubs: commonStubs } })
    await flushPromises()

    const disableBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('myAccount.btnDisableTotp'))
    expect(disableBtn).toBeDefined()
    await disableBtn!.trigger('click')
    await flushPromises()

    expect(logoutSpy).toHaveBeenCalledTimes(1)
    expect(replaceMock).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('shows info toast without error when user cancels Passkey registration', async () => {
    vi.spyOn(webauthn, 'isWebAuthnSupported').mockReturnValue(true)
    vi.spyOn(authApi, 'capabilities').mockResolvedValue({
      passwordEnabled: true,
      oidcEnabled: false,
      passkeyEnabled: true,
      totpEnabled: false,
      trustedDeviceEnabled: false,
    })
    vi.spyOn(passkeyApi, 'list').mockResolvedValue([])
    vi.spyOn(passkeyApi, 'beginRegister').mockResolvedValue({
      challengeId: 'reg-1',
      challenge: 'Y2hhbGxlbmdl',
      rpId: 'localhost',
      rpName: 'OtterFlow',
      userHandle: 'dXNlcg',
      username: 'alice',
      displayName: 'alice',
      timeoutMs: 60000,
      excludeCredentialIds: [],
    })
    const finishSpy = vi.spyOn(passkeyApi, 'finishRegister')
    const promptSpy = vi.spyOn(ElMessageBox, 'prompt')
    vi.spyOn(webauthn, 'createPasskeyCredential').mockRejectedValue(
      new DOMException('cancelled', 'NotAllowedError'),
    )

    const wrapper = mount(AccountSecurityFactorsManager, { global: { stubs: commonStubs } })
    await flushPromises()

    const addBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('myAccount.btnAddPasskey'))
    expect(addBtn).toBeDefined()
    await addBtn!.trigger('click')
    await flushPromises()

    // 一键直连系统认证器，不再先弹框要求手动输入设备名
    expect(promptSpy).not.toHaveBeenCalled()
    expect(finishSpy).not.toHaveBeenCalled()
    expect(ElMessage.info).toHaveBeenCalledWith('myAccount.passkeyCancelled')
    expect(ElMessage.error).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('renders trusted devices with current badge and revokes single or all devices', async () => {
    vi.spyOn(authApi, 'capabilities').mockResolvedValue({
      passwordEnabled: true,
      oidcEnabled: false,
      passkeyEnabled: false,
      totpEnabled: false,
      trustedDeviceEnabled: true,
    })
    const listSpy = vi
      .spyOn(trustedDeviceApi, 'list')
      .mockResolvedValueOnce({
        eligible: true,
        maxDevices: 10,
        ttlDays: 30,
        idleDays: 7,
        items: [
          {
            id: 1,
            deviceName: 'macOS · Chrome',
            lastIp: '10.0.0.1',
            createdAt: '2026-12-20T00:00:00Z',
            lastUsedAt: '2026-12-26T00:00:00Z',
            expiresAt: '2027-01-20T00:00:00Z',
            currentDevice: true,
          },
          {
            id: 2,
            deviceName: 'iPhone · Safari',
            lastIp: '10.0.0.2',
            createdAt: '2026-12-22T00:00:00Z',
            lastUsedAt: '2026-12-25T00:00:00Z',
            expiresAt: '2027-01-22T00:00:00Z',
            currentDevice: false,
          },
        ],
      })
      .mockResolvedValueOnce({
        eligible: true,
        maxDevices: 10,
        ttlDays: 30,
        idleDays: 7,
        items: [],
      })
    const revokeOneSpy = vi
      .spyOn(trustedDeviceApi, 'revokeOne')
      .mockResolvedValue({ revokedCount: 1, currentDeviceCleared: true })
    type ConfirmResult = Awaited<ReturnType<typeof ElMessageBox.confirm>>
    vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm' as ConfirmResult)

    const wrapper = mount(AccountSecurityFactorsManager, { global: { stubs: commonStubs } })
    await flushPromises()

    expect(wrapper.text()).toContain('macOS · Chrome')
    expect(wrapper.text()).toContain('myAccount.trustedDeviceCurrentTag')
    expect(wrapper.text()).toContain('iPhone · Safari')

    const untrustBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('myAccount.btnUntrustCurrentDevice'))
    expect(untrustBtn).toBeDefined()
    await untrustBtn!.trigger('click')
    await flushPromises()

    expect(revokeOneSpy).toHaveBeenCalledWith(1)
    expect(listSpy).toHaveBeenCalledTimes(2)
    expect(ElMessage.success).toHaveBeenCalledWith('myAccount.trustedDeviceRevoked')
    wrapper.unmount()
  })
})
