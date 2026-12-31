<template>
  <PageContainer>
    <div class="workspace-card workspace-card--flat-body">
      <div class="workspace-card__bar">
        <div class="workspace-card__bar-left">
          <el-tabs v-model="activeTab" class="pill-tabs pill-tabs--nav-only">
            <el-tab-pane :label="t('reportExportHub.tabExports')" name="exports" />
            <el-tab-pane :label="t('reportExportHub.tabTrend')" name="trend" />
          </el-tabs>
        </div>
        <div class="workspace-card__bar-right">
          <RelatedPageLinks :paths="['/observability/usage', '/ops/capacity-profile']" />
        </div>
      </div>

      <div class="workspace-card__body">
        <!-- 趋势分析 tab:KPI 行 + 近 7 日执行量堆叠柱(全部真实数据;dump 的环比 ±% 无数据源,不编造) -->
        <div v-if="activeTab === 'trend'" v-loading="trendLoading" class="rp-trend-view">
          <div class="rp-kpis">
            <div v-for="k in kpis" :key="k.label" class="rp-kpi" :style="{ '--kpi-tone': k.tone }">
              <div class="rp-kpi__label">{{ k.label }}</div>
              <div class="rp-kpi__row">
                <span class="rp-kpi__value">{{ k.value }}</span>
              </div>
            </div>
          </div>
          <p class="rp-trend__basis">{{ t('reportExportHub.trendWindowHint') }}</p>

          <div class="rp-chart">
            <div class="rp-chart__head">
              <div class="rp-chart__title">{{ t('reportExportHub.trendTitle') }}</div>
              <span class="rp-chart__spacer" />
              <div class="rp-chart__legend">
                <span class="rp-legend">
                  <span class="rp-legend__swatch rp-legend__swatch--success" />
                  {{ t('reportExportHub.legendSuccess') }}
                </span>
                <span class="rp-legend">
                  <span class="rp-legend__swatch rp-legend__swatch--failed" />
                  {{ t('reportExportHub.legendFailed') }}
                </span>
              </div>
            </div>
            <div v-if="!trendError" class="rp-plot">
              <div class="rp-plot__y-axis" aria-hidden="true">
                <span v-for="tick in trendYAxisTicks" :key="tick">{{ tick }}</span>
              </div>
              <div class="rp-plot__main">
                <div class="rp-plot__grid" aria-hidden="true"><i /><i /><i /></div>
                <div class="rp-bars">
                  <div
                    v-for="d in trendDays"
                    :key="d.day"
                    class="rp-bar"
                    role="img"
                    :aria-label="`${d.day} · ${t('reportExportHub.legendSuccess')} ${d.success} / ${t('reportExportHub.legendFailed')} ${d.failed}`"
                    :title="`${d.day} · ${t('reportExportHub.legendSuccess')} ${d.success} / ${t('reportExportHub.legendFailed')} ${d.failed}`"
                  >
                    <div class="rp-bar__plot">
                      <div class="rp-bar__stack" :style="{ height: d.heightPct }">
                        <div
                          v-if="d.failed > 0"
                          class="rp-bar__seg rp-bar__seg--failed"
                          :style="{ height: d.failedPct }"
                        />
                        <div
                          v-if="d.success > 0"
                          class="rp-bar__seg rp-bar__seg--success"
                          :style="{ height: d.successPct }"
                        />
                      </div>
                    </div>
                    <div class="rp-bar__label">{{ d.label }}</div>
                  </div>
                </div>
              </div>
            </div>
            <EmptyState
              v-else-if="!trendLoading"
              :title="t('reportExportHub.trendTitle')"
              :description="t('reportExportHub.trendEmpty')"
              :image-size="64"
            />
          </div>

          <div v-if="!trendError && trendDays.length" class="rp-daily-table-card">
            <el-table :data="trendTableRows" size="small" stripe border class="console-table">
              <el-table-column prop="day" :label="t('usageSummary.date')" min-width="140" />
              <el-table-column
                prop="total"
                :label="t('reportExportHub.kpiTotalRuns')"
                width="120"
                align="right"
              />
              <el-table-column
                prop="success"
                :label="t('reportExportHub.legendSuccess')"
                width="120"
                align="right"
              />
              <el-table-column
                prop="failed"
                :label="t('reportExportHub.legendFailed')"
                width="120"
                align="right"
              />
              <el-table-column
                prop="rateText"
                :label="t('reportExportHub.kpiSuccessRate')"
                width="120"
                align="right"
              />
            </el-table>
          </div>
        </div>

        <!-- 导出中心 tab:分类筛选 + 共享日期范围 + 关键词搜索 + 卡片网格 -->
        <div v-else class="export-hub">
          <div class="export-hub__toolbar">
            <div
              class="export-hub__categories"
              role="tablist"
              :aria-label="t('reportExportHub.cardTitle')"
            >
              <button
                v-for="cat in categoryTabs"
                :key="cat.key"
                type="button"
                role="tab"
                class="export-cat-pill"
                :class="{ 'is-active': activeCategory === cat.key }"
                :aria-selected="activeCategory === cat.key"
                @click="activeCategory = cat.key"
              >
                <span>{{ cat.label }}</span>
                <span class="export-cat-pill__count">{{ cat.count }}</span>
              </button>
            </div>
            <div class="export-hub__controls">
              <div class="export-hub__date">
                <DateRangePresetPicker
                  v-model="exportDateRange"
                  type="daterange"
                  default-preset="all"
                  :include-all="true"
                />
              </div>
              <el-input
                v-model="keyword"
                :prefix-icon="Search"
                :placeholder="t('reportExportHub.searchPlaceholder')"
                :aria-label="t('reportExportHub.searchPlaceholder')"
                clearable
                class="search"
              />
              <HelpLabel :tip="t('reportExportHub.hintText')" />
            </div>
          </div>

          <div class="workspace-stage">
            <div class="workspace-stage__body">
              <div v-if="filteredReports.length > 0" class="grid">
                <article
                  v-for="r in filteredReports"
                  :key="r.key"
                  :data-report-key="r.key"
                  class="report-card"
                  :class="{ 'report-card--focused': focusedReportKey === r.key }"
                >
                  <span class="report-card__icon" aria-hidden="true">
                    <FileSpreadsheet :size="16" />
                  </span>
                  <div class="report-card__main">
                    <div class="report-card__title">
                      <span>{{ r.label }}</span>
                      <el-tag
                        v-if="r.badge"
                        size="small"
                        effect="plain"
                        :type="r.badgeType ?? 'info'"
                      >
                        {{ r.badge }}
                      </el-tag>
                      <span
                        v-if="r.dateRangeMode && exportDateRange"
                        class="report-card__date-pill"
                      >
                        {{ t('reportExportHub.dateRangeAppliedTag') }}
                      </span>
                    </div>
                    <div class="report-card__meta">{{ r.desc }}</div>
                    <div class="report-card__footer">
                      <router-link
                        v-if="r.sourcePath && canOpenPath(r.sourcePath)"
                        :to="r.sourceTo ?? r.sourcePath"
                        class="report-card__link"
                      >
                        <span>{{ t('reportExportHub.viewListLink') }}</span>
                        <ArrowUpRight :size="12" aria-hidden="true" />
                      </router-link>
                      <el-select
                        v-if="r.key === 'scheduler-history'"
                        v-model="historyLimit"
                        size="small"
                        class="report-card__limit"
                        :aria-label="t('reportExportHub.historyLimitLabel')"
                      >
                        <el-option
                          v-for="n in HISTORY_LIMIT_OPTIONS"
                          :key="n"
                          :label="t('reportExportHub.historyLimitOption', { count: n })"
                          :value="n"
                        />
                      </el-select>
                      <span class="report-card__file" :title="r.file">{{ r.file }}</span>
                    </div>
                  </div>
                  <div class="report-card__aside">
                    <el-tooltip
                      :content="`${t('reportExportHub.btnDownload')} ${r.file}`"
                      placement="top"
                      :show-after="150"
                      :trigger-keys="[]"
                    >
                      <el-button
                        type="primary"
                        plain
                        size="small"
                        class="report-card__dl-btn"
                        :icon="Download"
                        :aria-label="`${t('reportExportHub.btnDownload')} ${r.label}`"
                        :loading="loadingKey === r.key"
                        :disabled="loadingKey !== ''"
                        @click="downloadOne(r)"
                      />
                    </el-tooltip>
                  </div>
                </article>
              </div>

              <EmptyState v-else :description="t('reportExportHub.emptyDesc')" :image-size="72" />
            </div>
          </div>
        </div>
      </div>
    </div>
  </PageContainer>
