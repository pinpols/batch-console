<template>
  <div>
    <ListPageQueryBar
      :filter-busy="filterBusy"
      :refresh-busy="loadingDL"
      @search="applyFilter"
      @reset="resetFilter"
      @refresh="() => runRefresh(loadDeadLetters)"
    >
      <el-form-item :label="t('observability.dlqSourceTypeLabel')">
        <el-select
          class="query-w-180"
          v-model="dlDraft.sourceType"
          clearable
          filterable
          :placeholder="t('observability.dlqSourceTypePlaceholder')"
        >
          <el-option v-for="opt in dlSourceTypeOptions" :key="opt" :label="opt" :value="opt" />
        </el-select>
      </el-form-item>
      <el-form-item :label="t('observability.dlqSourceIdLabel')">
        <el-input
          class="query-w-200"
          v-model="dlDraft.sourceId"
          clearable
          :placeholder="t('observability.dlqSourceIdPlaceholder')"
        />
      </el-form-item>
      <el-form-item :label="t('observability.dlqKeywordLabel')">
        <el-input
          class="query-w-220"
          v-model="dlDraft.keyword"
          clearable
          :placeholder="t('observability.dlqKeywordPlaceholder')"
        />
      </el-form-item>
      <el-form-item :label="t('common.trace')">
        <el-input
          class="query-w-280"
          v-model="dlDraft.traceId"
          clearable
          :placeholder="t('observability.dlqTracePlaceholder')"
        />
      </el-form-item>
    </ListPageQueryBar>
    <SplitDetailInspector
      v-model:visible="detailVisible"
      :title="t('observability.dlqDetailTitle')"
      :raw="detailRow"
      :meta-rows="detailMetaRows"
    >
      <template #detail-extra>
        <JobInstanceDiagnosisPanel
          v-if="detailRow?.id"
          target-type="DEAD_LETTER"
          :instance-id="detailRow.id"
          :tenant-id="detailRow.tenantId ?? tenant.tenantId"
          :instance-status="detailRow.replayStatus"
        />
      </template>
      <DataState
        inline
        :loading="loadingDL"
        :error="loadDLError"
        :has-data="dlRows.length > 0"
        :on-retry="loadDeadLetters"
      >
        <BulkActionBar
          v-if="canManageSystem && bulk.count.value > 0"
          :count="bulk.count.value"
          :running="bulk.running.value"
          @clear="bulk.clear"
        >
          <template #default="{ running }">
            <el-button
              size="small"
              type="primary"
              plain
              :icon="RotateCcw"
              :loading="running"
              :disabled="writesFrozen"
              @click="onBulkReplay"
            >
              {{ t('observability.dlqBulkReplay') }}
            </el-button>
          </template>
        </BulkActionBar>
        <el-table
          ref="dlTableRef"
          v-loading="loadingDL"
          :data="dlRows"
          :row-key="(row: ConsoleDeadLetterTaskResponse) => String(row.id ?? '')"
          :row-class-name="deadLetterRowClass"
          highlight-current-row
          stripe
          border
          size="small"
          class="console-table dlq-log-table"
          @selection-change="bulk.onSelectionChange"
          @row-click="(row: ConsoleDeadLetterTaskResponse) => openDetail(row)"
        >
          <template #empty>
            <ListEmptyState
              v-if="
                trimmedText(dlApplied.sourceType) ||
                dlApplied.sourceId.trim() ||
                dlApplied.keyword.trim() ||
                dlApplied.traceId.trim()
              "
              filtered
              :filtered-description="
                dlApplied.traceId.trim() ? t('observability.dlqTraceFiltered') : undefined
              "
              @reset="resetFilter"
            />
            <EmptyState v-else variant="empty" :description="t('common.noData')" :image-size="80" />
          </template>
          <el-table-column
            v-if="canManageSystem"
            type="selection"
            width="44"
            :selectable="() => true"
          />
          <el-table-column
            prop="sourceType"
            :label="t('observability.dlqColSourceType')"
            width="156"
          >
            <template #default="{ row }">
              <span class="cell-inline-pair">
                <span class="cell-inline-pair__main">{{ row.sourceType || '—' }}</span>
                <span v-if="row.sourceId != null" class="cell-inline-pair__sub mono"
                  >· #{{ row.sourceId }}</span
                >
              </span>
            </template>
          </el-table-column>
          <el-table-column
            prop="deadLetterReason"
            :label="t('observability.dlqColReason')"
            min-width="176"
          >
            <template #default="{ row }">
              <TableTextCell
                :text="formatDeadLetterReason(row.deadLetterReason)"
                :title="t('observability.dlqColReason')"
              />
            </template>
          </el-table-column>
          <DatetimeColumn prop="createdAt" :label="t('observability.dlqColFailedAt')" />
          <el-table-column
            prop="replayStatus"
            :label="t('observability.dlqColStatus')"
            width="112"
            align="center"
          >
            <template #default="{ row }">
              <span
                class="dlq-status-pill"
                :class="`dlq-status-pill--${resolveTimelineStatusTone(row.replayStatus)}`"
              >
                <span class="dlq-status-pill__dot" aria-hidden="true" />
                {{ resolveEnumLabel('deadLetterReplayStatus', row.replayStatus) }}
                <template v-if="row.replayCount"> · ×{{ row.replayCount }}</template>
              </span>
            </template>
          </el-table-column>
          <el-table-column
            :label="t('observability.dlqColActions')"
            :width="deadLetterActionColumnWidth"
            fixed="right"
          >
            <template #default="{ row }">
              <div class="table-actions" @click.stop>
                <RowActions :actions="deadLetterRowActions(row as ConsoleDeadLetterTaskResponse)" />
              </div>
            </template>
          </el-table-column>
        </el-table>
      </DataState>
    </SplitDetailInspector>
    <TablePagerBar
      :page="dlPage"
      :page-size="dlPageSize"
      :total="dlTotal"
      @update:page="onPageChange"
      @update:page-size="onPageSizeChange"
    />

    <FormDialog
      v-model:visible="replayDialogVisible"
      :title="t('observability.dlqReplay')"
      :description="t('observability.dlqExternalOutcomeHelp')"
      size="sm"
      :saving="replaySubmitting"
      :submit-disabled="!canWriteSystem"
      :submit-text="t('observability.dlqReplay')"
      @submit="submitReplay"
    >
      <el-form label-position="top" @submit.prevent>
        <el-form-item>
          <el-checkbox v-model="externalActionVerifiedNotExecuted">
            {{ t('observability.dlqExternalOutcomeVerified') }}
          </el-checkbox>
        </el-form-item>
        <el-form-item :label="t('observability.dlqReplayReason')">
          <el-input
            v-model="replayReason"
            type="textarea"
            :rows="3"
            maxlength="512"
            show-word-limit
          />
        </el-form-item>
        <el-form-item
          v-if="externalActionVerifiedNotExecuted"
          :label="t('observability.dlqEvidenceReference')"
        >
          <el-input v-model="externalOutcomeEvidenceReference" maxlength="512" show-word-limit />
        </el-form-item>
      </el-form>
    </FormDialog>
  </div>
