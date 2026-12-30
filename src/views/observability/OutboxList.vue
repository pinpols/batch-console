<template>
  <PageContainer>
    <div class="workspace-card">
      <div class="workspace-card__body">
        <div class="hub-tabs-shell hub-tabs-shell--wide-actions">
          <div class="hub-tabs-shell__actions">
            <div class="ob-stat">
              <span class="ob-stat__dot" />
              <span class="ob-stat__label">{{ t('observability.outboxStatSuccess') }}</span>
              <span class="ob-stat__value">{{ fmtNumber(successCount) }}</span>
            </div>
            <template v-if="tab !== 'events'">
              <OpsListToolbar
                :status="activeLive.status.value"
                :last-refreshed-at="activeLive.lastRefreshedAt.value"
              />
              <SavedFiltersMenu :handle="savedFilters" />
              <ExportCenterLink
                :report="tab === 'retry' ? 'outbox-retries' : 'outbox-deliveries'"
              />
            </template>
          </div>
          <el-tabs v-model="outboxSegmentValue" class="pill-tabs pill-tabs--nav-only">
            <el-tab-pane v-for="item in obTabs" :key="item.key" :name="item.key">
              <template #label>
                <span class="pill-tab-label">
                  <span>{{ item.label }}</span>
                  <span v-if="item.count !== null" class="pill-tab-count">{{ item.count }}</span>
                </span>
              </template>
            </el-tab-pane>
          </el-tabs>
        </div>

        <div class="workspace-card__panel">
          <OutboxEventsRedeliverPanel
            v-if="tab === 'events'"
            :active="tab === 'events'"
            @detail="(row) => openDetail('event', row)"
            @loaded="onEventsLoaded"
          />
          <template v-else>
            <ListPageQueryBar
              :filter-busy="queryActionBusy"
              :refresh-busy="loading"
              :disabled="loading"
              @search="onActiveSearch"
              @reset="onActiveReset"
              @refresh="() => runRefresh(loadTab)"
            >
              <template v-if="tab === 'retry'">
                <el-form-item :label="t('observability.outboxKeywordLabel')">
                  <el-input
                    class="query-w-220"
                    v-model="retryKwDraft"
                    clearable
                    :placeholder="t('observability.outboxRetryKeywordPlaceholder')"
                  />
                </el-form-item>
                <el-form-item :label="t('observability.outboxStatusLabel')">
                  <MetaSelect
                    class="query-w-160"
                    v-model="retryStatusDraft"
                    clearable
                    filterable
                    allow-create
                    default-first-option
                    enum-key="outboxPublishStatus"
                    :placeholder="t('observability.outboxRetryStatusPlaceholder')"
                    :options="retryStatusSelectOptions"
                  />
                </el-form-item>
              </template>
              <template v-else>
                <el-form-item :label="t('observability.outboxKeywordLabel')">
                  <el-input
                    class="query-w-220"
                    v-model="deliveryKwDraft"
                    clearable
                    :placeholder="t('observability.outboxDeliveryKeywordPlaceholder')"
                  />
                </el-form-item>
                <el-form-item :label="t('observability.outboxStatusLabel')">
                  <MetaSelect
                    class="query-w-160"
                    v-model="deliveryStatusDraft"
                    clearable
                    filterable
                    allow-create
                    default-first-option
                    enum-key="outboxPublishStatus"
                    :placeholder="t('observability.outboxDeliveryStatusPlaceholder')"
                    :options="deliveryStatusSelectOptions"
                  />
                </el-form-item>
              </template>
            </ListPageQueryBar>

            <!-- 多状态深链回显(OpsSummary「Outbox 重试积压」卡片传 WAITING,RUNNING,FAILED) -->
            <ActiveFilterBar
              v-if="tab === 'retry' && retryMultiStatusLabel"
              :items="[{ key: 'retryStatus', label: retryMultiStatusLabel, type: 'warning' }]"
              @remove="clearRetryMultiStatus"
            />

            <BulkActionBar
              v-if="tab === 'retry' && canMutateConfig"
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

            <div v-show="tab === 'retry'">
              <ProTable
                auto-fill-height
                ref="retryTableRef"
                :data="retryRows"
                :loading="tableBlocking"
                :total="retryTotal"
                v-model:page="retryPage"
                v-model:page-size="retryPageSize"
                @change="onRetryPageChange"
                @selection-change="bulk.onSelectionChange"
                :error="loadError"
                :on-retry="loadTab"
              >
                <template #empty>
                  <EmptyState
                    :variant="hasActiveOutboxFilters ? 'filter-empty' : 'empty'"
                    :title="t('observability.outboxEmptyTitle')"
                    :description="t('observability.outboxRetryEmptyDescription')"
                  >
                    <template v-if="hasActiveOutboxFilters" #action>
                      <el-button plain @click="onRetryReset">{{ t('common.reset') }}</el-button>
                    </template>
                  </EmptyState>
                </template>
                <el-table-column
                  v-if="canMutateConfig"
                  type="selection"
                  width="44"
                  :selectable="isRepublishable"
                />
                <el-table-column
                  prop="eventType"
                  :label="t('observability.outboxColEventType')"
                  width="168"
                />
                <el-table-column
                  prop="eventKey"
                  :label="t('observability.outboxColKey')"
                  min-width="180"
                >
                  <template #default="{ row }">
                    <CopyableText
                      v-if="row.eventKey"
                      :text="String(row.eventKey)"
                      :copyable="false"
                    />
                    <span v-else>{{ row.eventKey }}</span>
                  </template>
                </el-table-column>
                <el-table-column
                  prop="retryStatus"
                  :label="t('observability.outboxColStatus')"
                  width="136"
                >
                  <template #default="{ row }">
                    <span class="cell-inline-pair">
                      <StatusTag
                        :value="String(row.retryStatus ?? '')"
                        category="outboxPublishStatus"
                      />
                      <span v-if="row.retryCount" class="cell-inline-pair__sub mono"
                        >×{{ row.retryCount }}</span
                      >
                    </span>
                  </template>
                </el-table-column>
                <DatetimeColumn
                  prop="nextRetryAt"
                  :label="t('observability.outboxColNextRetry')"
                  width="164"
                />
                <el-table-column
                  :label="t('observability.outboxColActions')"
                  width="104"
                  fixed="right"
                >
                  <template #default="{ row }">
                    <div class="table-actions">
                      <el-button
                        size="small"
                        plain
                        type="primary"
                        :icon="Eye"
                        @click="openDetail('retry', row as ConsoleOutboxRetryLogResponse)"
                      >
                        {{ t('observability.outboxActionDetail') }}
                      </el-button>
                    </div>
                  </template>
                </el-table-column>
              </ProTable>
            </div>
            <div v-show="tab === 'delivery'">
              <ProTable
                auto-fill-height
                :data="deliveryRows"
                :loading="tableBlocking"
                :total="deliveryTotal"
                v-model:page="deliveryPage"
                v-model:page-size="deliveryPageSize"
                @change="onDeliveryPageChange"
                :error="loadError"
                :on-retry="loadTab"
              >
                <template #empty>
                  <EmptyState
                    :variant="hasActiveOutboxFilters ? 'filter-empty' : 'empty'"
                    :title="t('observability.outboxEmptyTitle')"
                    :description="t('observability.outboxDeliveryEmptyDescription')"
                  >
                    <template v-if="hasActiveOutboxFilters" #action>
                      <el-button plain @click="onDeliveryReset">{{ t('common.reset') }}</el-button>
                    </template>
                  </EmptyState>
                </template>
                <el-table-column
                  prop="eventType"
                  :label="t('observability.outboxColEventType')"
                  width="168"
                />
                <el-table-column
                  prop="eventKey"
                  :label="t('observability.outboxColKey')"
                  min-width="176"
                >
                  <template #default="{ row }">
                    <CopyableText
                      v-if="row.eventKey"
                      :text="String(row.eventKey)"
                      :copyable="false"
                    />
                    <span v-else>{{ row.eventKey }}</span>
                  </template>
                </el-table-column>
                <el-table-column
                  prop="deliveryStatus"
                  :label="t('observability.outboxColStatus')"
                  width="136"
                >
                  <template #default="{ row }">
                    <span class="cell-inline-pair">
                      <StatusTag
                        :value="String(row.deliveryStatus ?? '')"
                        category="outboxPublishStatus"
                      />
                      <span v-if="row.deliveryAttempt" class="cell-inline-pair__sub mono"
                        >×{{ row.deliveryAttempt }}</span
                      >
                    </span>
                  </template>
                </el-table-column>
                <el-table-column
                  prop="errorMessage"
                  :label="t('observability.outboxColError')"
                  min-width="180"
                >
                  <template #default="{ row }">
                    <CopyableText
                      v-if="row.errorMessage"
                      :text="String(row.errorMessage)"
                      :copyable="false"
                    />
                    <span v-else>{{ row.errorMessage }}</span>
                  </template>
                </el-table-column>
                <DatetimeColumn
                  prop="updatedAt"
                  :label="t('observability.outboxColUpdated')"
                  width="164"
                />
                <el-table-column
                  :label="t('observability.outboxColActions')"
                  width="104"
                  fixed="right"
                >
                  <template #default="{ row }">
                    <div class="table-actions">
                      <el-button
                        size="small"
                        plain
                        type="primary"
                        :icon="Eye"
                        @click="openDetail('delivery', row as ConsoleOutboxDeliveryLogResponse)"
                      >
                        {{ t('observability.outboxActionDetail') }}
                      </el-button>
                    </div>
                  </template>
                </el-table-column>
              </ProTable>
            </div>
          </template>
        </div>
      </div>
    </div>

    <DetailDrawer v-model:visible="detailVisible" :title="detailTitle" :raw="detailRow">
      <OutboxRecordSummary v-if="detailRow" :kind="detailKind" :row="detailRow" />
    </DetailDrawer>
  </PageContainer>
