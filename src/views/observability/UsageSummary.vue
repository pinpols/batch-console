<template>
  <component
    :is="embedded ? 'div' : PageContainer"
    :class="{ 'embedded-tab-pane usage-summary-pane': embedded }"
  >
    <PageHeader v-if="!embedded" />
    <RelatedPageLinks v-if="!embedded" :paths="['/reports', '/ops/capacity-profile']" />

    <div v-if="!validRange" class="usage-error" role="alert">
      {{ t('usageSummary.rangeError') }}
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
      <!-- 统一单卡：顶部左侧展示 3 项汇总指标 + 口径提示，右侧展示图例，下方全宽趋势图 -->
      <div class="usage-overview-card">
        <div class="usage-overview-card__head" aria-live="polite">
          <div class="usage-kpis">
            <span class="usage-kpi">
              <span class="usage-kpi__dot usage-kpi__dot--info" aria-hidden="true" />
              <span class="usage-kpi__label">{{ t('usageSummary.events') }}</span>
              <strong class="usage-kpi__value">{{ totals.events.toLocaleString() }}</strong>
            </span>
            <span class="usage-kpi__sep" aria-hidden="true" />
            <span class="usage-kpi">
              <span class="usage-kpi__dot usage-kpi__dot--success" aria-hidden="true" />
              <span class="usage-kpi__label">{{ t('usageSummary.success') }}</span>
              <strong class="usage-kpi__value is-success">{{
                totals.success.toLocaleString()
              }}</strong>
            </span>
            <span class="usage-kpi__sep" aria-hidden="true" />
            <span class="usage-kpi">
              <span
                class="usage-kpi__dot"
                :class="totals.failure > 0 ? 'usage-kpi__dot--danger' : 'usage-kpi__dot--muted'"
                aria-hidden="true"
              />
              <span class="usage-kpi__label">{{ t('usageSummary.failure') }}</span>
              <strong
                class="usage-kpi__value"
                :class="totals.failure > 0 ? 'is-danger' : 'is-muted'"
                >{{ totals.failure.toLocaleString() }}</strong
              >
            </span>
            <el-tooltip
              :content="t('usageSummary.disclaimer')"
              placement="bottom-start"
              :show-after="150"
              :trigger-keys="[]"
            >
              <button
                type="button"
                class="usage-kpi__info"
                :aria-label="t('usageSummary.disclaimer')"
              >
                <Info :size="13" aria-hidden="true" />
              </button>
            </el-tooltip>
          </div>

          <div class="usage-legend" aria-hidden="true">
            <span class="usage-legend__item">
              <span class="usage-legend__swatch usage-legend__swatch--success" />
              {{ t('usageSummary.success') }}
            </span>
            <span class="usage-legend__item">
              <span class="usage-legend__swatch usage-legend__swatch--danger" />
              {{ t('usageSummary.failure') }}
            </span>
          </div>
        </div>

        <div class="usage-chart__stage">
          <VChart
            class="usage-chart__canvas"
            :option="chartOption"
            :theme="chartTheme"
            autoresize
          />
        </div>
      </div>

      <SectionCard>
        <ProTable
          auto-fill-height
          :data="pagedRows"
          :loading="loading"
          :total="filteredTotal"
          :row-key="rowKey"
          v-model:page="page"
          v-model:page-size="pageSize"
          :error="loadError"
          :on-retry="load"
          :has-active-filters="Boolean(metricCode || pageCode || appVersion)"
          @reset="resetFilters"
        >
          <template #query>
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
                  hide-preset-select
                />
              </el-form-item>
              <el-form-item :label="t('usageSummary.metric')">
                <el-select
                  v-model="metricCode"
                  class="query-w-180"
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
                  class="query-w-150"
                  clearable
                  :placeholder="t('usageSummary.pagePlaceholder')"
                />
              </el-form-item>
              <el-form-item v-if="versions.length" :label="t('usageSummary.version')">
                <el-select
                  v-model="appVersion"
                  class="query-w-120"
                  clearable
                  :placeholder="t('usageSummary.allVersions')"
                  :aria-label="t('usageSummary.version')"
                >
                  <el-option
                    v-for="version in versions"
                    :key="version"
                    :value="version"
                    :label="version"
                  />
                </el-select>
              </el-form-item>
            </ListPageQueryBar>
          </template>

          <el-table-column
            prop="statDate"
            :label="t('usageSummary.date')"
            width="104"
            align="center"
          />
          <el-table-column prop="source" :label="t('usageSummary.source')" width="136" />
          <el-table-column :label="t('usageSummary.metric')" min-width="180">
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
          <el-table-column
            prop="pageCode"
            :label="t('usageSummary.page')"
            min-width="116"
            align="center"
          >
            <template #default="{ row }"
              ><CopyableText v-if="row.pageCode" :text="row.pageCode"
            /></template>
          </el-table-column>
          <el-table-column
            prop="appVersion"
            :label="t('usageSummary.version')"
            width="88"
            align="center"
          >
            <template #default="{ row }"
              ><CopyableText v-if="row.appVersion" :text="row.appVersion"
            /></template>
          </el-table-column>
          <el-table-column
            prop="eventCount"
            :label="t('usageSummary.events')"
            width="80"
            align="right"
          />
          <el-table-column
            prop="successCount"
            :label="t('usageSummary.success')"
            width="92"
            align="right"
          />
          <el-table-column
            prop="failureCount"
            :label="t('usageSummary.failure')"
            width="92"
            align="right"
          />
        </ProTable>
      </SectionCard>
    </template>
  </component>
