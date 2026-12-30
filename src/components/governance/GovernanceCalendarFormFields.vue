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
      <el-form-item :label="t('queueConfig.fieldCalendarCode')" prop="calendarCode" required>
        <el-input
          v-model="model.calendarCode"
          :disabled="editing"
          :placeholder="t('jobConfigBasic.miniCalendarCodePlaceholder')"
          maxlength="128"
          show-word-limit
        />
      </el-form-item>
      <el-form-item :label="t('queueConfig.fieldCalendarName')" prop="calendarName" required>
        <el-input
          v-model="model.calendarName"
          :placeholder="t('jobConfigBasic.miniCalendarNamePlaceholder')"
          maxlength="256"
          show-word-limit
        />
      </el-form-item>
      <el-form-item :label="t('queueConfig.fieldTimezone')" prop="timezone" required>
        <el-select v-model="model.timezone" class="query-w-full" filterable allow-create>
          <el-option v-for="tz in GOVERNANCE_TIMEZONE_OPTIONS" :key="tz" :label="tz" :value="tz" />
        </el-select>
      </el-form-item>
      <el-form-item :label="t('queueConfig.fieldEnabled')" prop="enabled">
        <el-switch v-model="model.enabled" />
      </el-form-item>
    </FormSection>
    <FormSection
      v-if="showAdvancedRules"
      :title="t('queueConfig.sectionCalendarRules')"
      :description="t('queueConfig.sectionCalendarRulesDesc')"
      :columns="2"
      :collapsible="advancedCollapsible"
      :default-open="advancedDefaultOpen"
      :summary="rulesSummary"
    >
      <el-form-item class="form-block__full" :label="t('queueConfig.fieldHolidayRollRule')">
        <MetaSelect
          v-model="holidayRollRuleProxy"
          enum-key="holidayStrategy"
          class="query-w-full"
          clearable
        />
      </el-form-item>
      <el-form-item :label="t('queueConfig.fieldCatchUpPolicy')">
        <MetaSelect
          v-model="catchUpPolicyProxy"
          enum-key="catchUpPolicy"
          class="query-w-full"
          clearable
        />
      </el-form-item>
      <el-form-item :label="t('queueConfig.fieldCatchUpMaxDays')">
        <el-input-number
          v-model="model.catchUpMaxDays"
          :min="0"
          :max="INT32_MAX"
          controls-position="right"
        />
      </el-form-item>
    </FormSection>
  </div>
</template>

<script setup lang="ts">
  /**
   * 业务日历表单字段组（资源管理编辑抽屉与调度/作业/工作流现场创建弹窗共享）。
   * 调用方负责 <el-form :model :rules> 与提交编排，校验契约统一使用 buildGovernanceCalendarRules。
   */
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import FormSection from '@/components/common/FormSection.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import { GOVERNANCE_TIMEZONE_OPTIONS } from '@/composables/governanceResourceFormContract'

  export interface GovernanceCalendarFormModel {
    calendarCode: string
    calendarName: string
    timezone: string
    holidayRollRule?: string
    catchUpPolicy?: string
    catchUpMaxDays?: number | undefined
    enabled: boolean
  }

  const props = withDefaults(
    defineProps<{
      model: GovernanceCalendarFormModel
      editing?: boolean
      showAdvancedRules?: boolean
      advancedCollapsible?: boolean
      advancedDefaultOpen?: boolean
      showIndependentScopeHint?: boolean
    }>(),
    {
      editing: false,
      showAdvancedRules: true,
      advancedCollapsible: false,
      advancedDefaultOpen: true,
      showIndependentScopeHint: false,
    },
  )

  const { t } = useI18n({ useScope: 'global' })
  const INT32_MAX = 2147483647
  const model = props.model

  const holidayRollRuleProxy = computed({
    get: () => model.holidayRollRule ?? '',
    set: (value: string) => {
      model.holidayRollRule = value
    },
  })

  const catchUpPolicyProxy = computed({
    get: () => model.catchUpPolicy ?? '',
    set: (value: string) => {
      model.catchUpPolicy = value
    },
  })

  const rulesSummary = computed(() => {
    const parts = [
      model.holidayRollRule?.trim(),
      model.catchUpPolicy?.trim(),
      model.catchUpMaxDays != null ? `${model.catchUpMaxDays}d` : '',
    ].filter(Boolean)
    return parts.length > 0 ? parts.join(' · ') : t('jobConfigBasic.advancedDefaultHint')
  })
</script>

<style scoped>
  .governance-form-fields__hint {
    margin-bottom: var(--space-md);
  }
</style>
