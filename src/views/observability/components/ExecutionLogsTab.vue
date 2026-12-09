<template>
  <div>
    <ListPageQueryBar
      :filter-busy="filterBusy"
      :refresh-busy="loadingExec"
      @search="applyFilter"
      @reset="resetFilter"
      @refresh="() => runRefresh(loadExecutionLogs)"
    >
      <el-form-item :label="t('observability.execOperationTypeLabel')">
        <el-select
          class="query-w-200"
          v-model="execDraft.operationType"
          clearable
          filterable
          :placeholder="t('observability.execOperationTypePlaceholder')"
        >
          <el-option v-for="opt in execOperationTypeOptions" :key="opt" :label="opt" :value="opt" />
        </el-select>
      </el-form-item>
      <el-form-item :label="t('observability.execResultLabel')">
        <el-select
          class="query-w-180"
          v-model="execDraft.result"
          clearable
          filterable
          :placeholder="t('observability.execResultPlaceholder')"
        >
          <el-option v-for="opt in execResultOptions" :key="opt" :label="opt" :value="opt" />
        </el-select>
      </el-form-item>
      <el-form-item :label="t('common.trace')">
        <el-input
          class="query-w-320"
          v-model="execDraft.traceId"
          clearable
          :placeholder="t('observability.execKeywordPlaceholder')"
        />
      </el-form-item>
    </ListPageQueryBar>
    <SplitDetailInspector
      v-model:visible="detailVisible"
      :title="t('observability.execDetailTitle')"
      :raw="detailRow"
      :meta-rows="detailMetaRows"
    >
      <DataState
        inline
        :loading="loadingExec"
        :error="loadExecError"
        :has-data="pagedExec.records.length > 0"
        :on-retry="loadExecutionLogs"
      >
        <el-table
          v-loading="loadingExec"
          :data="pagedExec.records"
          :row-key="(row: Record<string, unknown>) => String(row.id ?? '')"
          highlight-current-row
          stripe
          border
          size="small"
          class="console-table exec-log-table"
          @row-click="openDetail"
        >
          <template #empty>
            <ListEmptyState
              v-if="
                trimmedText(execApplied.operationType) ||
                trimmedText(execApplied.result) ||
                execApplied.traceId.trim()
              "
              filtered
              :filtered-description="
                execApplied.traceId.trim() ? t('observability.execEmptyTrace') : undefined
              "
              @reset="resetFilter"
            />
            <EmptyState
              v-else
              variant="empty"
              :description="t('observability.execEmptyDefault')"
              :image-size="80"
            />
          </template>
          <el-table-column prop="id" label="ID" width="68" />
          <el-table-column
            prop="operationType"
            :label="t('observability.execColOperationType')"
            width="168"
          >
            <template #default="{ row }">
              {{ resolveEnumLabel('operationType', row.operationType) }}
            </template>
          </el-table-column>
          <el-table-column
            prop="operationResult"
            :label="t('observability.execColResult')"
            width="84"
            align="center"
          >
            <template #default="{ row }">
              <StatusTag :value="String(row.operationResult ?? '')" category="operationResult" />
            </template>
          </el-table-column>
          <el-table-column
            prop="operatorId"
            :label="t('observability.execColOperator')"
            width="112"
          >
            <template #default="{ row }">
              <CopyableText
                v-if="row.operatorId"
                :text="String(row.operatorId)"
                :copyable="false"
              />
              <span v-else>{{ row.operatorId }}</span>
            </template>
          </el-table-column>
          <el-table-column
            prop="displaySummary"
            :label="t('observability.execColSummary')"
            min-width="200"
            show-overflow-tooltip
          />
          <el-table-column
            prop="traceId"
            :label="t('observability.execColTrace')"
            width="168"
            show-overflow-tooltip
          >
            <template #default="{ row }">
              <router-link
                v-if="row.traceId"
                class="cell-link"
                :to="{
                  path: '/observability/trace',
                  query: { traceId: String(row.traceId).trim() },
                }"
                @click.stop
              >
                {{ row.traceId }}
              </router-link>
              <span v-else class="cell-empty">—</span>
            </template>
          </el-table-column>
          <DatetimeColumn prop="createdAt" :label="t('observability.execColTime')" width="174" />
          <el-table-column
            :label="t('observability.execColActions')"
            width="184"
            align="center"
            fixed="right"
          >
            <template #default="{ row }">
              <div class="table-actions" @click.stop>
                <RowActions :actions="executionLogRowActions(row)" />
              </div>
            </template>
          </el-table-column>
        </el-table>
      </DataState>
    </SplitDetailInspector>
    <TablePagerBar
      :page="execPage"
      :page-size="execPageSize"
      :total="pagedExec.total"
      @update:page="(p: number) => (execPage = p)"
      @update:page-size="onPageSizeChange"
    />
  </div>
</template>

