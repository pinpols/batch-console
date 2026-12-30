<template>
  <div class="outbox-events-panel">
    <ListPageQueryBar
      :filter-busy="queryActionBusy"
      :refresh-busy="loading"
      :disabled="loading"
      @search="onSearch"
      @reset="onReset"
      @refresh="() => runRefresh(loadEvents)"
    >
      <el-form-item :label="t('observability.outboxKeywordLabel')">
        <el-input
          v-model="keywordDraft"
          class="query-w-220"
          clearable
          :placeholder="t('observability.outboxEventsKeywordPlaceholder')"
        />
      </el-form-item>
      <el-form-item :label="t('observability.outboxStatusLabel')">
        <el-select
          v-model="statusesDraft"
          class="query-w-220"
          multiple
          collapse-tags
          collapse-tags-tooltip
          clearable
          :placeholder="t('observability.outboxEventsStatusPlaceholder')"
        >
          <el-option
            v-for="opt in publishStatusOptions"
            :key="opt.value"
            :label="opt.label"
            :value="opt.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item :label="t('observability.outboxRetryCoverageLabel')">
        <el-select
          v-model="retryCoverageDraft"
          class="query-w-160"
          clearable
          :placeholder="t('common.all')"
        >
          <el-option value="NO_RETRY" :label="t('observability.outboxFilterNoRetry')" />
          <el-option value="HAS_RETRY" :label="t('observability.outboxFilterHasRetry')" />
        </el-select>
      </el-form-item>
    </ListPageQueryBar>

    <ActiveFilterBar
      v-if="activeFilterChips.length"
      :items="activeFilterChips"
      @remove="onRemoveFilterChip"
    />

    <BulkActionBar
      v-if="canMutateConfig"
      :count="bulk.count.value"
      :running="bulk.running.value"
      @clear="bulk.clear"
    >
      <template #default="{ running }">
        <el-button
          size="small"
          type="warning"
          plain
          :loading="running"
          :disabled="writesFrozen"
          @click="onBulkRepublish"
        >
          {{ t('observability.outboxBulkRepublish') }}
        </el-button>
      </template>
    </BulkActionBar>

    <ProTable
      ref="tableRef"
      auto-fill-height
      :data="rows"
      :loading="tableBlocking"
      :total="total"
      v-model:page="page"
      v-model:page-size="pageSize"
      :error="loadError"
      :on-retry="loadEvents"
      @change="loadEvents"
      @selection-change="bulk.onSelectionChange"
    >
      <template #empty>
        <EmptyState
          :variant="hasActiveFilters ? 'filter-empty' : 'empty'"
          :title="t('observability.outboxEmptyTitle')"
          :description="t('observability.outboxEventsEmptyDescription')"
        >
          <template v-if="hasActiveFilters" #action>
            <el-button plain @click="onReset">{{ t('common.reset') }}</el-button>
          </template>
        </EmptyState>
      </template>
      <el-table-column
        v-if="canMutateConfig"
        type="selection"
        width="44"
        :selectable="isEventRepublishable"
      />
      <el-table-column prop="id" :label="t('observability.outboxEventId')" width="112">
        <template #default="{ row }">
          <CopyableText v-if="row.id != null" :text="String(row.id)" class="mono" />
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
      <el-table-column
        prop="eventType"
        :label="t('observability.outboxColEventType')"
        width="168"
      />
      <el-table-column prop="eventKey" :label="t('observability.outboxColKey')" min-width="180">
        <template #default="{ row }">
          <CopyableText v-if="row.eventKey" :text="String(row.eventKey)" :copyable="false" />
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
      <el-table-column prop="publishStatus" :label="t('observability.outboxColStatus')" width="148">
        <template #default="{ row }">
          <span class="cell-inline-pair">
            <StatusTag :value="String(row.publishStatus ?? '')" category="outboxPublishStatus" />
            <span v-if="row.publishAttempt" class="cell-inline-pair__sub mono"
              >×{{ row.publishAttempt }}</span
            >
          </span>
        </template>
      </el-table-column>
      <el-table-column
        prop="retryRecordCount"
        :label="t('observability.outboxColRetryCoverage')"
        width="156"
      >
        <template #default="{ row }">
          <el-tag v-if="!row.retryRecordCount" size="small" effect="plain" type="warning">
            {{ t('observability.outboxNoRetryRecord') }}
          </el-tag>
          <span v-else class="cell-inline-pair">
            <span class="mono">{{
              t('observability.outboxRetryCountBadge', { n: row.retryRecordCount })
            }}</span>
            <StatusTag
              v-if="row.latestRetryStatus"
              :value="String(row.latestRetryStatus)"
              category="outboxPublishStatus"
            />
          </span>
        </template>
      </el-table-column>
      <DatetimeColumn
        prop="nextPublishAt"
        :label="t('observability.outboxColNextPublish')"
        width="164"
      />
      <el-table-column :label="t('observability.outboxColActions')" width="168" fixed="right">
        <template #default="{ row }">
          <div class="table-actions">
            <el-button
              size="small"
              plain
              type="primary"
              :icon="Eye"
              @click="emit('detail', row as ConsoleOutboxEventResponse)"
            >
              {{ t('observability.outboxActionDetail') }}
            </el-button>
            <el-button
              v-if="canMutateConfig && isEventRepublishable(row as ConsoleOutboxEventResponse)"
              size="small"
              plain
              type="warning"
              :loading="singleRepublishingId === row.id"
              :disabled="writesFrozen || bulk.running.value"
              @click="onSingleRepublish(row as ConsoleOutboxEventResponse)"
            >
              {{ t('observability.outboxActionRepublish') }}
            </el-button>
          </div>
        </template>
      </el-table-column>
    </ProTable>
  </div>
