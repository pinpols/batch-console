<template>
  <FormDialog
    v-model:visible="visible"
    :title="t('workflowDefinitionList.bulk.title')"
    size="lg"
    :saving="bulk.running.value"
  >
    <div class="bulk-trigger">
      <el-alert
        :title="t('workflowDefinitionList.bulk.hint')"
        type="info"
        show-icon
        :closable="false"
      />

      <!-- 顶部配置区：业务日期 + 弹窗内直接增删工作流 -->
      <div class="bulk-trigger__controls">
        <el-form label-position="top" class="bulk-trigger__form" @submit.prevent>
          <el-form-item
            class="bulk-trigger__date-item"
            :label="t('workflowDefinitionList.triggerBizDate')"
            required
          >
            <el-date-picker
              v-model="bizDate"
              type="date"
              value-format="YYYY-MM-DD"
              class="query-w-full"
              :disabled="hasSubmitted || bulk.running.value"
              :placeholder="t('workflowDefinitionList.triggerBizDatePlaceholder')"
            />
          </el-form-item>
          <el-form-item
            v-if="enabledCatalog.length > 0"
            class="bulk-trigger__picker-item"
            :label="t('workflowDefinitionList.bulk.pickerLabel')"
          >
            <el-select
              v-model="selectedIds"
              multiple
              filterable
              collapse-tags
              collapse-tags-tooltip
              :multiple-limit="50"
              class="query-w-full"
              :disabled="hasSubmitted || bulk.running.value"
              :placeholder="t('workflowDefinitionList.bulk.pickerPlaceholder')"
            >
              <el-option
                v-for="wf in enabledCatalog"
                :key="wf.id"
                :label="wf.workflowCode"
                :value="wf.id"
              />
            </el-select>
          </el-form-item>
        </el-form>

        <div class="bulk-trigger__summary">
          <div class="bulk-trigger__stats">
            <span class="bulk-stat-pill bulk-stat-pill--primary">
              {{ t('bulk.selectedCount', { n: displayRows.length }) }} / 50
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
          <el-progress
            v-if="hasSubmitted && displayRows.length > 0"
            class="bulk-trigger__progress"
            :percentage="completionPercent"
            :status="progressStatus"
            :stroke-width="6"
          />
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

      <!-- 待发起 / 执行结果清单 -->
      <div class="bulk-trigger__table-wrap">
        <el-table
          :data="displayRows"
          row-key="workflowDefinitionId"
          size="small"
          stripe
          :max-height="360"
        >
          <template #empty>
            <EmptyState
              :description="t('workflowDefinitionList.bulk.emptyGuide')"
              :image-size="64"
            />
          </template>
          <el-table-column
            prop="workflowCode"
            :label="t('workflowDefinitionList.colCode')"
            min-width="200"
            show-overflow-tooltip
          >
            <template #default="{ row }">
              <CopyableText v-if="row.workflowCode" :text="row.workflowCode" />
              <span v-else>—</span>
            </template>
          </el-table-column>
          <el-table-column
            prop="bizDate"
            :label="t('workflowDefinitionList.triggerBizDate')"
            width="136"
          >
            <template #default="{ row }">
              <span class="bulk-trigger__mono">{{ row.bizDate || '—' }}</span>
            </template>
          </el-table-column>
          <el-table-column :label="t('workflowDefinitionList.bulk.stateLabel')" width="150">
            <template #default="{ row }">
              <!-- Element Plus 注册列时用空行探测插槽，此时没有业务状态。 -->
              <el-tag v-if="row.state" size="small" effect="plain" :type="stateTagType(row.state)">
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
            <template #default="{ row }">
              <span class="wrap-cell">{{ row.receipt || '—' }}</span>
            </template>
          </el-table-column>
          <el-table-column
            v-if="hasSubmitted"
            prop="idempotencyKey"
            :label="t('workflowDefinitionList.bulk.key')"
            min-width="140"
          >
            <template #default="{ row }">
              <span class="wrap-cell">{{ row.idempotencyKey || '—' }}</span>
            </template>
          </el-table-column>
          <el-table-column
            v-if="hasSubmitted"
            prop="error"
            :label="t('workflowDefinitionList.bulk.error')"
            min-width="160"
          >
            <template #default="{ row }">
              <span class="wrap-cell">{{ row.error || '—' }}</span>
            </template>
          </el-table-column>
          <el-table-column
            v-if="!hasSubmitted && enabledCatalog.length > 0"
            width="64"
            align="center"
          >
            <template #default="{ row }">
              <el-button
                v-if="row.workflowDefinitionId"
                link
                size="small"
                :icon="X"
                :aria-label="t('workflowDefinitionList.bulk.removeRow')"
                @click="removeTarget(row.workflowDefinitionId)"
              />
            </template>
          </el-table-column>
        </el-table>
      </div>
    </div>

    <template #footer>
      <div class="bulk-trigger__footer">
        <span class="bulk-trigger__footer-hint">{{ footerHint }}</span>
        <div class="bulk-trigger__footer-actions">
          <el-button :disabled="bulk.running.value" @click="visible = false">
            {{ t('common.close') }}
          </el-button>
          <el-button
            v-if="bulk.entries.value.length"
            :disabled="bulk.running.value || bulk.hasUnknown.value"
            @click="bulk.clear()"
          >
            {{ t('workflowDefinitionList.bulk.newBatch') }}
          </el-button>
          <el-button
            v-if="bulk.hasUnknown.value"
            :icon="RefreshCw"
            :loading="bulk.running.value"
            :disabled="!canTrigger"
            @click="bulk.reconcile()"
          >
            {{ t('workflowDefinitionList.bulk.reconcile') }}
          </el-button>
          <el-button
            v-if="bulk.hasRetryable.value"
            type="warning"
            plain
            :icon="RotateCcw"
            :loading="bulk.running.value"
            :disabled="!canTrigger"
            @click="bulk.retryFailed()"
          >
            {{ t('workflowDefinitionList.bulk.retryFailed') }}
          </el-button>
          <el-button
            v-if="!bulk.entries.value.length || hasPending"
            type="primary"
            :icon="Play"
            :loading="bulk.running.value"
            :disabled="
              !canTrigger || !bizDate || (!bulk.entries.value.length && !activeTargets.length)
            "
            @click="submit"
          >
            {{ t('workflowDefinitionList.bulk.confirm', { n: displayRows.length }) }}
          </el-button>
        </div>
      </div>
    </template>
  </FormDialog>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Play, RefreshCw, RotateCcw, X } from '@lucide/vue'
  import FormDialog from '@/components/common/FormDialog.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import {
    useWorkflowBulkTrigger,
    type WorkflowBulkTarget,
  } from '@/composables/useWorkflowBulkTrigger'

  const props = withDefaults(
    defineProps<{
      tenantId: string
      canTrigger: boolean
      targets: WorkflowBulkTarget[]
      availableWorkflows?: Array<{
        id?: number | null
        tenantId?: string | null
        workflowCode?: string | null
        enabled?: boolean | null
      }>
    }>(),
    { availableWorkflows: () => [] },
  )

  const visible = defineModel<boolean>({ default: false })
  const { t } = useI18n({ useScope: 'global' })
  const bulk = useWorkflowBulkTrigger({
    tenantId: () => props.tenantId,
    canTrigger: () => props.canTrigger,
  })
  // 业务日必须显式选择；不从浏览器时区猜测业务日历结算日期。
  const bizDate = ref('')
  const manualTargets = ref<WorkflowBulkTarget[] | null>(null)

  const enabledCatalog = computed<WorkflowBulkTarget[]>(() => {
    const map = new Map<number, WorkflowBulkTarget>()
    for (const item of props.targets) {
      if (item.id && item.workflowCode) map.set(item.id, item)
    }
    for (const row of props.availableWorkflows) {
      if (row.id && row.workflowCode && row.enabled !== false && !map.has(row.id)) {
        map.set(row.id, {
          id: row.id,
          tenantId: row.tenantId || props.tenantId,
          workflowCode: row.workflowCode,
          enabled: true,
        })
      }
    }
    return Array.from(map.values())
  })

  const activeTargets = computed<WorkflowBulkTarget[]>(() => manualTargets.value ?? props.targets)

  const selectedIds = computed<number[]>({
    get: () => activeTargets.value.map((item) => item.id),
    set: (ids) => {
      const byId = new Map(enabledCatalog.value.map((item) => [item.id, item]))
      manualTargets.value = ids
        .map((id) => byId.get(id))
        .filter((item): item is WorkflowBulkTarget => Boolean(item))
    },
  })

  function removeTarget(id: number) {
    manualTargets.value = activeTargets.value.filter((item) => item.id !== id)
  }

  const hasSubmitted = computed(() => bulk.entries.value.length > 0)
  const hasPending = computed(() => bulk.entries.value.some((item) => item.state === 'PENDING'))
  const displayRows = computed(() =>
    bulk.entries.value.length
      ? bulk.entries.value
      : activeTargets.value.map((item) => ({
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

  const completionPercent = computed(() => {
    const total = bulk.entries.value.length
    if (!total) return 0
    const settled =
      statusCounts.value.submitted + statusCounts.value.failed + statusCounts.value.unknown
    return Math.round((settled / total) * 100)
  })

  const progressStatus = computed<'success' | 'exception' | 'warning' | undefined>(() => {
    if (!bulk.entries.value.length || bulk.running.value) return undefined
    if (statusCounts.value.failed > 0) return 'exception'
    if (statusCounts.value.unknown > 0) return 'warning'
    if (statusCounts.value.submitted === bulk.entries.value.length) return 'success'
    return undefined
  })

  const footerHint = computed(() => {
    if (hasSubmitted.value) return ''
    if (!activeTargets.value.length) return t('workflowDefinitionList.bulk.footerNeedWorkflow')
    if (!bizDate.value) return t('workflowDefinitionList.bulk.footerNeedDate')
    return t('workflowDefinitionList.bulk.footerReady', {
      n: activeTargets.value.length,
      date: bizDate.value,
    })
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
      manualTargets.value = null
    },
  )
  watch(
    () => props.targets,
    () => {
      manualTargets.value = null
    },
  )
  watch(visible, (opened) => {
    if (opened) {
      manualTargets.value = null
      if (bulk.entries.value.length) bizDate.value = bulk.entries.value[0].bizDate
    }
  })
  watch(
    () => bulk.entries.value[0]?.bizDate,
    (date) => {
      if (date) bizDate.value = date
    },
  )

  async function submit() {
    if (!bulk.entries.value.length && !bulk.prepare(activeTargets.value, bizDate.value)) return
    await bulk.submit()
  }
</script>

<style scoped>
  .bulk-trigger {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .bulk-trigger__controls {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 14px 16px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-subtle);
  }

  .bulk-trigger__form {
    display: grid;
    grid-template-columns: 200px minmax(0, 1fr);
    gap: 14px;
    align-items: start;
  }

  .bulk-trigger__form :deep(.el-form-item) {
    margin-bottom: 0;
  }

  .bulk-trigger__form :deep(.el-form-item__label) {
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-secondary);
    padding-bottom: 5px;
    line-height: 1.3;
  }

  .bulk-trigger__summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px 16px;
    padding-top: 10px;
    border-top: 1px dashed var(--color-border-light);
  }

  .bulk-trigger__stats {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  .bulk-trigger__progress {
    width: 180px;
  }

  .bulk-stat-pill {
    display: inline-flex;
    align-items: center;
    height: 24px;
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

  .bulk-stat-pill--primary {
    border-color: var(--el-color-primary-light-7);
    background: var(--color-primary-soft);
    color: var(--color-primary);
    font-weight: 600;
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

  .bulk-trigger__table-wrap {
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    overflow: hidden;
  }

  .bulk-trigger__mono {
    font-family: var(--font-mono);
    font-size: 12px;
  }

  .bulk-trigger-sub-status {
    margin-left: 4px;
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .wrap-cell {
    word-break: break-word;
    white-space: normal;
  }

  .bulk-trigger__footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    flex-wrap: wrap;
  }

  .bulk-trigger__footer-hint {
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
  }

  .bulk-trigger__footer-actions {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin-left: auto;
  }

  @media (max-width: 720px) {
    .bulk-trigger__form {
      grid-template-columns: 1fr;
    }
  }
</style>
