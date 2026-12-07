<template>
  <PageContainer>
    <PageHeader>
      <template #actions>
        <el-button type="primary" :icon="Refresh" :loading="loading" @click="loadAll()">
          {{ t('schedulerSnapshot.headerRefresh') }}
        </el-button>
        <el-button
          v-if="canManageSystem && schedulerState === 'running'"
          type="warning"
          :icon="Pause"
          :loading="pauseLoading"
          :disabled="writesFrozen"
          @click="confirmPauseAll"
        >
          {{ t('schedulerSnapshot.headerPauseAll') }}
        </el-button>
        <el-button
          v-else-if="canManageSystem && schedulerState === 'paused'"
          type="success"
          :icon="Play"
          :loading="resumeLoading"
          :disabled="writesFrozen"
          @click="confirmResumeAll"
        >
          {{ t('schedulerSnapshot.headerResumeAll') }}
        </el-button>
        <el-tooltip v-else-if="canManageSystem" :content="t('schedulerSnapshot.statusUnknownTip')">
          <span>
            <el-button disabled :icon="Pause">{{ t('schedulerSnapshot.statusUnknown') }}</el-button>
          </span>
        </el-tooltip>
        <el-button
          v-if="canOpenPath('/governance/queues')"
          @click="router.push('/governance/queues')"
        >
          {{ t('queueConfig.sectionQueues') }}
        </el-button>
      </template>
    </PageHeader>

    <el-alert
      v-if="loadError && snap"
      class="snapshot-alert"
      type="error"
      show-icon
      :closable="false"
      :title="t('schedulerSnapshot.loadErrorTitle')"
      :description="loadErrorDescription"
    >
      <template #default>
        <div class="snapshot-alert__actions">
          <CopyableText v-if="loadErrorTrace" :text="loadErrorTrace">
            <span>{{ t('schedulerSnapshot.errorTrace', { trace: loadErrorTrace }) }}</span>
          </CopyableText>
          <el-button type="primary" plain size="small" :loading="loading" @click="loadAll()">
            {{ t('common.retry') }}
          </el-button>
          <el-button plain size="small" @click="router.push('/ops/diagnostic')">
            {{ t('schedulerSnapshot.openDiagnostic') }}
          </el-button>
        </div>
      </template>
    </el-alert>

    <SectionCard v-if="!snap && !loading" class="mt">
      <EmptyState
        variant="service-down"
        :title="t('schedulerSnapshot.loadErrorTitle')"
        :description="t('schedulerSnapshot.loadErrorDescription')"
      >
        <template #action>
          <div class="snapshot-empty-actions">
            <el-button type="primary" :icon="Refresh" @click="loadAll()">
              {{ t('common.retry') }}
            </el-button>
            <el-button @click="router.push('/ops/diagnostic')">
              {{ t('schedulerSnapshot.openDiagnostic') }}
            </el-button>
          </div>
          <CopyableText v-if="loadErrorTrace" :text="loadErrorTrace">
            <span>{{ t('schedulerSnapshot.errorTrace', { trace: loadErrorTrace }) }}</span>
          </CopyableText>
        </template>
      </EmptyState>
    </SectionCard>

    <div v-if="snap" class="snapshot-meta-bar">
      <div class="snapshot-meta-bar__left">
        <span class="snapshot-meta-bar__time">{{ fmtDatetime(snap.generatedAt) }}</span>
        <el-tag size="small" effect="plain" :type="schedulerStateTagType">
          {{ schedulerStateLabel }}
        </el-tag>
        <el-tag size="small" effect="plain" type="info">
          {{ t('schedulerSnapshot.tenantLabel', { id: snap.tenantId }) }}
        </el-tag>
      </div>

      <div v-if="Array.isArray(snap.workers)" class="snapshot-meta-bar__right">
        <button
          type="button"
          class="snapshot-health-chip"
          :class="{ 'is-danger': workerStates.offline > 0 }"
          @click="openSnapshotPanel('workers')"
        >
          {{ t('schedulerSnapshot.offlineWorkers', { count: workerStates.offline }) }}
        </button>
        <button
          type="button"
          class="snapshot-health-chip"
          :class="{ 'is-warning': workerStates.draining > 0 }"
          @click="openSnapshotPanel('workers')"
        >
          {{ t('schedulerSnapshot.drainingWorkers', { count: workerStates.draining }) }}
        </button>
        <button
          v-if="workerStates.unknown"
          type="button"
          class="snapshot-health-chip"
          @click="openSnapshotPanel('workers')"
        >
          {{ t('schedulerSnapshot.unknownWorkers', { count: workerStates.unknown }) }}
        </button>
      </div>
    </div>

    <SectionCard v-if="snap" class="snapshot-workbench">
      <el-tabs v-model="activePanel" class="pill-tabs snapshot-primary-tabs">
        <el-tab-pane v-for="tab in kpiTabs" :key="tab.key" :name="tab.key">
          <template #label>
            <span class="snapshot-tab-label">
              <span>{{ tab.label }}</span>
              <span class="snapshot-tab-count">{{ tab.value }}</span>
            </span>
          </template>
        </el-tab-pane>
        <el-tab-pane v-if="canReadWaits" name="waits">
          <template #label>
            <span class="snapshot-tab-label">
              <span>{{ t('dependencyWaits.title') }}</span>
            </span>
          </template>
        </el-tab-pane>
      </el-tabs>

      <div
        v-show="activePanel === 'policies'"
        id="snapshot-panel-policies"
        class="detail-pane"
        role="tabpanel"
        aria-labelledby="snapshot-tab-policies"
      >
        <el-table
          v-loading="loading"
          :data="pagedPolicies.records"
          stripe
          border
          size="small"
          class="console-table"
        >
          <template #empty>
            <EmptyState variant="empty" :description="t('common.noData')" :image-size="80" />
          </template>
          <el-table-column
            :label="t('schedulerSnapshot.colPolicy')"
            :min-width="isMobile ? 160 : 170"
          >
            <template #default="{ row }">
              <div class="cell-stack">
                <div class="cell-main">
                  <CopyableText :text="String(row.policyCode ?? '')" :copyable="false">
                    <el-tag size="small" effect="plain" type="primary">{{ row.policyCode }}</el-tag>
                  </CopyableText>
                  <CopyableText :text="String(row.fairShareGroup ?? '')" :copyable="false">
                    <el-tag size="small" effect="plain" :type="tagTypeForKey(row.fairShareGroup)">
                      {{ row.fairShareGroup }}
                    </el-tag>
                  </CopyableText>
                </div>
                <div class="cell-sub">
                  {{ t('schedulerSnapshot.quotaResetPolicyLabel') }}:
                  <el-tag size="small" effect="plain" type="info">{{
                    row.quotaResetPolicy
                  }}</el-tag>
                </div>
              </div>
            </template>
          </el-table-column>
          <el-table-column
            prop="fairShareWeight"
            :label="t('schedulerSnapshot.colWeight')"
            width="56"
          />
          <el-table-column
            prop="activeJobs"
            :label="t('schedulerSnapshot.colActiveJobs')"
            width="74"
          />
          <el-table-column
            prop="activePartitions"
            :label="t('schedulerSnapshot.colActivePartitions')"
            width="74"
          />
          <el-table-column
            prop="effectiveTenantJobCap"
            :label="t('schedulerSnapshot.colTenantJobCap')"
            width="84"
          />
          <el-table-column
            prop="effectiveTenantPartitionCap"
            :label="t('schedulerSnapshot.colTenantPartitionCap')"
            width="88"
          />
          <el-table-column
            prop="maxRunningJobsPerTenant"
            :label="t('schedulerSnapshot.colMaxRunningJobsPerTenant')"
            width="92"
          />
          <el-table-column
            prop="burstLimit"
            :label="t('schedulerSnapshot.colBurstLimit')"
            width="74"
          />
          <el-table-column
            prop="partitionBurstLimit"
            :label="t('schedulerSnapshot.colPartitionBurstLimit')"
            width="86"
          />
          <el-table-column
            prop="quotaBurstRemaining"
            :label="t('schedulerSnapshot.colQuotaBurstRemaining')"
            width="74"
          />
          <el-table-column
            prop="quotaBurstPeakBorrowed"
            :label="t('schedulerSnapshot.colQuotaBurstPeakBorrowed')"
            width="90"
          />
          <el-table-column
            prop="groupSharedMaxRunningJobs"
            :label="t('schedulerSnapshot.colGroupSharedMax')"
            width="82"
          />
          <DatetimeColumn
            prop="quotaResetWindowExpiresAt"
            :label="t('schedulerSnapshot.colQuotaWindow')"
            width="144"
          />
          <el-table-column
            :label="t('schedulerSnapshot.colActions')"
            width="120"
            :fixed="isMobile ? false : 'right'"
          >
            <template #default="{ row }">
              <el-button
                type="primary"
                plain
                size="small"
                :icon="DocumentCopy"
                @click="copyCode(String(row.policyCode ?? ''))"
              >
                {{ t('schedulerSnapshot.actionCopyCode') }}
              </el-button>
            </template>
          </el-table-column>
        </el-table>
        <TablePagerBar
          :page="pagePolicies"
          :page-size="pageSize"
          :total="pagedPolicies.total"
          @update:page="setPagePolicies"
          @update:page-size="onDetailPageSizeChange"
        />
      </div>

      <div
        v-show="activePanel === 'queues'"
        id="snapshot-panel-queues"
        class="detail-pane"
        role="tabpanel"
        aria-labelledby="snapshot-tab-queues"
      >
        <SchedulerQueueTable
          :records="pagedQueues.records"
          :loading="loading"
          :page="pageQueues"
          :page-size="pageSize"
          :total="pagedQueues.total"
          @update:page="setPageQueues"
          @update:page-size="onDetailPageSizeChange"
        />
      </div>

      <div
        v-show="activePanel === 'workers'"
        id="snapshot-panel-workers"
        class="detail-pane"
        role="tabpanel"
        aria-labelledby="snapshot-tab-workers"
      >
        <el-table
          v-loading="loading"
          :data="pagedWorkers.records"
          stripe
          border
          size="small"
          class="console-table"
        >
          <template #empty>
            <EmptyState variant="empty" :description="t('common.noData')" :image-size="80" />
          </template>
          <el-table-column
            :label="t('schedulerSnapshot.colWorker')"
            :min-width="isMobile ? 200 : 280"
          >
            <template #default="{ row }">
              <div class="cell-stack">
                <div class="cell-main">
                  <CopyableText :text="String(row.workerCode ?? '')" :copyable="false">
                    <el-tag size="small" effect="plain" type="info">{{ row.workerCode }}</el-tag>
                  </CopyableText>
                  <CopyableText :text="String(row.workerGroup ?? '')" :copyable="false">
                    <el-tag size="small" effect="plain" :type="tagTypeForKey(row.workerGroup)">
                      {{ row.workerGroup }}
                    </el-tag>
                  </CopyableText>
                  <StatusTag :value="row.status" category="worker" />
                </div>
                <div class="cell-sub">
                  {{ t('schedulerSnapshot.heartbeatLabel') }}: {{ fmtDatetime(row.heartbeatAt) }}
                </div>
              </div>
            </template>
          </el-table-column>
          <el-table-column :label="t('schedulerSnapshot.colCurrentLoad')" width="240">
            <template #default="{ row }">
              <span>{{ row.currentLoad ?? '—' }}</span>
            </template>
          </el-table-column>
          <el-table-column
            :label="t('schedulerSnapshot.colActions')"
            width="120"
            :fixed="isMobile ? false : 'right'"
          >
            <template #default="{ row }">
              <el-button
                type="primary"
                plain
                size="small"
                :icon="DocumentCopy"
                @click="copyCode(String(row.workerCode ?? ''))"
              >
                {{ t('schedulerSnapshot.actionCopyCode') }}
              </el-button>
            </template>
          </el-table-column>
        </el-table>
        <TablePagerBar
          :page="pageWorkers"
          :page-size="pageSize"
          :total="pagedWorkers.total"
          @update:page="setPageWorkers"
          @update:page-size="onDetailPageSizeChange"
        />
      </div>

      <div
        v-show="activePanel === 'history'"
        id="snapshot-panel-history"
        class="detail-pane"
        role="tabpanel"
        aria-labelledby="snapshot-tab-history"
      >
        <el-table
          v-loading="histLoading"
          :data="pagedHistory.records"
          stripe
          border
          size="small"
          class="console-table"
        >
          <template #empty>
            <EmptyState variant="empty" :description="t('common.noData')" :image-size="80" />
          </template>
          <DatetimeColumn
            v-if="!isMobile"
            prop="snapshotAt"
            :label="t('schedulerSnapshot.colTime')"
            width="148"
          />
          <el-table-column
            :label="t('schedulerSnapshot.colPolicyGroup')"
            :min-width="isMobile ? 160 : 176"
          >
            <template #default="{ row }">
              <div class="cell-stack">
                <div class="cell-main">
                  <CopyableText :text="String(row.policyCode ?? '')" :copyable="false">
                    <el-tag size="small" effect="plain" type="primary">{{ row.policyCode }}</el-tag>
                  </CopyableText>
                  <CopyableText :text="String(row.fairShareGroup ?? '')" :copyable="false">
                    <el-tag size="small" effect="plain" :type="tagTypeForKey(row.fairShareGroup)">
                      {{ row.fairShareGroup }}
                    </el-tag>
                  </CopyableText>
                </div>
                <div class="cell-sub">
                  {{ t('schedulerSnapshot.quotaResetPolicyLabel') }}:
                  <el-tag size="small" effect="plain" type="info">{{
                    row.quotaResetPolicy
                  }}</el-tag>
                </div>
              </div>
            </template>
          </el-table-column>
          <DatetimeColumn
            v-if="isMobile"
            prop="snapshotAt"
            :label="t('schedulerSnapshot.colTime')"
            width="148"
          />
          <el-table-column
            prop="activeJobs"
            :label="t('schedulerSnapshot.colActiveJobs')"
            width="76"
            align="right"
          />
          <el-table-column
            prop="activePartitions"
            :label="t('schedulerSnapshot.colActivePartitions')"
            width="86"
            align="right"
          />
          <el-table-column
            prop="effectiveJobCap"
            :label="t('schedulerSnapshot.colEffectiveJobCap')"
            width="92"
            align="right"
          />
          <el-table-column
            prop="maxJobsBase"
            :label="t('schedulerSnapshot.colMaxJobsBase')"
            width="88"
            align="right"
          />
          <el-table-column
            prop="burstLimit"
            :label="t('schedulerSnapshot.colBurstLimit')"
            width="76"
            align="right"
          />
          <el-table-column
            prop="groupActiveJobs"
            :label="t('schedulerSnapshot.colGroupActiveJobs')"
            width="92"
            align="right"
          />
          <el-table-column
            prop="groupMaxJobs"
            :label="t('schedulerSnapshot.colGroupMaxJobs')"
            width="84"
            align="right"
          />
          <el-table-column
            prop="onlineWorkers"
            :label="t('schedulerSnapshot.colOnlineWorkers')"
            width="86"
            align="right"
          />
        </el-table>
        <TablePagerBar
          :page="pageHistory"
          :page-size="pageSize"
          :total="pagedHistory.total"
          @update:page="setPageHistory"
          @update:page-size="onDetailPageSizeChange"
        />
      </div>
      <div
        v-if="canReadWaits && activePanel === 'waits'"
        id="snapshot-dependency-waits"
        class="detail-pane"
      >
        <DependencyWaitPanel embedded />
      </div>
    </SectionCard>

    <DependencyWaitPanel v-if="canReadWaits && !snap" id="snapshot-dependency-waits" class="mt" />
  </PageContainer>