</template>

<script setup lang="ts">
  import { Eye } from '@lucide/vue'
  import { computed, ref, watch, onMounted, onActivated } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import {
    queryOutboxDeliveriesPage,
    queryOutboxRetriesPage,
    type ConsoleOutboxEventResponse,
  } from '@/api/observabilityQueries'
  import { getOutboxStats, republishOutbox } from '@/api/ops'

  const { t, te } = useI18n({ useScope: 'global' })
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useRouteOwnership } from '@/composables/useRouteOwnership'
  import { useSseAutoReload } from '@/composables/useSseAutoReload'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { usePermission } from '@/composables/usePermission'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { useAuthStore } from '@/stores/auth'
  import { useSavedFilters } from '@/composables/useSavedFilters'
  import SavedFiltersMenu from '@/components/table/SavedFiltersMenu.vue'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import PageContainer from '@/components/common/PageContainer.vue'
  import ExportCenterLink from '@/components/common/ExportCenterLink.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import ActiveFilterBar from '@/components/common/ActiveFilterBar.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import OpsListToolbar from '@/components/table/OpsListToolbar.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import OutboxRecordSummary from './OutboxRecordSummary.vue'
  import OutboxEventsRedeliverPanel from './components/OutboxEventsRedeliverPanel.vue'
  import BulkActionBar from '@/components/table/BulkActionBar.vue'
  import { useBulkSelection } from '@/composables/useBulkSelection'
  import { fmtNumber } from '@/utils/number'
  import type {
    ConsoleOutboxDeliveryLogResponse,
    ConsoleOutboxRetryLogResponse,
  } from '@/types/console-api'
  import { trimmedText } from '@/utils/trimmedText'

  const tenant = useTenantStore()
  const auth = useAuthStore()
  const { canMutateConfig } = usePermission()
  const { writesFrozen } = useWriteAvailability()
  const readScope = useTenantRequestScope()
  const actionScope = useTenantRequestScope()
  const route = useRoute()
  const router = useRouter()
  const { isOwnedRouteActive, isOwnedActive } = useRouteOwnership(route, '/observability/outbox')
  type OutboxTabKey = 'events' | 'retry' | 'delivery'
  function resolveOutboxTab(raw: unknown): OutboxTabKey {
    if (raw === 'events') return 'events'
    if (raw === 'delivery') return 'delivery'
    return 'retry'
  }
  const tab = ref<OutboxTabKey>(resolveOutboxTab(route.query.tab))
  const eventsTotal = ref(0)
  const eventsLoaded = ref(false)
  const loading = ref(false)
  const loadError = ref<unknown>(null)
  const {
    filterBusy: queryActionBusy,
    tableBlocking,
    runSearch,
    runReset,
    runRefresh,
  } = useListFilterFeedback(loading)

  const deliveredTotal = ref(0)
  // 各 tab 是否已拉过数据:未拉过时 tab 计数不显示(0 会误导)
  const retryLoaded = ref(false)
  const deliveryLoaded = ref(false)

  const detailVisible = ref(false)
  const detailKind = ref<'event' | 'retry' | 'delivery'>('retry')
  const detailRow = ref<
    | ConsoleOutboxEventResponse
    | ConsoleOutboxRetryLogResponse
    | ConsoleOutboxDeliveryLogResponse
    | null
  >(null)
  const detailTitle = computed(() =>
    detailKind.value === 'event'
      ? t('observability.outboxEventDetailTitle')
      : detailKind.value === 'retry'
        ? t('observability.outboxRetryDetailTitle')
        : t('observability.outboxDeliveryDetailTitle'),
  )
  function openDetail(
    kind: 'event' | 'retry' | 'delivery',
    row:
      ConsoleOutboxEventResponse | ConsoleOutboxRetryLogResponse | ConsoleOutboxDeliveryLogResponse,
  ) {
    detailKind.value = kind
    detailRow.value = row
    detailVisible.value = true
  }
  function onEventsLoaded(summary: { total: number }) {
    eventsTotal.value = summary.total
    eventsLoaded.value = true
    if (tab.value === 'events') {
      void loadTab().catch(() => {
        /* 统计请求与页签切换共用租户校验和错误状态。 */
      })
    }
  }

  const retryRows = ref<ConsoleOutboxRetryLogResponse[]>([])
  const retryTotal = ref(0)
  const retryPage = ref(1)
  const retryPageSize = ref(15)
  const initialTrace = typeof route.query.traceId === 'string' ? route.query.traceId.trim() : ''
  const initialRetryStatus = tab.value === 'retry' ? String(route.query.status ?? '').trim() : ''
  const retryKwDraft = ref(tab.value === 'retry' ? initialTrace : '')
  const retryStatusDraft = ref(initialRetryStatus.includes(',') ? '' : initialRetryStatus)
  const retryKwApplied = ref(tab.value === 'retry' ? initialTrace : '')
  const retryStatusApplied = ref(initialRetryStatus)

  const retryMultiStatusLabel = computed(() => {
    const raw = trimmedText(retryStatusApplied.value)
    if (!raw.includes(',')) return ''
    const parts = raw
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)
      .map((code) => {
        const key = `enum.outboxPublishStatus.${code}`
        return te(key) ? t(key) : code
      })
    return parts.length ? `${t('observability.outboxColStatus')}: ${parts.join(' / ')}` : ''
  })

  function clearRetryMultiStatus() {
    retryStatusDraft.value = ''
    retryStatusApplied.value = ''
    retryPage.value = 1
    lastRouteStatus = ''
    void loadTab()
  }

  // ── 批量操作:多选 + 批量重投(仅未发布/可重试的 outbox 事件)──────────────
  const retryTableRef = ref<{ clearSelection?: () => void } | null>(null)
  const bulk = useBulkSelection<ConsoleOutboxRetryLogResponse>()
  onMounted(() => bulk.bindTable(retryTableRef.value))
  // 这是重试日志状态，实际事件是否仍可重置由服务端判定。
  function isRepublishable(row: ConsoleOutboxRetryLogResponse) {
    return row.retryStatus === 'FAILED' || row.retryStatus === 'EXHAUSTED'
  }

  async function onBulkRepublish() {
    if (!canMutateConfig.value || bulk.running.value) return
    const scope = actionScope.begin()
    const operator = auth.userInfo?.username
    const isCurrent = () =>
      actionScope.isCurrent(scope) && canMutateConfig.value && auth.userInfo?.username === operator
    if (!isCurrent()) return
    const eligible = bulk.selected.value.filter(isRepublishable)
    if (!eligible.length) {
      ElMessage.warning(t('observability.outboxBulkRepublishNone'))
      return
    }
    // 同一事件可能存在多条重试日志（如 FAILED + EXHAUSTED），按租户 + 事件 ID 去重，避免重复发起补发请求
    const seenEventKeys = new Set<string>()
    const uniqueEvents: ConsoleOutboxRetryLogResponse[] = []
    for (const row of eligible) {
      const eventId = row.outboxEventId
      if (eventId === undefined || eventId === null || String(eventId).trim() === '') continue
      const key = `${scope.tenantId}::${String(eventId)}`
      if (seenEventKeys.has(key)) continue
      seenEventKeys.add(key)
      uniqueEvents.push(row)
    }
    if (!uniqueEvents.length) {
      ElMessage.warning(t('observability.outboxBulkRepublishNone'))
      return
    }
    const label = t('observability.outboxBulkRepublish')
    const consequence =
      eligible.length !== uniqueEvents.length
        ? t('observability.outboxBulkRepublishDedupConfirm', {
            rows: eligible.length,
            events: uniqueEvents.length,
          })
        : t('bulk.confirmBody', { label, n: uniqueEvents.length })
    try {
      await confirmDanger({
        verb: label,
        target: '',
        consequence,
      })
    } catch {
      return
    }
    if (!isCurrent()) return
    await bulk.runBulk(
      uniqueEvents,
      async (row) => {
        const stillEligible = retryRows.value.some(
          (item) => item.outboxEventId === row.outboxEventId && isRepublishable(item),
        )
        if (!isCurrent() || !stillEligible) throw new Error(t('common.cancel'))
        const result = await republishOutbox(scope.tenantId, [row.outboxEventId])
        if (result.resetCount !== 1) throw new Error(t('observability.outboxBulkRepublishNone'))
      },
      { actionLabel: label, isCurrent },
    )
    if (isCurrent()) void loadTab()
  }

  const deliveryRows = ref<ConsoleOutboxDeliveryLogResponse[]>([])
  const deliveryTotal = ref(0)
  const deliveryPage = ref(1)
  const deliveryPageSize = ref(15)
  const deliveryKwDraft = ref(tab.value === 'delivery' ? initialTrace : '')
  const deliveryStatusDraft = ref(tab.value === 'delivery' ? String(route.query.status ?? '') : '')
  const deliveryKwApplied = ref(tab.value === 'delivery' ? initialTrace : '')
  const deliveryStatusApplied = ref(deliveryStatusDraft.value)

  const { data: metaEnums } = useConsoleMetaEnumsQuery()

  const retryStatusSelectOptions = computed(() =>
    pickMetaEnumGroup(metaEnums.value, 'outboxPublishStatus'),
  )

  const deliveryStatusSelectOptions = computed(() =>
    pickMetaEnumGroup(metaEnums.value, 'outboxPublishStatus'),
  )

  function onRetrySearch() {
    return runSearch(async () => {
      retryKwApplied.value = retryKwDraft.value.trim()
      retryStatusApplied.value = trimmedText(retryStatusDraft.value)
      retryPage.value = 1
      await loadTab()
    })
  }

  function onRetryReset() {
    return runReset(async () => {
      retryKwDraft.value = ''
      retryStatusDraft.value = ''
      retryKwApplied.value = ''
      retryStatusApplied.value = ''
      retryPage.value = 1
      lastRouteStatus = ''
      lastRouteTrace = ''
      syncFiltersToUrl()
      await loadTab()
    })
  }

  function onDeliverySearch() {
    return runSearch(async () => {
      deliveryKwApplied.value = deliveryKwDraft.value.trim()
      deliveryStatusApplied.value = trimmedText(deliveryStatusDraft.value)
      deliveryPage.value = 1
      await loadTab()
    })
  }

  function onDeliveryReset() {
    return runReset(async () => {
      deliveryKwDraft.value = ''
      deliveryStatusDraft.value = ''
      deliveryKwApplied.value = ''
      deliveryStatusApplied.value = ''
      deliveryPage.value = 1
      lastRouteStatus = ''
      lastRouteTrace = ''
      syncFiltersToUrl()
      await loadTab()
    })
  }

  function onActiveSearch() {
    return tab.value === 'retry' ? onRetrySearch() : onDeliverySearch()
  }

  function onActiveReset() {
    return tab.value === 'retry' ? onRetryReset() : onDeliveryReset()
  }

  const savedFilters = useSavedFilters({
    pageKey: 'outbox',
    userId: () => auth.userInfo?.userId,
    tenantId: () => tenant.tenantId,
    getCurrent: () => ({
      tab: tab.value,
      retryKw: retryKwDraft.value,
      retryStatus: retryStatusDraft.value,
      deliveryKw: deliveryKwDraft.value,
      deliveryStatus: deliveryStatusDraft.value,
    }),
    apply: (snap) => {
      if (snap.tab === 'retry' || snap.tab === 'delivery') tab.value = snap.tab
      retryKwDraft.value = snap.retryKw ?? ''
      retryStatusDraft.value = snap.retryStatus ?? ''
      deliveryKwDraft.value = snap.deliveryKw ?? ''
      deliveryStatusDraft.value = snap.deliveryStatus ?? ''
      void onActiveSearch()
    },
  })

  const hasActiveOutboxFilters = computed(() =>
    tab.value === 'retry'
      ? !!(retryKwApplied.value || retryStatusApplied.value)
      : !!(deliveryKwApplied.value || deliveryStatusApplied.value),
  )

  function onRetryPageChange() {
    return loadTab()
  }

  function onDeliveryPageChange() {
    return loadTab()
  }

  function parseDeliveredTotal(value: unknown) {
    const rows = (value as { statusBreakdown?: Array<Record<string, unknown>> })?.statusBreakdown
    if (!Array.isArray(rows)) return 0
    return rows.reduce((total, row) => {
      const status = String(row.publishStatus ?? '')
      if (!OUTBOX_SUCCESS_STATUSES.includes(status)) return total
      const deliveredCount = Number(row.count ?? 0)
      return total + deliveredCount
    }, 0)
  }

  async function loadTab() {
    const scope = readScope.begin()
    const targetTab = tab.value
    const isCurrent = () => readScope.isCurrent(scope) && tab.value === targetTab
    if (!scope.tenantId) {
      loading.value = false
      return
    }
    loading.value = true
    loadError.value = null
    try {
      if (targetTab === 'events') {
        const outboxStats = await getOutboxStats(scope.tenantId)
        if (!isCurrent()) return
        deliveredTotal.value = parseDeliveredTotal(outboxStats)
        return
      }
      if (targetTab === 'retry') {
        const rawRetryStatus = trimmedText(retryStatusApplied.value)
        const isMultiRetryStatus = rawRetryStatus.includes(',')
        const keyword = retryKwApplied.value.trim()
        // BE-IA-1228-01：多状态（retryStatuses）与 keyword 全部服务端过滤分页，消除 4,000 行截断。
        const filters = {
          ...(keyword ? { keyword } : {}),
          retryStatus: rawRetryStatus && !isMultiRetryStatus ? rawRetryStatus : undefined,
          retryStatuses: isMultiRetryStatus ? rawRetryStatus : undefined,
        }
        const result = await queryOutboxRetriesPage(
          scope.tenantId,
          retryPage.value,
          retryPageSize.value,
          filters,
        )
        if (!isCurrent()) return
        retryRows.value = result.items
        retryTotal.value = result.total
        retryLoaded.value = true
      } else {
        const rawDeliveryStatus = trimmedText(deliveryStatusApplied.value)
        const isMultiDeliveryStatus = rawDeliveryStatus.includes(',')
        const keyword = deliveryKwApplied.value.trim()
        const filters = {
          ...(keyword ? { keyword } : {}),
          deliveryStatus:
            rawDeliveryStatus && !isMultiDeliveryStatus ? rawDeliveryStatus : undefined,
          deliveryStatuses: isMultiDeliveryStatus ? rawDeliveryStatus : undefined,
        }
        const result = await queryOutboxDeliveriesPage(
          scope.tenantId,
          deliveryPage.value,
          deliveryPageSize.value,
          filters,
        )
        if (!isCurrent()) return
        deliveryRows.value = result.items
        deliveryTotal.value = result.total
        deliveryLoaded.value = true
      }
      const outboxStats = await getOutboxStats(scope.tenantId)
      if (!isCurrent()) return
      deliveredTotal.value = parseDeliveredTotal(outboxStats)
      activeLive.value.markRefreshed()
    } catch (error) {
      if (isCurrent()) loadError.value = error
      throw error
    } finally {
      if (isCurrent()) loading.value = false
    }
  }

  watch(
    () => tenant.tenantId,
    () => {
      retryRows.value = []
      deliveryRows.value = []
      retryTotal.value = 0
      deliveryTotal.value = 0
      deliveredTotal.value = 0
      retryLoaded.value = false
      deliveryLoaded.value = false
      eventsTotal.value = 0
      eventsLoaded.value = false
      retryPage.value = 1
      deliveryPage.value = 1
      loading.value = false
      loadError.value = null
      detailVisible.value = false
      detailRow.value = null
      bulk.clear()
    },
    { flush: 'sync' },
  )

  useTenantReload(loadTab)

  watch(tab, () => {
    void loadTab().catch(() => {
      /* 查询错误已保留在表格错误态。 */
    })
  })

  const retryLive = useSseAutoReload({
    domain: 'outbox-retries',
    reload: () => (tab.value === 'retry' ? loadTab() : Promise.resolve()),
    scope: () => tenant.tenantId,
  })

  const deliveryLive = useSseAutoReload({
    domain: 'outbox-deliveries',
    reload: () => (tab.value === 'delivery' ? loadTab() : Promise.resolve()),
    scope: () => tenant.tenantId,
  })

  const activeLive = computed(() => (tab.value === 'retry' ? retryLive : deliveryLive))
  const activeLiveStatus = computed(() => activeLive.value.status.value === 'live')

  // ── 照设计 #outbox:彩点 + mono 计数 pill tab 行(jr-tabs / al-tabs 同款)──────
  const obTabs = computed(
    () =>
      [
        {
          key: 'events',
          tone: 'danger',
          label: t('observability.outboxTabEvents'),
          count: eventsLoaded.value ? eventsTotal.value : null,
        },
        {
          key: 'retry',
          tone: 'warning',
          label: t('observability.outboxTabRetry'),
          count: retryLoaded.value ? retryTotal.value : null,
        },
        {
          key: 'delivery',
          tone: 'info',
          label: t('observability.outboxTabDelivery'),
          count: deliveryLoaded.value ? deliveryTotal.value : null,
        },
      ] as const,
  )

  const outboxSegmentValue = computed({
    get: () => tab.value,
    set: (value: string) => {
      tab.value = resolveOutboxTab(value)
    },
  })

  // 头部「投递成功」统计 pill:从当前 tab 已加载数据里数成功态(dump 的「今日成功」
  // 后端无独立汇总端点,取已加载集合口径)
  const OUTBOX_SUCCESS_STATUSES = ['PUBLISHED', 'SUCCEEDED', 'SUCCESS']
  const successCount = computed(() => deliveredTotal.value)

  // URL state:tab + 当前活动 tab 的 status / page / pageSize round-trip
  function syncFiltersToUrl() {
    if (!isOwnedRouteActive()) return
    if (tab.value === 'events') return
    const params: Record<string, string> = { tab: tab.value }
    if (tab.value === 'retry') {
      if (retryStatusApplied.value) params.status = retryStatusApplied.value
      if (retryPage.value > 1) params.page = String(retryPage.value)
      if (retryPageSize.value !== 15) params.pageSize = String(retryPageSize.value)
    } else {
      if (deliveryStatusApplied.value) params.status = deliveryStatusApplied.value
      if (deliveryPage.value > 1) params.page = String(deliveryPage.value)
      if (deliveryPageSize.value !== 15) params.pageSize = String(deliveryPageSize.value)
    }
    const activeKw =
      tab.value === 'retry' ? retryKwApplied.value.trim() : deliveryKwApplied.value.trim()
    const queryTrace = typeof route.query.traceId === 'string' ? route.query.traceId.trim() : ''
    if (queryTrace && activeKw === queryTrace) {
      params.traceId = queryTrace
    }
    if (typeof route.query.fromTrace === 'string' && route.query.fromTrace.trim()) {
      params.fromTrace = route.query.fromTrace.trim()
    }
    void router.replace({ query: params })
  }

  let lastRouteStatus = String(route.query.status ?? '').trim()
  let lastRouteTrace = initialTrace

  function syncRouteTrace() {
    if (!isOwnedRouteActive() || tenant.tenantSwitching || tenant.tenantSwitchError) return
    const nextTab =
      route.query.tab === 'events'
        ? 'events'
        : route.query.tab === 'delivery'
          ? 'delivery'
          : route.query.tab === 'retry'
            ? 'retry'
            : null
    const tabChanged = Boolean(nextTab && nextTab !== tab.value)
    if (nextTab && nextTab !== tab.value) tab.value = nextTab
    if (tab.value === 'events') return

    let filterChanged = false
    const nextStatus = typeof route.query.status === 'string' ? route.query.status.trim() : ''
    if (tabChanged || nextStatus !== lastRouteStatus) {
      lastRouteStatus = nextStatus
      if (tab.value === 'delivery') {
        if (deliveryStatusApplied.value !== nextStatus) {
          deliveryStatusDraft.value = nextStatus.includes(',') ? '' : nextStatus
          deliveryStatusApplied.value = nextStatus
          deliveryPage.value = 1
          filterChanged = true
        }
      } else if (retryStatusApplied.value !== nextStatus) {
        retryStatusDraft.value = nextStatus.includes(',') ? '' : nextStatus
        retryStatusApplied.value = nextStatus
        retryPage.value = 1
        filterChanged = true
      }
    }

    const nextTrace = typeof route.query.traceId === 'string' ? route.query.traceId.trim() : ''
    if (tabChanged || nextTrace !== lastRouteTrace) {
      lastRouteTrace = nextTrace
      if (tab.value === 'delivery') {
        if (deliveryKwApplied.value !== nextTrace) {
          deliveryKwDraft.value = nextTrace
          deliveryKwApplied.value = nextTrace
          deliveryPage.value = 1
          filterChanged = true
        }
      } else if (retryKwApplied.value !== nextTrace) {
        retryKwDraft.value = nextTrace
        retryKwApplied.value = nextTrace
        retryPage.value = 1
        filterChanged = true
      }
    }
    if (filterChanged && !tabChanged) {
      void loadTab().catch(() => {
        /* 查询错误已保留在表格错误态。 */
      })
    }
  }
  onActivated(syncRouteTrace)
  watch(
    [isOwnedActive, () => route.query.tab, () => route.query.status, () => route.query.traceId],
    syncRouteTrace,
  )
  onMounted(() => {
    const q = route.query
    if (q.page) {
      const p = Number(q.page)
      if (Number.isFinite(p) && p > 0) {
        if (tab.value === 'retry') retryPage.value = p
        else if (tab.value === 'delivery') deliveryPage.value = p
      }
    }
    if (q.pageSize) {
      const ps = Number(q.pageSize)
      if (Number.isFinite(ps) && ps > 0) {
        if (tab.value === 'retry') retryPageSize.value = ps
        else if (tab.value === 'delivery') deliveryPageSize.value = ps
      }
    }
  })
  watch(
    [
      tab,
      retryStatusApplied,
      retryPage,
      retryPageSize,
      deliveryStatusApplied,
      deliveryPage,
      deliveryPageSize,
    ],
    syncFiltersToUrl,
  )
</script>

<style scoped>
  /* ── 照设计 #outbox dump(docs/redesign/proto-outbox.html):
     头部统计 pill / 彩点+mono计数 tab 行(28h/r14,jr-tabs 同款)/ 实时条 ── */
  .ob-stat {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 32px;
    padding: 0 13px;
    border: 1px solid var(--color-border);
    border-radius: 8px;
    background: var(--color-bg-card);
  }

  .ob-stat__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--color-success);
  }

  .ob-stat__label {
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .ob-stat__value {
    font-size: 13px;
    font-weight: 600;
    font-family: var(--font-mono);
    color: var(--color-text-primary);
  }

  .ob-keyword {
    width: min(220px, 20vw);
  }

  .ob-status {
    width: min(168px, 15vw);
  }

  @media (max-width: 720px) {
    .ob-keyword,
    .ob-status {
      width: 100%;
      max-width: none;
    }
  }
</style>
