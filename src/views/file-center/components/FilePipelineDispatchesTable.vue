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
              @update:model-value="(v) => emit('update:keyword', v)"
            />
          </el-form-item>
        </ListPageQueryBar>
      </template>
      <el-table-column prop="id" :label="t('filePipelineObservability.colId')" width="88" />
      <el-table-column prop="fileId" :label="t('filePipelineObservability.colFileId')" width="88" />
      <el-table-column
        prop="pipelineInstanceId"
        :label="t('filePipelineObservability.colPipeline')"
        width="100"
      />
      <el-table-column
        prop="dispatchStatus"
        :label="t('filePipelineObservability.colStatus')"
        width="120"
      >
        <template #default="{ row }">
          <StatusTag :value="String(row.dispatchStatus ?? '')" category="fileDispatch" />
        </template>
      </el-table-column>
      <el-table-column
        prop="channelCode"
        :label="t('filePipelineObservability.colChannel')"
        min-width="160"
      >
        <template #default="{ row }">
          <CopyableText v-if="row.channelCode" :text="row.channelCode" />
        </template>
      </el-table-column>
      <el-table-column
        prop="dispatchTarget"
        :label="t('filePipelineObservability.colTarget')"
        min-width="160"
      >
        <template #default="{ row }">
          <CopyableText v-if="row.dispatchTarget" :text="row.dispatchTarget" :copyable="false" />
        </template>
      </el-table-column>
      <el-table-column
        prop="dispatchAttempt"
        :label="t('filePipelineObservability.colAttempt')"
        width="70"
        align="right"
      />
      <el-table-column
        prop="receiptStatus"
        :label="t('filePipelineObservability.colReceipt')"
        width="120"
      >
        <template #default="{ row }">
          <StatusTag v-if="row.receiptStatus" :value="row.receiptStatus" category="fileReceipt" />
          <span v-else>—</span>
        </template>
      </el-table-column>
      <el-table-column
        prop="receiptCode"
        :label="t('filePipelineObservability.colReceiptCode')"
        min-width="160"
      >
        <template #default="{ row }">
          <CopyableText v-if="row.receiptCode" :text="row.receiptCode" />
        </template>
      </el-table-column>
      <el-table-column
        prop="externalRequestId"
        :label="t('filePipelineObservability.colExternalReqId')"
        min-width="140"
      >
        <template #default="{ row }">
          <CopyableText v-if="row.externalRequestId" :text="String(row.externalRequestId)" />
          <span v-else>—</span>
        </template>
      </el-table-column>
      <el-table-column
        :label="t('filePipelineObservability.colError')"
        min-width="200"
        show-overflow-tooltip
      >
        <template #default="{ row }">
          <ErrorDetailsText :code="row.errorCode" :message="row.errorMessage" />
        </template>
      </el-table-column>
      <DatetimeColumn
        prop="dispatchedAt"
        :label="t('filePipelineObservability.colDispatchedAt')"
        width="160"
      />
      <DatetimeColumn prop="ackAt" :label="t('filePipelineObservability.colAckAt')" width="160" />
    </ProTable>
  </div>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import type { ConsoleFileDispatchRecordResponse } from '@/types/console-api'
  import ProTable from '@/components/table/ProTable.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import DatetimeColumn from '@/components/common/DatetimeColumn.vue'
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
