<template>
  <div class="m-page m-account">
    <!-- 账号信息分组（iOS 设置风格） -->
    <section class="m-settings-group" aria-labelledby="m-account-info-heading">
      <h2 id="m-account-info-heading" class="m-settings-group__label">
        {{ t('mobile.account.sectionInfo') }}
      </h2>
      <div class="m-list">
        <div class="m-list__row m-settings-row">
          <span class="m-settings-row__key">{{ t('mobile.account.username') }}</span>
          <span class="m-settings-row__val">{{ auth.userInfo?.username || '—' }}</span>
        </div>
        <div class="m-list__row m-settings-row">
          <span class="m-settings-row__key">{{ t('mobile.account.currentTenant') }}</span>
          <span class="m-settings-row__val" translate="no">{{ tenant.tenantId || '—' }}</span>
        </div>
      </div>
    </section>

    <!-- 复用全站移动端吸顶分段 .m-tabs，单实例 v-show 切换零抖动 -->
    <div ref="accountTablistRef" class="m-tabs" role="tablist">
      <button
        id="m-account-tab-factors"
        type="button"
        role="tab"
        class="m-tab"
        :class="{ 'm-tab--active': activeTab === 'factors' }"
        :aria-selected="activeTab === 'factors'"
        aria-controls="m-account-panel-factors"
        :tabindex="activeTab === 'factors' ? 0 : -1"
        @click="switchTab('factors')"
        @keydown="onAccountTabKeydown($event, 'factors')"
      >
        {{ t('myAccount.mobileTabSecurity') }}
      </button>
      <button
        id="m-account-tab-session"
        type="button"
        role="tab"
        class="m-tab"
        :class="{ 'm-tab--active': activeTab === 'session' }"
        :aria-selected="activeTab === 'session'"
        aria-controls="m-account-panel-session"
        :tabindex="activeTab === 'session' ? 0 : -1"
        @click="switchTab('session')"
        @keydown="onAccountTabKeydown($event, 'session')"
      >
        {{ t('myAccount.mobileTabSession') }}
      </button>
    </div>

    <MAccountSecurityCard
      ref="securityCardRef"
      :section="activeTab"
      show-password-row
      :password-warn="showPasswordReminder || isPasswordExpiringSoon"
      @change-password="openPasswordSheet"
    />

    <!-- 偏好设置分组（iOS 设置风格：外观 + 时区 + 偏好重置整行可点击） -->
    <section
      v-show="activeTab === 'factors'"
      class="m-settings-group"
      aria-labelledby="m-display-pref-title"
    >
      <h2 id="m-display-pref-title" class="m-settings-group__label">
        {{ t('myAccount.preferences.title') }}
      </h2>
      <div class="m-list">
        <button
          type="button"
          class="m-list__row m-list__row--clickable m-settings-row m-settings-row--btn"
          :aria-label="t('mobile.account.appearance')"
          @click="themePickerOpen = true"
        >
          <span class="m-settings-row__key">
            <SunMoon :size="16" class="m-settings-row__icon" aria-hidden="true" />
            <span>{{ t('mobile.account.appearance') }}</span>
          </span>
          <span class="m-settings-row__right">
            <span class="m-settings-row__val">{{ themeLabel }}</span>
            <ChevronRight :size="16" class="m-account__pref-chevron" aria-hidden="true" />
          </span>
        </button>
        <button
          type="button"
          class="m-list__row m-list__row--clickable m-settings-row m-settings-row--btn"
          :aria-label="t('layoutHeader.timezoneTooltip')"
          @click="timezonePickerOpen = true"
        >
          <span class="m-settings-row__key">
            <Globe2 :size="16" class="m-settings-row__icon" aria-hidden="true" />
            <span>{{ t('mobile.appBar.timezone') }}</span>
          </span>
          <span class="m-settings-row__right">
            <span class="m-settings-row__val">{{ timezoneOptionLabel(currentTimezone) }}</span>
            <ChevronRight :size="16" class="m-account__pref-chevron" aria-hidden="true" />
          </span>
        </button>
        <button
          type="button"
          class="m-list__row m-list__row--clickable m-settings-row m-settings-row--btn"
          @click="confirmResetDisplayPreferences"
        >
          <span class="m-settings-row__key">
            <RotateCcw :size="16" class="m-settings-row__icon" aria-hidden="true" />
            <span>{{ t('myAccount.preferences.resetDisplay') }}</span>
          </span>
          <span class="m-settings-row__right">
            <ChevronRight :size="16" class="m-account__pref-chevron" aria-hidden="true" />
          </span>
        </button>
        <button
          type="button"
          class="m-list__row m-list__row--clickable m-settings-row m-settings-row--btn"
          :disabled="!canResetSavedFilters"
          @click="confirmClearSavedFilters"
        >
          <span class="m-settings-row__key">
            <Trash2 :size="16" class="m-settings-row__icon" aria-hidden="true" />
            <span>{{ t('myAccount.preferences.clearSavedFilters') }}</span>
          </span>
          <span class="m-settings-row__right">
            <ChevronRight :size="16" class="m-account__pref-chevron" aria-hidden="true" />
          </span>
        </button>
      </div>
      <p class="m-account__hint m-settings-group__hint">
        {{ t('layoutHeader.timezoneScopeHint') }}
      </p>
    </section>

    <div class="m-account__logout-wrap">
      <button
        type="button"
        class="m-btn m-btn--plain-danger m-account__logout-btn"
        data-track="account.logout"
        @click="handleLogout"
      >
        <LogOut :size="16" aria-hidden="true" />
        <span>{{ t('mobile.account.logout') }}</span>
      </button>
    </div>

    <!-- 原生底部抽屉改密：留在 .mobile-layout 内以继承全部移动端 Token 与 .m-btn/.m-inline-pill 样式 -->
    <div
      v-if="passwordFormOpen"
      class="m-pw-sheet-backdrop"
      role="presentation"
      @click.self="closePasswordSheet"
    >
      <section
        ref="passwordSheetRef"
        class="m-pw-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="m-change-password-title"
        tabindex="-1"
        @keydown.tab="onPasswordSheetTab"
        @keydown.esc.stop.prevent="closePasswordSheet"
      >
        <div class="m-pw-sheet__handle" aria-hidden="true" />
        <div class="m-account__section-head m-account__section-head--between">
          <div class="m-account__section-title">
            <KeyRound :size="16" aria-hidden="true" />
            <h2 id="m-change-password-title">{{ t('myAccount.changePasswordTitle') }}</h2>
          </div>
          <button type="button" class="m-pw-sheet__close" @click="closePasswordSheet">
            {{ t('common.cancel') }}
          </button>
        </div>
        <p class="m-account__section-desc">
          {{
            showPasswordReminder
              ? t('myAccount.mustChangeDescription')
              : t('myAccount.changePasswordDescription')
          }}
        </p>

        <form class="m-account__form" novalidate @submit.prevent="submit">
          <div class="m-field">
            <label class="m-field__label" for="m-old-password">
              {{ t('myAccount.fieldOldPassword') }}
            </label>
            <div class="m-pw-box" :class="{ 'm-pw-box--error': Boolean(errors.oldPassword) }">
              <input
                id="m-old-password"
                v-model="form.oldPassword"
                :type="showOld ? 'text' : 'password'"
                class="m-pw-box__input"
                :placeholder="t('myAccount.placeholderOldPassword')"
                maxlength="256"
                autocomplete="current-password"
                @input="errors.oldPassword = ''"
              />
              <button
                type="button"
                class="m-pw-box__eye"
                :aria-label="showOld ? t('common.hide') : t('common.show')"
                @click="showOld = !showOld"
              >
                <EyeOff v-if="showOld" :size="17" aria-hidden="true" />
                <Eye v-else :size="17" aria-hidden="true" />
              </button>
            </div>
            <p v-if="errors.oldPassword" class="m-field__error" role="alert">
              {{ errors.oldPassword }}
            </p>
          </div>

          <div class="m-field">
            <div class="m-field__label-row">
              <label class="m-field__label" for="m-new-password">
                {{ t('myAccount.fieldNewPassword') }}
              </label>
              <div class="m-field__inline-actions">
                <button type="button" class="m-inline-pill" @click="handleGenerate">
                  <Sparkles :size="12" aria-hidden="true" />
                  <span>{{ t('common.generate') }}</span>
                </button>
                <button
                  v-if="form.newPassword"
                  type="button"
                  class="m-inline-pill"
                  @click="handleCopyNewPassword"
                >
                  <Copy :size="12" aria-hidden="true" />
                  <span>{{ t('common.copy') }}</span>
                </button>
              </div>
            </div>
            <div class="m-pw-box" :class="{ 'm-pw-box--error': Boolean(errors.newPassword) }">
              <input
                id="m-new-password"
                v-model="form.newPassword"
                :type="showNew ? 'text' : 'password'"
                class="m-pw-box__input"
                :placeholder="t('myAccount.placeholderNewPassword')"
                maxlength="256"
                autocomplete="new-password"
                @input="errors.newPassword = ''"
              />
              <button
                type="button"
                class="m-pw-box__eye"
                :aria-label="showNew ? t('common.hide') : t('common.show')"
                @click="showNew = !showNew"
              >
                <EyeOff v-if="showNew" :size="17" aria-hidden="true" />
                <Eye v-else :size="17" aria-hidden="true" />
              </button>
            </div>
            <p v-if="errors.newPassword" class="m-field__error" role="alert">
              {{ errors.newPassword }}
            </p>
            <div class="m-account__hint">
              {{ t('myAccount.hintNewPassword') }}
              <span
                v-if="form.newPassword"
                class="m-account__strength"
                :class="`m-account__strength--${strength}`"
              >
                · {{ getPasswordStrengthLabel(strength) }}
              </span>
            </div>
          </div>

          <div class="m-field">
            <label class="m-field__label" for="m-confirm-password">
              {{ t('myAccount.fieldConfirmPassword') }}
            </label>
            <div class="m-pw-box" :class="{ 'm-pw-box--error': Boolean(errors.confirmPassword) }">
              <input
                id="m-confirm-password"
                v-model="form.confirmPassword"
                :type="showConfirm ? 'text' : 'password'"
                class="m-pw-box__input"
                :placeholder="t('myAccount.placeholderConfirmPassword')"
                maxlength="256"
                autocomplete="new-password"
                @input="errors.confirmPassword = ''"
              />
              <button
                type="button"
                class="m-pw-box__eye"
                :aria-label="showConfirm ? t('common.hide') : t('common.show')"
                @click="showConfirm = !showConfirm"
              >
                <EyeOff v-if="showConfirm" :size="17" aria-hidden="true" />
                <Eye v-else :size="17" aria-hidden="true" />
              </button>
            </div>
            <p v-if="errors.confirmPassword" class="m-field__error" role="alert">
              {{ errors.confirmPassword }}
            </p>
          </div>

          <div class="m-pw-sheet__actions">
            <button type="button" class="m-btn" :disabled="submitting" @click="onReset">
              <RotateCcw :size="15" aria-hidden="true" />
              {{ t('common.reset') }}
            </button>
            <button type="submit" class="m-btn m-btn--primary" :disabled="submitting">
              <Check :size="15" aria-hidden="true" />
              {{ submitting ? t('common.loading') : t('myAccount.btnSubmit') }}
            </button>
          </div>
        </form>
      </section>
    </div>

    <MPickerSheet
      v-model:open="themePickerOpen"
      :title="t('mobile.account.appearance')"
      :model-value="app.themePreference"
      :options="themePickerOptions"
      @select="changeThemePreference"
    />

    <MPickerSheet
      v-model:open="timezonePickerOpen"
      :title="t('mobile.appBar.timezone')"
      :model-value="currentTimezone"
      :options="timezonePickerOptions"
      searchable
      @select="changeDisplayTimezone"
    />
  </div>
