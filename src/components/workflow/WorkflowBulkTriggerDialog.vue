<template>
  <FormDialog
    v-model:visible="visible"
    :title="t('workflowDefinitionList.bulk.title')"
    size="lg"
    :saving="bulk.running.value"
  >
    <div class="bulk-trigger-body">
      <el-alert
        :title="t('workflowDefinitionList.bulk.hint')"
        type="info"
        show-icon
        :closable="false"
      />
      <div class="bulk-trigger-bar">
        <el-form inline class="bulk-trigger-form form-preserve-label-position" @submit.prevent>
          <el-form-item :label="t('workflowDefinitionList.triggerBizDate')" required>
            <el-date-picker
              v-model="bizDate"
              type="date"
              value-format="YYYY-MM-DD"
              class="bulk-trigger-date"
              :disabled="bulk.entries.value.length > 0 || bulk.running.value"
              :placeholder="t('workflowDefinitionList.triggerBizDatePlaceholder')"
            />
          </el-form-item>
        </el-form>
        <div class="bulk-trigger-stats">
          <span class="bulk-stat-pill">
            {{ t('bulk.selectedCount', { n: displayRows.length }) }}
          </span>
          <template v-if="hasSubmitted">
            <span v-if="statusCounts.submitted" class="bulk-stat-pill bulk-stat-pill--success">
              {{ t('workflowDefinitionList.bulk.states.SUBMITTED') }} {{ statusCounts.submitted }}
            </span>
            <span v-if="statusCounts.failed" class="bulk-stat-pill bulk-stat-pill--danger">
              {{ t('workflowDefinitionList.bulk.states.FAILED') }} {{ statusCounts.failed }}
            </span>
            <span v-if="statusCounts.unknown" class="bulk-stat-pill bulk-stat-pill--warning">
              {{ t('workflowDefinitionList.bulk.states.UNKNOWN') }} {{ statusCounts.unknown }}
            </span>
          </template>
        </div>
      </div>
      <el-alert
        v-if="bulk.validationError.value"
        type="error"
        show-icon
        :closable="false"
        :title="t(`workflowDefinitionList.bulk.validation.${bulk.validationError.value}`)"
      />
      <el-alert
        v-if="bulk.hasUnknown.value"
        type="warning"
        show-icon
        :closable="false"
        :title="t('workflowDefinitionList.bulk.unknownHint')"
      />
      <div class="bulk-trigger-table-wrap">
        <el-table :data="displayRows" row-key="workflowDefinitionId" size="small" :max-height="380">
          <el-table-column
            prop="workflowCode"
            :label="t('workflowDefinitionList.colCode')"
            min-width="150"
          >
            <template #default="{ row }"
              ><CopyableText v-if="row.workflowCode" :text="row.workflowCode" /><span v-else
                >—</span
              ></template
            >
          </el-table-column>
          <el-table-column
            prop="bizDate"
            :label="t('workflowDefinitionList.triggerBizDate')"
            width="112"
          >
            <template #default="{ row }">{{ row.bizDate || '—' }}</template>
          </el-table-column>
          <el-table-column :label="t('workflowDefinitionList.bulk.stateLabel')" min-width="124">
            <template #default="{ row }">
              <!-- Element Plus 注册列时用空行探测插槽，此时没有业务状态。 -->
              <el-tag v-if="row.state" size="small" :type="stateTagType(row.state)">
                {{ t(`workflowDefinitionList.bulk.states.${row.state}`) }}
              </el-tag>
              <span v-if="row.requestStatus" class="bulk-trigger-sub-status">
                / {{ row.requestStatus }}
              </span>
            </template>
          </el-table-column>
          <el-table-column
            v-if="hasSubmitted"
            prop="receipt"
            :label="t('workflowDefinitionList.bulk.receipt')"
            min-width="140"
          >
            <template #default="{ row }"
              ><span class="wrap-cell">{{ row.receipt || '—' }}</span></template
            >
          </el-table-column>
          <el-table-column
            v-if="hasSubmitted"
            prop="idempotencyKey"
            :label="t('workflowDefinitionList.bulk.key')"
            min-width="140"
          >
            <template #default="{ row }"
              ><span class="wrap-cell">{{ row.idempotencyKey || '—' }}</span></template
            >
          </el-table-column>
          <el-table-column
            v-if="hasSubmitted"
            prop="error"
            :label="t('workflowDefinitionList.bulk.error')"
            min-width="150"
          >
            <template #default="{ row }"
              ><span class="wrap-cell">{{ row.error || '—' }}</span></template
            >
          </el-table-column>
        </el-table>
      </div>
    </div>
    <template #footer>
      <el-button :disabled="bulk.running.value" @click="visible = false">{{
        t('common.close')
      }}</el-button>
      <el-button
        v-if="bulk.entries.value.length"
        :disabled="bulk.running.value || bulk.hasUnknown.value"
        @click="bulk.clear()"
        >{{ t('workflowDefinitionList.bulk.newBatch') }}</el-button
      >
      <el-button
        v-if="bulk.hasUnknown.value"
        :loading="bulk.running.value"
        :disabled="!canTrigger"
        @click="bulk.reconcile()"
        >{{ t('workflowDefinitionList.bulk.reconcile') }}</el-button
      >
      <el-button
        v-if="bulk.hasRetryable.value"
        :loading="bulk.running.value"
        :disabled="!canTrigger"
        @click="bulk.retryFailed()"
        >{{ t('workflowDefinitionList.bulk.retryFailed') }}</el-button
      >
      <el-button
        v-if="!bulk.entries.value.length || hasPending"
        type="primary"
        :loading="bulk.running.value"
        :disabled="!canTrigger || !bizDate || (!bulk.entries.value.length && !targets.length)"
        @click="submit"
        >{{ t('workflowDefinitionList.bulk.confirm', { n: displayRows.length }) }}</el-button
      >
    </template>
  </FormDialog>
