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
      class="mini-create-form"
      @submit.prevent="submit"
    >
      <el-form-item :label="t('jobConfigBasic.miniWindowCode')" prop="windowCode">
        <el-input
          v-model="form.windowCode"
          :placeholder="t('jobConfigBasic.miniWindowCodePlaceholder')"
          maxlength="128"
          show-word-limit
        />
      </el-form-item>
      <el-form-item :label="t('jobConfigBasic.miniWindowName')" prop="windowName">
        <el-input
          v-model="form.windowName"
          :placeholder="t('jobConfigBasic.miniWindowNamePlaceholder')"
          maxlength="256"
          show-word-limit
        />
      </el-form-item>
      <el-form-item :label="t('jobConfigBasic.fieldTimezone')" prop="timezone">
        <el-select v-model="form.timezone" class="query-w-full" filterable allow-create>
          <el-option v-for="tz in TIMEZONE_OPTIONS" :key="tz" :label="tz" :value="tz" />
        </el-select>
      </el-form-item>

      <!-- 开始/结束时间合并到一行,节省纵向空间 -->
      <el-form-item :label="t('jobConfigBasic.miniWindowTimeRangeLabel')">
        <div class="time-range">
          <el-form-item prop="startTime" class="time-range__item">
            <el-time-picker
              v-model="startTimeProxy"
              format="HH:mm:ss"
              value-format="HH:mm:ss"
              :placeholder="t('jobConfigBasic.miniWindowStartPlaceholder')"
              class="query-w-full"
            />
          </el-form-item>
          <span class="time-range__dash" aria-hidden="true">→</span>
          <el-form-item prop="endTime" class="time-range__item">
            <el-time-picker
              v-model="endTimeProxy"
              format="HH:mm:ss"
              value-format="HH:mm:ss"
              :placeholder="t('jobConfigBasic.miniWindowEndPlaceholder')"
              class="query-w-full"
            />
          </el-form-item>
        </div>
      </el-form-item>

      <!-- 跨天 + 启用合并一行,密度提升 -->
      <el-form-item :label="t('jobConfigBasic.miniWindowOptionsLabel')">
        <div class="switch-row">
          <label class="switch-row__item">
            <el-switch v-model="form.allowCrossDay" />
            <span>{{ t('jobConfigBasic.miniWindowAllowCrossDay') }}</span>
          </label>
          <label class="switch-row__item">
            <el-switch v-model="form.enabled" />
            <span>{{ t('jobDefinitionList.enabledLabel') }}</span>
          </label>
        </div>
      </el-form-item>
    </el-form>
  </FormDialog>
</template>