</template>

<script setup lang="ts">
  import { computed, onMounted, reactive, ref } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import {
    Check,
    ChevronRight,
    Copy,
    Eye,
    EyeOff,
    Globe2,
    KeyRound,
    LogOut,
    RotateCcw,
    Sparkles,
    SunMoon,
    Trash2,
  } from '@lucide/vue'
  import { authApi } from '@/api/auth'
  import { currentAuthSession } from '@/api/authSession'
  import { useAppStore } from '@/stores/app'
  import { useAuthStore } from '@/stores/auth'
  import { useTabsStore } from '@/stores/tabs'
  import { useTenantStore } from '@/stores/tenant'
  import { useCopy } from '@/composables/useCopy'
  import { resetSavedFiltersForScope } from '@/composables/useSavedFilters'
  import { resetDisplayPreferences } from '@/utils/personalization'
  import {
    displayTimezone,
    getDisplayTimezoneOptions,
    getTimezoneOffsetLabel,
    writeDisplayTimezone,
  } from '@/constants/timezone'
  import {
    generatePassword,
    getPasswordStrengthLabel,
    passwordStrength,
  } from '@/utils/passwordGenerator'
  import MPickerSheet, { type MobilePickerOption } from '@/layout-mobile/MPickerSheet.vue'
  import { confirmActionSheet } from '@/layout-mobile/MActionSheet'
  import { useMobileDialogFocus } from '@/layout-mobile/useMobileDialogFocus'
  import MAccountSecurityCard from './components/MAccountSecurityCard.vue'

  const { t } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()
  const app = useAppStore()
  const tenant = useTenantStore()
  const tabsStore = useTabsStore()
  const { copy } = useCopy()

  const themePickerOpen = ref(false)
  const themePickerOptions = computed<MobilePickerOption[]>(() => [
    { value: 'system', label: t('mobile.appBar.themeFollowSystem') },
    { value: 'light', label: t('mobile.appBar.themeLight') },
    { value: 'dark', label: t('mobile.appBar.themeDark') },
  ])
  const themeLabel = computed(() => {
    switch (app.themePreference) {
      case 'light':
        return t('mobile.appBar.themeLight')
      case 'dark':
        return t('mobile.appBar.themeDark')
      default:
        return t('mobile.appBar.themeFollowSystem')
    }
  })

  const canResetSavedFilters = computed(() =>
    Boolean(tenant.tenantId && auth.userInfo?.userId != null && auth.userInfo.userId !== ''),
  )

  async function confirmResetDisplayPreferences() {
    try {
      await ElMessageBox.confirm(
        t('myAccount.preferences.resetDisplayMessage'),
        t('myAccount.preferences.resetDisplayTitle'),
        {
          type: 'warning',
          confirmButtonText: t('common.confirm'),
          cancelButtonText: t('common.cancel'),
        },
      )
    } catch {
      return
    }
    resetDisplayPreferences()
    window.location.reload()
  }

  async function confirmClearSavedFilters() {
    if (!canResetSavedFilters.value) return
    try {
      await ElMessageBox.confirm(
        t('myAccount.preferences.clearSavedFiltersMessage'),
        t('myAccount.preferences.clearSavedFiltersTitle'),
        {
          type: 'warning',
          confirmButtonText: t('common.confirm'),
          cancelButtonText: t('common.cancel'),
        },
      )
    } catch {
      return
    }
    resetSavedFiltersForScope(tenant.tenantId, String(auth.userInfo?.userId ?? ''))
    window.location.reload()
  }

  function changeThemePreference(val: string) {
    if (val === 'system' || val === 'light' || val === 'dark') {
      app.setThemePreference(val)
    }
  }

  async function handleLogout() {
    const session = currentAuthSession()
    try {
      await confirmActionSheet(t('mobile.appBar.confirmLogout'), t('mobile.appBar.logout'), {
        type: 'warning',
        confirmButtonText: t('mobile.appBar.logoutConfirmText'),
        cancelButtonText: t('common.cancel'),
      })
    } catch {
      return
    }
    const applied = await auth.logout(session)
    if (!applied) return
    tabsStore.clear()
    void router.push('/login')
  }

  const ACCOUNT_TABS = ['factors', 'session'] as const
  type AccountTab = (typeof ACCOUNT_TABS)[number]
  const activeTab = ref<AccountTab>('factors')
  const accountTablistRef = ref<HTMLElement | null>(null)
  const securityCardRef = ref<{ hasUnsavedRecoveryCodes?: boolean } | null>(null)

  async function onAccountTabKeydown(event: KeyboardEvent, current: AccountTab) {
    const idx = ACCOUNT_TABS.indexOf(current)
    let nextIdx = -1
    if (event.key === 'ArrowRight') {
      nextIdx = (idx + 1) % ACCOUNT_TABS.length
    } else if (event.key === 'ArrowLeft') {
      nextIdx = (idx - 1 + ACCOUNT_TABS.length) % ACCOUNT_TABS.length
    } else if (event.key === 'Home') {
      nextIdx = 0
    } else if (event.key === 'End') {
      nextIdx = ACCOUNT_TABS.length - 1
    } else {
      return
    }
    event.preventDefault()
    const nextTab = ACCOUNT_TABS[nextIdx]
    await switchTab(nextTab)
    if (activeTab.value === nextTab) {
      const targetBtn = accountTablistRef.value?.querySelector<HTMLButtonElement>(
        `#m-account-tab-${nextTab}`,
      )
      targetBtn?.focus()
    }
  }
  const passwordFormOpen = ref(route.query.mustChange === '1')
  const passwordSheetRef = ref<HTMLElement | null>(null)
  let passwordSheetOpener: HTMLElement | null = null

  const { onTab: onPasswordSheetTab } = useMobileDialogFocus(
    () => passwordFormOpen.value,
    passwordSheetRef,
    () => passwordSheetOpener,
  )

  onMounted(() => {
    if (passwordFormOpen.value) {
      passwordSheetRef.value?.focus({ preventScroll: true })
    }
  })

  function openPasswordSheet() {
    passwordSheetOpener =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    passwordFormOpen.value = true
  }

  async function switchTab(next: 'factors' | 'session') {
    if (activeTab.value === next) return
    if (next === 'session' && securityCardRef.value?.hasUnsavedRecoveryCodes) {
      try {
        await confirmActionSheet(
          t('myAccount.leaveUnsavedRecoveryMessage'),
          t('myAccount.leaveUnsavedRecoveryTitle'),
          {
            type: 'warning',
            confirmButtonText: t('myAccount.leaveUnsavedRecoveryConfirm'),
          },
        )
      } catch {
        return
      }
    }
    activeTab.value = next
  }
  const form = reactive({ oldPassword: '', newPassword: '', confirmPassword: '' })
  const errors = reactive({ oldPassword: '', newPassword: '', confirmPassword: '' })
  const showOld = ref(false)
  const showNew = ref(false)
  const showConfirm = ref(false)
  const submitting = ref(false)
  const timezonePickerOpen = ref(false)
  const currentTimezone = displayTimezone
  const timezoneOptions = computed(() => getDisplayTimezoneOptions(currentTimezone.value))
  const timezoneOptionLabel = (timezone: string) =>
    `${timezone} · ${getTimezoneOffsetLabel(timezone)}`
  const timezonePickerOptions = computed<MobilePickerOption[]>(() =>
    timezoneOptions.value.map((tz) => ({
      value: tz,
      label: tz,
      description: getTimezoneOffsetLabel(tz),
    })),
  )

  function changeDisplayTimezone(value: unknown) {
    if (typeof value !== 'string' || value === currentTimezone.value) return
    try {
      writeDisplayTimezone(value)
      ElMessage.success(t('layoutHeader.timezoneChanged', { timezone: value }))
    } catch {
      ElMessage.error(t('layoutHeader.invalidTimezone'))
    }
  }

  const strength = computed(() => passwordStrength(form.newPassword))
  const showPasswordReminder = computed(
    () => route.query.mustChange === '1' || auth.userInfo?.mustChangePassword === true,
  )
  const isPasswordExpiringSoon = computed(
    () => auth.userInfo?.passwordExpiringIn != null && auth.userInfo.passwordExpiringIn <= 7,
  )

  function handleGenerate() {
    const generated = generatePassword()
    form.newPassword = generated
    form.confirmPassword = generated
    showNew.value = true
    errors.newPassword = ''
    errors.confirmPassword = ''
  }

  function handleCopyNewPassword() {
    if (!form.newPassword) return
    void copy(form.newPassword)
  }

  function validateForm() {
    errors.oldPassword = form.oldPassword ? '' : t('myAccount.ruleOldPassword')
    if (!form.newPassword) {
      errors.newPassword = t('myAccount.ruleNewPasswordRequired')
    } else if (form.newPassword.length < 12) {
      errors.newPassword = t('myAccount.ruleNewPasswordMinLen')
    } else if (form.newPassword === form.oldPassword) {
      errors.newPassword = t('myAccount.ruleNewSameAsOld')
    } else {
      errors.newPassword = ''
    }
    if (!form.confirmPassword) {
      errors.confirmPassword = t('myAccount.ruleConfirmRequired')
    } else if (form.confirmPassword !== form.newPassword) {
      errors.confirmPassword = t('myAccount.ruleConfirmMismatch')
    } else {
      errors.confirmPassword = ''
    }
    return !errors.oldPassword && !errors.newPassword && !errors.confirmPassword
  }

  function closePasswordSheet() {
    passwordFormOpen.value = false
    onReset()
  }

  function onReset() {
    form.oldPassword = ''
    form.newPassword = ''
    form.confirmPassword = ''
    errors.oldPassword = ''
    errors.newPassword = ''
    errors.confirmPassword = ''
    showOld.value = false
    showNew.value = false
    showConfirm.value = false
  }

  async function submit() {
    if (!validateForm()) return
    submitting.value = true
    const wasMustChangePassword = auth.userInfo?.mustChangePassword === true
    try {
      await authApi.changePassword({
        currentPassword: form.oldPassword,
        newPassword: form.newPassword,
      })
      ElMessage.success(t('myAccount.changeSuccess'))
      auth.clearPasswordReminder()
      onReset()
      passwordFormOpen.value = false
      if (wasMustChangePassword) {
        void router.replace('/m/ops/summary')
      }
    } finally {
      submitting.value = false
    }
  }
