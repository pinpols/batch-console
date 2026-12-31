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
          <el-option
            v-for="opt in execOperationTypeOptions"
            :key="opt.value"
            :label="resolveEnumLabel('operationType', opt.value)"
            :value="opt.value"
          />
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
          <el-option
            v-for="opt in execResultOptions"
            :key="opt.value"
            :label="resolveEnumLabel('operationResult', opt.value)"
            :value="opt.value"
          />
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
        :has-data="execRows.length > 0"
        :on-retry="loadExecutionLogs"
      >
        <el-table
          v-loading="loadingExec"
          :data="execRows"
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
          <el-table-column
            prop="operationType"
            :label="t('observability.execColOperationType')"
            width="184"
          >
            <template #default="{ row }">
              {{ resolveEnumLabel('operationType', row.operationType) }}
            </template>
          </el-table-column>
          <el-table-column
            prop="operationResult"
            :label="t('observability.execColResult')"
            width="120"
            align="center"
          >
            <template #default="{ row }">
              <StatusTag :value="String(row.operationResult ?? '')" category="operationResult" />
            </template>
          </el-table-column>
          <el-table-column
            prop="operatorId"
            :label="t('observability.execColOperator')"
            width="124"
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
          <el-table-column :label="t('observability.execColSummary')" min-width="210">
            <template #default="{ row }">
              <TableTextCell
                :text="structuredSummary(row.detailSummary)"
                :title="t('observability.execColSummary')"
              />
            </template>
          </el-table-column>
          <DatetimeColumn prop="createdAt" :label="t('observability.execColTime')" />
          <el-table-column
            :label="t('observability.execColActions')"
            :width="executionLogActionColumnWidth"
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
      :total="execTotal"
      @update:page="onPageChange"
      @update:page-size="onPageSizeChange"
    />
  </div>
</template>

<script setup lang="ts">
  import StatusTag from '@/components/common/StatusTag.vue'
  import { ref, reactive, computed, onActivated, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { queryExecutionLogsPage } from '@/api/observabilityQueries'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import SplitDetailInspector from '@/components/common/SplitDetailInspector.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import TableTextCell from '@/components/common/TableTextCell.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { usePagedList } from '@/composables/usePagedList'
  import DataState from '@/components/common/DataState.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import ListEmptyState from '@/components/common/ListEmptyState.vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import { estimateRowActionsColumnWidthForLabels } from '@/components/common/rowActions'
  import { structuredSummary } from '@/utils/structuredSummary'

  import { useEnumLabel } from '@/composables/useEnumLabel'
  import { trimmedText } from '@/utils/trimmedText'
  import { pickString } from '@/utils/text'
  import { readQueryText } from '@/utils/queryValue'

  const { t } = useI18n({ useScope: 'global' })
  const { resolveEnumLabel } = useEnumLabel()

  const tenant = useTenantStore()
  const router = useRouter()
  const route = useRoute()

  interface ExecLogQuery {
    operationType: string
    result: string
    traceId: string
  }
  const {
    loading: loadingExec,
    error: loadExecError,
    rows: execRows,
    total: execTotal,
    pageNo: execPage,
    pageSize: execPageSize,
    setQuery,
    resetPage,
    changePageSize,
    load: loadPaged,
  } = usePagedList<Record<string, unknown>, ExecLogQuery>({
    initialQuery: { operationType: '', result: '', traceId: '' },
  })
  const { filterBusy, runSearch, runReset, runRefresh } = useListFilterFeedback(loadingExec)
  const initialTrace = readQueryText(route.query.traceId)
  const execDraft = reactive({ operationType: '', result: '', traceId: initialTrace })
  const execApplied = reactive({ operationType: '', result: '', traceId: initialTrace })

  const detailVisible = ref(false)
  const detailRow = ref<Record<string, unknown> | null>(null)

  const { data: metaEnums } = useConsoleMetaEnumsQuery()

  const execOperationTypeOptions = computed(() =>
    pickMetaEnumGroup(metaEnums.value, 'operationType'),
  )

  const execResultOptions = computed(() => pickMetaEnumGroup(metaEnums.value, 'operationResult'))

  const detailMetaRows = computed(() => {
    const r = detailRow.value ?? {}
    return [
      { label: t('observability.execMetaOperationType'), value: pickString(r, 'operationType') },
      { label: t('observability.execMetaResult'), value: pickString(r, 'operationResult') },
      { label: t('common.trace'), value: pickString(r, 'traceId') },
    ]
  })

  async function loadExecutionLogs(): Promise<boolean> {
    setQuery({
      operationType: trimmedText(execApplied.operationType),
      result: trimmedText(execApplied.result),
      traceId: execApplied.traceId.trim(),
    })
    return loadPaged(
      (ctx) =>
        queryExecutionLogsPage(ctx.tenantId, ctx.pageNo, ctx.pageSize, {
          traceId: ctx.query.traceId || undefined,
          operationType: ctx.query.operationType || undefined,
          operationResult: ctx.query.result || undefined,
        }),
      (resp) => {
        const items = (resp.items ?? []) as Record<string, unknown>[]
        execRows.value = items
        execTotal.value = Number(resp.total ?? items.length)
      },
      { rethrow: false, clearOnError: true },
    )
  }

  async function applyFilter() {
    return runSearch(async () => {
      execApplied.operationType = trimmedText(execDraft.operationType)
      execApplied.result = trimmedText(execDraft.result)
      execApplied.traceId = execDraft.traceId.trim()
      resetPage()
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
      resetPage()
      await loadExecutionLogs()
    })
  }

  function onPageChange(p: number) {
    execPage.value = p
    void loadExecutionLogs()
  }

  function onPageSizeChange(s: number) {
    changePageSize(s)
    void loadExecutionLogs()
  }

  function openDetail(row: Record<string, unknown>) {
    detailRow.value = row
    detailVisible.value = true
  }

  const executionLogActionColumnWidth = computed(() =>
    estimateRowActionsColumnWidthForLabels(
      [t('observability.execActionDetail'), t('observability.execActionTrace')],
      {
        minWidth: 192,
        moreLabel: t('rowActions.more'),
      },
    ),
  )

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

  let lastRouteTraceId = initialTrace
  let lastLoadedTenantId = ''

  function syncTraceFromRoute() {
    if (route.path && route.path !== '/observability/queries') return
    if (route.query.tab && route.query.tab !== 'executionLogs') return
    const nextTrace = readQueryText(route.query.traceId)
    if (nextTrace === lastRouteTraceId) return
    lastRouteTraceId = nextTrace
    execDraft.traceId = nextTrace
    execApplied.traceId = nextTrace
    resetPage()
    // 租户切换阶段路由先剥离旧 traceId，避免对原租户多发一次无效请求
    if (tenant.tenantSwitching || Boolean(tenant.tenantSwitchError)) return
    void loadExecutionLogs()
  }

  onActivated(syncTraceFromRoute)
  watch(() => [route.path, route.query.tab, route.query.traceId], syncTraceFromRoute)

  useTenantReload(() => {
    const tenantChanged = Boolean(lastLoadedTenantId) && lastLoadedTenantId !== tenant.tenantId
    lastLoadedTenantId = tenant.tenantId
    if (tenantChanged) {
      execDraft.traceId = ''
      execApplied.traceId = ''
      lastRouteTraceId = ''
    }
    resetPage()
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