<script setup lang="ts">
  /**
   * Batch Window 现场建 mini 弹窗 — 从 el-drawer 改为 el-dialog,
   * 避免双层 drawer 互压;布局更紧凑(时段合并一行 + 跨天/启用一行)。
   */
  import { computed, reactive, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useQueryClient, type QueryClient } from '@tanstack/vue-query'
  import { RESOURCE_CODE_PATTERN } from '@/utils/resourceCode'
  import FormDialog from '@/components/common/FormDialog.vue'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
  import { governanceApi, type GovernanceBatchWindowSavePayload } from '@/api/governance'
  import { useDirtyForm } from '@/composables/useDirtyForm'
  import { useFormFocus } from '@/composables/useFormFocus'
  import { userErrorMessage } from '@/utils/userErrorMessage'

  const props = defineProps<{
    tenantId: string
  }>()
  const emit = defineEmits<{
    created: [windowCode: string]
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
  const form = reactive<GovernanceBatchWindowSavePayload>({
    tenantId: props.tenantId,
    windowCode: '',
    windowName: '',
    timezone: 'Asia/Shanghai',
    startTime: '',
    endTime: '',
    allowCrossDay: false,
    enabled: false,
  })

  // el-time-picker 返回 Date 或 null,form 字段是 string —— 用 computed proxy 桥接
  const startTimeProxy = computed({
    get: () => form.startTime ?? '',
    set: (v) => (form.startTime = v ?? ''),
  })
  const endTimeProxy = computed({
    get: () => form.endTime ?? '',
    set: (v) => (form.endTime = v ?? ''),
  })

  const rules = computed<FormRules>(() => ({
    windowCode: [
      {
        required: true,
        message: t('jobConfigBasic.miniWindowCodeRequired'),
        trigger: ['blur', 'change'],
      },
      {
        pattern: RESOURCE_CODE_PATTERN,
        message: t('jobConfigBasic.miniCalendarCodePattern'),
        trigger: 'blur',
      },
    ],
    windowName: [
      {
        validator: (_r, v: unknown, cb) => {
          const text = typeof v === 'string' ? v.trim() : ''
          if (text && text.length > 256) {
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
            const errorMessage = t('common.maxLength', { max: 64 })
            const validationError = new Error(errorMessage)
            callback(validationError)
          } else {
            callback()
          }
        },
        trigger: 'change',
      },
    ],
    startTime: [
      { required: true, message: t('jobConfigBasic.miniWindowStartRequired'), trigger: 'change' },
    ],
    endTime: [
      { required: true, message: t('jobConfigBasic.miniWindowEndRequired'), trigger: 'change' },
    ],
  }))

  // 脏数据保护:关闭前若有未保存修改弹 confirm
  const dirty = useDirtyForm(() => form, { enabled: () => visible.value })
  useFormFocus(formRef, () => visible.value)

  // visible 由父传入,打开时重置基线(form 此时是默认值或上次提交后的残留)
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
    const submitToken = Symbol('window-mini-create')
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
      const submittedCode = (form.windowCode ?? '').trim()
      const payload: GovernanceBatchWindowSavePayload = {
        ...form,
        windowCode: submittedCode,
        tenantId: targetTenant,
      }
      const created = await governanceApi.createBatchWindow(payload)
      const finalCode = created?.windowCode || submittedCode
      // 按实际写入租户失效窗口元数据缓存，确保当前表单与其它页面立即看到新建项
      if (queryClient && targetTenant) {
        void queryClient.invalidateQueries({ queryKey: ['console-meta', 'windows', targetTenant] })
      }
      if (!submitScope.isCurrent(scope) || !visible.value) return
      ElMessage.success(t('jobConfigBasic.miniWindowCreated', { code: finalCode }))
      emit('created', finalCode)
      dirty.markPristine()
      visible.value = false
      form.windowCode = ''
      form.windowName = ''
      form.startTime = ''
      form.endTime = ''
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
  .mini-create-form :deep(.el-form-item) {
    margin-bottom: var(--space-md);
  }

  .mini-create-form :deep(.el-form-item:last-of-type) {
    margin-bottom: var(--space-2xs);
  }

  .mini-create-form :deep(.el-form-item__error) {
    position: static;
    width: 100%;
  }

  /* 嵌套 form-item:外层只承担 label,内层各自负责校验提示,不再额外缩进 */
  .time-range {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    width: 100%;
  }
  .time-range__item {
    flex: 1;
    margin-bottom: 0 !important;
  }
  .time-range__item :deep(.el-form-item__content) {
    margin-left: 0 !important;
  }
  .time-range__dash {
    margin-top: 6px;
    color: var(--color-text-tertiary);
    font-size: var(--font-size-md);
  }

  .switch-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-sm) var(--space-lg);
    flex-wrap: wrap;
    width: 100%;
    min-height: var(--control-height-md);
    padding: 0 var(--space-sm);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-input);
    background: var(--input-bg, var(--color-bg-card));
    transition: border-color var(--motion-duration-fast) var(--motion-ease-standard);
  }
  .switch-row:hover {
    border-color: var(--color-border-strong);
  }
  .switch-row__item {
    display: inline-flex;
    align-items: center;
    gap: var(--space-xs);
    font-size: var(--font-size-sm);
    font-weight: 500;
    color: var(--color-text-primary);
    cursor: pointer;
  }
</style>