</script>

<style scoped>
  .m-pw-sheet-backdrop {
    position: fixed;
    inset: 0;
    z-index: 2100;
    background: rgb(0 0 0 / 38%);
    display: flex;
    align-items: flex-end;
    justify-content: center;
  }

  .m-pw-sheet {
    width: 100%;
    max-width: 520px;
    max-height: 88dvh;
    overflow-y: auto;
    padding: 8px 16px calc(18px + env(safe-area-inset-bottom, 0px));
    border-radius: 18px 18px 0 0;
    background: var(--ios-bg-elevated, var(--color-bg-card));
    box-shadow: 0 -6px 24px rgb(0 0 0 / 16%);
    box-sizing: border-box;
  }

  .m-pw-sheet__handle {
    width: 36px;
    height: 4px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--ios-label-tertiary) 45%, transparent);
    margin: 0 auto 12px;
  }

  .m-pw-sheet__close {
    border: none;
    background: transparent;
    padding: 4px 2px;
    font-size: 13.5px;
    font-weight: 500;
    color: var(--ios-blue);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .m-pw-sheet__actions {
    display: flex;
    align-items: center;
    gap: 10px;
    padding-top: 6px;
  }

  .m-settings-group {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .m-settings-group__label {
    margin: 0;
    padding: 0 12px;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--ios-label-tertiary);
    letter-spacing: 0.01em;
  }

  .m-settings-group__hint {
    margin: 2px 12px 0;
  }

  .m-settings-row {
    justify-content: space-between;
    gap: 12px;
    font-size: 14px;
  }

  .m-settings-row--btn {
    width: 100%;
    border: 0;
    background: transparent;
    font-family: inherit;
    text-align: left;
  }

  .m-settings-row--btn:focus-visible {
    outline: 2px solid color-mix(in srgb, var(--ios-blue) 55%, transparent);
    outline-offset: -2px;
  }

  .m-settings-row__key {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: var(--ios-label-primary);
    font-weight: 500;
    flex-shrink: 0;
  }

  .m-settings-row__icon {
    color: var(--ios-blue);
    flex-shrink: 0;
  }

  .m-settings-row__right {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .m-settings-row__val {
    color: var(--ios-label-secondary);
    font-size: 13.5px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .m-account__logout-wrap {
    margin-top: 6px;
    padding-bottom: 4px;
  }

  .m-account__logout-btn {
    width: 100%;
    min-height: var(--m-touch-primary, 44px);
    font-size: 15px;
    font-weight: 600;
  }

  .m-account__section-head {
    display: flex;
    align-items: center;
    gap: 7px;
    color: var(--ios-label);
  }

  .m-account__section-head--between {
    justify-content: space-between;
  }

  .m-account__section-title {
    display: inline-flex;
    align-items: center;
    gap: 7px;
  }

  .m-account__section-head h2 {
    margin: 0;
    font-family: var(--m-font-sans);
    font-size: 14px;
    font-weight: 600;
    line-height: 1.4;
    letter-spacing: 0;
    color: var(--ios-label-primary);
    text-rendering: optimizeLegibility;
    -webkit-font-smoothing: antialiased;
    text-shadow: 0 1px 0 rgb(255 255 255 / 72%);
  }

  html.dark .m-account__section-head h2 {
    color: color-mix(in srgb, var(--ios-label-primary) 96%, white 4%);
    text-shadow: 0 1px 2px rgb(0 0 0 / 42%);
  }

  .m-account__section-desc {
    margin: 6px 0 14px;
    font-size: 12.5px;
    color: var(--ios-label-secondary);
    line-height: 1.5;
  }

  .m-account__form {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .m-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .m-field__label-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .m-field__label {
    font-size: 13px;
    font-weight: 600;
    color: var(--ios-label);
  }

  .m-field__inline-actions {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .m-pw-box {
    display: flex;
    align-items: center;
    width: 100%;
    height: 42px;
    padding: 0 6px 0 13px;
    border-radius: 12px;
    border: 1px solid var(--m-border);
    background: color-mix(in srgb, var(--ios-bg-elevated) 88%, transparent);
    transition:
      border-color 0.16s ease,
      box-shadow 0.16s ease;
    box-sizing: border-box;
  }

  html.dark .m-pw-box {
    background: color-mix(in srgb, var(--m-surface-dark-glass) 84%, transparent);
    border-color: rgb(255 255 255 / 12%);
  }

  .m-pw-box:focus-within {
    border-color: color-mix(in srgb, var(--ios-blue) 68%, transparent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--ios-blue) 18%, transparent);
  }

  .m-pw-box--error {
    border-color: var(--ios-red);
  }

  .m-pw-box__input {
    flex: 1;
    min-width: 0;
    height: 100%;
    border: none;
    /* focus-ring-override: 焦点环由外层 .m-pw-box:focus-within 呈现 */
    outline: none;
    background: transparent;
    color: var(--ios-label);
    font-size: 16px;
    line-height: 1.4;
  }

  .m-pw-box__input::placeholder {
    color: var(--ios-label-tertiary);
    font-size: 14px;
  }

  .m-pw-box__eye {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    flex-shrink: 0;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--ios-label-tertiary);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .m-pw-box__eye:active {
    background: var(--ios-fill);
  }

  .m-field__error {
    margin: 0;
    font-size: 12px;
    color: var(--ios-red);
    line-height: 1.4;
  }

  .m-account__hint {
    margin-top: 2px;
    font-size: 12px;
    color: var(--ios-label-tertiary);
    line-height: 1.45;
  }

  .m-account__strength {
    font-weight: 600;
  }

  .m-account__strength--weak {
    color: var(--ios-red);
  }

  .m-account__strength--medium {
    color: var(--ios-orange);
  }

  .m-account__strength--strong {
    color: var(--ios-green);
  }

  .m-account__pref-chevron {
    color: var(--ios-label-tertiary);
    flex-shrink: 0;
  }
</style>
