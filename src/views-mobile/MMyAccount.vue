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
      <div class="m-account__avatar" aria-hidden="true">{{ userInitial }}</div>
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

    <section class="m-card" aria-labelledby="m-change-password-title">
      <div class="m-account__section-head">
        <KeyRound :size="17" aria-hidden="true" />
        <h2 id="m-change-password-title">{{ t('myAccount.changePasswordTitle') }}</h2>
      </div>
      <p class="m-account__section-desc">{{ t('myAccount.changePasswordDescription') }}</p>

      <el-form
        ref="formRef"
        :model="form"
        :rules="formRules"
        label-position="top"
        hide-required-asterisk
        class="m-account__form"
        @submit.prevent="submit"
      >
        <el-form-item :label="t('myAccount.fieldOldPassword')" prop="oldPassword">
          <el-input
            v-model="form.oldPassword"
            type="password"
            show-password
            :placeholder="t('myAccount.placeholderOldPassword')"
            maxlength="256"
            autocomplete="current-password"
          />
        </el-form-item>

        <el-form-item :label="t('myAccount.fieldNewPassword')" prop="newPassword">
          <StrongPasswordInput
            v-model="form.newPassword"
            :placeholder="t('myAccount.placeholderNewPassword')"
            :show-strength="false"
            actions-outside
            @generated="onGen"
          />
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
        </el-form-item>

        <el-form-item :label="t('myAccount.fieldConfirmPassword')" prop="confirmPassword">
          <el-input
            v-model="form.confirmPassword"
            type="password"
            show-password
            :placeholder="t('myAccount.placeholderConfirmPassword')"
            maxlength="256"
            autocomplete="new-password"
          />
        </el-form-item>

        <div class="m-card__actions">
          <button type="button" class="m-btn" :disabled="submitting" @click="onReset">
            {{ t('common.reset') }}
          </button>
          <button type="submit" class="m-btn m-btn--primary" :disabled="submitting">
            {{ submitting ? t('common.loading') : t('myAccount.btnSubmit') }}
          </button>
        </div>
      </el-form>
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
  import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
  import { ChevronRight, Globe2, KeyRound, ShieldCheck } from '@lucide/vue'
  import { authApi } from '@/api/auth'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantStore } from '@/stores/tenant'
  import { authorityRoleLabelKeyMap, resolveAuthorityRole } from '@/constants/role'
  import {
    displayTimezone,
    getDisplayTimezoneOptions,
    getTimezoneOffsetLabel,
    writeDisplayTimezone,
  } from '@/constants/timezone'
  import { getPasswordStrengthLabel, passwordStrength } from '@/utils/passwordGenerator'
  import { formatUserInitials } from '@/utils/text'
  import StrongPasswordInput from '@/components/common/StrongPasswordInput.vue'
  import MPickerSheet, { type MobilePickerOption } from '@/layout-mobile/MPickerSheet.vue'

  const { t } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()
  const tenant = useTenantStore()

  const formRef = ref<FormInstance>()
  const form = reactive({ oldPassword: '', newPassword: '', confirmPassword: '' })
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

  const formRules: FormRules = {
    oldPassword: [{ required: true, message: t('myAccount.ruleOldPassword'), trigger: 'blur' }],
    newPassword: [
      { required: true, message: t('myAccount.ruleNewPasswordRequired'), trigger: 'blur' },
      { min: 12, message: t('myAccount.ruleNewPasswordMinLen'), trigger: 'blur' },
      {
        validator: (_rule, value: string, cb) => {
          if (value && value === form.oldPassword) {
            cb(new Error(t('myAccount.ruleNewSameAsOld')))
          } else {
            cb()
          }
        },
        trigger: 'blur',
      },
    ],
    confirmPassword: [
      { required: true, message: t('myAccount.ruleConfirmRequired'), trigger: 'blur' },
      {
        validator: (_rule, value: string, cb) => {
          if (value !== form.newPassword) {
            cb(new Error(t('myAccount.ruleConfirmMismatch')))
          } else {
            cb()
          }
        },
        trigger: 'blur',
      },
    ],
  }

  function onGen(password: string) {
    form.confirmPassword = password
  }

  function onReset() {
    formRef.value?.resetFields()
  }

  async function submit() {
    const valid = await formRef.value?.validate().catch(() => false)
    if (!valid) return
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
    background: linear-gradient(135deg, var(--ios-blue), #4f46e5);
    color: #fff;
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
    font-size: 18px;
    font-weight: 700;
    color: var(--ios-label-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .m-account__sub {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-top: 6px;
  }

  .m-account__tenant {
    font-size: 12.5px;
    color: var(--ios-label-secondary);
  }

  .m-account__section-head {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--ios-label-primary);
  }

  .m-account__section-head h2 {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
  }

  .m-account__section-desc {
    margin: 6px 0 14px;
    font-size: 12.5px;
    color: var(--ios-label-secondary);
    line-height: 1.5;
  }

  .m-account__hint {
    margin-top: 6px;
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
    border: 0.5px solid var(--ios-separator);
    background: color-mix(in srgb, var(--ios-fill) 65%, transparent);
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
</style>
