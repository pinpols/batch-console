<template>
  <MPullRefresh :on-refresh="load">
    <div class="m-page">
      <h1 class="sr-only">{{ t('mobile.alerts.title') }}</h1>

      <!-- 统一三层悬浮顺序：1. 搜索框 → 2. 主状态 Tab → 3. 小状态快筛 -->
      <transition name="m-reveal">
        <MSearchBar
          v-if="searchOpen"
          ref="searchBarRef"
          v-model="keyword"
          :placeholder="t('mobile.alerts.searchPlaceholder')"
        />
      </transition>

      <!-- 共享 .m-tabs / .m-tab / .m-tab__badge — 跟 MWorkers 一套样式 -->
      <div class="m-tabs" role="group" :aria-label="t('common.status')">
        <button
          v-for="opt in filterOptions"
          :key="opt.value"
          type="button"
          :aria-pressed="filter === opt.value"
          class="m-tab"
          :class="{ 'm-tab--active': filter === opt.value }"
          @click="filter = opt.value as typeof filter"
        >
          <span class="m-tab__label">{{ opt.label }}</span>
          <span v-if="counts[opt.value] > 0" class="m-tab__badge" :class="badgeToneFor(opt.value)">
            {{ counts[opt.value] > 99 ? '99+' : counts[opt.value] }}
          </span>
        </button>
      </div>

      <transition name="m-reveal">
        <div
          v-if="searchOpen"
          class="m-quick-filters m-quick-filters--sticky"
          role="group"
          :aria-label="t('mobile.common.search')"
        >
          <button
            v-for="opt in severityOptions"
            :key="opt.value || 'all-sev'"
            type="button"
            class="m-quick-filter"
            :class="{
              'm-quick-filter--active': severityFilter === opt.value,
              'm-quick-filter--danger': Boolean(opt.value),
            }"
            :aria-pressed="severityFilter === opt.value"
            @click="selectSeverity(opt.value)"
          >
            {{ opt.label }}
          </button>
          <span class="m-quick-filter__sep" aria-hidden="true" />
          <button
            v-for="preset in timePresets"
            :key="preset.value || 'all-time'"
            type="button"
            class="m-quick-filter"
            :class="{ 'm-quick-filter--active': timePreset === preset.value }"
            :aria-pressed="timePreset === preset.value"
            @click="selectTimePreset(preset.value)"
          >
            {{ preset.label }}
          </button>
        </div>
      </transition>

      <MSkeleton v-if="loading && filtered.length === 0" :count="3" />
      <MEmptyState
        v-else-if="!loadError && filtered.length === 0"
        :tone="hasActiveFilter ? 'search' : 'empty'"
        :title="t(hasActiveFilter ? 'mobile.common.emptyForSearch' : 'mobile.alerts.empty')"
        :description="t('mobile.alerts.emptyDesc')"
        :primary-action-label="
          hasActiveFilter ? t('mobile.emptyState.clearFilters') : t('mobile.emptyState.refresh')
        "
        :loading="loading"
        @primary="hasActiveFilter ? clearAlertFilters() : load(true)"
      />

      <!-- 同类告警合并：与桌面端同一规则，只展示最新一条，其余可展开 -->
      <template v-for="group in alertGroups" :key="group.key">
        <div
          v-for="row in visibleGroupRows(group)"
          :key="row.id"
          :class="[
            'm-card',
            'm-alert-card',
            chipToCardTone(severityChipClass(row.severity)),
            { 'm-card--stacked': group.rows.length > 1 && !expandedGroups.has(group.key) },
          ]"
        >
          <div class="m-alert-card__top">
            <span :class="['m-chip', severityChipClass(row.severity)]">
              {{ resolveEnumLabel('severity', row.severity) }}
            </span>
            <span v-if="row.serviceName" class="m-alert-card__service">
              {{ row.serviceName }}
            </span>
            <span v-if="filter === 'all'" class="m-alert-card__status-tag">
              {{ resolveEnumLabel('alertStatus', row.status) }}
            </span>
            <MRelativeTime class="m-alert-card__time" :value="row.lastSeenAt" />
          </div>
          <div class="m-card__title m-alert-card__title">
            {{ alertTitle(row) }}
          </div>
          <div class="m-alert-card__summary">
            <span class="m-alert-card__count">
              {{ t('mobile.alerts.occurrenceTimes', { n: row.occurrenceCount ?? 1 }) }}
            </span>
            <button
              v-if="row.traceId"
              type="button"
              class="m-alert-card__trace-toggle"
              :aria-expanded="expandedTraces.has(row.id)"
              @click.stop="toggleTrace(row.id)"
            >
              <span>{{ t('mobile.alerts.traceDetails') }}</span>
              <ChevronDown
                :size="12"
                aria-hidden="true"
                class="m-alert-card__trace-chevron"
                :class="{ 'm-alert-card__trace-chevron--open': expandedTraces.has(row.id) }"
              />
            </button>
          </div>
          <div v-if="row.traceId && expandedTraces.has(row.id)" class="m-alert-trace-fold">
            <button
              type="button"
              class="m-copy-text m-mono m-trace-row__id"
              :aria-label="`${t('common.copy')} ${t('common.trace')} ${row.traceId}`"
              @click.stop="copy(row.traceId, 'traceId')"
            >
              {{ row.traceId }}
            </button>
          </div>
          <div
            v-if="row.traceId || canShowMoreActions(row) || canShowAckButton(row)"
            class="m-card__actions m-alert-actions"
          >
            <div v-if="row.traceId" class="m-alert-actions__left">
              <button
                type="button"
                class="m-btn m-btn--plain-primary m-alert-actions__trace"
                @click="$router.push({ path: '/m/logs', query: { traceId: row.traceId } })"
              >
                <ScanSearch :size="15" aria-hidden="true" />
                <span>{{ t('mobile.alerts.viewLogs') }}</span>
              </button>
            </div>
            <div
              v-if="canShowMoreActions(row) || canShowAckButton(row)"
              class="m-alert-actions__right"
            >
              <button
                v-if="canShowMoreActions(row)"
                type="button"
                class="m-btn"
                :disabled="loading || (!canUseAi && isAlertActionBusy(row))"
                data-track="alerts.more"
                @click="openMoreActions(row)"
              >
                <MoreHorizontal :size="16" aria-hidden="true" />
                {{ t('mobile.alerts.moreActions') }}
              </button>
              <button
                v-if="canShowAckButton(row)"
                type="button"
                class="m-btn m-btn--primary"
                :disabled="writesFrozen || loading || isAlertActionBusy(row)"
                data-track="alerts.ack"
                @click="ack(row)"
              >
                <CircleCheck :size="16" aria-hidden="true" />
                {{ t('mobile.alerts.ack') }}
              </button>
            </div>
          </div>
        </div>
        <button
          v-if="group.rows.length > 1"
          type="button"
          class="m-group-toggle"
          :aria-expanded="expandedGroups.has(group.key)"
          @click="toggleGroup(group.key)"
        >
          <span>
            {{
              expandedGroups.has(group.key)
                ? t('alertList.groupCollapse')
                : t('alertList.groupMore', { count: group.rows.length - 1 })
            }}
          </span>
          <ChevronDown
            :size="14"
            aria-hidden="true"
            class="m-group-toggle__chevron"
            :class="{ 'm-group-toggle__chevron--open': expandedGroups.has(group.key) }"
          />
        </button>
      </template>
      <MEmptyState
        v-if="loadError"
        class="m-alert-error"
        tone="error"
        :title="t('mobile.common.loadFail')"
        :description="t('mobile.emptyState.loadFailedDesc')"
        :primary-action-label="t('common.retry')"
        :loading="loading"
        @primary="load(retryReset)"
      />
      <div v-if="rows.length > 0 && !loadError" class="m-load-more">
        <button
          v-if="hasMore"
          type="button"
          class="m-btn m-load-more__icon-btn"
          :disabled="loading"
          :aria-label="loading ? t('mobile.common.loadingMore') : t('mobile.common.loadMore')"
          :title="loading ? t('mobile.common.loadingMore') : t('mobile.common.loadMore')"
          @click="loadMore"
        >
          <Loader2 v-if="loading" :size="18" class="m-spin" aria-hidden="true" />
          <ChevronsDown v-else :size="18" aria-hidden="true" />
        </button>
        <span v-else>{{ t('mobile.common.noMore') }}</span>
      </div>
    </div>
  </MPullRefresh>