<script setup lang="ts">
  import StatusTag from '@/components/common/StatusTag.vue'
  import { ref, reactive, computed, onActivated, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { queryExecutionLogs } from '@/api/observabilityQueries'
  import { toPageResult } from '@/api/adapters'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import SplitDetailInspector from '@/components/common/SplitDetailInspector.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useListLoadState } from '@/composables/useListLoadState'
  import DataState from '@/components/common/DataState.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import ListEmptyState from '@/components/common/ListEmptyState.vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import { structuredSummary } from '@/utils/structuredSummary'
  import { uniqueDisplayFieldValues } from '@/utils/queryFormOptions'

  import { useEnumLabel } from '@/composables/useEnumLabel'
  import { trimmedText } from '@/utils/trimmedText'
  import { pickString } from '@/utils/text'

  const { t } = useI18n({ useScope: 'global' })
  const { resolveEnumLabel } = useEnumLabel()

  const tenant = useTenantStore()
  const router = useRouter()
  const route = useRoute()

  const { loading: loadingExec, error: loadExecError, run: runLoadExec } = useListLoadState()
  const { filterBusy, runSearch, runReset, runRefresh } = useListFilterFeedback(loadingExec)
  const execRows = ref<Record<string, unknown>[]>([])
  const execPage = ref(1)
  const execPageSize = ref(15)
  const initialTrace = typeof route.query.traceId === 'string' ? route.query.traceId.trim() : ''
  const execDraft = reactive({ operationType: '', result: '', traceId: initialTrace })
  const execApplied = reactive({ operationType: '', result: '', traceId: initialTrace })

  const detailVisible = ref(false)
  const detailRow = ref<Record<string, unknown> | null>(null)

  const execOperationTypeOptions = computed(() =>
    uniqueDisplayFieldValues(execRows.value, (row) => row.operationType),
  )

  const execResultOptions = computed(() =>
    uniqueDisplayFieldValues(execRows.value, (row) => row.operationResult),
  )

  const filteredExec = computed(() => {
    let rows = execRows.value
    const ot = trimmedText(execApplied.operationType)
    if (ot) rows = rows.filter((x) => String(x.operationType ?? '') === ot)
    const res = trimmedText(execApplied.result)
    if (res) rows = rows.filter((x) => String(x.operationResult ?? '') === res)
    const trimmedTraceId = execApplied.traceId.trim()
    const t = trimmedTraceId.toLowerCase()
    if (t)
      rows = rows.filter((x) =>
        String(x.traceId ?? '')
          .toLowerCase()
          .includes(t),
      )
    return rows
  })

  const pagedExec = computed(() =>
    toPageResult(filteredExec.value, execPage.value, execPageSize.value),
  )

  const detailMetaRows = computed(() => {
    const r = detailRow.value ?? {}
    return [
      { label: t('observability.execMetaOperationType'), value: pickString(r, 'operationType') },
      { label: t('observability.execMetaResult'), value: pickString(r, 'operationResult') },
      { label: t('common.trace'), value: pickString(r, 'traceId') },
    ]
  })

  async function loadExecutionLogs() {
    await runLoadExec(async () => {
      const rows = (await queryExecutionLogs(tenant.tenantId, {
        traceId: execApplied.traceId.trim() || undefined,
        operationType: trimmedText(execApplied.operationType) || undefined,
        operationResult: trimmedText(execApplied.result) || undefined,
      })) as Record<string, unknown>[]
      execRows.value = rows.map((row) => ({
        ...row,
        displaySummary: structuredSummary(row.detailSummary),
      }))
    }).catch(() => {
      execRows.value = []
    })
  }

  async function applyFilter() {
    return runSearch(async () => {
      execApplied.operationType = trimmedText(execDraft.operationType)
      execApplied.result = trimmedText(execDraft.result)
      execApplied.traceId = execDraft.traceId.trim()
      execPage.value = 1
      await loadExecutionLogs()
    })
  }

  async function resetFilter() {
    return runReset(async () => {
      execDraft.operationType = ''
      execDraft.result = ''
      execDraft.traceId = ''
      execApplied.operationType = ''
      execApplied.result = ''
      execApplied.traceId = ''
      execPage.value = 1
      await loadExecutionLogs()
    })
  }

  function onPageSizeChange(s: number) {
    execPageSize.value = s
    execPage.value = 1
  }

  function openDetail(row: Record<string, unknown>) {
    detailRow.value = row
    detailVisible.value = true
  }

  function executionLogRowActions(row: Record<string, unknown>): RowAction[] {
    return [
      {
        key: 'detail',
        label: t('observability.execActionDetail'),
        primary: true,
        onClick: () => openDetail(row),
      },
      ...(row.traceId
        ? [
            {
              key: 'trace',
              label: t('observability.execActionTrace'),
              onClick: () => goTrace(String(row.traceId)),
            } satisfies RowAction,
          ]
        : []),
    ]
  }

  function goTrace(traceId: string) {
    const trimmed = traceId.trim()
    if (!trimmed) return
    void router.push({ path: '/observability/trace', query: { traceId: trimmed } })
  }

  function readRouteTraceId(): string {
    const raw = route.query.traceId
    if (Array.isArray(raw)) return String(raw[0] ?? '').trim()
    return typeof raw === 'string' ? raw.trim() : ''
  }

  function syncTraceFromRoute() {
    if (route.path && route.path !== '/observability/queries') return
    if (route.query.tab && route.query.tab !== 'executionLogs') return
    const nextTrace = readRouteTraceId()
    if (!nextTrace || nextTrace === execApplied.traceId) return
    execDraft.traceId = nextTrace
    execApplied.traceId = nextTrace
    execPage.value = 1
    void loadExecutionLogs()
  }

  onActivated(syncTraceFromRoute)
  watch(() => [route.path, route.query.tab, route.query.traceId], syncTraceFromRoute)

  useTenantReload(() => {
    execPage.value = 1
    detailVisible.value = false
    detailRow.value = null
    void loadExecutionLogs()
  })
</script>

<style scoped>
  .exec-log-table :deep(.el-table__row) {
    cursor: pointer;
  }

  .exec-log-table :deep(.cell-link) {
    font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
    font-size: 12px;
  }
</style>
