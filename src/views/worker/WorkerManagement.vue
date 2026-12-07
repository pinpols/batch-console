<template>
  <PageContainer v-if="canReadWorkers">
    <PageHeader compact hub-host>
      <template #actions>
        <div ref="hubActionsTarget" class="worker-hub-actions" />
      </template>
    </PageHeader>

    <!-- 与文件列表一致的 MetricCard 状态摘要卡：点击联动状态筛选并切回 Workers tab -->
    <div v-if="hasWorkerStats" class="wk-stats">
      <div v-for="s in statCards" :key="s.status" class="wk-stat-cell">
        <MetricCard
          :label="s.label"
          :value="s.value"
          :tone="s.tone"
          clickable
          :active="workerFilters.status === s.status"
          @click="toggleStatusFilter(s.status)"
        />
        <span class="wk-stat__arrow" aria-hidden="true">›</span>
      </div>
    </div>

    <!-- 还原设计:tabs 与内容直铺底色,无外层卡片壳 -->
    <div>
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
            v-if="(hasWorkerStats && workerStats.offline > 0) || sharedFallbackTenants.length > 0"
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

          <OpsListToolbar
            v-if="tenant.tenantId"
            :status="live.status.value"
            :last-refreshed-at="live.lastRefreshedAt.value"
          />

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
            :title="hasWorkerFilters ? t('empty.filterTitle') : t('workerManagement.emptyTitle')"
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
                <div class="wk-card__id">
                  <CopyableText class="wk-card__code" :text="row.workerCode" />
                  <div class="wk-card__group">
                    <CopyableText v-if="row.workerGroup" :text="row.workerGroup" />
                  </div>
                  <div v-if="row.taskCapabilities?.length" class="wk-card__capabilities">
                    <div
                      v-for="capability in row.taskCapabilities"
                      :key="capability.taskType"
                      class="wk-card__capability"
                      :title="capability.resourceKinds.join(', ')"
                    >
                      <span class="wk-card__task-type">{{ capability.taskType }}</span>
                      <span>{{ capability.resourceKinds.join(', ') }}</span>
                      <span>{{
                        capability.idempotent
                          ? t('workerManagement.idempotent')
                          : t('workerManagement.nonIdempotent')
                      }}</span>
                      <span>{{
                        capability.cancellable
                          ? t('workerManagement.cancellable')
                          : t('workerManagement.notCancellable')
                      }}</span>
                      <span>{{ recommendedTimeoutText(capability.recommendedTimeoutMillis) }}</span>
                    </div>
                  </div>
                </div>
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
              <div class="wk-card__actions">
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
                  <el-button
                    v-if="canWorkerAction(row.status, 'drain')"
                    size="small"
                    :disabled="!canMutateWorker(row)"
                    plain
                    type="warning"
                    :icon="CirclePause"
                    @click="drain(row)"
                  >
                    {{ t('workerManagement.actionDrain') }}
                  </el-button>
                  <el-button
                    v-if="canWorkerAction(row.status, 'takeover')"
                    size="small"
                    :disabled="!canMutateWorker(row)"
                    plain
                    type="warning"
                    :icon="ArrowRightLeft"
                    @click="takeover(row)"
                  >
                    {{ t('workerManagement.actionTakeover') }}
                  </el-button>
                  <el-button
                    v-if="canWorkerAction(row.status, 'warmup')"
                    size="small"
                    :disabled="!canMutateWorker(row)"
                    plain
                    type="success"
                    :icon="Flame"
                    @click="warmup(row)"
                  >
                    {{ t('workerManagement.actionWarmup') }}
                  </el-button>
                  <el-button
                    v-if="canWorkerAction(row.status, 'offline')"
                    size="small"
                    :disabled="!canMutateWorker(row)"
                    plain
                    type="danger"
                    :icon="Power"
                    @click="offline(row)"
                  >
                    {{ t('workerManagement.actionOffline') }}
                  </el-button>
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
            @update:page-size="
              (s: number) => {
                workerPageSize = s
                workerPage = 1
              }
            "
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
            v-else
            :data="channelRows"
            :loading="channelTableBlocking"
            :error="channelLoadError"
            :on-retry="loadChannels"
            :total="channelTotal"
            v-model:page="channelPage"
            v-model:page-size="channelPageSize"
            @change="sliceChannelPage"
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
                <span v-else>—</span>
              </template>
            </el-table-column>
            <el-table-column
              prop="channelType"
              :label="t('workerManagement.channelColType')"
              width="120"
            />
            <el-table-column :label="t('workerManagement.channelColEnabled')" width="90">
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
              width="160"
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

    <DetailDrawer
      v-model:visible="claimedTasksVisible"
      :title="t('workerManagement.claimedTasksTitle')"
      size="920px"
    >
      <div v-if="claimedTasksWorker" class="claimed-tasks-context">
        {{ t('workerManagement.claimedTasksWorker', { code: claimedTasksWorker }) }}
        <span v-if="!claimedTasksLoading">
          · {{ t('workerManagement.claimedTasksCount', { n: claimedTaskRows.length }) }}
        </span>
      </div>
      <el-alert
        v-if="claimedTasksError"
        type="error"
        :closable="false"
        show-icon
        :title="t('workerManagement.claimedTasksLoadFailed')"
      />
      <el-table v-else v-loading="claimedTasksLoading" :data="claimedTaskRows" size="small" stripe>
        <el-table-column prop="id" :label="t('workerManagement.claimedTaskId')" width="100" />
        <el-table-column
          prop="jobInstanceId"
          :label="t('workerManagement.claimedTaskJob')"
          width="120"
        />
        <el-table-column
          prop="jobPartitionId"
          :label="t('workerManagement.claimedTaskPartition')"
          width="120"
        />
        <el-table-column :label="t('workerManagement.claimedTaskTypeSeq')" width="160">
          <template #default="{ row }">{{ row.taskType }} / {{ row.taskSeq }}</template>
        </el-table-column>
        <el-table-column
          prop="taskStatus"
          :label="t('workerManagement.claimedTaskStatus')"
          width="130"
        >
          <template #default="{ row }">
            <StatusTag :value="String(row.taskStatus ?? '')" category="task" />
          </template>
        </el-table-column>
        <el-table-column
          prop="errorCode"
          :label="t('workerManagement.claimedTaskErrorCode')"
          min-width="140"
        >
          <template #default="{ row }"
            ><CopyableText v-if="row.errorCode" :text="row.errorCode" /><span v-else
              >—</span
            ></template
          >
        </el-table-column>
        <el-table-column :label="t('workerManagement.claimedTaskStarted')" min-width="170">
          <template #default="{ row }">{{ fmtDatetime(row.startedAt) }}</template>
        </el-table-column>
        <el-table-column :label="t('workerManagement.claimedTaskUpdated')" min-width="170">
          <template #default="{ row }">{{ fmtDatetime(row.updatedAt) }}</template>
        </el-table-column>
        <template #empty>
          {{ t('workerManagement.claimedTasksEmpty') }}
        </template>
      </el-table>
    </DetailDrawer>

    <DetailDrawer
      v-model:visible="channelDetailVisible"
      :title="t('workerManagement.channelDetailTitle')"
      size="640px"
    >
      <el-descriptions v-if="channelDetailRow" :column="isMobile ? 1 : 2" border size="small">
        <el-descriptions-item :label="t('workerManagement.channelCodeLabel')">{{
          channelDetailRow.channelCode
        }}</el-descriptions-item>
        <el-descriptions-item :label="t('workerManagement.channelTypeLabel')">{{
          channelDetailRow.channelType
        }}</el-descriptions-item>
        <el-descriptions-item :label="t('workerManagement.channelColEnabled')">
          {{ channelDetailRow.enabled ? t('workerManagement.yes') : t('workerManagement.no') }}
        </el-descriptions-item>
        <el-descriptions-item :label="t('workerManagement.channelColTimeout')">{{
          channelDetailRow.timeoutSeconds ?? '—'
        }}</el-descriptions-item>
        <el-descriptions-item
          :label="t('workerManagement.channelColUpdated')"
          :span="isMobile ? 1 : 2"
          >{{ channelDetailRow.updatedAt || '—' }}</el-descriptions-item
        >
        <el-descriptions-item
          :label="t('workerManagement.channelDetailRawResponse')"
          :span="isMobile ? 1 : 2"
        >
          <JsonPreview :data="channelDetailRow" />
        </el-descriptions-item>
      </el-descriptions>
    </DetailDrawer>
  </PageContainer>
