<template>
  <component :is="embedded ? 'div' : PageContainer" :class="{ 'embedded-tab-pane': embedded }">
    <PageHeader v-if="!embedded" />
    <RelatedPageLinks v-if="!embedded" :paths="['/reports', '/ops/capacity-profile']" />

    <div class="usage-filters">
      <ListPageQueryBar
        :filter-busy="loading"
        :refresh-busy="loading"
        :disabled="!validRange"
        @search="load"
        @reset="resetFilters"
        @refresh="load"
      >
        <el-form-item :label="t('usageSummary.dateRange')">
          <DateRangePresetPicker
            v-model="dateRange"
            type="daterange"
            default-preset="30d"
            :include-all="false"
          />
        </el-form-item>
        <el-form-item :label="t('usageSummary.metric')">
          <el-select
            v-model="metricCode"
            class="query-w-260"
            clearable
            filterable
            allow-create
            :fit-input-width="false"
            popper-class="usage-metric-popper"
            :filter-method="filterMetricOptions"
            :placeholder="t('usageSummary.metricPlaceholder')"
            @visible-change="onMetricDropdown"
          >
            <el-option
              v-for="code in visibleMetricCodes"
              :key="code"
              :value="code"
              :label="usageMetricLabel(code, t)"
            >
              <span class="usage-metric-option">
                <span>{{ usageMetricLabel(code, t) }}</span>
                <code>{{ code }}</code>
              </span>
            </el-option>
          </el-select>
        </el-form-item>
        <el-form-item :label="t('usageSummary.page')">
          <el-input
            v-model="pageCode"
            class="query-w-280"
            clearable
            :placeholder="t('usageSummary.pagePlaceholder')"
          />
        </el-form-item>
      </ListPageQueryBar>
      <div v-if="!validRange" class="usage-error" role="alert">
        {{ t('usageSummary.rangeError') }}
      </div>
    </div>

    <el-alert
      v-if="loadError"
      type="error"
      show-icon
      :closable="false"
      :title="t('usageSummary.loadError')"
    >
      <template #default>
        <el-button link type="primary" @click="load">{{ t('common.retry') }}</el-button>
      </template>
    </el-alert>

    <template v-else>
      <div class="usage-totals" aria-live="polite">
        <div class="usage-total">
          <span>{{ t('usageSummary.events') }}</span
          ><strong>{{ totals.events.toLocaleString() }}</strong>
        </div>
        <div class="usage-total">
          <span>{{ t('usageSummary.success') }}</span
          ><strong>{{ totals.success.toLocaleString() }}</strong>
        </div>
        <div class="usage-total">
          <span>{{ t('usageSummary.failure') }}</span
          ><strong>{{ totals.failure.toLocaleString() }}</strong>
        </div>
      </div>

      <div v-if="rows.length && trend.length" class="usage-chart">
        <h2>{{ t('usageSummary.trend') }}</h2>
        <div class="usage-chart__stage">
          <VChart
            class="usage-chart__canvas"
            :option="chartOption"
            :theme="chartTheme"
            autoresize
          />
        </div>
      </div>

      <div class="usage-table-head">
        <h2>{{ t('usageSummary.breakdown') }}</h2>
        <el-select
          v-model="appVersion"
          clearable
          :placeholder="t('usageSummary.allVersions')"
          :aria-label="t('usageSummary.version')"
        >
          <el-option v-for="version in versions" :key="version" :value="version" :label="version" />
        </el-select>
      </div>
      <el-table
        v-loading="loading"
        :data="pagedRows"
        :row-key="rowKey"
        stripe
        border
        size="small"
        max-height="clamp(200px, calc(100dvh - 510px), 560px)"
        class="console-table usage-table"
      >
        <template #empty>
          <EmptyState :description="t('usageSummary.empty')" />
        </template>
        <el-table-column
          prop="statDate"
          :label="t('usageSummary.date')"
          width="106"
          align="center"
        />
        <el-table-column prop="source" :label="t('usageSummary.source')" width="136" />
        <el-table-column :label="t('usageSummary.metric')" min-width="230">
          <template #default="{ row }">
            <div
              class="usage-metric"
              :title="`${usageMetricLabel(row.metricCode, t)} (${row.metricCode})`"
            >
              <span class="usage-metric__label">{{ usageMetricLabel(row.metricCode, t) }}</span>
              <code class="usage-metric__code">{{ row.metricCode }}</code>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="pageCode" :label="t('usageSummary.page')" width="150" align="center">
          <template #default="{ row }"
            ><CopyableText v-if="row.pageCode" :text="row.pageCode"
          /></template>
        </el-table-column>
        <el-table-column
          prop="appVersion"
          :label="t('usageSummary.version')"
          width="100"
          align="center"
        >
          <template #default="{ row }"
            ><CopyableText v-if="row.appVersion" :text="row.appVersion"
          /></template>
        </el-table-column>
        <el-table-column
          prop="eventCount"
          :label="t('usageSummary.events')"
          width="84"
          align="right"
        />
        <el-table-column
          prop="successCount"
          :label="t('usageSummary.success')"
          width="96"
          align="right"
        />
        <el-table-column
          prop="failureCount"
          :label="t('usageSummary.failure')"
          width="96"
          align="right"
        />
      </el-table>
      <TablePagerBar
        v-model:page="page"
        v-model:page-size="pageSize"
        :total="filteredRows.length"
        class="usage-pagination"
      />
      <p class="usage-note">{{ t('usageSummary.disclaimer') }}</p>
    </template>
  </component>
