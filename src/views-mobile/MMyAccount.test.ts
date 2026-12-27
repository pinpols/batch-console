// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { ElMessage } from 'element-plus'
import MMyAccount from './MMyAccount.vue'
import { resetAccountSecurityState } from '@/composables/useAccountSecurityState'
import { authApi } from '@/api/auth'
import { totpApi } from '@/api/authFactors'
import * as actionSheet from '@/layout-mobile/MActionSheet'

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {} }),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}))

vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>()
  return {
    ...actual,
    useI18n: () => ({ t: (key: string) => key }),
  }
})

describe('MMyAccount 移动改密抽屉焦点与安全页签切换 (P2-16, P2-17)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    resetAccountSecurityState()
    vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close: vi.fn() }))
    vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close: vi.fn() }))
    vi.spyOn(authApi, 'capabilities').mockResolvedValue({
      passwordEnabled: true,
      oidcEnabled: false,
      passkeyEnabled: false,
      totpEnabled: true,
      trustedDeviceEnabled: false,
    })
    vi.spyOn(totpApi, 'status').mockResolvedValue({ enabled: false, remainingRecoveryCodes: 0 })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    resetAccountSecurityState()
    document.body.innerHTML = ''
  })

  it('打开改密抽屉后接管焦点，Escape 关闭并归还焦点给触发按钮 (P2-16)', async () => {
    const wrapper = mount(MMyAccount, {
      attachTo: document.body,
      global: {
        stubs: {
          MPickerSheet: true,
        },
      },
    })
    try {
      await flushPromises()
      const changeBtn = wrapper
        .findAll('button')
        .find((b) => b.text().includes('myAccount.changePasswordTitle'))
      expect(changeBtn).toBeDefined()
      ;(changeBtn!.element as HTMLButtonElement).focus()
      expect(document.activeElement).toBe(changeBtn!.element)

      await changeBtn!.trigger('click')
      await flushPromises()

      const dialog = wrapper.get('[role="dialog"]')
      expect(dialog.attributes('tabindex')).toBe('-1')
      expect(document.activeElement).toBe(dialog.element)

      await dialog.trigger('keydown', { key: 'Escape' })
      await flushPromises()

      expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
      expect(document.activeElement).toBe(changeBtn!.element)
    } finally {
      wrapper.unmount()
    }
  })

  it('未保存恢复码时切到会话页签先弹确认，取消保留在安全页签，确认后清理 (P2-17)', async () => {
    vi.spyOn(totpApi, 'setup').mockResolvedValue({
      secret: 'SEC_MOBILE_1',
      otpauthUri: 'otpauth://totp/OtterFlow:alice?secret=SEC_MOBILE_1',
      issuer: 'OtterFlow',
      accountName: 'alice',
    })
    vi.spyOn(totpApi, 'confirm').mockResolvedValue({
      enabled: true,
      recoveryCodes: ['ABCD-1234', 'EFGH-5678'],
    })
    const sheetSpy = vi
      .spyOn(actionSheet, 'confirmActionSheet')
      .mockRejectedValueOnce(new Error('cancelled'))
      .mockResolvedValueOnce('confirm')

    const wrapper = mount(MMyAccount, {
      global: {
        stubs: {
          MPickerSheet: true,
        },
      },
    })
    try {
      await flushPromises()
      const enableBtn = wrapper
        .findAll('button')
        .find((b) => b.text().includes('myAccount.btnEnableTotp'))
      await enableBtn!.trigger('click')
      await flushPromises()

      const codeInput = wrapper.find('input[inputmode="numeric"]')
      await codeInput.setValue('123456')
      const confirmBtn = wrapper
        .findAll('button')
        .find((b) => b.text().includes('myAccount.btnConfirmTotp'))
      await confirmBtn!.trigger('click')
      await flushPromises()
      expect(wrapper.text()).toContain('ABCD-1234')

      // 第一次尝试切换：用户取消，仍留在安全页签且恢复码仍在
      const sessionTab = wrapper
        .findAll('[role="tab"]')
        .find((b) => b.text().includes('myAccount.mobileTabSession'))
      await sessionTab!.trigger('click')
      await flushPromises()
      expect(sheetSpy).toHaveBeenCalledTimes(1)
      expect(sessionTab!.attributes('aria-selected')).toBe('false')
      expect(wrapper.text()).toContain('ABCD-1234')

      // 第二次尝试切换：用户确认，切到会话页签并清理恢复码
      await sessionTab!.trigger('click')
      await flushPromises()
      expect(sheetSpy).toHaveBeenCalledTimes(2)
      expect(sessionTab!.attributes('aria-selected')).toBe('true')
      expect(wrapper.text()).not.toContain('ABCD-1234')
    } finally {
      wrapper.unmount()
    }
  })

  it('账户页自定义 tablist 支持左右方向键切换、焦点移动及 tabpanel 显式关联', async () => {
    const wrapper = mount(MMyAccount, {
      attachTo: document.body,
      global: {
        stubs: {
          MPickerSheet: true,
        },
      },
    })
    try {
      await flushPromises()
      const factorsTab = wrapper.get('#m-account-tab-factors')
      const sessionTab = wrapper.get('#m-account-tab-session')
      expect(factorsTab.attributes('aria-controls')).toBe('m-account-panel-factors')
      expect(sessionTab.attributes('aria-controls')).toBe('m-account-panel-session')
      expect(wrapper.get('#m-account-panel-factors').attributes('role')).toBe('tabpanel')
      expect(wrapper.get('#m-account-panel-factors').attributes('aria-labelledby')).toBe(
        'm-account-tab-factors',
      )
      expect(wrapper.get('#m-account-panel-session').attributes('role')).toBe('tabpanel')
      expect(wrapper.get('#m-account-panel-session').attributes('aria-labelledby')).toBe(
        'm-account-tab-session',
      )

      ;(factorsTab.element as HTMLButtonElement).focus()
      await factorsTab.trigger('keydown', { key: 'ArrowRight' })
      await flushPromises()
      expect(sessionTab.attributes('aria-selected')).toBe('true')
      expect(sessionTab.attributes('tabindex')).toBe('0')
      expect(factorsTab.attributes('tabindex')).toBe('-1')
      expect(document.activeElement).toBe(sessionTab.element)

      await sessionTab.trigger('keydown', { key: 'ArrowLeft' })
      await flushPromises()
      expect(factorsTab.attributes('aria-selected')).toBe('true')
      expect(document.activeElement).toBe(factorsTab.element)
    } finally {
      wrapper.unmount()
    }
  })

  it('展示 iOS 设置风格账号信息、外观与时区偏好行以及底部退出按钮（P2-5/P2-6）', async () => {
    const wrapper = mount(MMyAccount, {
      global: {
        stubs: {
          MPickerSheet: true,
        },
      },
    })
    try {
      await flushPromises()
      expect(wrapper.text()).toContain('mobile.account.sectionInfo')
      expect(wrapper.text()).toContain('mobile.account.sectionPreferences')
      expect(wrapper.text()).toContain('mobile.appBar.timezone')
      expect(wrapper.text()).not.toContain('myAccount.preferences.resetDisplay')
      expect(wrapper.text()).not.toContain('myAccount.preferences.clearSavedFilters')
      expect(wrapper.find('[data-track="account.logout"]').exists()).toBe(false)
    } finally {
      wrapper.unmount()
    }
  })
})
