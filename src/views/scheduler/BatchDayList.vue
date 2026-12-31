<template>
  <PageContainer>
    <section class="workspace-card">
      <div class="workspace-card__body">
        <div class="hub-tabs-shell hub-tabs-shell--wide-actions">
          <div class="hub-tabs-shell__actions batch-day-header-actions">
            <JumpLinkChip v-if="canOpenPath('/governance/windows')" to="/governance/windows">
              {{ t('queueConfig.sectionWindows') }}
            </JumpLinkChip>
            <el-button
              v-if="canReadGovernance"
              :icon="SlidersHorizontal"
              :disabled="!filters.calendarCode"
              @click="governanceVisible = true"
              >{{ t('batchDayGovernance.title') }}</el-button
            >
          </div>
          <el-tabs v-model="viewMode" class="pill-tabs pill-tabs--nav-only">
            <el-tab-pane
              v-for="opt in viewModeOptions"
              :key="opt.value"
              :label="opt.label"
              :name="opt.value"
            />
          </el-tabs>
        </div>

        <div class="workspace-card__panel">
          <div v-if="!hasTenant && viewMode !== 'replay'" class="batch-day-empty-state">
            <EmptyState :description="t('apiError.selectTenantFirst')" />
          </div>
          <template v-else>
            <ListPageQueryBar
              v-if="viewMode !== 'replay'"
              :model="filters"
              :filter-busy="filterBusy"
              :refresh-busy="loading"
              @search="onSearch"
              @reset="reset"
              @refresh="() => runRefresh(load)"
            >
              <el-form-item :label="t('batchDayList.calendarLabel')" required>
                <el-select
                  class="query-w-200"
                  v-model="filters.calendarCode"
                  filterable
                  allow-create
                  default-first-option
                  :placeholder="t('batchDayList.calendarPlaceholder')"
                >
                  <el-option v-for="c in calendarCodeOptions" :key="c" :label="c" :value="c" />
                </el-select>
              </el-form-item>
              <template v-if="viewMode === 'table'">
                <el-form-item :label="t('batchDayList.startLabel')">
                  <el-date-picker
                    v-model="filters.from"
                    type="date"
                    value-format="YYYY-MM-DD"
                    :placeholder="t('batchDayList.startPlaceholder')"
                  />
                </el-form-item>
                <el-form-item :label="t('batchDayList.endLabel')">
                  <el-date-picker
                    v-model="filters.to"
                    type="date"
                    value-format="YYYY-MM-DD"
                    :placeholder="t('batchDayList.endPlaceholder')"
                  />
                </el-form-item>
              </template>
            </ListPageQueryBar>

            <section
              v-if="viewMode === 'calendar'"
              :key="locale"
              class="batch-calendar"
              v-loading="loading"
            >
              <div class="batch-calendar__summary" :aria-label="t('batchDayList.calendarSummary')">
                <div class="batch-calendar__metric">
                  <span>{{ t('batchDayList.metricDays') }}</span>
                  <strong>{{ calendarSummary.days }}</strong>
                </div>
                <div class="batch-calendar__metric">
                  <span>{{ t('batchDayList.metricJobs') }}</span>
                  <strong>{{ calendarSummary.totalJobs }}</strong>
                </div>
                <div class="batch-calendar__metric batch-calendar__metric--danger">
                  <span>{{ t('batchDayList.metricFailed') }}</span>
                  <strong>{{ calendarSummary.failed }}</strong>
                </div>
                <div class="batch-calendar__metric batch-calendar__metric--warning">
                  <span>{{ t('batchDayList.metricInFlightLate') }}</span>
                  <strong>{{ calendarSummary.inFlight }} / {{ calendarSummary.late }}</strong>
                </div>
              </div>

              <el-alert
                v-if="loadError"
                type="error"
                :closable="false"
                show-icon
                :title="t('batchDayList.loadFailed')"
              />

              <section class="batch-calendar__grid" :aria-label="t('batchDayList.calendarSummary')">
                <header class="batch-calendar__toolbar">
                  <div class="batch-calendar__month-group">
                    <h2 class="batch-calendar__month">{{ calendarMonthLabel }}</h2>
                    <div v-if="showEmptyMonthHint" class="batch-calendar__empty-hint" role="status">
                      <el-tooltip
                        :content="t('batchDayList.emptyMonthDescription')"
                        placement="top"
                      >
                        <span class="batch-calendar__empty-message" tabindex="0">
                          <el-icon aria-hidden="true"><Info /></el-icon>
                          {{ t('batchDayList.emptyMonthTitle') }}
                        </span>
                      </el-tooltip>
                      <el-button text type="primary" size="small" @click="viewMode = 'table'">
                        {{ t('batchDayList.viewTable') }}
                      </el-button>
                    </div>
                  </div>
                  <div class="batch-calendar__navigation">
                    <el-button
                      circle
                      plain
                      :icon="ChevronLeft"
                      :aria-label="t('batchDayList.previousMonth')"
                      :title="t('batchDayList.previousMonth')"
                      @click="changeMonth(-1)"
                    />
                    <el-button size="small" plain @click="goToToday">
                      {{ t('batchDayList.today') }}
                    </el-button>
                    <el-button
                      circle
                      plain
                      :icon="ChevronRight"
                      :aria-label="t('batchDayList.nextMonth')"
                      :title="t('batchDayList.nextMonth')"
                      @click="changeMonth(1)"
                    />
                  </div>
                </header>
                <div class="batch-calendar__matrix">
                  <div class="batch-calendar__weekdays">
                    <span v-for="weekday in weekdayLabels" :key="weekday">{{ weekday }}</span>
                  </div>
                  <div
                    v-for="week in calendarWeeks"
                    :key="calendarDateKey(week[0])"
                    class="batch-calendar__week"
                  >
                    <button
                      v-for="date in week"
                      :key="calendarDateKey(date)"
                      type="button"
                      class="batch-calendar__day"
                      :class="{
                        'batch-calendar__day--outside': !isCurrentMonth(date),
                        'batch-calendar__day--today': isToday(date),
                        'batch-calendar__day--has-data': Boolean(calendarDayForDate(date)),
                      }"
                      :disabled="!calendarDayForDate(date)"
                      :aria-label="calendarAccessibleLabel(date)"
                      @click.stop="openCalendarDay(date)"
                    >
                      <template
                        v-for="day in [calendarDayForDate(date)]"
                        :key="calendarDateKey(date)"
                      >
                        <span class="batch-calendar__day-heading">
                          <span class="batch-calendar__date">{{ date.getDate() }}</span>
                          <StatusTag
                            v-if="day"
                            :value="String(day.dayStatus ?? '')"
                            category="batchDay"
                          />
                          <span v-if="day?.lateCount" class="batch-calendar__late">
                            {{ t('batchDayList.calendarCellLate', { n: day.lateCount }) }}
                          </span>
                        </span>
                        <template v-if="day">
                          <span class="batch-calendar__counts">
                            <span
                              class="batch-calendar__count batch-calendar__count--success"
                              :title="t('batchDayList.calendarCellSuccess')"
                            >
                              <el-icon :size="12" aria-hidden="true"><Check /></el-icon>
                              {{ day.successJobCount ?? 0 }}
                            </span>
                            <span
                              class="batch-calendar__count batch-calendar__count--failed"
                              :title="t('batchDayList.calendarCellFailed')"
                            >
                              <el-icon :size="12" aria-hidden="true"><X /></el-icon>
                              {{ day.failedJobCount ?? 0 }}
                            </span>
                            <span
                              class="batch-calendar__count batch-calendar__count--running"
                              :title="t('batchDayList.calendarCellRunning')"
                            >
                              <el-icon :size="12" aria-hidden="true"><Clock3 /></el-icon>
                              {{ day.inFlightJobCount ?? 0 }}
                            </span>
                          </span>
                        </template>
                      </template>
                    </button>
                  </div>
                </div>
              </section>
            </section>

            <div v-else-if="viewMode === 'table'">
              <ProTable
                auto-fill-height
                :data="rows"
                :loading="tableBlocking"
                :error="loadError"
                :on-retry="load"
                :total="total"
                v-model:page="page"
                v-model:page-size="pageSize"
                @change="load"
                :has-active-filters="!!(filters.from || filters.to)"
                @reset="reset"
              >
                <el-table-column prop="bizDate" :label="t('batchDayList.colBizDate')" width="120">
                  <template #default="{ row }">
                    <router-link
                      class="cell-link mono"
                      :to="`/scheduler/batch-days/${row.bizDate}`"
                    >
                      {{ row.bizDate }}
                    </router-link>
                  </template>
                </el-table-column>
                <el-table-column
                  prop="dayStatus"
                  :label="t('batchDayList.colDayStatus')"
                  width="124"
                >
                  <template #default="{ row }">
                    <StatusTag :value="String(row.dayStatus ?? '')" category="batchDay" />
                  </template>
                </el-table-column>
                <el-table-column
                  prop="slaStatus"
                  :label="t('batchDayList.colSlaStatus')"
                  width="116"
                >
                  <template #default="{ row }">
                    <StatusTag :value="String(row.slaStatus ?? '')" category="sla" />
                  </template>
                </el-table-column>
                <el-table-column :label="t('batchDayList.colTotal')" min-width="156">
                  <template #default="{ row }">
                    <div class="bd-counts">
                      <span class="bd-counts__main mono"
                        >{{ row.successJobCount ?? 0 }} / {{ row.totalJobCount ?? 0 }}</span
                      >
                      <el-tag
                        v-if="(row.failedJobCount ?? 0) > 0"
                        size="small"
                        type="danger"
                        effect="light"
                      >
                        {{ t('batchDayList.colFailed') }} {{ row.failedJobCount }}
                      </el-tag>
                      <el-tag
                        v-if="(row.inFlightJobCount ?? 0) > 0"
                        size="small"
                        type="primary"
                        effect="light"
                      >
                        {{ t('batchDayList.colInFlight') }} {{ row.inFlightJobCount }}
                      </el-tag>
                    </div>
                  </template>
                </el-table-column>
                <el-table-column
                  :label="`${t('batchDayList.colLate')} / ${t('batchDayList.colCatchup')}`"
                  width="112"
                  align="center"
                >
                  <template #default="{ row }">
                    <span class="mono">{{ row.lateCount ?? 0 }} / {{ row.catchupCount ?? 0 }}</span>
                  </template>
                </el-table-column>
                <el-table-column
                  :label="`${t('batchDayList.colOpen')} / ${t('batchDayList.colCutoff')}`"
                  width="244"
                >
                  <template #default="{ row }">
                    <span class="cell-inline-pair">
                      <span class="cell-inline-pair__main"
                        ><DatetimeText :value="row.openAt"
                      /></span>
                      <span v-if="row.cutoffAt" class="cell-inline-pair__sub"
                        >~ <DatetimeText :value="row.cutoffAt"
                      /></span>
                    </span>
                  </template>
                </el-table-column>
                <el-table-column :label="t('batchDayList.colActions')" width="140" fixed="right">
                  <template #default="{ row }">
                    <div class="table-actions">
                      <el-button
                        size="small"
                        plain
                        type="primary"
                        :icon="CalendarDays"
                        @click="goWindow(row.bizDate)"
                      >
                        {{ t('batchDayList.actionWindow') }}
                      </el-button>
                    </div>
                  </template>
                </el-table-column>
              </ProTable>
            </div>
            <BatchDayReplay
              v-else-if="viewMode === 'replay' && canReplay"
              embedded
              :default-calendar-code="filters.calendarCode"
            />
          </template>
        </div>
      </div>
    </section>
    <BatchDayGovernanceDrawer
      v-if="canReadGovernance"
      v-model="governanceVisible"
      :calendar-code="filters.calendarCode"
      @changed="onGovernanceChanged"
    />
  </PageContainer>