</template>

<script setup lang="ts">
  defineProps<{ embedded?: boolean }>()
  import '@/charts/echarts'
  import dayjs from 'dayjs'
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import VChart from 'vue-echarts'
  import { queryUsageSummary, type UsageSummaryRow } from '@/api/usage'
  import DateRangePresetPicker from '@/components/common/DateRangePresetPicker.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import PageContainer from '@/components/common/PageContainer.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import RelatedPageLinks from '@/components/common/RelatedPageLinks.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useChartTheme } from '@/composables/useChartTheme'
  import { buildLineOption } from '@/views/ops/composables/useChartOptions'
  import { useTenantStore } from '@/stores/tenant'
  import { presetDateRange, readBusinessTimezone } from '@/utils/datetime'
  import { usageDailyTrend, usageTotals } from './usageSummary'
  import { usageMetricLabel, usageMetricMatches } from './usageMetricCatalog'
  import { trimmedText } from '@/utils/trimmedText'

  const { t } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()
  const { chartTheme, chartPalette } = useChartTheme()
  const loading = ref(false)
  const loadError = ref(false)
  let requestSequence = 0
  const businessTimezone = readBusinessTimezone()
  const initialDateRange = presetDateRange('30d', 'daterange', businessTimezone)
  const dateRange = ref<[string, string] | null>(initialDateRange)
  const metricCode = ref('')
  const metricQuery = ref('')
  const knownMetricCodes = ref<string[]>([])
  const visibleMetricCodes = computed(() =>
    knownMetricCodes.value.filter((code) => usageMetricMatches(code, metricQuery.value, t)),
  )

  function filterMetricOptions(query: string) {
    metricQuery.value = query
  }

  function onMetricDropdown(visible: boolean) {
    if (!visible) metricQuery.value = ''
  }
  const pageCode = ref('')
  const appVersion = ref('')
  const rows = ref<UsageSummaryRow[]>([])
  const page = ref(1)
  const pageSize = ref(15)

  const validRange = computed(() => {
    const range = dateRange.value
    if (!range) return false
    const startIsNotAfterEnd = !dayjs(range[0]).isAfter(range[1])
    if (!startIsNotAfterEnd) return false
    const endIsWithinMaximumRange = dayjs(range[1]).diff(range[0], 'day') <= 400
    return endIsWithinMaximumRange
  })
  const versions = computed(() => {
    const nonEmptyVersions = rows.value.map((row) => row.appVersion).filter(Boolean)
    const uniqueVersions = new Set(nonEmptyVersions)
    return [...uniqueVersions].sort()
  })
  const filteredRows = computed(() => {
    const selected = appVersion.value
      ? rows.value.filter((row) => row.appVersion === appVersion.value)
      : rows.value
    return [...selected].sort((a, b) => b.statDate.localeCompare(a.statDate))
  })
  const pagedRows = computed(() =>
    filteredRows.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value),
  )
  const totals = computed(() => usageTotals(filteredRows.value))
  const trend = computed(() => usageDailyTrend(filteredRows.value))
  const chartOption = computed(() => {
    const palette = chartPalette.value
    return buildLineOption({
      x: trend.value.map((item) => item.date),
      minInterval: 1,
      series: [
        {
          name: t('usageSummary.success'),
          data: trend.value.map((item) => item.success),
          color: palette.success,
          area: true,
        },
        {
          name: t('usageSummary.failure'),
          data: trend.value.map((item) => item.failure),
          color: palette.danger,
        },
      ],
    })
  })

  function rowKey(row: UsageSummaryRow) {
    return [
      row.statDate,
      row.tenantId,
      row.source,
      row.metricCode,
      row.pageCode,
      row.appVersion,
    ].join('|')
  }

  async function load() {
    if (!validRange.value || !dateRange.value) return
    const [from, to] = dateRange.value
    const tenantId = tenant.tenantId
    const sequence = ++requestSequence
    rows.value = []
    loadError.value = false
    loading.value = true
    try {
      const selectedMetric = trimmedText(metricCode.value)
      const result = await queryUsageSummary({
        tenantId,
        from,
        to,
        metricCode: selectedMetric || undefined,
        pageCode: trimmedText(pageCode.value) || undefined,
      })
      if (sequence !== requestSequence || tenant.tenantId !== tenantId) return
      rows.value = result
      if (!selectedMetric) {
        knownMetricCodes.value = [
          ...new Set(result.map((row) => row.metricCode).filter(Boolean)),
        ].sort()
      }
      appVersion.value = ''
      page.value = 1
    } catch {
      if (sequence === requestSequence) loadError.value = true
    } finally {
      if (sequence === requestSequence) loading.value = false
    }
  }

  function resetFilters() {
    dateRange.value = presetDateRange('30d', 'daterange', readBusinessTimezone())
    metricCode.value = ''
    pageCode.value = ''
    appVersion.value = ''
    void load()
  }

  watch(appVersion, () => {
    page.value = 1
  })
  useTenantReload(load)