</template>

<script setup lang="ts">
  import FormDialog from '@/components/common/FormDialog.vue'
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import CopyableText from '@/components/common/CopyableText.vue'
  import {
    useWorkflowBulkTrigger,
    type WorkflowBulkTarget,
  } from '@/composables/useWorkflowBulkTrigger'

  const props = defineProps<{
    tenantId: string
    canTrigger: boolean
    targets: WorkflowBulkTarget[]
  }>()
  const visible = defineModel<boolean>({ default: false })
  const { t } = useI18n({ useScope: 'global' })
  const bulk = useWorkflowBulkTrigger({
    tenantId: () => props.tenantId,
    canTrigger: () => props.canTrigger,
  })
  // 业务日必须显式选择；不从浏览器时区猜测业务日历结算日期。
  const bizDate = ref('')
  const hasSubmitted = computed(() => bulk.entries.value.length > 0)
  const hasPending = computed(() => bulk.entries.value.some((item) => item.state === 'PENDING'))
  const displayRows = computed(() =>
    bulk.entries.value.length
      ? bulk.entries.value
      : props.targets.map((item) => ({
          workflowDefinitionId: item.id,
          workflowCode: item.workflowCode,
          bizDate: bizDate.value,
          state: 'PENDING',
        })),
  )
  const statusCounts = computed(() => {
    let submitted = 0
    let failed = 0
    let unknown = 0
    for (const item of bulk.entries.value) {
      if (item.state === 'SUBMITTED') submitted++
      else if (item.state === 'FAILED') failed++
      else if (item.state === 'UNKNOWN') unknown++
    }
    return { submitted, failed, unknown }
  })

  function stateTagType(state: string): 'info' | 'primary' | 'success' | 'danger' | 'warning' {
    switch (state) {
      case 'SENDING':
        return 'primary'
      case 'SUBMITTED':
        return 'success'
      case 'FAILED':
        return 'danger'
      case 'UNKNOWN':
        return 'warning'
      default:
        return 'info'
    }
  }

  watch(
    () => props.tenantId,
    () => {
      visible.value = false
      bizDate.value = ''
    },
  )
  watch(visible, (opened) => {
    if (opened && bulk.entries.value.length) bizDate.value = bulk.entries.value[0].bizDate
  })
  watch(
    () => bulk.entries.value[0]?.bizDate,
    (date) => {
      if (date) bizDate.value = date
    },
  )

  async function submit() {
    if (!bulk.entries.value.length && !bulk.prepare(props.targets, bizDate.value)) return
    await bulk.submit()
  }
</script>

<style scoped>
  .bulk-trigger-body {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .bulk-trigger-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px 16px;
    padding: 10px 14px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-card);
    background: var(--color-bg-subtle);
  }

  .bulk-trigger-form {
    display: flex;
    align-items: center;
  }

  .bulk-trigger-form :deep(.el-form-item) {
    margin-bottom: 0;
    margin-right: 0;
    align-items: center;
  }

  .bulk-trigger-form :deep(.el-form-item__label) {
    margin-bottom: 0;
    padding-right: 10px;
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  .bulk-trigger-form :deep(.bulk-trigger-date.el-date-editor) {
    width: 196px !important;
    max-width: 100%;
  }

  .bulk-trigger-stats {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  .bulk-stat-pill {
    display: inline-flex;
    align-items: center;
    height: 26px;
    padding: 0 10px;
    border-radius: 999px;
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    color: var(--color-text-secondary);
    font-size: 12px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .bulk-stat-pill--success {
    border-color: var(--el-color-success-light-7);
    background: var(--el-color-success-light-9);
    color: var(--el-color-success-dark-2);
  }

  .bulk-stat-pill--danger {
    border-color: var(--el-color-danger-light-7);
    background: var(--el-color-danger-light-9);
    color: var(--el-color-danger-dark-2);
  }

  .bulk-stat-pill--warning {
    border-color: var(--el-color-warning-light-7);
    background: var(--el-color-warning-light-9);
    color: var(--el-color-warning-dark-2);
  }

  .bulk-trigger-table-wrap {
    min-width: 0;
  }

  .bulk-trigger-sub-status {
    margin-left: 4px;
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
  }

  .wrap-cell {
    overflow-wrap: anywhere;
    line-height: 1.45;
  }
</style>
