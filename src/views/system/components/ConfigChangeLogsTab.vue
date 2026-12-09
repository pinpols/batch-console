<template>
  <div>
    <ListPageQueryBar
      :filter-busy="filterBusy"
      :refresh-busy="loadingLogs"
      :disabled="loadingLogs"
      @refresh="() => runRefresh(loadLogs)"
      @search="onSearchLogs"
      @reset="onResetLogs"
    >
      <el-form-item :label="t('configChangeLogsTab.colConfigKey')">
        <el-input
          v-model="keywordDraft"
          class="query-w-220"
          clearable
          :placeholder="t('configChangeLogsTab.keywordPlaceholder')"
        />
      </el-form-item>
      <el-form-item :label="t('configChangeLogsTab.colResult')">
        <el-select
          v-model="resultDraft"
          class="query-w-140"
          clearable
          :placeholder="t('configChangeLogsTab.resultPlaceholder')"
        >
          <el-option :label="t('enum.operationResult.SUCCESS')" value="SUCCESS" />
          <el-option :label="t('enum.operationResult.FAILED')" value="FAILED" />
        </el-select>
      </el-form-item>
    </ListPageQueryBar>
    <DataState
      inline
      :loading="loadingLogs"
      :error="loadLogsError"
      :has-data="pagedLogs.records.length > 0"
      :on-retry="loadLogs"
    >
      <el-table
        v-loading="loadingLogs"
        :data="pagedLogs.records"
        stripe
        border
        size="small"
        class="console-table"
      >
        <template #empty>
          <EmptyState variant="empty" :description="t('common.noData')" :image-size="80" />
        </template>
        <el-table-column prop="id" :label="t('configChangeLogsTab.colId')" width="50" />
        <el-table-column prop="configType" :label="t('configChangeLogsTab.colType')" width="72" />
        <el-table-column
          prop="configKey"
          :label="t('configChangeLogsTab.colConfigKey')"
          min-width="112"
        >
          <template #default="{ row }">
            <CopyableText v-if="row.configKey" :text="String(row.configKey)" />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column prop="versionNo" :label="t('configChangeLogsTab.colVersion')" width="50" />
        <el-table-column
          prop="changeAction"
          :label="t('configChangeLogsTab.colAction')"
          width="72"
        />
        <el-table-column prop="changeResult" :label="t('configChangeLogsTab.colResult')" width="68">
          <template #default="{ row }">
            <StatusTag :value="String(row.changeResult ?? '')" category="operationResult" />
          </template>
        </el-table-column>
        <el-table-column
          prop="operatorType"
          :label="t('configChangeLogsTab.colOperatorType')"
          width="74"
        />
        <el-table-column prop="operatorId" :label="t('configChangeLogsTab.colOperator')" width="86">
          <template #default="{ row }">
            <CopyableText v-if="row.operatorId" :text="String(row.operatorId)" :copyable="false" />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column prop="traceId" :label="t('configChangeLogsTab.colTrace')" width="106">
          <template #default="{ row }">
            <CopyableText v-if="row.traceId" :text="String(row.traceId)" />
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>
        <DatetimeColumn prop="createdAt" :label="t('configChangeLogsTab.colTime')" />
        <el-table-column :label="t('configChangeLogsTab.colSummary')" min-width="106">
          <template #default="{ row }">
            <JsonPreviewPopover
              v-if="row.changeSummaryJson"
              :data="decodeSummary(row.changeSummaryJson)"
            />
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>
      </el-table>
    </DataState>
    <TablePagerBar
      :page="logPage"
      :page-size="logPageSize"
      :total="pagedLogs.total"
      @update:page="(p: number) => (logPage = p)"
      @update:page-size="
        (s: number) => {
          logPageSize = s
          logPage = 1
        }
      "
    />
  </div>
</template>

<script setup lang="ts">
  import { ref, computed, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { listConfigChangeLogs } from '@/api/configReleases'

  const { t } = useI18n({ useScope: 'global' })
  import { toPageResult } from '@/api/adapters'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import DataState from '@/components/common/DataState.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import { useListLoadState } from '@/composables/useListLoadState'
  import DatetimeColumn from '@/components/common/DatetimeColumn.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import JsonPreviewPopover from '@/components/common/JsonPreviewPopover.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { decodeHtmlEntities } from '@/utils/structuredSummary'
  import type { ConsoleConfigChangeLogResponse } from '@/types/console-api'

  const tenant = useTenantStore()
  const { loading: loadingLogs, error: loadLogsError, run: runLoadLogs } = useListLoadState()
  const { filterBusy, runSearch, runReset, runRefresh } = useListFilterFeedback(loadingLogs)
  const logRows = ref<ConsoleConfigChangeLogResponse[]>([])
  const keywordDraft = ref('')
  const resultDraft = ref('')
  const keywordApplied = ref('')
  const resultApplied = ref('')
  const logPage = ref(1)
  const logPageSize = ref(15)
  const filteredLogs = computed(() => {
    const kw = keywordApplied.value.trim().toLowerCase()
    const res = resultApplied.value.trim().toUpperCase()
    return logRows.value.filter((row) => {
      if (res && String(row.changeResult ?? '').toUpperCase() !== res) return false
      if (!kw) return true
      return [row.configKey, row.configType, row.changeAction, row.operatorId]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(kw))
    })
  })
  const pagedLogs = computed(() =>
    toPageResult(filteredLogs.value, logPage.value, logPageSize.value),
  )

  function onSearchLogs() {
    keywordApplied.value = keywordDraft.value
    resultApplied.value = resultDraft.value
    logPage.value = 1
    void runSearch(async () => {})
  }

  function onResetLogs() {
    keywordDraft.value = ''
    resultDraft.value = ''
    keywordApplied.value = ''
    resultApplied.value = ''
    logPage.value = 1
    void runReset(loadLogs)
  }

  function decodeSummary(value: string): string {
    return decodeHtmlEntities(value)
  }

  const loadScope = useTenantRequestScope()
  async function loadLogs() {
    const request = loadScope.begin()
    if (!request.tenantId) return
    await runLoadLogs(
      async () => {
        const data = await listConfigChangeLogs(request.tenantId)
        if (!loadScope.isCurrent(request)) return
        logRows.value = data
      },
      () => loadScope.isCurrent(request),
    ).catch(() => {
      if (!loadScope.isCurrent(request)) return
      logRows.value = []
    })
  }

  watch(
    () => tenant.tenantId,
    () => {
      logRows.value = []
      loadingLogs.value = false
      loadLogsError.value = null
    },
    { flush: 'sync' },
  )
  useTenantReload(() => {
    logPage.value = 1
    void loadLogs()
  })
</script>
