<template>
  <component
    :is="embedded ? 'div' : PageContainer"
    class="capacity-profile"
    :class="{ 'embedded-tab-pane': embedded, 'capacity-profile--embedded': embedded }"
  >
    <PageHeader v-if="!embedded" />
    <RelatedPageLinks v-if="!embedded" :paths="['/reports', '/observability/usage']" />

    <!-- 查询栏直接参与主面板统一步进间距，避免外包多余 div 阻断全局防叠加规则 -->
    <ListPageQueryBar
      :filter-busy="loading"
      :refresh-busy="loading"
      :disabled="loading"
      @search="load"
      @reset="resetFilters"
      @refresh="load"
    >
      <el-form-item :label="t('capacityProfile.groupByLabel')">
        <el-segmented v-model="query.groupBy" :options="groupByOptions" @change="load" />
      </el-form-item>
      <el-form-item :label="t('capacityProfile.limitLabel')">
        <el-input-number
          v-model="query.limit"
          class="query-w-120"
          :min="1"
          :max="200"
          controls-position="right"
        />
      </el-form-item>
      <el-form-item class="query-size-range" :label="t('capacityProfile.windowLabel')">
        <InstantRangePicker
          v-model="range"
          unlink-panels
          :start-placeholder="t('capacityProfile.fromPlaceholder')"
          :end-placeholder="t('capacityProfile.toPlaceholder')"
        />
      </el-form-item>
    </ListPageQueryBar>

    <SectionCard v-if="!report && loading">
      <el-skeleton :rows="6" animated />
    </SectionCard>

    <SectionCard v-else-if="!report && !loading">
      <EmptyState
        :variant="loadError ? 'error' : 'empty'"
        :description="loadError || t('capacityProfile.emptyHint')"
      >
        <template v-if="loadError" #action>
          <el-button type="primary" :icon="Refresh" :loading="loading" @click="load">
            {{ t('capacityProfile.refresh') }}
          </el-button>
        </template>
      </EmptyState>
    </SectionCard>

    <!-- 结果区顶栏：与上方查询栏解耦，左置展示形态切换（图表 / 明细 / 覆盖度），右置口径与快照时间 -->
    <div v-if="report" class="capacity-result-bar">
      <div class="capacity-mode-tabs" role="tablist" :aria-label="t('capacityProfile.resultTitle')">
        <button
          type="button"
          role="tab"
          class="capacity-mode-tab"
          :class="{ 'is-active': activeDetailTab === null }"
          :aria-selected="activeDetailTab === null"
          @click="activeDetailTab = null"
        >
          <BarChart3 :size="14" aria-hidden="true" />
          <span>{{ t('capacityProfile.viewCharts') }}</span>
        </button>
        <button
          type="button"
          role="tab"
          class="capacity-mode-tab"
          :class="{ 'is-active': activeDetailTab === 'rows' }"
          :aria-selected="activeDetailTab === 'rows'"
          @click="activeDetailTab = 'rows'"
        >
          <Table2 :size="14" aria-hidden="true" />
          <span>{{ t('capacityProfile.viewDetails') }}</span>
        </button>
        <button
          v-if="report?.coverage"
          type="button"
          role="tab"
          class="capacity-mode-tab"
          :class="{ 'is-active': activeDetailTab === 'coverage' }"
          :aria-selected="activeDetailTab === 'coverage'"
          @click="activeDetailTab = 'coverage'"
        >
          <ShieldCheck :size="14" aria-hidden="true" />
          <span>{{ t('capacityProfile.coverageTitle') }}</span>
        </button>
      </div>

      <div v-if="isDetailExpanded" class="profile-compact-bar__stats">
        <span class="profile-compact-bar__item">
          <span class="profile-compact-bar__label">{{ t('capacityProfile.metricInstances') }}</span>
          <strong class="profile-compact-bar__val">{{
            formatNumber(report.totals?.instanceCount)
          }}</strong>
        </span>
        <span class="profile-compact-bar__sep" aria-hidden="true" />
        <span class="profile-compact-bar__item">
          <span class="profile-compact-bar__label">{{ t('capacityProfile.metricTasks') }}</span>
          <strong class="profile-compact-bar__val">{{
            formatNumber(report.totals?.taskCount)
          }}</strong>
        </span>
        <span class="profile-compact-bar__sep" aria-hidden="true" />
        <span class="profile-compact-bar__item">
          <span class="profile-compact-bar__label">{{
            t('capacityProfile.metricSuccessRate')
          }}</span>
          <strong class="profile-compact-bar__val">{{ successRateLabel }}</strong>
        </span>
        <span class="profile-compact-bar__sep" aria-hidden="true" />
        <span class="profile-compact-bar__item">
          <span class="profile-compact-bar__label">{{ t('capacityProfile.metricDuration') }}</span>
          <strong class="profile-compact-bar__val">{{
            formatDuration(report.totals?.totalDurationMs)
          }}</strong>
        </span>
        <span class="profile-compact-bar__sep" aria-hidden="true" />
        <span class="profile-compact-bar__item">
          <span class="profile-compact-bar__label">{{ t('capacityProfile.metricBytes') }}</span>
          <strong class="profile-compact-bar__val">{{
            formatBytes(report.totals?.totalFileBytes)
          }}</strong>
        </span>
      </div>

      <div class="profile-header__meta">
        <el-tag size="small" effect="plain">{{ report.groupBy || query.groupBy }}</el-tag>
        <el-tag v-if="report.scope" size="small" effect="plain" type="info">
          {{ report.scope }}
        </el-tag>
        <el-tag v-if="report.generatedAt" size="small" effect="plain" type="info">
          <DatetimeText :value="report.generatedAt" />
        </el-tag>
      </div>
    </div>

    <div v-if="report && !isDetailExpanded" class="profile-grid">
      <MetricCard
        :label="t('capacityProfile.metricInstances')"
        :value="formatNumber(report.totals?.instanceCount)"
        :description="t('capacityProfile.metricInstancesDesc')"
      />
      <MetricCard
        :label="t('capacityProfile.metricTasks')"
        :value="formatNumber(report.totals?.taskCount)"
        :description="t('capacityProfile.metricTasksDesc')"
      />
      <MetricCard
        :label="t('capacityProfile.metricSuccessRate')"
        :value="successRateLabel"
        :description="
          t('capacityProfile.metricSuccessRateDesc', {
            ok: formatNumber(report.totals?.successCount),
            fail: formatNumber(report.totals?.failureCount),
          })
        "
      />
      <MetricCard
        :label="t('capacityProfile.metricDuration')"
        :value="formatDuration(report.totals?.totalDurationMs)"
        :description="t('capacityProfile.metricDurationDesc')"
      />
      <MetricCard
        :label="t('capacityProfile.metricRecords')"
        :value="formatNumber(report.totals?.processedRecords)"
        :description="t('capacityProfile.metricRecordsDesc')"
      />
      <MetricCard
        :label="t('capacityProfile.metricBytes')"
        :value="formatBytes(report.totals?.totalFileBytes)"
        :description="t('capacityProfile.metricBytesDesc')"
      />
    </div>

    <div v-if="report && !isDetailExpanded" class="capacity-charts">
      <section class="capacity-card capacity-charts__trend">
        <header class="capacity-card__head">{{ t('capacityProfile.trendTitle') }}</header>
        <div class="capacity-card__body">
          <el-alert
            v-if="trendIncomplete"
            :title="t('capacityProfile.trendIncomplete')"
            type="warning"
            :closable="false"
            show-icon
          />
          <div class="capacity-chart-stage">
            <VChart
              class="capacity-chart"
              :option="trendOption"
              :theme="chartTheme"
              autoresize
              :loading="loading"
              :loading-options="chartLoadingOptions"
            />
          </div>
        </div>
      </section>
      <section class="capacity-card">
        <header class="capacity-card__head">{{ t('capacityProfile.rankingTitle') }}</header>
        <div class="capacity-card__body">
          <div class="capacity-chart-stage">
            <VChart
              class="capacity-chart"
              :option="rankingOption"
              :theme="chartTheme"
              autoresize
              :loading="loading"
              :loading-options="chartLoadingOptions"
            />
          </div>
        </div>
      </section>
      <section class="capacity-card">
        <header class="capacity-card__head">{{ t('capacityProfile.p95Title') }}</header>
        <div class="capacity-card__body">
          <div class="capacity-chart-stage">
            <VChart
              class="capacity-chart"
              :option="latencyOption"
              :theme="chartTheme"
              autoresize
              :loading="loading"
              :loading-options="chartLoadingOptions"
            />
          </div>
        </div>
      </section>
    </div>

    <section
      v-if="report && isDetailExpanded"
      class="capacity-detail"
      :class="activeDetailTab === 'rows' ? 'capacity-detail--table' : 'capacity-card'"
    >
      <div
        v-if="activeDetailTab === 'rows'"
        class="capacity-detail__body capacity-detail__body--table"
      >
        <el-table
          v-loading="loading"
          :data="pagedReportRows"
          stripe
          border
          size="small"
          class="console-table"
        >
          <template #empty>
            <EmptyState variant="empty" :description="t('common.noData')" :image-size="80" />
          </template>
          <el-table-column :label="dimensionLabel" min-width="170">
            <template #default="{ row }">
              <span class="cell-inline-pair">
                <CopyableText :text="dimensionValue(row as CapacityProfileRow)" />
                <span
                  v-if="
                    secondaryDimensionValue(row as CapacityProfileRow) &&
                    secondaryDimensionValue(row as CapacityProfileRow) !== '—'
                  "
                  class="cell-inline-pair__sub"
                  >· {{ secondaryDimensionValue(row as CapacityProfileRow) }}</span
                >
              </span>
            </template>
          </el-table-column>
          <el-table-column
            prop="instanceCount"
            :label="t('capacityProfile.colInstances')"
            width="68"
            align="right"
          />
          <el-table-column
            prop="taskCount"
            :label="t('capacityProfile.colTasks')"
            width="68"
            align="right"
          />
          <el-table-column
            prop="successCount"
            :label="t('capacityProfile.colSuccess')"
            width="68"
            align="right"
          />
          <el-table-column
            prop="failureCount"
            :label="t('capacityProfile.colFailure')"
            width="68"
            align="right"
          />
          <el-table-column :label="t('capacityProfile.colAvg')" width="82" align="right">
            <template #default="{ row }">{{ formatDuration(row.avgDurationMs) }}</template>
          </el-table-column>
          <el-table-column :label="t('capacityProfile.colP95')" width="82" align="right">
            <template #default="{ row }">{{ formatDuration(row.p95DurationMs) }}</template>
          </el-table-column>
          <el-table-column :label="t('capacityProfile.colBytes')" width="88" align="right">
            <template #default="{ row }">{{ formatBytes(row.totalFileBytes) }}</template>
          </el-table-column>
          <el-table-column
            prop="processedRecords"
            :label="t('capacityProfile.colRecords')"
            width="88"
            align="right"
          />
          <el-table-column
            prop="recordsPerSecond"
            :label="t('capacityProfile.colRecordsRate')"
            width="88"
            align="right"
          />
          <el-table-column
            prop="mbPerSecond"
            :label="t('capacityProfile.colMbRate')"
            width="82"
            align="right"
          />
        </el-table>
        <TablePagerBar
          v-model:page="detailPage"
          v-model:page-size="detailPageSize"
          :total="report.rows?.length ?? 0"
        />
      </div>

      <div
        v-else-if="activeDetailTab === 'coverage' && report?.coverage"
        class="capacity-card__body capacity-detail__body capacity-coverage"
      >
        <div class="capacity-coverage__meta-bar">
          <div class="capacity-coverage__meta-group">
            <span class="capacity-coverage__meta-label">{{
              t('capacityProfile.coverageSource')
            }}</span>
            <span class="capacity-coverage__source-chip">
              {{ report.coverage.evidenceSource || '—' }}
            </span>
          </div>

          <span class="capacity-coverage__meta-divider" aria-hidden="true" />

          <div class="capacity-coverage__meta-group capacity-coverage__meta-group--scopes">
            <span class="capacity-coverage__meta-label">{{
              t('capacityProfile.coverageRejectedScopes')
            }}</span>
            <div v-if="report.coverage.rejectedScopes?.length" class="capacity-coverage__chips">
              <span
                v-for="scope in report.coverage.rejectedScopes"
                :key="scope"
                class="capacity-coverage__scope-chip"
              >
                {{ scope }}
              </span>
            </div>
            <span v-else class="capacity-coverage__muted">{{
              t('capacityProfile.coverageNone')
            }}</span>
          </div>
        </div>

        <section class="capacity-coverage__panel">
          <header class="capacity-coverage__panel-head">
            <div class="capacity-coverage__panel-title-group">
              <span class="capacity-coverage__panel-title">{{
                t('capacityProfile.coverageKnownGaps')
              }}</span>
              <span
                class="capacity-coverage__count"
                :class="report.coverage.knownGaps?.length ? 'is-warn' : 'is-ok'"
              >
                {{ report.coverage.knownGaps?.length ?? 0 }}
              </span>
            </div>
          </header>

          <ul v-if="report.coverage.knownGaps?.length" class="capacity-coverage__list">
            <li
              v-for="(gap, idx) in report.coverage.knownGaps"
              :key="gap"
              class="capacity-coverage__gap"
            >
              <span class="capacity-coverage__gap-index">{{ idx + 1 }}</span>
              <span class="capacity-coverage__gap-text">{{ gap }}</span>
            </li>
          </ul>
          <div v-else class="capacity-coverage__ok-row">
            <span class="capacity-coverage__ok-dot" aria-hidden="true" />
            <span>{{ t('capacityProfile.coverageNoGaps') }}</span>
          </div>
        </section>

        <RawJsonDisclosure :data="report.coverage" default-expand-all tree-only compact />
      </div>
    </section>
  </component>
