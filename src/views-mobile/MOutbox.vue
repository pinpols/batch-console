<template>
  <MPullRefresh :on-refresh="load">
    <div class="m-page">
      <h1 class="sr-only">{{ t('mobile.outbox.title') }}</h1>

      <transition name="m-reveal">
        <MSearchBar
          v-if="searchOpen"
          ref="searchBarRef"
          v-model="keyword"
          :placeholder="t('mobile.outbox.searchPlaceholder')"
          @search="onKeywordSearch"
        />
      </transition>

      <!-- 5 档重试状态横向筛选胶囊，与告警/审批/作业/Worker 保持一致 -->
      <div
        class="m-tabs"
        role="group"
        :aria-label="t('mobile.outbox.filterLabel')"
        @focusin="revealTabOnFocus"
      >
        <button
          v-for="option in filterOptions"
          :key="option.value"
          type="button"
          :data-filter="option.value"
          :aria-pressed="!explicitStatusSet.length && filter === option.value"
          class="m-tab"
          :class="{ 'm-tab--active': !explicitStatusSet.length && filter === option.value }"
          @click="selectFilter(option.value as OutboxFilter)"
        >
          <span class="m-tab__label">{{ option.label }}</span>
          <span
            v-if="counts[option.value] > 0"
            class="m-tab__badge"
            :class="badgeToneFor(option.value)"
          >
            {{ counts[option.value] > 99 ? '99+' : counts[option.value] }}
          </span>
        </button>
      </div>

      <!-- 显式多状态筛选指示条（如 FAILED,EXHAUSTED），避免误亮单页签并允许清除 -->
      <div v-if="explicitStatusSet.length" class="m-filter-chip">
        <span class="m-filter-chip__label">{{ explicitStatusChipLabel }}</span>
        <button type="button" class="m-filter-chip__clear" @click="clearExplicitStatusFilter">
          {{ t('mobile.common.clear') }}
        </button>
      </div>

      <MSkeleton v-if="loading && rows.length === 0" :count="3" />
      <MEmptyState
        v-else-if="loadError && rows.length === 0"
        class="m-outbox-error"
        tone="error"
        :title="t('mobile.common.loadFail')"
        :primary-action-label="t('common.retry')"
        @primary="() => load()"
      />
      <MEmptyState
        v-else-if="rows.length === 0"
        :tone="filter !== 'all' || explicitStatusSet.length || keyword.trim() ? 'search' : 'empty'"
        :title="
          t(
            filter !== 'all' || explicitStatusSet.length || keyword.trim()
              ? 'mobile.common.emptyForSearch'
              : 'mobile.outbox.empty',
          )
        "
        :primary-action-label="
          filter !== 'all' || explicitStatusSet.length || keyword.trim()
            ? t('mobile.files.clearFilter')
            : undefined
        "
        @primary="clearOutboxFilters"
      />

      <template v-for="group in outboxDisplayGroups" :key="group.key">
        <div v-if="group.type === 'wallet'" class="m-wallet-stack">
          <div
            v-for="(row, idx) in group.rows"
            :key="row.id"
            :class="[
              'm-card',
              'm-wallet-card',
              isWalletExpanded(row.id) && 'm-wallet-card--expanded',
              chipToCardTone(statusChipClass(row.retryStatus)),
            ]"
            :style="{ zIndex: isWalletExpanded(row.id) ? group.rows.length + 2 : idx + 1 }"
            @click="toggleWallet(row.id)"
          >
            <div class="m-card__row m-wallet-card__tab">
              <button
                type="button"
                class="m-card__title m-card__title-btn m-outbox-title"
                :aria-expanded="isWalletExpanded(row.id)"
                @click.stop="toggleWallet(row.id)"
              >
                {{ eventTypeLabel(row.eventType) }}
              </button>
              <div class="m-wallet-card__tab-right">
                <span v-if="!isWalletExpanded(row.id)" class="m-wallet-card__tab-meta">
                  #{{ row.id }}
                </span>
                <span :class="['m-chip', statusChipClass(row.retryStatus)]">
                  {{ resolveEnumLabel('retryScheduleStatus', row.retryStatus) }}
                </span>
              </div>
            </div>
            <div
              :class="[
                'm-wallet-card__collapse',
                isWalletExpanded(row.id) && 'm-wallet-card__collapse--open',
              ]"
              :aria-hidden="!isWalletExpanded(row.id)"
              :inert="!isWalletExpanded(row.id)"
              @click.stop
            >
              <div class="m-wallet-card__collapse-inner">
                <div class="m-wallet-card__body">
                  <div class="m-card__sub m-outbox-key">
                    #{{ row.id }}<template v-if="row.eventKey"> · {{ row.eventKey }}</template>
                  </div>
                  <div class="m-card__meta">
                    <div
                      :class="[
                        'm-outbox-retries',
                        {
                          'm-card__meta-wide m-card__meta-inline':
                            !row.nextRetryAt && !row.updatedAt && !row.createdAt,
                        },
                      ]"
                    >
                      <span class="m-card__meta-key">{{ t('mobile.outbox.retryCount') }}</span
                      >{{ ' '
                      }}<span>
                        {{ row.retryCount
                        }}<template v-if="row.retryPolicy">
                          · {{ resolveEnumLabel('retryPolicy', row.retryPolicy) }}
                        </template>
                      </span>
                    </div>
                    <div v-if="row.nextRetryAt">
                      <span class="m-card__meta-key">{{
                        t('observability.outboxColNextRetry')
                      }}</span>
                      <MRelativeTime :value="row.nextRetryAt" />
                    </div>
                    <div v-else-if="row.updatedAt || row.createdAt">
                      <span class="m-card__meta-key">{{
                        t('observability.outboxColUpdated')
                      }}</span>
                      <MRelativeTime :value="row.updatedAt || row.createdAt" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div v-else :class="['m-card', chipToCardTone(statusChipClass(group.row.retryStatus))]">
          <div class="m-card__row">
            <div class="m-card__title m-outbox-title">
              {{ eventTypeLabel(group.row.eventType) }}
            </div>
            <span :class="['m-chip', statusChipClass(group.row.retryStatus)]">
              {{ resolveEnumLabel('retryScheduleStatus', group.row.retryStatus) }}
            </span>
          </div>
          <div class="m-card__sub m-outbox-key">
            #{{ group.row.id
            }}<template v-if="group.row.eventKey"> · {{ group.row.eventKey }}</template>
          </div>
          <div class="m-card__meta">
            <div
              :class="[
                'm-outbox-retries',
                {
                  'm-card__meta-wide m-card__meta-inline':
                    !group.row.nextRetryAt && !group.row.updatedAt && !group.row.createdAt,
                },
              ]"
            >
              <span class="m-card__meta-key">{{ t('mobile.outbox.retryCount') }}</span
              >{{ ' '
              }}<span>
                {{ group.row.retryCount
                }}<template v-if="group.row.retryPolicy">
                  · {{ resolveEnumLabel('retryPolicy', group.row.retryPolicy) }}
                </template>
              </span>
            </div>
            <div v-if="group.row.nextRetryAt">
              <span class="m-card__meta-key">{{ t('observability.outboxColNextRetry') }}</span>
              <MRelativeTime :value="group.row.nextRetryAt" />
            </div>
            <div v-else-if="group.row.updatedAt || group.row.createdAt">
              <span class="m-card__meta-key">{{ t('observability.outboxColUpdated') }}</span>
              <MRelativeTime :value="group.row.updatedAt || group.row.createdAt" />
            </div>
          </div>
          <div
            v-if="group.row.retryStatus === 'FAILED' || group.row.retryStatus === 'EXHAUSTED'"
            class="m-card__actions"
          >
            <AiTroubleshootButton
              variant="mobile-btn"
              :label="eventTypeLabel(group.row.eventType)"
              :prompt="
                t('aiPanel.promptOutboxError', {
                  id: group.row.id,
                  type: eventTypeLabel(group.row.eventType),
                })
              "
            />
            <button
              v-if="canMutateConfig"
              type="button"
              class="m-btn m-btn--plain-primary m-outbox-republish"
              data-track="outbox.republish"
              :disabled="
                writesFrozen || busyId !== null || !positiveLongId(group.row.outboxEventId)
              "
              @click="doRepublish(group.row)"
            >
              <Send :size="15" aria-hidden="true" />
              {{ t('mobile.outbox.republish') }}
            </button>
          </div>
        </div>
      </template>

      <div v-if="rows.length > 0" class="m-load-more">
        <div v-if="loadMoreError" class="m-load-error" role="alert">
          <span>{{ t('mobile.common.loadFail') }}</span>
          <button class="m-btn" type="button" @click="loadMore">{{ t('common.retry') }}</button>
        </div>
        <button
          v-else-if="hasMore"
          type="button"
          class="m-btn m-load-more__icon-btn"
          :disabled="loadingMore"
          :aria-label="loadingMore ? t('mobile.common.loadingMore') : t('mobile.common.loadMore')"
          :title="loadingMore ? t('mobile.common.loadingMore') : t('mobile.common.loadMore')"
          @click="loadMore"
        >
          <Loader2 v-if="loadingMore" :size="18" class="m-spin" aria-hidden="true" />
          <ChevronsDown v-else :size="18" aria-hidden="true" />
        </button>
        <span v-else class="m-infinite__text">{{ t('mobile.common.noMore') }}</span>
      </div>
    </div>
  </MPullRefresh>
