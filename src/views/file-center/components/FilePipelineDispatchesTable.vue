<template>
  <div>
    <el-alert
      v-if="error && rows.length"
      :title="t('filePipelineObservability.recordsLoadFailed')"
      type="warning"
      :closable="false"
      show-icon
    />
    <ProTable
      :data="rows"
      :loading="loading"
      :error="error"
      :on-retry="onRetry"
      :has-active-filters="hasActiveFilters"
      :total="total"
      :page="page"
      :page-size="pageSize"
      @update:page="(v) => emit('update:page', v)"
      @update:page-size="(v) => emit('update:pageSize', v)"
      @reset="emit('reset')"
      @change="emit('change')"
    >
      <template #query>
        <ListPageQueryBar
          :filter-busy="queryActionBusy"
          :refresh-busy="refreshBusy"
          :disabled="refreshBusy"
          @search="emit('search')"
          @reset="emit('reset')"
          @refresh="emit('refresh')"
        >
          <el-form-item :label="t('filePipelineObservability.keywordLabel')">
            <el-input
              class="query-w-280"
              :model-value="keyword"
              clearable
              :placeholder="t('filePipelineObservability.dispatchesKw')"
              @update:model-value="emit('update:keyword', $event)"
            />
          </el-form-item>
        </ListPageQueryBar>
      </template>
      <el-table-column :label="t('filePipelineObservability.colIds')" width="144">
        <template #default="{ row }">
          <span class="cell-inline-pair mono">
            <span>#{{ row.id }}</span>
            <span class="cell-inline-pair__sub">
              · F#{{ row.fileId ?? '—' }} · P#{{ row.pipelineInstanceId ?? '—' }}
            </span>
          </span>
        </template>
      </el-table-column>
      <el-table-column
        prop="dispatchStatus"
        :label="t('filePipelineObservability.colStatus')"
        width="120"
      >
        <template #default="{ row }">
          <StatusTag :value="String(row.dispatchStatus ?? '')" category="fileDispatch" />
        </template>
      </el-table-column>
      <el-table-column :label="t('filePipelineObservability.colChannelTarget')" min-width="156">
        <template #default="{ row }">
          <span class="cell-inline-pair">
            <CopyableText v-if="row.channelCode" :text="row.channelCode" />
            <span v-else>—</span>
            <span
              v-if="row.dispatchTarget"
              class="cell-inline-pair__sub"
              :title="String(row.dispatchTarget)"
            >
              · {{ row.dispatchTarget }}
            </span>
          </span>
        </template>
      </el-table-column>
      <el-table-column
        prop="dispatchAttempt"
        :label="t('filePipelineObservability.colAttempt')"
        width="52"
        align="right"
      />
      <el-table-column :label="t('filePipelineObservability.colReceiptSummary')" min-width="136">
        <template #default="{ row }">
          <span class="cell-inline-pair">
            <StatusTag v-if="row.receiptStatus" :value="row.receiptStatus" category="fileReceipt" />
            <span v-else>—</span>
            <CopyableText
              v-if="row.receiptCode"
              class="cell-inline-pair__sub"
              :text="row.receiptCode"
            />
          </span>
        </template>
      </el-table-column>
      <el-table-column
        prop="externalRequestId"
        :label="t('filePipelineObservability.colExternalReqId')"
        min-width="108"
      >
        <template #default="{ row }">
          <CopyableText v-if="row.externalRequestId" :text="String(row.externalRequestId)" />
          <span v-else>—</span>
        </template>
      </el-table-column>
      <el-table-column
        :label="t('filePipelineObservability.colError')"
        min-width="120"
        show-overflow-tooltip
      >
        <template #default="{ row }">
          <ErrorDetailsText :code="row.errorCode" :message="row.errorMessage" />
        </template>
      </el-table-column>
      <el-table-column :label="t('filePipelineObservability.colDispatchWindow')" min-width="244">
        <template #default="{ row }">
          <span v-if="row.dispatchedAt || row.ackAt" class="cell-inline-pair">
            <span class="cell-inline-pair__main"><DatetimeText :value="row.dispatchedAt" /></span>
            <span v-if="row.ackAt" class="cell-inline-pair__sub"
              >~ <DatetimeText :value="row.ackAt"
            /></span>
          </span>
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
    </ProTable>
  </div>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import type { ConsoleFileDispatchRecordResponse } from '@/types/console-api'
  import ProTable from '@/components/table/ProTable.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import DatetimeText from '@/components/common/DatetimeText.vue'
  import ErrorDetailsText from '@/components/common/ErrorDetailsText.vue'
  import StatusTag from '@/components/common/StatusTag.vue'

  defineProps<{
    rows: ConsoleFileDispatchRecordResponse[]
    loading: boolean
    refreshBusy: boolean
    queryActionBusy: boolean
    error: unknown
    onRetry: () => Promise<void>
    hasActiveFilters: boolean
    total: number
    page: number
    pageSize: number
    keyword: string
  }>()

  const emit = defineEmits<{
    'update:page': [value: number]
    'update:pageSize': [value: number]
    'update:keyword': [value: string]
    search: []
    reset: []
    refresh: []
    change: []
  }>()

  const { t } = useI18n({ useScope: 'global' })
</script>
