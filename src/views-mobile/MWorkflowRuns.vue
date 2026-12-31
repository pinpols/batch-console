<template>
  <MPullRefresh :on-refresh="onPullRefresh">
    <div class="m-page">
      <h1 class="sr-only">{{ t('mobile.workflowRuns.title') }}</h1>

      <transition name="m-reveal">
        <MSearchBar
          v-if="searchOpen"
          ref="searchBarRef"
          v-model="keyword"
          :placeholder="t('mobile.workflowRuns.searchPlaceholder')"
          @search="onSearchChange"
        />
      </transition>

      <div class="m-tabs" role="group" :aria-label="t('mobile.workflowRuns.statusFilter')">
        <button
          v-for="tab in statusTabs"
          :key="tab.value"
          type="button"
          class="m-tab"
          :class="{ 'm-tab--active': isStatusTabActive(tab.value) }"
          :aria-pressed="isStatusTabActive(tab.value)"
          @click="selectStatus(tab.value)"
        >
          <span class="m-tab__label">{{ t(tab.labelKey) }}</span>
          <span v-if="tab.badge > 0" class="m-tab__badge" :class="badgeToneFor(tab.value)">
            {{ tab.badge > 99 ? '99+' : tab.badge }}
          </span>
        </button>
      </div>

      <!-- 显式非页签状态筛选指示条：避免误亮「全部」，并允许一键清除 -->
      <div v-if="explicitRunStatus" class="m-filter-chip">
        <span class="m-filter-chip__label">
          {{ resolveEnumLabel('workflowRunStatus', explicitRunStatus) }}
        </span>
        <button type="button" class="m-filter-chip__clear" @click="clearExplicitRunStatus">
          {{ t('mobile.common.clear') }}
        </button>
      </div>

      <MSkeleton v-if="loading && rows.length === 0" :count="4" />
      <MEmptyState
        v-else-if="!loading && !error && rows.length === 0"
        :tone="keyword || statusFilter || explicitRunStatus ? 'search' : 'empty'"
        :title="
          t(
            keyword || statusFilter || explicitRunStatus
              ? 'mobile.common.emptyForSearch'
              : 'mobile.workflowRuns.empty',
          )
        "
        :primary-action-label="
          keyword || statusFilter || explicitRunStatus ? t('mobile.files.clearFilter') : undefined
        "
        @primary="clearAllWorkflowFilters"
      />

      <template v-for="group in runDisplayGroups" :key="group.key">
        <div v-if="group.type === 'wallet'" class="m-wallet-stack">
          <div
            v-for="(row, idx) in group.rows"
            :key="row.id"
            :class="[
              'm-card',
              'm-wallet-card',
              isWalletExpanded(row.id ?? 0) && 'm-card--clickable m-wallet-card--expanded',
              chipToCardTone(statusChipClass(row.runStatus)),
            ]"
            :style="{ zIndex: isWalletExpanded(row.id ?? 0) ? group.rows.length + 2 : idx + 1 }"
            @click="onWalletRunClick(row)"
          >
            <div class="m-card__row m-wallet-card__tab">
              <button
                type="button"
                class="m-card__title m-card__title-btn"
                :aria-expanded="isWalletExpanded(row.id ?? 0)"
                @click.stop="onWalletRunClick(row)"
              >
                {{ workflowTitle(row) }}
              </button>
              <div class="m-wallet-card__tab-right">
                <span
                  v-if="!isWalletExpanded(row.id ?? 0) && (row.bizDate || row.id != null)"
                  class="m-wallet-card__tab-meta"
                >
                  {{ row.bizDate || `#${row.id}` }}
                </span>
                <span :class="['m-chip', statusChipClass(row.runStatus)]">
                  {{ resolveEnumLabel('workflowRunStatus', row.runStatus) }}
                </span>
              </div>
            </div>
            <div
              :class="[
                'm-wallet-card__collapse',
                isWalletExpanded(row.id ?? 0) && 'm-wallet-card__collapse--open',
              ]"
              :aria-hidden="!isWalletExpanded(row.id ?? 0)"
              :inert="!isWalletExpanded(row.id ?? 0)"
            >
              <div class="m-wallet-card__collapse-inner">
                <div class="m-wallet-card__body">
                  <div class="m-card__sub m-wf-sub">
                    <span
                      v-if="workflowCodeOf(row) && workflowCodeOf(row) !== workflowTitle(row)"
                      class="m-mono m-wf-sub__code"
                      >{{ workflowCodeOf(row) }}</span
                    >
                    <span class="m-mono m-wf-sub__id">#{{ row.id }}</span>
                    <span v-if="isManagedRun(row)" class="m-chip m-chip--muted">
                      {{ t('monitor.runManagedSingleJobBadge') }}
                    </span>
                    <span v-if="isPreInstanceManaged(row)" class="m-chip m-chip--warning">
                      {{ t('monitor.runNoJobInstanceYet') }}
                    </span>
                  </div>
                  <div class="m-run-meta m-run-meta--balanced">
                    <div class="m-run-meta__group">
                      <div class="m-run-meta__item">
                        <span class="m-card__meta-key">{{ t('mobile.jobs.bizDate') }}</span>
                        <span class="m-run-meta__value">{{ row.bizDate || '—' }}</span>
                      </div>
                      <div class="m-run-meta__item">
                        <span class="m-card__meta-key">{{
                          t('mobile.workflowRuns.duration')
                        }}</span>
                        <span class="m-run-meta__value">{{ runDuration(row) }}</span>
                      </div>
                    </div>
                    <div class="m-run-meta__group m-run-meta__times">
                      <div class="m-run-meta__item">
                        <span class="m-card__meta-key">{{ t('mobile.jobs.startedAt') }}</span>
                        <span class="m-run-meta__value" @click.stop>
                          <MRelativeTime :value="row.startedAt" />
                        </span>
                      </div>
                      <div class="m-run-meta__item">
                        <span class="m-card__meta-key">{{ t('mobile.jobs.finishedAt') }}</span>
                        <span class="m-run-meta__value" @click.stop>
                          <MRelativeTime :value="row.finishedAt" />
                        </span>
                      </div>
                    </div>
                    <div class="m-run-meta__node">
                      <span class="m-card__meta-key">{{
                        t('mobile.workflowRuns.currentNode')
                      }}</span>
                      <span class="m-run-meta__node-val">{{
                        formatWorkflowCurrentNodeLabel(row.currentNodeCode, t) || '—'
                      }}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div
          v-else
          :class="[
            'm-card',
            'm-card--clickable',
            chipToCardTone(statusChipClass(group.row.runStatus)),
          ]"
          @click="openRun(group.row.id)"
        >
          <div class="m-card__row">
            <button
              type="button"
              class="m-card__title m-card__title-btn"
              @click.stop="openRun(group.row.id)"
            >
              {{ workflowTitle(group.row) }}
            </button>
            <span :class="['m-chip', statusChipClass(group.row.runStatus)]">
              {{ resolveEnumLabel('workflowRunStatus', group.row.runStatus) }}
            </span>
          </div>
          <div class="m-card__sub m-wf-sub">
            <span
              v-if="
                workflowCodeOf(group.row) && workflowCodeOf(group.row) !== workflowTitle(group.row)
              "
              class="m-mono m-wf-sub__code"
              >{{ workflowCodeOf(group.row) }}</span
            >
            <span class="m-mono m-wf-sub__id">#{{ group.row.id }}</span>
            <span v-if="isManagedRun(group.row)" class="m-chip m-chip--muted">
              {{ t('monitor.runManagedSingleJobBadge') }}
            </span>
            <span v-if="isPreInstanceManaged(group.row)" class="m-chip m-chip--warning">
              {{ t('monitor.runNoJobInstanceYet') }}
            </span>
          </div>
          <div class="m-run-meta m-run-meta--balanced">
            <div class="m-run-meta__group">
              <div class="m-run-meta__item">
                <span class="m-card__meta-key">{{ t('mobile.jobs.bizDate') }}</span>
                <span class="m-run-meta__value">{{ group.row.bizDate || '—' }}</span>
              </div>
              <div class="m-run-meta__item">
                <span class="m-card__meta-key">{{ t('mobile.workflowRuns.duration') }}</span>
                <span class="m-run-meta__value">{{ runDuration(group.row) }}</span>
              </div>
            </div>
            <div class="m-run-meta__group m-run-meta__times">
              <div class="m-run-meta__item">
                <span class="m-card__meta-key">{{ t('mobile.jobs.startedAt') }}</span>
                <span class="m-run-meta__value" @click.stop>
                  <MRelativeTime :value="group.row.startedAt" />
                </span>
              </div>
              <div class="m-run-meta__item">
                <span class="m-card__meta-key">{{ t('mobile.jobs.finishedAt') }}</span>
                <span class="m-run-meta__value" @click.stop>
                  <MRelativeTime :value="group.row.finishedAt" />
                </span>
              </div>
            </div>
            <div class="m-run-meta__node">
              <span class="m-card__meta-key">{{ t('mobile.workflowRuns.currentNode') }}</span>
              <span class="m-run-meta__node-val">{{
                formatWorkflowCurrentNodeLabel(group.row.currentNodeCode, t) || '—'
              }}</span>
            </div>
          </div>
          <div
            v-if="
              canWriteSystem &&
              (group.row.runStatus === 'RUNNING' || group.row.runStatus === 'PAUSED')
            "
            class="m-card__actions"
            @click.stop
          >
            <button
              type="button"
              class="m-btn"
              :disabled="actingId === group.row.id || writesFrozen"
              @click="openRunMoreActions(group.row)"
            >
              <MoreHorizontal :size="15" aria-hidden="true" />
              {{ t('mobile.jobs.moreActions') }}
            </button>
            <button
              v-if="group.row.runStatus === 'RUNNING'"
              type="button"
              class="m-btn"
              :disabled="actingId === group.row.id || writesFrozen"
              @click="onPause(group.row)"
            >
              <Pause :size="15" aria-hidden="true" />
              {{ t('mobile.workflowRuns.pause') }}
            </button>
            <button
              v-if="group.row.runStatus === 'PAUSED'"
              type="button"
              class="m-btn m-btn--primary"
              :disabled="actingId === group.row.id || writesFrozen"
              @click="onResume(group.row)"
            >
              <Play :size="15" aria-hidden="true" />
              {{ t('mobile.workflowRuns.resume') }}
            </button>
          </div>
        </div>
      </template>

      <MEmptyState
        v-if="error"
        tone="error"
        :title="t('mobile.common.loadFail')"
        :primary-action-label="t('common.retry')"
        @primary="loadMore"
      />

      <div v-if="rows.length > 0 && !error" class="m-load-more">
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
  import { computed, onActivated, ref, watch } from 'vue'
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { formatWorkflowCurrentNodeLabel } from '@/constants/workflowDagVisual'
  import { ChevronsDown, Loader2, MoreHorizontal, Pause, Play } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import MPullRefresh from '@/layout-mobile/MPullRefresh.vue'
  import MSearchBar from '@/layout-mobile/MSearchBar.vue'
  import MEmptyState from '@/layout-mobile/MEmptyState.vue'
  import MRelativeTime from '@/layout-mobile/MRelativeTime.vue'
  import { useRegisterMobileTopSearch } from '@/layout-mobile/useMobileTopSearch'
  import { useMobileSearchToggle } from './composables/useMobileSearchToggle'
  import { isTraceIdInput, parseNumericIdInput } from '@/layout-mobile/mobileSearchUtils'
  import MSkeleton from '@/layout-mobile/MSkeleton.vue'
  import { confirmActionSheet, presentActionMenu } from '@/layout-mobile/MActionSheet'
  import { chipToCardTone } from './mobileCardTone'
  import { useWalletStack } from './composables/useWalletStack'
  import { useTenantStore } from '@/stores/tenant'
  import { usePermission } from '@/composables/usePermission'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useRouteOwnership } from '@/composables/useRouteOwnership'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { useInfiniteList } from '@/composables/useInfiniteList'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { useEnumLabel } from '@/composables/useEnumLabel'
  import { instanceApi } from '@/api/instance'
  import { queryWorkflowDefinitions } from '@/api/workflowQueries'
  import { pauseWorkflowRun, resumeWorkflowRun, terminateWorkflowRun } from '@/api/workflowRuns'
  import { fmtDuration } from '@/utils/datetime'
  import type { ConsoleWorkflowRunResponse } from '@/types/console-api'

  const { t } = useI18n({ useScope: 'global' })
  const router = useRouter()
  const currentRouteRef = computed(() => router?.currentRoute?.value)
  const routeProxy = {
    get path() {
      return currentRouteRef.value?.path ?? ''
    },
  }
  const { isOwnedRouteActive, isOwnedActive } = useRouteOwnership(routeProxy, [
    '/m/workflow-runs',
    '/m/workflows',
  ])
  const initialQuery = currentRouteRef.value?.query
  const tenant = useTenantStore()
  const { canWriteSystem } = usePermission()
  const { writesFrozen } = useWriteAvailability()
  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  const { resolveEnumLabel } = useEnumLabel({ emptyText: '—', metaEnums })

  const definitionsScope = useTenantRequestScope()
  const totalsScope = useTenantRequestScope()
  const cachedDefs = ref<Awaited<ReturnType<typeof queryWorkflowDefinitions>>>([])
  const definitionById = computed(
    () => new Map(cachedDefs.value.map((definition) => [definition.id, definition])),
  )

  async function loadDefinitions() {
    const request = definitionsScope.begin()
    if (!request.tenantId) return
    try {
      // 移动端工作流运行列表同样包含受管单作业运行，保留托管壳定义避免标题退化为裸 ID。
      const definitions = await queryWorkflowDefinitions(request.tenantId, {
        excludeSystemShell: false,
      })
      if (!definitionsScope.isCurrent(request)) return
      cachedDefs.value = definitions
    } catch {
      if (definitionsScope.isCurrent(request)) cachedDefs.value = []
    }
  }

  function workflowTitle(row: ConsoleWorkflowRunResponse) {
    const def = definitionById.value.get(row.workflowDefinitionId)
    return def?.workflowName || def?.workflowCode || `#${row.workflowDefinitionId}`
  }

  function workflowCodeOf(row: ConsoleWorkflowRunResponse) {
    return definitionById.value.get(row.workflowDefinitionId)?.workflowCode || ''
  }

  function isManagedRun(row: ConsoleWorkflowRunResponse): boolean {
    const def = definitionById.value.get(row.workflowDefinitionId)
    return def?.singleJobDefinitionId != null
  }

  function isPreInstanceManaged(row: ConsoleWorkflowRunResponse): boolean {
    return isManagedRun(row) && !row.relatedJobInstanceId
  }

  function runDuration(row: ConsoleWorkflowRunResponse) {
    if (!row.startedAt) return '—'
    if (!row.finishedAt) return t('mobile.workflowRuns.tabRunning')
    const ms = Date.parse(row.finishedAt) - Date.parse(row.startedAt)
    return Number.isFinite(ms) && ms >= 0 ? fmtDuration(ms) : '—'
  }

  function readQueryString(v: unknown): string {
    const raw = Array.isArray(v) ? v[0] : v
    return typeof raw === 'string' ? raw.trim() : ''
  }

  const initialWorkflowCode = readQueryString(initialQuery?.workflowCode)
  const initialTraceId = readQueryString(initialQuery?.traceId)
  const initialStatus = (
    readQueryString(initialQuery?.status) || readQueryString(initialQuery?.runStatus)
  ).toUpperCase()

  // 显式路由深链条件独立保留，非页签状态（如 SUCCESS / TERMINATED）不丢弃，切换页签时再清除
  const explicitWorkflowCode = ref(initialWorkflowCode)
  const explicitTraceId = ref(initialTraceId)
  const explicitRunStatus = ref(
    initialStatus && !['RUNNING', 'FAILED', 'PAUSED'].includes(initialStatus) ? initialStatus : '',
  )
  const keyword = ref(initialWorkflowCode || initialTraceId)
  const searchOpen = ref(Boolean(initialWorkflowCode || initialTraceId))
  const searchBarRef = ref<InstanceType<typeof MSearchBar> | null>(null)
  const statusFilter = ref(
    ['RUNNING', 'FAILED', 'PAUSED'].includes(initialStatus) ? initialStatus : '',
  )
  const effectiveRunStatus = computed(
    () => statusFilter.value || explicitRunStatus.value || undefined,
  )
  const actingId = ref<number | null>(null)

  function isStatusTabActive(tabValue: string): boolean {
    if (explicitRunStatus.value) return false
    return statusFilter.value === tabValue
  }

  function clearExplicitRunStatus() {
    explicitRunStatus.value = ''
    statusFilter.value = ''
    syncWorkflowUrlFilters()
    collapseAllWallets()
    void reset()
  }

  function workflowRouteSignature(q?: Record<string, unknown>): string {
    return [
      readQueryString(q?.status),
      readQueryString(q?.runStatus),
      readQueryString(q?.workflowCode),
      readQueryString(q?.traceId),
    ].join('|')
  }

  let lastWorkflowRouteSig = workflowRouteSignature(initialQuery as Record<string, unknown>)

  function syncWorkflowUrlFilters() {
    if (!isOwnedRouteActive()) return
    const cur = currentRouteRef.value
    if (!cur || typeof router.replace !== 'function') return
    const q: Record<string, unknown> = { ...cur.query }
    delete q.status
    delete q.runStatus
    delete q.workflowCode
    delete q.traceId
    if (statusFilter.value) q.status = statusFilter.value
    else if (explicitRunStatus.value) q.status = explicitRunStatus.value
    const trimmed = keyword.value.trim()
    if (explicitWorkflowCode.value) q.workflowCode = explicitWorkflowCode.value
    if (explicitTraceId.value) q.traceId = explicitTraceId.value
    if (!explicitWorkflowCode.value && !explicitTraceId.value && trimmed) {
      if (isTraceIdInput(trimmed)) q.traceId = trimmed
      else q.workflowCode = trimmed
    }
    lastWorkflowRouteSig = workflowRouteSignature(q)
    void router.replace({ path: cur.path, query: q as Record<string, string> })
  }

  function syncWorkflowFiltersFromRoute() {
    if (!isOwnedRouteActive() || tenant.tenantSwitching || tenant.tenantSwitchError) return
    const q = currentRouteRef.value?.query as Record<string, unknown> | undefined
    const nextSig = workflowRouteSignature(q)
    if (nextSig === lastWorkflowRouteSig) return
    lastWorkflowRouteSig = nextSig
    const nextCode = readQueryString(q?.workflowCode)
    const nextTrace = readQueryString(q?.traceId)
    const nextStatus = (readQueryString(q?.status) || readQueryString(q?.runStatus)).toUpperCase()
    explicitWorkflowCode.value = nextCode
    explicitTraceId.value = nextTrace
    keyword.value = nextCode || nextTrace
    explicitRunStatus.value =
      nextStatus && !['RUNNING', 'FAILED', 'PAUSED'].includes(nextStatus) ? nextStatus : ''
    statusFilter.value = ['RUNNING', 'FAILED', 'PAUSED'].includes(nextStatus) ? nextStatus : ''
    collapseAllWallets()
    void refreshStatusTotals()
    void reset()
  }

  onActivated(syncWorkflowFiltersFromRoute)
  watch(
    [
      isOwnedActive,
      () => workflowRouteSignature(currentRouteRef.value?.query as Record<string, unknown>),
    ],
    syncWorkflowFiltersFromRoute,
  )

  function onSearchChange() {
    const trimmed = keyword.value.trim()
    if (explicitWorkflowCode.value && trimmed !== explicitWorkflowCode.value) {
      explicitWorkflowCode.value = ''
    }
    if (
      explicitTraceId.value &&
      trimmed !== explicitTraceId.value &&
      trimmed !== explicitWorkflowCode.value
    ) {
      explicitTraceId.value = ''
    }
    syncWorkflowUrlFilters()
    collapseAllWallets()
    void refreshStatusTotals()
    void reset()
  }

  const topSearchActive = computed(
    () =>
      searchOpen.value ||
      Boolean(keyword.value.trim()) ||
      Boolean(explicitWorkflowCode.value) ||
      Boolean(explicitTraceId.value),
  )

  const { toggleSearch } = useMobileSearchToggle({ searchOpen, searchBarRef })
  useRegisterMobileTopSearch({
    active: topSearchActive,
    label: t('mobile.common.search'),
    toggle: toggleSearch,
  })

  const statusTotals = ref<Record<string, number>>({})

  const statusTabs = computed(() => [
    {
      value: 'RUNNING',
      labelKey: 'mobile.workflowRuns.tabRunning',
      badge: statusTotals.value.RUNNING ?? 0,
    },
    {
      value: 'FAILED',
      labelKey: 'mobile.workflowRuns.tabFailed',
      badge: statusTotals.value.FAILED ?? 0,
    },
    {
      value: 'PAUSED',
      labelKey: 'mobile.workflowRuns.tabPaused',
      badge: statusTotals.value.PAUSED ?? 0,
    },
    { value: '', labelKey: 'mobile.workflowRuns.tabAll', badge: statusTotals.value.ALL ?? 0 },
  ])

  function badgeToneFor(statusValue: string) {
    if (statusValue === 'RUNNING') return 'm-tab__badge--info'
    if (statusValue === 'FAILED') return 'm-tab__badge--danger'
    if (statusValue === 'PAUSED') return 'm-tab__badge--warning'
    return ''
  }

  /**
   * 智能解析工作流搜索词：
   * - `#123` / `123` → 运行号精准过滤
   * - 32 位十六进制 / UUID → 服务端 traceId 精确查
   * - 命中已加载工作流名称（支持中文）→ 自动映射为对应 workflowCode 查服务端
   * - 其余 → 按 workflowCode 查服务端
   */
  function resolveWorkflowSearch() {
    const hasExplicitCode = Boolean(explicitWorkflowCode.value)
    const hasExplicitTrace = Boolean(explicitTraceId.value)
    if (hasExplicitCode || hasExplicitTrace) {
      return {
        ...(hasExplicitCode ? { workflowCode: explicitWorkflowCode.value } : {}),
        ...(hasExplicitTrace ? { traceId: explicitTraceId.value } : {}),
      }
    }
    const raw = keyword.value.trim()
    if (!raw) return {}
    const runId = parseNumericIdInput(raw)
    if (runId != null) return { runId }
    if (isTraceIdInput(raw)) return { traceId: raw }
    const lower = raw.toLowerCase()
    for (const def of cachedDefs.value) {
      if (def.workflowName?.toLowerCase().includes(lower) && def.workflowCode) {
        return { workflowCode: def.workflowCode }
      }
    }
    return { workflowCode: raw }
  }

  async function refreshStatusTotals() {
    const request = totalsScope.begin()
    if (!request.tenantId) return
    const parsed = resolveWorkflowSearch()
    if (parsed.runId != null) {
      const detail = await instanceApi
        .workflowRunDetail(parsed.runId, request.tenantId)
        .catch(() => null)
      if (!totalsScope.isCurrent(request)) return
      const matched = detail ? [detail] : []
      statusTotals.value = {
        ALL: matched.length,
        RUNNING: matched.filter((r) => r.runStatus === 'RUNNING').length,
        FAILED: matched.filter((r) => r.runStatus === 'FAILED').length,
        PAUSED: matched.filter((r) => r.runStatus === 'PAUSED').length,
      }
      return
    }
    const fetchCount = async (runStatus?: string) => {
      const res = await instanceApi.workflowRuns({
        tenantId: request.tenantId,
        workflowCode: parsed.workflowCode,
        traceId: parsed.traceId,
        runStatus,
        page: 1,
        pageSize: 1,
      })
      return res.total ?? 0
    }
    try {
      const [all, running, failed, paused] = await Promise.all([
        fetchCount(undefined),
        fetchCount('RUNNING'),
        fetchCount('FAILED'),
        fetchCount('PAUSED'),
      ])
      if (!totalsScope.isCurrent(request)) return
      statusTotals.value = { ALL: all, RUNNING: running, FAILED: failed, PAUSED: paused }
    } catch {
      /* 统计失败不阻塞主列表 */
    }
  }

  const list = useInfiniteList<ConsoleWorkflowRunResponse>({
    pageSize: 15,
    fetchPage: async (page, pageSize) => {
      if (!tenant.tenantId) return { rows: [], total: 0 }
      const parsed = resolveWorkflowSearch()
      if (parsed.runId != null) {
        const detail = await instanceApi
          .workflowRunDetail(parsed.runId, tenant.tenantId)
          .catch(() => null)
        const targetStatus = effectiveRunStatus.value
        const matched =
          detail && (!targetStatus || detail.runStatus === targetStatus) ? [detail] : []
        return { rows: matched, total: matched.length }
      }
      const result = await instanceApi.workflowRuns({
        tenantId: tenant.tenantId,
        workflowCode: parsed.workflowCode,
        traceId: parsed.traceId,
        runStatus: effectiveRunStatus.value,
        page,
        pageSize,
      })
      return { rows: result.records, total: result.total }
    },
  })

  const { rows, total, hasMore, loading, error, loadMore, reset } = list

  function isQuietRunStatus(status?: string) {
    return status === 'SUCCESS' || status === 'COMPLETED'
  }

  const {
    groups: runDisplayGroups,
    isExpanded: isWalletExpanded,
    toggle: toggleWallet,
    collapseAll: collapseAllWallets,
  } = useWalletStack<ConsoleWorkflowRunResponse, number>({
    rows,
    getId: (row) => row.id ?? 0,
    isQuiet: (row) => isQuietRunStatus(row.runStatus),
  })

  function onWalletRunClick(row: ConsoleWorkflowRunResponse) {
    const id = row.id ?? 0
    if (isWalletExpanded(id)) {
      openRun(row.id)
    } else {
      toggleWallet(id)
    }
  }

  function selectStatus(val: string) {
    if (statusFilter.value === val && !explicitRunStatus.value) return
    explicitRunStatus.value = ''
    statusFilter.value = val
    syncWorkflowUrlFilters()
    collapseAllWallets()
    void reset()
  }

  async function onPullRefresh() {
    collapseAllWallets()
    await Promise.all([refreshStatusTotals(), reset()])
  }

  function clearAllWorkflowFilters() {
    keyword.value = ''
    explicitWorkflowCode.value = ''
    explicitTraceId.value = ''
    explicitRunStatus.value = ''
    statusFilter.value = ''
    syncWorkflowUrlFilters()
    collapseAllWallets()
    void Promise.all([refreshStatusTotals(), reset()])
  }

  async function openRunMoreActions(row: ConsoleWorkflowRunResponse) {
    if (!canWriteSystem.value || writesFrozen.value || actingId.value === row.id) return
    const picked = await presentActionMenu({
      title: workflowTitle(row),
      cancelText: t('common.cancel'),
      items: [{ id: 'terminate', label: t('mobile.workflowRuns.terminate'), style: 'destructive' }],
    })
    if (picked === 'terminate') await onTerminate(row)
  }

  function openRun(id?: number) {
    if (id == null) return
    void router.push(`/m/workflow/run/${id}`)
  }

  function statusChipClass(status?: string) {
    if (status === 'SUCCESS' || status === 'COMPLETED') return 'm-chip--success'
    if (status === 'FAILED' || status === 'TERMINATED' || status === 'CANCELLED') {
      return 'm-chip--danger'
    }
    if (status === 'PAUSED') return 'm-chip--warning'
    if (status === 'RUNNING') return 'm-chip--info'
    return ''
  }

  async function runAction(
    row: ConsoleWorkflowRunResponse,
    confirmMsg: string,
    title: string,
    type: 'warning' | 'error',
    fn: (id: number, tenantId: string) => Promise<unknown>,
    successKey: string,
  ) {
    if (row.id == null) return
    try {
      await confirmActionSheet(confirmMsg, title, { type })
    } catch {
      return
    }
    actingId.value = row.id
    try {
      await fn(row.id, tenant.tenantId)
      ElMessage.success(t(successKey))
      await reset()
    } catch {
      // 拦截器已提示错误
    } finally {
      actingId.value = null
    }
  }

  function onPause(row: ConsoleWorkflowRunResponse) {
    const label = workflowTitle(row)
    return runAction(
      row,
      t('mobile.workflowRuns.confirmPause', { code: label }),
      t('mobile.workflowRuns.pause'),
      'warning',
      pauseWorkflowRun,
      'mobile.workflowRuns.paused',
    )
  }

  function onResume(row: ConsoleWorkflowRunResponse) {
    const label = workflowTitle(row)
    return runAction(
      row,
      t('mobile.workflowRuns.confirmResume', { code: label }),
      t('mobile.workflowRuns.resume'),
      'warning',
      resumeWorkflowRun,
      'mobile.workflowRuns.resumed',
    )
  }

  function onTerminate(row: ConsoleWorkflowRunResponse) {
    const label = workflowTitle(row)
    return runAction(
      row,
      t('mobile.workflowRuns.confirmTerminate', { code: label }),
      t('mobile.workflowRuns.terminate'),
      'error',
      terminateWorkflowRun,
      'mobile.workflowRuns.terminated',
    )
  }

  watch(
    () => tenant.tenantId,
    () => {
      keyword.value = ''
      explicitWorkflowCode.value = ''
      explicitTraceId.value = ''
      statusTotals.value = {}
    },
    { flush: 'sync' },
  )

  useTenantReload(() => {
    collapseAllWallets()
    void loadDefinitions()
    void refreshStatusTotals()
    void reset()
  })
</script>

<style scoped>
  .m-wf-sub {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .m-wf-sub__code {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .m-wf-sub__id {
    flex-shrink: 0;
    color: var(--ios-label-tertiary);
  }

  .m-run-meta__item {
    min-width: 0;
  }

  .m-run-meta__value {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .m-run-meta__node {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding-top: 7px;
    margin-top: 2px;
    border-top: 1px solid var(--ios-separator);
    font-size: 12.5px;
    min-width: 0;
  }

  .m-run-meta__node-val {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-mono);
    font-size: 11.5px;
    font-weight: 500;
    letter-spacing: -0.01em;
    color: var(--ios-label-primary);
  }
</style>
