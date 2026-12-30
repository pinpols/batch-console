<template>
  <FormDialog
    v-model:visible="visible"
    :title="t('workflowDefinitionList.scheduleTitle')"
    size="md"
    :saving="saving"
    :submit-disabled="!canEdit || loading || expressionMissing"
    @submit="save"
  >
    <el-form
      v-loading="loading"
      :disabled="!canEdit || saving"
      label-position="top"
      @submit.prevent
    >
      <!-- 存量数据可能是“Cron + 手动”这类调度器不会注册的组合，打开时改为兼容值并说明 -->
      <el-alert
        v-if="normalizedTriggerMode"
        class="schedule-normalized"
        type="warning"
        :closable="false"
        :title="
          t('workflowDefinitionList.scheduleTriggerModeNormalized', {
            from: t(`enum.triggerMode.${normalizedTriggerMode}`, normalizedTriggerMode),
          })
        "
      />
      <FormSection :columns="2">
        <el-form-item :label="t('workflowDefinitionList.scheduleType')" required>
          <el-select v-model="form.scheduleType" class="u-w-full" @change="onScheduleTypeChange">
            <el-option :label="t('workflowDefinitionList.scheduleManual')" value="MANUAL" />
            <el-option :label="t('workflowDefinitionList.scheduleCron')" value="CRON" />
            <el-option :label="t('workflowDefinitionList.scheduleFixedRate')" value="FIXED_RATE" />
            <el-option :label="t('workflowDefinitionList.scheduleEvent')" value="EVENT" />
          </el-select>
        </el-form-item>
        <el-form-item :label="t('workflowDefinitionList.scheduleTriggerMode')">
          <el-select v-model="form.triggerMode" class="u-w-full">
            <el-option
              v-for="mode in triggerModeOptions"
              :key="mode"
              :label="t(`enum.triggerMode.${mode}`, mode)"
              :value="mode"
            />
          </el-select>
        </el-form-item>
        <el-form-item
          v-if="needsExpression"
          :label="t('workflowDefinitionList.scheduleExpression')"
          required
        >
          <el-input
            v-model="form.scheduleExpr"
            class="mono"
            maxlength="256"
            :placeholder="exprPlaceholder"
          />
        </el-form-item>
        <el-form-item :label="t('workflowDefinitionList.scheduleTimezone')">
          <el-select
            v-model="form.timezone"
            class="u-w-full"
            filterable
            allow-create
            clearable
            placeholder="UTC"
          >
            <el-option
              v-for="tz in GOVERNANCE_TIMEZONE_OPTIONS"
              :key="tz"
              :label="tz"
              :value="tz"
            />
          </el-select>
        </el-form-item>
        <el-form-item :label="t('workflowDefinitionList.scheduleCalendar')">
          <div class="schedule-inline-create">
            <el-select
              v-model="form.calendarCode"
              class="schedule-inline-create__select"
              filterable
              allow-create
              clearable
              :loading="loading"
              :placeholder="t('jobConfigBasic.placeholderCalendar')"
            >
              <el-option
                v-for="cal in calendarOptions"
                :key="cal.value"
                :label="cal.label ?? cal.value"
                :value="cal.value"
              />
            </el-select>
            <el-button
              v-if="canEdit && tenantId && canWriteSystem"
              :icon="Plus"
              link
              type="primary"
              class="schedule-inline-create__btn"
              @click="calendarCreateVisible = true"
            >
              {{ t('jobConfigBasic.inlineCreateCalendar') }}
            </el-button>
          </div>
        </el-form-item>
        <el-form-item :label="t('workflowDefinitionList.scheduleDependency')">
          <el-select
            v-model="form.dependsOnJobCode"
            class="u-w-full"
            filterable
            allow-create
            clearable
            :loading="loading"
          >
            <el-option
              v-for="jobCode in dependencyOptions"
              :key="jobCode"
              :label="jobCode"
              :value="jobCode"
            />
          </el-select>
        </el-form-item>
      </FormSection>
      <el-alert
        :title="t('workflowDefinitionList.scheduleVersionHint', { version: form.expectedVersion })"
        type="info"
        :closable="false"
      />
    </el-form>
    <GovernanceCalendarCreateDialog
      v-if="canEdit && tenantId && canWriteSystem"
      v-model:visible="calendarCreateVisible"
      :tenant-id="tenantId"
      @created="onCalendarCreated"
    />
  </FormDialog>
