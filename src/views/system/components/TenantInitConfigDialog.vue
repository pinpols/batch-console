<template>
  <FormDrawer
    :visible="modelValue"
    :title="t('tenantInitConfigDialog.title')"
    size="md"
    :saving="saving"
    @update:visible="(v: boolean) => emit('update:modelValue', v)"
  >
    <el-alert type="warning" :closable="false" show-icon class="mb-12">
      <template #title>
        <strong>{{ t('tenantInitConfigDialog.advancedAlertStrong') }}</strong>
        {{ t('tenantInitConfigDialog.advancedAlert') }}
      </template>
    </el-alert>
    <p class="init-intro">{{ t('tenantInitConfigDialog.descAlert') }}</p>
    <el-form
      ref="initFormRef"
      :model="form"
      :rules="initFormRules"
      label-position="top"
      class="init-form"
    >
      <section class="init-section" :aria-label="t('tenantInitConfigDialog.sectionScope')">
        <h3>{{ t('tenantInitConfigDialog.sectionScope') }}</h3>
        <el-form-item :label="t('tenantInitConfigDialog.fieldTarget')">
          <el-tag>{{ form.targetTenantId }}</el-tag>
        </el-form-item>
        <el-form-item :label="t('tenantConfigShared.configTypeLabel')" prop="configTypes">
          <el-checkbox-group v-model="form.configTypes" class="config-type-grid">
            <el-checkbox v-for="ct in ALL_CONFIG_TYPES" :key="ct" :value="ct">
              {{ t(`tenantConfigShared.configTypes.${ct}`) }}
            </el-checkbox>
          </el-checkbox-group>
          <div class="field-hint">{{ t('tenantConfigShared.configTypeHintAll') }}</div>
        </el-form-item>
      </section>
      <section class="init-section" :aria-label="t('tenantInitConfigDialog.sectionContent')">
        <h3>{{ t('tenantInitConfigDialog.sectionContent') }}</h3>
        <el-form-item :label="t('tenantConfigShared.writeModeLabel')" prop="mode">
          <el-radio-group v-model="form.mode">
            <el-radio value="SKIP_EXISTING">{{
              t('tenantConfigShared.modeSkipExisting')
            }}</el-radio>
            <el-radio value="UPSERT">{{ t('tenantConfigShared.modeUpsert') }}</el-radio>
          </el-radio-group>
          <div class="field-hint">
            {{
              form.mode === 'SKIP_EXISTING'
                ? t('tenantInitConfigDialog.modeHintSkip')
                : t('tenantInitConfigDialog.modeHintUpsert')
            }}
          </div>
        </el-form-item>
        <el-form-item
          :label="t('tenantInitConfigDialog.fieldSpecJson')"
          prop="specJson"
          :show-message="!form.specJson.trim()"
        >
          <JsonTextareaInput
            v-model="form.specJson"
            :rows="10"
            expect="object"
            :placeholder="t('tenantInitConfigDialog.specPlaceholder')"
          />
        </el-form-item>
      </section>
    </el-form>
    <template #footer>
      <StepActionFooter
        :cancel-text="t('tenantConfigShared.cancel')"
        :preview-text="t('tenantConfigShared.dryRunPreview')"
        :submit-text="t('tenantInitConfigDialog.btnRunFormal')"
        submit-tone="danger"
        :preview-loading="saving && lastDryRun"
        :preview-disabled="saving || !canWriteSystem"
        :submit-loading="saving && !lastDryRun"
        :submit-disabled="saving || !canWriteSystem"
        :hint="dryRunVerified ? '' : t('tenantConfigShared.hintDryRunFirst')"
        @cancel="emit('update:modelValue', false)"
        @preview="submit(true)"
        @submit="submit(false)"
      />
    </template>
  </FormDrawer>
</template>