</template>

<script setup lang="ts">
  /**
   * 服务端驱动的 Outbox 事件核对与补发面板（FE-IA-1228-02 ②）。
   * 直接查询 batch.outbox_event（支持多状态与 hasRetryRecord=false 无重试记录场景），
   * 以事件主表为单一数据源（每事件一行），完全替代诊断页手输 ID 补发。
   */
  import { computed, onMounted, ref, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { Eye } from '@lucide/vue'
  import {
    queryOutboxEventsPage,
    type ConsoleOutboxEventResponse,
    type OutboxEventFilters,
  } from '@/api/observabilityQueries'
  import { republishOutbox } from '@/api/ops'
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import { useBulkSelection } from '@/composables/useBulkSelection'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { usePermission } from '@/composables/usePermission'
  import { useRouteOwnership } from '@/composables/useRouteOwnership'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantStore } from '@/stores/tenant'
  import ActiveFilterBar, { type ActiveFilterChip } from '@/components/common/ActiveFilterBar.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import BulkActionBar from '@/components/table/BulkActionBar.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import ProTable from '@/components/table/ProTable.vue'

  const KNOWN_PUBLISH_STATUSES = ['FAILED', 'GIVE_UP', 'NEW', 'PUBLISHING', 'PUBLISHED'] as const
  const KNOWN_PUBLISH_STATUS_SET = new Set<string>(KNOWN_PUBLISH_STATUSES)

  const props = defineProps<{
    active: boolean
  }>()

  const emit = defineEmits<{
    detail: [row: ConsoleOutboxEventResponse]
    loaded: [summary: { total: number }]
  }>()

  const { t, te } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()
  const tenant = useTenantStore()
  const auth = useAuthStore()
  const { canMutateConfig } = usePermission()
  const { writesFrozen } = useWriteAvailability()
  const readScope = useTenantRequestScope()
  const actionScope = useTenantRequestScope()
  const { isOwnedRouteActive, isOwnedActive } = useRouteOwnership(route, '/observability/outbox')

  type RetryCoverageFilter = '' | 'NO_RETRY' | 'HAS_RETRY'

  function parseStatusList(raw: unknown): string[] {
    if (typeof raw !== 'string') return []
    const unique = new Set(
      raw
        .split(',')
        .map((item) => item.trim().toUpperCase())
        .filter((status) => KNOWN_PUBLISH_STATUS_SET.has(status)),
    )
    return Array.from(unique)
  }

  function parseRetryCoverage(raw: unknown): RetryCoverageFilter {
    if (raw === 'false') return 'NO_RETRY'
    if (raw === 'true') return 'HAS_RETRY'
    return ''
  }

  function parsePositiveInt(raw: unknown, fallback: number): number {
    const parsed = Number(raw)
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback
  }

  const fromEventsRoute = props.active && route.query.tab === 'events'
  const loading = ref(false)
  const loadError = ref<unknown>(null)
  const rows = ref<ConsoleOutboxEventResponse[]>([])
  const total = ref(0)
  const page = ref(fromEventsRoute ? parsePositiveInt(route.query.page, 1) : 1)
  const pageSize = ref(fromEventsRoute ? parsePositiveInt(route.query.pageSize, 15) : 15)
  const singleRepublishingId = ref<number | null>(null)

  const initialStatuses = fromEventsRoute ? parseStatusList(route.query.status) : []
  const initialKeyword =
    fromEventsRoute && typeof route.query.keyword === 'string'
      ? route.query.keyword.trim()
      : fromEventsRoute && typeof route.query.traceId === 'string'
        ? route.query.traceId.trim()
        : ''
  const initialCoverage = fromEventsRoute ? parseRetryCoverage(route.query.hasRetryRecord) : ''

  const keywordDraft = ref(initialKeyword)
  const statusesDraft = ref<string[]>(initialStatuses)
  const retryCoverageDraft = ref<RetryCoverageFilter>(initialCoverage)

  const keywordApplied = ref(initialKeyword)
  const statusesApplied = ref<string[]>(initialStatuses)
  const retryCoverageApplied = ref<RetryCoverageFilter>(initialCoverage)

  const {
    filterBusy: queryActionBusy,
    tableBlocking,
    runSearch,
    runReset,
    runRefresh,
  } = useListFilterFeedback(loading)

  const publishStatusOptions = computed(() =>
    KNOWN_PUBLISH_STATUSES.map((code) => {
      const key = `enum.outboxPublishStatus.${code}`
      return { value: code, label: te(key) ? t(key) : code }
    }),
  )

  const activeFilterChips = computed<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = []
    if (statusesApplied.value.length > 0) {
      const labels = statusesApplied.value.map((code) => {
        const key = `enum.outboxPublishStatus.${code}`
        return te(key) ? t(key) : code
      })
      chips.push({
        key: 'status',
        label: `${t('observability.outboxColStatus')}: ${labels.join(' / ')}`,
        type: 'warning',
      })
    }
    if (retryCoverageApplied.value === 'NO_RETRY') {
      chips.push({
        key: 'hasRetryRecord',
        label: t('observability.outboxFilterNoRetry'),
        type: 'info',
      })
    } else if (retryCoverageApplied.value === 'HAS_RETRY') {
      chips.push({
        key: 'hasRetryRecord',
        label: t('observability.outboxFilterHasRetry'),
        type: 'info',
      })
    }
    return chips
  })

  const hasActiveFilters = computed(
    () =>
      Boolean(keywordApplied.value) ||
      statusesApplied.value.length > 0 ||
      Boolean(retryCoverageApplied.value),
  )

  function isEventRepublishable(row: ConsoleOutboxEventResponse): boolean {
    if (typeof row.id !== 'number') return false
    if (typeof row.republishable === 'boolean') return row.republishable
    const status = String(row.publishStatus ?? '').toUpperCase()
    return status === 'FAILED' || status === 'GIVE_UP'
  }

  const tableRef = ref<{ clearSelection?: () => void } | null>(null)
  const bulk = useBulkSelection<ConsoleOutboxEventResponse>()
  onMounted(() => bulk.bindTable(tableRef.value))

  function buildFilters(): OutboxEventFilters {
    const filters: OutboxEventFilters = {}
    const kw = keywordApplied.value.trim()
    if (kw) filters.keyword = kw
    if (statusesApplied.value.length === 1) {
      filters.publishStatus = statusesApplied.value[0]
    } else if (statusesApplied.value.length > 1) {
      filters.publishStatuses = statusesApplied.value.join(',')
    }
    if (retryCoverageApplied.value === 'NO_RETRY') filters.hasRetryRecord = false
    else if (retryCoverageApplied.value === 'HAS_RETRY') filters.hasRetryRecord = true
    return filters
  }

  let lastRouteSig = ''

  function tenantScopeKey(): string {
    return typeof tenant.revision === 'number' ? `rev:${tenant.revision}` : `id:${tenant.tenantId}`
  }

  function routeFilterSignature(
    statuses: readonly string[],
    coverage: RetryCoverageFilter,
    keyword: string,
  ): string {
    return `${tenantScopeKey()}|${statuses.join(',')}|${coverage}|${keyword}`
  }

  function syncUrl() {
    if (!props.active || !isOwnedRouteActive() || typeof router.replace !== 'function') return
    const query: Record<string, string> = { tab: 'events' }
    if (statusesApplied.value.length > 0) query.status = statusesApplied.value.join(',')
    if (keywordApplied.value.trim()) query.keyword = keywordApplied.value.trim()
    if (retryCoverageApplied.value === 'NO_RETRY') query.hasRetryRecord = 'false'
    else if (retryCoverageApplied.value === 'HAS_RETRY') query.hasRetryRecord = 'true'
    if (page.value > 1) query.page = String(page.value)
    if (pageSize.value !== 15) query.pageSize = String(pageSize.value)
    lastRouteSig = routeFilterSignature(
      statusesApplied.value,
      retryCoverageApplied.value,
      keywordApplied.value.trim(),
    )
    void router.replace({ query })
  }

  async function loadEvents() {
    if (!props.active) return
    const scope = readScope.begin()
    if (!scope.tenantId) {
      loading.value = false
      return
    }
    loading.value = true
    loadError.value = null
    try {
      const result = await queryOutboxEventsPage(
        scope.tenantId,
        page.value,
        pageSize.value,
        buildFilters(),
      )
      if (!readScope.isCurrent(scope)) return
      rows.value = result.items ?? []
      total.value = result.total ?? 0
      bulk.clear()
      emit('loaded', { total: total.value })
    } catch (error) {
      if (readScope.isCurrent(scope)) loadError.value = error
    } finally {
      if (readScope.isCurrent(scope)) loading.value = false
    }
  }

  function onSearch() {
    return runSearch(async () => {
      keywordApplied.value = keywordDraft.value.trim()
      statusesApplied.value = [...statusesDraft.value]
      retryCoverageApplied.value = retryCoverageDraft.value
      page.value = 1
      syncUrl()
      await loadEvents()
    })
  }

  function onReset() {
    return runReset(async () => {
      keywordDraft.value = ''
      statusesDraft.value = []
      retryCoverageDraft.value = ''
      keywordApplied.value = ''
      statusesApplied.value = []
      retryCoverageApplied.value = ''
      page.value = 1
      syncUrl()
      await loadEvents()
    })
  }

  function onRemoveFilterChip(key: string) {
    if (key === 'status') {
      statusesDraft.value = []
      statusesApplied.value = []
    } else if (key === 'hasRetryRecord') {
      retryCoverageDraft.value = ''
      retryCoverageApplied.value = ''
    }
    page.value = 1
    syncUrl()
    void loadEvents()
  }

  async function onSingleRepublish(row: ConsoleOutboxEventResponse) {
    const eventId = row.id
    if (
      typeof eventId !== 'number' ||
      !canMutateConfig.value ||
      writesFrozen.value ||
      !isEventRepublishable(row)
    )
      return
    const scope = actionScope.begin()
    const operator = auth.userInfo?.username
    const isCurrent = () =>
      actionScope.isCurrent(scope) &&
      canMutateConfig.value &&
      !writesFrozen.value &&
      auth.userInfo?.username === operator
    if (!isCurrent()) return
    try {
      await confirmDanger({
        verb: t('observability.outboxActionRepublish'),
        target: `#${eventId} (${row.eventKey || row.eventType || ''})`,
        consequence: t('observability.outboxSingleRepublishConfirm'),
      })
    } catch {
      return
    }
    if (!isCurrent()) return
    singleRepublishingId.value = eventId
    try {
      const result = await republishOutbox(scope.tenantId, [eventId])
      if (!isCurrent()) return
      if (result.resetCount === 1) {
        ElMessage.success(t('observability.outboxSingleRepublishSuccess', { id: eventId }))
      } else {
        ElMessage.error(t('observability.outboxBulkRepublishNone'))
      }
      await loadEvents()
    } finally {
      if (singleRepublishingId.value === eventId) singleRepublishingId.value = null
    }
  }

  async function onBulkRepublish() {
    if (!canMutateConfig.value || writesFrozen.value || bulk.running.value) return
    const scope = actionScope.begin()
    const operator = auth.userInfo?.username
    const isCurrent = () =>
      actionScope.isCurrent(scope) &&
      canMutateConfig.value &&
      !writesFrozen.value &&
      auth.userInfo?.username === operator
    if (!isCurrent()) return
    const seen = new Set<number>()
    const eligible: Array<ConsoleOutboxEventResponse & { id: number }> = []
    for (const row of bulk.selected.value) {
      if (!isEventRepublishable(row) || typeof row.id !== 'number' || seen.has(row.id)) continue
      seen.add(row.id)
      eligible.push(row as ConsoleOutboxEventResponse & { id: number })
    }
    if (!eligible.length) {
      ElMessage.warning(t('observability.outboxBulkRepublishNone'))
      return
    }
    const label = t('observability.outboxBulkRepublish')
    try {
      await confirmDanger({
        verb: label,
        target: '',
        consequence: t('bulk.confirmBody', { label, n: eligible.length }),
      })
    } catch {
      return
    }
    if (!isCurrent()) return
    await bulk.runBulk(
      eligible,
      async (row) => {
        if (!isCurrent()) throw new Error(t('common.cancel'))
        const result = await republishOutbox(scope.tenantId, [row.id])
        if (result.resetCount !== 1) throw new Error(t('observability.outboxBulkRepublishNone'))
      },
      { actionLabel: label, isCurrent },
    )
    if (isCurrent()) void loadEvents()
  }

  watch(
    () =>
      [
        props.active,
        isOwnedActive.value,
        tenant.tenantId,
        tenant.revision,
        tenant.tenantSwitching,
        Boolean(tenant.tenantSwitchError),
        route.query.tab,
        route.query.status,
        route.query.hasRetryRecord,
        route.query.keyword,
        route.query.traceId,
      ] as const,
    ([
      active,
      ownedActive,
      tenantId,
      _revision,
      switching,
      hasAuthError,
      tabQ,
      statusQ,
      hasRetryQ,
      keywordQ,
      traceQ,
    ]) => {
      if (!active || !ownedActive) return
      if (tabQ !== 'events') {
        const currentSig = routeFilterSignature(
          statusesApplied.value,
          retryCoverageApplied.value,
          keywordApplied.value,
        )
        const alreadyLoaded = lastRouteSig === currentSig
        syncUrl()
        if (!tenantId || switching || hasAuthError) {
          lastRouteSig = ''
          return
        }
        if (!alreadyLoaded) {
          void loadEvents()
        }
        return
      }
      if (!tenantId || switching || hasAuthError) return
      const nextStatuses = parseStatusList(statusQ)
      const nextCoverage = parseRetryCoverage(hasRetryQ)
      const nextKeyword =
        typeof keywordQ === 'string'
          ? keywordQ.trim()
          : typeof traceQ === 'string'
            ? traceQ.trim()
            : ''
      const nextSig = routeFilterSignature(nextStatuses, nextCoverage, nextKeyword)
      if (nextSig === lastRouteSig) return
      lastRouteSig = nextSig
      const changed =
        nextStatuses.join(',') !== statusesApplied.value.join(',') ||
        nextCoverage !== retryCoverageApplied.value ||
        nextKeyword !== keywordApplied.value
      if (changed) {
        statusesDraft.value = nextStatuses
        statusesApplied.value = nextStatuses
        retryCoverageDraft.value = nextCoverage
        retryCoverageApplied.value = nextCoverage
        keywordDraft.value = nextKeyword
        keywordApplied.value = nextKeyword
        page.value = 1
      }
      void loadEvents()
    },
    { immediate: true },
  )

  watch(
    () => tenant.tenantId,
    (nextTenantId, prevTenantId) => {
      // 切租户时清除原租户对象级关键字（如事件 ID / Trace ID），保留通用状态筛选并重新加载
      keywordDraft.value = ''
      keywordApplied.value = ''
      lastRouteSig = ''
      rows.value = []
      total.value = 0
      page.value = 1
      loading.value = false
      loadError.value = null
      bulk.clear()
      if (
        prevTenantId &&
        nextTenantId !== prevTenantId &&
        props.active &&
        isOwnedRouteActive() &&
        (route.query.keyword || route.query.traceId)
      ) {
        syncUrl()
        lastRouteSig = ''
      }
    },
    { flush: 'sync' },
  )

  defineExpose({ loadEvents })
</script>
