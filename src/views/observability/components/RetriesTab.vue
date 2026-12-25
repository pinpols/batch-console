<template>
  <div>
    <ListPageQueryBar
      :filter-busy="filterBusy"
      :refresh-busy="loadingRetry"
      @search="applyFilter"
      @reset="resetFilter"
      @refresh="() => runRefresh(loadRetries)"
    >
      <el-form-item :label="t('observability.retryRelatedTypeLabel')">
        <el-select
          class="query-w-180"
          v-model="retryDraft.relatedType"
          clearable
          filterable
          :placeholder="t('observability.retryRelatedTypePlaceholder')"
        >
          <el-option v-for="opt in retryRelatedTypeOptions" :key="opt" :label="opt" :value="opt" />
        </el-select>
      </el-form-item>
      <el-form-item :label="t('observability.retryRelatedIdLabel')">
        <el-input
          class="query-w-200"
          v-model="retryDraft.relatedId"
          clearable
          :placeholder="t('observability.retryRelatedIdPlaceholder')"
        />
      </el-form-item>
      <el-form-item :label="t('observability.retryStatusLabel')">
        <el-select
          class="query-w-180"
          v-model="retryDraft.status"
          clearable
          filterable
          :placeholder="t('observability.retryStatusPlaceholder')"
        >
          <el-option v-for="opt in retryStatusOptions" :key="opt" :label="opt" :value="opt" />
        </el-select>
      </el-form-item>
    </ListPageQueryBar>
    <SplitDetailInspector
      v-model:visible="detailVisible"
      :title="t('observability.retryDetailTitle')"
      :raw="detailRow"
      :meta-rows="detailMetaRows"
    >
      <DataState
        inline
        :loading="loadingRetry"
        :error="loadRetryError"
        :has-data="retryRows.length > 0"
        :on-retry="loadRetries"
      >
        <el-table
          v-loading="loadingRetry"
          :data="retryRows"
          :row-key="(row: ConsoleRetryScheduleResponse) => String(row.id ?? '')"
          highlight-current-row
          stripe
          border
          size="small"
          class="console-table retry-log-table"
          @row-click="(row: ConsoleRetryScheduleResponse) => openDetail(row)"
        >
          <template #empty>
            <ListEmptyState
              v-if="
                trimmedText(retryApplied.relatedType) ||
                retryApplied.relatedId.trim() ||
                trimmedText(retryApplied.status)
              "
              filtered
              @reset="resetFilter"
            />
            <EmptyState v-else variant="empty" :description="t('common.noData')" :image-size="80" />
          </template>
          <el-table-column
            prop="relatedType"
            :label="t('observability.retryColRelatedType')"
            width="164"
          >
            <template #default="{ row }">
              <span class="cell-inline-pair">
                <span class="cell-inline-pair__main">{{ row.relatedType || '—' }}</span>
                <span v-if="row.relatedId != null" class="cell-inline-pair__sub mono"
                  >· #{{ row.relatedId }}</span
                >
              </span>
            </template>
          </el-table-column>
          <el-table-column
            prop="retryStatus"
            :label="t('observability.retryColStatus')"
            width="124"
          >
            <template #default="{ row }">
              <el-tag
                v-if="row.retryStatus"
                size="small"
                effect="plain"
                :type="retryStatusTagType(row.retryStatus)"
              >
                {{ resolveEnumLabel('retryScheduleStatus', row.retryStatus) }}
              </el-tag>
              <span v-else class="cell-empty">—</span>
            </template>
          </el-table-column>
          <el-table-column
            :label="`${t('observability.retryColRetryCount')} / ${t('observability.retryColMaxRetry')}`"
            width="176"
            align="right"
          >
            <template #default="{ row }">
              <span class="cell-metric-pair">
                <span class="cell-metric-pair__primary">{{ row.retryCount ?? 0 }}</span>
                <span class="cell-metric-pair__sep">/</span>
                <span class="cell-metric-pair__secondary">{{ row.maxRetryCount ?? '—' }}</span>
              </span>
            </template>
          </el-table-column>
          <el-table-column
            prop="lastErrorMessage"
            :label="t('observability.chanColError')"
            min-width="240"
          >
            <template #default="{ row }">
              <CopyableText
                v-if="row.lastErrorCode || row.lastErrorMessage"
                :text="formatRetryError(row as ConsoleRetryScheduleResponse)"
                :copyable="false"
              />
              <span v-else class="cell-empty">—</span>
            </template>
          </el-table-column>
          <DatetimeColumn
            prop="nextRetryAt"
            :label="t('observability.retryColNextRetry')"
            width="164"
          />
          <el-table-column :label="t('observability.retryColActions')" width="100" fixed="right">
            <template #default="{ row }">
              <div class="table-actions" @click.stop>
                <el-button
                  size="small"
                  plain
                  type="primary"
                  :icon="Eye"
                  @click="openDetail(row as ConsoleRetryScheduleResponse)"
                >
                  {{ t('observability.retryActionDetail') }}
                </el-button>
              </div>
            </template>
          </el-table-column>
        </el-table>
      </DataState>
    </SplitDetailInspector>
    <TablePagerBar
      :page="retryPage"
      :page-size="retryPageSize"
      :total="retryTotal"
      @update:page="onPageChange"
      @update:page-size="onPageSizeChange"
    />
  </div>
</template>

