<template>
  <FormDialog
    v-model:visible="visible"
    :title="t('jobConfigBasic.miniCalendarTitle')"
    size="sm"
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
      class="mini-create-form"
      @submit.prevent="submit"
    >
      <el-form-item :label="t('jobConfigBasic.miniCalendarCode')" prop="calendarCode">
        <el-input
          v-model="form.calendarCode"
          :placeholder="t('jobConfigBasic.miniCalendarCodePlaceholder')"
          maxlength="128"
          show-word-limit
        />
      </el-form-item>
      <el-form-item :label="t('jobConfigBasic.miniCalendarName')" prop="calendarName">
        <el-input
          v-model="form.calendarName"
          :placeholder="t('jobConfigBasic.miniCalendarNamePlaceholder')"
          maxlength="256"
          show-word-limit
        />
      </el-form-item>
      <el-form-item :label="t('jobConfigBasic.fieldTimezone')" prop="timezone">
        <el-select v-model="form.timezone" class="query-w-full" filterable allow-create>
          <el-option v-for="tz in TIMEZONE_OPTIONS" :key="tz" :label="tz" :value="tz" />
        </el-select>
      </el-form-item>
      <el-form-item :label="t('jobDefinitionList.enabledLabel')" prop="enabled">
        <el-switch v-model="form.enabled" />
      </el-form-item>
    </el-form>
  </FormDialog>
</template>

<script setup lang="ts">
  /**
   * Calendar 现场建 mini 弹窗 — 把原 el-drawer 换成 el-dialog,避免从父 drawer
   * 内打开时双层抽屉互压;dialog 浮在中央,层级清晰,且小表单只 4 个字段适合用 modal。
   *
   * 用法不变:
   *   <CalendarMiniCreateDrawer
   *     v-model:visible="miniVisible"
   *     :tenant-id="editingTenantId"
   *     @created="(code) => (model.calendarCode = code)"
   *   />
   */
  import { reactive, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useQueryClient, type QueryClient } from '@tanstack/vue-query'
  import { RESOURCE_CODE_PATTERN } from '@/utils/resourceCode'
  import FormDialog from '@/components/common/FormDialog.vue'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
  import { governanceApi, type GovernanceCalendarSavePayload } from '@/api/governance'
  import { useDirtyForm } from '@/composables/useDirtyForm'
  import { useFormFocus } from '@/composables/useFormFocus'
  import { userErrorMessage } from '@/utils/userErrorMessage'

  const props = defineProps<{
    tenantId: string
  }>()
  const emit = defineEmits<{
    created: [calendarCode: string]
  }>()

  const visible = defineModel<boolean>('visible', { default: false })
  const { t } = useI18n({ useScope: 'global' })

  const TIMEZONE_OPTIONS = [
    'Asia/Shanghai',
    'Asia/Hong_Kong',
    'Asia/Tokyo',
    'Asia/Singapore',
    'UTC',
    'Europe/London',
    'America/New_York',
    'America/Los_Angeles',
  ] as const

  const formRef = ref<FormInstance>()
  const submitScope = useTenantRequestScope()
  const saving = ref(false)
  const form = reactive<GovernanceCalendarSavePayload>({
    tenantId: props.tenantId,
    calendarCode: '',
    calendarName: '',
    timezone: 'Asia/Shanghai',
    enabled: false,
  })

  const rules: FormRules = {
    calendarCode: [
      {
        required: true,
        message: t('jobConfigBasic.miniCalendarCodeRequired'),
        trigger: ['blur', 'change'],
      },
      {
        pattern: RESOURCE_CODE_PATTERN,
        message: t('jobConfigBasic.miniCalendarCodePattern'),
        trigger: 'blur',
      },
    ],
    calendarName: [
      {
        required: true,
        message: t('jobConfigBasic.miniCalendarNameRequired'),
        trigger: ['blur', 'change'],
      },
      {
        validator: (_r, v: unknown, cb) => {
          const text = typeof v === 'string' ? v.trim() : ''
          if (!text) {
            const errorMessage = t('jobConfigBasic.miniCalendarNameRequired')
            const validationError = new Error(errorMessage)
            return cb(validationError)
          }
          if (text.length > 256) {
            const errorMessage = t('common.maxLength', { max: 256 })
            const validationError = new Error(errorMessage)
            return cb(validationError)
          }
          return cb()
        },
        trigger: 'blur',
      },
    ],
    timezone: [
      { required: true, message: t('jobConfigBasic.miniTimezoneRequired'), trigger: 'change' },
      {
        validator: (_rule, value: unknown, callback) => {
          if (typeof value === 'string' && value.length > 64) {
            callback(new Error(t('common.maxLength', { max: 64 })))
          } else {
            callback()
          }
        },
        trigger: 'change',
      },
    ],
  }

  // 脏数据保护
  const dirty = useDirtyForm(() => form, { enabled: () => visible.value })
  useFormFocus(formRef, () => visible.value)
  watch(visible, (v) => {
    if (v) dirty.markPristine()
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

  async function submit() {
    if (saving.value || activeSubmitToken !== null) return
    const submitToken = Symbol('calendar-mini-create')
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
      // 在发出请求前锁定提交快照，避免保存中修改输入框导致成功回填与后端实际入库编码错位
      const submittedCode = (form.calendarCode ?? '').trim()
      const payload: GovernanceCalendarSavePayload = {
        ...form,
        calendarCode: submittedCode,
        tenantId: targetTenant,
      }
      const created = await governanceApi.createCalendar(payload)
      const finalCode = created?.calendarCode || submittedCode
      // 按实际写入租户失效日历元数据缓存，确保当前表单与其它页面立即看到新建项
      if (queryClient && targetTenant) {
        void queryClient.invalidateQueries({
          queryKey: ['console-meta', 'calendars', targetTenant],
        })
      }
      if (!submitScope.isCurrent(scope) || !visible.value) return
      ElMessage.success(t('jobConfigBasic.miniCalendarCreated', { code: finalCode }))
      emit('created', finalCode)
      dirty.markPristine()
      visible.value = false
      form.calendarCode = ''
      form.calendarName = ''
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
  .mini-create-form :deep(.el-form-item) {
    margin-bottom: var(--space-md);
  }

  .mini-create-form :deep(.el-form-item__error) {
    position: static;
    width: 100%;
  }

  .mini-create-form :deep(.el-form-item:last-of-type) {
    margin-bottom: var(--space-2xs);
  }
</style>
