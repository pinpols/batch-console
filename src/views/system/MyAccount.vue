<template>
  <PageContainer>
    <div class="workspace-card me-workspace">
      <div class="workspace-card__body">
        <div class="hub-tabs-shell">
          <div v-if="canOpenApiKeys" class="hub-tabs-shell__actions">
            <JumpLinkChip to="/system/api-keys">
              {{ t('myAccount.btnManageApiKeys') }}
            </JumpLinkChip>
          </div>
          <el-tabs v-model="activeTab" class="pill-tabs">
            <el-tab-pane :label="t('myAccount.tabAccount')" name="account">
              <div class="me-content">
                <!-- 顶部单行收口身份与安全提醒条：把身份摘要与改密提醒合一，为下方双栏释放整屏空间 -->
                <section
                  class="me-hero"
                  :class="{ 'has-warning': showPasswordReminder || isPasswordExpiringSoon }"
                >
                  <div class="me-hero__main">
                    <div class="me-hero__avatar" :class="`is-${avatarTone}`" aria-hidden="true">
                      <span v-if="userInitials">{{ userInitials }}</span>
                      <UserRound v-else :size="16" />
                    </div>
                    <div class="me-hero__info">
                      <div class="me-hero__title-row">
                        <h1 class="me-hero__name">{{ auth.userInfo?.username || '—' }}</h1>
                        <el-tag
                          v-if="formalRoleLabel !== '—'"
                          size="small"
                          effect="plain"
                          type="primary"
                        >
                          {{ formalRoleLabel }}
                        </el-tag>
                      </div>
                    </div>
                  </div>
                  <div class="me-hero__actions">
                    <el-tooltip
                      v-if="showPasswordReminder || isPasswordExpiringSoon"
                      :content="
                        showPasswordReminder
                          ? t('myAccount.mustChangeDescription')
                          : t('myAccount.expiringTitle', {
                              days: auth.userInfo?.passwordExpiringIn,
                            })
                      "
                      :trigger-keys="[]"
                      placement="bottom"
                    >
                      <el-button
                        size="small"
                        type="warning"
                        plain
                        :icon="ShieldAlert"
                        @click="openPasswordDialog"
                      >
                        {{ t('myAccount.mustChangeTitle') }}
                      </el-button>
                    </el-tooltip>
                    <el-button size="small" :icon="ShieldCheck" @click="activeTab = 'permissions'">
                      {{ t('myAccount.btnViewPermissions') }}
                    </el-button>
                  </div>
                </section>

                <!-- 主体：一屏等高双栏安全中心（左：登录与增强认证因子管理；右：当前会话与认证状态） -->
                <div class="me-grid me-grid--security">
                  <AccountSecurityFactorsManager>
                    <template #top>
                      <div class="factor-row">
                        <div class="factor-row__head">
                          <div class="factor-row__info">
                            <div class="factor-row__title-line">
                              <span class="factor-row__title">
                                {{ t('myAccount.authMethodPassword') }}
                              </span>
                              <el-tag size="small" effect="plain" :type="passwordStatusMeta.type">
                                {{ passwordStatusMeta.label }}
                              </el-tag>
                            </div>
                            <p class="factor-row__sub">
                              {{ t('myAccount.changePasswordDescription') }}
                            </p>
                          </div>
                          <div class="factor-row__actions">
                            <el-button size="small" :icon="KeyRound" @click="openPasswordDialog">
                              {{ t('myAccount.changePasswordTitle') }}
                            </el-button>
                          </div>
                        </div>
                      </div>
                    </template>
                  </AccountSecurityFactorsManager>

                  <div class="me-grid__rail">
                    <div class="me-grid__rail-inner">
                      <AccountSecuritySessionCard
                        :session-created-at="auth.userInfo?.sessionCreatedAt"
                        :authenticated-at="auth.userInfo?.authenticatedAt"
                        :last-strong-auth-at="auth.userInfo?.lastStrongAuthAt"
                        :auth-methods="auth.userInfo?.authMethods"
                        :auth-level="auth.userInfo?.authLevel"
                      />
                    </div>
                  </div>
                </div>

                <!-- 修改密码弹窗：按需唤起，避免常驻表单挤压认证与会话主视图 -->
                <el-dialog
                  v-model="passwordDialogVisible"
                  :title="t('myAccount.changePasswordTitle')"
                  width="440px"
                  :close-on-click-modal="false"
                  @close="onReset"
                >
                  <el-form
                    ref="formRef"
                    :model="form"
                    :rules="formRules"
                    label-position="top"
                    hide-required-asterisk
                    class="me-form"
                    @submit.prevent="submit"
                  >
                    <el-form-item
                      :label="t('myAccount.fieldOldPassword')"
                      prop="oldPassword"
                      data-native-contextmenu
                    >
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
                        @generated="onGen"
                      />
                      <div class="me-strength-row">
                        <div class="me-strength-bars" aria-hidden="true">
                          <span
                            v-for="seg in 4"
                            :key="seg"
                            class="me-strength-bar"
                            :class="
                              form.newPassword && seg <= strengthLevel
                                ? `is-active is-level-${strength}`
                                : ''
                            "
                          />
                        </div>
                        <span class="field-hint">
                          {{ t('myAccount.hintNewPassword') }}
                          <span
                            v-if="form.newPassword"
                            class="me-strength"
                            :class="`me-strength--${strength}`"
                          >
                            {{ getPasswordStrengthLabel(strength) }}
                          </span>
                        </span>
                      </div>
                    </el-form-item>

                    <el-form-item
                      :label="t('myAccount.fieldConfirmPassword')"
                      prop="confirmPassword"
                      data-native-contextmenu
                    >
                      <el-input
                        v-model="form.confirmPassword"
                        type="password"
                        show-password
                        :placeholder="t('myAccount.placeholderConfirmPassword')"
                        maxlength="256"
                        autocomplete="new-password"
                      />
                    </el-form-item>

                    <div class="me-form__footer">
                      <el-button native-type="button" :disabled="submitting" @click="onReset">
                        {{ t('common.reset') }}
                      </el-button>
                      <el-button
                        type="primary"
                        native-type="submit"
                        :loading="submitting"
                        class="me-submit"
                      >
                        {{ t('common.submit') }}
                      </el-button>
                    </div>
                  </el-form>
                </el-dialog>
              </div>
            </el-tab-pane>

            <el-tab-pane :label="t('myAccount.tabPermissions')" name="permissions" lazy>
              <UserRole embedded />
            </el-tab-pane>

            <el-tab-pane :label="t('myAccount.tabPreferences')" name="preferences">
              <div class="me-content">
                <div class="me-grid">
                  <DisplayTypographyCard />

                  <section class="me-card me-card--preferences" aria-labelledby="me-prefs-title">
                    <header class="me-card__header">
                      <span class="me-card__badge me-card__badge--neutral" aria-hidden="true">
                        <SlidersHorizontal :size="16" />
                      </span>
                      <div class="me-card__heading">
                        <h2 id="me-prefs-title">{{ t('myAccount.preferences.title') }}</h2>
                        <p>{{ t('myAccount.preferences.description') }}</p>
                      </div>
                    </header>
                    <div class="me-prefs">
                      <div class="me-pref-tile">
                        <div class="me-prefs__copy">
                          <strong>{{ t('myAccount.preferences.displayTitle') }}</strong>
                          <p>{{ t('myAccount.preferences.displayDescription') }}</p>
                        </div>
                        <el-button
                          size="small"
                          :icon="RotateCcw"
                          @click="confirmResetDisplayPreferences"
                        >
                          {{ t('myAccount.preferences.resetDisplay') }}
                        </el-button>
                      </div>
                      <div class="me-pref-tile">
                        <div class="me-prefs__copy">
                          <strong>{{ t('myAccount.preferences.savedFiltersTitle') }}</strong>
                          <p>{{ t('myAccount.preferences.savedFiltersDescription') }}</p>
                        </div>
                        <el-button
                          size="small"
                          :icon="Trash2"
                          :disabled="!canResetSavedFilters"
                          @click="confirmClearSavedFilters"
                        >
                          {{ t('myAccount.preferences.clearSavedFilters') }}
                        </el-button>
                      </div>
                    </div>
                  </section>
                </div>

                <FestivePreferenceRow />
              </div>
            </el-tab-pane>
          </el-tabs>
        </div>
      </div>
    </div>
  </PageContainer>
