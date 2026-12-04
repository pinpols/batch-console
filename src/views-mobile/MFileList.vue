<template>
  <MPullRefresh :on-refresh="onPullRefresh">
    <div class="m-page">
      <h1 class="sr-only">{{ t('mobile.files.title') }}</h1>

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

      <div
        v-for="row in rows"
        :key="row.id"
        :class="['m-card', chipToCardTone(statusChipClass(row.fileStatus))]"
      >
        <div class="m-card__row">
          <div class="m-card__title">{{ row.fileName ?? '—' }}</div>
          <span :class="['m-chip', statusChipClass(row.fileStatus)]">
            {{ resolveEnumLabel('fileStatus', row.fileStatus) }}
          </span>
        </div>
        <div class="m-card__sub">{{ row.bizType ?? '—' }}</div>
        <div class="m-card__meta">
          <div>
            <span class="m-card__meta-key">{{ t('mobile.files.bizDate') }}</span>
            {{ row.bizDate ?? '—' }}
          </div>
          <div>
            <span class="m-card__meta-key">{{ t('mobile.files.size') }}</span>
            {{ fileSizeLabel(row) }}
          </div>
          <div>
            <span class="m-card__meta-key">{{ t('mobile.files.received') }}</span>
            {{ receivedAtLabel(row) }}
          </div>
          <div v-if="row.traceId" class="m-card__meta-wide">
            <details class="m-file-trace">
              <summary>
                <span class="m-card__meta-key">{{ t('common.trace') }}</span>
                <span class="m-file-trace__preview">{{ row.traceId }}</span>
              </summary>
              <div class="m-file-trace__details">
                <code class="m-file-trace__full-value">{{ row.traceId }}</code>
                <button type="button" class="m-btn m-file-trace__copy" @click="copy(row.traceId)">
                  {{ t('common.copy') }}
                </button>
              </div>
            </details>
          </div>
        </div>
      </div>

      <div v-if="error" class="m-file-error" :class="{ 'm-empty': rows.length === 0 }" role="alert">
        <div>{{ t('mobile.common.loadFail') }}</div>
        <button class="m-btn" type="button" @click="loadMore">{{ t('common.retry') }}</button>
      </div>

      <div v-if="rows.length > 0 && !error" class="m-load-more">
        <button v-if="hasMore" type="button" class="m-btn" :disabled="loading" @click="loadMore">
          {{ loading ? t('mobile.common.loadingMore') : t('mobile.common.loadMore') }}
        </button>
        <span v-else>{{ t('mobile.files.allLoaded') }}</span>
      </div>
    </div>
  </MPullRefresh>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { chipToCardTone } from './mobileCardTone'
  import { useI18n } from 'vue-i18n'
  import { ChevronDown } from '@lucide/vue'
  import MPullRefresh from '@/layout-mobile/MPullRefresh.vue'
  import MSkeleton from '@/layout-mobile/MSkeleton.vue'
  import MPickerSheet from '@/layout-mobile/MPickerSheet.vue'
  import { useCopy } from '@/composables/useCopy'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useInfiniteList } from '@/composables/useInfiniteList'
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

  async function loadSummary() {
    if (typeof fileApi.summary !== 'function') return
    try {
      summary.value = await fileApi.summary(tenant.tenantId)
    } catch {
      summary.value = null
    }
  }

  function toggleArrivalToday() {
    arrivalToday.value = !arrivalToday.value
    if (arrivalToday.value) statusFilter.value = ''
    void reset()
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
      const q: FileQuery = {
        tenantId: tenant.tenantId,
        page,
        pageSize,
        ...(statusFilter.value ? { fileStatus: statusFilter.value } : {}),
        ...(arrivalToday.value ? { arrivalToday: true } : {}),
      }
      const result = await fileApi.list(q)
      return { rows: result.records, total: result.total }
    },
  })

  const { rows, total, hasMore, loading, error, loadMore, reset } = list

  // 切租户(走 useTenantReload,setup 时也执行一次) / 改筛选 → 整个列表重置
  useTenantReload(() => {
    void loadSummary()
    return reset(true)
  })
  watch(statusFilter, () => {
    void reset(true)
  })

  async function onPullRefresh() {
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
    return fmt(receivedAt)
  }

  function fmt(ts?: string | null) {
    return fmtDatetime(ts)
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

  .m-file-trace summary {
    min-height: 44px;
    padding-block: var(--space-xs);
    cursor: pointer;
  }

  .m-file-trace summary .m-card__meta-key {
    display: inline;
    margin-inline-end: var(--space-xs);
  }

  .m-file-trace__preview {
    display: inline-block;
    max-width: 55%;
    overflow: hidden;
    text-overflow: ellipsis;
    vertical-align: bottom;
    white-space: nowrap;
    font-family: var(--font-mono);
  }

  .m-file-trace__details {
    display: flex;
    align-items: center;
    gap: var(--space-xs);
  }

  .m-file-trace__full-value {
    min-width: 0;
    flex: 1;
    overflow-wrap: anywhere;
    user-select: text;
  }

  .m-file-trace__copy {
    flex-shrink: 0;
    min-width: 44px;
    min-height: 44px;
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
