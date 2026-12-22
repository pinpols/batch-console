<template>
  <MPullRefresh :on-refresh="onPullRefresh">
    <div class="m-page">
      <h1 class="sr-only">{{ t('mobile.files.title') }}</h1>

      <transition name="m-reveal">
        <div v-if="searchOpen" class="m-file-search-panel">
          <MSearchBar
            ref="searchBarRef"
            v-model="keyword"
            :placeholder="t('mobile.files.searchPlaceholder')"
            @search="onSearchChange"
          />
          <div class="m-quick-filters" role="group" :aria-label="t('mobile.common.search')">
            <button
              v-for="opt in searchFieldOptions"
              :key="opt.value"
              type="button"
              class="m-filter-chip"
              :class="{ 'm-filter-chip--active': searchField === opt.value }"
              @click="selectSearchField(opt.value)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>
      </transition>

      <div
        v-if="summary"
        class="m-arrival-strip"
        role="region"
        :aria-label="t('mobile.files.arrivalSummary')"
      >
        <button
          type="button"
          class="m-arrival-pill"
          :class="{ 'm-arrival-pill--active': arrivalToday }"
          @click="toggleArrivalToday"
        >
          <span class="m-arrival-pill__label">{{ t('mobile.files.arrivedToday') }}</span>
          <span class="m-arrival-pill__val">{{ summary.arrivedToday }}</span>
        </button>
        <button
          type="button"
          class="m-arrival-pill"
          :class="{ 'm-arrival-pill--active': statusFilter === 'RECEIVED' && !arrivalToday }"
          @click="applySummaryFilter('RECEIVED')"
        >
          <span class="m-arrival-pill__label">{{ t('mobile.files.pendingCount') }}</span>
          <span class="m-arrival-pill__val">{{ summary.pending }}</span>
        </button>
        <button
          type="button"
          class="m-arrival-pill"
          :class="{ 'm-arrival-pill--active': statusFilter === 'LOADED' && !arrivalToday }"
          @click="applySummaryFilter('LOADED')"
        >
          <span class="m-arrival-pill__label">{{ t('mobile.files.processedCount') }}</span>
          <span class="m-arrival-pill__val m-arrival-pill__val--ok">{{ summary.processed }}</span>
        </button>
        <button
          type="button"
          class="m-arrival-pill"
          :class="{ 'm-arrival-pill--active': statusFilter === 'FAILED' && !arrivalToday }"
          @click="applySummaryFilter('FAILED')"
        >
          <span class="m-arrival-pill__label">{{ t('mobile.files.failedCount') }}</span>
          <span
            class="m-arrival-pill__val"
            :class="summary.failed > 0 ? 'm-arrival-pill__val--danger' : ''"
          >
            {{ summary.failed }}
          </span>
        </button>
      </div>

      <div class="m-filter-row">
        <button
          type="button"
          class="m-picker-trigger"
          :aria-label="t('mobile.files.statusFilter')"
          @click="statusPickerOpen = true"
        >
          <span class="m-picker-trigger__label">{{ currentStatusLabel }}</span>
          <ChevronDown :size="16" class="m-picker-trigger__icon" aria-hidden="true" />
        </button>
      </div>

      <MPickerSheet
        v-model:open="statusPickerOpen"
        :title="t('mobile.files.statusFilter')"
        :model-value="statusFilter"
        :options="statusOptions"
        @select="statusFilter = $event"
      />

      <MSkeleton v-if="loading && rows.length === 0" :count="4" />
      <div v-else-if="!loading && !error && rows.length === 0" class="m-empty">
        {{ t(statusFilter ? 'mobile.common.emptyForSearch' : 'empty.default') }}
      </div>

      <template v-for="group in fileDisplayGroups" :key="group.key">
        <div v-if="group.type === 'wallet'" class="m-wallet-stack">
          <div
            v-for="(row, idx) in group.rows"
            :key="row.id"
            :class="[
              'm-card',
              'm-wallet-card',
              isWalletExpanded(row.id) && 'm-wallet-card--expanded',
              chipToCardTone(statusChipClass(row.fileStatus)),
            ]"
            :style="{ zIndex: isWalletExpanded(row.id) ? group.rows.length + 2 : idx + 1 }"
            role="button"
            tabindex="0"
            :aria-expanded="isWalletExpanded(row.id)"
            @click="toggleWallet(row.id)"
            @keydown.enter.self.prevent="toggleWallet(row.id)"
            @keydown.space.self.prevent="toggleWallet(row.id)"
          >
            <div class="m-card__row m-wallet-card__tab">
              <div class="m-card__title">{{ row.fileName ?? '—' }}</div>
              <div class="m-wallet-card__tab-right">
                <span
                  v-if="!isWalletExpanded(row.id) && row.bizDate"
                  class="m-wallet-card__tab-meta"
                >
                  {{ row.bizDate }}
                </span>
                <span :class="['m-chip', statusChipClass(row.fileStatus)]">
                  {{ resolveEnumLabel('fileStatus', row.fileStatus) }}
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
                  <div class="m-card__sub">{{ row.bizType ?? '—' }}</div>
                  <div class="m-card__meta">
                    <div>
                      <span class="m-card__meta-key">{{ t('mobile.files.bizDate') }}</span>
                      <span>{{ row.bizDate ?? '—' }}</span>
                    </div>
                    <div>
                      <span class="m-card__meta-key">{{ t('mobile.files.size') }}</span>
                      <span>{{ fileSizeLabel(row) }}</span>
                    </div>
                    <div class="m-card__meta-wide m-card__meta-inline">
                      <span class="m-card__meta-key">{{ t('mobile.files.received') }}</span>
                      <span>{{ receivedAtLabel(row) }}</span>
                    </div>
                    <div
                      v-if="row.traceId"
                      class="m-card__meta-wide m-card__meta-inline m-file-trace"
                    >
                      <span class="m-card__meta-key">{{ t('common.trace') }}</span>
                      <code class="m-file-trace__full-value">{{ row.traceId }}</code>
                      <button
                        type="button"
                        class="m-meta-copy"
                        :aria-label="`${t('common.copy')} ${t('common.trace')}`"
                        @click="copy(row.traceId)"
                      >
                        <Copy :size="14" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div v-else :class="['m-card', chipToCardTone(statusChipClass(group.row.fileStatus))]">
          <div class="m-card__row">
            <div class="m-card__title">{{ group.row.fileName ?? '—' }}</div>
            <span :class="['m-chip', statusChipClass(group.row.fileStatus)]">
              {{ resolveEnumLabel('fileStatus', group.row.fileStatus) }}
            </span>
          </div>
          <div class="m-card__sub">{{ group.row.bizType ?? '—' }}</div>
          <div class="m-card__meta">
            <div>
              <span class="m-card__meta-key">{{ t('mobile.files.bizDate') }}</span>
              <span>{{ group.row.bizDate ?? '—' }}</span>
            </div>
            <div>
              <span class="m-card__meta-key">{{ t('mobile.files.size') }}</span>
              <span>{{ fileSizeLabel(group.row) }}</span>
            </div>
            <div class="m-card__meta-wide m-card__meta-inline">
              <span class="m-card__meta-key">{{ t('mobile.files.received') }}</span>
              <span>{{ receivedAtLabel(group.row) }}</span>
            </div>
            <div
              v-if="group.row.traceId"
              class="m-card__meta-wide m-card__meta-inline m-file-trace"
            >
              <span class="m-card__meta-key">{{ t('common.trace') }}</span>
              <code class="m-file-trace__full-value">{{ group.row.traceId }}</code>
              <button
                type="button"
                class="m-meta-copy"
                :aria-label="`${t('common.copy')} ${t('common.trace')}`"
                @click="copy(group.row.traceId)"
              >
                <Copy :size="14" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </template>

      <div v-if="error" class="m-file-error" :class="{ 'm-empty': rows.length === 0 }" role="alert">
        <div>{{ t('mobile.common.loadFail') }}</div>
        <button class="m-btn" type="button" @click="loadMore">{{ t('common.retry') }}</button>
      </div>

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
        <span v-else>{{ t('mobile.files.allLoaded') }}</span>
      </div>
    </div>
  </MPullRefresh>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { chipToCardTone } from './mobileCardTone'
  import { useWalletStack } from './composables/useWalletStack'
  import { useI18n } from 'vue-i18n'
  import { ChevronDown, ChevronsDown, Copy, Loader2 } from '@lucide/vue'
  import MPullRefresh from '@/layout-mobile/MPullRefresh.vue'
  import MSearchBar from '@/layout-mobile/MSearchBar.vue'
  import MSkeleton from '@/layout-mobile/MSkeleton.vue'
  import MPickerSheet from '@/layout-mobile/MPickerSheet.vue'
  import { useRegisterMobileTopSearch } from '@/layout-mobile/useMobileTopSearch'
  import { useMobileSearchToggle } from './composables/useMobileSearchToggle'
  import {
    resolveFileSearchParams,
    type MobileFileSearchField,
  } from '@/layout-mobile/mobileSearchUtils'
  import { useCopy } from '@/composables/useCopy'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useInfiniteList } from '@/composables/useInfiniteList'
  import { useLatestListLoad } from '@/composables/useLatestListLoad'
  import { startTaskPhaseForCurrentPath } from '@/utils/taskPerformance'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { fileApi, type FileQuery } from '@/api/file'
  import { fileStatusColor } from '@/constants/status'
  import type { FileStatus } from '@/types'
  import type { ConsoleFileRecordResponse, ConsoleFileSummaryResponse } from '@/types/console-api'
  import { fmtDatetime } from '@/utils/datetime'

  const { t, te } = useI18n({ useScope: 'global' })
  const { copy } = useCopy()
  const tenant = useTenantStore()
  const statusFilter = ref<string>('')
  const arrivalToday = ref(false)
  const statusPickerOpen = ref(false)
  const summary = ref<ConsoleFileSummaryResponse | null>(null)
  const keyword = ref('')
  const searchField = ref<MobileFileSearchField>('auto')
  const searchOpen = ref(false)
  const searchBarRef = ref<InstanceType<typeof MSearchBar> | null>(null)
  const topSearchActive = computed(() => searchOpen.value || Boolean(keyword.value.trim()))

  const searchFieldOptions = computed<Array<{ value: MobileFileSearchField; label: string }>>(
    () => [
      { value: 'auto', label: t('mobile.files.searchFieldAuto') },
      { value: 'fileName', label: t('mobile.files.searchFieldFileName') },
      { value: 'jobCode', label: t('mobile.files.searchFieldJobCode') },
      { value: 'traceId', label: t('mobile.files.searchFieldTraceId') },
    ],
  )

  function selectSearchField(field: MobileFileSearchField) {
    if (searchField.value === field) return
    searchField.value = field
    if (keyword.value.trim()) {
      onSearchChange()
    }
  }

  function onSearchChange() {
    startTaskPhaseForCurrentPath('search-result')
    collapseAllWallets()
    void reset(true)
  }

  const { toggleSearch } = useMobileSearchToggle({
    searchOpen,
    searchBarRef,
  })
  useRegisterMobileTopSearch({
    active: topSearchActive,
    label: t('mobile.common.search'),
    toggle: toggleSearch,
  })

  const { load: loadSummaryLatest } = useLatestListLoad({ reportTaskPerformance: false })

  async function loadSummary(): Promise<boolean> {
    if (typeof fileApi.summary !== 'function') return false
    return loadSummaryLatest(
      (ctx) => fileApi.summary(ctx.tenantId),
      (data) => {
        summary.value = data
      },
      {
        rethrow: false,
        onError: () => {
          summary.value = null
        },
      },
    )
  }

  let suppressStatusResetFor: string | null = null

  function toggleArrivalToday() {
    const next = !arrivalToday.value
    const clearsStatus = next && statusFilter.value !== ''
    if (clearsStatus) {
      suppressStatusResetFor = ''
      collapseAllWallets()
    }
    arrivalToday.value = next
    if (next) statusFilter.value = ''
    void reset(true)
  }

  function applySummaryFilter(status: string) {
    arrivalToday.value = false
    statusFilter.value = statusFilter.value === status ? '' : status
  }

  const statusOptions = computed(() => [
    { value: '', label: t('mobile.files.statusAll') },
    ...(
      metaEnums.value?.fileStatus?.map((option) => option.value) ?? Object.keys(fileStatusColor)
    ).map((value) => ({
      value,
      label: resolveEnumLabel('fileStatus', value),
    })),
  ])

  const currentStatusLabel = computed(
    () =>
      statusOptions.value.find((option) => option.value === statusFilter.value)?.label ??
      t('mobile.files.statusAll'),
  )

  const { data: metaEnums } = useConsoleMetaEnumsQuery()

  import { useEnumLabel } from '@/composables/useEnumLabel'
  const { resolveEnumLabel } = useEnumLabel({ emptyText: '—', metaEnums })

  const list = useInfiniteList<ConsoleFileRecordResponse>({
    pageSize: 15,
    fetchPage: async (page, pageSize) => {
      if (!tenant.tenantId) return { rows: [], total: 0 }
      const searchParams = resolveFileSearchParams(keyword.value, searchField.value)
      const q: FileQuery = {
        tenantId: tenant.tenantId,
        page,
        pageSize,
        ...(statusFilter.value ? { fileStatus: statusFilter.value } : {}),
        ...(arrivalToday.value ? { arrivalToday: true } : {}),
        ...searchParams,
      }
      const result = await fileApi.list(q)
      return { rows: result.records, total: result.total }
    },
  })

  const { rows, total, hasMore, loading, error, loadMore, reset } = list

  const {
    groups: fileDisplayGroups,
    isExpanded: isWalletExpanded,
    toggle: toggleWallet,
    collapseAll: collapseAllWallets,
  } = useWalletStack<ConsoleFileRecordResponse, number>({
    rows,
    getId: (row) => row.id,
    isQuiet: (row) => statusChipClass(row.fileStatus) === 'm-chip--success',
  })

  // 切到空租户时清空并失效在途请求，不发送租户查询
  watch(
    () => tenant.tenantId,
    (tenantId) => {
      if (!tenantId) {
        summary.value = null
        collapseAllWallets()
        void reset(false)
      }
    },
    { flush: 'sync' },
  )
  // 切租户(走 useTenantReload,setup 时也执行一次) / 改筛选 → 整个列表重置
  useTenantReload(() => {
    collapseAllWallets()
    void loadSummary()
    return reset(true)
  })
  watch(statusFilter, (value) => {
    if (suppressStatusResetFor !== null && suppressStatusResetFor === value) {
      suppressStatusResetFor = null
      return
    }
    collapseAllWallets()
    void reset(true)
  })

  async function onPullRefresh() {
    collapseAllWallets()
    await Promise.all([loadSummary(), reset(true)])
  }

  /**
   * 后端可能返回 ConsoleFileRecordResponse 之外的字段(fileSize / receivedAt),OpenAPI
   * schema 未声明。模板里渲染时通过这个 helper 把 row 转成允许任意字段的 view 类型,
   * 既不破坏严格类型,又允许 UI 渐进展示。
   */
  function extraOf(row: unknown): { fileSize?: number | null; receivedAt?: string | null } {
    return (row as { fileSize?: number | null; receivedAt?: string | null }) ?? {}
  }

  function fileSizeLabel(row: unknown): string {
    const fileSize = extraOf(row).fileSize
    return formatSize(fileSize)
  }

  function receivedAtLabel(row: unknown): string {
    const receivedAt = extraOf(row).receivedAt
    return fmtDatetime(receivedAt)
  }

  function formatSize(bytes?: number | null) {
    if (bytes == null) return '—'
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) {
      const kilobytes = bytes / 1024
      return `${kilobytes.toFixed(1)} KB`
    }
    if (bytes < 1024 * 1024 * 1024) {
      const megabytes = bytes / (1024 * 1024)
      return `${megabytes.toFixed(1)} MB`
    }
    const gigabytes = bytes / (1024 * 1024 * 1024)
    return `${gigabytes.toFixed(2)} GB`
  }

  function statusChipClass(status?: string | null): string {
    const color = status ? fileStatusColor[status as FileStatus] : undefined
    switch (color) {
      case 'success':
        return 'm-chip--success'
      case 'primary':
        return 'm-chip--info'
      case 'warning':
        return 'm-chip--warning'
      case 'danger':
        return 'm-chip--danger'
      default:
        return ''
    }
  }
