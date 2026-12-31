<template>
  <PageContainer v-if="canReadWorkers">
    <!-- 复用公共 SummaryKpiStrip，与文件列表等顶层 KPI 卡片条保持完全一致 -->
    <SummaryKpiStrip
      v-if="hasWorkerStats"
      class="wk-stats"
      :items="workerKpiItems"
      @select="onSelectWorkerKpi"
    />

    <!-- 统一单白卡：Tabs 与子页主操作同行右对齐，下方无缝衔接筛选与列表 -->
    <div class="workspace-card">
      <div class="workspace-card__body">
        <div class="hub-tabs-shell hub-tabs-shell--wide-actions worker-hub-shell">
          <div ref="hubActionsTarget" class="hub-tabs-shell__actions worker-hub-actions">
            <JumpLinkChip
              v-for="link in relatedLinks"
              :key="link.path"
              :to="{ path: link.path, query: link.query }"
            >
              {{ t(link.labelKey) }}
            </JumpLinkChip>
            <ExportCenterLink v-if="activeTab === 'workers'" report="workers" />
          </div>
          <el-tabs v-model="activeTab" class="pill-tabs">
            <el-tab-pane :label="t('workerManagement.tabWorkers')" name="workers">
              <ListPageQueryBar
                :model="workerFilters"
                :filter-busy="workerQueryBusy"
                :refresh-busy="workerIsFetching"
                :disabled="!tenant.tenantId || workerIsPending"
                @search="onWorkerSearch"
                @reset="resetWorkers"
                @refresh="onRefreshWorkers"
              >
                <template #prepend>
                  <OpsListToolbar
                    v-if="tenant.tenantId"
                    :status="live.status.value"
                    :last-refreshed-at="live.lastRefreshedAt.value"
                  />
                </template>
                <el-form-item :label="t('workerManagement.groupLabel')">
                  <MetaSelect
                    class="query-w-180"
                    v-model="workerFilters.workerGroup"
                    clearable
                    filterable
                    allow-create
                    default-first-option
                    :placeholder="t('workerManagement.groupPlaceholder')"
                    :options="workerGroupOptions"
                  />
                </el-form-item>
                <el-form-item class="query-size-range" :label="t('workerManagement.statusLabel')">
                  <StatusSegment
                    v-model="workerStatusSegmentValue"
                    class="worker-status-filter"
                    :items="workerStatusSegmentItems"
                    :aria-label="t('workerManagement.statusLabel')"
                  />
                </el-form-item>
                <el-form-item :label="t('workerManagement.keywordLabel')">
                  <el-input
                    class="query-w-240"
                    v-model="workerFilters.keyword"
                    clearable
                    :placeholder="t('workerManagement.keywordPlaceholder')"
                  />
                </el-form-item>
              </ListPageQueryBar>

              <!-- 多状态深链回显(OpsSummary「离线 Worker」卡片传 OFFLINE,DECOMMISSIONED) -->
              <ActiveFilterBar
                v-if="workerMultiStatusLabel"
                :items="[{ key: 'status', label: workerMultiStatusLabel, type: 'danger' }]"
                @remove="clearWorkerMultiStatus"
              />

              <div
                v-if="
                  (hasWorkerStats && workerStats.offline > 0) || sharedFallbackTenants.length > 0
                "
                class="wk-notices"
              >
                <el-alert
                  v-if="hasWorkerStats && workerStats.offline > 0"
                  class="wk-offline-notice"
                  type="warning"
                  :closable="false"
                  show-icon
                  :title="
                    t('workerManagement.offlineWorkersNotice', {
                      count: workerStats.offline,
                      workers: workerStats.offlineCodes,
                    })
                  "
                />
                <el-alert
                  v-if="sharedFallbackTenants.length > 0"
                  class="wk-offline-notice"
                  type="info"
                  :closable="false"
                  show-icon
                  :title="
                    t('workerManagement.sharedFallbackNotice', {
                      tenants: sharedFallbackTenants.join(', '),
                    })
                  "
                />
              </div>

              <EmptyState
                v-if="!tenant.tenantId"
                :description="t('apiError.selectTenantFirst')"
                :image-size="96"
              />

              <EmptyState
                v-else-if="!workerTableBlocking && workerLoadError"
                variant="error"
                :title="t('workerManagement.loadFailed')"
                :description="t('error.subtitle')"
                :image-size="96"
              >
                <template #action>
                  <el-button
                    type="primary"
                    :icon="Refresh"
                    :loading="workerIsFetching"
                    @click="onRefreshWorkers"
                  >
                    {{ t('common.retry') }}
                  </el-button>
                </template>
              </EmptyState>

              <EmptyState
                v-else-if="!workerTableBlocking && workerTableRows.length === 0"
                :variant="hasWorkerFilters ? 'filter-empty' : 'tenant-empty'"
                :title="
                  hasWorkerFilters ? t('empty.filterTitle') : t('workerManagement.emptyTitle')
                "
                :description="hasWorkerFilters ? workerFilteredEmptyText : workerEmptyDescription"
                :image-size="96"
              >
                <template #action>
                  <div class="worker-empty-actions">
                    <el-button
                      type="primary"
                      :icon="Refresh"
                      :loading="workerIsFetching"
                      @click="onRefreshWorkers"
                    >
                      {{ t('common.refresh') }}
                    </el-button>
                    <el-button v-if="hasWorkerFilters" @click="resetWorkers">
                      {{ t('workerManagement.clearFilters') }}
                    </el-button>
                  </div>
                  <div class="worker-empty-meta">
                    {{ t('workerManagement.emptyLastRefresh', { time: workerLastRefreshText }) }}
                  </div>
                </template>
              </EmptyState>

              <div
                v-else
                v-loading="workerTableBlocking"
                class="wk-grid"
                :class="{ 'wk-grid--loading': workerTableBlocking && workerTableRows.length === 0 }"
              >
                <div
                  v-for="row in workerTableRows"
                  :key="row.id"
                  class="wk-card"
                  :class="cardStateClass(row.status)"
                >
                  <div class="wk-card__head">
                    <CopyableText class="wk-card__code" :text="row.workerCode" />
                    <span v-if="row.workerGroup" class="wk-card__group" :title="row.workerGroup">
                      <component
                        :is="resolveWorkerTypeIcon(row.workerGroup)"
                        :size="12"
                        class="wk-card__group-icon"
                        aria-hidden="true"
                      />
                      <span class="wk-card__group-text">{{ row.workerGroup }}</span>
                    </span>
                  </div>
                  <div v-if="row.taskCapabilities?.length" class="wk-card__capabilities">
                    <span
                      v-for="capability in row.taskCapabilities"
                      :key="capability.taskType"
                      class="wk-card__cap-chip"
                      :title="`${capability.resourceKinds.join(', ')} · ${capability.idempotent ? t('workerManagement.idempotent') : t('workerManagement.nonIdempotent')} · ${capability.cancellable ? t('workerManagement.cancellable') : t('workerManagement.notCancellable')} · ${recommendedTimeoutText(capability.recommendedTimeoutMillis)}`"
                    >
                      {{ capability.taskType }}
                    </span>
                  </div>
                  <div class="wk-card__meta">
                    <StatusTag :value="String(row.status ?? '')" category="worker" />
                    <el-tag v-if="row.sharedFallback" size="small" type="info" effect="plain">
                      {{ t('workerManagement.sharedFallbackBadge', { tenant: row.tenantId }) }}
                    </el-tag>
                    <span class="wk-card__spacer" />
                    <span class="wk-card__hb" :title="String(row.heartbeatAt ?? '')">
                      ♥ {{ relTime(row.heartbeatAt) }}
                    </span>
                  </div>
                  <!-- 负载:后端仅有 currentLoad(无容量分母),显示真实数字;
                   mini bar 为相对当前列表峰值的比例,title 注明口径,不编造 x/y 分母 -->
                  <div class="wk-card__loadrow" :title="t('workerManagement.loadBarTitle')">
                    <div class="wk-card__bar">
                      <div class="wk-card__bar-fill" :style="{ width: loadBarWidth(row) }" />
                    </div>
                    <span class="wk-card__load">{{ row.currentLoad ?? 0 }}</span>
                  </div>
                  <div class="wk-card__actions button-row--gap">
                    <!-- 查看类操作用链接样式靠左；改状态的操作成组靠右，危险操作放最后，换行时整组一起换 -->
                    <el-button
                      size="small"
                      link
                      type="primary"
                      :icon="Eye"
                      @click="openClaimedTasks(row)"
                    >
                      {{ t('workerManagement.actionClaimedTasks') }}
                    </el-button>
                    <div
                      class="wk-card__ops"
                      :title="
                        row.sharedFallback && !canMutateWorker(row)
                          ? t('workerManagement.sharedFallbackReadOnlyHint')
                          : undefined
                      "
                    >
                      <el-tooltip
                        v-if="canWorkerAction(row.status, 'drain')"
                        :content="t('workerManagement.actionDrain')"
                        placement="top"
                        :show-after="150"
                        :trigger-keys="[]"
                      >
                        <el-button
                          size="small"
                          class="wk-card__icon-btn"
                          :disabled="!canMutateWorker(row)"
                          plain
                          type="warning"
                          :icon="CirclePause"
                          :aria-label="t('workerManagement.actionDrain')"
                          @click="drain(row)"
                        >
                          <span class="sr-only">{{ t('workerManagement.actionDrain') }}</span>
                        </el-button>
                      </el-tooltip>
                      <el-tooltip
                        v-if="canWorkerAction(row.status, 'takeover')"
                        :content="t('workerManagement.actionTakeover')"
                        placement="top"
                        :show-after="150"
                        :trigger-keys="[]"
                      >
                        <el-button
                          size="small"
                          class="wk-card__icon-btn"
                          :disabled="!canMutateWorker(row)"
                          plain
                          type="warning"
                          :icon="ArrowRightLeft"
                          :aria-label="t('workerManagement.actionTakeover')"
                          @click="takeover(row)"
                        >
                          <span class="sr-only">{{ t('workerManagement.actionTakeover') }}</span>
                        </el-button>
                      </el-tooltip>
                      <el-tooltip
                        v-if="canWorkerAction(row.status, 'warmup')"
                        :content="t('workerManagement.actionWarmup')"
                        placement="top"
                        :show-after="150"
                        :trigger-keys="[]"
                      >
                        <el-button
                          size="small"
                          class="wk-card__icon-btn"
                          :disabled="!canMutateWorker(row)"
                          plain
                          type="success"
                          :icon="Flame"
                          :aria-label="t('workerManagement.actionWarmup')"
                          @click="warmup(row)"
                        >
                          <span class="sr-only">{{ t('workerManagement.actionWarmup') }}</span>
                        </el-button>
                      </el-tooltip>
                      <el-tooltip
                        v-if="canWorkerAction(row.status, 'offline')"
                        :content="t('workerManagement.actionOffline')"
                        placement="top"
                        :show-after="150"
                        :trigger-keys="[]"
                      >
                        <el-button
                          size="small"
                          class="wk-card__icon-btn"
                          :disabled="!canMutateWorker(row)"
                          plain
                          type="danger"
                          :icon="Power"
                          :aria-label="t('workerManagement.actionOffline')"
                          @click="offline(row)"
                        >
                          <span class="sr-only">{{ t('workerManagement.actionOffline') }}</span>
                        </el-button>
                      </el-tooltip>
                    </div>
                  </div>
                </div>
              </div>

              <TablePagerBar
                v-if="tenant.tenantId"
                :page="workerPage"
                :page-size="workerPageSize"
                :total="workerTotal"
                @update:page="(p: number) => (workerPage = p)"
                @update:page-size="changeWorkerPageSize"
              />
            </el-tab-pane>

            <el-tab-pane
              v-if="canUseWorkerChannelFallback"
              :label="t('workerManagement.tabChannels')"
              name="channels"
            >
              <EmptyState
                v-if="!tenant.tenantId"
                :description="t('apiError.selectTenantFirst')"
                :image-size="96"
              />
              <ProTable
                auto-fill-height
                v-else
                :data="channelRows"
                :loading="channelTableBlocking"
                :error="channelLoadError"
                :on-retry="loadChannels"
                :total="channelTotal"
                v-model:page="channelPage"
                v-model:page-size="channelPageSize"
                :has-active-filters="
                  !!(channelFilters.channelCode.trim() || trimmedText(channelFilters.channelType))
                "
                @reset="resetChannels"
              >
                <template #query>
                  <ListPageQueryBar
                    :filter-busy="channelQueryBusy"
                    :refresh-busy="channelLoading"
                    :disabled="channelLoading"
                    @search="onChannelSearch"
                    @reset="resetChannels"
                    @refresh="() => runChannelRefresh(loadChannels)"
                  >
                    <el-form-item :label="t('workerManagement.channelCodeLabel')">
                      <el-input
                        class="query-w-240"
                        v-model="channelFilters.channelCode"
                        clearable
                        :placeholder="t('workerManagement.channelCodePlaceholder')"
                      />
                    </el-form-item>
                    <el-form-item :label="t('workerManagement.channelTypeLabel')">
                      <MetaSelect
                        class="query-w-160"
                        v-model="channelFilters.channelType"
                        clearable
                        filterable
                        enum-key="channelType"
                        :placeholder="t('workerManagement.channelTypePlaceholder')"
                        :options="channelTypeOptions"
                      />
                    </el-form-item>
                  </ListPageQueryBar>
                </template>
                <el-table-column
                  prop="channelCode"
                  :label="t('workerManagement.channelColCode')"
                  min-width="140"
                >
                  <template #default="{ row }">
                    <CopyableText v-if="row.channelCode" :text="row.channelCode" />
                    <span v-else class="cell-empty">—</span>
                  </template>
                </el-table-column>
                <el-table-column
                  prop="channelType"
                  :label="t('workerManagement.channelColType')"
                  width="120"
                />
                <el-table-column :label="t('workerManagement.channelColEnabled')" width="120">
                  <template #default="{ row }">
                    <StatusTag :value="String(row.enabled)" category="yn" />
                  </template>
                </el-table-column>
                <el-table-column
                  prop="timeoutSeconds"
                  :label="t('workerManagement.channelColTimeout')"
                  width="100"
                />
                <DatetimeColumn
                  prop="updatedAt"
                  :label="t('workerManagement.channelColUpdated')"
                  width="174"
                />
                <el-table-column
                  :label="t('workerManagement.channelColActions')"
                  width="100"
                  fixed="right"
                >
                  <template #default="{ row }">
                    <div class="table-actions">
                      <el-button
                        size="small"
                        plain
                        type="primary"
                        :icon="Eye"
                        @click="openChannelDetail(row)"
                      >
                        {{ t('workerManagement.channelActionDetail') }}
                      </el-button>
                    </div>
                  </template>
                </el-table-column>
              </ProTable>
            </el-tab-pane>
            <el-tab-pane :label="t('page.opsWorkerFingerprints.title')" name="fingerprints" lazy>
              <WorkerFingerprintBoard v-if="activeTab === 'fingerprints'" embedded />
            </el-tab-pane>
            <el-tab-pane :label="t('page.opsCustomTaskTypes.title')" name="customTaskTypes" lazy>
              <CustomTaskTypeList v-if="activeTab === 'customTaskTypes'" embedded />
            </el-tab-pane>
          </el-tabs>
        </div>
      </div>
    </div>

    <WorkerDetailDrawers
      v-model:claimed-tasks-visible="claimedTasksVisible"
      v-model:channel-detail-visible="channelDetailVisible"
      :claimed-tasks-worker="claimedTasksWorker"
      :claimed-tasks-loading="claimedTasksLoading"
      :claimed-tasks-error="claimedTasksError"
      :claimed-task-rows="claimedTaskRows"
      :channel-detail-row="channelDetailRow"
      :is-mobile="isMobile"
    />
  </PageContainer>