</template>

<script setup lang="ts">
  defineProps<{ embedded?: boolean }>()
  import '@/charts/echarts'
  import dayjs from 'dayjs'
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Info } from '@lucide/vue'
  import VChart from 'vue-echarts'
  import { queryUsageSummary, type UsageSummaryRow } from '@/api/usage'
  import DateRangePresetPicker from '@/components/common/DateRangePresetPicker.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import PageContainer from '@/components/common/PageContainer.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import RelatedPageLinks from '@/components/common/RelatedPageLinks.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useLatestListLoad } from '@/composables/useLatestListLoad'
  import { useLocalList } from '@/composables/useLocalList'
  import { useChartTheme } from '@/composables/useChartTheme'
  import { buildLineOption } from '@/composables/useChartOptions'
  import { presetDateRange, readBusinessTimezone } from '@/utils/datetime'
  import { usageDailyTrend, usageTotals } from './usageSummary'
  import { usageMetricLabel, usageMetricMatches } from './usageMetricCatalog'
  import { trimmedText } from '@/utils/trimmedText'

  const { t } = useI18n({ useScope: 'global' })
  const { chartTheme, chartPalette } = useChartTheme()
  const { loading, error: loadErrorState, load: loadLatest } = useLatestListLoad()
  const loadError = computed(() => loadErrorState.value != null)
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
  const {
    page,
    pageSize,
    rows: pagedRows,
    total: filteredTotal,
    resetPage,
  } = useLocalList(filteredRows)
  const totals = computed(() => usageTotals(filteredRows.value))
  const trend = computed(() => usageDailyTrend(filteredRows.value))
  const chartOption = computed(() => {
    const palette = chartPalette.value
    const hasPoints = trend.value.length > 0
    const fallbackDates =
      !hasPoints && dateRange.value
        ? dateRange.value[0] === dateRange.value[1]
          ? [dateRange.value[0]]
          : [dateRange.value[0], dateRange.value[1]]
        : []
    const xDates = hasPoints ? trend.value.map((item) => item.date) : fallbackDates
    const successData = hasPoints ? trend.value.map((item) => item.success) : xDates.map(() => 0)
    const failureData = hasPoints ? trend.value.map((item) => item.failure) : xDates.map(() => 0)
    const base = buildLineOption({
      x: xDates,
      minInterval: 1,
      series: [
        {
          name: t('usageSummary.success'),
          data: successData,
          color: palette.success,
          area: true,
        },
        {
          name: t('usageSummary.failure'),
          data: failureData,
          color: palette.danger,
        },
      ],
    })
    return {
      ...base,
      legend: { show: false },
      grid: { top: 10, right: 14, bottom: 20, left: 40, containLabel: false },
      xAxis: {
        ...(base.xAxis as Record<string, unknown>),
        axisLabel: {
          ...((base.xAxis as { axisLabel?: Record<string, unknown> })?.axisLabel ?? {}),
          hideOverlap: true,
          fontSize: 11,
          margin: 6,
          formatter: (val: string) => (val.length >= 10 ? val.slice(5) : val),
        },
      },
      yAxis: {
        ...(base.yAxis as Record<string, unknown>),
        splitNumber: 2,
        axisLabel: {
          ...((base.yAxis as { axisLabel?: Record<string, unknown> })?.axisLabel ?? {}),
          fontSize: 11,
          margin: 8,
        },
      },
    }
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

  async function load(): Promise<boolean> {
    if (!validRange.value || !dateRange.value) return false
    const [from, to] = dateRange.value
    const selectedMetric = trimmedText(metricCode.value)
    const pageCodeFilter = trimmedText(pageCode.value) || undefined
    rows.value = []
    return loadLatest(
      (ctx) =>
        queryUsageSummary({
          tenantId: ctx.tenantId,
          from,
          to,
          metricCode: selectedMetric || undefined,
          pageCode: pageCodeFilter,
        }),
      (result) => {
        rows.value = result
        if (!selectedMetric) {
          knownMetricCodes.value = [
            ...new Set(result.map((row) => row.metricCode).filter(Boolean)),
          ].sort()
        }
        appVersion.value = ''
        resetPage()
      },
      { rethrow: false },
    )
  }

  function resetFilters() {
    dateRange.value = presetDateRange('30d', 'daterange', readBusinessTimezone())
    metricCode.value = ''
    pageCode.value = ''
    appVersion.value = ''
    void load()
  }

  watch(appVersion, () => {
    resetPage()
  })
  useTenantReload(load)
</script>

<style scoped>
  .usage-summary-pane {
    gap: var(--page-block-gap, 8px);
  }
  .usage-error {
    color: var(--color-danger-text);
    font-size: var(--font-size-sm);
  }
  .usage-overview-card {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: clamp(7px, 0.75dvh, 10px) clamp(12px, 1vw, 16px) clamp(6px, 0.65dvh, 9px);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
    box-shadow: var(--shadow-card);
    min-width: 0;
  }
  .usage-overview-card__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    min-height: 24px;
  }
  .usage-kpis {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
  }
  .usage-kpi {
    display: inline-flex;
    align-items: baseline;
    gap: 6px;
  }
  .usage-kpi__dot {
    width: 7px;
    height: 7px;
    border-radius: 999px;
    align-self: center;
    flex-shrink: 0;
  }
  .usage-kpi__dot--info {
    background: var(--color-primary);
  }
  .usage-kpi__dot--success {
    background: var(--color-success);
  }
  .usage-kpi__dot--danger {
    background: var(--color-danger);
  }
  .usage-kpi__dot--muted {
    background: var(--color-text-tertiary);
    opacity: 0.45;
  }
  .usage-kpi__label {
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
    white-space: nowrap;
  }
  .usage-kpi__value {
    font-family: var(--font-mono);
    font-size: clamp(14px, 1.5dvh, 16px);
    font-weight: 650;
    color: var(--color-text-primary);
    font-variant-numeric: tabular-nums;
  }
  .usage-kpi__value.is-success {
    color: var(--color-success-text);
  }
  .usage-kpi__value.is-danger {
    color: var(--color-danger-text);
  }
  .usage-kpi__value.is-muted {
    color: var(--color-text-tertiary);
    font-weight: 500;
  }
  .usage-kpi__sep {
    width: 1px;
    height: 12px;
    background: var(--color-border-light);
    flex-shrink: 0;
  }
  .usage-kpi__info {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
    transition:
      color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }
  .usage-kpi__info:hover {
    color: var(--color-primary-text);
    background: var(--color-primary-soft);
  }
  .usage-legend {
    display: inline-flex;
    align-items: center;
    gap: 12px;
    flex-shrink: 0;
  }
  .usage-legend__item {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 11.5px;
    color: var(--color-text-secondary);
    white-space: nowrap;
  }
  .usage-legend__swatch {
    width: 10px;
    height: 3px;
    border-radius: 999px;
  }
  .usage-legend__swatch--success {
    background: var(--color-success);
  }
  .usage-legend__swatch--danger {
    background: var(--color-danger);
  }
  .usage-chart__stage {
    position: relative;
    height: clamp(86px, 11dvh, 114px);
    width: 100%;
    overflow: hidden;
  }
  .usage-chart__canvas {
    position: absolute;
    inset: 0;
    height: 100%;
    width: 100%;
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
    font-size: var(--font-size-xs);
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
    font-size: var(--font-size-xs);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
