<template>
  <SectionCard v-if="tenant.tenantId" class="daily-progress-card ops-surface-card">
    <template v-if="!hideDatePicker" #header>
      <span>{{ t('dailyProgress.title') }}</span>
      <div class="daily-progress__header-right">
        <div class="daily-progress__toolbar">
          <label for="daily-progress-date">{{ t('dailyProgress.date') }}</label>
          <el-date-picker
            id="daily-progress-date"
            v-model="bizDate"
            type="date"
            size="small"
            value-format="YYYY-MM-DD"
            :clearable="false"
            :aria-label="t('dailyProgress.date')"
          />
          <el-button size="small" @click="bizDate = todayBusinessDate()">{{
            t('dailyProgress.today')
          }}</el-button>
        </div>
        <LiveStatusBadge :status="status" :last-refreshed-at="lastRefreshedAt" />
      </div>
    </template>

    <el-alert
      v-if="error"
      :title="t('dailyProgress.unavailable')"
      type="warning"
      :closable="false"
    />

    <!-- 首屏骨架按真实布局占位（5 阶段卡 + 明细表），数据到达后原位替换，避免通用长条骨架高度不符造成整页跳动 -->
    <div
      v-if="loading && !progress"
      class="dp-skeleton"
      role="status"
      aria-busy="true"
      :aria-label="t('common.loading')"
    >
      <el-skeleton animated>
        <template #template>
          <div class="dp-skeleton__stack">
            <div class="dp-funnel" aria-hidden="true">
              <div v-for="n in 5" :key="n" class="dp-skeleton__card">
                <div class="dp-skeleton__card-head">
                  <el-skeleton-item variant="text" class="dp-skeleton__name" />
                  <el-skeleton-item variant="text" class="dp-skeleton__ratio" />
                </div>
                <el-skeleton-item variant="text" class="dp-skeleton__total" />
                <el-skeleton-item variant="text" class="dp-skeleton__chip" />
                <el-skeleton-item variant="text" class="dp-skeleton__track" />
              </div>
            </div>
            <div class="dp-surface-panel dp-skeleton__panel" aria-hidden="true">
              <el-skeleton-item variant="text" class="dp-skeleton__title" />
              <div class="dp-skeleton__thead" />
              <div v-for="n in 5" :key="n" class="dp-skeleton__row">
                <el-skeleton-item variant="text" class="dp-skeleton__cell-scope" />
                <el-skeleton-item variant="text" class="dp-skeleton__cell-nums" />
                <el-skeleton-item variant="text" class="dp-skeleton__cell-pct" />
              </div>
            </div>
          </div>
        </template>
      </el-skeleton>
    </div>

    <DataState
      v-else
      :loading="false"
      :has-data="Boolean(progress)"
      :empty-text="t('dailyProgress.noWork')"
    >
      <template v-if="progress">
        <!-- 1. 顶部 5 阶段执行漏斗概览卡：一眼扫清全链路从计划到任务的推进状态 -->
        <section class="dp-funnel" :aria-label="t('dailyProgress.title')">
          <button
            v-for="(row, index) in rows"
            :key="row.scope"
            type="button"
            class="dp-stage-card"
            :class="{
              'is-active': activeScope === row.scope,
              'is-empty': row.total === 0,
              'has-danger': row.failed > 0,
            }"
            @mouseenter="activeScope = row.scope"
            @mouseleave="activeScope = null"
            @focus="activeScope = row.scope"
            @blur="activeScope = null"
            @click="activeScope = activeScope === row.scope ? null : row.scope"
          >
            <div class="dp-stage-card__head">
              <span class="dp-stage-card__step">{{ String(index + 1).padStart(2, '0') }}</span>
              <span class="dp-stage-card__name">{{ scopeLabel(row.scope) }}</span>
              <span class="dp-stage-card__ratio" :class="stageRatioClass(row)">
                {{ row.percentage == null ? t('dailyProgress.unknown') : `${row.percentage}%` }}
              </span>
            </div>

            <div class="dp-stage-card__metric">
              <span class="dp-stage-card__total">{{ row.total }}</span>
              <span class="dp-stage-card__sub">
                <template v-if="row.total > 0">
                  {{ t('dailyProgress.endedInline', { n: row.ended }) }}
                </template>
                <template v-else>
                  {{ t('dailyProgress.noRecordsShort') }}
                </template>
              </span>
            </div>

            <div v-if="stageHighlights(row).length" class="dp-stage-card__chips">
              <span
                v-for="chip in stageHighlights(row)"
                :key="chip.bucket"
                class="dp-mini-chip"
                :class="`dp-mini-chip--${chip.bucket}`"
              >
                <i class="dp-dot" aria-hidden="true" />
                <span>{{ t(`dailyProgress.${chip.bucket}`) }}</span>
                <b>{{ chip.count }}</b>
              </span>
            </div>
            <div v-else class="dp-stage-card__chips dp-stage-card__chips--empty">—</div>

            <!-- 始终渲染圆角轨道底色，0 记录或未确定态也有明确视觉锚点 -->
            <div
              class="dp-stage-card__track"
              :class="{ 'is-indeterminate': isUndeterminedPlan(row.scope) }"
              aria-hidden="true"
            >
              <template v-if="row.total > 0 && !isUndeterminedPlan(row.scope)">
                <span
                  v-for="seg in stageSegments(row)"
                  :key="seg.bucket"
                  class="dp-stage-card__seg"
                  :class="`dp-seg--${seg.bucket}`"
                  :style="{ width: `${seg.percent}%` }"
                />
              </template>
            </div>
          </button>
        </section>

        <!-- 2. 计划覆盖提示条：仅覆盖不完整（需处置）时占行；覆盖完整收为下方面板标题旁的轻量胶囊，未启用计划口径收进副标题，保证一屏展示 -->
        <div
          v-if="coverageTone === 'warning'"
          class="dp-coverage dp-coverage--warning"
          role="status"
        >
          <el-icon class="dp-coverage__icon">
            <TriangleAlert />
          </el-icon>
          <span class="dp-coverage__text">{{ coverageMessage }}</span>
          <span v-if="progress.coverage.scheduledDefinitions > 0" class="dp-coverage__badge">
            {{ coverageBadgeText }}
          </span>
        </div>

        <!-- 3. 状态分布图 & 执行明细表二合一单卡：同源数据不再重复叠放，右上角轻切换 -->
        <section class="dp-surface-panel dp-chart-panel">
          <div class="dp-panel-head">
            <div class="dp-panel-head__left">
              <h3 class="dp-panel-head__title">
                {{
                  detailView === 'chart'
                    ? t('dailyProgress.chartLabel')
                    : t('dailyProgress.tableTitle')
                }}
              </h3>
              <span class="dp-panel-head__sub">{{
                coverageTone === 'info' ? coverageMessage : t('dailyProgress.chartSub')
              }}</span>
              <el-tooltip
                v-if="coverageTone === 'success'"
                :content="coverageMessage"
                placement="top-start"
                :show-after="150"
                :trigger-keys="[]"
              >
                <span
                  tabindex="0"
                  role="note"
                  class="dp-coverage-pill"
                  :aria-label="coverageMessage"
                >
                  <CircleCheck :size="12" aria-hidden="true" />
                  <span>{{ coverageBadgeText }}</span>
                </span>
              </el-tooltip>
              <el-tooltip
                :content="t('dailyProgress.scopeHint')"
                placement="top-start"
                :show-after="150"
                :trigger-keys="[]"
              >
                <span
                  tabindex="0"
                  role="note"
                  class="dp-panel-head__info"
                  :aria-label="t('dailyProgress.scopeHint')"
                >
                  <Info :size="13" aria-hidden="true" />
                </span>
              </el-tooltip>
            </div>
            <div class="dp-panel-head__right">
              <ul v-if="detailView === 'chart'" class="dp-legend" aria-hidden="true">
                <li
                  v-for="item in legendItems"
                  :key="item.bucket"
                  class="dp-legend__item"
                  :class="{ 'is-zero': item.total === 0 }"
                >
                  <i class="dp-dot" :class="`dp-dot--${item.bucket}`" />
                  <span>{{ t(`dailyProgress.${item.bucket}`) }}</span>
                  <b v-if="item.total > 0">{{ item.total }}</b>
                </li>
              </ul>
              <div
                class="dp-view-toggle"
                role="tablist"
                :aria-label="t('dailyProgress.chartLabel')"
              >
                <button
                  type="button"
                  role="tab"
                  class="dp-view-toggle__btn"
                  :class="{ 'is-active': detailView === 'chart' }"
                  :aria-selected="detailView === 'chart'"
                  @click="detailView = 'chart'"
                >
                  <ChartBar :size="12" aria-hidden="true" />
                  <span>{{ t('dailyProgress.viewChart') }}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  class="dp-view-toggle__btn"
                  :class="{ 'is-active': detailView === 'table' }"
                  :aria-selected="detailView === 'table'"
                  @click="detailView = 'table'"
                >
                  <Table2 :size="12" aria-hidden="true" />
                  <span>{{ t('dailyProgress.viewTable') }}</span>
                </button>
              </div>
            </div>
          </div>

          <div v-if="detailView === 'chart'" class="daily-progress__chart-stage">
            <VChart
              class="daily-progress__chart"
              :option="chartOption"
              :theme="chartTheme"
              autoresize
              role="img"
              :aria-label="t('dailyProgress.chartLabel')"
            />
          </div>

          <div
            v-else
            class="daily-progress__table-scroll"
            :data-active-row="activeRowNumber"
            role="region"
            tabindex="0"
            :aria-label="t('dailyProgress.tableCaption')"
          >
            <el-table
              :data="rows"
              row-key="scope"
              size="small"
              class="daily-progress__table"
              :aria-label="t('dailyProgress.tableCaption')"
              @cell-mouse-enter="(row: DailyProgressRow) => (activeScope = row.scope)"
              @cell-mouse-leave="() => (activeScope = null)"
            >
              <template #empty>
                <EmptyState :description="t('common.noData')" :image-size="64" />
              </template>
              <el-table-column :label="t('dailyProgress.scope')" min-width="120">
                <template #default="{ row, $index }">
                  <div class="dp-scope-cell">
                    <span class="dp-scope-cell__idx">{{
                      String($index + 1).padStart(2, '0')
                    }}</span>
                    <span class="dp-scope-cell__label">{{ scopeLabel(row?.scope) }}</span>
                  </div>
                </template>
              </el-table-column>
              <el-table-column
                prop="total"
                :label="t('dailyProgress.denominator')"
                width="92"
                align="center"
              >
                <template #default="{ row }">
                  <span class="dp-num dp-num--total" :class="{ 'is-zero': row.total === 0 }">{{
                    row.total
                  }}</span>
                </template>
              </el-table-column>
              <el-table-column
                v-if="!isCompact"
                prop="ended"
                :label="t('dailyProgress.ended')"
                width="68"
                align="center"
              >
                <template #default="{ row }">
                  <span class="dp-num" :class="{ 'is-zero': row.ended === 0 }">{{
                    row.ended
                  }}</span>
                </template>
              </el-table-column>
              <el-table-column
                v-for="bucket in buckets"
                :key="bucket"
                :prop="bucket"
                :width="bucketColumnWidth(bucket)"
                align="center"
              >
                <template #header>
                  <span class="dp-th-bucket" :class="{ 'is-zero': zeroBuckets.has(bucket) }">
                    <i class="dp-dot" :class="`dp-dot--${bucket}`" aria-hidden="true" />
                    <span>{{ t(`dailyProgress.${bucket}`) }}</span>
                  </span>
                </template>
                <template #default="{ row }">
                  <span
                    class="dp-bucket-val"
                    :class="[`dp-bucket-val--${bucket}`, { 'is-zero': row[bucket] === 0 }]"
                    >{{ row[bucket] }}</span
                  >
                </template>
              </el-table-column>
              <el-table-column :label="t('dailyProgress.percentage')" width="116" align="right">
                <template #default="{ row }">
                  <div v-if="row.percentage != null" class="dp-pct-cell">
                    <span class="dp-pct-cell__track" aria-hidden="true">
                      <span
                        class="dp-pct-cell__fill"
                        :class="{ 'is-complete': row.percentage === 100 }"
                        :style="{ width: `${row.percentage}%` }"
                      />
                    </span>
                    <span
                      class="dp-pct-cell__text"
                      :class="{ 'is-complete': row.percentage === 100 }"
                    >
                      {{ `${row.percentage}%` }}
                    </span>
                  </div>
                  <span
                    v-else
                    class="dp-unknown-pill"
                    :class="{ 'is-warning': isUndeterminedPlan(row.scope) }"
                  >
                    {{ t('dailyProgress.unknown') }}
                  </span>
                </template>
              </el-table-column>
            </el-table>
          </div>
        </section>
      </template>
    </DataState>
  </SectionCard>