</template>

<script setup lang="ts">
  import WorkerDetailDrawers from './components/WorkerDetailDrawers.vue'
  import SummaryKpiStrip, { type SummaryKpiItem } from '@/components/common/SummaryKpiStrip.vue'
  import { ArrowRightLeft, CirclePause, Eye, Flame, Power } from '@lucide/vue'
  import { computed, provide, reactive, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { RefreshCw as Refresh } from '@lucide/vue'
  import { PAGE_HEADER_HUB_ACTIONS_KEY } from '@/components/common/pageHeaderHubContext'

  const { t, te } = useI18n({ useScope: 'global' })
  const hubActionsTarget = ref<HTMLElement | null>(null)
  provide(PAGE_HEADER_HUB_ACTIONS_KEY, hubActionsTarget)
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import { useQueryClient } from '@tanstack/vue-query'
  import { useRoute, useRouter } from 'vue-router'
  import { useRouteOwnership } from '@/composables/useRouteOwnership'
  import WorkerFingerprintBoard from '@/components/ops/WorkerFingerprintBoard.vue'
  import CustomTaskTypeList from '@/components/ops/CustomTaskTypeList.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useResponsive } from '@/composables/useResponsive'

  const route = useRoute()
  import { useLatestListLoad } from '@/composables/useLatestListLoad'
  import { useLocalList } from '@/composables/useLocalList'
  import { useSseAutoReload } from '@/composables/useSseAutoReload'
  import { useWorkers } from '@/composables/queries/useWorkers'
  import {
    useConsoleMetaEnumsQuery,
    useMetaWorkerGroupsQuery,
  } from '@/composables/queries/useConsoleMeta'
  import {
    drainWorker,
    forceWorkerOffline,
    listWorkerClaimedTasks,
    takeoverWorker,
    warmupWorker,
  } from '@/api/workers'
  import { getMetaEnums, type MetaOption } from '@/api/meta'
  import { queryFileChannels } from '@/api/fileChannelsQuery'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import { uniqueFieldValues } from '@/utils/queryFormOptions'
  import { useTenantStore } from '@/stores/tenant'
  import { usePermissionStore } from '@/stores/permission'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { resolveWorkerTypeIcon } from '@/constants/semanticIcons'
  import { usePermission } from '@/composables/usePermission'
  import { useAuthStore } from '@/stores/auth'
  import PageContainer from '@/components/common/PageContainer.vue'
  import ExportCenterLink from '@/components/common/ExportCenterLink.vue'
  import JumpLinkChip from '@/components/common/JumpLinkChip.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import StatusSegment, { type StatusSegmentItem } from '@/components/table/StatusSegment.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import OpsListToolbar from '@/components/table/OpsListToolbar.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import ActiveFilterBar from '@/components/common/ActiveFilterBar.vue'
  import JsonPreview from '@/components/common/JsonPreview.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import type {
    ConsoleWorkerClaimedTaskResponse,
    ConsoleWorkerRegistryResponse,
  } from '@/types/console-api'
  import { canWorkerAction, workerActionsForStatus, type WorkerAction } from './workerActions'
  import {
    cardStateClassOf,
    countWorkerStatuses,
    filterWorkers,
    parseWorkerStatusCodes,
    heartbeatAgoOf,
    loadBarWidthOf,
    offlineWorkerLabels,
    workerLoadPeakOf,
    workerStatusTone,
  } from './workerPresentation'
  import type { ConsoleFileChannelResponse } from '@/types/console-api'
  import { fmtDatetime, fmtDuration } from '@/utils/datetime'
  import { trimmedText } from '@/utils/trimmedText'
  import { useRouteAccess } from '@/composables/useRouteAccess'
  import { visibleWorkerLinks } from './workerRelatedLinks'

  const tenant = useTenantStore()
  const { canOpenPath } = useRouteAccess()
  const { writesFrozen, ensureWriteAvailable } = useWriteAvailability()
  const { canMutateConfig, canWriteSystem } = usePermission()
  const auth = useAuthStore()
  const permissionStore = usePermissionStore()
  const { isMobile } = useResponsive()
  const actionScope = useTenantRequestScope()
  const queryClient = useQueryClient()
  const router = useRouter()
  const WORKER_TABS = ['workers', 'channels', 'fingerprints', 'customTaskTypes'] as const
  function resolveWorkerTab(value: unknown): string {
    if (value === 'channels' && !canUseWorkerChannelFallback.value) return 'workers'
    return (WORKER_TABS as readonly string[]).includes(String(value)) ? String(value) : 'workers'
  }
  const activeTab = ref('workers')
  const relatedLinks = computed(() => visibleWorkerLinks(activeTab.value, canOpenPath))
  const canReadWorkers = computed(
    () =>
      auth.isLoggedIn &&
      auth.profileLoaded &&
      permissionStore.canAccessRole('OPERATOR') &&
      permissionStore.hasBackendMenuAccess('/workers/management'),
  )
  // 自定义菜单可能只授权 Worker；这种情况下保留渠道查询，不扩大文件配置菜单权限。
  const canOpenFileChannels = computed(
    () =>
      auth.profileLoaded &&
      (permissionStore.hasBackendMenuAccess('/files/channels') ||
        permissionStore.hasBackendMenuAccess('/files/templates')),
  )
  const canUseWorkerChannelFallback = computed(
    () => canReadWorkers.value && !canOpenFileChannels.value,
  )

  // ═══════════════════════════════════════
  // Worker 列表
  // ═══════════════════════════════════════
  const {
    data: allWorkerData,
    isPending: workerIsPending,
    isFetching: workerIsFetching,
    error: workerLoadError,
    refetch: refetchWorkers,
  } = useWorkers()
  const hasWorkerStats = computed(
    () => Boolean(tenant.tenantId) && !workerLoadError.value && Array.isArray(allWorkerData.value),
  )
  const workerErrorAt = ref(0)
  watch(
    workerLoadError,
    (error) => {
      if (error) workerErrorAt.value = Date.now()
    },
    { flush: 'sync' },
  )
  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  const { data: workerGroupMeta } = useMetaWorkerGroupsQuery()

  const {
    filterBusy: workerQueryBusy,
    tableBlocking: workerTableBlocking,
    runSearch: runWorkerSearch,
    runReset: runWorkerReset,
    runRefresh: runWorkerRefresh,
  } = useListFilterFeedback(computed(() => Boolean(tenant.tenantId) && workerIsPending.value))

  // 接受 ?workerCode / ?status / ?group 深链(从其他页或邮件跳入时自动过滤)
  const workerFilters = reactive({
    workerGroup: (route.query.group as string) || '',
    status: (route.query.status as string) || '',
    keyword: (route.query.workerCode as string) || '',
  })

  const workerGroupOptions = computed(() => {
    const api = workerGroupMeta.value ?? []
    if (api.length) return api
    return uniqueFieldValues(allWorkerData.value ?? [], (x) => x.workerGroup).map((value) => ({
      value,
      label: value,
    }))
  })

  const workerStatusOptions = computed(() => pickMetaEnumGroup(metaEnums.value, 'workerStatus'))

  const workerStatusSegmentValue = computed({
    get: () => workerFilters.status,
    set: (value: string) => {
      workerFilters.status = value
      void onWorkerSearch()
    },
  })

  const workerMultiStatusLabel = computed(() => {
    const codes = parseWorkerStatusCodes(workerFilters.status)
    if (codes.length < 2) return ''
    const labels = codes.map((code) => {
      const key = `enum.workerStatus.${code}`
      return te(key) ? t(key) : code
    })
    return `${t('workerManagement.statusLabel')}: ${labels.join(' / ')}`
  })

  function clearWorkerMultiStatus() {
    workerFilters.status = ''
    resetWorkerPage()
  }

  const workerStatusSegmentItems = computed<StatusSegmentItem[]>(() => {
    const extra = workerStatusOptions.value.map((option) => {
      const value = String(option.value)
      const labelKey = `enum.workerStatus.${value}`
      return {
        value,
        label: te(labelKey) ? t(labelKey) : option.label,
        tone: workerStatusTone(value),
      }
    })
    return [{ value: '', label: t('common.all'), tone: 'neutral' }, ...extra]
  })

  const filteredWorkers = computed(() => {
    const all = allWorkerData.value ?? []
    return filterWorkers(all, workerFilters)
  })

  const {
    page: workerPage,
    pageSize: workerPageSize,
    rows: workerTableRows,
    total: workerTotal,
    resetPage: resetWorkerPage,
    changePageSize: changeWorkerPageSize,
  } = useLocalList(filteredWorkers)
  const workerHasActiveFilters = computed(() =>
    Boolean(
      trimmedText(workerFilters.workerGroup) ||
      trimmedText(workerFilters.status) ||
      workerFilters.keyword.trim(),
    ),
  )
  const workerFilteredEmptyText = computed(() => t('workerManagement.emptyFiltered'))
  // 只有设置了分组 / 状态 / 关键字筛选时才提示“筛选无结果”并给“清空筛选”
  const hasWorkerFilters = computed(() =>
    Boolean(workerFilters.workerGroup || workerFilters.status || workerFilters.keyword),
  )
  const workerEmptyDescription = computed(() =>
    t('workerManagement.emptyDescription', { tenant: tenant.tenantId || '—' }),
  )
  const workerLastRefreshText = computed(() => fmtDatetime(live.lastRefreshedAt.value))

  // 状态统计卡(还原设计 workercards):按全量(未过滤)数据聚合,点击联动状态筛选
  function normalizedWorkerStatus(status: string | null | undefined): string {
    return String(status ?? '').toUpperCase()
  }

  const workerStats = computed(() => {
    const all = allWorkerData.value ?? []
    const counts = countWorkerStatuses(all)
    const offlineCodeList = offlineWorkerLabels(all, t('workerManagement.unknownWorker')).slice(
      0,
      4,
    )
    const offlineCount = counts.offline
    if (offlineCount > 4) {
      offlineCodeList.push(t('workerManagement.moreOfflineWorkers', { count: offlineCount - 4 }))
    }
    return {
      online: counts.online,
      draining: counts.draining,
      offline: offlineCount,
      offlineCodes: offlineCodeList.join(', '),
    }
  })

  function toggleStatusFilter(status: string) {
    workerFilters.status = workerFilters.status === status ? '' : status
    resetWorkerPage()
    // 统计卡常显(含执行通道 tab):点击筛选时切回 Workers tab 展示结果
    activeTab.value = 'workers'
  }

  function onSelectWorkerKpi(status: string) {
    toggleStatusFilter(status)
  }

  const workerKpiItems = computed<SummaryKpiItem[]>(() => [
    {
      key: 'ONLINE',
      label: t('workerManagement.statOnline'),
      value: workerStats.value.online,
      tone: 'success',
      active: workerFilters.status === 'ONLINE',
    },
    {
      key: 'DRAINING',
      label: t('enum.workerStatus.DRAINING'),
      value: workerStats.value.draining,
      tone: 'warning',
      active: workerFilters.status === 'DRAINING',
    },
    {
      key: 'OFFLINE',
      label: t('workerManagement.statOffline'),
      value: workerStats.value.offline,
      tone: 'danger',
      active: workerFilters.status === 'OFFLINE',
    },
  ])

  /** 卡片描边跟状态走(dump:Draining=warning 边、离线=danger 边) */
  function cardStateClass(status: string | null | undefined) {
    return cardStateClassOf(status)
  }

  function recommendedTimeoutText(timeoutMillis: number): string {
    const formattedTimeout = fmtDuration(timeoutMillis)
    return t('workerManagement.recommendedTimeout', { value: formattedTimeout })
  }

  // mini bar 口径:相对当前筛选结果中的负载峰值(后端无容量分母,不编造 x/y)
  const workerLoadPeak = computed(() => workerLoadPeakOf(filteredWorkers.value))

  function loadBarWidth(row: ConsoleWorkerRegistryResponse): string {
    return loadBarWidthOf(row, workerLoadPeak.value)
  }

  /** 心跳相对时间(设计「♥ 3s 前」) */
  function relTime(iso: string | null | undefined): string {
    const ago = heartbeatAgoOf(iso)
    if (!ago) return '—'
    const key =
      ago.unit === 'seconds'
        ? 'workerManagement.hbSecondsAgo'
        : ago.unit === 'minutes'
          ? 'workerManagement.hbMinutesAgo'
          : 'workerManagement.hbHoursAgo'
    return t(key, { n: ago.value })
  }

  function onWorkerSearch() {
    return runWorkerSearch(() => {
      resetWorkerPage()
    })
  }

  function resetWorkers() {
    return runWorkerReset(() => {
      workerFilters.workerGroup = ''
      workerFilters.status = ''
      workerFilters.keyword = ''
      resetWorkerPage()
    })
  }

  function onRefreshWorkers() {
    if (!tenant.tenantId) return
    // TanStack refetch 返回 Promise<QueryObserverResult>,runWorkerRefresh 期望 void;
    // 这里把返回值丢弃,只关心副作用刷新。
    return runWorkerRefresh(async () => {
      await refetchWorkers()
    })
  }

  const live = useSseAutoReload({
    domain: 'workers',
    reload: async () => {
      const recentWorkerLoadErrorSuppressesReload =
        workerLoadError.value && Date.now() - workerErrorAt.value < 5_000
      if (recentWorkerLoadErrorSuppressesReload) return false
      try {
        await refetchWorkers()
      } finally {
        live.markRefreshed()
      }
    },
    scope: () => tenant.tenantId,
  })

  const sharedFallbackTenants = computed(() => {
    const tenants = new Set<string>()
    for (const worker of allWorkerData.value ?? []) {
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

  /** Worker 身份与当前租户、状态共同确定确认目标，不沿用切换前的卡片。 */
  function captureWorkerAction(row: ConsoleWorkerRegistryResponse, action: WorkerAction) {
    const scope = actionScope.begin()
    const targetTenantId = row.sharedFallback ? row.tenantId : scope.tenantId
    const operator = auth.userInfo?.username ?? auth.userInfo?.userId
    const isCurrentContext = () =>
      actionScope.isCurrent(scope) &&
      canMutateWorker(row) &&
      operator === (auth.userInfo?.username ?? auth.userInfo?.userId)
    const isCurrent = () =>
      isCurrentContext() &&
      (allWorkerData.value ?? []).some(
        (worker) => worker.workerCode === row.workerCode && canWorkerAction(worker.status, action),
      )
    return { tenantId: scope.tenantId, targetTenantId, isCurrent, isCurrentContext }
  }

  async function drain(row: ConsoleWorkerRegistryResponse) {
    if (!ensureWriteAvailable()) return
    const context = captureWorkerAction(row, 'drain')
    if (!context.isCurrent()) return
    try {
      await confirmDanger({
        verb: t('workerManagement.drainConfirmTitle'),
        target: '',
        consequence: t('workerManagement.drainConfirmText', { code: row.workerCode }),
        confirmButtonText: t('workerManagement.drainConfirmButton'),
        cancelButtonText: t('common.cancel'),
      })
      if (!context.isCurrent()) return
      await drainWorker(row.workerCode, {
        tenantId: context.targetTenantId,
        reason: 'console drain',
      })
      if (!context.isCurrentContext()) return
      ElMessage.success(t('workerManagement.drainSuccess', { code: row.workerCode }))
      await queryClient.invalidateQueries({ queryKey: ['workers', context.tenantId] })
    } catch {
      /* cancel */
    }
  }

  async function takeover(row: ConsoleWorkerRegistryResponse) {
    if (!ensureWriteAvailable()) return
    const context = captureWorkerAction(row, 'takeover')
    if (!context.isCurrent()) return
    try {
      // 接管后执行器标记为已退役，与强制下线同属不可恢复操作
      await confirmDanger({
        verb: t('workerManagement.takeoverConfirmTitle'),
        target: t('workerManagement.offlineTarget', { code: row.workerCode }),
        consequence: t('workerManagement.takeoverConfirmText'),
        irreversible: true,
        confirmButtonText: t('workerManagement.takeoverConfirmButton'),
      })
      if (!context.isCurrent()) return
      await takeoverWorker(row.workerCode, {
        tenantId: context.targetTenantId,
        reason: 'console takeover',
      })
      if (!context.isCurrentContext()) return
      ElMessage.success(t('workerManagement.takeoverSuccess', { code: row.workerCode }))
      await queryClient.invalidateQueries({ queryKey: ['workers', context.tenantId] })
    } catch {
      /* cancel */
    }
  }

  async function warmup(row: ConsoleWorkerRegistryResponse) {
    if (!ensureWriteAvailable()) return
    const context = captureWorkerAction(row, 'warmup')
    if (!context.isCurrent()) return
    try {
      await warmupWorker(row.workerCode, context.targetTenantId)
      if (!context.isCurrentContext()) return
      ElMessage.success(t('workerManagement.warmupSuccess', { code: row.workerCode }))
      await queryClient.invalidateQueries({ queryKey: ['workers', context.tenantId] })
    } catch {
      /* cancel */
    }
  }

  async function offline(row: ConsoleWorkerRegistryResponse) {
    if (!ensureWriteAvailable()) return
    const context = captureWorkerAction(row, 'offline')
    if (!context.isCurrent()) return
    try {
      await confirmDanger({
        verb: t('workerManagement.offlineVerb'),
        target: t('workerManagement.offlineTarget', { code: row.workerCode }),
        consequence: t('workerManagement.offlineConsequence'),
        irreversible: true,
      })
      if (!context.isCurrent()) return
      await forceWorkerOffline(row.workerCode, {
        tenantId: context.targetTenantId,
        reason: 'console offline',
      })
      if (!context.isCurrentContext()) return
      ElMessage.success(t('workerManagement.offlineSuccess', { code: row.workerCode }))
      await queryClient.invalidateQueries({ queryKey: ['workers', context.tenantId] })
    } catch {
      /* cancel */
    }
  }

  // ═══════════════════════════════════════
  // 文件渠道
  // ═══════════════════════════════════════
  const {
    loading: channelLoading,
    error: channelLoadError,
    load: loadChannelsLatest,
  } = useLatestListLoad()
  const {
    filterBusy: channelQueryBusy,
    tableBlocking: channelTableBlocking,
    runSearch: runChannelSearch,
    runReset: runChannelReset,
    runRefresh: runChannelRefresh,
  } = useListFilterFeedback(channelLoading)
  const allChannelRows = ref<ConsoleFileChannelResponse[]>([])
  const channelTypeOptions = ref<MetaOption[]>([])
  const channelDetailVisible = ref(false)
  const channelDetailRow = ref<ConsoleFileChannelResponse | null>(null)
  const claimedTasksVisible = ref(false)
  const claimedTasksLoading = ref(false)
  const claimedTasksError = ref(false)
  const claimedTasksWorker = ref('')
  const claimedTaskRows = ref<ConsoleWorkerClaimedTaskResponse[]>([])
  let claimedTasksRequestSequence = 0

  async function openClaimedTasks(row: ConsoleWorkerRegistryResponse) {
    const sequence = ++claimedTasksRequestSequence
    const tenantId = tenant.tenantId
    claimedTasksVisible.value = true
    claimedTasksWorker.value = row.workerCode
    claimedTaskRows.value = []
    claimedTasksError.value = false
    if (!tenantId) {
      claimedTasksError.value = true
      return
    }
    claimedTasksLoading.value = true
    try {
      const rows = await listWorkerClaimedTasks(row.workerCode, tenantId)
      if (sequence !== claimedTasksRequestSequence || tenant.tenantId !== tenantId) return
      claimedTaskRows.value = rows ?? []
    } catch {
      if (sequence === claimedTasksRequestSequence) claimedTasksError.value = true
    } finally {
      if (sequence === claimedTasksRequestSequence) claimedTasksLoading.value = false
    }
  }

  watch(
    () => tenant.tenantId,
    () => {
      claimedTasksRequestSequence += 1
      claimedTaskRows.value = []
      claimedTasksWorker.value = ''
      claimedTasksLoading.value = false
      claimedTasksError.value = false
      claimedTasksVisible.value = false
    },
    { flush: 'sync' },
  )

  const channelFilters = reactive({ channelCode: '', channelType: '' })

  const filteredChannels = computed(() => {
    let r = allChannelRows.value
    const c = channelFilters.channelCode.trim()
    if (c) r = r.filter((x) => String(x.channelCode ?? '').includes(c))
    const t = trimmedText(channelFilters.channelType)
    if (t) r = r.filter((x) => String(x.channelType ?? '').includes(t))
    return r
  })

  const {
    page: channelPage,
    pageSize: channelPageSize,
    rows: channelRows,
    total: channelTotal,
    resetPage: resetChannelPage,
  } = useLocalList(filteredChannels)

  async function loadChannels(): Promise<boolean> {
    if (!canUseWorkerChannelFallback.value) return false
    return loadChannelsLatest(
      async (ctx) => {
        const channels = await queryFileChannels(ctx.tenantId)
        const enums = await getMetaEnums()
        return { channels, enums }
      },
      ({ channels, enums }) => {
        allChannelRows.value = channels
        channelTypeOptions.value = enums.channelType ?? []
        resetChannelPage()
      },
      { rethrow: false },
    )
  }

  function onChannelSearch() {
    return runChannelSearch(() => {
      resetChannelPage()
    })
  }

  function resetChannels() {
    return runChannelReset(() => {
      channelFilters.channelCode = ''
      channelFilters.channelType = ''
      resetChannelPage()
    })
  }

  function openChannelDetail(row: ConsoleFileChannelResponse) {
    channelDetailRow.value = row
    channelDetailVisible.value = true
  }

  watch(channelFilters, () => {
    resetChannelPage()
  })

  watch(
    () => tenant.tenantId,
    () => {
      // 切租户时清除原租户对象级筛选（Worker 编码 / 分组 / 状态）并重置页码，避免旧条件泄漏到新租户
      workerFilters.workerGroup = ''
      workerFilters.status = ''
      workerFilters.keyword = ''
      resetWorkerPage()
    },
    { flush: 'sync' },
  )

  watch(
    [
      () => tenant.tenantId,
      () => auth.isLoggedIn,
      () => auth.profileLoaded,
      () => auth.userInfo?.username,
      canUseWorkerChannelFallback,
    ],
    () => {
      if (!canUseWorkerChannelFallback.value && activeTab.value === 'channels') {
        activeTab.value = 'workers'
      }
      allChannelRows.value = []
      channelTypeOptions.value = []
      resetChannelPage()
      channelLoading.value = false
      channelLoadError.value = null
      channelDetailVisible.value = false
      channelDetailRow.value = null
    },
    { flush: 'sync' },
  )

  watch(
    [activeTab, () => tenant.tenantId, canUseWorkerChannelFallback],
    ([tab, tenantId, allowed]) => {
      if (tab === 'channels' && tenantId && allowed) {
        void loadChannels().catch(() => {
          // 被动加载失败已由渠道表格错误态呈现，避免额外产生未处理的拒绝。
        })
      }
    },
    { immediate: true },
  )
  const { isOwnedRouteActive, isOwnedActive } = useRouteOwnership(route, '/workers/management')
  watch(
    [
      () => route.query.tab,
      () => route.query.group,
      () => route.query.status,
      () => route.query.workerCode,
      isOwnedActive,
    ],
    ([tab, group, status, workerCode, ownedActive]) => {
      if (!ownedActive) return
      const next = resolveWorkerTab(tab)
      if (next !== activeTab.value) activeTab.value = next
      if (next === 'workers') {
        const nextGroup = typeof group === 'string' ? group : ''
        const nextStatus = typeof status === 'string' ? status : ''
        const nextCode = typeof workerCode === 'string' ? workerCode : ''
        if (workerFilters.workerGroup !== nextGroup) workerFilters.workerGroup = nextGroup
        if (workerFilters.status !== nextStatus) workerFilters.status = nextStatus
        if (workerFilters.keyword !== nextCode) workerFilters.keyword = nextCode
      }
    },
    { immediate: true },
  )
  watch(activeTab, (tab) => {
    if (!isOwnedRouteActive()) return
    if (tab === 'workers' && !route.query.tab) return
    if (route.query.tab !== tab && typeof router?.replace === 'function') {
      const nextQuery = { ...route.query, tab } as Record<string, unknown>
      if (tab !== 'workers') {
        delete nextQuery.status
        delete nextQuery.group
        delete nextQuery.workerCode
      }
      void router.replace({ query: nextQuery as Record<string, string> })
    }
  })

  // Worker 列表筛选条件与 URL 双向同步（刷新与 KeepAlive 往返保持严格等价）
  watch(
    () => [workerFilters.status, workerFilters.workerGroup, workerFilters.keyword] as const,
    ([status, group, workerCode]) => {
      if (!isOwnedRouteActive()) return
      if (activeTab.value !== 'workers' || typeof router?.replace !== 'function') return
      const next = { ...route.query } as Record<string, unknown>
      delete next.status
      delete next.group
      delete next.workerCode
      if (status.trim()) next.status = status.trim()
      if (group.trim()) next.group = group.trim()
      if (workerCode.trim()) next.workerCode = workerCode.trim()
      const curStatus = String(route.query.status ?? '')
      const curGroup = String(route.query.group ?? '')
      const curCode = String(route.query.workerCode ?? '')
      if (
        curStatus === String(next.status ?? '') &&
        curGroup === String(next.group ?? '') &&
        curCode === String(next.workerCode ?? '')
      ) {
        return
      }
      void router.replace({ query: next as Record<string, string> })
    },
  )
</script>

<style scoped src="./WorkerManagement.css"></style>
