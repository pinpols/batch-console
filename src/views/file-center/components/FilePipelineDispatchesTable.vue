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
      :data="filteredRows"
      :loading="loading"
      :error="error"
      :on-retry="onRetry"
      :has-active-filters="hasActiveFilters || deliveryFilter !== 'all'"
      :total="total"
      auto-fill-height
      :page="page"
      :page-size="pageSize"
      @update:page="(v) => emit('update:page', v)"
      @update:page-size="(v) => emit('update:pageSize', v)"
      @reset="onResetAll"
      @change="emit('change')"
    >
      <template #query>
        <ListPageQueryBar
          :filter-busy="queryActionBusy"
          :refresh-busy="refreshBusy"
          :disabled="refreshBusy"
          @search="emit('search')"
          @reset="onResetAll"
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
          <el-form-item :label="t('fourLayer.colDeliveryAck')">
            <el-segmented v-model="deliveryFilter" size="small" :options="deliveryFilterOptions" />
          </el-form-item>
          <el-form-item :label="t('filePipelineObservability.keywordLabel')">
            <el-input
              class="query-w-260"
              :model-value="keyword"
              clearable
              :placeholder="t('filePipelineObservability.dispatchesKw')"
              @update:model-value="emit('update:keyword', $event)"
              @keyup.enter="emit('search')"
            />
          </el-form-item>
        </ListPageQueryBar>
      </template>
      <el-table-column :label="t('filePipelineObservability.colIds')" width="156">
        <template #default="{ row }">
          <span class="cell-inline-pair mono">
            <span>#{{ row.id }}</span>
            <span class="cell-inline-pair__sub">
              ·
              <router-link
                v-if="row.fileId"
                class="cell-link"
                :to="`/files/list?fileId=${row.fileId}`"
              >
                F#{{ row.fileId }}
              </router-link>
              <template v-else>F#—</template>
              ·
              <router-link
                v-if="row.pipelineInstanceId"
                class="cell-link"
                :to="{
                  path: '/files/pipeline-obs',
                  query: { tab: 'dispatches', pipelineInstanceId: String(row.pipelineInstanceId) },
                }"
              >
                P#{{ row.pipelineInstanceId }}
              </router-link>
              <template v-else>P#—</template>
            </span>
          </span>
        </template>
      </el-table-column>
      <el-table-column
        prop="dispatchStatus"
        :label="t('filePipelineObservability.colStatus')"
        :width="COL_WIDTH.STATUS_LG"
      >
        <template #default="{ row }">
          <StatusTag :value="String(row.dispatchStatus ?? '')" category="fileDispatch" />
        </template>
      </el-table-column>
      <el-table-column :label="t('filePipelineObservability.colChannelTarget')" min-width="120">
        <template #default="{ row }">
          <span class="cell-inline-pair">
            <CopyableText v-if="row.channelCode" :text="row.channelCode" />
            <span v-else class="cell-empty">—</span>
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
        width="48"
        align="right"
      />
      <el-table-column :label="t('fourLayer.colDeliveryAck')" width="132">
        <template #default="{ row }">
          <span class="cell-inline-pair">
            <el-tooltip
              v-if="deliveryAckOf(row).hintKey"
              :content="t(deliveryAckOf(row).hintKey ?? '')"
              placement="top"
              :trigger-keys="[]"
            >
              <el-tag size="small" :type="deliveryTagType(deliveryAckOf(row).tone)" effect="light">
                {{ t(deliveryAckOf(row).statusTextKey) }}
              </el-tag>
            </el-tooltip>
            <el-tag
              v-else
              size="small"
              :type="deliveryTagType(deliveryAckOf(row).tone)"
              effect="light"
            >
              {{ t(deliveryAckOf(row).statusTextKey) }}
            </el-tag>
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
        width="104"
      >
        <template #default="{ row }">
          <CopyableText v-if="row.externalRequestId" :text="String(row.externalRequestId)" />
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
      <el-table-column
        :label="t('filePipelineObservability.colError')"
        min-width="110"
        show-overflow-tooltip
      >
        <template #default="{ row }">
          <ErrorDetailsText :code="row.errorCode" :message="row.errorMessage" />
        </template>
      </el-table-column>
      <el-table-column :label="t('filePipelineObservability.colDispatchWindow')" width="240">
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
  import { COL_WIDTH } from '@/constants/tableColumns'
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useRoute } from 'vue-router'
  import type { ConsoleFileDispatchRecordResponse } from '@/types/console-api'
  import { resolveDeliveryAckDimension, type FourLayerTone } from '@/utils/fourLayerStatus'
  import ProTable from '@/components/table/ProTable.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import DatetimeText from '@/components/common/DatetimeText.vue'
  import ErrorDetailsText from '@/components/common/ErrorDetailsText.vue'
  import StatusTag from '@/components/common/StatusTag.vue'

  const props = defineProps<{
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
    fileId: string
    keyword: string
    deliveryFilter?: 'all' | 'sentPending' | 'acked' | 'failed'
  }>()

  const emit = defineEmits<{
    'update:page': [value: number]
    'update:pageSize': [value: number]
    'update:fileId': [value: string]
    'update:keyword': [value: string]
    'update:deliveryFilter': [value: 'all' | 'sentPending' | 'acked' | 'failed']
    search: []
    reset: []
    refresh: []
    change: []
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const route = useRoute()

  type DeliveryFilter = 'all' | 'sentPending' | 'acked' | 'failed'
  function resolveInitialDeliveryFilter(): DeliveryFilter {
    const dispatchStatus = String(route?.query?.dispatchStatus ?? '').toUpperCase()
    const receiptStatus = String(route?.query?.receiptStatus ?? '').toUpperCase()
    if (dispatchStatus === 'SENT' && receiptStatus === 'PENDING') return 'sentPending'
    if (dispatchStatus === 'ACKED' || receiptStatus === 'SUCCESS') return 'acked'
    if (dispatchStatus === 'FAILED' || receiptStatus === 'FAILED') return 'failed'
    return 'all'
  }
  const internalDeliveryFilter = ref<DeliveryFilter>(
    props.deliveryFilter ?? resolveInitialDeliveryFilter(),
  )
  const deliveryFilter = computed<DeliveryFilter>({
    get: () => props.deliveryFilter ?? internalDeliveryFilter.value,
    set: (val) => {
      internalDeliveryFilter.value = val
      emit('update:deliveryFilter', val)
    },
  })
  watch(
    () => [route?.query?.dispatchStatus, route?.query?.receiptStatus],
    () => {
      if (props.deliveryFilter !== undefined) return
      const next = resolveInitialDeliveryFilter()
      if (next !== 'all') {
        internalDeliveryFilter.value = next
      }
    },
  )

  const deliveryFilterOptions = computed(() => [
    { label: t('fourLayer.filterAll'), value: 'all' },
    { label: t('fourLayer.filterSentPendingAck'), value: 'sentPending' },
    { label: t('fourLayer.filterAcked'), value: 'acked' },
    { label: t('fourLayer.filterFailed'), value: 'failed' },
  ])

  function deliveryAckOf(row: { dispatchStatus?: string | null; receiptStatus?: string | null }) {
    return resolveDeliveryAckDimension(row.dispatchStatus, row.receiptStatus, true)
  }

  function deliveryTagType(
    tone: FourLayerTone,
  ): 'success' | 'warning' | 'danger' | 'primary' | 'info' {
    if (tone === 'info') return 'primary'
    if (tone === 'muted') return 'info'
    return tone
  }

  // O2: 当由父级通过后端分页参数（dispatchStatus/receiptStatus）控制筛选时，直接展示服务端返回的当前页，不再二次截断
  const filteredRows = computed(() => {
    if (props.deliveryFilter !== undefined || deliveryFilter.value === 'all') return props.rows
    return props.rows.filter((row) => {
      const key = deliveryAckOf(row).statusTextKey
      if (deliveryFilter.value === 'sentPending') return key === 'fourLayer.deliverySentPendingAck'
      if (deliveryFilter.value === 'acked') return key === 'fourLayer.deliveryAcked'
      if (deliveryFilter.value === 'failed') return key === 'fourLayer.deliveryFailed'
      return true
    })
  })

  function onResetAll() {
    if (props.deliveryFilter === undefined) {
      internalDeliveryFilter.value = 'all'
    }
    emit('reset')
  }
</script>
