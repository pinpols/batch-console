<template>
  <FormDrawer
    v-model:visible="visible"
    :title="
      calendarEditingId == null
        ? t('queueConfig.calendarCreateTitle')
        : t('queueConfig.calendarEditTitle')
    "
    destroy-on-close
    :saving="saving"
    @submit="emit('save')"
  >
    <el-form :model="calendarForm" :rules="rules" label-position="top" @submit.prevent>
      <FormSection :title="t('queueConfig.sectionBasic')" :columns="2">
        <el-form-item :label="t('queueConfig.fieldCalendarCode')" prop="calendarCode" required>
          <el-input
            v-model="calendarForm.calendarCode"
            :disabled="calendarEditingId != null"
            maxlength="128"
          />
        </el-form-item>
        <el-form-item :label="t('queueConfig.fieldCalendarName')" prop="calendarName" required>
          <el-input v-model="calendarForm.calendarName" maxlength="256" />
        </el-form-item>
        <el-form-item :label="t('queueConfig.fieldTimezone')" prop="timezone" required>
          <el-select v-model="calendarForm.timezone" class="query-w-full" filterable allow-create>
            <el-option
              v-for="tz in GOVERNANCE_TIMEZONE_OPTIONS"
              :key="tz"
              :label="tz"
              :value="tz"
            />
          </el-select>
        </el-form-item>
        <el-form-item :label="t('queueConfig.fieldEnabled')">
          <el-switch v-model="calendarForm.enabled" />
        </el-form-item>
      </FormSection>
      <FormSection
        :title="t('queueConfig.sectionCalendarRules')"
        :description="t('queueConfig.sectionCalendarRulesDesc')"
        :columns="2"
      >
        <el-form-item class="form-block__full" :label="t('queueConfig.fieldHolidayRollRule')">
          <MetaSelect
            v-model="calendarForm.holidayRollRule"
            enum-key="holidayStrategy"
            class="query-w-full"
            clearable
          />
        </el-form-item>
        <el-form-item :label="t('queueConfig.fieldCatchUpPolicy')">
          <MetaSelect
            v-model="calendarForm.catchUpPolicy"
            enum-key="catchUpPolicy"
            class="query-w-full"
            clearable
          />
        </el-form-item>
        <el-form-item :label="t('queueConfig.fieldCatchUpMaxDays')">
          <el-input-number
            v-model="calendarForm.catchUpMaxDays"
            :min="0"
            :max="INT32_MAX"
            controls-position="right"
          />
        </el-form-item>
      </FormSection>
    </el-form>
  </FormDrawer>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import FormSection from '@/components/common/FormSection.vue'
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import { useI18n } from 'vue-i18n'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import {
    GOVERNANCE_TIMEZONE_OPTIONS,
    buildGovernanceCalendarRules,
  } from '@/composables/governanceResourceFormContract'

  const props = defineProps<{
    calendarForm: {
      calendarCode: string
      calendarName: string
      timezone: string
      holidayRollRule: string
      catchUpPolicy: string
      catchUpMaxDays: number | undefined
      enabled: boolean
    }
    calendarEditingId: number | null
    saving: boolean
  }>()
  const visible = defineModel<boolean>({ required: true })
  const emit = defineEmits<{ save: [] }>()
  const { t } = useI18n({ useScope: 'global' })
  const rules = computed(() =>
    buildGovernanceCalendarRules(t, { editing: props.calendarEditingId != null }),
  )
  const INT32_MAX = 2147483647
</script>
