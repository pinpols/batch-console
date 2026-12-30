<template>
  <FormDialog
    v-model:visible="visible"
    :title="t('jobConfigBasic.miniCalendarTitle')"
    size="md"
    :saving="saving"
    :submit-text="t('common.confirm')"
    :before-close="beforeCloseCheck"
    @submit="submit"
  >
    <el-form
      id="calendar-mini-create-form"
      ref="formRef"
      :model="form"
      :rules="rules"
      :disabled="saving"
      label-position="top"
      class="governance-inline-create-form"
      @submit.prevent="submit"
    >
      <GovernanceCalendarFormFields
        :model="form"
        show-independent-scope-hint
        advanced-collapsible
        :advanced-default-open="false"
      />
    </el-form>
  </FormDialog>
</template>

<script setup lang="ts">
  /**
   * 业务日历现场创建弹窗 — 复用资源管理共用字段组件 GovernanceCalendarFormFields
   * 与统一校验/提交契约，创建成功后失效元数据缓存并回传新建编码供调用方立即选中。
   */
  import { nextTick, reactive, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useQueryClient, type QueryClient } from '@tanstack/vue-query'
  import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
  import FormDialog from '@/components/common/FormDialog.vue'
  import GovernanceCalendarFormFields, {
    type GovernanceCalendarFormModel,
  } from './GovernanceCalendarFormFields.vue'
  import { type GovernanceCalendarSavePayload } from '@/api/governance'
  import { createGovernanceCalendar } from '@/composables/governanceResourceMutations'
  import { buildGovernanceCalendarRules } from '@/composables/governanceResourceFormContract'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { useDirtyForm } from '@/composables/useDirtyForm'
  import { useFormFocus } from '@/composables/useFormFocus'
  import { optionalText } from '@/utils/text'
  import { userErrorMessage } from '@/utils/userErrorMessage'

  const props = defineProps<{
    tenantId: string
  }>()
  const emit = defineEmits<{
    created: [calendarCode: string]
  }>()

  const visible = defineModel<boolean>('visible', { default: false })
  const { t } = useI18n({ useScope: 'global' })

  const formRef = ref<FormInstance>()
  const submitScope = useTenantRequestScope()
  const saving = ref(false)
  const form = reactive<GovernanceCalendarFormModel>({
    calendarCode: '',
    calendarName: '',
    timezone: 'Asia/Shanghai',
    holidayRollRule: '',
    catchUpPolicy: '',
    catchUpMaxDays: undefined,
    enabled: false,
  })

  const rules: FormRules = buildGovernanceCalendarRules(t)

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
    form.calendarCode = ''
    form.calendarName = ''
    form.timezone = 'Asia/Shanghai'
    form.holidayRollRule = ''
    form.catchUpPolicy = ''
    form.catchUpMaxDays = undefined
    form.enabled = false
    formRef.value?.clearValidate?.()
  }

  async function submit() {
    if (saving.value || activeSubmitToken !== null) return
    const submitToken = Symbol('calendar-inline-create')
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
      const payload: GovernanceCalendarSavePayload = {
        tenantId: targetTenant,
        calendarCode: form.calendarCode.trim(),
        calendarName: form.calendarName.trim(),
        timezone: form.timezone.trim(),
        holidayRollRule: optionalText(form.holidayRollRule ?? ''),
        catchUpPolicy: optionalText(form.catchUpPolicy ?? ''),
        catchUpMaxDays: form.catchUpMaxDays,
        enabled: form.enabled,
      }
      const finalCode = await createGovernanceCalendar(payload, queryClient)
      if (!submitScope.isCurrent(scope) || !visible.value) return
      ElMessage.success(t('jobConfigBasic.miniCalendarCreated', { code: finalCode }))
      emit('created', finalCode)
      dirty.markPristine()
      visible.value = false
      resetFields()
    } catch (err) {
      if (!submitScope.isCurrent(scope) || !visible.value) return
      const message = userErrorMessage(err)
      ElMessage.error(t('jobConfigBasic.miniCalendarCreateFailed', { message }))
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