</template>

<script setup lang="ts">
  import { AUTHORITY_ROLES } from '@/constants/role'
  import { computed, nextTick, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useRoute, useRouter } from 'vue-router'
  import { ElMessage } from 'element-plus'
  import { Copy as DocumentCopy, Pause, Play, RefreshCw as Refresh } from '@lucide/vue'
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import { fmtDatetime } from '@/utils/datetime'
  import {
    errorCorrelation,
    summarizeWorkerStates,
    tagTypeForKey,
  } from './schedulerSnapshotPresentation'
  import {
    getSchedulerSnapshot,
    getSchedulerSnapshotHistory,
    getSchedulerStatus,
    pauseAllSchedulers,
    resumeAllSchedulers,
  } from '@/api/scheduler'
  import { toPageResult } from '@/api/adapters'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { usePermission } from '@/composables/usePermission'
  import { useRouteAccess } from '@/composables/useRouteAccess'
  import { useResponsive } from '@/composables/useResponsive'
  import { useCopy } from '@/composables/useCopy'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import PageContainer from '@/components/common/PageContainer.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import SchedulerQueueTable from './components/SchedulerQueueTable.vue'
  import DependencyWaitPanel from './components/DependencyWaitPanel.vue'
  import type {
    ConsoleSchedulerSnapshotHistoryResponse,
    ConsoleSchedulerSnapshotResponse,
  } from '@/types/console-api'

  const { t } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()
  const { canOpenPath } = useRouteAccess()
  type PanelKey = 'policies' | 'queues' | 'workers' | 'history' | 'waits'
  type KpiPanelKey = 'policies' | 'queues' | 'workers' | 'history'
  type KpiVariant = 'primary' | 'success' | 'warning' | 'info'

  const tenant = useTenantStore()
  const { isMobile } = useResponsive()
  const { copy: copyCode } = useCopy()
  const snapshotScope = useTenantRequestScope()
  const { canManageSystem, hasPermission } = usePermission()
  const { writesFrozen } = useWriteAvailability()
  const loading = ref(false)
  const histLoading = ref(false)
  const pauseLoading = ref(false)
  const resumeLoading = ref(false)
  const snap = ref<ConsoleSchedulerSnapshotResponse | null>(null)
  const history = ref<ConsoleSchedulerSnapshotHistoryResponse[]>([])
  const schedulerStatus = ref('')
  const loadError = ref(false)
  const loadErrorTrace = ref('')
  const lastSuccessfulAt = ref<string | null>(null)
  const workerStates = computed(() => summarizeWorkerStates(snap.value?.workers ?? []))
  const canReadWaits = computed(() =>
    [AUTHORITY_ROLES.ADMIN, AUTHORITY_ROLES.AUDITOR, AUTHORITY_ROLES.TENANT_ADMIN].some((role) =>
      hasPermission(role),
    ),
  )
  const validPanels = new Set<PanelKey>(['policies', 'queues', 'workers', 'history', 'waits'])
  function resolvePanelFromQuery(raw: unknown): PanelKey {
    const value = typeof raw === 'string' ? (raw as PanelKey) : 'queues'
    if (value === 'waits' && !canReadWaits.value) return 'queues'
    return validPanels.has(value) ? value : 'queues'
  }
  const activePanel = ref<PanelKey>(resolvePanelFromQuery(route.query.tab))

  watch(
    () => route.query.tab,
    (tab) => {
      const next = resolvePanelFromQuery(tab)
      if (next !== activePanel.value) activePanel.value = next
    },
  )
  watch(activePanel, (tab) => {
    const nextQuery: Record<string, unknown> = { ...route.query, tab }
    if (tab !== 'waits') delete nextQuery.waitTab
    if (route.query.tab !== tab || (tab !== 'waits' && route.query.waitTab)) {
      void router.replace({ query: nextQuery as Record<string, string> })
    }
  })

  function openSnapshotPanel(panel: KpiPanelKey) {
    activePanel.value = panel
    nextTick(() => document.getElementById(`snapshot-panel-${panel}`)?.scrollIntoView())
  }

  const snapshotFailed = ref(false)
  const loadErrorDescription = computed(() => {
    if (!snapshotFailed.value) return t('schedulerSnapshot.partialDescription')

    const lastSuccessfulTime = fmtDatetime(lastSuccessfulAt.value)
    return t('schedulerSnapshot.staleDescription', { time: lastSuccessfulTime })
  })

  const pageSize = ref(15)
  const pagePolicies = ref(1)
  const pageQueues = ref(1)
  const pageWorkers = ref(1)
  const pageHistory = ref(1)

  const schedulerState = computed<'running' | 'paused' | 'unknown'>(() => {
    const status = schedulerStatus.value.toUpperCase()
    if (status === 'ALL_PAUSED' || status === 'PAUSED') return 'paused'
    if (status === 'RUNNING' || status === 'ALL_RESUMED') return 'running'
    return 'unknown'
  })
  const schedulerStateLabel = computed(() =>
    schedulerState.value === 'paused'
      ? t('schedulerSnapshot.statusPaused')
      : schedulerState.value === 'running'
        ? t('schedulerSnapshot.statusRunning')
        : t('schedulerSnapshot.statusUnknown'),
  )
  const schedulerStateTagType = computed(() =>
    schedulerState.value === 'paused'
      ? 'warning'
      : schedulerState.value === 'running'
        ? 'success'
        : 'info',
  )

  const kpiTabs = computed<{ key: PanelKey; label: string; value: number; variant: KpiVariant }[]>(
    () => [
      {
        key: 'policies',
        label: t('schedulerSnapshot.kpiPolicies'),
        value: snap.value?.policies?.length ?? 0,
        variant: 'primary',
      },
      {
        key: 'queues',
        label: t('schedulerSnapshot.kpiQueues'),
        value: snap.value?.queues?.length ?? 0,
        variant: 'success',
      },
      {
        key: 'workers',
        label: t('schedulerSnapshot.kpiWorkers'),
        value: snap.value?.workers?.length ?? 0,
        variant: 'warning',
      },
      {
        key: 'history',
        label: t('schedulerSnapshot.kpiHistory'),
        value: history.value.length,
        variant: 'info',
      },
    ],
  )

  const pagedPolicies = computed(() =>
    toPageResult(snap.value?.policies ?? [], pagePolicies.value, pageSize.value),
  )
  const pagedQueues = computed(() =>
    toPageResult(snap.value?.queues ?? [], pageQueues.value, pageSize.value),
  )
  const pagedWorkers = computed(() =>
    toPageResult(snap.value?.workers ?? [], pageWorkers.value, pageSize.value),
  )
  const pagedHistory = computed(() =>
    toPageResult(history.value, pageHistory.value, pageSize.value),
  )

  function setPagePolicies(p: number) {
    pagePolicies.value = p
  }

  function setPageQueues(p: number) {
    pageQueues.value = p
  }

  function setPageWorkers(p: number) {
    pageWorkers.value = p
  }

  function setPageHistory(p: number) {
    pageHistory.value = p
  }

  function onDetailPageSizeChange(s: number) {
    pageSize.value = s
    pagePolicies.value = 1
    pageQueues.value = 1
    pageWorkers.value = 1
    pageHistory.value = 1
  }

  async function loadAll(silent = false) {
    const scope = snapshotScope.begin()
    if (!scope.tenantId) return
    loading.value = true
    histLoading.value = true
    const [snapResult, historyResult, statusResult] = await Promise.allSettled([
      getSchedulerSnapshot(scope.tenantId, true),
      getSchedulerSnapshotHistory(scope.tenantId, undefined, true),
      getSchedulerStatus(true),
    ])
    if (!snapshotScope.isCurrent(scope)) return
    const snapOk = snapResult.status === 'fulfilled'
    const histOk = historyResult.status === 'fulfilled'
    const statusOk = statusResult.status === 'fulfilled'
    if (snapResult.status === 'fulfilled') snap.value = snapResult.value
    if (historyResult.status === 'fulfilled') history.value = historyResult.value
    if (statusResult.status === 'fulfilled') schedulerStatus.value = statusResult.value.status
    else schedulerStatus.value = ''
    loadError.value = !snapOk || !histOk || !statusOk
    const rejectedResults = [snapResult, historyResult, statusResult].filter(
      (result) => result.status === 'rejected',
    )
    const errorCorrelations = rejectedResults.map((result) => errorCorrelation(result.reason))
    loadErrorTrace.value = errorCorrelations.find(Boolean) ?? ''
    snapshotFailed.value = !snapOk
    if (snapOk) {
      const generatedAt = snapResult.value.generatedAt
      if (generatedAt) {
        lastSuccessfulAt.value = generatedAt
      } else {
        const currentDate = new Date()
        const currentTimestamp = currentDate.toISOString()
        lastSuccessfulAt.value = currentTimestamp
      }
    }
    loading.value = false
    histLoading.value = false
    const shouldShowRefreshSuccess = !silent && snapOk && histOk && statusOk
    if (shouldShowRefreshSuccess) {
      ElMessage.success(t('schedulerSnapshot.refreshDone'))
    }
  }

  watch(
    () => tenant.tenantId,
    () => {
      snap.value = null
      history.value = []
      schedulerStatus.value = ''
      lastSuccessfulAt.value = null
      loadError.value = false
      loadErrorTrace.value = ''
      snapshotFailed.value = false
      loading.value = false
      histLoading.value = false
    },
    { flush: 'sync' },
  )

  useTenantReload(() => loadAll(true))

  async function confirmPauseAll() {
    try {
      await confirmDanger({
        reversible: true,
        verb: t('schedulerSnapshot.pauseAllConfirmVerb'),
        target: t('schedulerSnapshot.confirmAllTarget'),
        consequence: t('schedulerSnapshot.pauseAllConfirmConsequence'),
        confirmButtonText: t('schedulerSnapshot.pauseAllConfirmButton'),
      })
      pauseLoading.value = true
      await pauseAllSchedulers()
      schedulerStatus.value = 'ALL_PAUSED'
      ElMessage.success(t('schedulerSnapshot.pauseSuccess'))
      await loadAll()
    } catch {
      /* cancel */
    } finally {
      pauseLoading.value = false
    }
  }

  async function confirmResumeAll() {
    try {
      await confirmDanger({
        reversible: true,
        verb: t('schedulerSnapshot.resumeAllConfirmVerb'),
        target: t('schedulerSnapshot.confirmAllTarget'),
        consequence: t('schedulerSnapshot.resumeAllConfirmConsequence'),
        confirmButtonText: t('schedulerSnapshot.resumeAllConfirmButton'),
      })
      resumeLoading.value = true
      await resumeAllSchedulers()
      schedulerStatus.value = 'ALL_RESUMED'
      ElMessage.success(t('schedulerSnapshot.resumeSuccess'))
      await loadAll()
    } catch {
      /* cancel */
    } finally {
      resumeLoading.value = false
    }
  }