<script setup lang="ts">
  import { Eye } from '@lucide/vue'
  import { ref, reactive, computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useEnumLabel } from '@/composables/useEnumLabel'
  import { queryRetriesPage } from '@/api/observabilityQueries'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import SplitDetailInspector from '@/components/common/SplitDetailInspector.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { usePagedList } from '@/composables/usePagedList'
  import CopyableText from '@/components/common/CopyableText.vue'
  import DatetimeColumn from '@/components/common/DatetimeColumn.vue'
  import DataState from '@/components/common/DataState.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import ListEmptyState from '@/components/common/ListEmptyState.vue'
  import type { ConsoleRetryScheduleResponse } from '@/types/console-api'
  import { uniqueDisplayFieldValues } from '@/utils/queryFormOptions'
  import { trimmedText } from '@/utils/trimmedText'

  const { t } = useI18n({ useScope: 'global' })
  const { resolveEnumLabel } = useEnumLabel({ emptyText: '—' })

  const tenant = useTenantStore()
  interface RetryQuery {
    relatedType: string
    relatedId: string
    status: string
  }
  const {
    loading: loadingRetry,
    error: loadRetryError,
    rows: retryRows,
    total: retryTotal,
    pageNo: retryPage,
    pageSize: retryPageSize,
    setQuery,
    resetPage,
    changePageSize,
    load: loadPaged,
  } = usePagedList<ConsoleRetryScheduleResponse, RetryQuery>({
    initialQuery: { relatedType: '', relatedId: '', status: '' },
  })
  const { filterBusy, runSearch, runReset, runRefresh } = useListFilterFeedback(loadingRetry)
  const retryDraft = reactive({ relatedType: '', relatedId: '', status: '' })
  const retryApplied = reactive({ relatedType: '', relatedId: '', status: '' })

  const detailVisible = ref(false)
  const detailRow = ref<ConsoleRetryScheduleResponse | null>(null)

  const retryRelatedTypeOptions = computed(() =>
    uniqueDisplayFieldValues(retryRows.value, (row) => row.relatedType),
  )

  const retryStatusOptions = computed(() =>
    uniqueDisplayFieldValues(retryRows.value, (row) => row.retryStatus),
  )

  const detailMetaRows = computed(() => {
    const r = detailRow.value
    if (!r) return []
    return [
      { label: t('observability.retryMetaRelatedType'), value: r.relatedType ?? '' },
      { label: t('observability.retryMetaRelatedId'), value: String(r.relatedId ?? '') },
      { label: t('observability.retryMetaStatus'), value: r.retryStatus ?? '' },
    ]
  })

  async function loadRetries(): Promise<boolean> {
    if (!tenant.tenantId) {
      retryRows.value = []
      retryTotal.value = 0
    }
    setQuery({ ...retryApplied })
    return loadPaged(
      (ctx) =>
        queryRetriesPage(ctx.tenantId, ctx.pageNo, ctx.pageSize, {
          relatedType: trimmedText(ctx.query.relatedType) || undefined,
          relatedId: ctx.query.relatedId.trim() || undefined,
          retryStatus: trimmedText(ctx.query.status) || undefined,
        }),
      (resp) => {
        retryRows.value = (resp.items ?? []) as ConsoleRetryScheduleResponse[]
        retryTotal.value = Number(resp.total ?? retryRows.value.length)
      },
      {
        clearOnError: true,
        rethrow: false,
      },
    )
  }

  function applyFilter() {
    return runSearch(async () => {
      retryApplied.relatedType = trimmedText(retryDraft.relatedType)
      retryApplied.relatedId = retryDraft.relatedId.trim()
      retryApplied.status = trimmedText(retryDraft.status)
      resetPage()
      return await loadRetries()
    })
  }

  function resetFilter() {
    return runReset(async () => {
      retryDraft.relatedType = ''
      retryDraft.relatedId = ''
      retryDraft.status = ''
      retryApplied.relatedType = ''
      retryApplied.relatedId = ''
      retryApplied.status = ''
      resetPage()
      return await loadRetries()
    })
  }

  function onPageChange(p: number) {
    retryPage.value = p
    void loadRetries()
  }

  function onPageSizeChange(s: number) {
    changePageSize(s)
    void loadRetries()
  }

  function retryStatusTagType(
    status: string | null | undefined,
  ): 'success' | 'warning' | 'danger' | 'info' | 'primary' {
    const normalized = String(status ?? '').toUpperCase()
    if (normalized === 'SUCCEEDED' || normalized === 'COMPLETED') return 'success'
    if (normalized === 'FAILED' || normalized === 'EXHAUSTED' || normalized === 'DEAD') {
      return 'danger'
    }
    if (normalized === 'PENDING' || normalized === 'SCHEDULED' || normalized === 'WAITING') {
      return 'warning'
    }
    if (normalized === 'RUNNING' || normalized === 'RETRYING') return 'primary'
    return 'info'
  }

  function formatRetryError(row: ConsoleRetryScheduleResponse): string {
    const code = trimmedText(row.lastErrorCode)
    const msg = trimmedText(row.lastErrorMessage)
    if (code && msg) return `[${code}] ${msg}`
    return code || msg
  }

  function openDetail(row: ConsoleRetryScheduleResponse) {
    detailRow.value = row
    detailVisible.value = true
  }

  useTenantReload(() => {
    resetPage()
    detailVisible.value = false
    detailRow.value = null
    void loadRetries()
  })
</script>

<style scoped>
  .retry-log-table :deep(.el-table__row) {
    cursor: pointer;
  }
</style>
