<template>
  <FormDialog
    v-model:visible="visible"
    :title="t('jobConfigBasic.miniWindowTitle')"
    size="md"
    :saving="saving"
    :submit-text="t('common.confirm')"
    :before-close="beforeCloseCheck"
    @submit="submit"
  >
    <el-form
      id="window-mini-create-form"
      ref="formRef"
      :model="form"
      :rules="rules"
      :disabled="saving"
      label-position="top"
      class="governance-inline-create-form"
      @submit.prevent="submit"
    >
      <GovernanceWindowFormFields :model="form" show-independent-scope-hint />
    </el-form>
  </FormDialog>
</template>

<script setup lang="ts">
  /**
   * 批次执行窗口现场创建弹窗 — 复用资源管理共用字段组件 GovernanceWindowFormFields
   * 与统一校验/提交契约，创建成功后失效元数据缓存并回传新建编码供调用方立即选中。
   */
  import { computed, nextTick, reactive, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useQueryClient, type QueryClient } from '@tanstack/vue-query'
  import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
  import FormDialog from '@/components/common/FormDialog.vue'
  import GovernanceWindowFormFields, {
    type GovernanceWindowFormModel,
  } from './GovernanceWindowFormFields.vue'
  import { type GovernanceBatchWindowSavePayload } from '@/api/governance'
  import { createGovernanceBatchWindow } from '@/composables/governanceResourceMutations'
  import { buildGovernanceBatchWindowRules } from '@/composables/governanceResourceFormContract'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { useDirtyForm } from '@/composables/useDirtyForm'
  import { useFormFocus } from '@/composables/useFormFocus'
  import { optionalText } from '@/utils/text'
  import { userErrorMessage } from '@/utils/userErrorMessage'

  const props = defineProps<{
    tenantId: string
  }>()
  const emit = defineEmits<{
    created: [windowCode: string]
  }>()

  const visible = defineModel<boolean>('visible', { default: false })
  const { t } = useI18n({ useScope: 'global' })

  const formRef = ref<FormInstance>()
  const submitScope = useTenantRequestScope()
  const saving = ref(false)
  const form = reactive<GovernanceWindowFormModel>({
    windowCode: '',
    windowName: '',
    timezone: 'Asia/Shanghai',
    startTime: '',
    endTime: '',
    endStrategy: '',
    outOfWindowAction: '',
    allowCrossDay: false,
    enabled: false,
    description: '',
  })

  const rules = computed<FormRules>(() => buildGovernanceBatchWindowRules(t))

  const dirty = useDirtyForm(() => form, { enabled: () => visible.value })
  useFormFocus(formRef, () => visible.value)
  watch(visible, (open) => {
    if (open) {
      dirty.markPristine()
      formRef.value?.clearValidate?.()
      void nextTick(() => formRef.value?.clearValidate?.())
    }
  })

  async function beforeCloseCheck() {
    return await dirty.confirmDiscard()
  }

  let queryClient: QueryClient | null = null
  try {
    queryClient = useQueryClient()
  } catch {
    queryClient = null
  }

  let activeSubmitToken: symbol | null = null

  function resetFields() {
    form.windowCode = ''
    form.windowName = ''
    form.timezone = 'Asia/Shanghai'
    form.startTime = ''
    form.endTime = ''
    form.endStrategy = ''
    form.outOfWindowAction = ''
    form.allowCrossDay = false
    form.enabled = false
    form.description = ''
    formRef.value?.clearValidate?.()
  }

  async function submit() {
    if (saving.value || activeSubmitToken !== null) return
    const submitToken = Symbol('window-inline-create')
    activeSubmitToken = submitToken
    saving.value = true
    const scope = submitScope.begin()
    const targetTenant = props.tenantId
    try {
      const valid = await formRef.value?.validate().catch(() => false)
      if (
        !valid ||
        !submitScope.isCurrent(scope) ||
        !visible.value ||
        props.tenantId !== targetTenant
      ) {
        return
      }
      const payload: GovernanceBatchWindowSavePayload = {
        tenantId: targetTenant,
        windowCode: form.windowCode.trim(),
        windowName: optionalText(form.windowName),
        timezone: form.timezone.trim(),
        startTime: form.startTime,
        endTime: form.endTime,
        endStrategy: optionalText(form.endStrategy ?? ''),
        outOfWindowAction: optionalText(form.outOfWindowAction ?? ''),
        allowCrossDay: form.allowCrossDay,
        enabled: form.enabled,
        description: optionalText(form.description ?? ''),
      }
      const finalCode = await createGovernanceBatchWindow(payload, queryClient)
      if (!submitScope.isCurrent(scope) || !visible.value) return
      ElMessage.success(t('jobConfigBasic.miniWindowCreated', { code: finalCode }))
      emit('created', finalCode)
      dirty.markPristine()
      visible.value = false
      resetFields()
    } catch (err) {
      if (!submitScope.isCurrent(scope) || !visible.value) return
      const message = userErrorMessage(err)
      ElMessage.error(t('jobConfigBasic.miniWindowCreateFailed', { message }))
    } finally {
      if (activeSubmitToken === submitToken) {
        activeSubmitToken = null
        saving.value = false
      }
    }
  }
</script>

<style scoped>
  .governance-inline-create-form :deep(.el-form-item__error) {
    position: static;
    width: 100%;
  }
</style>
