// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { ElMessage } from 'element-plus'
import Login from './Login.vue'
import { authApi, ConsoleAuthChallengeError, type ConsoleAuthTokenPayload } from '@/api/auth'
import { mfaApi, passkeyApi } from '@/api/authFactors'
import * as webauthn from '@/utils/webauthn'
import { useAuthStore } from '@/stores/auth'

const pushMock = vi.fn()

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: pushMock }),
  useRoute: () => ({ query: {} }),
}))

vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>()
  return {
    ...actual,
    useI18n: () => ({ t: (key: string) => key }),
  }
})

vi.mock('@/api/captcha', () => ({
  getCaptchaConfig: vi.fn().mockResolvedValue({ provider: 'none', loginProtectionEnabled: false }),
}))

vi.mock('@/api/oidc', () => ({
  getConsoleOidcProvider: vi.fn().mockResolvedValue({ enabled: false }),
}))

vi.mock('@/composables/useFestivalAtmosphere', () => ({
  useFestivalAtmosphere: () => ({ activeFestival: { value: null } }),
}))

vi.mock('@/composables/useLocale', () => ({
  useLocale: () => ({ current: { value: 'zh-CN' }, toggleLocale: vi.fn() }),
}))

let activePinia = createPinia()

function mountLogin() {
  return mount(Login, {
    global: {
      plugins: [activePinia],
      stubs: {
        LoginFestiveBackdrop: true,
        LoginHeroPanel: true,
        FestiveIcon: true,
        CaptchaChallenge: true,
        BatchMark: true,
        'el-tooltip': { template: '<div><slot /></div>' },
        'el-alert': { template: '<div />' },
        'el-form': {
          emits: ['submit'],
          methods: { validate: () => Promise.resolve(true) },
          template: '<form @submit="$emit(\'submit\', $event)"><slot /></form>',
        },
        'el-form-item': { template: '<div><slot /></div>' },
        'el-input': {
          props: ['modelValue'],
          emits: ['update:modelValue', 'input'],
          template:
            '<span class="el-input-stub"><input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value); $emit(\'input\', $event.target.value)" /><slot name="suffix" /></span>',
        },
        'el-checkbox': {
          props: ['modelValue'],
          emits: ['update:modelValue'],
          template:
            '<label class="el-checkbox-stub"><input type="checkbox" :checked="modelValue" @change="$emit(\'update:modelValue\', $event.target.checked)" /><slot /></label>',
        },
        'el-button': {
          props: ['nativeType', 'loading', 'disabled'],
          emits: ['click'],
          template:
            '<button :type="nativeType || \'button\'" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
        },
      },
    },
  })
}

