<template>
  <MPullRefresh :on-refresh="load">
    <div class="m-page">
      <h1 class="sr-only">{{ t('mobile.workers.title') }}</h1>

      <transition name="m-reveal">
        <MSearchBar
          v-if="searchOpen"
          ref="searchBarRef"
          v-model="keyword"
          :placeholder="t('mobile.workers.searchPlaceholder')"
        />
      </transition>

      <!-- 跟告警 4-tab 同一套 .m-tabs 样式;各档 count 着色:online 绿、drain 橙、offline 红 -->
      <div class="m-tabs" role="group" :aria-label="t('mobile.workers.title')">
        <button
          v-for="opt in filterOptions"
          :key="opt.value"
          type="button"
          :aria-pressed="filter === opt.value"
          class="m-tab"
          :class="{ 'm-tab--active': filter === opt.value }"
          @click="filter = opt.value as WorkerFilter"
        >
          <span class="m-tab__label">{{ opt.label }}</span>
          <span
            v-if="tabCounts[opt.value] > 0"
            class="m-tab__badge"
            :class="badgeToneFor(opt.value)"
          >
            {{ tabCounts[opt.value] > 99 ? '99+' : tabCounts[opt.value] }}
          </span>
        </button>
      </div>

      <div v-if="sharedFallbackTenants.length > 0" class="m-workers-shared-notice" role="status">
        {{
          t('workerManagement.sharedFallbackNotice', {
            tenants: sharedFallbackTenants.join(', '),
          })
        }}
      </div>

      <MSkeleton v-if="loading && filtered.length === 0" :count="3" />
      <MEmptyState
        v-else-if="!loadError && filtered.length === 0"
        :tone="keyword.trim() || filter !== 'all' ? 'search' : 'empty'"
        :title="
          t(
            keyword.trim() || filter !== 'all'
              ? 'mobile.common.emptyForSearch'
              : 'mobile.workers.empty',
          )
        "
        :primary-action-label="
          keyword.trim() || filter !== 'all' ? t('mobile.files.clearFilter') : undefined
        "
        @primary="clearWorkerFilters"
      />

      <MEmptyState
        v-if="loadError && rows.length === 0"
        class="m-load-error"
        tone="error"
        :title="t('mobile.common.loadFail')"
        :primary-action-label="t('common.retry')"
        @primary="load"
      />
      <div v-else-if="loadError" class="m-load-error" role="alert">
        <span>{{ t('mobile.workers.stale') }}</span>
        <button class="m-btn" type="button" @click="load">{{ t('common.retry') }}</button>
      </div>

      <template v-for="group in workerDisplayGroups" :key="group.key">
        <div v-if="group.type === 'wallet'" class="m-wallet-stack">
          <div
            v-for="(row, idx) in group.rows"
            :key="row.workerCode"
            :class="[
              'm-card',
              'm-wallet-card',
              isWalletExpanded(row.workerCode) && 'm-wallet-card--expanded',
              chipToCardTone(statusChipClass(row.status)),
            ]"
            :style="{ zIndex: isWalletExpanded(row.workerCode) ? group.rows.length + 2 : idx + 1 }"
            @click="toggleWallet(row.workerCode)"
          >
            <div class="m-card__row m-wallet-card__tab">
              <div class="m-card__title">
                <button
                  type="button"
                  class="m-copy-text"
                  :aria-label="`${t('common.copy')} ${t('mobile.workers.title')} ${row.workerCode}`"
                  @click.stop="copy(row.workerCode, 'workerCode')"
                >
                  {{ row.workerCode }}
                </button>
              </div>
              <div class="m-wallet-card__tab-right">
                <button
                  type="button"
                  class="m-wallet-card__tab-meta m-card__title-btn"
                  :aria-expanded="isWalletExpanded(row.workerCode)"
                  :aria-label="row.workerCode"
                  @click.stop="toggleWallet(row.workerCode)"
                >
                  <span v-if="!isWalletExpanded(row.workerCode) && row.workerGroup">
                    {{ row.workerGroup }}
                  </span>
                  <span :class="['m-chip', statusChipClass(row.status)]">
                    {{ resolveEnumLabel('workerStatus', row.status) }}
                  </span>
                </button>
              </div>
            </div>
            <div
              :class="[
                'm-wallet-card__collapse',
                isWalletExpanded(row.workerCode) && 'm-wallet-card__collapse--open',
              ]"
              :aria-hidden="!isWalletExpanded(row.workerCode)"
              :inert="!isWalletExpanded(row.workerCode)"
              @click.stop
            >
              <div class="m-wallet-card__collapse-inner">
                <div class="m-wallet-card__body">
                  <div class="m-card__meta m-workers-meta">
                    <div>
                      <span class="m-card__meta-key">{{ t('mobile.workers.group') }}</span>
                      <span>{{ row.workerGroup || '—' }}</span>
                    </div>
                    <div>
                      <span class="m-card__meta-key">{{ t('mobile.workers.load') }}</span>
                      <span>{{ row.currentLoad ?? '—' }}</span>
                    </div>
                    <div class="m-card__meta-wide m-card__meta-inline">
                      <span class="m-card__meta-key">{{ t('mobile.workers.heartbeat') }}</span>
                      <MRelativeTime :value="row.heartbeatAt" />
                    </div>
                    <div
                      v-if="parseCapabilityTags(row.capabilityTags).length"
                      class="m-card__meta-wide m-card__meta-inline"
                    >
                      <span class="m-card__meta-key">{{ t('mobile.workers.capability') }}</span>
                      <div class="m-tag-list">
                        <span
                          v-for="tag in parseCapabilityTags(row.capabilityTags)"
                          :key="tag"
                          class="m-tag-pill"
                        >
                          {{ tag }}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div
                    class="m-card__actions"
                    :title="
                      row.sharedFallback && !canMutateWorker(row)
                        ? t('workerManagement.sharedFallbackReadOnlyHint')
                        : undefined
                    "
                  >
                    <button
                      v-if="canWorkerAction(row.status, 'offline')"
                      class="m-btn m-btn--plain-danger"
                      data-track="workers.forceOffline"
                      :disabled="
                        !canMutateWorker(row) || loadError || loading || busyCode === row.workerCode
                      "
                      @click="doForceOffline(row)"
                    >
                      <Power :size="16" aria-hidden="true" />
                      {{ t('mobile.workers.forceOffline') }}
                    </button>
                    <button
                      v-if="canWorkerAction(row.status, 'drain')"
                      class="m-btn m-btn--plain-warning"
                      data-track="workers.drain"
                      :disabled="
                        !canMutateWorker(row) || loadError || loading || busyCode === row.workerCode
                      "
                      @click="doDrain(row)"
                    >
                      <CirclePause :size="16" aria-hidden="true" />
                      {{ t('mobile.workers.drainAction') }}
                    </button>
                    <button
                      v-if="canWorkerAction(row.status, 'takeover')"
                      class="m-btn m-btn--plain-warning"
                      data-track="workers.takeover"
                      :disabled="
                        !canMutateWorker(row) || loadError || loading || busyCode === row.workerCode
                      "
                      @click="doTakeover(row)"
                    >
                      <ArrowRightLeft :size="16" aria-hidden="true" />
                      {{ t('mobile.workers.takeover') }}
                    </button>
                    <button
                      v-if="canWorkerAction(row.status, 'warmup')"
                      class="m-btn m-btn--plain-success"
                      data-track="workers.warmup"
                      :disabled="
                        !canMutateWorker(row) || loadError || loading || busyCode === row.workerCode
                      "
                      @click="doWarmup(row)"
                    >
                      <Flame :size="16" aria-hidden="true" />
                      {{ t('mobile.workers.warmup') }}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div v-else :class="['m-card', chipToCardTone(statusChipClass(group.row.status))]">
          <div class="m-card__row">
            <div class="m-card__title">
              <button
                type="button"
                class="m-copy-text"
                :aria-label="`${t('common.copy')} ${t('mobile.workers.title')} ${group.row.workerCode}`"
                @click.stop="copy(group.row.workerCode, 'workerCode')"
              >
                {{ group.row.workerCode }}
              </button>
            </div>
            <div class="m-workers-chips">
              <span v-if="group.row.sharedFallback" class="m-chip">
                {{ t('workerManagement.sharedFallbackBadge', { tenant: group.row.tenantId }) }}
              </span>
              <span :class="['m-chip', statusChipClass(group.row.status)]">
                {{ resolveEnumLabel('workerStatus', group.row.status) }}
              </span>
            </div>
          </div>
          <div class="m-card__meta m-workers-meta">
            <div>
              <span class="m-card__meta-key">{{ t('mobile.workers.group') }}</span>
              <span>{{ group.row.workerGroup || '—' }}</span>
            </div>
            <div>
              <span class="m-card__meta-key">{{ t('mobile.workers.load') }}</span>
              <span>{{ group.row.currentLoad ?? '—' }}</span>
            </div>
            <div class="m-card__meta-wide m-card__meta-inline">
              <span class="m-card__meta-key">{{ t('mobile.workers.heartbeat') }}</span>
              <MRelativeTime :value="group.row.heartbeatAt" />
            </div>
            <div
              v-if="parseCapabilityTags(group.row.capabilityTags).length"
              class="m-card__meta-wide m-card__meta-inline"
            >
              <span class="m-card__meta-key">{{ t('mobile.workers.capability') }}</span>
              <div class="m-tag-list">
                <span
                  v-for="tag in parseCapabilityTags(group.row.capabilityTags)"
                  :key="tag"
                  class="m-tag-pill"
                >
                  {{ tag }}
                </span>
              </div>
            </div>
          </div>
          <div
            class="m-card__actions"
            :title="
              group.row.sharedFallback && !canMutateWorker(group.row)
                ? t('workerManagement.sharedFallbackReadOnlyHint')
                : undefined
            "
          >
            <button
              v-if="canWorkerAction(group.row.status, 'offline')"
              class="m-btn m-btn--plain-danger"
              data-track="workers.forceOffline"
              :disabled="
                !canMutateWorker(group.row) ||
                loadError ||
                loading ||
                busyCode === group.row.workerCode
              "
              @click="doForceOffline(group.row)"
            >
              <Power :size="16" aria-hidden="true" />
              {{ t('mobile.workers.forceOffline') }}
            </button>
            <button
              v-if="canWorkerAction(group.row.status, 'drain')"
              class="m-btn m-btn--plain-warning"
              data-track="workers.drain"
              :disabled="
                !canMutateWorker(group.row) ||
                loadError ||
                loading ||
                busyCode === group.row.workerCode
              "
              @click="doDrain(group.row)"
            >
              <CirclePause :size="16" aria-hidden="true" />
              {{ t('mobile.workers.drainAction') }}
            </button>
            <button
              v-if="canWorkerAction(group.row.status, 'takeover')"
              class="m-btn m-btn--plain-warning"
              data-track="workers.takeover"
              :disabled="
                !canMutateWorker(group.row) ||
                loadError ||
                loading ||
                busyCode === group.row.workerCode
              "
              @click="doTakeover(group.row)"
            >
              <ArrowRightLeft :size="16" aria-hidden="true" />
              {{ t('mobile.workers.takeover') }}
            </button>
            <button
              v-if="canWorkerAction(group.row.status, 'warmup')"
              class="m-btn m-btn--plain-success"
              data-track="workers.warmup"
              :disabled="
                !canMutateWorker(group.row) ||
                loadError ||
                loading ||
                busyCode === group.row.workerCode
              "
              @click="doWarmup(group.row)"
            >
              <Flame :size="16" aria-hidden="true" />
              {{ t('mobile.workers.warmup') }}
            </button>
          </div>
        </div>
      </template>
    </div>
  </MPullRefresh>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { usePermission } from '@/composables/usePermission'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { useRoute } from 'vue-router'
  import { chipToCardTone } from './mobileCardTone'
  import { useWalletStack } from './composables/useWalletStack'
  import { useI18n } from 'vue-i18n'
  import { ArrowRightLeft, CirclePause, Flame, Power } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import { confirmActionSheet } from '@/layout-mobile/MActionSheet'
  import { useTenantStore } from '@/stores/tenant'
  import { useAuthStore } from '@/stores/auth'
  import { useAutoRefresh } from '@/composables/useAutoRefresh'
  import { REFRESH_INTERVAL_COLD_MS } from '@/layout-mobile/composables/refreshIntervals'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { useCopy } from '@/composables/useCopy'
  import MPullRefresh from '@/layout-mobile/MPullRefresh.vue'
  import MSkeleton from '@/layout-mobile/MSkeleton.vue'
  import MEmptyState from '@/layout-mobile/MEmptyState.vue'
  import MRelativeTime from '@/layout-mobile/MRelativeTime.vue'
  import MSearchBar from '@/layout-mobile/MSearchBar.vue'
  import { useRegisterMobileTopSearch } from '@/layout-mobile/useMobileTopSearch'
  import { useMobileSearchToggle } from './composables/useMobileSearchToggle'
  import {
    queryWorkers,
    drainWorker,
    forceWorkerOffline,
    takeoverWorker,
    warmupWorker,
  } from '@/api/workers'
  import type { ConsoleWorkerRegistryResponse } from '@/types/console-api'
  import { canWorkerAction, type WorkerAction } from '@/views/worker/workerActions'
  import { parseCapabilityTags } from '@/utils/capabilityTags'

  const route = useRoute()
  const { t, te } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()
  const auth = useAuthStore()
  const { canMutateConfig, canWriteSystem } = usePermission()
  const { writesFrozen, ensureWriteAvailable } = useWriteAvailability()
  const listScope = useTenantRequestScope()
  const actionScope = useTenantRequestScope()
  const { copy } = useCopy()
  type WorkerFilter = 'all' | 'online' | 'draining' | 'offline'
  const allowedFilters: WorkerFilter[] = ['all', 'online', 'draining', 'offline']
  const initialFilter = allowedFilters.includes(route.query.filter as WorkerFilter)
    ? (route.query.filter as WorkerFilter)
    : 'all'
  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  import { useEnumLabel } from '@/composables/useEnumLabel'
  const { resolveEnumLabel } = useEnumLabel({ emptyText: '—', metaEnums })

  const loading = ref(false)
  const loadError = ref(false)
  const rows = ref<ConsoleWorkerRegistryResponse[]>([])
  const busyCode = ref<string | null>(null)
  const filter = ref<WorkerFilter>(initialFilter)
  function clearWorkerFilters() {
    keyword.value = ''
    filter.value = 'all'
  }
  watch(
    () => tenant.tenantId,
    (tenantId) => {
      rows.value = []
      loadError.value = false
      busyCode.value = null
      if (!tenantId) loading.value = false
    },
    { flush: 'sync' },
  )

  const filterOptions = computed(() => [
    { value: 'online', label: t('mobile.workers.filterOnline') },
    { value: 'draining', label: t('mobile.workers.filterDraining') },
    { value: 'offline', label: t('mobile.workers.filterOffline') },
    { value: 'all', label: t('mobile.workers.filterAll') },
  ])

  const onlineCount = computed(() => rows.value.filter((r) => r.status === 'ONLINE').length)
  const drainCount = computed(() => rows.value.filter((r) => r.status === 'DRAINING').length)
  const offlineCount = computed(() => rows.value.filter((r) => r.status === 'OFFLINE').length)

  const keyword = ref('')
  const searchOpen = ref(false)
  const searchBarRef = ref<{ focus: () => void } | null>(null)
  const { toggleSearch } = useMobileSearchToggle({
    searchOpen,
    searchBarRef,
    keyword,
  })
  useRegisterMobileTopSearch({
    active: searchOpen,
    label: t('mobile.common.search'),
    toggle: toggleSearch,
  })

  // tabs(状态)+ keyword(workerCode/workerGroup/capabilityTags 模糊)
  const filtered = computed(() => {
    let list = rows.value
    if (filter.value === 'online') list = list.filter((r) => r.status === 'ONLINE')
    else if (filter.value === 'draining') list = list.filter((r) => r.status === 'DRAINING')
    else if (filter.value === 'offline') list = list.filter((r) => r.status === 'OFFLINE')
    const trimmedKeyword = keyword.value.trim()
    const kw = trimmedKeyword.toLowerCase()
    if (kw) {
      const matchesKeyword = (value: string | null | undefined) =>
        value?.toLowerCase().includes(kw) ?? false
      list = list.filter(
        (r) =>
          matchesKeyword(r.workerCode) ||
          matchesKeyword(r.workerGroup) ||
          matchesKeyword(r.capabilityTags),
      )
    }
    return list
  })

  const {
    groups: workerDisplayGroups,
    isExpanded: isWalletExpanded,
    toggle: toggleWallet,
    collapseAll: collapseAllWallets,
  } = useWalletStack<ConsoleWorkerRegistryResponse, string>({
    rows: filtered,
    getId: (row) => row.workerCode,
    isQuiet: (row) => row.status === 'ONLINE',
  })

  watch(filter, () => collapseAllWallets())

  // tab 徽章 count
  const tabCounts = computed<Record<string, number>>(() => ({
    all: rows.value.length,
    online: onlineCount.value,
    draining: drainCount.value,
    offline: offlineCount.value,
  }))

  function badgeToneFor(filterKey: string) {
    if (filterKey === 'online') return 'm-tab__badge--success'
    if (filterKey === 'draining') return 'm-tab__badge--warning'
    if (filterKey === 'offline') return 'm-tab__badge--danger'
    return '' // all → 默认灰
  }

  function statusChipClass(s?: string) {
    if (s === 'ONLINE') return 'm-chip--success'
    if (s === 'DRAINING') return 'm-chip--warning'
    if (s === 'OFFLINE') return 'm-chip--danger'
    return ''
  }

  async function load() {
    const scope = listScope.begin()
    if (!scope.tenantId) {
      rows.value = []
      loading.value = false
      return
    }
    loading.value = true
    loadError.value = false
    try {
      const result = await queryWorkers(scope.tenantId)
      if (listScope.isCurrent(scope)) rows.value = result
    } catch {
      if (listScope.isCurrent(scope)) loadError.value = true
    } finally {
      if (listScope.isCurrent(scope)) loading.value = false
    }
  }

  const sharedFallbackTenants = computed(() => {
    const tenants = new Set<string>()
    for (const worker of rows.value) {
      if (worker.sharedFallback && worker.tenantId) {
        tenants.add(worker.tenantId)
      }
    }
    return Array.from(tenants)
  })

  function canMutateWorker(row: ConsoleWorkerRegistryResponse) {
    if (writesFrozen?.value) return false
    return row.sharedFallback ? canWriteSystem.value : canMutateConfig.value
  }

  function captureAction(row: ConsoleWorkerRegistryResponse, action: WorkerAction) {
    const scope = actionScope.begin()
    const targetTenantId = row.sharedFallback ? row.tenantId : scope.tenantId
    const operator = auth.userInfo?.username ?? auth.userInfo?.userId
    const isCurrentContext = () =>
      actionScope.isCurrent(scope) &&
      canMutateWorker(row) &&
      operator === (auth.userInfo?.username ?? auth.userInfo?.userId)
    const isCurrent = () =>
      isCurrentContext() &&
      !loading.value &&
      !loadError.value &&
      rows.value.some(
        (worker) => worker.workerCode === row.workerCode && canWorkerAction(worker.status, action),
      )
    return { scope, targetTenantId, isCurrent, isCurrentContext }
  }

  async function runConfirmed(
    row: ConsoleWorkerRegistryResponse,
    action: WorkerAction,
    titleKey: string,
    textKey: string,
    fn: (tenantId: string) => Promise<unknown>,
    toastKey: string,
  ) {
    if (!ensureWriteAvailable() || !canMutateWorker(row) || busyCode.value) return
    const context = captureAction(row, action)
    if (!context.isCurrent()) return
    try {
      await confirmActionSheet(t(textKey, { code: row.workerCode }), t(titleKey), {
        type: 'warning',
        confirmButtonText: t('common.confirm'),
        cancelButtonText: t('common.cancel'),
      })
    } catch {
      return
    }
    if (!context.isCurrent()) return
    busyCode.value = row.workerCode
    try {
      await fn(context.targetTenantId)
      if (!context.isCurrentContext()) return
      ElMessage.success(t(toastKey))
      await load()
    } finally {
      if (actionScope.isCurrent(context.scope)) busyCode.value = null
    }
  }

  function doDrain(row: ConsoleWorkerRegistryResponse) {
    return runConfirmed(
      row,
      'drain',
      'mobile.workers.drainConfirmTitle',
      'mobile.workers.drainConfirmText',
      (tenantId) => drainWorker(row.workerCode, { tenantId, reason: 'mobile drain' }),
      'mobile.workers.drainDoneToast',
    )
  }

  function doForceOffline(row: ConsoleWorkerRegistryResponse) {
    return runConfirmed(
      row,
      'offline',
      'mobile.workers.forceOfflineTitle',
      'mobile.workers.forceOfflineText',
      (tenantId) =>
        forceWorkerOffline(row.workerCode, {
          tenantId,
          reason: 'mobile force offline',
        }),
      'mobile.workers.forceOfflineDoneToast',
    )
  }

  function doTakeover(row: ConsoleWorkerRegistryResponse) {
    return runConfirmed(
      row,
      'takeover',
      'mobile.workers.takeoverTitle',
      'mobile.workers.takeoverText',
      (tenantId) => takeoverWorker(row.workerCode, { tenantId, reason: 'mobile takeover' }),
      'mobile.workers.takeoverDoneToast',
    )
  }

  async function doWarmup(row: ConsoleWorkerRegistryResponse) {
    if (!ensureWriteAvailable() || !canMutateWorker(row) || busyCode.value) return
    const context = captureAction(row, 'warmup')
    if (!context.isCurrent()) return
    busyCode.value = row.workerCode
    try {
      await warmupWorker(row.workerCode, context.targetTenantId)
      if (!context.isCurrentContext()) return
      ElMessage.success(t('mobile.workers.warmupDoneToast'))
      await load()
    } finally {
      if (actionScope.isCurrent(context.scope)) busyCode.value = null
    }
  }
  useTenantReload(load)
  useAutoRefresh(load, REFRESH_INTERVAL_COLD_MS)
</script>

<style scoped>
  .m-load-error {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 12px;
    padding: 12px;
    color: var(--ios-label-secondary);
  }

  .m-workers-shared-notice {
    margin-bottom: 10px;
    padding: 8px 12px;
    border-radius: 10px;
    background: var(--ios-fill-tertiary, rgba(118, 118, 128, 0.12));
    color: var(--ios-label-secondary);
    font-size: 12px;
    line-height: 1.45;
  }

  .m-workers-chips {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  .m-workers-meta > .m-card__meta-inline {
    text-align: end;
    align-items: center;
  }

  .m-workers-meta .m-tag-list {
    min-width: 0;
    justify-content: flex-end;
  }
</style>