</template>

<script setup lang="ts">
  import { computed, nextTick, ref, watch } from 'vue'
  import { useRoute } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { ArrowUpRight, Download, FileSpreadsheet, Search } from '@lucide/vue'
  import {
    downloadReportExcel,
    triggerExcelBlobDownload,
    type ReportExcelKey,
    type ReportHubItemKey,
  } from '@/api/reports'
  import { resolveDownloadedFilename, tenantPackageExport } from '@/api/tenantPackageExcel'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { getDashboardJobStats, getDashboardSlaCompliance } from '@/api/dashboard'
  import { hasAnyAuthorityRole, PRIVILEGED_READ_ROLES } from '@/constants/role'
  import {
    dateRangeToIsoInstants,
    fmtDurationSeconds,
    readBusinessTimezone,
    recentBusinessDates,
  } from '@/utils/datetime'
  import { currentAuthSession } from '@/api/authSession'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useRouteTab } from '@/composables/useRouteTab'
  import { useRouteAccess } from '@/composables/useRouteAccess'
  import { usePermission } from '@/composables/usePermission'
  import PageContainer from '@/components/common/PageContainer.vue'
  import RelatedPageLinks from '@/components/common/RelatedPageLinks.vue'
  import HelpLabel from '@/components/common/HelpLabel.vue'
  import DateRangePresetPicker from '@/components/common/DateRangePresetPicker.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import { fmtNumber } from '@/utils/number'
  import { buildReportCards, type ReportCard, type ReportCategory } from './reportCatalog'

  const { t } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const tenant = useTenantStore()
  const { canOpenPath } = useRouteAccess()
  const { hasPermission } = usePermission()

  const loadingKey = ref<ReportHubItemKey | ''>('')
  const keyword = ref('')
  const exportDateRange = ref<[string, string] | null>(null)
  const historyLimit = ref(20)
  const HISTORY_LIMIT_OPTIONS = [20, 50, 100, 200] as const

  const activeCategory = ref<ReportCategory>('all')
  const focusedReportKey = ref<ReportHubItemKey | ''>('')

  const activeTab = useRouteTab<'exports' | 'trend'>({
    tabs: ['exports', 'trend'],
    defaultTab: 'exports',
    omitDefault: true,
  })

  // ═══════════════════════════════════════
  // 趋势分析(BE dashboard/job-stats + sla-compliance,近 7 日)
  // ═══════════════════════════════════════
  const TREND_DAYS = 7
  const trendLoading = ref(false)
  const trendError = ref(false)
  interface TrendRow {
    day: string
    success: number
    failed: number
  }
  const trendRows = ref<TrendRow[]>([])
  const slaOnTime = ref<number | null>(null)
  const slaTotal = ref<number | null>(null)
  const avgDurationSeconds = ref<number | null>(null)
  const totalRuns = ref<number | null>(null)
  const successRuns = ref<number | null>(null)

  function asNum(v: unknown): number {
    const n = Number(v)
    return Number.isFinite(n) ? n : 0
  }

  const trendScope = useTenantRequestScope()
  const exportScope = useTenantRequestScope()

  async function loadTrend() {
    const scope = trendScope.begin()
    if (!scope.tenantId) return
    trendLoading.value = true
    trendError.value = false
    try {
      const [jobStats, sla] = await Promise.all([
        getDashboardJobStats(scope.tenantId, TREND_DAYS),
        getDashboardSlaCompliance(scope.tenantId, TREND_DAYS),
      ])
      if (!trendScope.isCurrent(scope)) return
      // dailyTrend: [{ day, status, count }] → 按日聚合成功/失败;总执行 = 全状态求和
      const rows = Array.isArray((jobStats as Record<string, unknown>).dailyTrend)
        ? ((jobStats as Record<string, unknown>).dailyTrend as Record<string, unknown>[])
        : []
      const byDay = new Map<string, TrendRow>()
      let total = 0
      let success = 0
      for (const r of rows) {
        const day = String(r.day ?? '')
        if (!day) continue
        const statusText = String(r.status ?? '')
        const status = statusText.toUpperCase()
        const count = asNum(r.count)
        total += count
        const item = byDay.get(day) ?? { day, success: 0, failed: 0 }
        if (status === 'SUCCESS' || status === 'COMPLETED') {
          item.success += count
          success += count
        } else if (status === 'FAILED') {
          item.failed += count
        }
        byDay.set(day, item)
      }
      trendRows.value = [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day))
      totalRuns.value = total
      successRuns.value = success

      const s = sla as Record<string, unknown>
      slaOnTime.value = asNum(s.onTime)
      slaTotal.value = asNum(s.totalWithSla)
      avgDurationSeconds.value = s.avgDurationSeconds == null ? null : asNum(s.avgDurationSeconds)
    } catch {
      if (!trendScope.isCurrent(scope)) return
      trendRows.value = []
      trendError.value = true
      totalRuns.value = null
      successRuns.value = null
      slaOnTime.value = null
      slaTotal.value = null
      avgDurationSeconds.value = null
    } finally {
      if (trendScope.isCurrent(scope)) trendLoading.value = false
    }
  }

  function trendAxisScale(maxValue: number): number {
    const roundedToFive = Math.ceil(maxValue / 5) * 5
    return Math.max(1, roundedToFive)
  }

  // KPI 行:总执行/成功率/平均耗时/SLA 达标率(缺数据显示 —,不编造)
  const kpis = computed(() => {
    const total = totalRuns.value
    const success = successRuns.value
    const successRate =
      total != null && success != null && total > 0
        ? `${((success / total) * 100).toFixed(1)}%`
        : '—'
    const avg =
      avgDurationSeconds.value != null ? fmtDurationSeconds(avgDurationSeconds.value) : '—'
    const slaRate =
      slaTotal.value != null && slaTotal.value > 0 && slaOnTime.value != null
        ? `${((slaOnTime.value / slaTotal.value) * 100).toFixed(1)}%`
        : '—'
    return [
      {
        label: t('reportExportHub.kpiTotalRuns'),
        value: total != null ? fmtNumber(total) : '—',
        tone: 'var(--color-primary)',
      },
      {
        label: t('reportExportHub.kpiSuccessRate'),
        value: successRate,
        tone: 'var(--color-success)',
      },
      {
        label: t('reportExportHub.kpiAvgDuration'),
        value: avg,
        tone: 'var(--color-text-secondary)',
      },
      { label: t('reportExportHub.kpiSlaRate'), value: slaRate, tone: 'var(--color-success)' },
    ]
  })

  // 固定显示最近 7 个平台业务日,接口未返回的日期按 0 填充,保留可读的坐标轴与基线。
  const trendDays = computed(() => {
    const byDay = new Map(trendRows.value.map((row) => [row.day, row]))
    const days = recentBusinessDates(TREND_DAYS).map(
      (key) => byDay.get(key) ?? { day: key, success: 0, failed: 0 },
    )
    const max = days.reduce((m, row) => Math.max(m, row.success + row.failed), 0)
    const scale = trendAxisScale(max)
    return days.map((r) => {
      const sum = r.success + r.failed
      return {
        day: r.day,
        label: r.day.length >= 10 ? r.day.slice(5) : r.day,
        success: r.success,
        failed: r.failed,
        heightPct: `${(sum / scale) * 100}%`,
        failedPct: `${sum > 0 ? (r.failed / sum) * 100 : 0}%`,
        successPct: `${sum > 0 ? (r.success / sum) * 100 : 0}%`,
      }
    })
  })
  const trendYAxisTicks = computed(() => {
    const dailyTotals = trendDays.value.map((day) => day.success + day.failed)
    const max = Math.max(...dailyTotals, 0)
    const scale = trendAxisScale(max)
    return [scale, Math.round(scale / 2), 0]
  })

  useTenantReload(loadTrend)

  // ═══════════════════════════════════════
  // 导出中心：统一收敛业务报表、日期筛选与源页面双向联动
  // ═══════════════════════════════════════
  const canReadPrivilegedReports = computed(() =>
    hasAnyAuthorityRole(hasPermission, PRIVILEGED_READ_ROLES),
  )

  const allReports = computed(() => buildReportCards(t))

  const reports = computed<ReportCard[]>(() =>
    allReports.value.filter((r) => !r.privileged || canReadPrivilegedReports.value),
  )

  const categoryTabs = computed(() => {
    const items = reports.value
    const countOf = (cat: Exclude<ReportCategory, 'all'>) =>
      items.filter((r) => r.category === cat).length
    return [
      { key: 'all' as const, label: t('reportExportHub.categoryAll'), count: items.length },
      {
        key: 'runtime' as const,
        label: t('reportExportHub.categoryRuntime'),
        count: countOf('runtime'),
      },
      { key: 'audit' as const, label: t('reportExportHub.categoryAudit'), count: countOf('audit') },
      {
        key: 'config' as const,
        label: t('reportExportHub.categoryConfig'),
        count: countOf('config'),
      },
    ]
  })

  const filteredReports = computed(() => {
    const trimmedKeyword = keyword.value.trim().toLowerCase()
    return reports.value.filter((r) => {
      if (activeCategory.value !== 'all' && r.category !== activeCategory.value) return false
      if (!trimmedKeyword) return true
      const hay = `${r.label} ${r.desc} ${r.file} ${r.badge}`.toLowerCase()
      return hay.includes(trimmedKeyword)
    })
  })

  const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

  /** 响应源页面跳转来的 ?report=<key>&startDate=...&endDate=... 深链 */
  function syncDeepLink() {
    const rawReport = typeof route.query.report === 'string' ? route.query.report : ''
    if (!rawReport) {
      focusedReportKey.value = ''
      return
    }
    const matched = reports.value.find((r) => r.key === rawReport)
    if (!matched) {
      focusedReportKey.value = ''
      return
    }
    activeTab.value = 'exports'
    activeCategory.value = 'all'
    keyword.value = ''
    focusedReportKey.value = matched.key

    const rawStart = typeof route.query.startDate === 'string' ? route.query.startDate : ''
    const rawEnd = typeof route.query.endDate === 'string' ? route.query.endDate : ''
    if (ISO_DATE_RE.test(rawStart) && ISO_DATE_RE.test(rawEnd)) {
      exportDateRange.value = [rawStart, rawEnd]
    }

    void nextTick(() => {
      const card = document.querySelector<HTMLElement>(
        `[data-report-key="${CSS.escape(matched.key)}"]`,
      )
      card?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
  }

  watch(
    () => [route.path, route.query.report, route.query.startDate, route.query.endDate] as const,
    ([path]) => {
      if (path === '/reports') syncDeepLink()
    },
    { immediate: true },
  )

  function buildExportParams(r: ReportCard): Record<string, string> | null {
    const params: Record<string, string> = { tenantId: tenant.tenantId }
    if (r.paginated) {
      params.pageSize = '500'
    }
    if (r.key === 'scheduler-history') {
      params.limit = String(historyLimit.value)
    }
    const range = exportDateRange.value
    if (range?.[0] && range[1] && r.dateRangeMode) {
      if (r.dateRangeMode === 'date') {
        params.startDate = range[0]
        params.endDate = range[1]
      } else {
        const instants = dateRangeToIsoInstants(range[0], range[1], readBusinessTimezone())
        if (!instants) return null
        params.startTime = instants[0]
        params.endTime = instants[1]
      }
    }
    return params
  }

  async function downloadOne(r: ReportCard) {
    loadingKey.value = r.key
    try {
      if (r.key === 'tenant-config-package') {
        const scope = exportScope.begin()
        const targetTenantId = scope.tenantId
        const authSession = currentAuthSession()
        const blob = await tenantPackageExport()
        if (
          !exportScope.isCurrent(scope) ||
          tenant.tenantId !== targetTenantId ||
          currentAuthSession() !== authSession
        ) {
          ElMessage.warning(t('common.tenantChangedCancelled'))
          return
        }
        const fallback = targetTenantId ? `tenant-config-package-${targetTenantId}.xlsx` : r.file
        const filename =
          typeof resolveDownloadedFilename === 'function'
            ? resolveDownloadedFilename(blob, fallback)
            : fallback
        triggerExcelBlobDownload(blob, filename)
      } else {
        const params = buildExportParams(r)
        if (!params) {
          ElMessage.warning(t('common.invalidDateRange'))
          return
        }
        await downloadReportExcel(r.key as ReportExcelKey, params, r.file)
      }
      ElMessage.success(
        r.paginated
          ? t('reportExportHub.downloadStartedCappedToast')
          : t('reportExportHub.downloadStartedToast'),
      )
    } catch {
      ElMessage.error(t('reportExportHub.downloadFailedToast'))
    } finally {
      loadingKey.value = ''
    }
  }

  const trendTableRows = computed(() =>
    [...trendDays.value].reverse().map((d) => {
      const total = d.success + d.failed
      return {
        day: d.day,
        total,
        success: d.success,
        failed: d.failed,
        rateText: total > 0 ? `${((d.success / total) * 100).toFixed(1)}%` : '—',
      }
    }),
  )
</script>

<style scoped>
  /* 趋势分析：KPI 紧凑流体缩放 + 图表卡自动撑满首屏剩余高度 */
  .rp-trend-view {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  .rp-kpis {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--ops-section-gap);
    margin-bottom: var(--ops-section-gap);
  }

  .rp-trend__basis {
    margin: 0 0 var(--ops-section-gap);
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
    line-height: 1.5;
  }

  /* 与控制面板 MetricCard 统一:左强调条 + tone 值色 */
  .rp-kpi {
    position: relative;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-height: var(--metric-card-min-h);
    background: var(--color-bg-card);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-content);
    padding: var(--metric-card-py) var(--metric-card-px);
    box-shadow: var(--shadow-card);
  }
  .rp-kpi::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: 3px;
    background: var(--kpi-tone, var(--color-text-secondary));
  }

  .rp-kpi__label {
    color: var(--color-text-secondary);
    font-size: var(--metric-card-label-size);
  }

  .rp-kpi__row {
    display: flex;
    align-items: baseline;
    gap: var(--space-sm);
    margin-top: var(--space-xs);
  }

  .rp-kpi__value {
    font-family: var(--font-mono);
    font-size: var(--metric-card-value-size);
    font-weight: 600;
    white-space: nowrap;
    color: var(--kpi-tone, var(--color-text-primary));
  }

  /* 近 7 日执行量:撑满首屏剩余高度 + 细柱柔色，下方衔接每日明细表避免空荡 */
  .rp-chart {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    min-height: 0;
    margin-bottom: var(--ops-section-gap);
    background: var(--color-bg-card);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-content);
    box-shadow: var(--shadow-card);
    padding: var(--ops-card-py) var(--ops-card-px);
  }

  .rp-daily-table-card {
    background: var(--color-bg-card);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    overflow: hidden;
  }

  .rp-chart__head {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: var(--space-md);
    margin-bottom: var(--ops-section-gap);
  }

  .rp-chart__title {
    font-size: var(--ui-font-base);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .rp-chart__spacer {
    flex: 1;
  }

  .rp-chart__legend {
    display: flex;
    align-items: center;
    gap: var(--space-md);
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
  }

  .rp-legend {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .rp-legend__swatch {
    width: 9px;
    height: 9px;
    border-radius: 2px;
  }

  .rp-legend__swatch--success {
    background: color-mix(in srgb, var(--color-success) 64%, var(--color-bg-card));
  }

  .rp-legend__swatch--failed {
    background: color-mix(in srgb, var(--color-danger) 76%, var(--color-bg-card));
  }

  .rp-plot {
    display: flex;
    height: clamp(160px, 24dvh, 230px);
    gap: var(--space-sm);
  }

  .rp-plot__y-axis {
    display: flex;
    flex: 0 0 auto;
    min-width: 36px;
    flex-direction: column;
    justify-content: space-between;
    padding: 0 2px 26px 0;
    color: var(--color-text-tertiary);
    font: 11px var(--font-mono);
    font-variant-numeric: tabular-nums;
    text-align: right;
  }

  .rp-plot__main {
    position: relative;
    flex: 1;
    min-width: 0;
  }

  .rp-plot__main::before {
    position: absolute;
    inset: 0 auto 26px 0;
    border-left: 1px solid var(--color-border);
    content: '';
  }

  .rp-plot__grid {
    position: absolute;
    inset: 0 0 26px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    pointer-events: none;
  }

  .rp-plot__grid i {
    border-top: 1px solid var(--color-border-light);
  }

  .rp-bars {
    position: relative;
    display: flex;
    align-items: stretch;
    gap: var(--space-sm);
    height: 100%;
  }

  .rp-bar {
    position: relative;
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    min-width: 0;
    height: 100%;
  }

  .rp-bar__plot {
    display: flex;
    flex: 1;
    align-items: flex-end;
    justify-content: center;
    width: 100%;
    min-height: 0;
  }

  .rp-bar__stack {
    width: 100%;
    max-width: clamp(20px, 2vw, 32px);
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    border-radius: 5px 5px 0 0;
    overflow: hidden;
    transition:
      filter var(--motion-duration-fast) var(--motion-ease-standard),
      transform var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .rp-bar:hover .rp-bar__stack {
    filter: brightness(1.06);
  }

  .rp-bar__seg--failed {
    background: color-mix(in srgb, var(--color-danger) 76%, var(--color-bg-card));
  }

  .rp-bar__seg--success {
    background: color-mix(in srgb, var(--color-success) 64%, var(--color-bg-card));
  }

  .rp-bar__label {
    display: flex;
    flex: 0 0 26px;
    align-items: center;
    justify-content: center;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    font-family: var(--font-mono);
  }

  /* ── 导出中心：顶部搜索条 + 3 列卡片网格 + 底部贴底提示 ── */
  .export-hub {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    min-height: 0;
    gap: var(--ops-section-gap);
  }

  .export-hub__toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-sm);
    flex-wrap: nowrap;
    padding: var(--query-pad-y) var(--ops-card-px);
    border-radius: var(--radius-button);
    background: var(--surface-recessed);
    border: 1px solid var(--color-border-light);
  }

  .export-hub__categories {
    display: inline-flex;
    align-items: center;
    flex-wrap: nowrap;
    flex-shrink: 0;
    gap: 6px;
  }

  .export-cat-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 28px;
    padding: 0 10px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    font-weight: 500;
    cursor: pointer;
    white-space: nowrap;
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .export-cat-pill:hover {
    border-color: color-mix(in srgb, var(--color-primary) 36%, var(--color-border) 64%);
    color: var(--color-text-primary);
  }

  .export-cat-pill.is-active {
    border-color: color-mix(in srgb, var(--color-primary) 45%, transparent);
    background: color-mix(in srgb, var(--color-primary) 12%, var(--color-bg-card) 88%);
    color: var(--color-primary-text);
    font-weight: 600;
  }

  .export-cat-pill__count {
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    opacity: 0.78;
    font-variant-numeric: tabular-nums;
  }

  .export-hub__controls {
    display: flex;
    align-items: center;
    flex-wrap: nowrap;
    gap: var(--space-xs);
    margin-left: auto;
    min-width: 0;
  }

  /* 与 DateRangePresetPicker 容器查询阈值（310px）及 --query-dr-preset-w 对齐，避免桌面端预设下拉与日期框折成两行 */
  .export-hub__date {
    width: var(--query-dr-preset-w, 336px);
    min-width: 316px;
    max-width: 100%;
    flex: 0 0 auto;
    --query-dr-select-w: 84px;
  }

  .search {
    flex: 0 1 180px;
    width: 180px;
    min-width: 140px;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(clamp(300px, 24vw, 380px), 1fr));
    gap: var(--ops-section-gap);
    align-items: stretch;
  }

  .report-card {
    border: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-card) 94%, var(--color-bg-canvas) 6%);
    border-radius: var(--radius-content);
    padding: var(--ops-card-py) var(--ops-card-px);
    min-height: var(--report-card-min-h);
    box-shadow: var(--shadow-card);
    text-align: left;
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-sm);
    transition:
      border-color var(--motion-duration-sm) var(--motion-ease-standard),
      box-shadow var(--motion-duration-sm) var(--motion-ease-standard),
      background var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .report-card:hover,
  .report-card:focus-within {
    border-color: color-mix(in srgb, var(--color-border) 68%, var(--color-primary) 32%);
    background: var(--color-bg-card);
    box-shadow: var(--shadow-surface-hover);
  }

  .report-card--focused {
    border-color: var(--color-primary);
    background: color-mix(in srgb, var(--color-primary) 5%, var(--color-bg-card) 95%);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 18%, transparent);
  }

  .report-card__date-pill {
    display: inline-flex;
    align-items: center;
    padding: 0 6px;
    height: 18px;
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-primary) 12%, transparent);
    color: var(--color-primary-text);
    font-size: var(--font-size-xs);
    font-weight: 500;
  }

  .report-card__footer {
    margin-top: var(--space-xs);
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-sm);
  }

  .report-card__link {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    font-size: var(--font-size-xs);
    font-weight: 500;
    color: var(--color-primary-text);
    text-decoration: none;
    transition: opacity var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .report-card__link:hover,
  .report-card__link:focus-visible {
    text-decoration: underline;
    opacity: 0.88;
  }

  .report-card__limit {
    width: 96px;
  }

  .report-card__icon {
    flex: 0 0 auto;
    width: var(--service-icon-size);
    height: var(--service-icon-size);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--radius-control);
    color: var(--color-primary-text);
    background: color-mix(in srgb, var(--color-primary) 10%, transparent);
  }

  .report-card__main {
    flex: 1;
    min-width: 0;
  }

  .report-card__title {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-xs);
    font-size: var(--ui-font-base);
    font-weight: 650;
    color: var(--color-text-primary);
    line-height: 1.35;
  }

  .report-card__meta {
    margin-top: var(--space-xs);
    font-size: var(--font-size-xs);
    line-height: 1.5;
    color: var(--color-text-secondary);
  }

  .report-card__aside {
    display: flex;
    align-items: flex-start;
    flex-shrink: 0;
  }

  .report-card__dl-btn {
    width: 30px;
    height: 30px;
    padding: 0;
  }

  .report-card__file {
    margin-left: auto;
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--color-text-tertiary);
    max-width: 168px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @media (max-width: 1240px) {
    .export-hub__toolbar {
      flex-wrap: wrap;
    }

    .export-hub__controls {
      flex-wrap: wrap;
      margin-left: 0;
    }
  }

  @media (max-width: 1100px) {
    .grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .rp-kpis {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 720px) {
    .export-hub__date {
      width: 100%;
      min-width: 0;
    }

    .grid {
      grid-template-columns: 1fr;
    }

    .report-card__file {
      max-width: 140px;
    }

    .rp-kpis {
      grid-template-columns: 1fr;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .rp-bar__stack,
    .report-card {
      transition: none;
    }
  }
</style>
