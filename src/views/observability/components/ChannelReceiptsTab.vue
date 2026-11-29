<template>
  <div>
    <ListPageQueryBar
      :filter-busy="filterBusy"
      :refresh-busy="loadingReceipts"
      @search="applyFilter"
      @reset="resetFilter"
      @refresh="() => runRefresh(loadChannelReceipts)"
    >
      <el-form-item :label="t('observability.chanLabel')">
        <el-input
          class="query-w-220"
          v-model="receiptDraft.channelCode"
          clearable
          :placeholder="t('observability.chanPlaceholder')"
        />
      </el-form-item>
      <el-form-item :label="t('observability.chanFileIdLabel')">
        <el-input
          class="query-w-200"
          v-model="receiptDraft.fileId"
          clearable
          :placeholder="t('observability.chanFileIdPlaceholder')"
        />
      </el-form-item>
      <el-form-item :label="t('observability.chanReceiptStatusLabel')">
        <el-select
          class="query-w-180"
          v-model="receiptDraft.status"
          clearable
          filterable
          :placeholder="t('observability.chanReceiptStatusPlaceholder')"
        >
          <el-option v-for="opt in receiptStatusOptions" :key="opt" :label="opt" :value="opt" />
        </el-select>
      </el-form-item>
    </ListPageQueryBar>
    <SplitDetailInspector
      v-model:visible="detailVisible"
      :title="t('observability.chanDetailTitle')"
      :raw="detailRow"
      :meta-rows="detailMetaRows"
    >
      <DataState
        inline
        :loading="loadingReceipts"
        :error="loadReceiptsError"
        :has-data="pagedReceipts.records.length > 0"
        :on-retry="loadChannelReceipts"
      >
        <el-table
          v-loading="loadingReceipts"
          :data="pagedReceipts.records"
          :row-key="(row: Record<string, unknown>) => String(row.id ?? '')"
          highlight-current-row
          stripe
          border
          size="small"
          class="console-table receipt-log-table"
          @row-click="openDetail"
        >
          <template #empty>
            <ListEmptyState
              v-if="
                receiptApplied.channelCode.trim() ||
                receiptApplied.fileId.trim() ||
                trimmedText(receiptApplied.status)
              "
              filtered
              @reset="resetFilter"
            />
            <EmptyState v-else variant="empty" :description="t('common.noData')" :image-size="80" />
          </template>
          <el-table-column prop="id" label="ID" width="80" />
          <el-table-column
            prop="channelCode"
            :label="t('observability.chanColChannel')"
            min-width="160"
            show-overflow-tooltip
          >
            <template #default="{ row }">
              <CopyableText
                v-if="row.channelCode"
                :text="String(row.channelCode)"
                :copyable="false"
              />
              <span v-else>{{ row.channelCode }}</span>
            </template>
          </el-table-column>
          <el-table-column prop="fileId" :label="t('observability.chanColFileId')" width="100">
            <template #default="{ row }">
              <router-link
                v-if="row.fileId"
                class="cell-link"
                :to="`/files/list?fileId=${row.fileId}`"
              >
                {{ row.fileId }}
              </router-link>
              <span v-else class="cell-empty">—</span>
            </template>
          </el-table-column>
          <el-table-column
            prop="dispatchStatus"
            :label="t('observability.chanColDispatchStatus')"
            width="110"
          >
            <template #default="{ row }">
              <StatusTag :value="String(row.dispatchStatus ?? '')" category="fileDispatch" />
            </template>
          </el-table-column>
          <el-table-column
            prop="receiptStatus"
            :label="t('observability.chanColReceiptStatus')"
            width="110"
          >
            <template #default="{ row }">
              <StatusTag :value="String(row.receiptStatus ?? '')" category="fileReceipt" />
            </template>
          </el-table-column>
          <el-table-column
            prop="errorMessage"
            :label="t('observability.chanColError')"
            min-width="250"
            show-overflow-tooltip
          >
            <template #default="{ row }">
              <CopyableText
                v-if="row.errorMessage"
                :text="String(row.errorMessage)"
                :copyable="false"
              />
              <span v-else>{{ row.errorMessage }}</span>
            </template>
          </el-table-column>
          <DatetimeColumn
            prop="dispatchedAt"
            :label="t('observability.chanColDispatchedAt')"
            width="180"
          />
          <el-table-column :label="t('observability.chanColActions')" width="120" fixed="right">
            <template #default="{ row }">
              <div class="table-actions" @click.stop>
                <el-button size="small" plain type="primary" :icon="Eye" @click="openDetail(row)">
                  {{ t('observability.chanActionDetail') }}
                </el-button>
              </div>
            </template>
          </el-table-column>
        </el-table>
      </DataState>
    </SplitDetailInspector>
    <TablePagerBar
      :page="receiptPage"
      :page-size="receiptPageSize"
      :total="pagedReceipts.total"
      @update:page="(p: number) => (receiptPage = p)"
      @update:page-size="onPageSizeChange"
    />
  </div>