</template>

<script setup lang="ts">
  defineProps<{ embedded?: boolean }>()
  import '@/charts/echarts'
  import { computed, reactive, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { BarChart3, RefreshCw as Refresh, ShieldCheck, Table2 } from '@lucide/vue'
  import VChart from 'vue-echarts'
  import {
    getCapacityProfile,
    type CapacityProfileGroupBy,
    type CapacityProfileReport,
    type CapacityProfileRow,
  } from '@/api/capacityProfile'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import PageContainer from '@/components/common/PageContainer.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import RelatedPageLinks from '@/components/common/RelatedPageLinks.vue'
  import { fmtNumber } from '@/utils/number'
  import SectionCard from '@/components/common/SectionCard.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import MetricCard from '@/components/common/MetricCard.vue'
  import RawJsonDisclosure from '@/components/common/RawJsonDisclosure.vue'
  import DatetimeText from '@/components/common/DatetimeText.vue'
  import InstantRangePicker from '@/components/common/InstantRangePicker.vue'
  import { displayTimezone } from '@/constants/timezone'
  import { userErrorMessage } from '@/utils/userErrorMessage'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import { toPageResult } from '@/api/adapters'
  import { useChartTheme } from '@/composables/useChartTheme'
  import {
    buildGroupedBarOption,
    buildHorizontalTopNOption,
    buildLineOption,
    emptyOption,
  } from '@/composables/useChartOptions'
  import {
    buildCapacityBuckets,
    buildCapacityTrend,
    buildLatencyComparison,
    buildThroughputRanking,
    capacityDimensionValue,
    type CapacityBucket,
  } from './capacityProfilePresentation'

  const { t } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()
  const loading = ref(Boolean(tenant.tenantId))
  const loadError = ref('')
  const report = ref<CapacityProfileReport | null>(null)
  const trendBuckets = ref<CapacityBucket[]>([])
  const trendReports = ref<Array<CapacityProfileReport | null>>([])
  const trendIncomplete = computed(() => trendReports.value.some((item) => item === null))
  const activeDetailTab = ref<'rows' | 'coverage' | null>(null)
  const successRateLabel = computed(() => {
    const ok = Number(report.value?.totals?.successCount ?? 0)
    const fail = Number(report.value?.totals?.failureCount ?? 0)
    const total = ok + fail
    if (total <= 0) return '—'
    return `${((ok / total) * 100).toFixed(1)}%`
  })
  const isDetailExpanded = computed(() => activeDetailTab.value !== null)
  const detailPage = ref(1)
  const detailPageSize = ref(15)
  const pagedReportRows = computed(
    () => toPageResult(report.value?.rows ?? [], detailPage.value, detailPageSize.value).records,
  )
  // 默认最近 7 天窗口:后端 capacity-profile 端点缺省 from/to 会 500,首屏必须带窗口。
  function defaultWindow(): [string, string] {
    const now = new Date()
    const windowStartMillis = now.getTime() - 7 * 24 * 60 * 60 * 1000
    const windowStart = new Date(windowStartMillis)
    const from = windowStart.toISOString()
    const to = now.toISOString()
    return [from, to]
  }
  const range = ref<[string, string] | null>(defaultWindow())
  const query = reactive<{ groupBy: CapacityProfileGroupBy; limit: number }>({
    groupBy: 'TENANT',
    limit: 50,
  })

  const groupByOptions = computed(() => [
    { label: t('capacityProfile.groupByTenant'), value: 'TENANT' },
    { label: t('capacityProfile.groupByJob'), value: 'JOB' },
    { label: t('capacityProfile.groupByWorker'), value: 'WORKER' },
  ])
  const { chartTheme, chartPalette, chartLoadingOptions } = useChartTheme()
  const trendOption = computed(() => {
    const palette = chartPalette.value
    const points = buildCapacityTrend(trendBuckets.value, trendReports.value, displayTimezone.value)
    if (
      !points.length ||
      points.every((point) => (point.instanceCount ?? 0) === 0 && (point.taskCount ?? 0) === 0)
    ) {
      return emptyOption(t('common.noData'))
    }
    const pointLabels = points.map((point) => point.label)
    // 轴标签只保留紧凑日期（跨天桶取结束日 MM/DD，同日桶取时分 HH:mm），完整起止区间保留在 tooltip
    const xAxisLabelFormatter = (value: string) => {
      if (value.includes(' - ')) {
        const endPart = value.split(' - ').at(-1)?.trim() ?? value
        return endPart.split(/\s+/)[0] ?? endPart
      }
      const parts = value.trim().split(/\s+/)
      return parts.length > 1 ? (parts.at(-1) ?? value) : value
    }
    const instanceName = t('capacityProfile.metricInstances')
    const instanceCounts = points.map((point) => point.instanceCount)
    const taskName = t('capacityProfile.metricTasks')
    const taskCounts = points.map((point) => point.taskCount)
    return buildLineOption({
      x: pointLabels,
      xAxisLabelFormatter,
      minInterval: 1,
      series: [
        {
          name: instanceName,
          data: instanceCounts,
          color: palette.primary,
          area: true,
        },
        {
          name: taskName,
          data: taskCounts,
          color: palette.teal,
        },
      ],
    })
  })
  const activeGroupBy = computed<CapacityProfileGroupBy>(
    () => (report.value?.groupBy as CapacityProfileGroupBy) || query.groupBy,
  )
  const rankingOption = computed(() => {
    const items = buildThroughputRanking(
      report.value?.rows ?? [],
      activeGroupBy.value,
      tenant.tenantId,
    )
    return items.length
      ? buildHorizontalTopNOption(
          items,
          chartPalette.value.success,
          t('capacityProfile.recordsPerSecondUnit'),
        )
      : emptyOption(t('common.noData'))
  })
  const latencyOption = computed(() => {
    const palette = chartPalette.value
    const latency = buildLatencyComparison(
      report.value?.rows ?? [],
      activeGroupBy.value,
      tenant.tenantId,
      6,
    )
    return latency.labels.length
      ? buildGroupedBarOption({
          x: latency.labels,
          yAxisName: 'ms',
          xAxisRotate: latency.labels.length > 3 ? 22 : 0,
          series: [
            {
              name: t('capacityProfile.colAvg'),
              data: latency.average,
              color: palette.primarySoft,
            },
            {
              name: t('capacityProfile.colP95'),
              data: latency.p95,
              color: palette.orange,
            },
          ],
        })
      : emptyOption(t('common.noData'))
  })

  const dimensionLabel = computed(() => {
    if (activeGroupBy.value === 'JOB') return t('capacityProfile.dimensionJob')
    if (activeGroupBy.value === 'WORKER') return t('capacityProfile.dimensionWorker')
    return t('capacityProfile.dimensionTenant')
  })

  function dimensionValue(row: CapacityProfileRow): string {
    return capacityDimensionValue(row, activeGroupBy.value, tenant.tenantId)
  }

  function secondaryDimensionValue(row: CapacityProfileRow): string {
    if (activeGroupBy.value === 'WORKER') return row.workerGroup || row.tenantId || '—'
    if (activeGroupBy.value === 'JOB') return row.tenantId || tenant.tenantId || '—'
    return report.value?.window?.from && report.value?.window?.to
      ? `${report.value.window.from} ~ ${report.value.window.to}`
      : '—'
  }

  function formatNumber(value: unknown): string {
    return fmtNumber(value)
  }

  function formatDuration(value: unknown): string {
    const ms = Number(value)
    if (!Number.isFinite(ms) || ms <= 0) return '0 ms'
    if (ms < 1000) return `${Math.round(ms)} ms`
    const seconds = ms / 1000
    if (seconds < 60) return `${seconds.toFixed(1)} s`
    return `${(seconds / 60).toFixed(1)} min`
  }

  function formatBytes(value: unknown): string {
    const bytes = Number(value)
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
    const units = ['B', 'KB', 'MB', 'GB', 'TB']
    let n = bytes
    let i = 0
    while (n >= 1024 && i < units.length - 1) {
      n /= 1024
      i += 1
    }
    return `${n.toFixed(i === 0 ? 0 : 1)} ${units[i]}`
  }

  async function load() {
    loading.value = true
    loadError.value = ''
    try {
      const [from, to] = range.value ?? defaultWindow()
      const buckets = buildCapacityBuckets([from, to])
      const mainReportRequest = getCapacityProfile({
        tenantId: tenant.tenantId,
        groupBy: query.groupBy,
        limit: query.limit,
        from,
        to,
      })
      const bucketReportRequests = buckets.map((bucket) =>
        getCapacityProfile({
          tenantId: tenant.tenantId,
          groupBy: 'TENANT',
          limit: 1,
          from: bucket.from,
          to: bucket.to,
        }),
      )
      const settledBucketReportRequest = Promise.allSettled(bucketReportRequests)
      const [mainReport, bucketResults] = await Promise.all([
        mainReportRequest,
        settledBucketReportRequest,
      ])
      report.value = mainReport
      detailPage.value = 1
      trendBuckets.value = buckets
      trendReports.value = bucketResults.map((result) =>
        result.status === 'fulfilled' ? result.value : null,
      )
      if (trendIncomplete.value) ElMessage.warning(t('capacityProfile.trendIncomplete'))
      else ElMessage.success(t('capacityProfile.loadOk'))
    } catch (error) {
      report.value = null
      trendBuckets.value = []
      trendReports.value = []
      loadError.value = userErrorMessage(error, t('capacityProfile.loadFailed'))
    } finally {
      loading.value = false
    }
  }

  function resetFilters() {
    query.groupBy = 'TENANT'
    query.limit = 50
    range.value = defaultWindow()
    void load()
  }

  useTenantReload(load)
</script>

<style scoped>
  .capacity-profile--embedded {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    gap: var(--page-block-gap);
    min-height: 0;
  }

  .capacity-result-bar {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 36px;
    padding: 0 12px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
    flex-wrap: wrap;
  }

  .capacity-mode-tabs {
    display: inline-flex;
    align-items: stretch;
    gap: 4px;
    align-self: stretch;
  }

  .capacity-mode-tab {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 0 10px;
    border: 0;
    background: transparent;
    color: var(--color-text-secondary);
    font: inherit;
    font-size: var(--font-size-sm);
    font-weight: 500;
    cursor: pointer;
    transition: color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .capacity-mode-tab::after {
    content: '';
    position: absolute;
    left: 6px;
    right: 6px;
    bottom: 0;
    height: 2px;
    border-radius: 2px 2px 0 0;
    background: transparent;
    transition: background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .capacity-mode-tab:hover {
    color: var(--color-text-primary);
  }

  .capacity-mode-tab.is-active {
    color: var(--color-primary-text);
    font-weight: 600;
  }

  .capacity-mode-tab.is-active::after {
    background: var(--color-primary);
  }

  .capacity-mode-tab:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: -2px;
    border-radius: var(--radius-sm);
  }

  .profile-compact-bar__stats {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
    font-size: var(--font-size-xs);
  }

  .profile-compact-bar__item {
    display: inline-flex;
    align-items: baseline;
    gap: 6px;
  }

  .profile-compact-bar__label {
    color: var(--color-text-tertiary);
  }

  .profile-compact-bar__val {
    font-weight: 600;
    color: var(--color-text-primary);
    font-variant-numeric: tabular-nums;
  }

  .profile-compact-bar__sep {
    width: 1px;
    height: 12px;
    background: var(--color-border);
  }

  .profile-grid {
    flex: 0 0 auto;
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: clamp(8px, 0.9vw, 10px);
    margin-top: 0;
  }

  @media (max-width: 1120px) {
    .profile-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  @media (max-width: 640px) {
    .profile-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .profile-grid :deep(.metric-card) {
    padding: 7px 12px;
  }

  .profile-grid :deep(.metric-card__value) {
    margin: 2px 0;
    font-size: var(--font-size-lg);
  }

  /* 桌面宽屏三图同排对照，未展开明细时自动吃满视口剩余高度（消除底部留白） */
  .capacity-charts {
    flex: 1 1 0;
    min-height: 260px;
    display: grid;
    grid-template-columns: 1.3fr 1fr 1fr;
    gap: clamp(8px, 1vw, 12px);
    margin-top: 0;
  }

  .capacity-card {
    display: flex;
    flex-direction: column;
    min-width: 0;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
    overflow: hidden;
  }

  .capacity-detail {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1 1 0;
    min-height: 220px;
  }

  .capacity-detail--table {
    background: transparent;
    border: none;
    border-radius: 0;
    overflow: visible;
  }

  .capacity-detail__body--table {
    padding: 0;
    overflow: visible;
  }

  .capacity-card__head {
    flex: 0 0 auto;
    padding: 7px 12px;
    border-bottom: 1px solid var(--color-border-light);
    font-size: var(--font-size-sm);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .capacity-card__body {
    flex: 1 1 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding: 8px 12px 10px;
  }

  .capacity-detail__body {
    flex: 1 1 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow-y: auto;
    padding: 8px 12px 10px;
  }

  .capacity-detail__body > .console-table {
    flex: 1 1 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  .capacity-detail__body > .console-table :deep(.el-table__inner-wrapper) {
    flex: 1 1 auto;
  }

  .capacity-detail__body > :deep(.table-pager-bar) {
    flex: 0 0 auto;
  }

  .capacity-chart-stage {
    position: relative;
    flex: 1 1 0;
    width: 100%;
    min-height: 140px;
    overflow: hidden;
  }

  .capacity-chart {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .profile-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-sm);
  }

  .profile-header__meta,
  .cell-main {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .profile-header__hint {
    margin-top: var(--space-xs);
    color: var(--color-text-tertiary);
    font-size: var(--font-size-sm);
    font-weight: 400;
  }

  .cell-stack {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .cell-sub {
    color: var(--color-text-tertiary);
    font-size: 12px;
  }

  .capacity-coverage {
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .capacity-coverage__meta-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 16px;
    padding: 9px 14px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
  }

  .capacity-coverage__meta-group {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .capacity-coverage__meta-group--scopes {
    flex: 1 1 260px;
  }

  .capacity-coverage__meta-divider {
    width: 1px;
    height: 16px;
    background: var(--color-border-light);
    flex-shrink: 0;
  }

  .capacity-coverage__meta-label {
    font-size: 12px;
    font-weight: 500;
    color: var(--color-text-tertiary);
    flex-shrink: 0;
  }

  .capacity-coverage__source-chip {
    display: inline-flex;
    align-items: center;
    height: 22px;
    padding: 0 8px;
    border: 1px solid color-mix(in srgb, var(--color-primary) 26%, var(--color-border-light));
    border-radius: var(--radius-sm);
    background: color-mix(in srgb, var(--color-primary) 6%, var(--color-bg-card));
    font-family: var(--font-mono);
    font-size: 12px;
    font-weight: 600;
    color: var(--color-primary-text);
  }

  .capacity-coverage__chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .capacity-coverage__scope-chip {
    display: inline-flex;
    align-items: center;
    height: 22px;
    padding: 0 8px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-pill);
    background: var(--surface-recessed);
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .capacity-coverage__panel {
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
    overflow: hidden;
  }

  .capacity-coverage__panel-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 36px;
    padding: 6px 14px;
    border-bottom: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--surface-recessed) 55%, var(--color-bg-card));
  }

  .capacity-coverage__panel-title-group {
    display: inline-flex;
    align-items: center;
    gap: 7px;
  }

  .capacity-coverage__panel-title {
    font-size: 12.5px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .capacity-coverage__count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    padding: 0 6px;
    border-radius: var(--radius-pill);
    font-size: 11px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .capacity-coverage__count.is-warn {
    color: var(--color-warning-text);
    background: color-mix(in srgb, var(--color-warning) 12%, var(--color-bg-card));
    border: 1px solid color-mix(in srgb, var(--color-warning) 28%, transparent);
  }

  .capacity-coverage__count.is-ok {
    color: var(--color-success-text);
    background: color-mix(in srgb, var(--color-success) 10%, var(--color-bg-card));
    border: 1px solid color-mix(in srgb, var(--color-success) 26%, transparent);
  }

  .capacity-coverage__list {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .capacity-coverage__gap {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 9px 14px;
    border-bottom: 1px solid var(--color-border-lighter);
    font-size: 12.5px;
    line-height: 1.5;
    color: var(--color-text-primary);
  }

  .capacity-coverage__gap:last-child {
    border-bottom: none;
  }

  .capacity-coverage__gap-index {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    margin-top: 1px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--color-warning) 12%, var(--color-bg-card));
    border: 1px solid color-mix(in srgb, var(--color-warning) 30%, transparent);
    color: var(--color-warning-text);
    font-size: 11px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    flex-shrink: 0;
  }

  .capacity-coverage__gap-text {
    min-width: 0;
    word-break: break-word;
  }

  .capacity-coverage__ok-row {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 12px 14px;
    font-size: 12.5px;
    color: var(--color-success-text);
  }

  .capacity-coverage__ok-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--color-success);
  }

  .capacity-coverage__muted {
    font-size: 12.5px;
    color: var(--color-text-tertiary);
  }

  .mt {
    margin-top: var(--page-block-gap);
  }

  @media (max-width: 1360px) {
    .capacity-charts {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .capacity-charts__trend {
      grid-column: 1 / -1;
    }
  }

  @media (max-width: 1080px) {
    .capacity-profile--embedded {
      height: auto;
      overflow: visible;
    }

    .capacity-detail {
      flex: 0 0 auto;
    }

    .capacity-detail__body {
      overflow-y: visible;
    }

    .profile-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .capacity-charts {
      grid-template-columns: 1fr;
    }

    .capacity-charts__trend {
      grid-column: auto;
    }
  }

  @media (max-width: 640px) {
    .profile-grid {
      grid-template-columns: 1fr;
    }

    .capacity-chart-stage {
      height: 16rem;
    }

    .profile-header {
      align-items: flex-start;
      flex-direction: column;
    }

    .profile-header__meta {
      flex-wrap: wrap;
    }
  }
</style>
