<template>
  <div class="m-page m-account">
    <div
      v-if="showPasswordReminder"
      class="m-card m-card--tone-warning m-account__notice"
      role="status"
    >
      <div class="m-account__notice-head">
        <ShieldCheck :size="18" aria-hidden="true" />
        <strong>{{ t('myAccount.mustChangeTitle') }}</strong>
      </div>
      <p class="m-account__notice-desc">{{ t('myAccount.mustChangeDescription') }}</p>
    </div>

    <div
      v-else-if="isPasswordExpiringSoon"
      class="m-card m-card--tone-warning m-account__notice"
      role="status"
    >
      <div class="m-account__notice-head">
        <ShieldCheck :size="18" aria-hidden="true" />
        <strong>
          {{ t('myAccount.expiringTitle', { days: auth.userInfo?.passwordExpiringIn }) }}
        </strong>
      </div>
    </div>

    <section class="m-card m-account__identity">
      <div class="m-account__avatar" translate="no" aria-hidden="true">{{ userInitial }}</div>
      <div class="m-account__meta">
        <h1 class="m-account__name">{{ auth.userInfo?.username || '—' }}</h1>
        <div class="m-account__sub">
          <span class="m-chip m-chip--info">{{ formalRoleLabel }}</span>
          <span class="m-account__tenant">
            {{ t('myAccount.fieldTenant') }} · {{ tenant.tenantId || '—' }}
          </span>
        </div>
      </div>
    </section>

    <!-- 原生移动端改密表单：全宽原生输入框 + 行内生成/复制胶囊，彻底移除桌面 el-form / StrongPasswordInput -->
    <section class="m-card" aria-labelledby="m-change-password-title">
      <div class="m-account__section-head">
        <KeyRound :size="17" aria-hidden="true" />
        <h2 id="m-change-password-title">{{ t('myAccount.changePasswordTitle') }}</h2>
      </div>
      <p class="m-account__section-desc">{{ t('myAccount.changePasswordDescription') }}</p>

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

        <div class="m-card__actions">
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

    <section class="m-card" aria-labelledby="m-display-pref-title">
      <div class="m-account__section-head">
        <Globe2 :size="17" aria-hidden="true" />
        <h2 id="m-display-pref-title">{{ t('mobile.appBar.timezone') }}</h2>
      </div>
      <button
        type="button"
        class="m-account__pref-row"
        :aria-label="t('layoutHeader.timezoneTooltip')"
        @click="timezonePickerOpen = true"
      >
        <span class="m-account__pref-val">{{ timezoneOptionLabel(currentTimezone) }}</span>
        <ChevronRight :size="16" class="m-account__pref-chevron" aria-hidden="true" />
      </button>
      <p class="m-account__hint">{{ t('layoutHeader.timezoneScopeHint') }}</p>
    </section>

    <section class="m-card" aria-labelledby="m-personalization-title">
      <div class="m-account__section-head">
        <SlidersHorizontal :size="17" aria-hidden="true" />
        <h2 id="m-personalization-title">{{ t('myAccount.preferences.title') }}</h2>
      </div>
      <p class="m-account__section-desc">{{ t('myAccount.preferences.description') }}</p>
      <FestivePreferenceRow mobile />
      <div class="m-account__pref-actions">
        <button type="button" class="m-btn" @click="confirmResetDisplayPreferences">
          {{ t('myAccount.preferences.resetDisplay') }}
        </button>
        <button
          type="button"
          class="m-btn"
          :disabled="!canResetSavedFilters"
          @click="confirmClearSavedFilters"
        >
          {{ t('myAccount.preferences.clearSavedFilters') }}
        </button>
      </div>
    </section>

    <section v-if="permissions.length" class="m-card">
      <div class="m-account__section-head">
        <h2>{{ t('myAccount.fieldPermissions') }}</h2>
      </div>
      <div class="m-account__perms">
        <span v-for="perm in visiblePermissions" :key="perm" class="m-chip">{{ perm }}</span>
        <span v-if="hiddenPermissionCount > 0" class="m-account__more">
          {{ t('myAccount.permissionsMore', { count: hiddenPermissionCount }) }}
        </span>
      </div>
    </section>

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
  import { computed, reactive, ref } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import FestivePreferenceRow from '@/components/common/FestivePreferenceRow.vue'
  import {
    Check,
    ChevronRight,
    Copy,
    Eye,
    EyeOff,
    Globe2,
    KeyRound,
    RotateCcw,
    ShieldCheck,
    SlidersHorizontal,
    Sparkles,
  } from '@lucide/vue'
  import { authApi } from '@/api/auth'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantStore } from '@/stores/tenant'
  import { useCopy } from '@/composables/useCopy'
  import { authorityRoleLabelKeyMap, resolveAuthorityRole } from '@/constants/role'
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
  import { formatUserInitials } from '@/utils/text'
  import { resetDisplayPreferences } from '@/utils/personalization'
  import { resetSavedFiltersForScope } from '@/composables/useSavedFilters'
  import MPickerSheet, { type MobilePickerOption } from '@/layout-mobile/MPickerSheet.vue'

  const { t } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()
  const tenant = useTenantStore()
  const { copy } = useCopy()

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
  const permissions = computed(() => auth.userInfo?.permissions ?? [])
  const visiblePermissions = computed(() => permissions.value.slice(0, 8))
  const hiddenPermissionCount = computed(() =>
    Math.max(permissions.value.length - visiblePermissions.value.length, 0),
  )
  const userInitial = computed(() => formatUserInitials(auth.userInfo?.username))
  const formalRoleLabel = computed(() => {
    const role = resolveAuthorityRole(permissions.value)
    return role ? t(authorityRoleLabelKeyMap[role]) : '—'
  })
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
      if (wasMustChangePassword) {
        void router.replace('/m/ops/summary')
      }
    } finally {
      submitting.value = false
    }
  }
</script>

<style scoped>
  .m-account__notice-head {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--ios-orange);
    font-size: 14px;
  }

  .m-account__notice-desc {
    margin: 6px 0 0;
    font-size: 13px;
    color: var(--ios-label-secondary);
    line-height: 1.5;
  }

  .m-account__identity {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .m-account__avatar {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    flex-shrink: 0;
    border-radius: 50%;
    background: linear-gradient(135deg, var(--ios-blue), var(--m-ai-accent));
    color: var(--ios-on-accent);
    font-size: 16px;
    font-weight: 700;
    letter-spacing: 0.02em;
  }

  .m-account__meta {
    min-width: 0;
    flex: 1;
  }

  .m-account__name {
    margin: 0;
    font-size: 17px;
    font-weight: 700;
    color: var(--ios-label);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .m-account__sub {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 4px;
  }

  .m-account__tenant {
    font-size: 12px;
    color: var(--ios-label-secondary);
  }

  .m-account__section-head {
    display: flex;
    align-items: center;
    gap: 7px;
    color: var(--ios-label);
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

  .m-account__perms {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 10px;
  }

  .m-account__more {
    font-size: 12px;
    color: var(--ios-label-tertiary);
    align-self: center;
  }

  .m-account__pref-row {
    width: 100%;
    margin-top: 10px;
    padding: 10px 12px;
    border-radius: 12px;
    border: 1px solid var(--m-border);
    background: color-mix(in srgb, var(--ios-fill) 55%, transparent);
    color: var(--ios-label);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 14px;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .m-account__pref-val {
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .m-account__pref-chevron {
    color: var(--ios-label-tertiary);
    flex-shrink: 0;
  }

  .m-account__pref-actions {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 10px;
  }

  .m-account__pref-actions .m-btn {
    width: 100%;
  }
</style>