</template>

<script setup lang="ts">
  import '@/charts/echarts'
  import VChart from 'vue-echarts'
  import { computed, onMounted, onUnmounted, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ChartBar, CircleCheck, Info, Table2, TriangleAlert } from '@lucide/vue'
  import { useTenantStore } from '@/stores/tenant'
  import { useChartTheme } from '@/composables/useChartTheme'
  import { useDailyProgress } from '@/composables/useDailyProgress'
  import { useResponsive } from '@/composables/useResponsive'
  import { todayBusinessDate } from '@/utils/datetime'
  import {
    dailyProgressRows,
    DAILY_PROGRESS_BUCKETS,
    type DailyProgressBucket,
  } from '@/utils/dailyProgress'
  import SectionCard from '@/components/common/SectionCard.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import LiveStatusBadge from '@/components/common/LiveStatusBadge.vue'
  import DataState from '@/components/common/DataState.vue'

  type DailyProgressRow = ReturnType<typeof dailyProgressRows>[number]

  const props = defineProps<{
    bizDate?: string
    hideDatePicker?: boolean
  }>()
  const emit = defineEmits<{
    'update:bizDate': [value: string]
  }>()

  const { t } = useI18n()
  const detailView = ref<'chart' | 'table'>('table')
  const BUCKET_COLUMN_WIDTHS: Record<DailyProgressBucket, number> = {
    succeeded: 80,
    failed: 80,
    active: 88,
    pending: 136,
    skipped: 120,
    other: 100,
  }
  const { isDesktop, isCompact } = useResponsive()
  const BUCKET_COLUMN_WIDTHS_COMPACT: Record<DailyProgressBucket, number> = {
    succeeded: 72,
    failed: 72,
    active: 80,
    pending: 112,
    skipped: 100,
    other: 84,
  }
  function bucketColumnWidth(bucket: DailyProgressBucket) {
    return isDesktop.value ? BUCKET_COLUMN_WIDTHS[bucket] : BUCKET_COLUMN_WIDTHS_COMPACT[bucket]
  }
  function scopeLabel(scope: unknown) {
    return typeof scope === 'string' ? t(`dailyProgress.${scope}`) : t('dailyProgress.unknown')
  }
  const tenant = useTenantStore()
  const internalBizDate = ref(todayBusinessDate())
  const bizDate = computed({
    get: () => props.bizDate || internalBizDate.value,
    set: (next: string) => {
      if (!next) return
      if (props.bizDate !== undefined) emit('update:bizDate', next)
      else internalBizDate.value = next
    },
  })
  const { progress, status, loading, error, lastRefreshedAt, refresh } = useDailyProgress(
    () => tenant.tenantId,
    bizDate,
  )
  // 供首页顶部刷新按钮与今日运行工具条复用加载态及实时状态
  defineExpose({ refresh, loading, status, lastRefreshedAt })

  const activeScope = ref<string | null>(null)
  const rows = computed(() => (progress.value ? dailyProgressRows(progress.value) : []))
  const buckets = DAILY_PROGRESS_BUCKETS

  const { isDark: isDarkTheme, chartTheme, chartPalette } = useChartTheme()

  const coverageTone = computed<'warning' | 'success' | 'info'>(() => {
    const cov = progress.value?.coverage
    if (!cov) return 'info'
    if (cov.uncoveredDefinitions > 0) return 'warning'
    return cov.scheduledDefinitions > 0 ? 'success' : 'info'
  })

  const coverageMessage = computed(() => {
    const cov = progress.value?.coverage
    if (!cov) return ''
    if (cov.uncoveredDefinitions > 0) {
      return t('dailyProgress.incomplete', {
        missing: cov.uncoveredDefinitions,
        total: cov.scheduledDefinitions,
      })
    }
    return t(cov.scheduledDefinitions ? 'dailyProgress.complete' : 'dailyProgress.noSchedules')
  })

  const coverageBadgeText = computed(() => {
    const cov = progress.value?.coverage
    if (!cov || !cov.scheduledDefinitions) return ''
    if (cov.uncoveredDefinitions > 0) {
      return t('dailyProgress.coveragePending', {
        missing: cov.uncoveredDefinitions,
        total: cov.scheduledDefinitions,
      })
    }
    const covered = Math.max(0, cov.scheduledDefinitions - cov.uncoveredDefinitions)
    return t('dailyProgress.coverageCovered', {
      covered,
      total: cov.scheduledDefinitions,
    })
  })

  function isUndeterminedPlan(scope: string): boolean {
    return (
      scope === 'SCHEDULED_OCCURRENCE' && Boolean(progress.value?.coverage.uncoveredDefinitions)
    )
  }

  function stageRatioClass(row: DailyProgressRow): string {
    if (row.percentage === 100) return 'is-complete'
    if (row.percentage != null) return 'is-progress'
    if (isUndeterminedPlan(row.scope)) return 'is-warning'
    return 'is-muted'
  }

  const HIGHLIGHT_PRIORITY: readonly DailyProgressBucket[] = [
    'failed',
    'active',
    'pending',
    'succeeded',
    'skipped',
    'other',
  ]

  function stageHighlights(
    row: DailyProgressRow,
  ): Array<{ bucket: DailyProgressBucket; count: number }> {
    const nonZero = HIGHLIGHT_PRIORITY.filter((bucket) => row[bucket] > 0).map((bucket) => ({
      bucket,
      count: row[bucket],
    }))
    return nonZero.slice(0, 2)
  }

  function stageSegments(
    row: DailyProgressRow,
  ): Array<{ bucket: DailyProgressBucket; percent: number }> {
    if (row.total <= 0) return []
    return buckets
      .filter((bucket) => row[bucket] > 0)
      .map((bucket) => ({
        bucket,
        percent: Math.max(2, (100 * row[bucket]) / row.total),
      }))
  }

  const legendItems = computed(() =>
    buckets.map((bucket) => ({
      bucket,
      total: rows.value.reduce((sum, row) => sum + row[bucket], 0),
    })),
  )

  // 全行为 0 的状态列表头降噪，让有数据的列更易扫读（列仍保留，保证口径稳定）
  const zeroBuckets = computed(
    () => new Set(legendItems.value.filter((item) => item.total === 0).map((item) => item.bucket)),
  )

  // 当前高亮行号（1 起）挂在表格外层 data 属性上，由 CSS nth-child 着色：
  // 不经 row-class-name 触发 el-table 行重渲染，避免行 class 残留造成多行同时高亮
  const activeRowNumber = computed(() => {
    const index = rows.value.findIndex((row) => row.scope === activeScope.value)
    return index >= 0 ? index + 1 : undefined
  })

  const colors = computed(() => {
    const p = chartPalette.value
    return [p.success, p.danger, p.primary, p.warning, p.neutral, p.teal]
  })

  function bucketBarRadius(rowIndex: number, bucketIndex: number): number[] {
    const row = rows.value[rowIndex]
    if (!row || row.total <= 0) return [0, 0, 0, 0]
    const activeIndices = buckets
      .map((bucket, idx) => (row[bucket] > 0 ? idx : -1))
      .filter((idx) => idx >= 0)
    if (!activeIndices.length) return [0, 0, 0, 0]
    const isFirst = activeIndices[0] === bucketIndex
    const isLast = activeIndices[activeIndices.length - 1] === bucketIndex
    const left = isFirst ? 5 : 0
    const right = isLast ? 5 : 0
    return [left, right, right, left]
  }

  function escapeTooltipText(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }

  const chartOption = computed(() => {
    const trackBg = isDarkTheme.value ? 'rgba(148, 163, 184, 0.10)' : 'rgba(15, 23, 42, 0.05)'
    const splitColor = isDarkTheme.value ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)'
    const paletteColors = colors.value
    return {
      animation: false,
      grid: { left: 10, right: 20, top: 8, bottom: 8, containLabel: true },
      tooltip: {
        trigger: 'axis',
        confine: true,
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : []
          const first = list[0] as { dataIndex?: number } | undefined
          const row = first?.dataIndex != null ? rows.value[first.dataIndex] : undefined
          if (!row) return ''
          const title = escapeTooltipText(t(`dailyProgress.${row.scope}`))
          const header = `<div style="font-weight:600;margin-bottom:6px;">${title} <span style="opacity:.7;font-weight:500;">(${row.total.toLocaleString()})</span></div>`
          const lines = buckets
            .map((bucket, idx) => {
              const count = row[bucket]
              if (count <= 0) return ''
              const pct = row.total > 0 ? Math.round((1000 * count) / row.total) / 10 : 0
              const swatch = `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${paletteColors[idx]};margin-right:6px;"></span>`
              const label = escapeTooltipText(t(`dailyProgress.${bucket}`))
              return `<div style="display:flex;align-items:center;justify-content:space-between;gap:14px;line-height:1.6;"><span>${swatch}${label}</span><b>${count.toLocaleString()} (${pct}%)</b></div>`
            })
            .filter(Boolean)
            .join('')
          return (
            header +
            (lines || `<div style="opacity:.7;">${escapeTooltipText(t('common.noData'))}</div>`)
          )
        },
      },
      legend: { show: false },
      xAxis: {
        type: 'value',
        min: 0,
        max: 100,
        interval: 25,
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { lineStyle: { type: 'dashed', color: splitColor } },
        axisLabel: { formatter: '{value}%', fontSize: 11 },
      },
      yAxis: {
        type: 'category',
        inverse: true,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { fontSize: 12, margin: 12 },
        data: rows.value.map((row) => t(`dailyProgress.${row.scope}`)),
      },
      series: buckets.map((bucket, index) => ({
        name: t(`dailyProgress.${bucket}`),
        type: 'bar',
        stack: 'state',
        barWidth: 10,
        showBackground: index === 0,
        backgroundStyle: {
          color: trackBg,
          borderRadius: 999,
        },
        itemStyle: {
          color: paletteColors[index],
          opacity: bucket === 'succeeded' ? 0.62 : 0.78,
        },
        data: rows.value.map((row, rowIndex) => {
          const undetermined = isUndeterminedPlan(row.scope)
          const pct = undetermined
            ? null
            : row.total
              ? Math.round((10000 * row[bucket]) / row.total) / 100
              : 0
          return {
            value: pct,
            itemStyle: { borderRadius: bucketBarRadius(rowIndex, index) },
          }
        }),
      })),
    }
  })

  let lastToday = todayBusinessDate()
  let rollover: ReturnType<typeof setInterval> | undefined
  onMounted(() => {
    rollover = setInterval(() => {
      const next = todayBusinessDate()
      if (bizDate.value === lastToday) bizDate.value = next
      lastToday = next
    }, 60_000)
  })
  onUnmounted(() => clearInterval(rollover))
</script>

<style scoped src="./TenantDailyProgress.css"></style>