</template>

<script setup lang="ts">
  import { groupSimilarAlerts, type AlertGroup } from '@/utils/alertGrouping'
  import { computed, reactive, ref, watch } from 'vue'
  import { chipToCardTone } from './mobileCardTone'
  import { useI18n } from 'vue-i18n'
  import {
    ChevronDown,
    ChevronsDown,
    CircleCheck,
    Loader2,
    MoreHorizontal,
    ScanSearch,
  } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import { confirmActionSheet, presentActionMenu } from '@/layout-mobile/MActionSheet'
  import MEmptyState from '@/layout-mobile/MEmptyState.vue'
  import MRelativeTime from '@/layout-mobile/MRelativeTime.vue'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { useAutoRefresh } from '@/composables/useAutoRefresh'
  import { REFRESH_INTERVAL_WARM_MS } from '@/layout-mobile/composables/refreshIntervals'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { useCopy } from '@/composables/useCopy'
  import MPullRefresh from '@/layout-mobile/MPullRefresh.vue'
  import MSkeleton from '@/layout-mobile/MSkeleton.vue'
  import MSearchBar from '@/layout-mobile/MSearchBar.vue'
  import { useRegisterMobileTopSearch } from '@/layout-mobile/useMobileTopSearch'
  import { useMobileSearchToggle } from './composables/useMobileSearchToggle'
  import {
    isTraceIdInput,
    resolveTimePresetRange,
    type MobileTimePreset,
  } from '@/layout-mobile/mobileSearchUtils'
  import { queryAlertsPage } from '@/api/alertsQuery'
  import { acknowledgeAlert, silenceAlert, closeAlert } from '@/api/alertsCommands'
  import type { ConsoleAlertEventResponse } from '@/types/console-api'
  import { getActivePinia } from 'pinia'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { usePermission } from '@/composables/usePermission'
  import { useAuthStore } from '@/stores/auth'
  import { useAiAssistantStore } from '@/stores/aiAssistant'

  const { t, te } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()
  const hasPinia = Boolean(getActivePinia())
  const auth = hasPinia ? useAuthStore() : null
  const aiAssistantStore = useAiAssistantStore()
  const canUseAi = computed(() =>
    Boolean(
      auth?.isLoggedIn &&
      typeof auth.hasCapability === 'function' &&
      auth.hasCapability('AI_ASSISTANT_USE') &&
      tenant.tenantId &&
      aiAssistantStore.available,
    ),
  )
  const { copy } = useCopy()
  const { canMutateConfig } = usePermission()
  const { writesFrozen, ensureWriteAvailable } = useWriteAvailability()
  const loading = ref(false)
  const loadError = ref(false)
  const retryReset = ref(true)
  const rows = ref<ConsoleAlertEventResponse[]>([])
  const page = ref(1)
  const pageSize = 30
  const total = ref(0)
  const hasMore = ref(false)
  const statusTotals = ref<Record<string, number>>({})
  const filter = ref<'all' | 'open' | 'acked' | 'closed'>('open')

  const filterOptions = computed(() => [
    { value: 'open', label: t('mobile.alerts.filterOpen') },
    { value: 'acked', label: t('mobile.alerts.filterAcked') },
    { value: 'closed', label: t('mobile.alerts.filterClosed') },
    { value: 'all', label: t('mobile.alerts.filterAll') },
  ])

  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  import { useEnumLabel } from '@/composables/useEnumLabel'
  const { resolveEnumLabel } = useEnumLabel({ emptyText: '—', metaEnums })

  const openCount = computed(() => rows.value.filter((r) => r.status === 'OPEN').length)

  // 4 tab 的 count(open 显示当前未处理量,acked/closed 显示历史量,all 显示总数)。
  // open 里如果有 CRITICAL/ERROR,badge 用红色突出
  const counts = computed<Record<string, number>>(() => ({
    open: statusTotals.value.OPEN ?? 0,
    acked: statusTotals.value.ACKED ?? 0,
    closed: statusTotals.value.CLOSED ?? 0,
    all: statusTotals.value.ALL ?? 0,
  }))
  const criticalOpenCount = computed(
    () =>
      rows.value.filter(
        (r) => r.status === 'OPEN' && (r.severity === 'CRITICAL' || r.severity === 'ERROR'),
      ).length,
  )

  // tab 徽章按业务语义着色:
  //   open    → 有 critical 时红、否则橙色(待处理告警)
  //   acked   → 蓝(处理中)
  //   closed  → 绿(已解决)
  //   all     → 默认灰
  function badgeToneFor(filterKey: string) {
    if (filterKey === 'open') {
      return criticalOpenCount.value > 0 ? 'm-tab__badge--danger' : 'm-tab__badge--warning'
    }
    if (filterKey === 'acked') return 'm-tab__badge--info'
    if (filterKey === 'closed') return 'm-tab__badge--success'
    return '' // 全部
  }

  const keyword = ref('')
  const severityFilter = ref<'' | 'CRITICAL' | 'ERROR'>('')
  const timePreset = ref<MobileTimePreset>('')
  const searchOpen = ref(false)
  const searchBarRef = ref<{ focus: () => void } | null>(null)

  const severityOptions = computed<Array<{ value: '' | 'CRITICAL' | 'ERROR'; label: string }>>(
    () => [
      { value: '', label: t('mobile.alerts.severityAll') },
      { value: 'CRITICAL', label: t('mobile.alerts.severityCritical') },
      { value: 'ERROR', label: t('mobile.alerts.severityError') },
    ],
  )
  const timePresets = computed<Array<{ value: MobileTimePreset; label: string }>>(() => [
    { value: '', label: t('mobile.alerts.timeAll') },
    { value: 'today', label: t('mobile.alerts.timeToday') },
    { value: '7d', label: t('mobile.alerts.time7d') },
  ])

  const serverTraceId = computed(() => {
    const trimmed = keyword.value.trim()
    return isTraceIdInput(trimmed) ? trimmed : ''
  })

  const topSearchActive = computed(
    () =>
      searchOpen.value ||
      Boolean(keyword.value.trim()) ||
      Boolean(severityFilter.value) ||
      Boolean(timePreset.value),
  )

  function selectSeverity(val: '' | 'CRITICAL' | 'ERROR') {
    if (severityFilter.value === val) return
    severityFilter.value = val
    resetListForQueryChange()
    void load(true)
  }

  function selectTimePreset(preset: MobileTimePreset) {
    if (timePreset.value === preset) return
    timePreset.value = preset
    resetListForQueryChange()
    void load(true)
  }

  watch(serverTraceId, (next, prev) => {
    if (next === prev) return
    resetListForQueryChange()
    void load(true)
  })

  const { toggleSearch } = useMobileSearchToggle({
    searchOpen,
    searchBarRef,
  })
  useRegisterMobileTopSearch({
    active: topSearchActive,
    label: t('mobile.common.search'),
    toggle: toggleSearch,
  })

  // tabs(状态)+ keyword(title/serviceName/alertType/traceId 模糊)
  const filtered = computed(() => {
    let list = rows.value
    if (filter.value === 'open') list = list.filter((r) => r.status === 'OPEN')
    else if (filter.value === 'acked') list = list.filter((r) => r.status === 'ACKED')
    else if (filter.value === 'closed') list = list.filter((r) => r.status === 'CLOSED')
    const trimmedKeyword = keyword.value.trim()
    const kw = trimmedKeyword.toLowerCase()
    if (kw) {
      const matchesKeyword = (value: string | null | undefined) =>
        value?.toLowerCase().includes(kw) ?? false
      list = list.filter(
        (r) =>
          matchesKeyword(r.title) ||
          matchesKeyword(r.serviceName) ||
          matchesKeyword(r.alertType) ||
          matchesKeyword(r.traceId),
      )
    }
    return list
  })

  const alertGroups = computed(() => groupSimilarAlerts(filtered.value))
  const expandedGroups = ref(new Set<string>())
  const expandedTraces = ref(new Set<number>())
  const hasActiveFilter = computed(
    () =>
      Boolean(keyword.value.trim()) ||
      Boolean(severityFilter.value) ||
      Boolean(timePreset.value) ||
      filter.value !== 'all',
  )

  function clearAlertFilters() {
    keyword.value = ''
    severityFilter.value = ''
    timePreset.value = ''
    if (filter.value !== 'all') {
      filter.value = 'all'
      return
    }
    resetListForQueryChange()
    void load(true)
  }

  function toggleTrace(id: number) {
    const next = new Set(expandedTraces.value)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    expandedTraces.value = next
  }

  function canMutateAlertRow(row: ConsoleAlertEventResponse) {
    return canMutateConfig.value && !writesFrozen.value && row.status === 'OPEN'
  }

  function canShowMoreActions(row: ConsoleAlertEventResponse) {
    return canUseAi.value || canMutateAlertRow(row)
  }

  function canShowAckButton(row: ConsoleAlertEventResponse) {
    return canMutateConfig.value && row.status === 'OPEN'
  }

  async function openMoreActions(row: ConsoleAlertEventResponse) {
    const items: Array<{ id: 'ai' | 'silence' | 'close'; label: string; style?: 'destructive' }> =
      []
    if (canUseAi.value) {
      items.push({ id: 'ai', label: t('mobile.alerts.askAi') })
    }
    if (canMutateAlertRow(row)) {
      items.push(
        { id: 'silence', label: t('mobile.alerts.silence') },
        { id: 'close', label: t('mobile.alerts.close'), style: 'destructive' },
      )
    }
    if (items.length === 0) return
    const picked = await presentActionMenu<'ai' | 'silence' | 'close'>({
      title: t('mobile.alerts.moreActionsTitle'),
      message: alertTitle(row),
      items,
    })
    if (picked === 'ai') {
      const title = alertTitle(row)
      aiAssistantStore.openWithReference({
        pageType: row.traceId ? 'trace' : 'alerts',
        label: title,
        prompt: row.traceId
          ? t('aiPanel.promptAlert', { type: title, trace: row.traceId })
          : t('aiPanel.promptAlertNoTrace', { type: title }),
        targetRoute: row.traceId ? `/m/logs?traceId=${encodeURIComponent(row.traceId)}` : undefined,
        sourcePath: '/m/alerts',
      })
    } else if (picked === 'silence') {
      await silence(row)
    } else if (picked === 'close') {
      await close(row)
    }
  }
  function visibleGroupRows(group: AlertGroup<ConsoleAlertEventResponse>) {
    return expandedGroups.value.has(group.key) ? group.rows : group.rows.slice(0, 1)
  }
  function toggleGroup(key: string) {
    const next = new Set(expandedGroups.value)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    expandedGroups.value = next
  }

  function alertTitle(row: ConsoleAlertEventResponse) {
    const raw = (row.title || row.alertType || '').trim()
    if (
      row.alertType &&
      raw.endsWith(`: ${row.alertType}`) &&
      raw.length > row.alertType.length + 2
    ) {
      return raw.slice(0, -(row.alertType.length + 2)).trim()
    }
    return raw
  }

  function severityChipClass(sev?: string | null) {
    switch (sev) {
      case 'CRITICAL':
      case 'ERROR':
        return 'm-chip--danger'
      case 'WARN':
      case 'WARNING':
        return 'm-chip--warning'
      case 'INFO':
        return 'm-chip--info'
      default:
        return ''
    }
  }

  function selectedStatus(): string | undefined {
    if (filter.value === 'open') return 'OPEN'
    if (filter.value === 'acked') return 'ACKED'
    if (filter.value === 'closed') return 'CLOSED'
    return undefined
  }

  function buildServerFilters(status?: string) {
    const range = resolveTimePresetRange(timePreset.value)
    const filters: Record<string, string> = {}
    if (status) filters.status = status
    if (severityFilter.value) filters.severity = severityFilter.value
    if (serverTraceId.value) filters.traceId = serverTraceId.value
    if (range.startDate) filters.startDate = range.startDate
    if (range.endDate) filters.endDate = range.endDate
    return Object.keys(filters).length > 0 ? filters : undefined
  }

  const listScope = useTenantRequestScope()
  const actionScope = useTenantRequestScope()
  let loadSeq = 0

  function resetListForQueryChange() {
    rows.value = []
    total.value = 0
    hasMore.value = false
    statusTotals.value = {}
    page.value = 1
    loadError.value = false
    expandedGroups.value = new Set()
  }

  async function refreshCounts(scope: ReturnType<typeof listScope.begin>, seq: number) {
    if (!scope.tenantId) return
    const [all, open, acked, closed] = await Promise.all([
      queryAlertsPage(scope.tenantId, 1, 1, buildServerFilters()),
      queryAlertsPage(scope.tenantId, 1, 1, buildServerFilters('OPEN')),
      queryAlertsPage(scope.tenantId, 1, 1, buildServerFilters('ACKED')),
      queryAlertsPage(scope.tenantId, 1, 1, buildServerFilters('CLOSED')),
    ])
    if (!listScope.isCurrent(scope) || seq !== loadSeq) return
    statusTotals.value = {
      ALL: all.total ?? 0,
      OPEN: open.total ?? 0,
      ACKED: acked.total ?? 0,
      CLOSED: closed.total ?? 0,
    }
  }

  async function load(reset = true) {
    const scope = listScope.begin()
    const seq = ++loadSeq
    if (!scope.tenantId) {
      loading.value = false
      return
    }
    loading.value = true
    loadError.value = false
    try {
      if (reset) page.value = 1
      const requestedPage = reset ? page.value : page.value + 1
      const status = selectedStatus()
      const result = await queryAlertsPage(
        scope.tenantId,
        requestedPage,
        pageSize,
        buildServerFilters(status),
      )
      if (!listScope.isCurrent(scope) || seq !== loadSeq) return
      page.value = requestedPage
      const next = result.items ?? []
      rows.value = reset ? next : [...rows.value, ...next]
      total.value = result.total ?? rows.value.length
      hasMore.value = rows.value.length < total.value
      if (reset) {
        try {
          await refreshCounts(scope, seq)
        } catch {
          if (listScope.isCurrent(scope) && seq === loadSeq) {
            ElMessage.error(t('mobile.common.loadFail'))
          }
        }
      }
    } catch {
      if (!listScope.isCurrent(scope) || seq !== loadSeq) return
      retryReset.value = reset
      loadError.value = true
      ElMessage.error(t('mobile.common.loadFail'))
    } finally {
      if (listScope.isCurrent(scope) && seq === loadSeq) {
        loading.value = false
      }
    }
  }

  /** 20s 定时轮询：已翻至第 2 页及以上时按当前页数逐页原地刷新，不截断 100 条也不清回首页。 */
  async function pollRefresh() {
    if (loading.value) return
    if (page.value <= 1) {
      await load(true)
      return
    }
    const scope = listScope.begin()
    const seq = ++loadSeq
    if (!scope.tenantId) return
    const loadedPages = page.value
    const filters = buildServerFilters(selectedStatus())
    try {
      const pageResults = await Promise.all(
        Array.from({ length: loadedPages }, (_, idx) =>
          queryAlertsPage(scope.tenantId, idx + 1, pageSize, filters),
        ),
      )
      if (!listScope.isCurrent(scope) || seq !== loadSeq) return
      const seen = new Set<number>()
      const merged: ConsoleAlertEventResponse[] = []
      let latestTotal = 0
      for (const res of pageResults) {
        latestTotal = res.total ?? latestTotal
        for (const item of res.items ?? []) {
          if (!seen.has(item.id)) {
            seen.add(item.id)
            merged.push(item)
          }
        }
      }
      rows.value = merged
      total.value = latestTotal || merged.length
      hasMore.value = rows.value.length < total.value
      await refreshCounts(scope, seq).catch(() => undefined)
    } catch {
      /* 后台轮询失败静默保留当前列表，避免打断阅读 */
    }
  }

  async function loadMore() {
    if (loading.value || !hasMore.value) return
    await load(false)
  }

  const openVisibleAlerts = computed(() => filtered.value.filter((row) => row.status === 'OPEN'))

  function alertActionLockKey(tenantId: string, alertId: number | string): string {
    return `${tenantId}::${alertId}`
  }

  const inFlightAlertActions = reactive(new Set<string>())

  function isAlertActionBusy(row: ConsoleAlertEventResponse): boolean {
    return inFlightAlertActions.has(alertActionLockKey(tenant.tenantId, row.id))
  }

  function captureAlertAction(actionKey: string) {
    const scope = actionScope.begin(actionKey)
    const tenantId = scope.tenantId
    // 写请求返回后的作用域校验：租户/权限/写冻结仍有效；后台轮询 loading 不吞掉成功反馈
    const isSettledScopeCurrent = () =>
      actionScope.isCurrent(scope) && canMutateConfig.value && !writesFrozen.value
    const isCurrentScope = () => isSettledScopeCurrent() && !loading.value
    const targetsStillCurrent = (targets: ConsoleAlertEventResponse[]) =>
      targets.length > 0 &&
      targets.every((target) =>
        openVisibleAlerts.value.some((row) => row.id === target.id && row.status === 'OPEN'),
      )
    return { scope, tenantId, isSettledScopeCurrent, isCurrentScope, targetsStillCurrent }
  }

  function canRunAlertWrite(): boolean {
    return !loading.value && canMutateConfig.value && ensureWriteAvailable()
  }

  async function ack(row: ConsoleAlertEventResponse) {
    if (!canRunAlertWrite()) return
    const lockKey = alertActionLockKey(tenant.tenantId, row.id)
    if (inFlightAlertActions.has(lockKey)) return
    const context = captureAlertAction(lockKey)
    if (!context.isCurrentScope() || !context.targetsStillCurrent([row])) return
    if (inFlightAlertActions.has(lockKey)) return
    inFlightAlertActions.add(lockKey)
    try {
      await acknowledgeAlert(row.id, { tenantId: context.tenantId })
      if (!context.isSettledScopeCurrent()) return
      ElMessage.success(t('mobile.alerts.ackedToast'))
      await load()
    } catch {
      /* */
    } finally {
      inFlightAlertActions.delete(lockKey)
    }
  }

  async function silence(row: ConsoleAlertEventResponse) {
    if (!canRunAlertWrite()) return
    const lockKey = alertActionLockKey(tenant.tenantId, row.id)
    if (inFlightAlertActions.has(lockKey)) return
    const context = captureAlertAction(lockKey)
    if (!context.isCurrentScope() || !context.targetsStillCurrent([row])) return
    if (inFlightAlertActions.has(lockKey)) return
    inFlightAlertActions.add(lockKey)
    try {
      await confirmActionSheet(
        `${t('mobile.alerts.silence')} #${row.id}?`,
        t('mobile.alerts.silence'),
        {
          type: 'warning',
          confirmButtonText: t('common.confirm'),
          cancelButtonText: t('common.cancel'),
        },
      )
      if (!context.isCurrentScope() || !context.targetsStillCurrent([row])) return
      await silenceAlert(row.id, { tenantId: context.tenantId })
      if (!context.isSettledScopeCurrent()) return
      ElMessage.success(t('mobile.alerts.silencedToast'))
      await load()
    } catch {
      /* cancelled */
    } finally {
      inFlightAlertActions.delete(lockKey)
    }
  }

  async function close(row: ConsoleAlertEventResponse) {
    if (!canRunAlertWrite()) return
    const lockKey = alertActionLockKey(tenant.tenantId, row.id)
    if (inFlightAlertActions.has(lockKey)) return
    const context = captureAlertAction(lockKey)
    if (!context.isCurrentScope() || !context.targetsStillCurrent([row])) return
    if (inFlightAlertActions.has(lockKey)) return
    inFlightAlertActions.add(lockKey)
    try {
      await confirmActionSheet(
        `${t('mobile.alerts.close')} #${row.id}?`,
        t('mobile.alerts.close'),
        {
          type: 'warning',
          confirmButtonText: t('common.confirm'),
          cancelButtonText: t('common.cancel'),
        },
      )
      if (!context.isCurrentScope() || !context.targetsStillCurrent([row])) return
      await closeAlert(row.id, { tenantId: context.tenantId })
      if (!context.isSettledScopeCurrent()) return
      ElMessage.success(t('mobile.alerts.closedToast'))
      await load()
    } catch {
      /* cancelled */
    } finally {
      inFlightAlertActions.delete(lockKey)
    }
  }

  watch(
    () => tenant.tenantId,
    () => {
      listScope.begin()
      loadSeq += 1
      rows.value = []
      statusTotals.value = {}
      page.value = 1
      hasMore.value = false
      loadError.value = false
      expandedGroups.value = new Set()
    },
    { flush: 'sync' },
  )
  // useTenantReload: setup 时 + tenant 切换时调用 load(替代 onMounted + watch 手写)
  useTenantReload(() => load(true))
  // 同步清理旧筛选结果再加载，避免新筛选返回前展示/操作旧行
  watch(
    filter,
    () => {
      resetListForQueryChange()
      void load(true)
    },
    { flush: 'sync' },
  )
  // oncall 关键页:20s 轮询,切后台时暂停（保留已翻页范围，不把第 2 页以后清回首页）
  useAutoRefresh(pollRefresh, REFRESH_INTERVAL_WARM_MS)
