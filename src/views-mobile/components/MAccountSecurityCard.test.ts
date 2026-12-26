// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, KeepAlive, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { ElMessage, ElMessageBox } from 'element-plus'
import MAccountSecurityCard from './MAccountSecurityCard.vue'
import { resetAccountSecurityState } from '@/composables/useAccountSecurityState'
import { authApi } from '@/api/auth'
import { passkeyApi, totpApi, trustedDeviceApi } from '@/api/authFactors'
import * as actionSheet from '@/layout-mobile/MActionSheet'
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
    useI18n: () => ({ t: (key: string) => key }),
  }
})

describe('MAccountSecurityCard mobile session & factors management', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    resetAccountSecurityState()
    replaceMock.mockReset()
    vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close: vi.fn() }))
    vi.spyOn(ElMessage, 'info').mockImplementation(() => ({ close: vi.fn() }))
    vi.spyOn(ElMessage, 'warning').mockImplementation(() => ({ close: vi.fn() }))
    vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close: vi.fn() }))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    resetAccountSecurityState()
  })

  it('clears TOTP setup secret on KeepAlive deactivation and enforces loaded-false guard', async () => {
    vi.spyOn(authApi, 'capabilities').mockResolvedValue({
      passwordEnabled: true,
      oidcEnabled: false,
      passkeyEnabled: false,
      totpEnabled: true,
      trustedDeviceEnabled: false,
    })
    vi.spyOn(totpApi, 'status').mockResolvedValue({ enabled: false, remainingRecoveryCodes: 0 })
    vi.spyOn(totpApi, 'setup').mockResolvedValue({
      secret: 'MOBILE_SECRET_ONCE',
      otpauthUri: 'otpauth://totp/OtterFlow:alice?secret=MOBILE_SECRET_ONCE',
      issuer: 'OtterFlow',
      accountName: 'alice',
    })

    const visible = ref(true)
    const Host = defineComponent({
      components: { KeepAlive, MAccountSecurityCard },
      setup: () => ({ visible }),
      template: '<KeepAlive><MAccountSecurityCard v-if="visible" /></KeepAlive>',
    })

    const wrapper = mount(Host)
    await flushPromises()

    const enableBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('myAccount.btnEnableTotp'))
    expect(enableBtn).toBeDefined()
    await enableBtn!.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('MOBILE_SECRET_ONCE')

    visible.value = false
    await flushPromises()
    visible.value = true
    await flushPromises()
    expect(wrapper.text()).not.toContain('MOBILE_SECRET_ONCE')
    wrapper.unmount()
  })

  it('handles Passkey registration cancel with info toast and trusted device revoke via action sheet', async () => {
    vi.spyOn(webauthn, 'isWebAuthnSupported').mockReturnValue(true)
    vi.spyOn(authApi, 'capabilities').mockResolvedValue({
      passwordEnabled: true,
      oidcEnabled: false,
      passkeyEnabled: true,
      totpEnabled: false,
      trustedDeviceEnabled: true,
    })
    vi.spyOn(passkeyApi, 'list').mockResolvedValue([])
    vi.spyOn(passkeyApi, 'beginRegister').mockResolvedValue({
      challengeId: 'm-reg-1',
      challenge: 'Y2hhbGxlbmdl',
      rpId: 'localhost',
      rpName: 'OtterFlow',
      userHandle: 'dXNlcg',
      username: 'alice',
      displayName: 'alice',
      timeoutMs: 60000,
      excludeCredentialIds: [],
    })
    vi.spyOn(webauthn, 'createPasskeyCredential').mockRejectedValue(
      new DOMException('cancelled', 'NotAllowedError'),
    )

    const listDevicesSpy = vi
      .spyOn(trustedDeviceApi, 'list')
      .mockResolvedValueOnce({
        eligible: true,
        maxDevices: 10,
        ttlDays: 30,
        idleDays: 7,
        items: [
          {
            id: 7,
            deviceName: 'iPhone · Safari',
            lastIp: '10.0.0.7',
            createdAt: '2026-12-20T00:00:00Z',
            lastUsedAt: '2026-12-26T00:00:00Z',
            expiresAt: '2027-01-20T00:00:00Z',
            currentDevice: true,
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
    const revokeSpy = vi
      .spyOn(trustedDeviceApi, 'revokeOne')
      .mockResolvedValue({ revokedCount: 1, currentDeviceCleared: true })
    const sheetSpy = vi.spyOn(actionSheet, 'confirmActionSheet').mockResolvedValue('confirm')

    const wrapper = mount(MAccountSecurityCard)
    await flushPromises()

    const addPasskeyBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('myAccount.btnAddPasskey'))
    await addPasskeyBtn!.trigger('click')
    await flushPromises()
    expect(ElMessage.info).toHaveBeenCalledWith('myAccount.passkeyCancelled')
    expect(ElMessage.error).not.toHaveBeenCalled()

    const untrustBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('myAccount.btnUntrustCurrentDevice'))
    expect(untrustBtn).toBeDefined()
    await untrustBtn!.trigger('click')
    await flushPromises()

    expect(sheetSpy).toHaveBeenCalledTimes(1)
    expect(revokeSpy).toHaveBeenCalledWith(7)
    expect(listDevicesSpy).toHaveBeenCalledTimes(2)
    expect(ElMessage.success).toHaveBeenCalledWith('myAccount.trustedDeviceRevoked')
    wrapper.unmount()
  })

  it('respects auth.logout return value when TOTP disable requires reauthentication', async () => {
    vi.spyOn(authApi, 'capabilities').mockResolvedValue({
      passwordEnabled: true,
      oidcEnabled: false,
      passkeyEnabled: false,
      totpEnabled: true,
      trustedDeviceEnabled: false,
    })
    vi.spyOn(totpApi, 'status').mockResolvedValue({ enabled: true, remainingRecoveryCodes: 6 })
    vi.spyOn(totpApi, 'disable').mockResolvedValue({
      disabled: true,
      sessionsRevoked: true,
      reauthenticationRequired: true,
    })
    type PromptResult = Awaited<ReturnType<typeof ElMessageBox.prompt>>
    vi.spyOn(ElMessageBox, 'prompt')
      .mockResolvedValueOnce({ value: 'pwd', action: 'confirm' } as PromptResult)
      .mockResolvedValueOnce({ value: '123456', action: 'confirm' } as PromptResult)

    const auth = useAuthStore()
    vi.spyOn(auth, 'logout').mockResolvedValue(false)

    const wrapper = mount(MAccountSecurityCard)
    await flushPromises()

    const disableBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('myAccount.btnDisableTotp'))
    await disableBtn!.trigger('click')
    await flushPromises()

    expect(replaceMock).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('clears TOTP setup secret when switching away from factors section and ignores late setup response (P2-17)', async () => {
    vi.spyOn(authApi, 'capabilities').mockResolvedValue({
      passwordEnabled: true,
      oidcEnabled: false,
      passkeyEnabled: false,
      totpEnabled: true,
      trustedDeviceEnabled: false,
    })
    vi.spyOn(totpApi, 'status').mockResolvedValue({ enabled: false, remainingRecoveryCodes: 0 })

    let resolveLateSetup!: (val: {
      secret: string
      otpauthUri: string
      issuer: string
      accountName: string
    }) => void
    vi.spyOn(totpApi, 'setup')
      .mockResolvedValueOnce({
        secret: 'TAB_SECRET_FIRST',
        otpauthUri: 'otpauth://totp/OtterFlow:alice?secret=TAB_SECRET_FIRST',
        issuer: 'OtterFlow',
        accountName: 'alice',
      })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveLateSetup = resolve
          }),
      )

    const wrapper = mount(MAccountSecurityCard, { props: { section: 'factors' } })
    await flushPromises()

    const enableBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('myAccount.btnEnableTotp'))
    await enableBtn!.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('TAB_SECRET_FIRST')

    // 切到会话状态再切回安全与设备：原 TOTP 密钥必须清除
    await wrapper.setProps({ section: 'session' })
    await flushPromises()
    await wrapper.setProps({ section: 'factors' })
    await flushPromises()
    expect(wrapper.text()).not.toContain('TAB_SECRET_FIRST')

    // 发起绑定请求后立即切离安全页签，迟到响应不得回填
    const enableBtn2 = wrapper
      .findAll('button')
      .find((b) => b.text().includes('myAccount.btnEnableTotp'))
    await enableBtn2!.trigger('click')
    await wrapper.setProps({ section: 'session' })
    await flushPromises()
    resolveLateSetup({
      secret: 'TAB_SECRET_LATE',
      otpauthUri: 'otpauth://totp/OtterFlow:alice?secret=TAB_SECRET_LATE',
      issuer: 'OtterFlow',
      accountName: 'alice',
    })
    await flushPromises()
    await wrapper.setProps({ section: 'factors' })
    await flushPromises()
    expect(wrapper.text()).not.toContain('TAB_SECRET_LATE')
    wrapper.unmount()
  })
})
