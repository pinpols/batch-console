<template>
  <component :is="embedded ? 'div' : PageContainer" :class="{ 'arrival-group-embedded': embedded }">
    <div class="arrival-summary">
      <MetricCard
        :label="t('arrivalGroupList.metricRecords')"
        :value="arrivalSummary.arrivedFiles"
        :description="
          t('arrivalGroupList.metricRecordsDesc', {
            triggered: arrivalSummary.triggeredFiles,
            waiting: arrivalSummary.waitingFiles,
          })
        "
        tone="info"
      />
      <MetricCard
        :label="t('arrivalGroupList.metricReady')"
        :value="arrivalSummary.readyGroups"
        :description="t('arrivalGroupList.metricReadyDesc', { total: arrivalSummary.totalGroups })"
        tone="success"
      />
      <MetricCard
        :label="t('arrivalGroupList.metricWaiting')"
        :value="arrivalSummary.waitingGroups"
        :description="t('arrivalGroupList.metricWaitingDesc')"
        :tone="arrivalSummary.waitingGroups > 0 ? 'warning' : 'neutral'"
      />
      <MetricCard
        :label="t('arrivalGroupList.metricTimeout')"
        :value="arrivalSummary.timeoutGroups"
        :description="
          t('arrivalGroupList.metricTimeoutDesc', { files: arrivalSummary.timeoutFiles })
        "
        :tone="arrivalSummary.timeoutGroups > 0 ? 'danger' : 'neutral'"
      />
    </div>

    <div :class="embedded ? 'arrival-group-embedded__table' : 'workspace-card'">
      <div :class="embedded ? 'arrival-group-embedded__body' : 'workspace-card__body'">
        <ProTable
          :auto-fill-height="!embedded"
          :data="rows"
          :loading="tableBlocking"
          :total="total"
          column-config-id="arrival-groups"
          :column-defs="columnDefs"
          v-model:page="page"
          v-model:page-size="pageSize"
          :error="loadError"
          :on-retry="load"
          :has-active-filters="!!kwApplied.trim() || !!stateApplied.trim()"
          @reset="onReset"
        >
          <template #query>
            <ListPageQueryBar
              :filter-busy="queryActionBusy"
              :refresh-busy="loading"
              :disabled="loading"
              @search="onSearch"
              @reset="onReset"
              @refresh="() => runRefresh(load)"
            >
              <template v-if="!embedded" #prepend>
                <RelatedPageLinks :paths="['/files/list', '/files/pipeline-obs']" />
              </template>
              <el-form-item :label="t('arrivalGroupList.groupCodeLabel')">
                <el-input
                  class="query-w-260"
                  v-model="kwDraft"
                  clearable
                  :placeholder="t('arrivalGroupList.groupCodePlaceholder')"
                />
              </el-form-item>
              <el-form-item :label="t('arrivalGroupList.stateLabel')">
                <el-select
                  class="query-w-160"
                  v-model="stateDraft"
                  clearable
                  filterable
                  :placeholder="t('arrivalGroupList.statePlaceholder')"
                >
                  <el-option
                    v-for="opt in arrivalStateOptions"
                    :key="opt.value"
                    :label="opt.label"
                    :value="opt.value"
                  />
                </el-select>
              </el-form-item>
            </ListPageQueryBar>
          </template>
          <template #default="{ isColVisible }">
            <el-table-column
              prop="fileGroupCode"
              :label="t('arrivalGroupList.colGroupCode')"
              min-width="148"
            >
              <template #default="{ row }">
                <CopyableText v-if="row.fileGroupCode" :text="row.fileGroupCode" />
              </template>
            </el-table-column>
            <el-table-column prop="bizDate" :label="t('arrivalGroupList.colBizDate')" width="116">
              <template #default="{ row }">
                <span>{{ row.bizDate || '-' }}</span>
              </template>
            </el-table-column>
            <el-table-column
              prop="arrivalState"
              :label="t('arrivalGroupList.colState')"
              width="116"
            >
              <template #default="{ row }">
                <StatusTag :value="String(row.arrivalState ?? '')" category="arrival" />
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('waitFileGroupMode')"
              prop="waitFileGroupMode"
              :label="t('arrivalGroupList.colWaitMode')"
              width="124"
            />
            <el-table-column
              v-if="isColVisible('requiredFileSet')"
              prop="requiredFileSet"
              :label="t('arrivalGroupList.colRequired')"
              min-width="148"
            >
              <template #default="{ row }">
                <CopyableText v-if="row.requiredFileSet" :text="row.requiredFileSet" />
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('arrivalTimeoutAction')"
              prop="arrivalTimeoutAction"
              :label="t('arrivalGroupList.colTimeoutAction')"
              width="118"
            />
            <el-table-column
              v-if="isColVisible('arrivedCount')"
              prop="arrivedCount"
              :label="t('arrivalGroupList.colArrived')"
              width="86"
              align="right"
            />
            <el-table-column
              v-if="isColVisible('waitingCount')"
              prop="waitingCount"
              :label="t('arrivalGroupList.colWaiting')"
              width="74"
              align="right"
            />
            <el-table-column
              v-if="isColVisible('timeoutCount')"
              prop="timeoutCount"
              :label="t('arrivalGroupList.colTimeout')"
              width="68"
              align="right"
            />
            <el-table-column
              v-if="isColVisible('triggeredCount')"
              prop="triggeredCount"
              :label="t('arrivalGroupList.colTriggered')"
              width="74"
              align="right"
            />
            <DatetimeColumn
              v-if="isColVisible('expectedArrivalTime')"
              prop="expectedArrivalTime"
              :label="t('arrivalGroupList.colExpected')"
            />
            <DatetimeColumn
              v-if="isColVisible('latestTolerableTime')"
              prop="latestTolerableTime"
              :label="t('arrivalGroupList.colTolerable')"
            />
            <DatetimeColumn
              v-if="isColVisible('lastUpdatedAt')"
              prop="lastUpdatedAt"
              :label="t('arrivalGroupList.colUpdated')"
            />
            <el-table-column
              v-if="canMutateConfig"
              :label="t('arrivalGroupList.colActions')"
              width="120"
              fixed="right"
            >
              <template #default="{ row }">
                <div class="table-actions">
                  <el-button
                    size="small"
                    plain
                    type="primary"
                    :icon="CircleCheck"
                    :disabled="!isOperableArrivalGroup(row as ConsoleFileArrivalGroupResponse)"
                    @click="openActionDialog(row as ConsoleFileArrivalGroupResponse)"
                  >
                    {{ t('arrivalGroupList.actionOperate') }}
                  </el-button>
                </div>
              </template>
            </el-table-column>
          </template>
        </ProTable>
      </div>
    </div>

    <el-dialog
      v-model="actionDialogVisible"
      :title="t('arrivalGroupList.dialogTitle')"
      width="520px"
      destroy-on-close
    >
      <template v-if="activeRow">
        <p class="arrival-action-target">
          {{
            t('arrivalGroupList.dialogTarget', {
              code: activeRow.fileGroupCode,
              bizDate: activeRow.bizDate || '-',
            })
          }}
        </p>
        <el-form label-position="top">
          <el-form-item :label="t('arrivalGroupList.fieldAction')">
            <el-radio-group v-model="selectedAction" class="arrival-action-options">
              <el-radio value="CONTINUE_WAITING">
                {{ t('arrivalGroupList.actionContinueWaiting') }}
              </el-radio>
              <el-radio value="TRIGGER_NOW">
                {{ t('arrivalGroupList.actionTriggerNow') }}
              </el-radio>
              <el-radio value="EMPTY_RUN" :disabled="!activeRow.allowEmptyRun">
                {{ t('arrivalGroupList.actionEmptyRun') }}
                <span v-if="!activeRow.allowEmptyRun" class="arrival-action-hint">
                  ({{ t('arrivalGroupList.actionDisabledByPolicy') }})
                </span>
              </el-radio>
              <el-radio value="SKIP_BATCH" :disabled="!activeRow.allowSkipBizDate">
                {{ t('arrivalGroupList.actionSkipBatch') }}
                <span v-if="!activeRow.allowSkipBizDate" class="arrival-action-hint">
                  ({{ t('arrivalGroupList.actionDisabledByPolicy') }})
                </span>
              </el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item
            v-if="selectedAction === 'CONTINUE_WAITING'"
            :label="t('arrivalGroupList.fieldExtendWaitSeconds')"
          >
            <el-input-number
              v-model="extendWaitSeconds"
              controls-position="right"
              :min="60"
              :max="86400"
              :step="300"
            />
          </el-form-item>
          <el-form-item :label="t('arrivalGroupList.fieldReason')">
            <el-input
              v-model="actionReason"
              type="textarea"
              :rows="2"
              maxlength="512"
              show-word-limit
              :placeholder="t('arrivalGroupList.reasonPlaceholder')"
            />
          </el-form-item>
        </el-form>
      </template>
      <template #footer>
        <el-button :disabled="actionSubmitting" @click="actionDialogVisible = false">
          {{ t('common.cancel') }}
        </el-button>
        <el-button type="primary" :loading="actionSubmitting" @click="submitArrivalAction">
          {{ t('arrivalGroupList.submitAction') }}
        </el-button>
      </template>
    </el-dialog>
  </component>