</template>

<script setup lang="ts">
  import FormDialog from '@/components/common/FormDialog.vue'
  import JobInstanceDiagnosisPanel from '@/components/diagnosis/JobInstanceDiagnosisPanel.vue'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { ref, reactive, computed, onMounted, onActivated, watch } from 'vue'
  import { useRoute } from 'vue-router'
  import { usePermission } from '@/composables/usePermission'
  import { useI18n } from 'vue-i18n'
  import { useEnumLabel } from '@/composables/useEnumLabel'
  import { RotateCcw } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import { queryDeadLettersPage, replayDeadLetter } from '@/api/observabilityQueries'
  import BulkActionBar from '@/components/table/BulkActionBar.vue'
  import { useBulkSelection } from '@/composables/useBulkSelection'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantStore } from '@/stores/tenant'
  import { useAiAssistantStore } from '@/stores/aiAssistant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import SplitDetailInspector from '@/components/common/SplitDetailInspector.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { usePagedList } from '@/composables/usePagedList'
  import DataState from '@/components/common/DataState.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import ListEmptyState from '@/components/common/ListEmptyState.vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import { estimateRowActionsColumnWidthForLabels } from '@/components/common/rowActions'
  import type { ConsoleDeadLetterTaskResponse } from '@/types/console-api'
  import { uniqueDisplayFieldValues } from '@/utils/queryFormOptions'
  import TableTextCell from '@/components/common/TableTextCell.vue'
  import { decodeHtmlEntities } from '@/utils/structuredSummary'
  import { trimmedText } from '@/utils/trimmedText'
  import { resolveTimelineStatusTone } from '../traceNavigation'

  const { t } = useI18n({ useScope: 'global' })
  const { resolveEnumLabel } = useEnumLabel({ emptyText: '—' })
  const route = useRoute()
  const { writesFrozen, ensureWriteAvailable } = useWriteAvailability()
  const { canManageSystem, canWriteSystem } = usePermission()

  const tenant = useTenantStore()
  const auth = useAuthStore()
  const aiAssistantStore = useAiAssistantStore()
  const canAskAi = computed(() => {
    const hasCap =
      typeof auth.hasCapability === 'function' ? auth.hasCapability('AI_ASSISTANT_USE') : false
    return hasCap && aiAssistantStore.available
  })
  interface DeadLetterQuery {
    sourceType: string
    sourceId: string
    keyword: string
    traceId: string
  }
  function formatDeadLetterReason(value: unknown): string {
    return decodeHtmlEntities(String(value ?? ''))
  }

  function readRouteQueryParam(key: string): string {
    const raw = route.query[key]
    if (Array.isArray(raw)) return String(raw[0] ?? '').trim()
    return typeof raw === 'string' ? raw.trim() : ''
  }

  const initialTraceId = readRouteQueryParam('traceId')
  const highlightedDeadLetterId = ref(readRouteQueryParam('deadLetterId'))
  const dlDraft = reactive({ sourceType: '', sourceId: '', keyword: '', traceId: initialTraceId })
  const dlApplied = reactive({ sourceType: '', sourceId: '', keyword: '', traceId: initialTraceId })

  const {
    loading: loadingDL,
    error: loadDLError,
    rows: dlRows,
    total: dlTotal,
    pageNo: dlPage,
    pageSize: dlPageSize,
    setQuery,
    resetPage,
    changePageSize,
    load: loadPaged,
  } = usePagedList<ConsoleDeadLetterTaskResponse, DeadLetterQuery>({
    initialQuery: {
      sourceType: '',
      sourceId: '',
      keyword: '',
      traceId: initialTraceId,
    },
  })
  const { filterBusy, runSearch, runReset, runRefresh } = useListFilterFeedback(loadingDL)

  const detailVisible = ref(false)
  const detailRow = ref<ConsoleDeadLetterTaskResponse | null>(null)
  const replayDialogVisible = ref(false)
  const replaySubmitting = ref(false)
  const replayTarget = ref<ConsoleDeadLetterTaskResponse | null>(null)
  const replayReason = ref('')
  const externalActionVerifiedNotExecuted = ref(false)
  const externalOutcomeEvidenceReference = ref('')
  const replayTenantId = ref('')
  const replayOperator = ref('')

  // ── 批量重放:多选 + 单项重放 / 批量重放 ──────────────────────────────
  // 可重放 = replayStatus 为 NEW / FAILED;SUCCESS(已成功)与 GIVE_UP(已放弃)不再重放
  const REPLAYABLE_STATUSES = ['NEW', 'FAILED']
  function isReplayable(row: ConsoleDeadLetterTaskResponse): boolean {
    const replayStatusText = String(row.replayStatus ?? '')
    const replayStatus = replayStatusText.toUpperCase()
    return REPLAYABLE_STATUSES.includes(replayStatus)
  }
  const dlTableRef = ref<{ clearSelection?: () => void } | null>(null)
  const bulk = useBulkSelection<ConsoleDeadLetterTaskResponse>()
  onMounted(() => bulk.bindTable(dlTableRef.value))

  async function onReplay(row: ConsoleDeadLetterTaskResponse) {
    const tenantId = tenant.tenantId
    const operator = auth.userInfo?.username ?? ''
    if (!canReplayInScope(tenantId, operator) || !isReplayable(row)) return
    try {
      await confirmDanger({
        verb: t('observability.dlqReplay'),
        target: `#${row.id}`,
        consequence: t('observability.dlqReplayConfirm', { id: row.id }),
      })
    } catch {
      return
    }
    if (!canReplayInScope(tenantId, operator)) return
    replayTenantId.value = tenantId
    replayOperator.value = operator
    replayTarget.value = row
    replayReason.value = ''
    externalActionVerifiedNotExecuted.value = false
    externalOutcomeEvidenceReference.value = ''
    replayDialogVisible.value = true
  }

  async function submitReplay() {
    const row = replayTarget.value
    if (!row || replaySubmitting.value) return
    if (!canReplayInScope(replayTenantId.value, replayOperator.value)) return
    const current = dlRows.value.find((item) => item.id === row.id)
    if (!current || !isReplayable(current)) return
    const tenantId = replayTenantId.value
    const evidence = externalOutcomeEvidenceReference.value.trim()
    const reason = replayReason.value.trim()
    if (externalActionVerifiedNotExecuted.value) {
      if (!reason) {
        ElMessage.warning(t('observability.dlqReasonRequired'))
        return
      }
      if (!evidence) {
        ElMessage.warning(t('observability.dlqEvidenceRequired'))
        return
      }
      if (!auth.userInfo?.username) {
        ElMessage.warning(t('observability.dlqOperatorMissing'))
        return
      }
    }
    replaySubmitting.value = true
    try {
      await replayDeadLetter(
        tenantId,
        row.id,
        reason || undefined,
        {
          externalActionVerifiedNotExecuted: externalActionVerifiedNotExecuted.value,
          ...(externalActionVerifiedNotExecuted.value
            ? { externalOutcomeEvidenceReference: evidence }
            : {}),
        },
        auth.userInfo?.username,
      )
      ElMessage.success(t('observability.dlqReplaySuccess'))
      replayDialogVisible.value = false
    } catch {
      ElMessage.error(t('observability.dlqReplayFailed'))
    } finally {
      replaySubmitting.value = false
    }
    void loadDeadLetters()
  }

  async function onBulkReplay() {
    const tenantId = tenant.tenantId
    const operator = auth.userInfo?.username ?? ''
    if (!canReplayInScope(tenantId, operator)) return
    const eligible = bulk.selected.value.filter(isReplayable)
    if (!eligible.length) {
      ElMessage.warning(t('observability.dlqBulkReplayNone'))
      return
    }
    const label = t('observability.dlqBulkReplay')
    try {
      await confirmDanger({
        verb: label,
        target: '',
        consequence: t('bulk.confirmBody', { label, n: eligible.length }),
      })
    } catch {
      return
    }
    if (!canReplayInScope(tenantId, operator)) return
    await bulk.runBulk(
      eligible,
      (r) => {
        const current = dlRows.value.find((item) => item.id === r.id)
        if (!canReplayInScope(tenantId, operator) || !current || !isReplayable(current)) {
          const message = t('common.cancel')
          const cancelled = new Error(message)
          return Promise.reject(cancelled)
        }
        return replayDeadLetter(tenantId, r.id)
      },
      {
        actionLabel: label,
      },
    )
    void loadDeadLetters()
  }

  const dlSourceTypeOptions = computed(() =>
    uniqueDisplayFieldValues(dlRows.value, (row) => row.sourceType),
  )

  const detailMetaRows = computed(() => {
    const r = detailRow.value
    if (!r) return []
    return [
      { label: t('observability.dlqMetaSourceType'), value: r.sourceType ?? '' },
      { label: t('observability.dlqMetaSourceId'), value: String(r.sourceId ?? '') },
      { label: t('observability.dlqColErrorClass'), value: r.errorClass ?? '' },
      { label: t('observability.dlqMetaStatus'), value: r.replayStatus ?? '' },
      { label: t('observability.dlqColTrace'), value: r.traceId ?? '' },
    ]
  })

  function deadLetterRowClass({ row }: { row: ConsoleDeadLetterTaskResponse }): string {
    if (!highlightedDeadLetterId.value) return ''
    return String(row.id) === highlightedDeadLetterId.value ? 'dlq-row--highlighted' : ''
  }

  function focusHighlightedDeadLetter() {
    const targetId = highlightedDeadLetterId.value
    if (!targetId) return
    const matched = dlRows.value.find((item) => String(item.id) === targetId)
    if (matched) openDetail(matched)
  }

  async function loadDeadLetters(): Promise<boolean> {
    // 无当前租户时与原实现一致：清空列表并保留请求失效语义
    if (!tenant.tenantId) {
      dlRows.value = []
      dlTotal.value = 0
    }
    setQuery({ ...dlApplied })
    return loadPaged(
      (ctx) =>
        queryDeadLettersPage(ctx.tenantId, ctx.pageNo, ctx.pageSize, {
          sourceType: trimmedText(ctx.query.sourceType) || undefined,
          sourceId: ctx.query.sourceId.trim() || undefined,
          keyword: ctx.query.keyword.trim() || undefined,
          traceId: ctx.query.traceId.trim() || undefined,
        }),
      (resp) => {
        dlRows.value = (resp.items ?? []) as ConsoleDeadLetterTaskResponse[]
        dlTotal.value = Number(resp.total ?? dlRows.value.length)
        focusHighlightedDeadLetter()
      },
      {
        clearOnError: true,
        rethrow: false,
      },
    )
  }

  function applyFilter() {
    return runSearch(async () => {
      dlApplied.sourceType = trimmedText(dlDraft.sourceType)
      dlApplied.sourceId = dlDraft.sourceId.trim()
      dlApplied.keyword = dlDraft.keyword.trim()
      dlApplied.traceId = dlDraft.traceId.trim()
      resetPage()
      return await loadDeadLetters()
    })
  }

  function resetFilter() {
    return runReset(async () => {
      dlDraft.sourceType = ''
      dlDraft.sourceId = ''
      dlDraft.keyword = ''
      dlDraft.traceId = ''
      dlApplied.sourceType = ''
      dlApplied.sourceId = ''
      dlApplied.keyword = ''
      dlApplied.traceId = ''
      highlightedDeadLetterId.value = ''
      resetPage()
      return await loadDeadLetters()
    })
  }

  function onPageChange(p: number) {
    dlPage.value = p
    void loadDeadLetters()
  }

  function syncRouteFilters() {
    if (route.path && route.path !== '/observability/queries') return
    if (route.query.tab && route.query.tab !== 'deadLetters') return
    const nextTrace = readRouteQueryParam('traceId')
    const nextDeadLetterId = readRouteQueryParam('deadLetterId')
    if (nextTrace && nextTrace !== dlApplied.traceId) {
      dlDraft.traceId = nextTrace
      dlApplied.traceId = nextTrace
      resetPage()
      void loadDeadLetters()
    }
    if (nextDeadLetterId && nextDeadLetterId !== highlightedDeadLetterId.value) {
      highlightedDeadLetterId.value = nextDeadLetterId
      focusHighlightedDeadLetter()
    }
  }

  onActivated(syncRouteFilters)
  watch(
    () => [route.path, route.query.tab, route.query.traceId, route.query.deadLetterId],
    syncRouteFilters,
  )

  function onPageSizeChange(s: number) {
    changePageSize(s)
    void loadDeadLetters()
  }

  function openDetail(row: ConsoleDeadLetterTaskResponse) {
    detailRow.value = row
    detailVisible.value = true
  }

  const deadLetterActionColumnWidth = computed(() =>
    estimateRowActionsColumnWidthForLabels(
      [t('observability.dlqActionDetail'), t('aiPanel.askAiAction'), t('observability.dlqReplay')],
      {
        minWidth: 232,
        moreLabel: t('rowActions.more'),
      },
    ),
  )

  function deadLetterRowActions(row: ConsoleDeadLetterTaskResponse): RowAction[] {
    return [
      {
        key: 'detail',
        label: t('observability.dlqActionDetail'),
        primary: true,
        onClick: () => openDetail(row),
      },
      ...(canAskAi.value
        ? [
            {
              key: 'ask-ai',
              label: t('aiPanel.askAiAction'),
              onClick: () =>
                aiAssistantStore.openWithReference({
                  objectType: 'DEAD_LETTER',
                  objectId: String(row.id),
                  label: t('aiDiag.evDeadLetterItem', { id: row.id }),
                  prompt: t('aiDiag.promptDeadLetter', {
                    id: row.id,
                    errorClass: row.errorClass || '—',
                  }),
                  targetRoute: `/observability/queries?tab=deadLetters&deadLetterId=${row.id}`,
                  sourcePath: route.fullPath,
                }),
            } satisfies RowAction,
          ]
        : []),
      ...(canManageSystem.value && isReplayable(row)
        ? [
            {
              key: 'replay',
              label: t('observability.dlqReplay'),
              warning: true,
              disabled: !canWriteSystem.value || writesFrozen.value,
              divided: true,
              onClick: () => onReplay(row),
            } satisfies RowAction,
          ]
        : []),
    ]
  }

  // 先同步撤销旧租户的读取与详情，再由统一租户入口加载新数据。
  watch(
    () => tenant.tenantId,
    () => {
      dlRows.value = []
      loadingDL.value = false
      loadDLError.value = null
      detailVisible.value = false
      detailRow.value = null
    },
    { flush: 'sync' },
  )

  useTenantReload(() => {
    resetPage()
    void loadDeadLetters()
  })

  function canReplayInScope(tenantId: string, operator: string) {
    return (
      canWriteSystem.value &&
      ensureWriteAvailable() &&
      tenantId === tenant.tenantId &&
      !!tenantId &&
      !!operator &&
      operator === auth.userInfo?.username
    )
  }

  watch([() => tenant.tenantId, () => canWriteSystem.value], () => {
    replayDialogVisible.value = false
    replayTarget.value = null
    bulk.clear()
  })
</script>

<style scoped>
  .dlq-log-table :deep(.el-table__row) {
    cursor: pointer;
  }

  .dlq-log-table :deep(.cell-link) {
    font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
    font-size: 12px;
  }

  .dlq-log-table :deep(.el-table__row.dlq-row--highlighted > td) {
    background: color-mix(in srgb, var(--color-primary) 11%, transparent) !important;
  }

  .dlq-status-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 1px 8px;
    border-radius: var(--radius-pill);
    font-size: 11.5px;
    font-weight: 500;
    line-height: 1.5;
    white-space: nowrap;
  }

  .dlq-status-pill__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
  }

  .dlq-status-pill--success {
    color: var(--el-color-success);
    background: color-mix(in srgb, var(--el-color-success) 13%, transparent);
  }

  .dlq-status-pill--danger {
    color: var(--el-color-danger);
    background: color-mix(in srgb, var(--el-color-danger) 13%, transparent);
  }

  .dlq-status-pill--warning {
    color: var(--el-color-warning);
    background: color-mix(in srgb, var(--el-color-warning) 14%, transparent);
  }

  .dlq-status-pill--info {
    color: var(--color-text-secondary);
    background: color-mix(in srgb, var(--color-border-light) 60%, transparent);
  }
</style>
