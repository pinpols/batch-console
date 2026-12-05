<template>
  <MPullRefresh :on-refresh="load">
    <div class="m-page">
      <h1 class="sr-only">{{ t('mobile.alerts.title') }}</h1>

      <transition name="m-reveal">
        <div v-if="searchOpen" class="m-search-wrap">
          <MSearchBar
            ref="searchBarRef"
            v-model="keyword"
            :placeholder="t('mobile.alerts.searchPlaceholder')"
          />
          <p class="m-alert-search-scope">{{ t('mobile.alerts.searchScope') }}</p>
        </div>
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

      <div v-if="openVisibleAlerts.length > 1 && !writesFrozen" class="m-batch-bar">
        <span class="m-batch-bar__info">
          {{ t('mobile.alerts.batchOpenCount', { n: openVisibleAlerts.length }) }}
        </span>
        <button
          type="button"
          class="m-btn m-btn--plain-primary m-batch-bar__btn"
          :disabled="batchAcking"
          @click="batchAckOpen"
        >
          <CircleCheck :size="15" aria-hidden="true" />
          {{ t('mobile.alerts.batchAck') }}
        </button>
      </div>

      <MSkeleton v-if="loading && filtered.length === 0" :count="3" />
      <div v-else-if="!loadError && filtered.length === 0" class="m-empty">
        {{
          t(
            keyword.trim() || filter !== 'all'
              ? 'mobile.common.emptyForSearch'
              : 'mobile.alerts.empty',
          )
        }}
      </div>

      <!-- 同类告警合并：与桌面端同一规则，只展示最新一条，其余可展开 -->
      <template v-for="group in alertGroups" :key="group.key">
        <div
          v-for="row in visibleGroupRows(group)"
          :key="row.id"
          :class="[
            'm-card',
            chipToCardTone(severityChipClass(row.severity)),
            { 'm-card--stacked': group.rows.length > 1 && !expandedGroups.has(group.key) },
          ]"
        >
          <div class="m-card__row">
            <div class="m-card__title">
              {{ row.title || row.alertType }}
            </div>
            <span :class="['m-chip', severityChipClass(row.severity)]">
              {{ resolveEnumLabel('severity', row.severity) }}
            </span>
          </div>
          <div v-if="alertSubtitle(row)" class="m-card__sub">{{ alertSubtitle(row) }}</div>
          <div class="m-card__meta">
            <div class="m-card__meta-wide m-card__meta-inline">
              <span class="m-card__meta-key">{{ t('common.status') }}</span>
              <span>{{ resolveEnumLabel('alertStatus', row.status) }}</span>
            </div>
            <div class="m-card__meta-wide m-card__meta-inline">
              <span class="m-card__meta-key">{{ t('mobile.alerts.lastSeen') }}</span>
              <span>{{ fmt(row.lastSeenAt) }}</span>
            </div>
            <div class="m-card__meta-wide m-card__meta-inline">
              <span class="m-card__meta-key">{{ t('mobile.alerts.occurrences') }}</span>
              <span>{{ row.occurrenceCount }}</span>
            </div>
            <div v-if="row.traceId" class="m-card__meta-wide m-card__meta-inline m-trace-row">
              <span class="m-card__meta-key">{{ t('common.trace') }}</span>
              <button
                type="button"
                class="m-copy-text m-mono m-trace-row__id"
                :aria-label="`${t('common.copy')} ${t('common.trace')} ${row.traceId}`"
                @click.stop="copy(row.traceId, 'traceId')"
              >
                {{ row.traceId }}
              </button>
              <button
                type="button"
                class="m-inline-pill"
                @click="$router.push({ path: '/m/logs', query: { traceId: row.traceId } })"
              >
                <ScanSearch :size="12" aria-hidden="true" />
                <span>{{ t('mobile.alerts.viewLogs') }}</span>
              </button>
            </div>
          </div>
          <div v-if="row.status === 'OPEN'" class="m-card__actions">
            <button
              class="m-btn m-btn--plain-danger"
              :disabled="writesFrozen"
              data-track="alerts.close"
              @click="close(row)"
            >
              <CircleX :size="16" aria-hidden="true" />
              {{ t('mobile.alerts.close') }}
            </button>
            <button
              class="m-btn m-btn--plain-warning"
              :disabled="writesFrozen"
              data-track="alerts.silence"
              @click="silence(row)"
            >
              <BellOff :size="16" aria-hidden="true" />
              {{ t('mobile.alerts.silence') }}
            </button>
            <button
              class="m-btn m-btn--plain-primary"
              :disabled="writesFrozen"
              data-track="alerts.ack"
              @click="ack(row)"
            >
              <CircleCheck :size="16" aria-hidden="true" />
              {{ t('mobile.alerts.ack') }}
            </button>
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
      <div v-if="loadError" class="m-alert-error" role="alert">
        <span>{{ t('mobile.common.loadFail') }}</span>
        <button class="m-btn" type="button" :disabled="loading" @click="load(retryReset)">
          {{ t('common.retry') }}
        </button>
      </div>
      <div v-if="rows.length > 0 && !loadError" class="m-load-more">
        <button v-if="hasMore" class="m-btn" :disabled="loading" @click="loadMore">
          {{ loading ? t('mobile.common.loadingMore') : t('mobile.common.loadMore') }}
        </button>
        <span v-else>{{ t('mobile.common.noMore') }}</span>
      </div>
    </div>
  </MPullRefresh>