</template>

<script setup lang="ts">
  import { CircleCheck } from '@lucide/vue'
  import { computed, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'

  const { t, te } = useI18n({ useScope: 'global' })
  const ARRIVAL_STATES = [
    'WAITING',
    'WAITING_ARRIVAL',
    'WAITING_MANUAL_CONFIRM',
    'PARTIAL',
    'COMPLETED',
    'TIMEOUT',
    'TRIGGERED',
    'FAILED',
  ] as const
  const arrivalStateOptions = computed(() =>
    ARRIVAL_STATES.map((code) => ({
      value: code,
      label: te(`enum.arrivalState.${code}`) ? t(`enum.arrivalState.${code}`) : code,
    })),
  )
  const columnDefs = computed(() => [
    {
      key: 'waitFileGroupMode',
      label: t('arrivalGroupList.colWaitMode'),
      defaultHidden: true,
      showAbove: 'xl' as const,
    },
    { key: 'requiredFileSet', label: t('arrivalGroupList.colRequired') },
    {
      key: 'arrivalTimeoutAction',
      label: t('arrivalGroupList.colTimeoutAction'),
      defaultHidden: true,
      showAbove: 'xxl' as const,
    },
    { key: 'arrivedCount', label: t('arrivalGroupList.colArrived') },
    { key: 'waitingCount', label: t('arrivalGroupList.colWaiting') },
    { key: 'timeoutCount', label: t('arrivalGroupList.colTimeout') },
    { key: 'triggeredCount', label: t('arrivalGroupList.colTriggered') },
    { key: 'expectedArrivalTime', label: t('arrivalGroupList.colExpected') },
    {
      key: 'latestTolerableTime',
      label: t('arrivalGroupList.colTolerable'),
      defaultHidden: true,
      showAbove: 'xl' as const,
    },
    {
      key: 'lastUpdatedAt',
      label: t('arrivalGroupList.colUpdated'),
      defaultHidden: true,
      showAbove: 'xxl' as const,
    },
  ])
  import { fileApi } from '@/api/file'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useLocalList } from '@/composables/useLocalList'
  import { useLatestListLoad } from '@/composables/useLatestListLoad'
  import { usePermission } from '@/composables/usePermission'
  import PageContainer from '@/components/common/PageContainer.vue'
  import RelatedPageLinks from '@/components/common/RelatedPageLinks.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import MetricCard from '@/components/common/MetricCard.vue'
  import type {
    ArrivalGroupAction,
    ConsoleFileArrivalGroupActionResponse,
    ConsoleFileArrivalGroupResponse,
  } from '@/types/console-api'
  import { summarizeArrivalGroups } from './arrivalGroupPresentation'

  withDefaults(defineProps<{ embedded?: boolean }>(), { embedded: false })
  const emit = defineEmits<{ changed: [] }>()

  const tenant = useTenantStore()
  const { canMutateConfig } = usePermission()
  const { loading, error: loadError, load: loadLatest } = useLatestListLoad()
  const {
    filterBusy: queryActionBusy,
    tableBlocking,
    runSearch,
    runReset,
    runRefresh,
  } = useListFilterFeedback(loading)
  const allRows = ref<ConsoleFileArrivalGroupResponse[]>([])
  const kwDraft = ref('')
  const stateDraft = ref('')
  const kwApplied = ref('')
  const stateApplied = ref('')

  const filtered = computed(() => {
    let r = allRows.value
    const trimmedKeyword = kwApplied.value.trim()
    const k = trimmedKeyword.toLowerCase()
    if (k) r = r.filter((row) => row.fileGroupCode?.toLowerCase().includes(k))
    const s = stateApplied.value.trim().toLowerCase()
    if (s) {
      r = r.filter((row) => {
        const state = String(row.arrivalState ?? '')
        const key = `enum.arrivalState.${state}`
        const label = te(key) ? t(key) : state
        return state.toLowerCase().includes(s) || label.toLowerCase().includes(s)
      })
    }
    return r
  })
  const arrivalSummary = computed(() => summarizeArrivalGroups(filtered.value))
  const { page, pageSize, rows, total, resetPage } = useLocalList(filtered)

  function onSearch() {
    return runSearch(() => {
      kwApplied.value = kwDraft.value.trim()
      stateApplied.value = stateDraft.value.trim()
      resetPage()
    })
  }

  function onReset() {
    return runReset(() => {
      kwDraft.value = ''
      stateDraft.value = ''
      kwApplied.value = ''
      stateApplied.value = ''
      resetPage()
    })
  }

  async function load(): Promise<boolean> {
    if (!tenant.tenantId) {
      allRows.value = []
      loadError.value = null
      loading.value = false
      return false
    }
    return loadLatest(
      (ctx) => fileApi.listArrivalGroups(ctx.tenantId),
      (data) => {
        allRows.value = data
        resetPage()
      },
    )
  }

  const actionDialogVisible = ref(false)
  const activeRow = ref<ConsoleFileArrivalGroupResponse | null>(null)
  const selectedAction = ref<ArrivalGroupAction>('CONTINUE_WAITING')
  const actionReason = ref('')
  const extendWaitSeconds = ref(1800)
  const actionSubmitting = ref(false)

  const TERMINAL_ARRIVAL_STATES = new Set(['TRIGGERED', 'TIMEOUT'])

  function isOperableArrivalGroup(row: ConsoleFileArrivalGroupResponse): boolean {
    const state = String(row.arrivalState ?? '')
      .trim()
      .toUpperCase()
    return !TERMINAL_ARRIVAL_STATES.has(state)
  }

  function openActionDialog(row: ConsoleFileArrivalGroupResponse) {
    if (!canMutateConfig.value || !isOperableArrivalGroup(row)) return
    activeRow.value = row
    selectedAction.value = 'CONTINUE_WAITING'
    actionReason.value = ''
    extendWaitSeconds.value = 1800
    actionDialogVisible.value = true
  }

  function showActionReceipt(receipt: ConsoleFileArrivalGroupActionResponse) {
    if (receipt.launchStatus === 'LAUNCHED') {
      const msg = receipt.workflowRunId
        ? t('arrivalGroupList.receiptLaunched', {
            requestId: receipt.triggerRequestId || '-',
            runId: receipt.workflowRunId,
          })
        : t('arrivalGroupList.receiptLaunchedNoRun', {
            requestId: receipt.triggerRequestId || '-',
          })
      ElMessage.success(msg)
      return
    }
    if (receipt.launchStatus === 'WAITING') {
      ElMessage.warning(
        t('arrivalGroupList.receiptWaiting', {
          requestId: receipt.triggerRequestId || '-',
          reason: receipt.reason || 'WAITING',
        }),
      )
      return
    }
    if (receipt.launchStatus === 'REJECTED') {
      ElMessage.error(
        t('arrivalGroupList.receiptRejected', {
          reason: receipt.reason || 'REJECTED',
        }),
      )
      return
    }
    ElMessage.success(
      t('arrivalGroupList.receiptUpdated', {
        status: receipt.status,
        count: receipt.affectedFileCount,
      }),
    )
  }

  async function submitArrivalAction() {
    if (
      !canMutateConfig.value ||
      !activeRow.value ||
      !isOperableArrivalGroup(activeRow.value) ||
      actionSubmitting.value
    )
      return
    actionSubmitting.value = true
    try {
      const receipt = await fileApi.operateArrivalGroup({
        tenantId: tenant.tenantId,
        fileGroupCode: activeRow.value.fileGroupCode,
        bizDate: activeRow.value.bizDate,
        action: selectedAction.value,
        reason: actionReason.value.trim() || undefined,
        extendWaitSeconds:
          selectedAction.value === 'CONTINUE_WAITING' ? extendWaitSeconds.value : undefined,
      })
      actionDialogVisible.value = false
      showActionReceipt(receipt)
      await load()
      emit('changed')
    } finally {
      actionSubmitting.value = false
    }
  }

  useTenantReload(load)
</script>

<style scoped>
  .arrival-group-embedded {
    display: flex;
    flex-direction: column;
    min-height: 100%;
  }

  .arrival-group-embedded .arrival-summary {
    gap: var(--space-sm);
    margin-bottom: var(--space-md);
  }

  .arrival-group-embedded__table,
  .arrival-group-embedded__body {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
  }

  .arrival-summary {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: clamp(8px, 1vw, 12px);
    margin-bottom: clamp(8px, 1dvh, 14px);
  }

  .arrival-action-target {
    margin: 0 0 var(--space-md);
    font-weight: 500;
  }

  .arrival-action-options {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-xs);
  }

  .arrival-action-hint {
    color: var(--el-text-color-secondary);
    font-size: var(--el-font-size-extra-small);
  }

  @media (max-width: 1080px) {
    .arrival-summary {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