</script>

<style scoped>
  .usage-filters {
    margin-bottom: 8px;
  }
  .usage-filters :deep(.el-form-item) {
    margin-bottom: 4px;
    max-width: 100%;
  }
  .usage-filters :deep(.el-form-item__content) {
    min-width: 0;
    max-width: 100%;
  }
  .usage-filters :deep(.query-w-280) {
    max-width: 100%;
  }
  .usage-error {
    color: var(--color-danger-text);
    font-size: var(--font-size-sm);
  }
  .usage-totals {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    border-block: 1px solid var(--color-border-light);
    margin-bottom: 8px;
  }
  .usage-total {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-sm);
    padding: 6px 14px;
  }
  .usage-total + .usage-total {
    border-left: 1px solid var(--color-border-light);
  }
  .usage-total span {
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
  }
  .usage-total strong {
    color: var(--color-text-primary);
    font-size: var(--font-size-lg);
    font-variant-numeric: tabular-nums;
  }
  .usage-chart {
    margin-bottom: 8px;
  }
  .usage-chart__stage {
    position: relative;
    height: clamp(132px, 18dvh, 188px);
    width: 100%;
    overflow: hidden;
  }
  .usage-chart__canvas {
    position: absolute;
    inset: 0;
    height: 100%;
    width: 100%;
  }
  .usage-chart h2,
  .usage-table-head h2 {
    font-size: var(--font-size-md);
    margin: 0 0 4px;
  }
  .usage-table-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-md);
    margin-bottom: 4px;
  }
  .usage-table-head :deep(.el-select) {
    width: 180px;
  }
  .usage-metric {
    display: flex;
    align-items: baseline;
    gap: 6px;
    min-width: 0;
    white-space: nowrap;
  }
  .usage-metric__label {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .usage-metric__code {
    flex: 0 1 55%;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--color-text-tertiary);
    font-size: 11px;
  }
  .usage-pagination {
    justify-content: flex-end;
    margin-top: 6px;
  }
  .usage-note {
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
    margin: 4px 0 0;
  }
  @media (max-width: 640px) {
    .usage-totals {
      grid-template-columns: 1fr;
    }
    .usage-total + .usage-total {
      border-left: 0;
      border-top: 1px solid var(--color-border-light);
    }
    .usage-table-head {
      flex-wrap: wrap;
    }
  }
</style>

<style>
  .usage-metric-popper {
    min-width: 280px;
  }

  .usage-metric-popper .el-select-dropdown__item {
    height: auto;
    line-height: 1.35;
    padding-top: 6px;
    padding-bottom: 6px;
  }

  .usage-metric-option {
    display: flex;
    flex-direction: column;
    gap: 2px;
    max-width: 320px;
  }

  .usage-metric-option > span {
    white-space: nowrap;
  }

  .usage-metric-option code {
    color: var(--color-text-tertiary);
    font-size: 11px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
