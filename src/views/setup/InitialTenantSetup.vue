<template>
  <div class="initial-setup">
    <div class="initial-setup__card">
      <div class="initial-setup__header">
        <h1 class="initial-setup__title">{{ t('initialSetup.title') }}</h1>
        <p class="initial-setup__subtitle">{{ t('initialSetup.subtitle') }}</p>
      </div>

      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="initial-setup__alert"
        :title="t('initialSetup.intro')"
      />

      <DraftRecoveryBanner
        :saved-at="setupDraft.pendingSavedAt.value"
        @restore="onRestoreSetupDraft"
        @discard="setupDraft.discardDraft()"
      />

      <el-form
        ref="formRef"
        :model="form"
        :rules="formRules"
        label-position="top"
        class="initial-setup__form"
        @submit.prevent="onSubmit"
      >
        <FormSection>
          <el-form-item :label="t('initialSetup.fieldTenantId')" prop="tenantId">
            <TenantIdInput v-model="form.tenantId" :show-suggestion="false" />
            <div class="initial-setup__hint">{{ t('initialSetup.tenantIdHint') }}</div>
          </el-form-item>
          <el-form-item :label="t('initialSetup.fieldTenantName')" prop="tenantName">
            <el-input
              v-model="form.tenantName"
              :placeholder="t('initialSetup.tenantNamePlaceholder')"
              maxlength="256"
            />
          </el-form-item>
          <el-form-item :label="t('initialSetup.fieldDescription')" prop="description">
            <el-input
              v-model="form.description"
              type="textarea"
              :autosize="{ minRows: 2, maxRows: 4 }"
              :placeholder="t('initialSetup.descriptionPlaceholder')"
              maxlength="512"
              show-word-limit
            />
          </el-form-item>
        </FormSection>

        <FormSection :title="t('initialSetup.sectionAdmin')">
          <el-form-item :label="t('initialSetup.fieldUsername')" prop="username">
            <el-input
              v-model="form.username"
              :placeholder="t('initialSetup.usernamePlaceholder')"
              maxlength="128"
            />
          </el-form-item>
          <el-form-item :label="t('initialSetup.fieldPassword')" prop="password">
            <StrongPasswordInput
              v-model="form.password"
              :placeholder="t('initialSetup.passwordPlaceholder')"
            />
            <div class="initial-setup__hint">{{ t('initialSetup.passwordHint') }}</div>
          </el-form-item>
        </FormSection>
        <el-form-item class="form-actions">
          <el-button native-type="button" :disabled="submitAction.loading.value" @click="onLogout">
            {{ t('initialSetup.btnLogout') }}
          </el-button>
          <el-button type="primary" native-type="submit" :loading="submitAction.loading.value">
            {{ t('initialSetup.btnCreate') }}
          </el-button>
        </el-form-item>
      </el-form>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, onMounted, reactive } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useRouter } from 'vue-router'
  import { ElMessage } from 'element-plus'
  import type { FormRules } from 'element-plus'
  import DraftRecoveryBanner from '@/components/common/DraftRecoveryBanner.vue'
  import FormSection from '@/components/common/FormSection.vue'
  import StrongPasswordInput from '@/components/common/StrongPasswordInput.vue'
  import TenantIdInput from '@/components/common/TenantIdInput.vue'
  import { STORAGE_KEYS } from '@/constants/storageKeys'
  import { useFormLocalDraft } from '@/composables/useLocalPreference'
  import { useFormValidate, rules } from '@/composables/useFormValidate'
  import { useAsyncAction } from '@/composables/useAsyncAction'
  import { createTenant } from '@/api/tenants'
  import { invalidateSystemHasTenantsCache } from '@/api/setup'
  import { useTenantStore } from '@/stores/tenant'
  import { useAuthStore } from '@/stores/auth'

  const { t } = useI18n({ useScope: 'global' })
  const router = useRouter()
  const tenantStore = useTenantStore()
  const auth = useAuthStore()

  const form = reactive({
    tenantId: '',
    tenantName: '',
    description: '',
    username: '',
    password: '',
  })

  // 仅持久化非敏感初始化字段，严禁将管理员密码写入浏览器本地存储
  const setupDraftKey = computed(() => STORAGE_KEYS.initialSetupDraft)
  const setupDraft = useFormLocalDraft({
    storageKey: setupDraftKey,
    capture: () => ({
      tenantId: form.tenantId,
      tenantName: form.tenantName,
      description: form.description,
      username: form.username,
    }),
    apply: (data) => {
      form.tenantId = data.tenantId ?? ''
      form.tenantName = data.tenantName ?? ''
      form.description = data.description ?? ''
      form.username = data.username ?? ''
    },
    isEmpty: (data) =>
      !data.tenantId.trim() &&
      !data.tenantName.trim() &&
      !data.description.trim() &&
      !data.username.trim(),
    autoSaveSource: () => [form.tenantId, form.tenantName, form.description, form.username],
  })

  function onRestoreSetupDraft() {
    if (setupDraft.restoreDraft()) {
      ElMessage.success(t('dirtyForm.draftRestored'))
    }
  }

  onMounted(() => {
    setupDraft.checkDraft()
  })

  const { formRef, validate } = useFormValidate()

  const formRules = computed<FormRules>(() => ({
    tenantId: [
      rules.required(t('initialSetup.ruleTenantId')),
      rules.pattern(/^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]$/, t('initialSetup.ruleTenantIdPattern')),
    ],
    tenantName: [rules.required(t('initialSetup.ruleTenantName')), rules.maxLength(256)],
    username: [
      rules.required(t('initialSetup.ruleUsername')),
      rules.pattern(/^[a-zA-Z0-9][a-zA-Z0-9._-]+$/, t('initialSetup.ruleUsernamePattern')),
      rules.minLength(2),
    ],
    password: [rules.required(t('initialSetup.rulePassword')), rules.minLength(12)],
  }))

  const submitAction = useAsyncAction(
    async () => {
      const tenantId = form.tenantId.trim()
      await createTenant({
        tenantId,
        tenantName: form.tenantName.trim(),
        description: form.description.trim() || undefined,
        username: form.username.trim(),
        password: form.password,
      })
      setupDraft.clearDraft()
      invalidateSystemHasTenantsCache()
      tenantStore.setTenantId(tenantId)
      ElMessage.success(t('initialSetup.toastCreated'))
      await router.replace('/')
    },
    { cooldownMs: 300 },
  )

  async function onSubmit() {
    if (!(await validate())) return
    await submitAction.run()
  }

  async function onLogout() {
    await auth.logout()
    await router.replace('/login')
  }
</script>

<style scoped>
  .initial-setup {
    min-height: 100vh;
    min-height: 100dvh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: var(--space-lg, 24px);
    background: var(--color-bg-canvas);
  }

  .initial-setup__card {
    width: 100%;
    max-width: 640px;
    background: var(--color-bg-card);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content, 12px);
    padding: var(--space-xl, 32px);
    box-shadow: var(--shadow-surface);
  }

  .initial-setup__header {
    margin-bottom: var(--space-lg, 24px);
  }

  .initial-setup__title {
    font-size: 22px;
    font-weight: 600;
    color: var(--color-text-primary);
    margin: 0 0 8px;
  }

  .initial-setup__subtitle {
    font-size: 14px;
    color: var(--color-text-secondary);
    margin: 0;
  }

  .initial-setup__alert {
    margin-bottom: var(--space-lg, 24px);
    font-size: 13px;
  }

  .initial-setup__divider {
    font-size: 12px;
    font-weight: 600;
    color: var(--color-text-secondary);
    letter-spacing: 0.3px;
  }

  .initial-setup__hint {
    font-size: 12px;
    color: var(--color-text-tertiary);
    margin-top: 4px;
    line-height: 1.5;
  }
</style>
