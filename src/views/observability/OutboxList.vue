<template>
  <PageContainer>
    <!-- 照设计 #outbox:头部统计 pill + 彩点计数 tab 行 + 实时条(proto dump: docs/redesign/proto-outbox.html)。
         dump 的「全部重试」批量钮无后端端点,不做(批量重投走表格多选 BulkActionBar)。 -->
    <PageHeader>
      <template #actions>
        <div class="ob-stat">
          <span class="ob-stat__dot" />
          <span class="ob-stat__label">{{ t('observability.outboxStatSuccess') }}</span>
          <span class="ob-stat__value">{{ fmtNumber(successCount) }}</span>
        </div>
      </template>
    </PageHeader>

    <OpsFilterToolbar
      :filter-busy="queryActionBusy"
      :refresh-busy="loading"
      :disabled="loading"
      @search="onActiveSearch"
      @reset="onActiveReset"
      @refresh="() => runRefresh(loadTab)"
    >
      <template #status>
        <StatusSegment
          v-model="outboxSegmentValue"
          :items="outboxSegmentItems"
          :aria-label="t('observability.outboxStatusLabel')"
        />
      </template>

      <template v-if="tab === 'retry'">
        <el-input
          class="ob-keyword"
          v-model="retryKwDraft"
          clearable
          :placeholder="t('observability.outboxRetryKeywordPlaceholder')"
          @keyup.enter="onRetrySearch"
        />
        <MetaSelect
          class="ob-status"
          v-model="retryStatusDraft"
          clearable
          filterable
          allow-create
          default-first-option
          enum-key="outboxPublishStatus"
          :placeholder="t('observability.outboxRetryStatusPlaceholder')"
          :options="retryStatusSelectOptions"
          @keyup.enter="onRetrySearch"
        />
      </template>
      <template v-else>
        <el-input
          class="ob-keyword"
          v-model="deliveryKwDraft"
          clearable
          :placeholder="t('observability.outboxDeliveryKeywordPlaceholder')"
          @keyup.enter="onDeliverySearch"
        />
        <MetaSelect
          class="ob-status"
          v-model="deliveryStatusDraft"
          clearable
          filterable
          allow-create
          default-first-option
          enum-key="outboxPublishStatus"
          :placeholder="t('observability.outboxDeliveryStatusPlaceholder')"
          :options="deliveryStatusSelectOptions"
          @keyup.enter="onDeliverySearch"
        />
      </template>

      <template #monitor>
        <LiveMonitorBar
          :live="activeLiveStatus"
          :title="t('jobInstanceList.liveTitle')"
          :subtitle="t('jobInstanceList.liveEvery')"
          :last-label="t('jobInstanceList.liveLast')"
          :last-value="lastRefreshText"
        />
      </template>
    </OpsFilterToolbar>

    <!-- 多状态深链回显(OpsSummary「Outbox 重试积压」卡片传 WAITING,RUNNING,FAILED) -->
    <ActiveFilterBar
      v-if="tab === 'retry' && retryMultiStatusLabel"
      :items="[{ key: 'retryStatus', label: retryMultiStatusLabel, type: 'warning' }]"
      @remove="clearRetryMultiStatus"
    />

    <div v-show="tab === 'retry'">
      <ProTable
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
        <template #toolbar>
          <!-- 实时状态已上移到页级 ob-live 条(照 jr-live/al-live 模式),toolbar 只留批量栏 -->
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
                @click="onBulkRepublish"
              >
                {{ t('observability.outboxBulkRepublish') }}
              </el-button>
            </template>
          </BulkActionBar>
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
          width="140"
        />
        <el-table-column
          prop="eventKey"
          :label="t('observability.outboxColKey')"
          min-width="160"
          show-overflow-tooltip
        >
          <template #default="{ row }">
            <CopyableText v-if="row.eventKey" :text="String(row.eventKey)" :copyable="false" />
            <span v-else>{{ row.eventKey }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="retryStatus" :label="t('observability.outboxColStatus')" width="120">
          <template #default="{ row }">
            <StatusTag :value="String(row.retryStatus ?? '')" category="outboxPublishStatus" />
          </template>
        </el-table-column>
        <el-table-column
          prop="retryCount"
          :label="t('observability.outboxColCount')"
          width="70"
          align="right"
        />
        <el-table-column
          prop="retryPolicy"
          :label="t('observability.outboxColPolicy')"
          width="120"
          show-overflow-tooltip
        />
        <DatetimeColumn
          prop="nextRetryAt"
          :label="t('observability.outboxColNextRetry')"
          width="160"
        />
        <el-table-column :label="t('observability.outboxColActions')" width="120" fixed="right">
          <template #default="{ row }">
            <div class="table-actions">
              <el-button
                size="small"
                link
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
          width="140"
        />
        <el-table-column
          prop="eventKey"
          :label="t('observability.outboxColKey')"
          min-width="160"
          show-overflow-tooltip
        >
          <template #default="{ row }">
            <CopyableText v-if="row.eventKey" :text="String(row.eventKey)" :copyable="false" />
            <span v-else>{{ row.eventKey }}</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="deliveryStatus"
          :label="t('observability.outboxColStatus')"
          width="120"
        >
          <template #default="{ row }">
            <StatusTag :value="String(row.deliveryStatus ?? '')" category="outboxPublishStatus" />
          </template>
        </el-table-column>
        <el-table-column
          prop="targetTopic"
          :label="t('observability.outboxColTopic')"
          min-width="140"
          show-overflow-tooltip
        >
          <template #default="{ row }">
            <CopyableText
              v-if="row.targetTopic"
              :text="String(row.targetTopic)"
              :copyable="false"
            />
            <span v-else>{{ row.targetTopic }}</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="deliveryAttempt"
          :label="t('observability.outboxColAttempt')"
          width="70"
          align="right"
        />
        <el-table-column
          prop="errorMessage"
          :label="t('observability.outboxColError')"
          min-width="180"
          show-overflow-tooltip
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
        <DatetimeColumn prop="updatedAt" :label="t('observability.outboxColUpdated')" width="160" />
        <el-table-column :label="t('observability.outboxColActions')" width="120" fixed="right">
          <template #default="{ row }">
            <div class="table-actions">
              <el-button
                size="small"
                link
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

    <DetailDrawer v-model:visible="detailVisible" :title="detailTitle" :raw="detailRow">
      <OutboxRecordSummary v-if="detailRow" :kind="detailKind" :row="detailRow" />
    </DetailDrawer>
  </PageContainer>
</template>

<script setup lang="ts">
  import { Eye } from '@lucide/vue'
  import { computed, ref, watch, onMounted } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import {
    queryOutboxDeliveries,
    queryOutboxDeliveriesPage,
    queryOutboxRetries,
    queryOutboxRetriesPage,
  } from '@/api/observabilityQueries'
  import { getOutboxStats, republishOutbox } from '@/api/ops'

  const { t, te } = useI18n({ useScope: 'global' })
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useSseAutoReload } from '@/composables/useSseAutoReload'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { usePermission } from '@/composables/usePermission'
  import { useAuthStore } from '@/stores/auth'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { toPageResult } from '@/api/adapters'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import PageContainer from '@/components/common/PageContainer.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import ActiveFilterBar from '@/components/common/ActiveFilterBar.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import OpsFilterToolbar from '@/components/table/OpsFilterToolbar.vue'
  import StatusSegment, { type StatusSegmentItem } from '@/components/table/StatusSegment.vue'
  import LiveMonitorBar from '@/components/table/LiveMonitorBar.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import OutboxRecordSummary from './OutboxRecordSummary.vue'
  import BulkActionBar from '@/components/table/BulkActionBar.vue'
  import { useBulkSelection } from '@/composables/useBulkSelection'
  import { fmtNumber } from '@/utils/number'
  import { fmtClockTime } from '@/utils/datetime'
  import type {
    ConsoleOutboxDeliveryLogResponse,
    ConsoleOutboxRetryLogResponse,
  } from '@/types/console-api'
  import { trimmedText } from '@/utils/trimmedText'

  const tenant = useTenantStore()
  const auth = useAuthStore()
  const { canMutateConfig } = usePermission()
  const readScope = useTenantRequestScope()
  const actionScope = useTenantRequestScope()
  const route = useRoute()
  const router = useRouter()
  const tab = ref<'retry' | 'delivery'>(route.query.tab === 'delivery' ? 'delivery' : 'retry')
  const loading = ref(false)
  const loadError = ref<unknown>(null)
  const {
    filterBusy: queryActionBusy,
    tableBlocking,
    runSearch,
    runReset,
    runRefresh,
  } = useListFilterFeedback(loading)

  const retriesAll = ref<ConsoleOutboxRetryLogResponse[]>([])
  const deliveriesAll = ref<ConsoleOutboxDeliveryLogResponse[]>([])
  const deliveredTotal = ref(0)
  // 各 tab 是否已拉过数据:未拉过时 tab 计数不显示(0 会误导)
  const retryLoaded = ref(false)
  const deliveryLoaded = ref(false)

  const detailVisible = ref(false)
  const detailKind = ref<'retry' | 'delivery'>('retry')
  const detailRow = ref<ConsoleOutboxRetryLogResponse | ConsoleOutboxDeliveryLogResponse | null>(
    null,
  )
  const detailTitle = computed(() =>
    detailKind.value === 'retry'
      ? t('observability.outboxRetryDetailTitle')
      : t('observability.outboxDeliveryDetailTitle'),
  )
  function openDetail(
    kind: 'retry' | 'delivery',
    row: ConsoleOutboxRetryLogResponse | ConsoleOutboxDeliveryLogResponse,
  ) {
    detailKind.value = kind
    detailRow.value = row
    detailVisible.value = true
  }

  const retryRows = ref<ConsoleOutboxRetryLogResponse[]>([])
  const retryTotal = ref(0)
  const retryPage = ref(1)
  const retryPageSize = ref(15)
  const initialRetryStatus = tab.value === 'retry' ? String(route.query.status ?? '').trim() : ''
  const retryKwDraft = ref('')
  const retryStatusDraft = ref(initialRetryStatus.includes(',') ? '' : initialRetryStatus)
  const retryKwApplied = ref('')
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
    sliceRetry()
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
        const currentRow = retriesAll.value.find((item) => item.outboxEventId === row.outboxEventId)
        if (!isCurrent() || !currentRow || !isRepublishable(currentRow))
          throw new Error(t('common.cancel'))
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
  const deliveryKwDraft = ref('')
  const deliveryStatusDraft = ref(tab.value === 'delivery' ? String(route.query.status ?? '') : '')
  const deliveryKwApplied = ref('')
  const deliveryStatusApplied = ref(deliveryStatusDraft.value)

  const { data: metaEnums } = useConsoleMetaEnumsQuery()

  const retryStatusSelectOptions = computed(() =>
    pickMetaEnumGroup(metaEnums.value, 'outboxPublishStatus'),
  )

  const deliveryStatusSelectOptions = computed(() =>
    pickMetaEnumGroup(metaEnums.value, 'outboxPublishStatus'),
  )

  const filteredRetries = computed(() => {
    let r = retriesAll.value
    const trimmedKeyword = retryKwApplied.value.trim()
    const k = trimmedKeyword.toLowerCase()
    if (k) {
      r = r.filter(
        (row) =>
          row.eventType?.toLowerCase().includes(k) || row.eventKey?.toLowerCase().includes(k),
      )
    }
    const s = trimmedText(retryStatusApplied.value)
    if (s) {
      // 支持 CSV 多状态深链(如 OpsSummary「Outbox 重试积压」卡片传 WAITING,RUNNING,FAILED)
      const wanted = new Set(
        s
          .split(',')
          .map((item) => item.trim().toUpperCase())
          .filter(Boolean),
      )
      r = r.filter((row) => wanted.has(String(row.retryStatus ?? '').toUpperCase()))
    }
    return r
  })

  const filteredDeliveries = computed(() => {
    let r = deliveriesAll.value
    const trimmedKeyword = deliveryKwApplied.value.trim()
    const k = trimmedKeyword.toLowerCase()
    if (k) {
      r = r.filter(
        (row) =>
          row.eventType?.toLowerCase().includes(k) ||
          row.eventKey?.toLowerCase().includes(k) ||
          String(row.targetTopic ?? '')
            .toLowerCase()
            .includes(k),
      )
    }
    const s = trimmedText(deliveryStatusApplied.value)
    if (s) r = r.filter((row) => String(row.deliveryStatus ?? '') === s)
    return r
  })

  function sliceRetry() {
    const pr = toPageResult(filteredRetries.value, retryPage.value, retryPageSize.value)
    retryRows.value = pr.records as ConsoleOutboxRetryLogResponse[]
    retryTotal.value = pr.total
  }

  function sliceDelivery() {
    const pr = toPageResult(filteredDeliveries.value, deliveryPage.value, deliveryPageSize.value)
    deliveryRows.value = pr.records as ConsoleOutboxDeliveryLogResponse[]
    deliveryTotal.value = pr.total
  }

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
      await loadTab()
    })
  }

  function onActiveSearch() {
    return tab.value === 'retry' ? onRetrySearch() : onDeliverySearch()
  }

  function onActiveReset() {
    return tab.value === 'retry' ? onRetryReset() : onDeliveryReset()
  }

  const hasActiveOutboxFilters = computed(() =>
    tab.value === 'retry'
      ? !!(retryKwApplied.value || retryStatusApplied.value)
      : !!(deliveryKwApplied.value || deliveryStatusApplied.value),
  )

  function onRetryPageChange() {
    return retryKwApplied.value ? sliceRetry() : loadTab()
  }

  function onDeliveryPageChange() {
    return deliveryKwApplied.value ? sliceDelivery() : loadTab()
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
      if (targetTab === 'retry') {
        const filters = { retryStatus: trimmedText(retryStatusApplied.value) || undefined }
        if (retryKwApplied.value) {
          const rows = await queryOutboxRetries(scope.tenantId, filters)
          if (!isCurrent()) return
          retriesAll.value = rows
          sliceRetry()
        } else {
          const result = await queryOutboxRetriesPage(
            scope.tenantId,
            retryPage.value,
            retryPageSize.value,
            filters,
          )
          if (!isCurrent()) return
          retriesAll.value = result.items
          retryRows.value = result.items
          retryTotal.value = result.total
        }
        retryLoaded.value = true
      } else {
        const filters = { deliveryStatus: trimmedText(deliveryStatusApplied.value) || undefined }
        if (deliveryKwApplied.value) {
          const rows = await queryOutboxDeliveries(scope.tenantId, filters)
          if (!isCurrent()) return
          deliveriesAll.value = rows
          sliceDelivery()
        } else {
          const result = await queryOutboxDeliveriesPage(
            scope.tenantId,
            deliveryPage.value,
            deliveryPageSize.value,
            filters,
          )
          if (!isCurrent()) return
          deliveriesAll.value = result.items
          deliveryRows.value = result.items
          deliveryTotal.value = result.total
        }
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
      retriesAll.value = []
      deliveriesAll.value = []
      retryRows.value = []
      deliveryRows.value = []
      retryTotal.value = 0
      deliveryTotal.value = 0
      deliveredTotal.value = 0
      retryLoaded.value = false
      deliveryLoaded.value = false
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
          key: 'retry',
          tone: 'warning',
          label: t('observability.outboxTabRetry'),
          count: retryLoaded.value ? filteredRetries.value.length : null,
        },
        {
          key: 'delivery',
          tone: 'info',
          label: t('observability.outboxTabDelivery'),
          count: deliveryLoaded.value ? filteredDeliveries.value.length : null,
        },
      ] as const,
  )

  const outboxSegmentValue = computed({
    get: () => tab.value,
    set: (value: string) => {
      tab.value = value === 'delivery' ? 'delivery' : 'retry'
    },
  })

  const outboxSegmentItems = computed<StatusSegmentItem[]>(() =>
    obTabs.value.map((item) => ({
      value: item.key,
      label: item.label,
      count: item.count,
      tone: item.tone,
    })),
  )

  // 头部「投递成功」统计 pill:从当前 tab 已加载数据里数成功态(dump 的「今日成功」
  // 后端无独立汇总端点,取已加载集合口径)
  const OUTBOX_SUCCESS_STATUSES = ['PUBLISHED', 'SUCCEEDED', 'SUCCESS']
  const successCount = computed(() => deliveredTotal.value)

  const lastRefreshText = computed(() => {
    return fmtClockTime(activeLive.value.lastRefreshedAt.value)
  })

  // URL state:tab + 当前活动 tab 的 status / page / pageSize round-trip
  function syncFiltersToUrl() {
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
    void router.replace({ query: params })
  }
  onMounted(() => {
    const q = route.query
    if (q.page) {
      const p = Number(q.page)
      if (Number.isFinite(p) && p > 0) {
        if (tab.value === 'retry') retryPage.value = p
        else deliveryPage.value = p
      }
    }
    if (q.pageSize) {
      const ps = Number(q.pageSize)
      if (Number.isFinite(ps) && ps > 0) {
        if (tab.value === 'retry') retryPageSize.value = ps
        else deliveryPageSize.value = ps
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
