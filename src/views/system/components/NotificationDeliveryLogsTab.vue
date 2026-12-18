<template>
  <ProTable
    :data="pagedDeliveryLogs"
    :loading="loadingLogs"
    :error="loadLogsError"
    :on-retry="loadDeliveryLogs"
    :total="filteredDeliveryLogs.length"
    v-model:page="logPage"
    v-model:page-size="logPageSize"
    @change="() => {}"
    :has-active-filters="hasActiveLogFilters"
    @reset="resetLogFilter"
  >
    <template v-if="!hasActiveLogFilters" #empty>
      <EmptyState
        :description="t('notificationDeliveryLogsTab.emptyDescription')"
        :image-size="80"
      />
    </template>
    <template #query>
      <ListPageQueryBar
        :filter-busy="filterBusy"
        :refresh-busy="loadingLogs"
        @search="applyLogFilter"
        @reset="resetLogFilter"
        @refresh="() => runRefresh(loadDeliveryLogs)"
      >
        <el-form-item :label="t('notificationDeliveryLogsTab.kwLabel')">
          <el-input
            class="query-w-260"
            v-model="logFilterDraft.keyword"
            clearable
            :placeholder="t('notificationDeliveryLogsTab.kwPlaceholder')"
          />
        </el-form-item>
        <el-form-item :label="t('notificationDeliveryLogsTab.statusLabel')">
          <MetaSelect
            class="query-w-180"
            v-model="logFilterDraft.status"
            clearable
            :placeholder="t('notificationDeliveryLogsTab.statusPlaceholder')"
            :options="deliveryStatusOptions"
          />
        </el-form-item>
      </ListPageQueryBar>
    </template>
    <el-table-column prop="id" :label="t('notificationDeliveryLogsTab.colId')" width="64">
      <template #default="{ row }">{{ row.id ?? '—' }}</template>
    </el-table-column>
    <el-table-column
      prop="channelCode"
      :label="t('notificationDeliveryLogsTab.colChannelCode')"
      width="128"
    >
      <template #default="{ row }">
        <CopyableText
          v-if="row.channelCode != null && String(row.channelCode) !== ''"
          :text="String(row.channelCode)"
        />
        <span v-else>{{ row.channelCode ?? '—' }}</span>
      </template>
    </el-table-column>
    <el-table-column
      prop="eventType"
      :label="t('notificationDeliveryLogsTab.colEventType')"
      width="160"
    >
      <template #default="{ row }">
        <CopyableText v-if="row.eventType" :text="String(row.eventType)" />
        <span v-else class="cell-empty">—</span>
      </template>
    </el-table-column>
    <el-table-column
      prop="deliveryStatus"
      :label="t('notificationDeliveryLogsTab.colStatus')"
      width="120"
    >
      <template #default="{ row }">
        <StatusTag
          v-if="row.deliveryStatus"
          :value="String(row.deliveryStatus)"
          category="deliveryStatus"
        />
        <span v-else class="cell-empty">—</span>
      </template>
    </el-table-column>
    <el-table-column
      prop="attempt"
      :label="t('notificationDeliveryLogsTab.colAttempts')"
      width="84"
    >
      <template #default="{ row }">{{ row.attempt ?? '—' }}</template>
    </el-table-column>
    <el-table-column
      prop="errorMessage"
      :label="t('notificationDeliveryLogsTab.colError')"
      min-width="200"
    >
      <template #default="{ row }">
        <CopyableText v-if="row.errorMessage" :text="String(row.errorMessage)" :copyable="false" />
        <span v-else class="cell-empty">—</span>
      </template>
    </el-table-column>
    <DatetimeColumn
      prop="createdAt"
      :label="t('notificationDeliveryLogsTab.colTime')"
      width="174"
    />
  </ProTable>
</template>

<script setup lang="ts">
  import CopyableText from '@/components/common/CopyableText.vue'
  import { ref, reactive, computed, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { listNotificationDeliveryLogs } from '@/api/notifications'

  const { t } = useI18n({ useScope: 'global' })
  import { toPageResult } from '@/api/adapters'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import ProTable from '@/components/table/ProTable.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import DatetimeColumn from '@/components/common/DatetimeColumn.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useListLoadState } from '@/composables/useListLoadState'
  import EmptyState from '@/components/common/EmptyState.vue'
  import { trimmedText } from '@/utils/trimmedText'

  const tenant = useTenantStore()
  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  const deliveryStatusOptions = computed(() => pickMetaEnumGroup(metaEnums.value, 'deliveryStatus'))

  const { loading: loadingLogs, error: loadLogsError, run: runLoadLogs } = useListLoadState()
  const { filterBusy, runSearch, runReset, runRefresh } = useListFilterFeedback(loadingLogs)
  const deliveryLogs = ref<Record<string, unknown>[]>([])
  const logPage = ref(1)
  const logPageSize = ref(15)
  const logFilterDraft = reactive({ keyword: '', status: '' })
  const logFilterApplied = reactive({ keyword: '', status: '' })
  const hasActiveLogFilters = computed(
    () => !!logFilterApplied.keyword.trim() || !!trimmedText(logFilterApplied.status),
  )

  const loadScope = useTenantRequestScope()
  async function loadDeliveryLogs() {
    const request = loadScope.begin()
    if (!request.tenantId) return
    await runLoadLogs(
      async () => {
        const data = await listNotificationDeliveryLogs(request.tenantId)
        if (!loadScope.isCurrent(request)) return
        deliveryLogs.value = Array.isArray(data) ? (data as Record<string, unknown>[]) : []
      },
      () => loadScope.isCurrent(request),
    ).catch(() => {
      if (!loadScope.isCurrent(request)) return
      deliveryLogs.value = []
    })
  }

  function normalize(s: unknown) {
    return String(s ?? '')
      .trim()
      .toLowerCase()
  }

  const filteredDeliveryLogs = computed(() => {
    const k = normalize(logFilterApplied.keyword)
    const s = normalize(logFilterApplied.status)
    const list = Array.isArray(deliveryLogs.value) ? deliveryLogs.value : []
    return list.filter((row) => {
      const okStatus = !s ? true : normalize(row.deliveryStatus) === s
      if (!okStatus) return false
      if (!k) return true
      const hay = `${row.eventType ?? ''} ${row.channelCode ?? ''}`.toLowerCase()
      return hay.includes(k)
    })
  })

  const pagedDeliveryLogs = computed(
    () => toPageResult(filteredDeliveryLogs.value, logPage.value, logPageSize.value).records,
  )

  function applyLogFilter() {
    return runSearch(() => {
      logFilterApplied.keyword = logFilterDraft.keyword.trim()
      logFilterApplied.status = trimmedText(logFilterDraft.status)
      logPage.value = 1
    })
  }

  function resetLogFilter() {
    return runReset(() => {
      logFilterDraft.keyword = ''
      logFilterDraft.status = ''
      logFilterApplied.keyword = ''
      logFilterApplied.status = ''
      logPage.value = 1
    })
  }

  watch(
    () => tenant.tenantId,
    () => {
      deliveryLogs.value = []
      loadingLogs.value = false
      loadLogsError.value = null
    },
    { flush: 'sync' },
  )
  useTenantReload(() => {
    logPage.value = 1
    void loadDeliveryLogs()
  })
</script>