</template>

<script setup lang="ts">
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import MetricCard, { type MetricTone } from '@/components/common/MetricCard.vue'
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
  import WorkerFingerprintBoard from '@/views/ops/WorkerFingerprintBoard.vue'
  import CustomTaskTypeList from '@/views/ops/CustomTaskTypeList.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useResponsive } from '@/composables/useResponsive'

  const route = useRoute()
  import { useListLoadState } from '@/composables/useListLoadState'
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
  import { toPageResult } from '@/api/adapters'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import { uniqueFieldValues } from '@/utils/queryFormOptions'
  import { useTenantStore } from '@/stores/tenant'
  import { usePermissionStore } from '@/stores/permission'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { usePermission } from '@/composables/usePermission'
  import { useAuthStore } from '@/stores/auth'
  import PageContainer from '@/components/common/PageContainer.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import StatusSegment, { type StatusSegmentItem } from '@/components/table/StatusSegment.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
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
  import type { ConsoleFileChannelResponse } from '@/types/console-api'
  import { fmtDatetime, fmtDuration } from '@/utils/datetime'
  import { trimmedText } from '@/utils/trimmedText'

  const tenant = useTenantStore()
  const { ensureWriteAvailable } = useWriteAvailability()
  const { canMutateConfig, canWriteSystem } = usePermission()
  const auth = useAuthStore()
  const permissionStore = usePermissionStore()
  const { isMobile } = useResponsive()
  const actionScope = useTenantRequestScope()
  const channelScope = useTenantRequestScope()
  const queryClient = useQueryClient()
  const router = useRouter()
  const WORKER_TABS = ['workers', 'channels', 'fingerprints', 'customTaskTypes'] as const
  function resolveWorkerTab(value: unknown): string {
    if (value === 'channels' && !canUseWorkerChannelFallback.value) return 'workers'
    return (WORKER_TABS as readonly string[]).includes(String(value)) ? String(value) : 'workers'
  }
  const activeTab = ref('workers')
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
  const workerPage = ref(1)
  const workerPageSize = ref(15)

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
      workerPage.value = 1
    },
  })

  const workerMultiStatusLabel = computed(() => {
    const raw = trimmedText(workerFilters.status)
    if (!raw.includes(',')) return ''
    const parts = raw
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)
      .map((code) => {
        const key = `enum.workerStatus.${code}`
        return te(key) ? t(key) : code
      })
    return parts.length ? `${t('workerManagement.statusLabel')}: ${parts.join(' / ')}` : ''
  })

  function clearWorkerMultiStatus() {
    workerFilters.status = ''
    workerPage.value = 1
  }

  const workerStatusSegmentItems = computed<StatusSegmentItem[]>(() => [
    { value: '', label: t('common.all'), tone: 'neutral' },
    ...workerStatusOptions.value.map((option) => {
      const value = String(option.value)
      const tone: StatusSegmentItem['tone'] =
        value === 'ONLINE'
          ? 'success'
          : value === 'DRAINING'
            ? 'warning'
            : value === 'OFFLINE'
              ? 'danger'
              : 'muted'
      const labelKey = `enum.workerStatus.${value}`
      return { value, label: te(labelKey) ? t(labelKey) : option.label, tone }
    }),
  ])

  const filteredWorkers = computed(() => {
    let r = allWorkerData.value ?? []
    const g = trimmedText(workerFilters.workerGroup)
    if (g) r = r.filter((x) => String(x.workerGroup ?? '') === g)
    const s = trimmedText(workerFilters.status)
    if (s) {
      // 支持 CSV 多值,如 OpsSummary「离线 Worker」卡片传 "OFFLINE,DECOMMISSIONED"
      // 与计数语义(OFFLINE + DECOMMISSIONED)对齐
      const requestedStatuses = s.split(',')
      const normalizedStatuses = requestedStatuses.map((status) => {
        const trimmedStatus = status.trim()
        return trimmedStatus.toUpperCase()
      })
      const nonEmptyStatuses = normalizedStatuses.filter(Boolean)
      const wanted = new Set(nonEmptyStatuses)
      r = r.filter((worker) => wanted.has(normalizedWorkerStatus(worker.status)))
    }
    const k = workerFilters.keyword.trim()
    if (k) r = r.filter((x) => String(x.workerCode ?? '').includes(k))
    return r
  })

  const workerTotal = computed(() => filteredWorkers.value.length)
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

  const workerTableRows = computed(() => {
    const pr = toPageResult(filteredWorkers.value, workerPage.value, workerPageSize.value)
    return pr.records
  })

  // 状态统计卡(还原设计 workercards):按全量(未过滤)数据聚合,点击联动状态筛选
  function normalizedWorkerStatus(status: string | null | undefined): string {
    const statusText = String(status ?? '')
    return statusText.toUpperCase()
  }

  const workerStats = computed(() => {
    const all = allWorkerData.value ?? []
    const by = (status: string) =>
      all.filter((worker) => normalizedWorkerStatus(worker.status) === status).length
    const offlineRows = all.filter((worker) =>
      ['OFFLINE', 'DECOMMISSIONED'].includes(normalizedWorkerStatus(worker.status)),
    )
    const offlineCodeList = offlineRows.slice(0, 4).map((worker) => {
      const workerName = worker.workerCode ?? worker.workerGroup
      const displayedWorkerName = workerName ?? t('workerManagement.unknownWorker')
      return String(displayedWorkerName)
    })
    if (offlineRows.length > 4) {
      offlineCodeList.push(
        t('workerManagement.moreOfflineWorkers', { count: offlineRows.length - 4 }),
      )
    }
    return {
      online: by('ONLINE'),
      draining: by('DRAINING'),
      offline: offlineRows.length,
      offlineCodes: offlineCodeList.join(', '),
    }
  })

  function toggleStatusFilter(status: string) {
    workerFilters.status = workerFilters.status === status ? '' : status
    workerPage.value = 1
    // 统计卡常显(含执行通道 tab):点击筛选时切回 Workers tab 展示结果
    activeTab.value = 'workers'
  }

  const statCards = computed<
    Array<{ status: string; label: string; value: number; tone: MetricTone }>
  >(() => [
    {
      status: 'ONLINE',
      label: t('workerManagement.statOnline'),
      value: workerStats.value.online,
      tone: 'success',
    },
    {
      status: 'DRAINING',
      label: t('enum.workerStatus.DRAINING'),
      value: workerStats.value.draining,
      tone: 'warning',
    },
    {
      status: 'OFFLINE',
      label: t('workerManagement.statOffline'),
      value: workerStats.value.offline,
      tone: 'danger',
    },
  ])

  /** 卡片描边跟状态走(dump:Draining=warning 边、离线=danger 边) */
  function cardStateClass(status: string | null | undefined) {
    const s = normalizedWorkerStatus(status)
    if (s === 'DRAINING') return 'wk-card--draining'
    if (s === 'OFFLINE' || s === 'DECOMMISSIONED') return 'wk-card--offline'
    return ''
  }

  function recommendedTimeoutText(timeoutMillis: number): string {
    const formattedTimeout = fmtDuration(timeoutMillis)
    return t('workerManagement.recommendedTimeout', { value: formattedTimeout })
  }

  // mini bar 口径:相对当前筛选结果中的负载峰值(后端无容量分母,不编造 x/y)
  const workerLoadPeak = computed(() =>
    filteredWorkers.value.reduce((peak, worker) => {
      const currentLoad = Number(worker.currentLoad ?? 0)
      return Math.max(peak, currentLoad)
    }, 0),
  )

  function loadBarWidth(row: ConsoleWorkerRegistryResponse): string {
    const peak = workerLoadPeak.value
    const load = Number(row.currentLoad ?? 0)
    const loadCanBeDisplayed = Boolean(peak) && Number.isFinite(load) && load > 0
    if (!loadCanBeDisplayed) return '0%'
    const loadPercent = Math.round((load / peak) * 100)
    const boundedLoadPercent = Math.min(100, loadPercent)
    return `${boundedLoadPercent}%`
  }

  /** 心跳相对时间(设计「♥ 3s 前」) */
  function relTime(iso: string | null | undefined): string {
    if (!iso) return '—'
    const currentTime = Date.now()
    const heartbeatDate = new Date(iso)
    const heartbeatTime = heartbeatDate.getTime()
    const diff = currentTime - heartbeatTime
    if (!Number.isFinite(diff) || diff < 0) return '—'
    const s = Math.floor(diff / 1000)
    if (s < 60) return t('workerManagement.hbSecondsAgo', { n: s })
    const m = Math.floor(s / 60)
    if (m < 60) return t('workerManagement.hbMinutesAgo', { n: m })
    const h = Math.floor(m / 60)
    return t('workerManagement.hbHoursAgo', { n: h })
  }

  function onWorkerSearch() {
    return runWorkerSearch(() => {
      workerPage.value = 1
    })
  }

  function resetWorkers() {
    return runWorkerReset(() => {
      workerFilters.workerGroup = ''
      workerFilters.status = ''
      workerFilters.keyword = ''
      workerPage.value = 1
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
    run: runLoadChannels,
  } = useListLoadState()
  const {
    filterBusy: channelQueryBusy,
    tableBlocking: channelTableBlocking,
    runSearch: runChannelSearch,
    runReset: runChannelReset,
    runRefresh: runChannelRefresh,
  } = useListFilterFeedback(channelLoading)
  const allChannelRows = ref<ConsoleFileChannelResponse[]>([])
  const channelRows = ref<ConsoleFileChannelResponse[]>([])
  const channelTypeOptions = ref<MetaOption[]>([])
  const channelDetailVisible = ref(false)
  const channelDetailRow = ref<ConsoleFileChannelResponse | null>(null)
  const claimedTasksVisible = ref(false)
  const claimedTasksLoading = ref(false)
  const claimedTasksError = ref(false)
  const claimedTasksWorker = ref('')
  const claimedTaskRows = ref<ConsoleWorkerClaimedTaskResponse[]>([])
  let claimedTasksRequestSequence = 0
  const channelTotal = ref(0)
  const channelPage = ref(1)
  const channelPageSize = ref(15)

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

  function sliceChannelPage() {
    const list = filteredChannels.value
    channelTotal.value = list.length
    const pr = toPageResult(list, channelPage.value, channelPageSize.value)
    channelRows.value = pr.records as ConsoleFileChannelResponse[]
  }

  async function loadChannels() {
    if (!canUseWorkerChannelFallback.value) return
    const scope = channelScope.begin()
    if (!scope.tenantId) return
    const isCurrent = () => channelScope.isCurrent(scope)
    await runLoadChannels(async () => {
      const channels = await queryFileChannels(scope.tenantId)
      if (!isCurrent()) return
      const enums = await getMetaEnums()
      if (!isCurrent()) return
      allChannelRows.value = channels
      channelTypeOptions.value = enums.channelType ?? []
      channelPage.value = 1
      sliceChannelPage()
    }, isCurrent)
  }

  function onChannelSearch() {
    return runChannelSearch(() => {
      channelPage.value = 1
      sliceChannelPage()
    })
  }

  function resetChannels() {
    return runChannelReset(() => {
      channelFilters.channelCode = ''
      channelFilters.channelType = ''
      channelPage.value = 1
      sliceChannelPage()
    })
  }

  function openChannelDetail(row: ConsoleFileChannelResponse) {
    channelDetailRow.value = row
    channelDetailVisible.value = true
  }

  watch(channelFilters, () => {
    channelPage.value = 1
    sliceChannelPage()
  })

  watch(
    [
      () => tenant.tenantId,
      () => auth.isLoggedIn,
      () => auth.profileLoaded,
      () => auth.userInfo?.username,
      canUseWorkerChannelFallback,
    ],
    () => {
      channelScope.begin()
      if (!canUseWorkerChannelFallback.value && activeTab.value === 'channels') {
        activeTab.value = 'workers'
      }
      allChannelRows.value = []
      channelRows.value = []
      channelTypeOptions.value = []
      channelTotal.value = 0
      channelPage.value = 1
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
  watch(
    () => route.query.tab,
    (tab) => {
      const next = resolveWorkerTab(tab)
      if (next !== activeTab.value) activeTab.value = next
    },
    { immediate: true },
  )
  watch(activeTab, (tab) => {
    if (tab === 'workers' && !route.query.tab) return
    if (route.query.tab !== tab && typeof router?.replace === 'function') {
      void router.replace({ query: { ...route.query, tab } })
    }
  })

  // Worker 列表筛选条件与 URL 双向同步（刷新不丢状态）
  watch(
    () => [workerFilters.status, workerFilters.workerGroup, workerFilters.keyword] as const,
    ([status, group, workerCode]) => {
      if (activeTab.value !== 'workers' || typeof router?.replace !== 'function') return
      const next: Record<string, string> = {}
      if (route.query.tab) next.tab = String(route.query.tab)
      if (status.trim()) next.status = status.trim()
      if (group.trim()) next.group = group.trim()
      if (workerCode.trim()) next.workerCode = workerCode.trim()
      const curStatus = String(route.query.status ?? '')
      const curGroup = String(route.query.group ?? '')
      const curCode = String(route.query.workerCode ?? '')
      if (
        curStatus === (next.status ?? '') &&
        curGroup === (next.group ?? '') &&
        curCode === (next.workerCode ?? '')
      ) {
        return
      }
      void router.replace({ query: next })
    },
  )
</script>

<style scoped src="./WorkerManagement.css"></style>