</template>

<script setup lang="ts">
  import { computed, reactive, ref, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useRouteOwnership } from '@/composables/useRouteOwnership'
  import { useI18n } from 'vue-i18n'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import DisplayTypographyCard from '@/components/common/DisplayTypographyCard.vue'
  import FestivePreferenceRow from '@/components/common/FestivePreferenceRow.vue'
  import type { FormInstance, FormRules } from 'element-plus'
  import {
    KeyRound,
    RotateCcw,
    ShieldAlert,
    ShieldCheck,
    SlidersHorizontal,
    Trash2,
    UserRound,
  } from '@lucide/vue'
  import { authApi } from '@/api/auth'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantStore } from '@/stores/tenant'
  import { useRouteAccess } from '@/composables/useRouteAccess'
  import { passwordStrength, getPasswordStrengthLabel } from '@/utils/passwordGenerator'
  import { formatUserInitials } from '@/utils/text'
  import { resetDisplayPreferences } from '@/utils/personalization'
  import { resetSavedFiltersForScope } from '@/composables/useSavedFilters'
  import PageContainer from '@/components/common/PageContainer.vue'
  import JumpLinkChip from '@/components/common/JumpLinkChip.vue'
  import StrongPasswordInput from '@/components/common/StrongPasswordInput.vue'
  import UserRole from './UserRole.vue'
  import AccountSecuritySessionCard from './components/AccountSecuritySessionCard.vue'
  import AccountSecurityFactorsManager from './components/AccountSecurityFactorsManager.vue'
  import { AUTHORITY_ROLES, authorityRoleLabelKeyMap, resolveAuthorityRole } from '@/constants/role'

  type AccountTab = 'account' | 'permissions' | 'preferences'
  const TABS: readonly AccountTab[] = ['account', 'permissions', 'preferences']

  const { t } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()
  const tenant = useTenantStore()
  const { canOpenPath } = useRouteAccess()

  function resolveTab(value: unknown): AccountTab {
    return TABS.includes(value as AccountTab) ? (value as AccountTab) : 'account'
  }
  const activeTab = ref<AccountTab>(resolveTab(route.query.tab))
  const { isOwnedRouteActive, isOwnedActive } = useRouteOwnership(route, '/system/me')
  watch([() => route.query.tab, isOwnedActive], ([tab, ownedActive]) => {
    if (!ownedActive) return
    const next = resolveTab(tab)
    if (next !== activeTab.value) activeTab.value = next
  })
  watch(activeTab, (tab) => {
    if (!isOwnedRouteActive()) return
    if (tab === 'account' && !route.query.tab) return
    if (route.query.tab !== tab) void router.replace({ query: { ...route.query, tab } })
  })

  const canOpenApiKeys = computed(() => canOpenPath('/system/api-keys'))

  const formRef = ref<FormInstance>()
  const passwordDialogVisible = ref(false)
  const form = reactive({ oldPassword: '', newPassword: '', confirmPassword: '' })
  const submitting = ref(false)
  const strength = computed(() => passwordStrength(form.newPassword))
  const strengthLevel = computed(() => Math.min(4, Math.max(1, strength.value)))
  const totalPermissionCount = computed(() => auth.userInfo?.permissions?.length ?? 0)
  function openPasswordDialog() {
    onReset()
    passwordDialogVisible.value = true
  }
  const authorityRole = computed(() => resolveAuthorityRole(auth.userInfo?.permissions ?? []))
  const formalRoleLabel = computed(() =>
    authorityRole.value ? t(authorityRoleLabelKeyMap[authorityRole.value]) : '—',
  )
  const avatarTone = computed<'admin' | 'tenant-admin' | 'auditor' | 'user'>(() => {
    if (authorityRole.value === AUTHORITY_ROLES.ADMIN) return 'admin'
    if (authorityRole.value === AUTHORITY_ROLES.TENANT_ADMIN) return 'tenant-admin'
    if (authorityRole.value === AUTHORITY_ROLES.AUDITOR) return 'auditor'
    return 'user'
  })
  const userInitials = computed(() => {
    const username = auth.userInfo?.username
    return username ? formatUserInitials(username) : ''
  })
  const showPasswordReminder = computed(
    () => route.query.mustChange === '1' || auth.userInfo?.mustChangePassword === true,
  )
  const isPasswordExpiringSoon = computed(
    () => auth.userInfo?.passwordExpiringIn != null && auth.userInfo.passwordExpiringIn <= 7,
  )
  const passwordStatusMeta = computed<{ type: 'success' | 'warning'; label: string }>(() => {
    if (showPasswordReminder.value) {
      return { type: 'warning', label: t('myAccount.passwordStatusMustChange') }
    }
    if (isPasswordExpiringSoon.value) {
      return {
        type: 'warning',
        label: t('myAccount.passwordStatusExpiring', { days: auth.userInfo?.passwordExpiringIn }),
      }
    }
    return { type: 'success', label: t('myAccount.passwordStatusNormal') }
  })

  const formRules: FormRules = {
    oldPassword: [{ required: true, message: t('myAccount.ruleOldPassword'), trigger: 'blur' }],
    newPassword: [
      { required: true, message: t('myAccount.ruleNewPasswordRequired'), trigger: 'blur' },
      { min: 12, message: t('myAccount.ruleNewPasswordMinLen'), trigger: 'blur' },
      {
        validator: (_r, v: string, cb) => {
          if (v && v === form.oldPassword) {
            const errorMessage = t('myAccount.ruleNewSameAsOld')
            const validationError = new Error(errorMessage)
            cb(validationError)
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
        validator: (_r, v: string, cb) => {
          if (v !== form.newPassword) {
            const errorMessage = t('myAccount.ruleConfirmMismatch')
            const validationError = new Error(errorMessage)
            cb(validationError)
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

  async function submit() {
    const formIsValid = await formRef.value?.validate().catch(() => false)
    if (!formIsValid) return
    submitting.value = true
    const wasMustChangePassword = auth.userInfo?.mustChangePassword === true
    try {
      await authApi.changePassword({
        currentPassword: form.oldPassword,
        newPassword: form.newPassword,
      })
      ElMessage.success(t('myAccount.changeSuccess'))
      passwordDialogVisible.value = false
      auth.clearPasswordReminder()
      // 改完后重新拉取账号状态,使全局提醒自动消失。
      await auth.fetchMe().catch(() => undefined)
      formRef.value?.resetFields()
      // 从密码提醒进入时,改完回到首页。
      if (wasMustChangePassword || auth.userInfo?.mustChangePassword === false) {
        await router.push('/')
      }
    } catch {
      // 错误 toast 由 axios interceptor 处理(401/400/409)
    } finally {
      submitting.value = false
    }
  }
</script>

<style scoped>
  .me-workspace {
    min-width: 0;
  }

  .me-content {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
    min-width: 0;
    padding: var(--space-xs);
    box-sizing: border-box;
  }

  /* 顶部单行收口身份总览条 */
  .me-hero {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-sm);
    flex-wrap: wrap;
    padding: 10px 16px;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-subtle) 65%, var(--color-bg-card));
  }

  .me-hero.has-warning {
    border-color: color-mix(in srgb, var(--color-warning) 28%, var(--color-border-light));
  }

  .me-hero__main {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .me-hero__avatar {
    flex: none;
    width: 32px;
    height: 32px;
    border-radius: 9px;
    display: inline-grid;
    place-items: center;
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.02em;
    color: var(--color-primary-text);
    background: color-mix(in srgb, var(--color-primary) 13%, var(--color-bg-card));
    border: 1px solid color-mix(in srgb, var(--color-primary) 28%, var(--color-border-light));
  }

  .me-hero__meta-inline {
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
  }

  .me-hero__avatar.is-auditor {
    color: var(--color-warning-text);
    background: color-mix(in srgb, var(--color-warning) 12%, var(--color-bg-card));
    border-color: color-mix(in srgb, var(--color-warning) 28%, var(--color-border-light));
  }

  .me-hero__info {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  .me-hero__title-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  .me-hero__name {
    margin: 0;
    font-size: 18px;
    font-weight: 650;
    line-height: 1.3;
    color: var(--color-text-primary);
    overflow-wrap: anywhere;
  }

  .me-hero__meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
  }

  .me-hero__dot {
    color: var(--color-text-tertiary);
  }

  .me-hero__actions {
    display: flex;
    align-items: center;
    gap: var(--space-sm);
    flex-shrink: 0;
  }

  /* 密码安全提醒：单行紧凑横幅 */
  .me-notice {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    padding: 8px 14px;
    border: 1px solid color-mix(in srgb, var(--color-warning) 30%, var(--color-border-light));
    border-radius: var(--radius-control);
    background: color-mix(in srgb, var(--color-warning) 7%, var(--color-bg-card));
  }

  .me-notice__copy {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    min-width: 0;
  }

  .me-notice__icon {
    flex: none;
    color: var(--color-warning-text);
  }

  .me-notice__title {
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .me-notice__desc {
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
  }

  /* 一屏等高双栏安全中心：贴合视口底边，左右卡片顶底像素级齐平，近期登录记录内部滚动 */
  .me-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
    gap: 14px;
    align-items: stretch;
  }

  .me-grid--security {
    flex: 1 0 auto;
    min-height: 460px;
  }

  .me-grid__rail {
    position: relative;
    min-width: 0;
    min-height: 0;
  }

  .me-grid__rail-inner {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  .me-col {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
  }

  .me-card {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 16px 18px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
  }

  .me-card--perms {
    padding: 14px 18px;
  }

  .me-card__header {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding-bottom: 10px;
    margin-bottom: 12px;
    border-bottom: 1px solid var(--color-border-light);
  }

  .me-card__badge {
    flex: none;
    width: 34px;
    height: 34px;
    border-radius: 10px;
    display: inline-grid;
    place-items: center;
    color: var(--color-primary-text);
    background: color-mix(in srgb, var(--color-primary) 11%, var(--color-bg-card));
    border: 1px solid color-mix(in srgb, var(--color-primary) 24%, var(--color-border-light));
  }

  .me-card__badge--neutral {
    color: var(--color-text-secondary);
    background: var(--color-bg-subtle);
    border-color: var(--color-border-light);
  }

  .me-card__heading {
    min-width: 0;
  }

  .me-card__heading h2 {
    margin: 0;
    font-size: var(--font-size-md);
    font-weight: 600;
    line-height: 1.35;
    color: var(--color-text-primary);
  }

  .me-card__heading p {
    margin: 3px 0 0;
    font-size: var(--font-size-xs);
    line-height: 1.5;
    color: var(--color-text-tertiary);
  }

  /* 修改密码表单：输入框保持舒适阅读宽度，底栏按钮对齐 */
  .me-form {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    width: 100%;
    min-width: 0;
  }

  .me-form :deep(.el-form-item__label) {
    padding-bottom: 6px;
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  .me-form :deep(.el-form-item) {
    margin-bottom: 12px;
  }

  .me-form :deep(.el-input__wrapper) {
    min-height: 36px;
  }

  .me-form :deep(.el-form-item__error) {
    position: static;
    width: 100%;
    padding-top: 4px;
    font-size: var(--font-size-xs);
  }

  .me-strength-row {
    width: 100%;
    margin-top: 8px;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .me-strength-bars {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 6px;
  }

  .me-strength-bar {
    height: 4px;
    border-radius: 999px;
    background: var(--color-border-light);
    transition: background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .me-strength-bar.is-level-0,
  .me-strength-bar.is-level-1 {
    background: var(--color-danger);
  }

  .me-strength-bar.is-level-2 {
    background: var(--color-warning);
  }

  .me-strength-bar.is-level-3,
  .me-strength-bar.is-level-4 {
    background: var(--color-success);
  }

  .field-hint {
    font-size: var(--font-size-xs);
    line-height: 1.45;
    color: var(--color-text-tertiary);
  }

  .me-strength {
    margin-left: 8px;
    font-weight: 600;
  }

  .me-strength--0,
  .me-strength--1 {
    color: var(--color-danger-text);
  }

  .me-strength--2 {
    color: var(--color-warning-text);
  }

  .me-strength--3,
  .me-strength--4 {
    color: var(--color-success-text);
  }

  .me-form__footer {
    margin-top: 4px;
    padding-top: 10px;
    border-top: 1px solid var(--color-border-light);
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: var(--space-sm);
  }

  .me-submit {
    min-width: 104px;
  }

  /* 右侧账号与权限概览 */
  .me-specs {
    margin: 0;
    display: flex;
    flex-direction: column;
  }

  .me-spec {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-md);
    padding: 10px 0;
    border-bottom: 1px solid var(--color-border-light);
  }

  .me-spec dt {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    flex-shrink: 0;
  }

  .me-spec dd {
    margin: 0;
    min-width: 0;
    font-size: var(--font-size-sm);
    font-weight: 550;
    color: var(--color-text-primary);
    text-align: right;
    overflow-wrap: anywhere;
  }

  .me-spec--mono {
    font-family: var(--font-family-mono);
    font-size: var(--font-size-xs);
  }

  .me-permissions {
    margin-top: 16px;
  }

  .me-permissions__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-sm);
    margin-bottom: 10px;
  }

  .me-permissions__label {
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  .me-permissions__list {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .me-perm-tag {
    max-width: 100%;
    height: auto;
    min-height: var(--control-height-sm);
    white-space: normal;
  }

  .me-perm-tag :deep(.el-tag__content) {
    min-width: 0;
    line-height: 1.35;
    overflow-wrap: anywhere;
    white-space: normal;
  }

  .me-permissions__more {
    display: inline-flex;
    align-items: center;
    min-height: 24px;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .me-tip {
    margin-top: auto;
    padding: 12px 14px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-subtle) 62%, var(--color-bg-card));
  }

  .me-tip__title {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  .me-tip__body {
    margin: 5px 0 0;
    font-size: var(--font-size-xs);
    line-height: 1.55;
    color: var(--color-text-tertiary);
  }

  @media (max-width: 1024px) {
    .me-grid {
      grid-template-columns: minmax(0, 1fr);
    }

    .me-grid__rail-inner {
      position: static;
    }

    .me-form {
      max-width: 100%;
    }

    .me-tip {
      margin-top: 16px;
    }
  }

  @media (max-width: 640px) {
    .me-hero {
      padding: 14px;
    }

    .me-card {
      padding: 16px;
    }

    .me-form :deep(.el-form-item__content) {
      align-items: stretch;
    }
  }

  .me-prefs {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .me-pref-tile {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 14px 16px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-subtle) 52%, var(--color-bg-card));
  }

  .me-pref-tile :deep(.el-button) {
    flex-shrink: 0;
    min-width: 118px;
  }

  @media (max-width: 640px) {
    .me-pref-tile {
      flex-direction: column;
      align-items: flex-start;
    }
  }

  .me-prefs__copy {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  .me-prefs__copy strong {
    font-size: var(--font-size-sm);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .me-prefs__copy p {
    margin: 0;
    font-size: var(--font-size-xs);
    line-height: 1.55;
    color: var(--color-text-secondary);
  }
</style>