<script setup lang="ts">
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import StepActionFooter from '@/components/common/StepActionFooter.vue'
  import { computed, onScopeDispose, reactive, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'

  const { t } = useI18n({ useScope: 'global' })
  import type { FormRules } from 'element-plus'
  import { parseJsonSafe } from '@/utils/safeJson'
  import { batchInitTenantConfig, type ConfigType } from '@/api/ops'
  import JsonTextareaInput from '@/components/common/JsonTextareaInput.vue'
  import { ALL_CONFIG_TYPES } from './tenantConfigTypes'
  import { useFormValidate, rules } from '@/composables/useFormValidate'
  import { assessBatchInitOutcome } from '@/utils/batchInitOutcome'
  import { usePermission } from '@/composables/usePermission'
  import { useAuthStore } from '@/stores/auth'

  const props = defineProps<{
    modelValue: boolean
    targetTenantId: string
  }>()

  const emit = defineEmits<{
    (e: 'update:modelValue', v: boolean): void
    (e: 'result', data: unknown): void
  }>()

  const saving = ref(false)
  const { canWriteSystem } = usePermission()
  const auth = useAuthStore()
  const actor = computed(() => String(auth.userInfo?.userId ?? auth.userInfo?.username ?? ''))
  let revision = 0
  let disposed = false
  // 用于两个按钮区分 loading 状态:点试运行时只有"试运行"按钮转,反之亦然
  const lastDryRun = ref(true)
  /** 当前表单是否已成功试运行；表单变化或重新打开后失效，用于底部“建议先试运行”提示 */
  const dryRunVerified = ref(false)
  const form = reactive({
    targetTenantId: '',
    configTypes: [] as ConfigType[],
    mode: 'SKIP_EXISTING' as 'SKIP_EXISTING' | 'UPSERT',
    specJson: '{}',
  })

  const { formRef: initFormRef, validate: validateInitForm } = useFormValidate()
  // JSON 语法校验放进 rule:用户改一行 textarea 就能即时看到红字提示,
  // 而不是填了一大坨 spec 点了"运行"才被 toast 拦回来。
  const initFormRules: FormRules = {
    specJson: [
      rules.required(t('tenantInitConfigDialog.ruleSpec')),
      {
        validator: (_r, value: string, cb: (err?: Error) => void) => {
          if (!value) return cb()
          if (!value.trim()) {
            const message = t('tenantInitConfigDialog.ruleSpec')
            return cb(new Error(message))
          }
          try {
            const parsed: unknown = parseJsonSafe(value)
            if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
              cb(new Error(t('jsonTextareaInput.expectObject')))
              return
            }
            cb()
          } catch {
            const errorMessage = t('tenantInitConfigDialog.errInvalidJson')
            const validationError = new Error(errorMessage)
            cb(validationError)
          }
        },
        trigger: 'change',
      },
    ],
  }

  watch(
    [() => props.modelValue, () => props.targetTenantId],
    ([open]) => {
      revision += 1
      if (!open) return
      form.targetTenantId = props.targetTenantId
      form.configTypes = []
      form.mode = 'SKIP_EXISTING'
      form.specJson = '{}'
      lastDryRun.value = true
      dryRunVerified.value = false
    },
    { immediate: true, flush: 'sync' },
  )
  watch(
    form,
    () => {
      revision += 1
      dryRunVerified.value = false
    },
    { flush: 'sync' },
  )
  watch(
    [actor, canWriteSystem],
    () => {
      revision += 1
    },
    { flush: 'sync' },
  )
  onScopeDispose(() => {
    disposed = true
    revision += 1
  })

  async function submit(dryRun: boolean) {
    if (
      saving.value ||
      !props.modelValue ||
      !canWriteSystem.value ||
      !actor.value ||
      !form.targetTenantId
    )
      return
    const operationRevision = revision
    const isCurrent = () =>
      !disposed && props.modelValue && operationRevision === revision && canWriteSystem.value
    // 校验也属于本次操作，提前占用防止重复点击在等待期间排出多笔写请求。
    saving.value = true
    lastDryRun.value = dryRun
    try {
      if (!(await validateInitForm()) || !isCurrent()) return
      const spec = parseJsonSafe(form.specJson) as Record<string, unknown>
      const res = await batchInitTenantConfig({
        targetTenantIds: [form.targetTenantId],
        spec,
        configTypes: form.configTypes.length ? form.configTypes : undefined,
        mode: form.mode,
        dryRun,
      })
      if (!isCurrent()) return
      emit('result', res)
      if (dryRun) dryRunVerified.value = true
      if (!dryRun) {
        const outcome = res ? assessBatchInitOutcome(res) : null
        if (!outcome?.fullySuccessful) {
          ElMessage.warning(t('tenantInitConfigDialog.toastFailed'))
          return
        }
        ElMessage.success(t('tenantInitConfigDialog.toastDone'))
        emit('update:modelValue', false)
      }
    } finally {
      saving.value = false
    }
  }
</script>

<style scoped>
  .init-intro {
    margin: 0 0 var(--space-lg);
    color: var(--el-text-color-secondary);
    line-height: 1.6;
  }

  .init-form {
    display: grid;
    gap: var(--space-md);
  }

  .init-section {
    padding: var(--space-lg);
    border: 1px solid var(--el-border-color-lighter);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
  }

  .init-section h3 {
    margin: 0 0 var(--space-md);
    color: var(--el-text-color-primary);
    font-size: var(--el-font-size-base);
    font-weight: 600;
  }

  .init-section :deep(.el-form-item:last-child) {
    margin-bottom: 0;
  }

  .config-type-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr));
    width: 100%;
    gap: var(--space-xs) var(--space-md);
  }

  .config-type-grid :deep(.el-checkbox) {
    height: auto;
    min-height: 32px;
    margin-right: 0;
  }

  .config-type-grid :deep(.el-checkbox__label) {
    white-space: normal;
    line-height: 1.4;
  }

  .mb-12 {
    margin-bottom: 12px;
  }
</style>