</script>

<style scoped>
  .snapshot-overview {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .snapshot-meta-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px 16px;
    padding: 10px 14px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
  }

  .snapshot-meta-bar__left,
  .snapshot-meta-bar__right {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  .snapshot-meta-bar__title {
    font-size: 13.5px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .snapshot-meta-bar__time {
    font-size: 12px;
    font-family: var(--font-mono);
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .snapshot-health-chip {
    display: inline-flex;
    align-items: center;
    height: 26px;
    padding: 0 10px;
    border-radius: 999px;
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font-size: 12px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
    transition:
      border-color 0.14s ease,
      background-color 0.14s ease,
      color 0.14s ease;
  }

  .snapshot-health-chip:hover {
    border-color: var(--color-border-strong, var(--color-border));
    background: var(--color-bg-card);
    color: var(--color-text-primary);
  }

  .snapshot-health-chip.is-danger {
    border-color: var(--el-color-danger-light-5);
    background: var(--el-color-danger-light-9);
    color: var(--el-color-danger-dark-2);
  }

  .snapshot-health-chip.is-warning {
    border-color: var(--el-color-warning-light-5);
    background: var(--el-color-warning-light-9);
    color: var(--el-color-warning-dark-2);
  }

  .mt {
    margin-top: 14px;
  }

  .snapshot-alert {
    margin-bottom: var(--space-md);
  }

  .snapshot-alert__actions {
    display: flex;
    align-items: center;
    gap: var(--space-sm);
    flex-wrap: wrap;
  }

  .snapshot-empty-actions {
    display: flex;
    justify-content: center;
    flex-wrap: wrap;
    gap: var(--space-sm);
  }

  .card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-md);
    flex-wrap: wrap;
  }

  .card-title {
    display: inline-flex;
    align-items: center;
    gap: var(--space-sm);
    font-size: 14px;
    font-weight: 650;
    color: var(--color-text-primary);
  }

  .dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-text-primary) 4%, transparent);
  }

  .dot--primary {
    background: var(--color-primary);
  }
  .dot--success {
    background: var(--color-success);
  }
  .dot--warning {
    background: var(--color-warning);
  }
  .dot--info {
    background: var(--color-text-tertiary);
  }

  .snapshot-workbench {
    margin-top: 12px;
  }

  .snapshot-primary-tabs :deep(.el-tabs__content) {
    display: none !important;
  }

  .snapshot-primary-tabs :deep(.el-tabs__header) {
    margin-bottom: 14px;
  }

  .snapshot-tab-label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .snapshot-tab-count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 18px;
    padding: 0 6px;
    border-radius: 999px;
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
    font-size: 11px;
    font-weight: 600;
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .detail-pane {
    min-width: 0;
  }

  .cell-stack {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .cell-main {
    display: inline-flex;
    align-items: center;
    gap: var(--space-sm);
    flex-wrap: wrap;
    min-width: 0;
    max-width: 100%;
  }

  .cell-sub {
    font-size: 12px;
    color: var(--color-text-tertiary);
  }

  @media (max-width: 1120px) {
    .kpis--five {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  @media (max-width: 960px) {
    .kpis,
    .kpis--five {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 520px) {
    .kpis,
    .kpis--five {
      grid-template-columns: 1fr;
    }
  }
</style>