describe('Login MFA lifecycle & recovery (F1, F2)', () => {
  beforeEach(() => {
    activePinia = createPinia()
    setActivePinia(activePinia)
    pushMock.mockReset()
    vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close: vi.fn() }))
    vi.spyOn(ElMessage, 'info').mockImplementation(() => ({ close: vi.fn() }))
    vi.spyOn(ElMessage, 'warning').mockImplementation(() => ({ close: vi.fn() }))
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('does not commit session if Login unmounts before MFA response resolves (F1)', async () => {
    const auth = useAuthStore()
    vi.spyOn(auth, 'login').mockRejectedValue(
      new ConsoleAuthChallengeError('MFA_REQUIRED', {
        tokenType: 'Bearer',
        issuedAt: '2026-12-26T08:00:00Z',
        expiresAt: '2026-12-26T08:05:00Z',
        username: 'alice',
        tenantId: 't1',
        authorities: [],
        mustChangePassword: false,
        authStatus: 'MFA_REQUIRED',
        challengeId: 'chal-1',
      }),
    )
    const completeSpy = vi.spyOn(auth, 'completeAuthPayload')

    let resolveMfa!: (val: ConsoleAuthTokenPayload) => void
    vi.spyOn(mfaApi, 'verifyLogin').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveMfa = resolve
        }),
    )

    const wrapper = mountLogin()
    await flushPromises()
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    await wrapper.find('input').setValue('123456')
    await wrapper.find('form').trigger('submit')

    // 卸载页面后迟到响应返回，绝对不能提交登录会话
    wrapper.unmount()
    resolveMfa({
      tokenType: 'Bearer',
      issuedAt: '2026-12-26T08:00:00Z',
      expiresAt: '2026-12-26T16:00:00Z',
      username: 'alice',
      tenantId: 't1',
      authorities: ['ROLE_ADMIN'],
      mustChangePassword: false,
      authStatus: 'AUTHENTICATED',
    })
    await flushPromises()

    expect(completeSpy).not.toHaveBeenCalled()
    expect(pushMock).not.toHaveBeenCalled()
  })

  it('prevents duplicate MFA submits and resets consumed challenge on error (F2)', async () => {
    const auth = useAuthStore()
    vi.spyOn(auth, 'login').mockRejectedValue(
      new ConsoleAuthChallengeError('MFA_REQUIRED', {
        tokenType: 'Bearer',
        issuedAt: '2026-12-26T08:00:00Z',
        expiresAt: '2026-12-26T08:05:00Z',
        username: 'alice',
        tenantId: 't1',
        authorities: [],
        mustChangePassword: false,
        authStatus: 'MFA_REQUIRED',
        challengeId: 'chal-2',
      }),
    )

    let rejectMfa!: (err: Error) => void
    const verifySpy = vi.spyOn(mfaApi, 'verifyLogin').mockImplementation(
      () =>
        new Promise((_, reject) => {
          rejectMfa = reject
        }),
    )

    const wrapper = mountLogin()
    await flushPromises()
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    await wrapper.find('input').setValue('654321')
    // 连续触发两次提交，请求互斥应只发一次
    await wrapper.find('form').trigger('submit')
    await wrapper.find('form').trigger('submit')
    expect(verifySpy).toHaveBeenCalledTimes(1)

    // 校验失败后一次性挑战已消费，应平滑退回密码登录态并提示
    rejectMfa(new Error('invalid code'))
    await flushPromises()

    expect(ElMessage.error).toHaveBeenCalledWith('login.mfaVerifyFailedReset')
    expect(wrapper.text()).not.toContain('login.mfaSubmit')
    wrapper.unmount()
  })

  it('releases loading immediately when cancelling MFA mid-flight so password submit stays enabled (P1-02)', async () => {
    const auth = useAuthStore()
    vi.spyOn(auth, 'login').mockRejectedValue(
      new ConsoleAuthChallengeError('MFA_REQUIRED', {
        tokenType: 'Bearer',
        issuedAt: '2026-12-26T08:00:00Z',
        expiresAt: '2026-12-26T08:05:00Z',
        username: 'alice',
        tenantId: 't1',
        authorities: [],
        mustChangePassword: false,
        authStatus: 'MFA_REQUIRED',
        challengeId: 'chal-3',
      }),
    )

    let resolveMfa!: (val: ConsoleAuthTokenPayload) => void
    vi.spyOn(mfaApi, 'verifyLogin').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveMfa = resolve
        }),
    )

    const wrapper = mountLogin()
    await flushPromises()
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    await wrapper.find('input').setValue('123456')
    await wrapper.find('form').trigger('submit')

    // 验证请求未完成时点击「返回密码登录」
    const buttons = wrapper.findAll('button')
    const backBtn = buttons.find((b) => b.text().includes('login.mfaBack'))
    expect(backBtn).toBeDefined()
    await backBtn!.trigger('click')
    await flushPromises()

    // 切回密码登录页后提交按钮不得处于禁用态，且旧 MFA 响应返回后也不得卡死或提交会话
    const submitBtn = wrapper.find('button[type="submit"]')
    expect(submitBtn.attributes('disabled')).toBeUndefined()

    resolveMfa({
      tokenType: 'Bearer',
      issuedAt: '2026-12-26T08:00:00Z',
      expiresAt: '2026-12-26T16:00:00Z',
      username: 'alice',
      tenantId: 't1',
      authorities: ['ROLE_ADMIN'],
      mustChangePassword: false,
      authStatus: 'AUTHENTICATED',
    })
    await flushPromises()
    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeUndefined()
    expect(pushMock).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('shows info toast on Passkey cancel and localized error on verification failure', async () => {
    vi.spyOn(authApi, 'capabilities').mockResolvedValue({
      passwordEnabled: true,
      oidcEnabled: false,
      passkeyEnabled: true,
      totpEnabled: false,
      trustedDeviceEnabled: false,
    })
    vi.spyOn(webauthn, 'isWebAuthnSupported').mockReturnValue(true)
    vi.spyOn(passkeyApi, 'beginLogin').mockResolvedValue({
      challengeId: 'pk-chal-1',
      challenge: 'Y2hhbGxlbmdl',
      rpId: 'localhost',
      timeoutMs: 60000,
      allowCredentialIds: [],
    })
    const getAssertionSpy = vi
      .spyOn(webauthn, 'getPasskeyAssertion')
      .mockRejectedValueOnce(new DOMException('The operation was not allowed', 'NotAllowedError'))
      .mockRejectedValueOnce(new Error('raw english backend/device error'))

    const wrapper = mountLogin()
    await flushPromises()

    const passkeyBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('login.passkeyLogin'))
    expect(passkeyBtn).toBeDefined()

    // 用户取消系统认证器：走 info 轻提示，不弹红色错误且保留登录入口
    await passkeyBtn!.trigger('click')
    await flushPromises()
    expect(ElMessage.info).toHaveBeenCalledWith('login.passkeyCancelled')
    expect(ElMessage.error).not.toHaveBeenCalled()

    // 非取消类失败：统一展示 i18n 提示，不直接透出原始英文异常
    await passkeyBtn!.trigger('click')
    await flushPromises()
    expect(getAssertionSpy).toHaveBeenCalledTimes(2)
    expect(ElMessage.error).toHaveBeenCalledWith('login.passkeyFailed')
    expect(pushMock).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('shows fallback error on unsupported challenge status and avoids double toast on non-silenced Axios error', async () => {
    const auth = useAuthStore()
    vi.spyOn(auth, 'login')
      .mockRejectedValueOnce(
        new ConsoleAuthChallengeError('MFA_ENROLLMENT_REQUIRED', {
          tokenType: 'Bearer',
          issuedAt: '2026-12-26T08:00:00Z',
          expiresAt: '2026-12-26T08:05:00Z',
          username: 'alice',
          tenantId: 't1',
          authorities: [],
          mustChangePassword: false,
          authStatus: 'MFA_ENROLLMENT_REQUIRED',
        }),
      )
      .mockRejectedValueOnce(
        new ConsoleAuthChallengeError('MFA_REQUIRED', {
          tokenType: 'Bearer',
          issuedAt: '2026-12-26T08:00:00Z',
          expiresAt: '2026-12-26T08:05:00Z',
          username: 'alice',
          tenantId: 't1',
          authorities: [],
          mustChangePassword: false,
          authStatus: 'MFA_REQUIRED',
          challengeId: 'chal-http-err',
        }),
      )

    const axiosServerError = Object.assign(new Error('500'), {
      isAxiosError: true,
      silenced: false,
    })
    vi.spyOn(mfaApi, 'verifyLogin').mockRejectedValue(axiosServerError)

    const wrapper = mountLogin()
    await flushPromises()

    // 未开放的挑战状态必须给出显式提示而非静默无反馈
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(ElMessage.error).toHaveBeenCalledWith('login.authChallengeUnsupported')

    vi.mocked(ElMessage.error).mockClear()

    // 非静默 Axios 错误已由全局拦截器提示，组件仅重置挑战不重复弹窗
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    await wrapper.find('input').setValue('123456')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(ElMessage.error).not.toHaveBeenCalled()
    expect(wrapper.text()).not.toContain('login.mfaSubmit')
    wrapper.unmount()
  })

  it('hides trusted device option when account is ineligible even if global capability is enabled (P2-14)', async () => {
    vi.spyOn(authApi, 'capabilities').mockResolvedValue({
      passwordEnabled: true,
      oidcEnabled: false,
      passkeyEnabled: false,
      totpEnabled: true,
      trustedDeviceEnabled: true,
    })
    const auth = useAuthStore()
    vi.spyOn(auth, 'login').mockRejectedValue(
      new ConsoleAuthChallengeError('MFA_REQUIRED', {
        tokenType: 'Bearer',
        issuedAt: '2026-12-26T08:00:00Z',
        expiresAt: '2026-12-26T08:05:00Z',
        username: 'admin',
        tenantId: 'system',
        authorities: [],
        mustChangePassword: false,
        authStatus: 'MFA_REQUIRED',
        challengeId: 'chal-admin',
        trustedDeviceEligible: false,
      }),
    )

    const wrapper = mountLogin()
    await flushPromises()
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('.el-checkbox-stub').exists()).toBe(false)
    wrapper.unmount()
  })

  it('renders trusted device checkbox before OTP input when eligible and forwards trustDevice on auto-submit (P2-14)', async () => {
    vi.spyOn(authApi, 'capabilities').mockResolvedValue({
      passwordEnabled: true,
      oidcEnabled: false,
      passkeyEnabled: false,
      totpEnabled: true,
      trustedDeviceEnabled: true,
    })
    const auth = useAuthStore()
    vi.spyOn(auth, 'login').mockRejectedValue(
      new ConsoleAuthChallengeError('MFA_REQUIRED', {
        tokenType: 'Bearer',
        issuedAt: '2026-12-26T08:00:00Z',
        expiresAt: '2026-12-26T08:05:00Z',
        username: 'alice',
        tenantId: 't1',
        authorities: [],
        mustChangePassword: false,
        authStatus: 'MFA_REQUIRED',
        challengeId: 'chal-user',
        trustedDeviceEligible: true,
      }),
    )
    const verifySpy = vi.spyOn(mfaApi, 'verifyLogin').mockResolvedValue({
      tokenType: 'Bearer',
      issuedAt: '2026-12-26T08:00:00Z',
      expiresAt: '2026-12-26T16:00:00Z',
      username: 'alice',
      tenantId: 't1',
      authorities: ['ROLE_TENANT_USER'],
      mustChangePassword: false,
      authStatus: 'AUTHENTICATED',
    })

    const wrapper = mountLogin()
    await flushPromises()
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    const mfaForm = wrapper.find('form')
    const checkbox = mfaForm.find('input[type="checkbox"]')
    const codeInput = mfaForm.find('input:not([type="checkbox"])')
    expect(checkbox.exists()).toBe(true)
    expect(codeInput.exists()).toBe(true)
    // 信任此浏览器选项必须在验证码输入框之前，避免输入第 6 位自动提交后无法勾选
    expect(
      checkbox.element.compareDocumentPosition(codeInput.element) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    await checkbox.setValue(true)
    await codeInput.setValue('123456')
    await flushPromises()

    expect(verifySpy).toHaveBeenCalledTimes(1)
    expect(verifySpy).toHaveBeenCalledWith('chal-user', '123456', expect.any(Object), {
      trustDevice: true,
    })
    wrapper.unmount()
  })

  it('MFA 粘贴剪贴板延迟返回期间切换挑战时，旧验证码不得填入或提交给新挑战（M02）', async () => {
    const auth = useAuthStore()
    let challengeSeq = 0
    vi.spyOn(auth, 'login').mockImplementation(() => {
      challengeSeq += 1
      return Promise.reject(
        new ConsoleAuthChallengeError('MFA_REQUIRED', {
          tokenType: 'Bearer',
          issuedAt: '2026-12-26T08:00:00Z',
          expiresAt: '2026-12-26T08:05:00Z',
          username: challengeSeq === 1 ? 'alice' : 'bob',
          tenantId: 't1',
          authorities: [],
          mustChangePassword: false,
          authStatus: 'MFA_REQUIRED',
          challengeId: `chal-${challengeSeq}`,
        }),
      )
    })

    let resolveClipboard!: (text: string) => void
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        readText: vi.fn(
          () =>
            new Promise<string>((resolve) => {
              resolveClipboard = resolve
            }),
        ),
      },
      configurable: true,
    })

    const verifySpy = vi.spyOn(mfaApi, 'verifyLogin').mockResolvedValue({
      tokenType: 'Bearer',
      issuedAt: '2026-12-26T08:00:00Z',
      expiresAt: '2026-12-26T16:00:00Z',
      username: 'bob',
      tenantId: 't1',
      authorities: ['ROLE_ADMIN'],
      mustChangePassword: false,
      authStatus: 'AUTHENTICATED',
    })

    const wrapper = mountLogin()
    await flushPromises()
    // 账号 A 进入 MFA 挑战并点击粘贴（挂起等待剪贴板）
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    const pasteBtn = wrapper.find('[data-track="login.mfaPaste"]')
    expect(pasteBtn.exists()).toBe(true)
    await pasteBtn.trigger('click')

    // 返回密码页，切到账号 B 进入新的 MFA 挑战
    const backBtn = wrapper.findAll('button').find((b) => b.text().includes('login.mfaBack'))
    await backBtn!.trigger('click')
    await flushPromises()
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    // 此时释放账号 A 的旧 6 位验证码，不得写入也不得触发 B 的校验请求
    resolveClipboard('654321')
    await flushPromises()
    expect(verifySpy).not.toHaveBeenCalled()
    const codeInput = wrapper.find('form input:not([type="checkbox"])')
    expect((codeInput.element as HTMLInputElement).value).toBe('')
    wrapper.unmount()
  })
})