</template>

<script setup lang="ts">
  import StatusTag from '@/components/common/StatusTag.vue'
  import { Eye } from '@lucide/vue'
  import { ref, reactive, computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { queryChannelReceipts } from '@/api/observabilityQueries'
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
  import { uniqueDisplayFieldValues } from '@/utils/queryFormOptions'
  import { trimmedText } from '@/utils/trimmedText'

  const { t } = useI18n({ useScope: 'global' })

  const tenant = useTenantStore()
  const {
    loading: loadingReceipts,
    error: loadReceiptsError,
    run: runLoadReceipts,
  } = useListLoadState()
  const { filterBusy, runSearch, runReset, runRefresh } = useListFilterFeedback(loadingReceipts)
  const receiptRows = ref<Record<string, unknown>[]>([])
  const receiptPage = ref(1)
  const receiptPageSize = ref(15)
  const receiptDraft = reactive({ channelCode: '', fileId: '', status: '' })
  const receiptApplied = reactive({ channelCode: '', fileId: '', status: '' })

  const detailVisible = ref(false)
  const detailRow = ref<Record<string, unknown> | null>(null)

  const receiptStatusOptions = computed(() =>
    uniqueDisplayFieldValues(receiptRows.value, (row) => row.receiptStatus),
  )

  const filteredReceipts = computed(() => {
    let rows = receiptRows.value
    const trimmedChannelCode = receiptApplied.channelCode.trim()
    const cc = trimmedChannelCode.toLowerCase()
    if (cc)
      rows = rows.filter((x) =>
        String(x.channelCode ?? '')
          .toLowerCase()
          .includes(cc),
      )
    const fid = receiptApplied.fileId.trim()
    if (fid) rows = rows.filter((x) => String(x.fileId ?? '') === fid)
    const st = trimmedText(receiptApplied.status)
    if (st) rows = rows.filter((x) => String(x.receiptStatus ?? '') === st)
    return rows
  })

  const pagedReceipts = computed(() =>
    toPageResult(filteredReceipts.value, receiptPage.value, receiptPageSize.value),
  )

  const detailMetaRows = computed(() => {
    const r = detailRow.value ?? {}
    return [
      { label: t('observability.chanMetaChannel'), value: pickString(r, 'channelCode') },
      { label: t('observability.chanMetaFileId'), value: pickString(r, 'fileId') },
      { label: t('observability.chanMetaReceiptStatus'), value: pickString(r, 'receiptStatus') },
    ]
  })

  function pickString(row: Record<string, unknown>, key: string): string {
    const v = row[key]
    if (v == null) return ''
    return typeof v === 'string' ? v : String(v)
  }

  async function loadChannelReceipts() {
    await runLoadReceipts(async () => {
      receiptRows.value = (await queryChannelReceipts(tenant.tenantId)) as Record<string, unknown>[]
    }).catch(() => {
      receiptRows.value = []
    })
  }

  function applyFilter() {
    return runSearch(() => {
      receiptApplied.channelCode = receiptDraft.channelCode.trim()
      receiptApplied.fileId = receiptDraft.fileId.trim()
      receiptApplied.status = trimmedText(receiptDraft.status)
      receiptPage.value = 1
    })
  }

  function resetFilter() {
    return runReset(() => {
      receiptDraft.channelCode = ''
      receiptDraft.fileId = ''
      receiptDraft.status = ''
      receiptApplied.channelCode = ''
      receiptApplied.fileId = ''
      receiptApplied.status = ''
      receiptPage.value = 1
    })
  }

  function onPageSizeChange(s: number) {
    receiptPageSize.value = s
    receiptPage.value = 1
  }

  function openDetail(row: Record<string, unknown>) {
    detailRow.value = row
    detailVisible.value = true
  }

  useTenantReload(() => {
    receiptPage.value = 1
    detailVisible.value = false
    detailRow.value = null
    void loadChannelReceipts()
  })
</script>

<style scoped>
  .receipt-log-table :deep(.el-table__row) {
    cursor: pointer;
  }
</style>
