<template>
  <PageContainer>
    <PageHeader :title="t('executionLog.title')" />
    <SectionCard>
      <ProTable
        auto-fill-height
        :data="display"
        :loading="tableBlocking"
        :total="total"
        v-model:page="page"
        v-model:page-size="pageSize"
        @change="load"
        :show-pager="true"
        :error="loadError"
        :on-retry="load"
        :has-active-filters="!!(traceApplied || opApplied || opResultApplied)"
        @reset="reset"
      >
        <template #query>
          <ListPageQueryBar
            :filter-busy="queryActionBusy"
            :refresh-busy="loading"
            :disabled="loading"
            @search="onSearch"
            @reset="reset"
            @refresh="() => runRefresh(load)"
          >
            <el-form-item :label="t('executionLog.traceLabel')">
              <el-input
                class="query-w-280"
                v-model="traceDraft"
                clearable
                :placeholder="t('executionLog.tracePlaceholder')"
              />
            </el-form-item>
            <el-form-item :label="t('executionLog.opTypeLabel')">
              <MetaSelect
                class="query-w-200"
                v-model="opDraft"
                clearable
                filterable
                allow-create
                default-first-option
                :placeholder="t('executionLog.opTypePlaceholder')"
                :options="operationTypeOptions"
              />
            </el-form-item>
            <el-form-item :label="t('executionLog.opResultLabel')">
              <MetaSelect
                class="query-w-200"
                v-model="opResultDraft"
                clearable
                filterable
                :placeholder="t('executionLog.opResultPlaceholder')"
                :options="opResultOptions"
              />
            </el-form-item>
            <el-form-item>
              <el-switch v-model="poll" :active-text="t('executionLog.pollLabel')" />
            </el-form-item>
          </ListPageQueryBar>
        </template>
        <DatetimeColumn prop="createdAt" :label="t('executionLog.colTime')" width="164" />
        <el-table-column prop="operationType" :label="t('executionLog.colOpType')" width="172">
          <template #default="{ row }">
            {{ resolveEnumLabel('operationType', row.operationType) }}
          </template>
        </el-table-column>
        <el-table-column
          prop="operationResult"
          :label="t('executionLog.colOpResult')"
          width="120"
          align="center"
        >
          <template #default="{ row }">
            <StatusTag :value="String(row.operationResult ?? '')" category="operationResult" />
          </template>
        </el-table-column>
        <el-table-column prop="operatorId" :label="t('executionLog.colOperator')" min-width="148">
          <template #default="{ row }">
            <div class="cell-stack">
              <CopyableText v-if="row.operatorId" :text="String(row.operatorId)" />
              <span v-else class="cell-empty">—</span>
              <span v-if="row.operatorType" class="cell-sub">{{ row.operatorType }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="traceId" :label="t('executionLog.colTrace')" min-width="168">
          <template #default="{ row }">
            <CopyableText v-if="row.traceId" :text="row.traceId" />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column prop="detailSummary" :label="t('executionLog.colSummary')" min-width="168">
          <template #default="{ row }">
            <JsonPreviewPopover
              v-if="row.detailSummary"
              :data="row.detailSummary"
              :popover-width="640"
            />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
      </ProTable>
    </SectionCard>
  </PageContainer>
</template>

<script setup lang="ts">
  import { computed, onUnmounted, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useRoute } from 'vue-router'

  const { t } = useI18n({ useScope: 'global' })
  const { resolveEnumLabel } = useEnumLabel()
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { usePagedList } from '@/composables/usePagedList'
  import { queryAuditsPage } from '@/api/observabilityQueries'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import { useEnumLabel } from '@/composables/useEnumLabel'
  import PageContainer from '@/components/common/PageContainer.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import JsonPreviewPopover from '@/components/common/JsonPreviewPopover.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import type { ConsoleAuditLogResponse } from '@/types/console-api'
  import { trimmedText } from '@/utils/trimmedText'
  import { STORAGE_KEYS } from '@/constants/storageKeys'
  import { useLocalBooleanPreference } from '@/composables/useLocalPreference'

  const route = useRoute()
  interface ExecutionLogQuery {
    traceId: string
    operationType: string
    operationResult: string
  }
  const {
    loading,
    error: loadError,
    rows: display,
    total,
    pageNo: page,
    pageSize,
    setQuery,
    resetPage,
    load: loadPaged,
  } = usePagedList<ConsoleAuditLogResponse, ExecutionLogQuery>({
    initialQuery: { traceId: '', operationType: '', operationResult: '' },
    initialPageSize: 15,
  })
  const {
    filterBusy: queryActionBusy,
    tableBlocking,
    runSearch,
    runReset,
    runRefresh,
  } = useListFilterFeedback(loading)
  const traceDraft = ref('')
  const opDraft = ref('')
  const opResultDraft = ref('')
  const traceApplied = ref('')
  const opApplied = ref('')
  const opResultApplied = ref('')
  const poll = useLocalBooleanPreference(STORAGE_KEYS.executionLogAutoPoll, false)
  let timer: ReturnType<typeof setInterval> | null = null
  function commitQuery() {
    setQuery({
      traceId: traceApplied.value.trim(),
      operationType: trimmedText(opApplied.value),
      operationResult: trimmedText(opResultApplied.value),
    })
  }

  const { data: metaEnums } = useConsoleMetaEnumsQuery()

  const operationTypeOptions = computed(() => pickMetaEnumGroup(metaEnums.value, 'operationType'))

  const opResultOptions = computed(() => pickMetaEnumGroup(metaEnums.value, 'operationResult'))

  async function onSearch() {
    return runSearch(async () => {
      traceApplied.value = traceDraft.value.trim()
      opApplied.value = trimmedText(opDraft.value)
      opResultApplied.value = trimmedText(opResultDraft.value)
      commitQuery()
      resetPage()
      await load()
    })
  }

  async function reset() {
    return runReset(async () => {
      traceDraft.value = ''
      opDraft.value = ''
      opResultDraft.value = ''
      traceApplied.value = ''
      opApplied.value = ''
      opResultApplied.value = ''
      commitQuery()
      resetPage()
      await load()
    })
  }

  async function load() {
    return loadPaged(
      (ctx) =>
        queryAuditsPage(ctx.tenantId, ctx.pageNo, ctx.pageSize, {
          traceId: ctx.query.traceId.trim() || undefined,
          operationType: trimmedText(ctx.query.operationType) || undefined,
          operationResult: trimmedText(ctx.query.operationResult) || undefined,
        }),
      (response) => {
        display.value = response.items ?? []
        total.value = response.total ?? 0
      },
    )
  }

  watch(poll, (on) => {
    if (timer) {
      clearInterval(timer)
      timer = null
    }
    if (on) {
      timer = setInterval(() => load(), 30_000)
    }
  })

  {
    const q = route.query
    if (q.traceId) {
      traceDraft.value = String(q.traceId)
      traceApplied.value = String(q.traceId)
    }
  }
  commitQuery()

  useTenantReload(load)

  onUnmounted(() => {
    if (timer) clearInterval(timer)
  })
</script>

<style scoped></style>