</script>

<style scoped>
  .m-alert-card {
    padding: 12px 14px;
  }

  .m-alert-card__top {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .m-alert-card__service {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 12px;
    font-weight: 500;
    color: var(--ios-label-secondary);
  }

  .m-alert-card__status-tag {
    flex-shrink: 0;
    font-size: 11.5px;
    font-weight: 500;
    color: var(--ios-label-tertiary);
  }

  .m-alert-card__time {
    margin-left: auto;
    flex-shrink: 0;
    font-size: 12px;
    color: var(--ios-label-tertiary);
  }

  .m-alert-card__title {
    margin-top: 6px;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .m-alert-card__summary {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 6px;
    min-height: 24px;
    font-size: 12.5px;
    color: var(--ios-label-secondary);
    line-height: 1.4;
  }

  .m-alert-card__count {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .m-alert-card__trace-toggle {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    margin-left: auto;
    min-height: 36px;
    padding: 0 10px;
    margin-block: -6px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--ios-blue);
    font-family: inherit;
    font-size: 12.5px;
    font-weight: 500;
    cursor: pointer;
  }

  .m-alert-card__trace-chevron {
    transition: transform 0.16s ease;
  }

  .m-alert-card__trace-chevron--open {
    transform: rotate(180deg);
  }

  .m-alert-trace-fold {
    display: flex;
    align-items: center;
    margin-top: 6px;
    padding: 4px 10px;
    border-radius: 10px;
    background: var(--ios-fill-quaternary);
  }

  .m-alert-actions {
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }

  .m-alert-actions__left,
  .m-alert-actions__right {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .m-alert-actions__right {
    margin-left: auto;
  }

  .m-alert-actions__ai {
    margin-right: 0;
  }
  .m-alert-error {
    margin-top: 4px;
  }

  .m-search-wrap {
    position: sticky;
    top: calc(44px + env(safe-area-inset-top, 0px));
    z-index: 9;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .m-search-wrap :deep(.m-searchbar) {
    position: static;
  }

  .m-trace-row {
    align-items: center;
    gap: 8px;
  }

  .m-trace-row__id {
    flex: 1;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    text-align: end;
    font-size: 11.5px;
    color: var(--ios-label-secondary);
  }

  .m-alert-search-scope {
    margin: 3px 6px 0;
    color: var(--ios-label-tertiary);
    font-size: 11px;
    line-height: 1.35;
  }

  /* 同类折叠告警主卡：经典 iOS 通知堆叠双层叠卡层次，一眼识别下方叠有同组告警 */
  .m-card--stacked {
    margin-bottom: 12px;
    z-index: 2;
  }

  .m-card--stacked::after {
    content: '';
    position: absolute;
    left: 10px;
    right: 10px;
    bottom: -7px;
    height: 7px;
    border-radius: 0 0 14px 14px;
    background: color-mix(in srgb, var(--ios-bg-elevated) 84%, var(--ios-bg-grouped));
    border: 1px solid color-mix(in srgb, var(--m-border) 92%, transparent);
    border-top: none;
    box-shadow:
      0 4px 10px rgb(15 23 42 / 10%),
      0 5px 0 -2px color-mix(in srgb, var(--ios-bg-elevated) 62%, var(--ios-bg-grouped)),
      0 6px 0 -2px color-mix(in srgb, var(--m-border) 72%, transparent);
    pointer-events: none;
  }

  html.dark .m-card--stacked::after {
    background: color-mix(in srgb, var(--ios-bg-elevated) 82%, black 18%);
    border-color: rgb(255 255 255 / 13%);
    box-shadow:
      0 6px 14px rgb(0 0 0 / 36%),
      0 5px 0 -2px color-mix(in srgb, var(--ios-bg-elevated) 64%, black 36%),
      0 6px 0 -2px rgb(255 255 255 / 10%);
  }

  /* 同类告警折叠条：克制居中的中性轻胶囊，不抢主告警卡片视觉层级 */
  .m-group-toggle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    align-self: center;
    gap: 4px;
    width: auto;
    min-height: 28px;
    margin: -2px auto 4px;
    padding: 0 14px;
    border: 1px solid var(--m-border-subtle);
    border-radius: var(--m-radius-pill, 999px);
    background: color-mix(in srgb, var(--ios-bg-elevated) 72%, transparent);
    color: var(--ios-label-secondary);
    font-family: inherit;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    transition:
      background 0.15s ease,
      border-color 0.15s ease,
      color 0.15s ease,
      transform 0.1s ease;
  }

  html.dark .m-group-toggle {
    border-color: rgb(255 255 255 / 8%);
    background: color-mix(in srgb, var(--ios-bg-elevated) 76%, transparent);
  }

  .m-group-toggle:hover {
    background: color-mix(in srgb, var(--ios-blue) 8%, var(--ios-bg-elevated));
    border-color: color-mix(in srgb, var(--ios-blue) 26%, var(--m-border));
    color: var(--ios-blue);
  }

  .m-group-toggle:active {
    transform: scale(0.96);
    opacity: 0.85;
  }

  .m-group-toggle__chevron {
    flex-shrink: 0;
    transition: transform 0.18s ease;
  }

  .m-group-toggle__chevron--open {
    transform: rotate(180deg);
  }
</style>