</template>

<script setup lang="ts">
  import { computed, onActivated, onBeforeUnmount, onDeactivated, ref, watch } from 'vue'
  import { useRouter } from 'vue-router'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useRouteOwnership } from '@/composables/useRouteOwnership'
  import { chipToCardTone } from './mobileCardTone'
  import { useWalletStack } from './composables/useWalletStack'
  import { useI18n } from 'vue-i18n'
  import { ChevronsDown, Loader2, Send } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import { useTenantStore } from '@/stores/tenant'
  import { useAutoRefresh } from '@/composables/useAutoRefresh'
  import { REFRESH_INTERVAL_COLD_MS } from '@/layout-mobile/composables/refreshIntervals'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import MPullRefresh from '@/layout-mobile/MPullRefresh.vue'
  import MSearchBar from '@/layout-mobile/MSearchBar.vue'
  import MEmptyState from '@/layout-mobile/MEmptyState.vue'
  import MRelativeTime from '@/layout-mobile/MRelativeTime.vue'
  import { useRegisterMobileTopSearch } from '@/layout-mobile/useMobileTopSearch'
  import { useMobileSearchToggle } from './composables/useMobileSearchToggle'
  import AiTroubleshootButton from '@/components/ai/AiTroubleshootButton.vue'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import MSkeleton from '@/layout-mobile/MSkeleton.vue'
  import { confirmActionSheet } from '@/layout-mobile/MActionSheet'
  import { queryOutboxRetriesPage, type OutboxRetryFilters } from '@/api/observabilityQueries'
  import { republishOutbox } from '@/api/ops'
  import type { ConsoleOutboxRetryLogResponse } from '@/types/console-api'
  import { usePermission } from '@/composables/usePermission'
  import { positiveLongId } from '@/utils/positiveLongId'

  const { t, te } = useI18n({ useScope: 'global' })
  const router = useRouter()
  const currentRouteRef = computed(() => router?.currentRoute?.value)
  const routeProxy = {
    get path() {
      return currentRouteRef.value?.path ?? ''
    },
  }
  const { isOwnedRouteActive, isOwnedActive } = useRouteOwnership(routeProxy, '/m/outbox')
  const tenant = useTenantStore()
  const { canMutateConfig } = usePermission()
  const { writesFrozen } = useWriteAvailability()
  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  import { useEnumLabel } from '@/composables/useEnumLabel'
  const { resolveEnumLabel } = useEnumLabel({ emptyText: '—', metaEnums })

  const PAGE_SIZE = 15
  const loading = ref(false)
  const loadingMore = ref(false)
  const loadError = ref(false)
  const loadMoreError = ref(false)
  const rows = ref<ConsoleOutboxRetryLogResponse[]>([])
  const total = ref(0)
  const page = ref(1)
  const hasMore = ref(false)
  const busyId = ref<number | null>(null)
  const initialKeyword = readQueryText(currentRouteRef.value?.query?.keyword)
  const keyword = ref(initialKeyword)
  const searchOpen = ref(Boolean(initialKeyword))
  const searchBarRef = ref<InstanceType<typeof MSearchBar> | null>(null)
  const topSearchActive = computed(() => searchOpen.value || Boolean(keyword.value.trim()))
  const { toggleSearch } = useMobileSearchToggle({ searchOpen, searchBarRef, keyword })
  useRegisterMobileTopSearch({
    active: topSearchActive,
    label: t('mobile.common.search'),
    toggle: toggleSearch,
  })
  let requestSequence = 0
  let tenantRevision = 0
  let keywordTimer: ReturnType<typeof setTimeout> | null = null
  let suppressKeywordWatch = false
  const statusCounts = ref<Record<OutboxFilter, number>>({
    failed: 0,
    giveup: 0,
    pending: 0,
    published: 0,
    all: 0,
  })

  function cancelKeywordTimer() {
    if (keywordTimer) {
      clearTimeout(keywordTimer)
      keywordTimer = null
    }
  }

  function setKeywordSilently(next: string) {
    suppressKeywordWatch = true
    keyword.value = next
    suppressKeywordWatch = false
  }

  onDeactivated(cancelKeywordTimer)
  onBeforeUnmount(cancelKeywordTimer)

  watch(
    () => tenant.tenantId,
    () => {
      cancelKeywordTimer()
      tenantRevision += 1
      requestSequence += 1
      setKeywordSilently('')
      explicitStatusSet.value = []
      rows.value = []
      total.value = 0
      page.value = 1
      hasMore.value = false
      statusCounts.value = { failed: 0, giveup: 0, pending: 0, published: 0, all: 0 }
      loading.value = false
      loadingMore.value = false
      loadError.value = false
      loadMoreError.value = false
    },
    { flush: 'sync' },
  )
  type OutboxFilter = 'all' | 'failed' | 'giveup' | 'pending' | 'published'

  function readQueryText(raw: unknown): string {
    const first = Array.isArray(raw) ? raw[0] : raw
    return typeof first === 'string' ? first.trim() : ''
  }

  function normalizeRetryStatus(raw: string): string {
    const upper = raw.trim().toUpperCase()
    if (upper === 'GIVE_UP') return 'EXHAUSTED'
    if (upper === 'PENDING' || upper === 'NEW') return 'WAITING'
    if (upper === 'PUBLISHED') return 'SUCCESS'
    return upper
  }

  function statusToFilter(status: string): OutboxFilter | null {
    if (status === 'ALL') return 'all'
    if (status === 'FAILED') return 'failed'
    if (status === 'EXHAUSTED') return 'giveup'
    if (status === 'WAITING') return 'pending'
    if (status === 'SUCCESS') return 'published'
    return null
  }

  function filterToQueryStatus(next: OutboxFilter): string {
    if (next === 'failed') return 'FAILED'
    if (next === 'giveup') return 'EXHAUSTED'
    if (next === 'pending') return 'WAITING'
    if (next === 'published') return 'SUCCESS'
    return 'ALL'
  }

  function parseRouteStatus(q?: Record<string, unknown>): {
    explicit: string[]
    tab: OutboxFilter
  } {
    const rawStatus = readQueryText(q?.statuses) || readQueryText(q?.status)
    const tokens = rawStatus
      ? Array.from(new Set(rawStatus.split(',').map(normalizeRetryStatus).filter(Boolean)))
      : []
    if (tokens.length > 1) return { explicit: tokens, tab: 'all' }
    if (tokens.length === 1) {
      const mapped = statusToFilter(tokens[0])
      if (mapped) return { explicit: [], tab: mapped }
      return { explicit: [tokens[0]], tab: 'all' }
    }
    return { explicit: [], tab: 'failed' }
  }

  const initialParsed = parseRouteStatus(currentRouteRef.value?.query as Record<string, unknown>)
  const explicitStatusSet = ref<string[]>(initialParsed.explicit)
  const filter = ref<OutboxFilter>(initialParsed.tab)

  const explicitStatusChipLabel = computed(() =>
    explicitStatusSet.value.map((s) => resolveEnumLabel('outboxPublishStatus', s)).join(' / '),
  )

  function outboxRouteSignature(q?: Record<string, unknown>): string {
    return [readQueryText(q?.status), readQueryText(q?.statuses), readQueryText(q?.keyword)].join(
      '|',
    )
  }

  let lastOutboxRouteSig = outboxRouteSignature(
    currentRouteRef.value?.query as Record<string, unknown>,
  )

  function syncOutboxUrlStatus() {
    if (!isOwnedRouteActive()) return
    const cur = currentRouteRef.value
    if (!cur || typeof router.replace !== 'function') return
    const q: Record<string, unknown> = { ...cur.query }
    delete q.status
    delete q.statuses
    delete q.keyword
    if (explicitStatusSet.value.length > 0) {
      q.status = explicitStatusSet.value.join(',')
    } else {
      q.status = filterToQueryStatus(filter.value)
    }
    const kw = keyword.value.trim()
    if (kw) q.keyword = kw
    lastOutboxRouteSig = outboxRouteSignature(q)
    void router.replace({ path: cur.path, query: q as Record<string, string> })
  }

  function syncOutboxFiltersFromRoute() {
    if (!isOwnedRouteActive() || tenant.tenantSwitching || tenant.tenantSwitchError) return
    const q = currentRouteRef.value?.query as Record<string, unknown> | undefined
    const nextSig = outboxRouteSignature(q)
    if (nextSig === lastOutboxRouteSig) return
    lastOutboxRouteSig = nextSig
    cancelKeywordTimer()
    const parsed = parseRouteStatus(q)
    explicitStatusSet.value = parsed.explicit
    filter.value = parsed.tab
    setKeywordSilently(readQueryText(q?.keyword))
    void load(true)
  }

  onActivated(syncOutboxFiltersFromRoute)
  watch(
    [
      isOwnedActive,
      () => outboxRouteSignature(currentRouteRef.value?.query as Record<string, unknown>),
    ],
    syncOutboxFiltersFromRoute,
  )

  function selectFilter(next: OutboxFilter) {
    cancelKeywordTimer()
    explicitStatusSet.value = []
    filter.value = next
    syncOutboxUrlStatus()
    void load(true)
  }

  function clearExplicitStatusFilter() {
    cancelKeywordTimer()
    explicitStatusSet.value = []
    filter.value = 'all'
    syncOutboxUrlStatus()
    void load(true)
  }

  function onKeywordSearch() {
    cancelKeywordTimer()
    syncOutboxUrlStatus()
    void load(true)
  }

  watch(
    keyword,
    (next, prev) => {
      if (suppressKeywordWatch || next === prev) return
      cancelKeywordTimer()
      keywordTimer = setTimeout(() => {
        if (!isOwnedRouteActive()) return
        syncOutboxUrlStatus()
        void load(true)
      }, 250)
    },
    { flush: 'sync' },
  )

  const filterOptions = computed(() => [
    { value: 'failed', label: t('mobile.outbox.filterFailed') },
    { value: 'giveup', label: t('mobile.outbox.filterGiveUp') },
    { value: 'pending', label: t('mobile.outbox.filterPending') },
    { value: 'published', label: t('mobile.outbox.filterPublished') },
    { value: 'all', label: t('mobile.outbox.filterAll') },
  ])

  const counts = computed<Record<string, number>>(() => statusCounts.value)

  function badgeToneFor(key: string) {
    if (key === 'failed' || key === 'giveup') return 'm-tab__badge--danger'
    if (key === 'pending') return 'm-tab__badge--warning'
    if (key === 'published') return 'm-tab__badge--success'
    return ''
  }

  function clearOutboxFilters() {
    cancelKeywordTimer()
    setKeywordSilently('')
    explicitStatusSet.value = []
    filter.value = 'all'
    syncOutboxUrlStatus()
    void load(true)
  }

  function buildRetryServerFilters(): OutboxRetryFilters {
    const kw = keyword.value.trim()
    const base: OutboxRetryFilters = kw ? { keyword: kw } : {}
    if (explicitStatusSet.value.length > 1) {
      return { ...base, retryStatuses: explicitStatusSet.value.join(',') }
    }
    if (explicitStatusSet.value.length === 1) {
      return { ...base, retryStatus: explicitStatusSet.value[0] }
    }
    if (filter.value === 'failed') return { ...base, retryStatus: 'FAILED' }
    if (filter.value === 'giveup') return { ...base, retryStatus: 'EXHAUSTED' }
    if (filter.value === 'pending') return { ...base, retryStatus: 'WAITING' }
    if (filter.value === 'published') return { ...base, retryStatus: 'SUCCESS' }
    return base
  }

  const {
    groups: outboxDisplayGroups,
    isExpanded: isWalletExpanded,
    toggle: toggleWallet,
    collapseAll: collapseAllWallets,
  } = useWalletStack<ConsoleOutboxRetryLogResponse, number>({
    rows,
    getId: (row) => row.id,
    isQuiet: (row) => row.retryStatus === 'SUCCESS',
  })

  watch(filter, () => collapseAllWallets())

  function eventTypeLabel(eventType?: string | null) {
    if (!eventType) return '—'
    const key = `mobile.outbox.eventTypes.${eventType}`
    if (te(key)) return t(key)
    return eventType
  }

  function statusChipClass(s?: string) {
    if (s === 'FAILED' || s === 'EXHAUSTED') return 'm-chip--danger'
    if (s === 'SUCCESS') return 'm-chip--success'
    if (s === 'WAITING') return 'm-chip--warning'
    return 'm-chip--info'
  }

  async function refreshCounts(sequence: number, tenantId: string, kw: string) {
    const base: OutboxRetryFilters = kw ? { keyword: kw } : {}
    try {
      const [failed, giveup, pending, published, all] = await Promise.all([
        queryOutboxRetriesPage(tenantId, 1, 1, { ...base, retryStatus: 'FAILED' }),
        queryOutboxRetriesPage(tenantId, 1, 1, { ...base, retryStatus: 'EXHAUSTED' }),
        queryOutboxRetriesPage(tenantId, 1, 1, { ...base, retryStatus: 'WAITING' }),
        queryOutboxRetriesPage(tenantId, 1, 1, { ...base, retryStatus: 'SUCCESS' }),
        queryOutboxRetriesPage(tenantId, 1, 1, base),
      ])
      if (sequence !== requestSequence || tenant.tenantId !== tenantId) return
      statusCounts.value = {
        failed: failed?.total ?? 0,
        giveup: giveup?.total ?? 0,
        pending: pending?.total ?? 0,
        published: published?.total ?? 0,
        all: all?.total ?? 0,
      }
    } catch {
      /* 计数查询失败不阻断列表展示 */
    }
  }

  async function load(preserveView = false) {
    const tenantId = tenant.tenantId
    if (!tenantId) return
    const sequence = ++requestSequence
    loading.value = true
    loadingMore.value = false
    loadError.value = false
    loadMoreError.value = false
    collapseAllWallets()
    if (!preserveView) {
      rows.value = []
      total.value = 0
      hasMore.value = false
    }
    page.value = 1
    try {
      const filters = buildRetryServerFilters()
      const result = await queryOutboxRetriesPage(tenantId, 1, PAGE_SIZE, filters)
      if (sequence !== requestSequence || tenant.tenantId !== tenantId) return
      const items = result?.items ?? []
      rows.value = items
      total.value = result?.total ?? items.length
      hasMore.value = items.length < total.value
      void refreshCounts(sequence, tenantId, keyword.value.trim())
    } catch {
      if (sequence === requestSequence && tenant.tenantId === tenantId) {
        rows.value = []
        total.value = 0
        hasMore.value = false
        loadError.value = true
        ElMessage.error(t('mobile.common.loadFail'))
      }
    } finally {
      if (sequence === requestSequence) loading.value = false
    }
  }

  async function loadMore() {
    const tenantId = tenant.tenantId
    if (!tenantId || loading.value || loadingMore.value || !hasMore.value) return
    const sequence = requestSequence
    const nextPage = page.value + 1
    loadingMore.value = true
    loadMoreError.value = false
    try {
      const result = await queryOutboxRetriesPage(
        tenantId,
        nextPage,
        PAGE_SIZE,
        buildRetryServerFilters(),
      )
      if (sequence !== requestSequence || tenant.tenantId !== tenantId) return
      const known = new Set(rows.value.map((r) => r.id))
      const fresh = (result?.items ?? []).filter((r) => !known.has(r.id))
      rows.value.push(...fresh)
      page.value = nextPage
      total.value = result?.total ?? rows.value.length
      hasMore.value = fresh.length > 0 && rows.value.length < total.value
    } catch {
      if (sequence === requestSequence && tenant.tenantId === tenantId) {
        loadMoreError.value = true
      }
    } finally {
      if (sequence === requestSequence) loadingMore.value = false
    }
  }

  async function doRepublish(row: ConsoleOutboxRetryLogResponse) {
    const tenantId = tenant.tenantId
    const revision = tenantRevision
    if (
      !tenantId ||
      row.tenantId !== tenantId ||
      !canMutateConfig.value ||
      busyId.value !== null ||
      !positiveLongId(row.outboxEventId)
    )
      return
    try {
      await confirmActionSheet(
        `${t('mobile.outbox.republish')} #${row.id}?`,
        t('mobile.outbox.republish'),
        {
          type: 'warning',
          confirmButtonText: t('common.confirm'),
          cancelButtonText: t('common.cancel'),
        },
      )
    } catch {
      return
    }
    if (revision !== tenantRevision) return
    busyId.value = row.id
    try {
      const result = await republishOutbox(tenantId, [row.outboxEventId])
      if (revision !== tenantRevision) return
      if (result.resetCount === 1) ElMessage.success(t('mobile.outbox.republishDoneToast'))
      else ElMessage.warning(t('mobile.outbox.republishNotReset'))
      await load()
    } finally {
      busyId.value = null
    }
  }
  useTenantReload(load)
  useAutoRefresh(load, REFRESH_INTERVAL_COLD_MS)

  /** 键盘聚焦到横向筛选末项时预留焦点环空间，避免焦点环被 .m-tabs 裁切。 */
  function revealTabOnFocus(event: FocusEvent) {
    const target = event.target as HTMLElement | null
    const wrap = target?.closest<HTMLElement>('.m-tabs')
    if (!target || !wrap) return
    requestAnimationFrame(() => {
      if (!target.matches(':focus-visible')) return
      const ringGutter = 6
      const wrapRect = wrap.getBoundingClientRect()
      const tabRect = target.getBoundingClientRect()
      if (tabRect.right > wrapRect.right - ringGutter) {
        wrap.scrollLeft += tabRect.right - (wrapRect.right - ringGutter)
      } else if (tabRect.left < wrapRect.left + ringGutter) {
        wrap.scrollLeft -= wrapRect.left + ringGutter - tabRect.left
      }
    })
  }
</script>

<style scoped>
  .m-outbox-title,
  .m-outbox-key {
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .m-outbox-key {
    font-family: var(--font-mono);
  }

  .m-outbox-error {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding-block: 32px;
  }
</style>