</template>

<script setup lang="ts">
  import { AUTHORITY_ROLES } from '@/constants/role'
  import BatchDayGovernanceDrawer from './components/BatchDayGovernanceDrawer.vue'
  import BatchDayReplay from '@/components/ops/BatchDayReplay.vue'
  import { CalendarDays } from '@lucide/vue'
  import { ref, reactive, computed, watch } from 'vue'
  import { useRouter } from 'vue-router'
  import { usePermission } from '@/composables/usePermission'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { Check, ChevronLeft, ChevronRight, Clock3, Info, SlidersHorizontal, X } from '@lucide/vue'

  const { t, te, locale } = useI18n({ useScope: 'global' })
  import { queryBatchDays } from '@/api/batchDays'
  import { useMetaCalendarsQuery } from '@/composables/queries/useConsoleMeta'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { useRouteAccess } from '@/composables/useRouteAccess'
  import { useRouteTab } from '@/composables/useRouteTab'
  import PageContainer from '@/components/common/PageContainer.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import JumpLinkChip from '@/components/common/JumpLinkChip.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import DatetimeText from '@/components/common/DatetimeText.vue'
  import { resolveStatusMeta } from '@/components/common/statusTagResolve'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { businessCalendarDate } from '@/utils/datetime'
  import type { ConsoleBatchDayResponse } from '@/types/console-api'
  import {
    indexBatchDays,
    monthDateRange,
    monthGridDates,
    summarizeBatchDays,
    toLocalDateKey,
  } from '@/utils/batchDayPresentation'

  const router = useRouter()
  const { canOpenPath } = useRouteAccess()
  const { canAccess, hasPermission } = usePermission()
  const canReplay = computed(() => canAccess('OPERATOR'))
  const tenant = useTenantStore()
  const hasTenant = computed(() => Boolean(tenant.tenantId?.trim()))
  const loadScope = useTenantRequestScope()
  const governanceVisible = ref(false)
  const canReadGovernance = computed(() =>
    [AUTHORITY_ROLES.ADMIN, AUTHORITY_ROLES.AUDITOR, AUTHORITY_ROLES.TENANT_ADMIN].some(
      hasPermission,
    ),
  )
  const loading = ref(false)
  const { filterBusy, tableBlocking, runSearch, runReset, runRefresh } =
    useListFilterFeedback(loading)
  const rows = ref<ConsoleBatchDayResponse[]>([])
  const calendarRows = ref<ConsoleBatchDayResponse[]>([])
  const total = ref(0)
  const page = ref(1)
  const pageSize = ref(15)
  const filters = reactive({
    calendarCode: 'DEFAULT',
    from: '' as string,
    to: '' as string,
  })
  type BatchDayViewMode = 'calendar' | 'table' | 'replay'
  const availableViewModes = computed<BatchDayViewMode[]>(() =>
    canReplay.value ? ['calendar', 'table', 'replay'] : ['calendar', 'table'],
  )
  const viewMode = useRouteTab<BatchDayViewMode>({
    tabs: availableViewModes,
    defaultTab: 'calendar',
    omitDefault: true,
  })
  const calendarDate = ref(businessCalendarDate())
  const viewModeOptions = computed(() => [
    { label: t('batchDayList.viewCalendar'), value: 'calendar' },
    { label: t('batchDayList.viewTable'), value: 'table' },
    ...(canReplay.value ? [{ label: t('batchDayList.replayAction'), value: 'replay' }] : []),
  ])
  const calendarIndex = computed(() => indexBatchDays(calendarRows.value))
  const calendarSummary = computed(() => summarizeBatchDays(calendarRows.value))
  const calendarMonthKey = computed(
    () => `${calendarDate.value.getFullYear()}-${calendarDate.value.getMonth()}`,
  )
  const calendarWeeks = computed(() => {
    const dates = monthGridDates(calendarDate.value)
    return Array.from({ length: dates.length / 7 }, (_, index) =>
      dates.slice(index * 7, index * 7 + 7),
    )
  })
  const calendarMonthLabel = computed(() =>
    new Intl.DateTimeFormat(locale.value, { month: 'long', year: 'numeric' }).format(
      calendarDate.value,
    ),
  )
  const weekdayLabels = computed(() => {
    const formatter = new Intl.DateTimeFormat(locale.value, { weekday: 'short' })
    return Array.from({ length: 7 }, (_, index) => formatter.format(new Date(2024, 0, index + 1)))
  })

  function calendarDateKey(date: Date): string {
    return toLocalDateKey(date)
  }

  function isCurrentMonth(date: Date): boolean {
    return date.getMonth() === calendarDate.value.getMonth()
  }

  function isToday(date: Date): boolean {
    const visibleDateKey = calendarDateKey(date)
    const currentBusinessDate = businessCalendarDate()
    const currentBusinessDateKey = calendarDateKey(currentBusinessDate)
    return visibleDateKey === currentBusinessDateKey
  }

  function calendarAccessibleLabel(date: Date): string {
    const day = calendarDay(calendarDateKey(date))
    const dateLabel = new Intl.DateTimeFormat(locale.value, { dateStyle: 'full' }).format(date)
    if (!day) return `${dateLabel}, ${t('batchDayList.calendarCellEmpty')}`
    const status = String(day.dayStatus ?? '').trim()
    const statusKey = `batchDayGovernance.dayStatuses.${status}`
    const statusLabel = !status
      ? t('batchDayGovernance.unknown')
      : te(statusKey)
        ? t(statusKey)
        : resolveStatusMeta(status, 'batchDay', null, '', {
            exists: te,
            translate: (key) => t(key),
          }).label
    return `${dateLabel}, ${statusLabel}, ${t('batchDayList.calendarCellCounts', {
      success: day.successJobCount ?? 0,
      failed: day.failedJobCount ?? 0,
      running: day.inFlightJobCount ?? 0,
    })}${day.lateCount ? `, ${t('batchDayList.calendarCellLate', { n: day.lateCount })}` : ''}`
  }

  function changeMonth(offset: number) {
    const next = new Date(calendarDate.value)
    next.setDate(1)
    next.setMonth(next.getMonth() + offset)
    calendarDate.value = next
  }

  function goToToday() {
    calendarDate.value = businessCalendarDate()
  }

  function calendarDay(day: string): ConsoleBatchDayResponse | undefined {
    return calendarIndex.value.get(day)
  }

  function calendarDayForDate(date: Date): ConsoleBatchDayResponse | undefined {
    const dateKey = calendarDateKey(date)
    return calendarDay(dateKey)
  }

  function openCalendarDay(date: Date) {
    const dateKey = calendarDateKey(date)
    if (calendarDay(dateKey)) goWindow(dateKey)
  }

  const { data: calendarMeta } = useMetaCalendarsQuery()

  const realCalendarCodes = computed(() =>
    Array.from(new Set((calendarMeta.value ?? []).map((o) => o.value).filter(Boolean))).sort(
      (a, b) => a.localeCompare(b),
    ),
  )

  const calendarCodeOptions = computed(() =>
    realCalendarCodes.value.length > 0 ? realCalendarCodes.value : ['DEFAULT'],
  )

  const loadError = ref<unknown>(null)

  // 当租户实际已启用的业务日历加载后，若当前仍停在不存在的占位值 DEFAULT，自动切到第一个真实日历避免治理预览 500
  watch(
    realCalendarCodes,
    (codes) => {
      if (codes.length === 0) return
      if (!codes.includes(filters.calendarCode)) {
        filters.calendarCode = codes[0]
        page.value = 1
        if (viewMode.value !== 'replay') void load()
      }
    },
    { immediate: true },
  )

  const showEmptyMonthHint = computed(
    () => !loading.value && !loadError.value && calendarSummary.value.days === 0,
  )
  async function load() {
    const scope = loadScope.begin()
    if (!scope.tenantId) {
      loadError.value = null
      loading.value = false
      return
    }
    const cal = filters.calendarCode.trim()
    if (!cal) {
      ElMessage.warning(t('batchDayList.requireCalendar'))
      return
    }
    loading.value = true
    loadError.value = null
    try {
      const monthRange = monthDateRange(calendarDate.value)
      const calendarMode = viewMode.value === 'calendar'
      const pr = await queryBatchDays({
        tenantId: scope.tenantId,
        calendarCode: cal,
        from: calendarMode ? monthRange.from : filters.from || undefined,
        to: calendarMode ? monthRange.to : filters.to || undefined,
        pageNo: calendarMode ? 1 : page.value,
        pageSize: calendarMode ? 100 : pageSize.value,
      })
      if (!loadScope.isCurrent(scope)) return
      const items = (pr.items ?? []) as ConsoleBatchDayResponse[]
      if (calendarMode) {
        calendarRows.value = items
      } else {
        rows.value = items
        total.value = pr.total ?? 0
      }
    } catch (err) {
      if (!loadScope.isCurrent(scope)) return
      loadError.value = err
      throw err
    } finally {
      if (loadScope.isCurrent(scope)) loading.value = false
    }
  }

  watch(
    () => tenant.tenantId,
    () => {
      loadScope.begin()
      calendarRows.value = []
      rows.value = []
      total.value = 0
      loadError.value = null
      loading.value = false
    },
    { flush: 'sync' },
  )

  function onSearch() {
    return runSearch(async () => {
      page.value = 1
      await load()
    })
  }

  function reset() {
    return runReset(async () => {
      filters.calendarCode = 'DEFAULT'
      filters.from = ''
      filters.to = ''
      page.value = 1
      calendarDate.value = businessCalendarDate()
      await load()
    })
  }

  function goWindow(bizDate: string) {
    router.push({
      path: `/scheduler/batch-days/${encodeURIComponent(bizDate)}`,
      query: { calendarCode: filters.calendarCode.trim() || 'DEFAULT' },
    })
  }

  function onGovernanceChanged() {
    if (viewMode.value !== 'replay') void load()
  }

  watch(canReplay, (allowed) => {
    if (!allowed && viewMode.value === 'replay') viewMode.value = 'calendar'
  })

  watch(viewMode, (mode) => {
    loadError.value = null
    if (mode !== 'replay') void load()
  })

  watch(calendarMonthKey, (_value, previous) => {
    if (previous !== undefined && viewMode.value === 'calendar') void load()
  })

  useTenantReload(() => {
    if (viewMode.value !== 'replay') return load()
    return Promise.resolve()
  })
