<template>
  <MPullRefresh :on-refresh="load">
    <div class="m-page">
      <h1 class="sr-only">{{ t('mobile.outbox.title') }}</h1>

      <!-- 5 档重试状态横向筛选胶囊，与告警/审批/作业/Worker 保持一致 -->
      <div class="m-tabs" role="tablist" :aria-label="t('mobile.outbox.filterLabel')">
        <button
          v-for="option in filterOptions"
          :key="option.value"
          type="button"
          role="tab"
          :data-filter="option.value"
          :aria-selected="filter === option.value"
          class="m-tab"
          :class="{ 'm-tab--active': filter === option.value }"
          @click="filter = option.value as OutboxFilter"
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

      <MSkeleton v-if="loading && filtered.length === 0" :count="3" />
      <div v-else-if="loadError" class="m-empty m-outbox-error" role="alert">
        <span>{{ t('mobile.common.loadFail') }}</span>
        <button class="m-btn" type="button" @click="load">{{ t('common.retry') }}</button>
      </div>
      <div v-else-if="filtered.length === 0" class="m-empty">
        {{ t(filter !== 'all' ? 'mobile.common.emptyForSearch' : 'mobile.outbox.empty') }}
      </div>

      <div
        v-for="row in filtered"
        :key="row.id"
        :class="['m-card', chipToCardTone(statusChipClass(row.retryStatus))]"
      >
        <div class="m-card__row">
          <div class="m-card__title m-outbox-title">{{ eventTypeLabel(row.eventType) }}</div>
          <span :class="['m-chip', statusChipClass(row.retryStatus)]">
            {{ resolveEnumLabel('retryScheduleStatus', row.retryStatus) }}
          </span>
        </div>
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
            <span class="m-card__meta-key">{{ t('observability.outboxColNextRetry') }}</span>
            <span>{{ fmt(row.nextRetryAt) }}</span>
          </div>
          <div v-else-if="row.updatedAt || row.createdAt">
            <span class="m-card__meta-key">{{ t('observability.outboxColUpdated') }}</span>
            <span>{{ fmt(row.updatedAt || row.createdAt) }}</span>
          </div>
        </div>
        <div
          v-if="
            canMutateConfig && (row.retryStatus === 'FAILED' || row.retryStatus === 'EXHAUSTED')
          "
          class="m-card__actions"
        >
          <button
            type="button"
            class="m-btn m-btn--plain-primary m-outbox-republish"
            data-track="outbox.republish"
            :disabled="busyId !== null || !positiveLongId(row.outboxEventId)"
            @click="doRepublish(row)"
          >
            <Send :size="15" aria-hidden="true" />
            {{ t('mobile.outbox.republish') }}
          </button>
        </div>
      </div>
    </div>
  </MPullRefresh>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { chipToCardTone } from './mobileCardTone'
  import { useI18n } from 'vue-i18n'
  import { Send } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import { useTenantStore } from '@/stores/tenant'
  import { useAutoRefresh } from '@/composables/useAutoRefresh'
  import { REFRESH_INTERVAL_COLD_MS } from '@/layout-mobile/composables/refreshIntervals'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import MPullRefresh from '@/layout-mobile/MPullRefresh.vue'
  import MSkeleton from '@/layout-mobile/MSkeleton.vue'
  import { confirmActionSheet } from '@/layout-mobile/MActionSheet'
  import { queryOutboxRetries } from '@/api/observabilityQueries'
  import { republishOutbox } from '@/api/ops'
  import type { ConsoleOutboxRetryLogResponse } from '@/types/console-api'
  import { usePermission } from '@/composables/usePermission'
  import { positiveLongId } from '@/utils/positiveLongId'
  import { fmtDatetime } from '@/utils/datetime'

  const { t, te } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()
  const { canMutateConfig } = usePermission()
  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  import { useEnumLabel } from '@/composables/useEnumLabel'
  const { resolveEnumLabel } = useEnumLabel({ emptyText: '—', metaEnums })

  const loading = ref(false)
  const loadError = ref(false)
  const rows = ref<ConsoleOutboxRetryLogResponse[]>([])
  const busyId = ref<number | null>(null)
  let requestSequence = 0
  let tenantRevision = 0
  watch(
    () => tenant.tenantId,
    () => {
      tenantRevision += 1
      requestSequence += 1
      rows.value = []
      loading.value = false
      loadError.value = false
    },
    { flush: 'sync' },
  )
  type OutboxFilter = 'all' | 'failed' | 'giveup' | 'pending' | 'published'
  const filter = ref<OutboxFilter>('failed')

  const filterOptions = computed(() => [
    { value: 'failed', label: t('mobile.outbox.filterFailed') },
    { value: 'giveup', label: t('mobile.outbox.filterGiveUp') },
    { value: 'pending', label: t('mobile.outbox.filterPending') },
    { value: 'published', label: t('mobile.outbox.filterPublished') },
    { value: 'all', label: t('mobile.outbox.filterAll') },
  ])

  const counts = computed<Record<string, number>>(() => ({
    failed: rows.value.filter((r) => r.retryStatus === 'FAILED').length,
    giveup: rows.value.filter((r) => r.retryStatus === 'EXHAUSTED').length,
    pending: rows.value.filter((r) => r.retryStatus === 'WAITING').length,
    published: rows.value.filter((r) => r.retryStatus === 'SUCCESS').length,
    all: rows.value.length,
  }))

  function badgeToneFor(key: string) {
    if (key === 'failed' || key === 'giveup') return 'm-tab__badge--danger'
    if (key === 'pending') return 'm-tab__badge--warning'
    if (key === 'published') return 'm-tab__badge--success'
    return ''
  }

  const filtered = computed(() => {
    if (filter.value === 'all') return rows.value
    if (filter.value === 'failed') return rows.value.filter((r) => r.retryStatus === 'FAILED')
    if (filter.value === 'giveup') return rows.value.filter((r) => r.retryStatus === 'EXHAUSTED')
    if (filter.value === 'pending') return rows.value.filter((r) => r.retryStatus === 'WAITING')
    if (filter.value === 'published') return rows.value.filter((r) => r.retryStatus === 'SUCCESS')
    return rows.value
  })

  function fmt(ts?: string | null) {
    return fmtDatetime(ts)
  }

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

  async function load() {
    const tenantId = tenant.tenantId
    if (!tenantId) return
    const sequence = ++requestSequence
    loading.value = true
    loadError.value = false
    try {
      const result = await queryOutboxRetries(tenantId)
      if (sequence === requestSequence && tenant.tenantId === tenantId) rows.value = result
    } catch {
      if (sequence === requestSequence && tenant.tenantId === tenantId) {
        rows.value = []
        loadError.value = true
        ElMessage.error(t('mobile.common.loadFail'))
      }
    } finally {
      if (sequence === requestSequence) loading.value = false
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