</template>

<script setup lang="ts">
  import { computed, reactive, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { Plus } from '@lucide/vue'
  import { getMetaCalendars, type MetaOption } from '@/api/meta'
  import { workflowApi, type WorkflowScheduleUpdateRequest } from '@/api/workflow'
  import { GOVERNANCE_TIMEZONE_OPTIONS } from '@/composables/governanceResourceFormContract'
  import { useJobCodeOptions } from '@/composables/useJobCodeOptions'
  import { usePermission } from '@/composables/usePermission'
  import { userErrorMessage } from '@/utils/userErrorMessage'
  import { validateWorkflowScheduleLengths } from '@/utils/workflowScheduleValidation'
  import FormSection from '@/components/common/FormSection.vue'
  import FormDialog from '@/components/common/FormDialog.vue'
  import GovernanceCalendarCreateDialog from '@/components/governance/GovernanceCalendarCreateDialog.vue'

  /**
   * 工作流调度设置：从列表行内迁到设计器后的唯一编辑入口。
   * 打开时按工作流 ID 读取最新调度与版本号，保存走 PUT /schedule 的乐观锁；
   * 保存成功把新版本号交给调用方，设计器据此更新本地版本，避免随后保存结构时版本冲突。
   */
  const props = defineProps<{
    modelValue: boolean
    workflowId?: number | null
    tenantId: string
    canEdit: boolean
  }>()
  const emit = defineEmits<{ 'update:modelValue': [value: boolean]; saved: [version: number] }>()
  const { t } = useI18n({ useScope: 'global' })
  const { load: loadJobCodes } = useJobCodeOptions()
  const { canWriteSystem } = usePermission()

  const visible = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value),
  })
  const loading = ref(false)
  const saving = ref(false)
  const dependencyOptions = ref<string[]>([])
  const calendarOptions = ref<MetaOption[]>([])
  const calendarCreateVisible = ref(false)
  /** 读入时被纠正的原触发模式；为空表示读入值与调度类型兼容 */
  const normalizedTriggerMode = ref('')
  let generation = 0
  const form = reactive({
    expectedVersion: 1,
    scheduleType: 'MANUAL' as WorkflowScheduleUpdateRequest['scheduleType'],
    scheduleExpr: '',
    timezone: 'UTC',
    triggerMode: 'MANUAL' as WorkflowScheduleUpdateRequest['triggerMode'],
    calendarCode: '',
    dependsOnJobCode: '',
  })

  const needsExpression = computed(() => ['CRON', 'FIXED_RATE'].includes(form.scheduleType))
  const expressionMissing = computed(() => needsExpression.value && !form.scheduleExpr.trim())
  const exprPlaceholder = computed(() =>
    form.scheduleType === 'CRON'
      ? t('workflowDefinitionList.scheduleCronPlaceholder')
      : t('workflowDefinitionList.scheduleRatePlaceholder'),
  )
  const triggerModeOptions = computed(() => {
    if (needsExpression.value) return ['SCHEDULED', 'MIXED']
    if (form.scheduleType === 'EVENT') return ['EVENT', 'MIXED']
    return ['MANUAL', 'API', 'MIXED']
  })

  function onScheduleTypeChange(type: string) {
    if (type === 'CRON' || type === 'FIXED_RATE') form.triggerMode = 'SCHEDULED'
    else if (type === 'EVENT') form.triggerMode = 'EVENT'
    else form.triggerMode = 'MANUAL'
  }

  function onCalendarCreated(code: string) {
    const trimmed = code.trim()
    if (!trimmed) return
    if (!calendarOptions.value.some((item) => item.value === trimmed)) {
      calendarOptions.value = [...calendarOptions.value, { value: trimmed, label: trimmed }]
    }
    form.calendarCode = trimmed
  }

  async function loadCalendars(targetTenantId: string, request: number) {
    if (!targetTenantId) return
    try {
      const calendars = await getMetaCalendars(targetTenantId)
      if (request !== generation) return
      const configuredCalendar = form.calendarCode.trim()
      calendarOptions.value =
        configuredCalendar && !calendars.some((item) => item.value === configuredCalendar)
          ? [...calendars, { value: configuredCalendar, label: configuredCalendar }]
          : calendars
    } catch {
      // 日历元数据加载失败不阻塞主调度表单，仍允许手输或使用已有值
    }
  }

  async function load() {
    const id = props.workflowId
    if (!id) return
    const request = ++generation
    loading.value = true
    try {
      const [detail, jobCodes] = await Promise.all([
        workflowApi.detailById(id, props.tenantId),
        loadJobCodes(props.tenantId),
      ])
      if (request !== generation) return
      Object.assign(form, {
        expectedVersion: detail.version,
        scheduleType: detail.scheduleType ?? 'MANUAL',
        scheduleExpr: detail.scheduleExpr ?? '',
        timezone: detail.timezone ?? 'UTC',
        triggerMode: detail.triggerMode ?? 'MANUAL',
        calendarCode: detail.calendarCode ?? '',
        dependsOnJobCode: detail.dependsOnJobCode ?? '',
      })
      // 与调度类型不兼容的触发模式按调度类型取默认值，后端保存校验同样拒绝这类组合
      normalizedTriggerMode.value = ''
      const loadedTriggerMode = form.triggerMode ?? ''
      if (!triggerModeOptions.value.includes(loadedTriggerMode)) {
        normalizedTriggerMode.value = loadedTriggerMode
        onScheduleTypeChange(form.scheduleType ?? 'MANUAL')
      }
      // 依赖与日历已停用或从选项中移除时，仍保留历史配置值供用户查看。
      const configured = detail.dependsOnJobCode
      dependencyOptions.value = configured
        ? Array.from(new Set([...jobCodes, configured]))
        : jobCodes
      const configuredCalendar = detail.calendarCode?.trim()
      calendarOptions.value = configuredCalendar
        ? [{ value: configuredCalendar, label: configuredCalendar }]
        : []
      void loadCalendars(props.tenantId, request)
    } catch (err: unknown) {
      if (request !== generation) return
      ElMessage.error(userErrorMessage(err))
      visible.value = false
    } finally {
      if (request === generation) loading.value = false
    }
  }

  watch(
    () => props.modelValue,
    (open) => {
      if (open) void load()
      else generation++
    },
    { immediate: true },
  )

  async function save() {
    const id = props.workflowId
    if (!id || saving.value || !props.canEdit) return
    const lengthError = validateWorkflowScheduleLengths(form)
    if (lengthError) {
      const labelKeys = {
        scheduleExpr: 'workflowDefinitionList.scheduleExpression',
        timezone: 'workflowDefinitionList.scheduleTimezone',
        calendarCode: 'workflowDefinitionList.scheduleCalendar',
        dependsOnJobCode: 'workflowDefinitionList.scheduleDependency',
      } as const
      ElMessage.warning(
        t('workflowDefinitionList.scheduleFieldTooLong', {
          field: t(labelKeys[lengthError.field]),
          max: lengthError.max,
        }),
      )
      return
    }
    saving.value = true
    try {
      const updated = await workflowApi.updateSchedule(id, {
        tenantId: props.tenantId,
        expectedVersion: form.expectedVersion,
        scheduleType: form.scheduleType,
        scheduleExpr: form.scheduleType === 'MANUAL' ? null : form.scheduleExpr,
        timezone: form.timezone || null,
        triggerMode: form.triggerMode,
        calendarCode: form.calendarCode || null,
        dependsOnJobCode: form.dependsOnJobCode || null,
      })
      visible.value = false
      ElMessage.success(t('workflowDefinitionList.scheduleSaved'))
      emit('saved', updated.version)
    } catch (err: unknown) {
      ElMessage.error(userErrorMessage(err))
    } finally {
      saving.value = false
    }
  }
</script>

<style scoped>
  .schedule-inline-create {
    display: flex;
    align-items: center;
    gap: var(--space-xs);
    width: 100%;
  }

  .schedule-inline-create__select {
    flex: 1;
    min-width: 0;
  }

  .schedule-inline-create__btn {
    flex-shrink: 0;
    white-space: nowrap;
  }
</style>