</script>

<style scoped>
  .batch-day-empty-state {
    flex: 1 1 auto;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .batch-calendar {
    --batch-calendar-day-height: 3.5rem;
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    margin-top: 0;
    overflow: hidden;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
  }

  .batch-calendar__summary {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    border-bottom: 1px solid var(--color-border-light);
  }

  .batch-calendar__metric {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-sm);
    padding: var(--space-sm) var(--space-md);
    color: var(--color-text-secondary);
    border-right: 1px solid var(--color-border-light);
  }

  .batch-calendar__metric:last-child {
    border-right: 0;
  }

  .batch-calendar__metric strong {
    color: var(--color-text-primary);
    font-family: var(--font-mono);
    font-size: var(--font-size-xl);
  }

  .batch-calendar__metric--danger strong {
    color: var(--el-color-danger);
  }

  .batch-calendar__metric--warning strong {
    color: var(--el-color-warning);
  }

  .batch-calendar__grid {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    padding: 0 var(--space-md) var(--space-md);
  }

  .batch-calendar__month-group,
  .batch-calendar__empty-hint,
  .batch-calendar__empty-message {
    display: flex;
    align-items: center;
  }

  .batch-calendar__month-group {
    min-width: 0;
    flex-wrap: wrap;
    gap: var(--space-sm) var(--space-md);
  }

  .batch-calendar__empty-hint {
    min-width: 0;
    flex-wrap: wrap;
    gap: var(--space-xs);
  }

  .batch-calendar__empty-message {
    gap: var(--space-xs);
    color: var(--color-text-secondary);
    font-size: var(--font-size-sm);
    white-space: nowrap;
    cursor: help;
  }

  .batch-calendar__empty-message .el-icon {
    color: var(--color-text-tertiary);
  }

  .batch-calendar__toolbar {
    display: flex;
    min-height: 3rem;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-md);
    border-bottom: 1px solid var(--color-border-light);
  }

  .batch-calendar__month {
    margin: 0;
    color: var(--color-text-primary);
    font-size: var(--font-size-md);
    font-weight: 600;
  }

  .batch-calendar__navigation {
    display: flex;
    align-items: center;
    gap: var(--space-xs);
  }

  .batch-calendar__matrix {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    border-left: 1px solid var(--color-border-light);
  }

  .batch-calendar__weekdays,
  .batch-calendar__week {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
  }

  .batch-calendar__week {
    flex: 1 0 auto;
  }

  .batch-calendar__weekdays {
    min-height: 2rem;
    align-items: center;
    border-top: 1px solid var(--color-border-light);
    border-bottom: 1px solid var(--color-border-light);
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
    font-weight: 600;
    text-align: center;
  }

  .batch-calendar__day {
    display: flex;
    width: 100%;
    height: 100%;
    min-width: 0;
    min-height: var(--batch-calendar-day-height);
    flex-direction: column;
    align-items: stretch;
    gap: 2px;
    padding: 4px 8px;
    color: var(--color-text-primary);
    text-align: left;
    border: 0;
    border-right: 1px solid var(--color-border-light);
    border-bottom: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      box-shadow var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .batch-calendar__day:not(:disabled):hover {
    background: var(--color-bg-subtle);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-primary) 34%, transparent);
  }

  .batch-calendar__day:not(:disabled):focus-visible {
    background: var(--color-bg-subtle);
    outline: 2px solid var(--button-focus-ring);
    outline-offset: -2px;
  }

  .batch-calendar__day:disabled {
    cursor: default;
  }

  .batch-calendar__day--outside {
    background: var(--surface-recessed);
    color: var(--color-text-tertiary);
  }

  .batch-calendar__day--outside .batch-calendar__date {
    opacity: 0.62;
  }

  html.dark .batch-calendar__day--outside .batch-calendar__date {
    opacity: 0.48;
  }

  .batch-calendar__day--today .batch-calendar__date {
    display: inline-flex;
    min-width: 1.5rem;
    height: 1.5rem;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    /* solid-accent-ok: 日历今日 24px 圆形高亮标 */
    background: var(--color-primary);
    color: var(--color-on-primary);
  }

  .batch-calendar__day--has-data {
    background: color-mix(in srgb, var(--el-color-primary) 5%, var(--color-bg-card));
  }

  .batch-calendar__day-heading {
    display: flex;
    min-width: 0;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 2px 4px;
  }

  .batch-calendar__date {
    align-self: flex-start;
    color: inherit;
    font-family: var(--font-mono);
    font-size: var(--font-size-sm);
    font-weight: 600;
  }

  .batch-calendar__counts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 3px 8px;
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    line-height: 1.3;
  }

  .batch-calendar__count {
    display: inline-flex;
    align-items: center;
    gap: 2px;
  }

  .batch-calendar__count--success {
    color: var(--color-success-text);
  }

  .batch-calendar__count--failed {
    color: var(--color-danger-text);
  }

  .batch-calendar__count--running {
    color: var(--color-primary-text);
  }

  .batch-day-header-actions {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .batch-day-header-divider {
    width: 1px;
    height: 18px;
    background: var(--color-border-base);
    margin: 0 2px;
  }

  .batch-calendar__late {
    color: var(--color-warning-text);
    font-size: var(--font-size-xs);
  }

  @media (max-width: 1080px) {
    .batch-calendar__summary {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .batch-calendar__day {
      padding: 4px 5px;
    }

    .batch-calendar__counts {
      gap: 2px 5px;
    }
  }

  .bd-counts {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }

  .bd-counts__main {
    font-weight: 600;
    color: var(--color-text-primary);
    font-variant-numeric: tabular-nums;
  }

  @media (max-width: 640px) {
    .batch-calendar__summary {
      grid-template-columns: 1fr;
    }

    .batch-calendar__metric {
      border-right: 0;
      border-bottom: 1px solid var(--color-border-light);
    }

    .batch-calendar__metric:last-child {
      border-bottom: 0;
    }

    .batch-calendar__grid {
      overflow-x: auto;
    }

    .batch-calendar__toolbar,
    .batch-calendar__weekdays,
    .batch-calendar__week {
      min-width: 38rem;
    }
  }
</style>
