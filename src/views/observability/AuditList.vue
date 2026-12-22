<template>
  <component :is="embedded ? 'div' : PageContainer" :class="{ 'embedded-tab-pane': embedded }">
    <PageHeader v-if="!embedded">
      <template #actions>
        <el-button :icon="ChartNoAxesCombined" @click="router.push('/observability/usage')">
          {{ t('page.observabilityUsage.title') }}
        </el-button>
        <el-button :icon="ScrollText" @click="router.push('/observability/operation-audits')">
          {{ t('page.observabilityOperationAudits.title') }}
        </el-button>
      </template>
    </PageHeader>

    <SectionCard>
      <ProTable
        :auto-fill-height="!embedded"
        :data="display"
        :loading="tableBlocking"
        :total="total"
        v-model:page="page"
        v-model:page-size="pageSize"
        @change="load"
        :error="loadError"
        :on-retry="load"
        :has-active-filters="
          !!(
            filters.traceId.trim() ||
            trimmedText(filters.operationType) ||
            filters.operatorId.trim() ||
            filters.fileId.trim() ||
            trimmedText(filters.operationResult) ||
            filters.startTime ||
            filters.endTime
          )
        "
        @reset="reset"
      >
        <template #query>
          <ListPageQueryBar
            :filter-busy="queryActionBusy"
            :refresh-busy="loading"
            :disabled="loading"
            @search="search"
            @reset="reset"
            @refresh="() => runRefresh(load)"
          >
            <el-form-item :label="t('auditList.operationTypeLabel')">
              <MetaSelect
                class="query-w-160"
                v-model="filters.operationType"
                clearable
                filterable
                allow-create
                default-first-option
                enum-key="operationType"
                :placeholder="t('auditList.operationTypePlaceholder')"
                :options="operationTypeOptions"
              />
            </el-form-item>
            <el-form-item :label="t('auditList.resultLabel')">
              <MetaSelect
                class="query-w-140"
                v-model="filters.operationResult"
                clearable
                filterable
                enum-key="operationResult"
                :placeholder="t('auditList.resultPlaceholder')"
                :options="operationResultSelectOptions"
              />
            </el-form-item>
            <el-form-item :label="t('auditList.fileIdLabel')">
              <el-input
                class="query-w-140"
                v-model="filters.fileId"
                clearable
                :placeholder="t('auditList.fileIdPlaceholder')"
              />
            </el-form-item>
            <el-form-item :label="t('auditList.timeRangeLabel')">
              <DateRangePresetPicker v-model="timeRange" type="datetimerange" default-preset="7d" />
            </el-form-item>
          </ListPageQueryBar>
        </template>

        <DatetimeColumn prop="createdAt" :label="t('auditList.colTime')" />
        <el-table-column prop="operationType" :label="t('auditList.colOperationType')" width="184">
          <template #default="{ row }">
            {{ resolveEnumLabel('operationType', row.operationType) }}
          </template>
        </el-table-column>
        <el-table-column
          prop="operationResult"
          :label="t('auditList.colOperationResult')"
          width="120"
          align="center"
        >
          <template #default="{ row }">
            <StatusTag :value="String(row.operationResult ?? '')" category="operationResult" />
          </template>
        </el-table-column>
        <el-table-column prop="operatorId" :label="t('auditList.colOperatorId')" min-width="156">
          <template #default="{ row }">
            <span class="cell-inline-pair">
              <CopyableText
                v-if="row.operatorId"
                :text="String(row.operatorId)"
                :copyable="false"
              />
              <span v-else class="cell-empty">—</span>
              <span v-if="row.operatorType" class="cell-inline-pair__sub"
                >· {{ row.operatorType }}</span
              >
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="traceId" :label="t('auditList.colTrace')" min-width="164">
          <template #default="{ row }">
            <CopyableText v-if="row.traceId" :text="row.traceId" />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column prop="detailSummary" :label="t('auditList.colSummary')" min-width="168">
          <template #default="{ row }">
            <JsonPreviewPopover v-if="row.detailSummary" :data="decodeSummary(row.detailSummary)" />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
      </ProTable>
    </SectionCard>
  </component>
</template>

