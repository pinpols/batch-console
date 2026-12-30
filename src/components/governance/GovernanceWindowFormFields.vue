<template>
  <div class="governance-form-fields">
    <el-alert
      v-if="showIndependentScopeHint"
      class="governance-form-fields__hint"
      type="info"
      :closable="false"
      show-icon
      :title="t('jobConfigBasic.inlineResourceIndependentSaveHint')"
    />
    <FormSection :title="t('queueConfig.sectionBasic')" :columns="2">
      <el-form-item :label="t('queueConfig.fieldWindowCode')" prop="windowCode" required>
        <el-input
          v-model="model.windowCode"
          :disabled="editing"
          :placeholder="t('jobConfigBasic.miniWindowCodePlaceholder')"
          maxlength="128"
          show-word-limit
        />
      </el-form-item>
      <el-form-item :label="t('queueConfig.fieldWindowName')" prop="windowName">
        <el-input
          v-model="model.windowName"
          :placeholder="t('jobConfigBasic.miniWindowNamePlaceholder')"
          maxlength="256"
          show-word-limit
        />
      </el-form-item>
      <el-form-item class="form-block__full" :label="t('queueConfig.fieldEnabled')" prop="enabled">
        <el-switch v-model="model.enabled" />
      </el-form-item>
    </FormSection>
    <FormSection
      :title="t('queueConfig.sectionWindowTime')"
      :description="t('queueConfig.sectionWindowTimeDesc')"
      :columns="2"
    >
      <el-form-item
        class="form-block__full"
        :label="t('queueConfig.fieldTimezone')"
        prop="timezone"
        required
      >
        <el-select v-model="model.timezone" class="query-w-full" filterable allow-create>
          <el-option v-for="tz in GOVERNANCE_TIMEZONE_OPTIONS" :key="tz" :label="tz" :value="tz" />
        </el-select>
      </el-form-item>
      <el-form-item :label="t('queueConfig.fieldStartTime')" prop="startTime" required>
        <el-time-picker
          v-model="startTimeProxy"
          class="query-w-full"
          format="HH:mm:ss"
          value-format="HH:mm:ss"
          :placeholder="t('jobConfigBasic.miniWindowStartPlaceholder')"
        />
      </el-form-item>
      <el-form-item :label="t('queueConfig.fieldEndTime')" prop="endTime" required>
        <el-time-picker
          v-model="endTimeProxy"
          class="query-w-full"
          format="HH:mm:ss"
          value-format="HH:mm:ss"
          :placeholder="t('jobConfigBasic.miniWindowEndPlaceholder')"
        />
      </el-form-item>
      <el-form-item class="form-block__full" :label="t('queueConfig.fieldAllowCrossDay')">
        <el-switch v-model="model.allowCrossDay" />
      </el-form-item>
      <el-form-item class="form-block__full" :label="t('queueConfig.windowPreviewTitle')">
        <WindowSchedulePreview
          :start-time="startTimeProxy"
          :end-time="endTimeProxy"
          :timezone="model.timezone"
          :allow-cross-day="model.allowCrossDay"
        />
      </el-form-item>
    </FormSection>
    <FormSection
      v-if="showBehaviorSection"
      :title="t('queueConfig.sectionWindowBehavior')"
      :columns="2"
      collapsible
      :default-open="false"
      :summary="behaviorSummary"
    >
      <el-form-item :label="t('queueConfig.fieldEndStrategy')">
        <MetaSelect
          v-model="endStrategyProxy"
          enum-key="endStrategy"
          class="query-w-full"
          clearable
        />
      </el-form-item>
      <el-form-item :label="t('queueConfig.fieldOutOfWindowAction')">
        <MetaSelect
          v-model="outOfWindowActionProxy"
          enum-key="outOfWindowAction"
          class="query-w-full"
          clearable
        />
      </el-form-item>
      <el-form-item class="form-block__full" :label="t('queueConfig.fieldDescription')">
        <el-input v-model="descriptionProxy" type="textarea" maxlength="512" show-word-limit />
      </el-form-item>
    </FormSection>
  </div>
</template>

<script setup lang="ts">
  /**
   * 批次执行窗口表单字段组（资源管理编辑抽屉与调度/作业/工作流现场创建弹窗共享）。
   * 调用方负责 <el-form :model :rules> 与提交编排，校验契约统一使用 buildGovernanceBatchWindowRules。
   */
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import FormSection from '@/components/common/FormSection.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import WindowSchedulePreview from './WindowSchedulePreview.vue'
  import { GOVERNANCE_TIMEZONE_OPTIONS } from '@/composables/governanceResourceFormContract'

  export interface GovernanceWindowFormModel {
    windowCode: string
    windowName: string
    timezone: string
    startTime: string
    endTime: string
    endStrategy?: string
    outOfWindowAction?: string
    allowCrossDay: boolean
    enabled: boolean
    description?: string
  }

  const props = withDefaults(
    defineProps<{
      model: GovernanceWindowFormModel
      editing?: boolean
      showBehaviorSection?: boolean
      showIndependentScopeHint?: boolean
    }>(),
    {
      editing: false,
      showBehaviorSection: true,
      showIndependentScopeHint: false,
    },
  )

  const { t } = useI18n({ useScope: 'global' })
  const model = props.model

  const startTimeProxy = computed({
    get: () => model.startTime ?? '',
    set: (value: string | null) => {
      model.startTime = value ?? ''
    },
  })

  const endTimeProxy = computed({
    get: () => model.endTime ?? '',
    set: (value: string | null) => {
      model.endTime = value ?? ''
    },
  })

  const endStrategyProxy = computed({
    get: () => model.endStrategy ?? '',
    set: (value: string) => {
      model.endStrategy = value
    },
  })

  const outOfWindowActionProxy = computed({
    get: () => model.outOfWindowAction ?? '',
    set: (value: string) => {
      model.outOfWindowAction = value
    },
  })

  const descriptionProxy = computed({
    get: () => model.description ?? '',
    set: (value: string) => {
      model.description = value
    },
  })

  const behaviorSummary = computed(() => {
    const parts = [model.endStrategy?.trim(), model.outOfWindowAction?.trim()].filter(Boolean)
    return parts.length > 0 ? parts.join(' · ') : t('jobConfigBasic.advancedDefaultHint')
  })
</script>

<style scoped>
  .governance-form-fields__hint {
    margin-bottom: var(--space-md);
  }
</style>
