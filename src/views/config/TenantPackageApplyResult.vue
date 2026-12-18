<template>
  <!-- 闸门:有 invalid 行直接拦 apply,避免半坏数据落库 -->
  <el-alert
    v-if="hasBlockingIssues && !applyResult"
    type="error"
    :closable="false"
    show-icon
    class="apply-zone__block"
  >
    <template #title>
      {{ t('tenantPackageImportWizard.applyBlockedTitle') }}
    </template>
    <template #default>
      {{ t('tenantPackageImportWizard.applyBlockedBody', { n: invalidCount }) }}
    </template>
  </el-alert>

  <!-- I11: Apply 失败 → 错误 alert + 一键 Retry -->
  <el-alert
    v-if="applyError"
    type="error"
    :closable="false"
    show-icon
    class="apply-zone__block"
  >
    <template #title>{{ t('tenantPackageImportWizard.applyFailedTitle') }}</template>
    <template #default>
      <div class="apply-fail-body">
        <pre class="apply-fail-err">{{ applyError }}</pre>
        <el-button
          size="small"
          type="primary"
          :icon="RefreshCw"
          :disabled="writesFrozen || !canApplyPackage"
          @click="emit('apply')"
        >
          {{ t('tenantPackageImportWizard.btnRetryApply') }}
        </el-button>
      </div>
    </template>
  </el-alert>

  <!-- I10: Apply 成功 → 完整 entity-level breakdown -->
  <el-alert
    v-if="applyResult"
    type="success"
    :closable="false"
    show-icon
    class="apply-zone__block"
  >
    <template #title>{{ t('tenantPackageImportWizard.applySucceededTitle') }}</template>
    <template #default>
      <div v-if="showApplyNoChanges" class="apply-no-change">
        {{ t('tenantPackageImportWizard.applyNoChanges') }}
      </div>
      <div v-if="monitoringCountsUnavailable" class="apply-monitoring-summary">
        {{ t('tenantPackageImportWizard.monitoringCountsUnavailable') }}
      </div>
      <div v-if="jobMonitoringPoliciesApplied > 0" class="apply-monitoring-summary">
        {{
          t('tenantPackageImportWizard.jobMonitoringPoliciesApplied', {
            count: jobMonitoringPoliciesApplied,
          })
        }}
      </div>
      <div v-if="workflowMonitoringPoliciesApplied > 0" class="apply-monitoring-summary">
        {{
          t('tenantPackageImportWizard.workflowMonitoringPoliciesApplied', {
            count: workflowMonitoringPoliciesApplied,
          })
        }}
      </div>
      <el-table
        v-if="applyBreakdownRows.length > 0"
        class="apply-result-table"
        :data="applyBreakdownRows"
        size="small"
        border
        :empty-text="t('common.noData')"
      >
        <el-table-column
          prop="entity"
          :label="t('tenantPackageImportWizard.colEntity')"
          min-width="140"
        >
          <template #default="{ row }">
            <CopyableText v-if="row.entity" :text="String(row.entity)" />
            <span v-else>—</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="inserted"
          :label="t('tenantPackageImportWizard.colInserted')"
          width="90"
        >
          <template #default="{ row }">
            <span :class="{ 'count-success': row.inserted > 0 }">{{ row.inserted }}</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="updated"
          :label="t('tenantPackageImportWizard.colUpdated')"
          width="90"
        >
          <template #default="{ row }">
            <span :class="{ 'count-success': row.updated > 0 }">{{ row.updated }}</span>
          </template>
        </el-table-column>
      </el-table>
    </template>
  </el-alert>

  <div class="apply-zone__actions">
    <el-button
      v-if="!applyResult && canApplyPackage"
      type="danger"
      size="large"
      :disabled="
        writesFrozen || !uploadToken || !previewToken || hasBlockingIssues || applyLoading
      "
      :loading="applyLoading"
      @click="emit('apply')"
    >
      {{
        applyLoading
          ? t('tenantPackageImportWizard.applyingBtn')
          : t('excelMaintenanceWizard.btnApply')
      }}
    </el-button>
    <!-- I12: 成功 / 失败后,显式"重置向导"回 step 0,避免 state 漂移 -->
    <el-button v-if="applyResult || applyError" size="large" @click="emit('reset')">
      {{ t('tenantPackageImportWizard.btnResetWizard') }}
    </el-button>
  </div>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import { RefreshCw } from '@lucide/vue'
  import CopyableText from '@/components/common/CopyableText.vue'

  export interface TenantPackageApplyBreakdownRow {
    entity: string
    inserted: number
    updated: number
  }

  defineProps<{
    hasBlockingIssues: boolean
    invalidCount: string | number
    applyResult: unknown | null
    applyError: string | null
    writesFrozen: boolean
    canApplyPackage: boolean
    uploadToken: string | null
    previewToken: string | null
    applyLoading: boolean
    showApplyNoChanges: boolean
    monitoringCountsUnavailable: boolean
    jobMonitoringPoliciesApplied: number
    workflowMonitoringPoliciesApplied: number
    applyBreakdownRows: TenantPackageApplyBreakdownRow[]
  }>()

  const emit = defineEmits<{
    apply: []
    reset: []
  }>()

  const { t } = useI18n()
</script>

<style scoped>
  .apply-zone__block {
    width: 100%;
    margin: 12px 0;
  }

  .apply-fail-body {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .apply-fail-err {
    margin: 0;
    padding: 8px;
    background: var(--color-danger-soft);
    border-radius: var(--radius-sm);
    font-family: var(--font-mono);
    font-size: 12px;
    line-height: 1.55;
    color: var(--color-danger-text);
    white-space: pre-wrap;
    word-break: break-word;
    max-height: 200px;
    overflow: auto;
  }

  .apply-result-table {
    margin-top: 8px;
    max-width: 480px;
  }

  .count-success {
    color: var(--color-success-text);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
</style>
