<template>
  <MPullRefresh :on-refresh="onPullRefresh">
    <div class="m-page">
      <h1 class="sr-only">{{ t('mobile.files.title') }}</h1>

      <!-- 统一三层悬浮顺序：1. 搜索框 → 2. 主状态 Tab → 3. 小状态快筛 -->
      <transition name="m-reveal">
        <MSearchBar
          v-if="searchOpen"
          ref="searchBarRef"
          v-model="keyword"
          :placeholder="t('mobile.files.searchPlaceholder')"
          @search="onSearchChange"
        />
      </transition>

      <!-- 统一全站移动端顶置吸顶 .m-tabs（与告警/审批/任务完全一致），消除跨页切换割裂感 -->
      <div class="m-tabs" role="group" :aria-label="t('mobile.files.arrivalSummary')">
        <button
          type="button"
          :aria-pressed="!statusFilter && !arrivalToday"
          class="m-tab"
          :class="{ 'm-tab--active': !statusFilter && !arrivalToday }"
          @click="selectFileTab('')"
        >
          <span class="m-tab__label">{{ t('common.all') }}</span>
        </button>
        <button
          type="button"
          :aria-pressed="statusFilter === 'RECEIVED' && !arrivalToday"
          class="m-tab"
          :class="{ 'm-tab--active': statusFilter === 'RECEIVED' && !arrivalToday }"
          @click="selectFileTab('RECEIVED')"
        >
          <span class="m-tab__label">{{ t('mobile.files.pendingCount') }}</span>
          <span v-if="summary && summary.pending > 0" class="m-tab__badge">
            {{ summary.pending > 99 ? '99+' : summary.pending }}
          </span>
        </button>
        <button
          type="button"
          :aria-pressed="statusFilter === 'LOADED' && !arrivalToday"
          class="m-tab"
          :class="{ 'm-tab--active': statusFilter === 'LOADED' && !arrivalToday }"
          @click="selectFileTab('LOADED')"
        >
          <span class="m-tab__label">{{ t('mobile.files.processedCount') }}</span>
          <span v-if="summary && summary.processed > 0" class="m-tab__badge m-tab__badge--success">
            {{ summary.processed > 99 ? '99+' : summary.processed }}
          </span>
        </button>
        <button
          type="button"
          :aria-pressed="statusFilter === 'FAILED' && !arrivalToday"
          class="m-tab"
          :class="{ 'm-tab--active': statusFilter === 'FAILED' && !arrivalToday }"
          @click="selectFileTab('FAILED')"
        >
          <span class="m-tab__label">{{ t('mobile.files.failedCount') }}</span>
          <span v-if="summary && summary.failed > 0" class="m-tab__badge m-tab__badge--danger">
            {{ summary.failed > 99 ? '99+' : summary.failed }}
          </span>
        </button>
      </div>

      <!-- 轻量业务快筛行：吸顶悬浮于 .m-tabs 下方，搜索展开时同步呈现检索字段胶囊 -->
      <div
        class="m-quick-filters m-quick-filters--sticky m-file-subfilters"
        role="group"
        :aria-label="t('mobile.files.statusFilter')"
      >
        <template v-if="searchOpen">
          <button
            v-for="opt in searchFieldOptions"
            :key="opt.value"
            type="button"
            class="m-quick-filter"
            :class="{ 'm-quick-filter--active': searchField === opt.value }"
            :aria-pressed="searchField === opt.value"
            @click="selectSearchField(opt.value)"
          >
            {{ opt.label }}
          </button>
          <span class="m-quick-filter__sep" aria-hidden="true" />
        </template>
        <button
          type="button"
          class="m-quick-filter"
          :class="{ 'm-quick-filter--active': arrivalToday }"
          @click="toggleArrivalToday"
        >
          <span>{{ t('mobile.files.arrivedToday') }}</span>
          <span v-if="summary" class="m-file-subfilter__num">{{ summary.arrivedToday }}</span>
        </button>
        <button
          type="button"
          class="m-quick-filter m-file-subfilter__more"
          :class="{ 'm-quick-filter--active': Boolean(statusFilter) && !isSummaryShortcutStatus }"
          :aria-label="t('mobile.files.statusFilter')"
          @click="statusPickerOpen = true"
        >
          <span>{{
            statusFilter && !isSummaryShortcutStatus
              ? currentStatusLabel
              : t('mobile.files.moreStatuses')
          }}</span>
          <ChevronDown :size="13" aria-hidden="true" />
        </button>
        <button
          v-if="arrivalToday || (statusFilter && !isSummaryShortcutStatus)"
          type="button"
          class="m-file-filter-bar__clear"
          @click="clearAllFilters"
        >
          {{ t('mobile.files.clearFilter') }}
        </button>
      </div>

      <MPickerSheet
        v-model:open="statusPickerOpen"
        :title="t('mobile.files.statusFilter')"
        :model-value="statusFilter"
        :options="statusOptions"
        :searchable="statusOptions.length > 8"
        @select="onSelectStatus"
      />

      <MSkeleton v-if="loading && rows.length === 0" :count="4" />
      <MEmptyState
        v-else-if="!loading && !error && rows.length === 0"
        :tone="statusFilter || arrivalToday || keyword.trim() ? 'search' : 'empty'"
        :title="
          t(
            statusFilter || arrivalToday || keyword.trim()
              ? 'mobile.common.emptyForSearch'
              : 'empty.default',
          )
        "
        :primary-action-label="
          statusFilter || arrivalToday || keyword.trim()
            ? t('mobile.files.clearFilter')
            : t('mobile.emptyState.refresh')
        "
        @primary="
          statusFilter || arrivalToday || keyword.trim()
            ? clearAllFiltersAndSearch()
            : onPullRefresh()
        "
      />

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
            @click="toggleWallet(row.id)"
          >
            <div class="m-card__row m-wallet-card__tab">
              <button
                type="button"
                class="m-card__title m-card__title-btn m-file-name"
                :title="row.fileName ?? undefined"
                :aria-expanded="isWalletExpanded(row.id)"
                @click.stop="toggleWallet(row.id)"
              >
                <span class="m-file-name__head">{{ splitFileName(row.fileName).head }}</span>
                <span v-if="splitFileName(row.fileName).tail" class="m-file-name__tail">{{
                  splitFileName(row.fileName).tail
                }}</span>
              </button>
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
                  <div v-if="row.bizType" class="m-card__sub">{{ bizTypeLabel(row.bizType) }}</div>
                  <div v-if="fileFailureReason(row)" class="m-file-failure-reason">
                    <span class="m-file-failure-reason__text">{{ fileFailureReason(row) }}</span>
                  </div>
                  <div v-if="hasFileSummaryLine(row)" class="m-file-compact-meta">
                    <span v-if="row.bizDate">{{ row.bizDate }}</span>
                    <span
                      v-if="
                        row.bizDate && (formatFileSize(row.fileSizeBytes) || fileTimestamp(row))
                      "
                      aria-hidden="true"
                    >
                      ·
                    </span>
                    <span v-if="formatFileSize(row.fileSizeBytes)" class="m-file-size">
                      {{ formatFileSize(row.fileSizeBytes) }}
                    </span>
                    <span
                      v-if="formatFileSize(row.fileSizeBytes) && fileTimestamp(row)"
                      aria-hidden="true"
                    >
                      ·
                    </span>
                    <MRelativeTime v-if="fileTimestamp(row)" :value="fileTimestamp(row)" />
                  </div>
                  <div v-if="row.traceId" class="m-card__meta">
                    <div class="m-card__meta-wide m-card__meta-inline m-file-trace">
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
                      <button
                        type="button"
                        class="m-meta-copy"
                        :aria-label="t('mobile.jobDetail.viewLogs')"
                        :title="t('mobile.jobDetail.viewLogs')"
                        @click="openFileLogs(row.traceId)"
                      >
                        <ScrollText :size="14" aria-hidden="true" />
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
            <div class="m-card__title m-file-name" :title="group.row.fileName ?? undefined">
              <span class="m-file-name__head">{{ splitFileName(group.row.fileName).head }}</span>
              <span v-if="splitFileName(group.row.fileName).tail" class="m-file-name__tail">{{
                splitFileName(group.row.fileName).tail
              }}</span>
            </div>
            <span :class="['m-chip', statusChipClass(group.row.fileStatus)]">
              {{ resolveEnumLabel('fileStatus', group.row.fileStatus) }}
            </span>
          </div>
          <div v-if="group.row.bizType" class="m-card__sub">
            {{ bizTypeLabel(group.row.bizType) }}
          </div>
          <div v-if="fileFailureReason(group.row)" class="m-file-failure-reason">
            <span class="m-file-failure-reason__text">{{ fileFailureReason(group.row) }}</span>
          </div>
          <div v-if="hasFileSummaryLine(group.row)" class="m-file-compact-meta">
            <span v-if="group.row.bizDate">{{ group.row.bizDate }}</span>
            <span
              v-if="
                group.row.bizDate &&
                (formatFileSize(group.row.fileSizeBytes) || fileTimestamp(group.row))
              "
              aria-hidden="true"
            >
              ·
            </span>
            <span v-if="formatFileSize(group.row.fileSizeBytes)" class="m-file-size">
              {{ formatFileSize(group.row.fileSizeBytes) }}
            </span>
            <span
              v-if="formatFileSize(group.row.fileSizeBytes) && fileTimestamp(group.row)"
              aria-hidden="true"
            >
              ·
            </span>
            <MRelativeTime v-if="fileTimestamp(group.row)" :value="fileTimestamp(group.row)" />
          </div>
          <div v-if="group.row.traceId" class="m-card__meta">
            <div class="m-card__meta-wide m-card__meta-inline m-file-trace">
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
              <button
                type="button"
                class="m-meta-copy"
                :aria-label="t('mobile.jobDetail.viewLogs')"
                :title="t('mobile.jobDetail.viewLogs')"
                @click="openFileLogs(group.row.traceId)"
              >
                <ScrollText :size="14" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </template>

      <MEmptyState
        v-if="error && rows.length === 0"
        class="m-file-error"
        tone="error"
        :title="t('mobile.common.loadFail')"
        :primary-action-label="t('common.retry')"
        @primary="loadMore"
      />
      <div v-else-if="error" class="m-file-error" role="alert">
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
        <span v-else>{{ t('mobile.common.noMore') }}</span>
      </div>
    </div>
  </MPullRefresh>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useRouter } from 'vue-router'
  import { chipToCardTone } from './mobileCardTone'
  import { useWalletStack } from './composables/useWalletStack'
  import { useI18n } from 'vue-i18n'
  import { ChevronDown, ChevronsDown, Copy, Loader2, ScrollText } from '@lucide/vue'
  import MPullRefresh from '@/layout-mobile/MPullRefresh.vue'
  import MSearchBar from '@/layout-mobile/MSearchBar.vue'
  import MSkeleton from '@/layout-mobile/MSkeleton.vue'
  import MPickerSheet from '@/layout-mobile/MPickerSheet.vue'
  import MEmptyState from '@/layout-mobile/MEmptyState.vue'
  import MRelativeTime from '@/layout-mobile/MRelativeTime.vue'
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

  const { t, te } = useI18n({ useScope: 'global' })
  const router = useRouter()
  const { copy } = useCopy()

  function openFileLogs(traceId?: string | null) {
    if (!traceId || typeof router?.push !== 'function') return
    void router.push({ path: '/m/logs', query: { traceId } })
  }

  function bizTypeLabel(code?: string | null) {
    if (!code) return ''
    const key = `mobile.files.bizTypes.${code.toUpperCase()}`
    if (te(key)) return t(key)
    return code
  }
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

  function toggleArrivalToday() {
    const next = !arrivalToday.value
    arrivalToday.value = next
    if (next) statusFilter.value = ''
  }

  function selectFileTab(status: string) {
    arrivalToday.value = false
    statusFilter.value = status
  }

  function onSelectStatus(status: string) {
    arrivalToday.value = false
    statusFilter.value = status
  }

  function clearAllFilters() {
    arrivalToday.value = false
    statusFilter.value = ''
  }

  function clearAllFiltersAndSearch() {
    // 若 statusFilter 或 arrivalToday 发生变化，由 watch([statusFilter, arrivalToday]) 统一触发一次刷新，避免重复请求
    const willTriggerWatch = arrivalToday.value || Boolean(statusFilter.value)
    keyword.value = ''
    arrivalToday.value = false
    statusFilter.value = ''
    if (!willTriggerWatch) {
      collapseAllWallets()
      void reset(true)
    }
  }

  // 顶部 4 格统计快筛已覆盖的 3 个状态
  const SUMMARY_SHORTCUT_STATUSES = new Set(['RECEIVED', 'LOADED', 'FAILED'])
  const isSummaryShortcutStatus = computed(() => SUMMARY_SHORTCUT_STATUSES.has(statusFilter.value))

  // 日常高频文件状态置顶并标记「常用」，减少在一长串状态中翻找
  const COMMON_FILE_STATUSES = ['RECEIVED', 'PROCESSING', 'LOADED', 'GENERATED', 'FAILED'] as const
  const COMMON_STATUS_SET = new Set<string>(COMMON_FILE_STATUSES)

  const statusOptions = computed(() => {
    const rawValues =
      metaEnums.value?.fileStatus?.map((option) => option.value) ?? Object.keys(fileStatusColor)
    const commonValues = COMMON_FILE_STATUSES.filter((v) => rawValues.includes(v))
    const otherValues = rawValues.filter((v) => !COMMON_STATUS_SET.has(v))
    return [
      { value: '', label: t('mobile.files.statusAll') },
      ...commonValues.map((value) => ({
        value,
        label: resolveEnumLabel('fileStatus', value),
        tag: t('mobile.files.commonStatusTag'),
      })),
      ...otherValues.map((value) => ({
        value,
        label: resolveEnumLabel('fileStatus', value),
      })),
    ]
  })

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
  watch([statusFilter, arrivalToday], () => {
    collapseAllWallets()
    void reset(true)
  })

  async function onPullRefresh() {
    collapseAllWallets()
    await Promise.all([loadSummary(), reset(true)])
  }

  /** 将长文件名拆分为可省略前缀 + 保留日期与扩展名的尾段，DOM 文本完整保留便于无障碍与测试匹配。 */
  function splitFileName(name?: string | null): { head: string; tail: string } {
    if (!name) return { head: '—', tail: '' }
    if (name.length <= 22) return { head: name, tail: '' }
    const dotIndex = name.lastIndexOf('.')
    const keepTail = dotIndex > 0 && name.length - dotIndex <= 8 ? name.length - dotIndex + 8 : 12
    const splitAt = Math.max(8, name.length - keepTail)
    return {
      head: name.slice(0, splitAt),
      tail: name.slice(splitAt),
    }
  }

  /** 使用 OpenAPI 权威字段 createdAt（缺失时回退 updatedAt）展示文件到达相对时间。 */
  function fileTimestamp(row: ConsoleFileRecordResponse): string | null {
    return row.createdAt || row.updatedAt || null
  }

  /** 将权威字段 fileSizeBytes 格式化为紧凑易读大小，空值不占位。 */
  function formatFileSize(bytes?: number | null): string {
    if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return ''
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
  }

  /** 失败文件直接前置展示后端投影的 failureReason，非失败或空值不渲染。 */
  function fileFailureReason(row: ConsoleFileRecordResponse): string {
    return row.failureReason?.trim() || ''
  }

  function hasFileSummaryLine(row: ConsoleFileRecordResponse): boolean {
    return Boolean(row.bizDate || formatFileSize(row.fileSizeBytes) || fileTimestamp(row))
  }

  function statusChipClass(status?: string | null): string {
    const upper = (status || '').toUpperCase()
    if (upper === 'MISSING') return 'm-chip--danger'
    if (upper === 'LATE' || upper === 'DELAYED' || upper === 'DUPLICATE') return 'm-chip--warning'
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
  .m-file-name {
    display: flex;
    align-items: baseline;
    min-width: 0;
    overflow: hidden;
  }

  .m-file-name__head {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .m-file-name__tail {
    flex-shrink: 0;
    white-space: nowrap;
  }

  .m-file-compact-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 5px;
    margin-top: 6px;
    font-size: 12.5px;
    font-variant-numeric: tabular-nums;
    color: var(--ios-label-secondary);
  }

  .m-file-failure-reason {
    margin-top: 8px;
    padding: 7px 10px;
    border-radius: 10px;
    background: var(--color-danger-soft);
    border: 1px solid color-mix(in srgb, var(--color-danger) 24%, transparent);
    border-left: 3px solid var(--color-danger);
  }

  .m-file-failure-reason__text {
    color: var(--color-danger-text);
    font-size: 12.5px;
    line-height: 1.45;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    overflow-wrap: break-word;
  }

  .m-file-error {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding-block: 24px;
  }

  .m-card__meta > .m-file-trace {
    align-items: center;
    gap: 6px;
  }

  .m-file-trace .m-meta-copy {
    width: 40px;
    height: 40px;
    margin-block: -6px;
  }

  .m-file-trace__full-value {
    min-width: 0;
    flex: 1;
    text-align: start;
    overflow-wrap: anywhere;
    font-size: 11.5px;
    font-weight: 400;
    letter-spacing: -0.015em;
    color: var(--ios-label-secondary);
    user-select: text;
  }

  .m-file-subfilters {
    align-items: center;
    gap: 6px;
  }

  .m-file-subfilter__num {
    margin-left: 4px;
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    opacity: 0.78;
  }

  .m-file-subfilter__more {
    gap: 3px;
  }

  .m-file-filter-bar__clear {
    margin-left: auto;
    padding: 2px 8px;
    border: none;
    border-radius: 999px;
    background: transparent;
    color: var(--ios-blue);
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    flex-shrink: 0;
  }
</style>