<script setup lang="ts">
  defineProps<{ embedded?: boolean }>()
  import StatusTag from '@/components/common/StatusTag.vue'
  import { computed, reactive, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useRouter } from 'vue-router'
  import { ChartNoAxesCombined, ScrollText } from '@lucide/vue'

  const { t, te } = useI18n({ useScope: 'global' })
  const router = useRouter()

  import { useEnumLabel } from '@/composables/useEnumLabel'

  const { resolveEnumLabel } = useEnumLabel()

  // BE 返回的 detailSummary 是已经 HTML-encode 过的 JSON 字符串(&quot; / &amp; / &lt; / &gt; / &#39;)
  // Vue 模板插值会把它当字面量再次显示,导致用户看到的是 {&quot;bucket&quot;:...} 而不是 {"bucket":...}
  // 在前端解码后交由 JSON 预览组件解析并按层级展示。
  function decodeSummary(raw: unknown): string {
    if (raw == null) return ''
    const s = String(raw)
    if (!s) return ''
    const decodedQuotes = s.replace(/&quot;/g, '"')
    const decodedApostrophes = decodedQuotes.replace(/&#39;/g, "'")
    const decodedLessThan = decodedApostrophes.replace(/&lt;/g, '<')
    const decodedGreaterThan = decodedLessThan.replace(/&gt;/g, '>')
    const decoded = decodedGreaterThan.replace(/&amp;/g, '&')
    return decoded
  }
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { usePagedList } from '@/composables/usePagedList'
  import { queryAuditsPage } from '@/api/observabilityQueries'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import PageContainer from '@/components/common/PageContainer.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import DateRangePresetPicker from '@/components/common/DateRangePresetPicker.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import JsonPreviewPopover from '@/components/common/JsonPreviewPopover.vue'
  import type { ConsoleAuditLogResponse } from '@/types/console-api'
  import { trimmedText } from '@/utils/trimmedText'

  interface AuditListQuery {
    traceId: string
    operationType: string
    operatorId: string
    fileId: string
    operationResult: string
    startTime: string
    endTime: string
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
  } = usePagedList<ConsoleAuditLogResponse, AuditListQuery>({
    initialQuery: {
      traceId: '',
      operationType: '',
      operatorId: '',
      fileId: '',
      operationResult: '',
      startTime: '',
      endTime: '',
    },
    initialPageSize: 15,
  })
  const {
    filterBusy: queryActionBusy,
    tableBlocking,
    runSearch,
    runReset,
    runRefresh,
  } = useListFilterFeedback(loading)
  const timeRange = ref<[string, string] | null>(null)
  const filters = reactive<AuditListQuery>({
    traceId: '',
    operationType: '',
    operatorId: '',
    fileId: '',
    operationResult: '',
    startTime: '',
    endTime: '',
  })

  const { data: metaEnums } = useConsoleMetaEnumsQuery()

  const operationTypeOptions = computed(() => pickMetaEnumGroup(metaEnums.value, 'operationType'))

  const operationResultSelectOptions = computed(() =>
    pickMetaEnumGroup(metaEnums.value, 'operationResult'),
  )

  // 服务端分页 + 服务端筛选:全部维度后端已支持(operationType/result/operatorId/fileId/
  // traceId/时间范围),直接传后端 + 服务端 total/page,不再端上全量聚合 + 当前页局部过滤。
  async function load() {
    // 与原有筛选直接生效行为保持一致：每次请求前冻结当前筛选
    setQuery({ ...filters })
    return loadPaged(
      (ctx) =>
        queryAuditsPage(ctx.tenantId, ctx.pageNo, ctx.pageSize, {
          traceId: ctx.query.traceId.trim() || undefined,
          operationType: trimmedText(ctx.query.operationType) || undefined,
          operatorId: ctx.query.operatorId.trim() || undefined,
          fileId: ctx.query.fileId.trim() || undefined,
          operationResult: trimmedText(ctx.query.operationResult) || undefined,
          startTime: ctx.query.startTime || undefined,
          endTime: ctx.query.endTime || undefined,
        }),
      (resp) => {
        display.value = (resp.items ?? []) as ConsoleAuditLogResponse[]
        total.value = Number(resp.total ?? display.value.length)
      },
    )
  }

  function search() {
    return runSearch(async () => {
      resetPage()
      await load()
    })
  }

  function reset() {
    return runReset(async () => {
      filters.traceId = ''
      filters.operationType = ''
      filters.operatorId = ''
      filters.fileId = ''
      filters.operationResult = ''
      filters.startTime = ''
      filters.endTime = ''
      timeRange.value = null
      resetPage()
      await load()
    })
  }

  watch(timeRange, (value) => {
    filters.startTime = value?.[0] ?? ''
    filters.endTime = value?.[1] ?? ''
  })

  useTenantReload(load)
</script>

<style scoped>
  .audit-summary {
    font-family: var(--font-mono);
    font-size: 12px;
    color: var(--color-text-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    display: inline-block;
    max-width: 100%;
  }
</style>