</template>

<script setup lang="ts">
  import { groupSimilarAlerts, type AlertGroup } from '@/utils/alertGrouping'
  import { computed, nextTick, ref, watch } from 'vue'
  import { chipToCardTone } from './mobileCardTone'
  import { useI18n } from 'vue-i18n'
  import { BellOff, ChevronDown, CircleCheck, CircleX, ScanSearch } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import { confirmActionSheet } from '@/layout-mobile/MActionSheet'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useAutoRefresh } from '@/composables/useAutoRefresh'
  import { REFRESH_INTERVAL_WARM_MS } from '@/layout-mobile/composables/refreshIntervals'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { useCopy } from '@/composables/useCopy'
  import MPullRefresh from '@/layout-mobile/MPullRefresh.vue'
  import MSkeleton from '@/layout-mobile/MSkeleton.vue'
  import MSearchBar from '@/layout-mobile/MSearchBar.vue'
  import { useRegisterMobileTopSearch } from '@/layout-mobile/useMobileTopSearch'
  import { queryAlertsPage } from '@/api/alertsQuery'
  import { acknowledgeAlert, silenceAlert, closeAlert } from '@/api/alertsCommands'
  import type { ConsoleAlertEventResponse } from '@/types/console-api'
  import { fmtDatetime } from '@/utils/datetime'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'

  const { t, te } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()
  const { copy } = useCopy()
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
  const searchOpen = ref(false)
  const searchBarRef = ref<{ focus: () => void } | null>(null)

  async function toggleSearch() {
    if (searchOpen.value) {
      // 收起时清空 keyword,避免「看不见的过滤器」
      keyword.value = ''
      searchOpen.value = false
    } else {
      searchOpen.value = true
      await nextTick()
      searchBarRef.value?.focus()
    }
  }
  useRegisterMobileTopSearch({
    active: searchOpen,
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
  function visibleGroupRows(group: AlertGroup<ConsoleAlertEventResponse>) {
    return expandedGroups.value.has(group.key) ? group.rows : group.rows.slice(0, 1)
  }
  function toggleGroup(key: string) {
    const next = new Set(expandedGroups.value)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    expandedGroups.value = next
  }

  function fmt(ts?: string | null) {
    return fmtDatetime(ts)
  }

  function alertSubtitle(row: ConsoleAlertEventResponse) {
    const title = (row.title || row.alertType || '').trim()
    const parts: string[] = []
    if (row.serviceName && !title.includes(row.serviceName)) parts.push(row.serviceName)
    if (row.alertType && !title.includes(row.alertType)) parts.push(row.alertType)
    return parts.join(' · ')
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

  async function refreshCounts() {
    const [all, open, acked, closed] = await Promise.all([
      queryAlertsPage(tenant.tenantId, 1, 1),
      queryAlertsPage(tenant.tenantId, 1, 1, { status: 'OPEN' }),
      queryAlertsPage(tenant.tenantId, 1, 1, { status: 'ACKED' }),
      queryAlertsPage(tenant.tenantId, 1, 1, { status: 'CLOSED' }),
    ])
    statusTotals.value = {
      ALL: all.total ?? 0,
      OPEN: open.total ?? 0,
      ACKED: acked.total ?? 0,
      CLOSED: closed.total ?? 0,
    }
  }

  async function load(reset = true) {
    loading.value = true
    loadError.value = false
    try {
      if (reset) page.value = 1
      const requestedPage = reset ? page.value : page.value + 1
      const status = selectedStatus()
      const result = await queryAlertsPage(
        tenant.tenantId,
        requestedPage,
        pageSize,
        status ? { status } : undefined,
      )
      page.value = requestedPage
      const next = result.items ?? []
      rows.value = reset ? next : [...rows.value, ...next]
      total.value = result.total ?? rows.value.length
      hasMore.value = rows.value.length < total.value
      if (reset) {
        try {
          await refreshCounts()
        } catch {
          ElMessage.error(t('mobile.common.loadFail'))
        }
      }
    } catch {
      retryReset.value = reset
      loadError.value = true
      ElMessage.error(t('mobile.common.loadFail'))
    } finally {
      loading.value = false
    }
  }

  async function loadMore() {
    if (loading.value || !hasMore.value) return
    await load(false)
  }

  const batchAcking = ref(false)
  const openVisibleAlerts = computed(() => filtered.value.filter((row) => row.status === 'OPEN'))

  async function batchAckOpen() {
    if (!ensureWriteAvailable() || batchAcking.value) return
    const targets = openVisibleAlerts.value
    if (targets.length === 0) return
    try {
      await confirmActionSheet(
        t('mobile.alerts.confirmBatchAck', { n: targets.length }),
        t('mobile.alerts.batchAck'),
        {
          type: 'warning',
          confirmButtonText: t('common.confirm'),
          cancelButtonText: t('common.cancel'),
        },
      )
    } catch {
      return
    }
    batchAcking.value = true
    try {
      const results = await Promise.allSettled(
        targets.map((item) => acknowledgeAlert(item.id, { tenantId: tenant.tenantId })),
      )
      const succeeded = results.filter((r) => r.status === 'fulfilled').length
      const failed = results.length - succeeded
      if (failed === 0) {
        ElMessage.success(t('mobile.alerts.batchAckSuccess', { n: succeeded }))
      } else {
        ElMessage.warning(t('mobile.alerts.batchAckPartial', { ok: succeeded, fail: failed }))
      }
      await load()
    } finally {
      batchAcking.value = false
    }
  }

  async function ack(row: ConsoleAlertEventResponse) {
    if (!ensureWriteAvailable()) return
    try {
      await acknowledgeAlert(row.id, { tenantId: tenant.tenantId })
      ElMessage.success(t('mobile.alerts.ackedToast'))
      await load()
    } catch {
      /* */
    }
  }

  async function silence(row: ConsoleAlertEventResponse) {
    if (!ensureWriteAvailable()) return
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
      await silenceAlert(row.id, { tenantId: tenant.tenantId })
      ElMessage.success(t('mobile.alerts.silencedToast'))
      await load()
    } catch {
      /* cancelled */
    }
  }

  async function close(row: ConsoleAlertEventResponse) {
    if (!ensureWriteAvailable()) return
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
      await closeAlert(row.id, { tenantId: tenant.tenantId })
      ElMessage.success(t('mobile.alerts.closedToast'))
      await load()
    } catch {
      /* cancelled */
    }
  }

  // useTenantReload: setup 时 + tenant 切换时调用 load(替代 onMounted + watch 手写)
  useTenantReload(() => load(true))
  // 同步触发 load，避免切换筛选档瞬间 filtered 变空而 loading 尚未置 true 造成空态闪烁
  watch(filter, () => void load(true), { flush: 'sync' })
  // oncall 关键页:20s 轮询,切后台时暂停
  useAutoRefresh(load, REFRESH_INTERVAL_WARM_MS)
</script>

<style scoped>
  .m-alert-error {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding-block: 24px;
  }

  .m-search-wrap {
    position: sticky;
    top: calc(44px + env(safe-area-inset-top, 0px));
    z-index: 9;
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
    white-space: normal;
    overflow-wrap: anywhere;
    text-align: end;
    font-size: 11.5px;
    color: var(--ios-label-secondary);
  }

  .m-alert-search-scope {
    margin: 6px 4px 2px;
    color: var(--ios-label-secondary);
    font-size: 12px;
    line-height: 1.4;
  }

  /* 同类折叠告警主卡：底部 4px 轻叠卡边缘暗示，提示下方叠有同组记录 */
  .m-card--stacked {
    margin-bottom: 4px;
  }

  .m-card--stacked::after {
    content: '';
    position: absolute;
    left: 12px;
    right: 12px;
    bottom: -5px;
    height: 4px;
    border-radius: 0 0 12px 12px;
    background: color-mix(in srgb, var(--ios-bg-elevated) 68%, transparent);
    border: 1px solid var(--m-border-subtle);
    border-top: none;
    pointer-events: none;
  }

  /* 同类告警折叠按钮：带轻边框、图标与悬停/按压态，明确传达可点击展开 */
  .m-group-toggle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    width: 100%;
    min-height: 36px;
    margin: -4px 0 4px;
    padding: 0 14px;
    border: 1px solid color-mix(in srgb, var(--ios-blue) 22%, var(--m-border));
    border-radius: 12px;
    background: color-mix(in srgb, var(--ios-blue) 7%, var(--ios-bg-elevated));
    color: var(--ios-blue);
    font-family: inherit;
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
    transition:
      background 0.15s ease,
      border-color 0.15s ease,
      transform 0.1s ease,
      opacity 0.12s ease;
  }

  .m-group-toggle:hover {
    background: color-mix(in srgb, var(--ios-blue) 13%, var(--ios-bg-elevated));
    border-color: color-mix(in srgb, var(--ios-blue) 36%, var(--m-border));
  }

  .m-group-toggle:active {
    transform: scale(0.985);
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
