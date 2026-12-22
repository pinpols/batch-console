import { beforeEach, describe, expect, it } from 'vitest'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import {
  DISPLAY_PREFERENCE_STORAGE_KEYS,
  DISPLAY_PREFERENCE_STORAGE_PREFIXES,
} from '@/constants/personalization'
import { stubLocalStorage } from '@/test-utils/localStorage'
import { resetDisplayPreferences, resolvePersonalizationPreference } from './personalization'

const storage = stubLocalStorage()

describe('resolvePersonalizationPreference', () => {
  const allowed = ['light', 'dark', 'system'] as const
  const isValidTheme = (value: unknown): value is (typeof allowed)[number] =>
    typeof value === 'string' && (allowed as readonly string[]).includes(value)

  it('系统默认作为缺省值，并按租户默认 → 用户 → 页面逐层继承', () => {
    expect(
      resolvePersonalizationPreference({
        defaultValue: 'system',
        isValid: isValidTheme,
      }),
    ).toBe('system')
    expect(
      resolvePersonalizationPreference({
        defaultValue: 'system',
        isValid: isValidTheme,
        tenant: { value: 'dark' },
      }),
    ).toBe('dark')
    expect(
      resolvePersonalizationPreference({
        defaultValue: 'system',
        isValid: isValidTheme,
        tenant: { value: 'dark' },
        user: { value: 'light' },
      }),
    ).toBe('light')
    expect(
      resolvePersonalizationPreference({
        defaultValue: 'system',
        isValid: isValidTheme,
        tenant: { value: 'dark' },
        user: { value: 'light' },
        page: { value: 'dark' },
      }),
    ).toBe('dark')
  })

  it('租户锁定策略优先于用户与页面覆盖', () => {
    expect(
      resolvePersonalizationPreference({
        defaultValue: 'system',
        isValid: isValidTheme,
        tenant: { value: 'light', locked: true },
        user: { value: 'dark' },
        page: { value: 'dark' },
      }),
    ).toBe('light')
  })

  it('忽略非法值与非法锁定值，安全回退到下层默认', () => {
    type Theme = (typeof allowed)[number]
    expect(
      resolvePersonalizationPreference({
        defaultValue: 'system',
        isValid: isValidTheme,
        tenant: { value: 'dark' },
        user: { value: 'neon' as Theme },
        page: { value: null as unknown as Theme },
      }),
    ).toBe('dark')
    expect(
      resolvePersonalizationPreference({
        defaultValue: 'system',
        isValid: isValidTheme,
        tenant: { value: 'neon' as Theme, locked: true },
        user: { value: 'dark' },
      }),
    ).toBe('dark')
    expect(
      resolvePersonalizationPreference({
        defaultValue: 'system',
        isValid: isValidTheme,
        user: { value: 'neon' as Theme },
      }),
    ).toBe('system')
  })
})

describe('resetDisplayPreferences', () => {
  beforeEach(() => {
    storage.clear()
  })

  it('清除展示与页面布局偏好，保留草稿、筛选、租户和会话数据', () => {
    for (const key of DISPLAY_PREFERENCE_STORAGE_KEYS) storage.set(key, 'custom')
    for (const prefix of DISPLAY_PREFERENCE_STORAGE_PREFIXES) {
      storage.set(`${prefix}approvals`, 'custom')
    }
    const preservedKeys = [
      STORAGE_KEYS.initialSetupDraft,
      STORAGE_KEYS.jobWizardDraftPrefix + 'ta:1',
      STORAGE_KEYS.tenantId,
      STORAGE_KEYS.session,
      STORAGE_KEYS.onboardingDone,
      STORAGE_KEYS.releaseNotesSeenVersion,
      STORAGE_KEYS.themeRedesignDefault,
      STORAGE_KEYS.commandRecentPages,
      STORAGE_KEYS.mobileInstallHintDismissedAt,
      STORAGE_KEYS.savedFiltersLegacyPrefix + ':u1:approvals',
      STORAGE_KEYS.savedFiltersScopedPrefix + ':ta:u1:approvals',
      STORAGE_KEYS.savedFiltersResetPrefix + ':ta:u1',
    ]
    for (const key of preservedKeys) storage.set(key, 'keep')

    const removed = resetDisplayPreferences()

    for (const key of DISPLAY_PREFERENCE_STORAGE_KEYS) {
      expect(storage.has(key)).toBe(false)
      expect(removed).toContain(key)
    }
    for (const prefix of DISPLAY_PREFERENCE_STORAGE_PREFIXES) {
      expect(storage.has(`${prefix}approvals`)).toBe(false)
      expect(removed).toContain(`${prefix}approvals`)
    }
    for (const key of preservedKeys) {
      expect(storage.get(key)).toBe('keep')
    }
  })

  it('存储不可用时静默降级且不阻断重置流程', () => {
    storage.set(STORAGE_KEYS.theme, 'dark')
    const originalRemove = localStorage.removeItem
    localStorage.removeItem = () => {
      throw new Error('storage blocked')
    }
    try {
      expect(() => resetDisplayPreferences()).not.toThrow()
    } finally {
      localStorage.removeItem = originalRemove
    }
  })
})
