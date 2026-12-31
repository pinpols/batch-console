<template>
  <div class="tool-panel">
    <el-form label-position="top" class="tool-form">
      <el-form-item>
        <template #label>
          <div class="tool-label-row">
            <span>{{ t('operationsToolkit.cron.expression') }}</span>
            <el-button
              v-if="expression.trim()"
              link
              type="primary"
              :icon="Copy"
              @click="copyExpression"
            >
              {{ t('common.copy') }}
            </el-button>
          </div>
        </template>
        <CronExprInput
          v-model="expression"
          :presets="cronPresets"
          :placeholder="t('operationsToolkit.cron.placeholder')"
        />
      </el-form-item>
    </el-form>

    <div class="cron-field-ref" :aria-label="t('operationsToolkit.cron.fieldsTitle')">
      <span class="cron-field-ref__title">{{ t('operationsToolkit.cron.fieldsTitle') }}</span>
      <div class="cron-field-ref__chips">
        <span v-for="field in fieldSpecs" :key="field.key" class="cron-field-ref__chip">
          <strong>{{ field.label }}</strong>
          <span>{{ field.range }}</span>
        </span>
      </div>
    </div>

    <el-alert
      type="info"
      :closable="false"
      :title="t('operationsToolkit.cron.authorityNote')"
      show-icon
    />
  </div>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Copy } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import CronExprInput, { type CronPresetOption } from '@/components/common/CronExprInput.vue'
  import { copyText } from '@/utils/clipboard'
  import {
    patchOperationsToolkitState,
    readOperationsToolkitState,
  } from '@/utils/operationsToolkit'

  const { t } = useI18n({ useScope: 'global' })
  const cachedExpr = readOperationsToolkitState().cron?.expression
  const expression = ref(typeof cachedExpr === 'string' ? cachedExpr : '0 0 2 * * ?')

  watch(expression, (nextExpr) => {
    patchOperationsToolkitState({ cron: { expression: nextExpr } })
  })

  const cronPresets = computed<CronPresetOption[]>(() => [
    { label: t('operationsToolkit.cron.presets.every5Min'), expr: '0 */5 * * * ?' },
    { label: t('operationsToolkit.cron.presets.every15Min'), expr: '0 */15 * * * ?' },
    { label: t('operationsToolkit.cron.presets.hourly'), expr: '0 0 * * * ?' },
    { label: t('operationsToolkit.cron.presets.daily2am'), expr: '0 0 2 * * ?' },
    { label: t('operationsToolkit.cron.presets.workdayMorning'), expr: '0 30 8 ? * MON-FRI' },
    { label: t('operationsToolkit.cron.presets.businessHours'), expr: '0 0 9-18 ? * MON-FRI' },
    { label: t('operationsToolkit.cron.presets.weeklyMon'), expr: '0 0 2 ? * MON' },
    { label: t('operationsToolkit.cron.presets.monthlyFirst'), expr: '0 0 2 1 * ?' },
    { label: t('operationsToolkit.cron.presets.monthEnd'), expr: '0 30 23 L * ?' },
    { label: t('operationsToolkit.cron.presets.lastWorkday'), expr: '0 0 18 LW * ?' },
    { label: t('operationsToolkit.cron.presets.quarterlyFirst'), expr: '0 0 1 1 1,4,7,10 ?' },
  ])

  async function copyExpression() {
    const trimmed = expression.value.trim()
    if (!trimmed) return
    const ok = await copyText(trimmed)
    if (ok) ElMessage.success(t('common.copied'))
  }

  const fieldSpecs = computed(() => [
    { key: 'sec', label: t('operationsToolkit.cron.fieldSecond'), range: '0-59' },
    { key: 'min', label: t('operationsToolkit.cron.fieldMinute'), range: '0-59' },
    { key: 'hour', label: t('operationsToolkit.cron.fieldHour'), range: '0-23' },
    { key: 'dom', label: t('operationsToolkit.cron.fieldDayOfMonth'), range: '1-31 / ? / L' },
    { key: 'mon', label: t('operationsToolkit.cron.fieldMonth'), range: '1-12' },
    { key: 'dow', label: t('operationsToolkit.cron.fieldDayOfWeek'), range: 'SUN-SAT / ?' },
  ])
</script>

<style scoped src="./operations-toolkit.css"></style>
