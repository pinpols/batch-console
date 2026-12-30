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
      auto-fill-height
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
          <el-form-item :label="t('filePipelineObservability.colFileId')">
            <el-input
              class="query-w-140"
              :model-value="fileId"
              clearable
              :placeholder="t('filePipelineObservability.fileIdPlaceholder')"
              @update:model-value="emit('update:fileId', $event)"
              @keyup.enter="emit('search')"
            />
          </el-form-item>
          <el-form-item :label="t('filePipelineObservability.keywordLabel')">
            <el-input
              class="query-w-280"
              :model-value="keyword"
              clearable
              :placeholder="t('filePipelineObservability.errorsKw')"
              @update:model-value="emit('update:keyword', $event)"
              @keyup.enter="emit('search')"
            />
          </el-form-item>
        </ListPageQueryBar>
      </template>
      <el-table-column prop="id" :label="t('filePipelineObservability.colId')" width="88" />
      <el-table-column prop="fileId" :label="t('filePipelineObservability.colFileId')" width="144">
        <template #default="{ row }">
          <span class="cell-inline-pair mono">
            <router-link
              v-if="row.fileId"
              class="cell-link"
              :to="`/files/list?fileId=${row.fileId}`"
            >
              #{{ row.fileId }}
            </router-link>
            <span v-else class="muted">—</span>
            <router-link
              v-if="row.pipelineInstanceId"
              class="cell-link cell-inline-pair__sub"
              :to="{
                path: '/files/pipeline-obs',
                query: { tab: 'errors', pipelineInstanceId: String(row.pipelineInstanceId) },
              }"
            >
              · P#{{ row.pipelineInstanceId }}
            </router-link>
          </span>
        </template>
      </el-table-column>
      <el-table-column
        prop="recordNo"
        :label="t('filePipelineObservability.colRecordNo')"
        width="68"
        align="right"
      />
      <el-table-column
        prop="errorCode"
        :label="t('filePipelineObservability.colErrorCode')"
        min-width="160"
      >
        <template #default="{ row }">
          <CopyableText v-if="row.errorCode" :text="row.errorCode" />
        </template>
      </el-table-column>
      <el-table-column
        prop="errorStage"
        :label="t('filePipelineObservability.colStage')"
        width="116"
      />
      <el-table-column
        prop="errorMessage"
        :label="t('filePipelineObservability.colErrorMessage')"
        min-width="200"
      >
        <template #default="{ row }">
          <CopyableText v-if="row.errorMessage" :text="row.errorMessage" :copyable="false" />
        </template>
      </el-table-column>
      <el-table-column :label="t('filePipelineObservability.colSkipped')" width="156">
        <template #default="{ row }">
          <el-tag v-if="row.skipped" size="small" type="warning" effect="plain">
            {{ t('filePipelineObservability.tagSkipped')
            }}{{ row.skipAction ? `(${row.skipAction})` : '' }}
          </el-tag>
          <span v-else class="muted">—</span>
        </template>
      </el-table-column>
      <DatetimeColumn prop="createdAt" :label="t('filePipelineObservability.colTime')" />
    </ProTable>
  </div>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import type { ConsoleFileErrorRecordResponse } from '@/types/console-api'
  import ProTable from '@/components/table/ProTable.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import DatetimeColumn from '@/components/common/DatetimeColumn.vue'

  defineProps<{
    rows: ConsoleFileErrorRecordResponse[]
    loading: boolean
    refreshBusy: boolean
    queryActionBusy: boolean
    error: unknown
    onRetry: () => Promise<void>
    hasActiveFilters: boolean
    total: number
    page: number
    pageSize: number
    fileId: string
    keyword: string
  }>()

  const emit = defineEmits<{
    'update:page': [value: number]
    'update:pageSize': [value: number]
    'update:fileId': [value: string]
    'update:keyword': [value: string]
    search: []
    reset: []
    refresh: []
    change: []
  }>()

  const { t } = useI18n({ useScope: 'global' })
</script>
