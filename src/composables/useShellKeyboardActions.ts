import { ElMessage } from 'element-plus'
import { Languages, Monitor, Moon, Sun as Sunny } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import { LOCALE_LABELS } from '@/constants/locale'
import { useLocale } from '@/composables/useLocale'
import { useAppStore } from '@/stores/app'
import {
  shortcutModalOpen,
  triggerAiLauncherToggle,
  triggerNotificationToggle,
  triggerOperationsToolkitOpen,
  triggerTenantSwitcherToggle,
} from '@/composables/useKeyboardShortcuts'
import {
  holdPeekEnabled,
  singleCharShortcutsEnabled,
  toggleHoldPeekEnabled,
  toggleSingleCharShortcutsEnabled,
} from '@/composables/keyboardPreferences'

/** 全局壳层快捷键与命令面板共用的动作执行器，保证提示与行为一致。 */
export function useShellKeyboardActions() {
  const app = useAppStore()
  const { t } = useI18n({ useScope: 'global' })
  const { toggleLocale } = useLocale()

  function toggleLocaleWithFeedback() {
    const next = toggleLocale()
    ElMessage.info({
      icon: Languages,
      message: t('nav.localeSelected', { locale: LOCALE_LABELS[next] }),
    })
  }

  function toggleThemeWithFeedback() {
    app.toggleTheme()
    const preference = app.themePreference ?? 'system'
    const themeKey =
      preference === 'system'
        ? 'nav.themeFollowSystem'
        : preference === 'light'
          ? 'nav.themeLight'
          : 'nav.themeDark'
    const themeIcon = preference === 'system' ? Monitor : preference === 'light' ? Sunny : Moon
    ElMessage.info({
      icon: themeIcon,
      message: t('nav.themeSelected', { theme: t(themeKey) }),
    })
  }

  function toggleSingleCharShortcutsWithFeedback() {
    const enabled = toggleSingleCharShortcutsEnabled()
    ElMessage.info(t(enabled ? 'shortcuts.singleCharEnabled' : 'shortcuts.singleCharDisabled'))
  }

  function toggleHoldPeekWithFeedback() {
    const enabled = toggleHoldPeekEnabled()
    ElMessage.info(t(enabled ? 'shortcuts.holdPeekEnabled' : 'shortcuts.holdPeekDisabled'))
  }

  function exitFocusMode() {
    app.setFocusMode(false)
  }

  return {
    toggleLocaleWithFeedback,
    toggleThemeWithFeedback,
    toggleSingleCharShortcutsWithFeedback,
    toggleHoldPeekWithFeedback,
    toggleSidebar: () => app.toggleSidebar(),
    toggleAiAssistant: () => triggerAiLauncherToggle(),
    toggleNotificationCenter: () => triggerNotificationToggle(),
    toggleTenantSwitcher: () => triggerTenantSwitcherToggle(),
    openOperationsToolkit: (tab: 'timezone' | 'cron' | 'file' = 'timezone') =>
      triggerOperationsToolkitOpen(tab),
    toggleFullscreen: () => app.toggleFocusMode(),
    exitFocusMode,
    openCheatSheet: () => {
      shortcutModalOpen.value = true
    },
    singleCharShortcutsEnabled,
    holdPeekEnabled,
  }
}