</script>

<style scoped>
  .m-file-error {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding-block: 24px;
  }

  .m-card__meta > .m-file-trace {
    align-items: center;
  }

  .m-file-trace__full-value {
    min-width: 0;
    flex: 1;
    text-align: end;
    overflow-wrap: anywhere;
    user-select: text;
  }

  .m-arrival-strip {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
  }

  .m-arrival-pill {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 7px 6px;
    border-radius: 13px;
    background: color-mix(in srgb, var(--ios-bg-elevated) 82%, transparent);
    backdrop-filter: saturate(140%) blur(12px);
    -webkit-backdrop-filter: saturate(140%) blur(12px);
    border: 1px solid var(--m-border);
    box-shadow: var(--m-card-shadow);
    color: var(--ios-label);
    cursor: pointer;
    transition:
      border-color 0.14s ease,
      background 0.14s ease,
      transform 0.1s ease;
    -webkit-tap-highlight-color: transparent;
  }

  .m-arrival-pill:active {
    transform: scale(0.97);
  }

  .m-arrival-pill--active {
    border-color: color-mix(in srgb, var(--ios-blue) 55%, transparent);
    background: color-mix(in srgb, var(--ios-blue) 12%, var(--ios-bg-elevated));
  }

  .m-arrival-pill__label {
    font-size: 11px;
    color: var(--ios-label-secondary);
    white-space: nowrap;
  }

  .m-arrival-pill__val {
    font-size: 16px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    line-height: 1.2;
  }

  .m-arrival-pill__val--ok {
    color: var(--ios-green);
  }

  .m-arrival-pill__val--danger {
    color: var(--ios-red);
  }
</style>
