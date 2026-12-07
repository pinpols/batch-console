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
            :advanced-active="advancedFilterCount"
            @search="search"
            @reset="reset"
            @refresh="() => runRefresh(load)"
          >
            <el-form-item :label="t('auditList.operationTypeLabel')">
              <MetaSelect
                class="query-w-180"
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
                class="query-w-160"
                v-model="filters.operationResult"
                clearable
                filterable
                enum-key="operationResult"
                :placeholder="t('auditList.resultPlaceholder')"
                :options="operationResultSelectOptions"
              />
            </el-form-item>
            <el-form-item :label="t('auditList.timeRangeLabel')">
              <DateRangePresetPicker v-model="timeRange" type="datetimerange" default-preset="7d" />
            </el-form-item>
            <template #advanced>
              <el-form-item :label="t('auditList.traceLabel')">
                <el-input
                  class="query-w-320"
                  v-model="filters.traceId"
                  clearable
                  :placeholder="t('auditList.tracePlaceholder')"
                />
              </el-form-item>
              <el-form-item :label="t('auditList.operatorLabel')">
                <el-input
                  class="query-w-160"
                  v-model="filters.operatorId"
                  clearable
                  :placeholder="t('auditList.operatorPlaceholder')"
                />
              </el-form-item>
              <el-form-item :label="t('auditList.fileIdLabel')">
                <el-input
                  class="query-w-160"
                  v-model="filters.fileId"
                  clearable
                  :placeholder="t('auditList.fileIdPlaceholder')"
                />
              </el-form-item>
            </template>
          </ListPageQueryBar>
        </template>

        <DatetimeColumn prop="createdAt" :label="t('auditList.colTime')" width="160" />
        <el-table-column prop="operationType" :label="t('auditList.colOperationType')" width="120">
          <template #default="{ row }">
            {{ resolveEnumLabel('operationType', row.operationType) }}
          </template>
        </el-table-column>
        <el-table-column
          prop="operationResult"
          :label="t('auditList.colOperationResult')"
          width="120"
        >
          <template #default="{ row }">
            <StatusTag :value="String(row.operationResult ?? '')" category="operationResult" />
          </template>
        </el-table-column>
        <el-table-column prop="operatorType" :label="t('auditList.colOperatorType')" width="110" />
        <el-table-column prop="operatorId" :label="t('auditList.colOperatorId')" width="120" />
        <el-table-column prop="fileId" :label="t('auditList.colFileId')" width="100" />
        <el-table-column prop="traceId" :label="t('auditList.colTrace')" min-width="180">
          <template #default="{ row }">
            <CopyableText v-if="row.traceId" :text="row.traceId" />
          </template>
        </el-table-column>
        <el-table-column prop="evidenceRef" :label="t('auditList.colEvidence')" width="140">
          <template #default="{ row }">
            <CopyableText v-if="row.evidenceRef" :text="row.evidenceRef" :copyable="false" />
          </template>
        </el-table-column>
        <el-table-column prop="detailSummary" :label="t('auditList.colSummary')" min-width="220">
          <template #default="{ row }">
            <JsonPreviewPopover :data="decodeSummary(row.detailSummary)" />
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
  import { queryAuditsPage } from '@/api/observabilityQueries'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { useTenantStore } from '@/stores/tenant'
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

  const tenant = useTenantStore()
  const loading = ref(false)
  const loadError = ref<unknown>(null)
  const {
    filterBusy: queryActionBusy,
    tableBlocking,
    runSearch,
    runReset,
    runRefresh,
  } = useListFilterFeedback(loading)
  const display = ref<ConsoleAuditLogResponse[]>([])
  const advancedFilterCount = computed(
    () =>
      (filters.traceId.trim() ? 1 : 0) +
      (filters.operatorId.trim() ? 1 : 0) +
      (filters.fileId.trim() ? 1 : 0),
  )
  const total = ref(0)
  const page = ref(1)
  const pageSize = ref(15)
  const timeRange = ref<[string, string] | null>(null)
  const filters = reactive({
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
    loading.value = true
    loadError.value = null
    try {
      const resp = await queryAuditsPage(tenant.tenantId, page.value, pageSize.value, {
        traceId: filters.traceId.trim() || undefined,
        operationType: trimmedText(filters.operationType) || undefined,
        operatorId: filters.operatorId.trim() || undefined,
        fileId: filters.fileId.trim() || undefined,
        operationResult: trimmedText(filters.operationResult) || undefined,
        startTime: filters.startTime || undefined,
        endTime: filters.endTime || undefined,
      })
      display.value = (resp.items ?? []) as ConsoleAuditLogResponse[]
      total.value = Number(resp.total ?? display.value.length)
    } catch (err) {
      loadError.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  function search() {
    return runSearch(async () => {
      page.value = 1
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
      page.value = 1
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
    font-family:
      ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace;
    font-size: 12px;
    color: var(--color-text-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    display: inline-block;
    max-width: 100%;
  }
</style>
