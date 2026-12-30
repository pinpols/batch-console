<template>
  <PageContainer>
    <PageHeader />
    <el-alert
      v-if="progressUnavailable"
      class="pipeline-stage-error"
      type="warning"
      show-icon
      :closable="false"
      :title="t('filePipelineObservability.progressUnavailable')"
    />

    <el-alert
      v-if="fileSummaryUnavailable"
      type="warning"
      show-icon
      :closable="false"
      :title="t('filePipelineObservability.fileSummaryUnavailable')"
    />

    <div v-if="currentFile" class="current-file-bar">
      <span class="current-file-bar__label">{{ t('filePipelineObservability.currentFile') }}</span>
      <span v-if="currentFile.fileName" class="current-file-bar__name">
        {{ currentFile.fileName }}
      </span>
      <router-link
        v-if="currentFile.fileId"
        class="cell-link"
        :to="`/files/list?fileId=${currentFile.fileId}`"
      >
        #{{ currentFile.fileId }}
      </router-link>
      <span v-if="!currentFile.fileName && !currentFile.fileId" class="muted">—</span>
    </div>

    <div class="workspace-card">
      <div class="workspace-card__body">
        <el-tabs v-model="activeTab" class="pill-tabs" @tab-change="onTabChange">
          <el-tab-pane :label="t('filePipelineObservability.tabPipelines')" name="pipelines">
            <div
              class="pipeline-workspace"
              :class="{ 'pipeline-workspace--empty': !selectedPipeline && !pipelineRows.length }"
            >
              <ProTable
                class="pipeline-workspace__master"
                :data="pipelineRows"
                :loading="tableBlocking"
                :total="total"
                auto-fill-height
                v-model:page="page"
                v-model:page-size="pageSize"
                @change="onPageChange"
                :error="loadError"
                :on-retry="loadPipelines"
                :has-active-filters="!!kwApplied.trim()"
                @reset="onReset"
                @row-click="selectPipeline"
              >
                <template #query>
                  <ListPageQueryBar
                    :filter-busy="queryActionBusy"
                    :refresh-busy="loading"
                    :disabled="loading"
                    @search="onSearch"
                    @reset="onReset"
                    @refresh="refreshTab"
                  >
                    <template #prepend>
                      <OpsListToolbar
                        :status="live.status.value"
                        :last-refreshed-at="live.lastRefreshedAt.value"
                      />
                    </template>
                    <el-form-item :label="t('filePipelineObservability.keywordLabel')">
                      <el-input
                        class="query-w-280"
                        v-model="kwDraft"
                        clearable
                        :placeholder="t('filePipelineObservability.pipelinesKw')"
                      />
                    </el-form-item>
                  </ListPageQueryBar>
                </template>
                <el-table-column prop="id" :label="t('filePipelineObservability.colId')" width="84">
                  <template #default="{ row }">
                    <button
                      type="button"
                      class="pipeline-row-select cell-link"
                      :aria-pressed="selectedPipeline?.id === row.id"
                      :aria-label="t('filePipelineObservability.selectedRun', { id: row.id })"
                      @click.stop="selectPipeline(row as ConsoleFilePipelineResponse)"
                    >
                      #{{ row.id }}
                    </button>
                  </template>
                </el-table-column>
                <el-table-column
                  prop="jobCode"
                  :label="t('filePipelineObservability.colJob')"
                  min-width="124"
                >
                  <template #default="{ row }"
                    ><CopyableText v-if="row.jobCode" :text="row.jobCode"
                  /></template>
                </el-table-column>
                <el-table-column
                  prop="pipelineType"
                  :label="t('filePipelineObservability.colType')"
                  width="104"
                >
                  <template #default="{ row }">
                    <span v-if="row.pipelineType" class="pipeline-inline-icon">
                      <component
                        :is="resolveWorkerTypeIcon(row.pipelineType)"
                        :size="13"
                        class="pipeline-inline-icon__svg"
                        aria-hidden="true"
                      />
                      <span>{{ row.pipelineType }}</span>
                    </span>
                    <span v-else class="cell-empty">—</span>
                  </template>
                </el-table-column>
                <el-table-column
                  prop="runStatus"
                  :label="t('filePipelineObservability.colStatus')"
                  width="116"
                >
                  <template #default="{ row }">
                    <StatusTag :value="String(row.runStatus ?? '')" category="workflow" />
                  </template>
                </el-table-column>
                <el-table-column
                  prop="currentStage"
                  :label="t('filePipelineObservability.colCurrentStage')"
                  width="112"
                  show-overflow-tooltip
                >
                  <template #default="{ row }">
                    <span v-if="row.currentStage" class="pipeline-inline-icon">
                      <component
                        :is="resolveExecutionStepIcon('STAGE', row.currentStage)"
                        :size="13"
                        class="pipeline-inline-icon__svg"
                        aria-hidden="true"
                      />
                      <span>{{ stageLabel(row.currentStage) }}</span>
                    </span>
                    <span v-else class="cell-empty">—</span>
                  </template>
                </el-table-column>
                <el-table-column
                  prop="relatedJobInstanceId"
                  :label="t('filePipelineObservability.colRelatedInstance')"
                  width="104"
                >
                  <template #default="{ row }">
                    <router-link
                      v-if="row.relatedJobInstanceId"
                      class="cell-link mono"
                      :to="`/monitor/job-instances/${row.relatedJobInstanceId}`"
                      @click.stop
                    >
                      #{{ row.relatedJobInstanceId }}
                    </router-link>
                    <span v-else class="cell-empty">—</span>
                  </template>
                </el-table-column>
                <DatetimeColumn prop="startedAt" :label="t('filePipelineObservability.colStart')" />
              </ProTable>
              <aside v-if="selectedPipeline" class="pipeline-workspace__detail">
                <el-alert
                  v-if="selectedPipelineProgress && !selectedPipelineProgress.stageGraphAvailable"
                  :title="t('filePipelineObservability.stageVersionUnavailable')"
                  type="warning"
                  :closable="false"
                />
                <SelectedPipelinePanel
                  :pipeline="selectedPipelineDisplay!"
                  :stages="selectedStages"
                  :selected-code="selectedStageCode"
                  :loading="selectedStepsLoading"
                  :load-error="Boolean(selectedStepLoadError)"
                  @stage-click="focusStage"
                  @open-tab="openPipelineDetailTab"
                  @retry="reloadSelectedSteps"
                />
              </aside>
              <div v-else-if="pipelineRows.length" class="pipeline-workspace__hint">
                <EmptyState
                  :description="t('filePipelineObservability.selectRunHint')"
                  :image-size="64"
                />
              </div>
            </div>
          </el-tab-pane>

          <el-tab-pane :label="t('filePipelineObservability.tabSteps')" name="steps">
            <ProTable
              :data="stepRows"
              :loading="tableBlocking"
              :error="stepLoadError"
              :on-retry="loadSteps"
              :has-active-filters="!!kwApplied.trim()"
              @reset="onReset"
              :total="total"
              auto-fill-height
              v-model:page="page"
              v-model:page-size="pageSize"
              @change="onPageChange"
            >
              <template #toolbar>
                <OpsListToolbar
                  :status="live.status.value"
                  :last-refreshed-at="progressLastSucceededAt"
                />
              </template>
              <template #query>
                <ListPageQueryBar
                  :filter-busy="queryActionBusy"
                  :refresh-busy="loading"
                  :disabled="loading"
                  @search="onSearch"
                  @reset="onReset"
                  @refresh="refreshTab"
                >
                  <el-form-item :label="t('filePipelineObservability.keywordLabel')">
                    <el-input
                      class="query-w-280"
                      v-model="kwDraft"
                      clearable
                      :placeholder="t('filePipelineObservability.stepsKw')"
                    />
                  </el-form-item>
                  <el-form-item :label="t('filePipelineObservability.colToggleHint')">
                    <el-checkbox v-model="showProgressColumns">
                      {{ t('filePipelineObservability.colRowsProcessed') }} /
                      {{ t('filePipelineObservability.colTotalRowsEta') }}
                    </el-checkbox>
                  </el-form-item>
                </ListPageQueryBar>
              </template>
              <el-table-column :label="t('filePipelineObservability.colIds')" width="136">
                <template #default="{ row }">
                  <span class="cell-inline-pair mono">
                    <span>#{{ row.id }}</span>
                    <span v-if="row.pipelineInstanceId" class="cell-inline-pair__sub">
                      · P#{{ row.pipelineInstanceId }}
                    </span>
                  </span>
                </template>
              </el-table-column>
              <el-table-column :label="t('filePipelineObservability.colStepStage')" min-width="180">
                <template #default="{ row }">
                  <span class="cell-inline-pair">
                    <CopyableText v-if="row.stepCode" :text="row.stepCode" />
                    <span v-else class="cell-empty">—</span>
                    <span
                      v-if="row.stageCode"
                      class="cell-inline-pair__sub"
                      :title="String(row.stageCode)"
                    >
                      · {{ row.stageCode }}
                    </span>
                  </span>
                </template>
              </el-table-column>
              <el-table-column
                prop="runSeq"
                :label="t('filePipelineObservability.colSeq')"
                width="54"
                align="right"
              />
              <el-table-column
                prop="stepStatus"
                :label="t('filePipelineObservability.colStatus')"
                width="120"
              >
                <template #default="{ row }">
                  <StatusTag :value="String(row.stepStatus ?? '')" category="partition" />
                </template>
              </el-table-column>
              <el-table-column
                prop="retryCount"
                :label="t('filePipelineObservability.colRetry')"
                width="56"
                align="right"
              />
              <el-table-column
                v-if="showProgressColumns"
                :label="t('filePipelineObservability.colRowsProcessed')"
                width="86"
                align="right"
              >
                <template #default="{ row }">
                  {{ formatProcessed(row as ConsoleFilePipelineStepResponse) }}
                </template>
              </el-table-column>
              <el-table-column
                v-if="showProgressColumns"
                :label="t('filePipelineObservability.colTotalRowsEta')"
                width="124"
              >
                <template #default="{ row }">
                  {{ formatTotalEta(row as ConsoleFilePipelineStepResponse) }}
                  <StageProgressDetails
                    :sample="progressByStepId.get(row.id)"
                    :running="
                      currentStep(row as ConsoleFilePipelineStepResponse).stepStatus === 'RUNNING'
                    "
                    :now="progressNow"
                  />
                </template>
              </el-table-column>
              <el-table-column :label="t('filePipelineObservability.colStepWindow')" width="244">
                <template #default="{ row }">
                  <span v-if="row.startedAt || row.finishedAt" class="cell-inline-pair">
                    <span class="cell-inline-pair__main"
                      ><DatetimeText :value="row.startedAt"
                    /></span>
                    <span v-if="row.finishedAt" class="cell-inline-pair__sub"
                      >~ <DatetimeText :value="row.finishedAt"
                    /></span>
                  </span>
                  <span v-else class="cell-empty">—</span>
                </template>
              </el-table-column>
              <el-table-column
                :label="t('filePipelineObservability.colError')"
                min-width="126"
                show-overflow-tooltip
              >
                <template #default="{ row }">
                  <ErrorDetailsText :code="row.errorCode" :message="row.errorMessage" />
                </template>
              </el-table-column>
              <el-table-column
                prop="durationMs"
                :label="t('filePipelineObservability.colDurationMs')"
                width="76"
                align="right"
              />
            </ProTable>
          </el-tab-pane>

          <el-tab-pane :label="t('filePipelineObservability.tabDispatches')" name="dispatches">
            <FilePipelineDispatchesTable
              :rows="dispatchRows"
              :loading="tableBlocking"
              :refresh-busy="loading"
              :query-action-busy="queryActionBusy"
              :error="dispatchLoadError"
              :on-retry="loadDispatches"
              :has-active-filters="!!kwApplied.trim() || dispatchDeliveryFilter !== 'all'"
              :total="total"
              :delivery-filter="dispatchDeliveryFilter"
              v-model:page="page"
              v-model:page-size="pageSize"
              v-model:keyword="kwDraft"
              @update:delivery-filter="onDispatchDeliveryFilterChange"
              @search="onSearch"
              @reset="onReset"
              @refresh="refreshTab"
              @change="onPageChange"
            />
          </el-tab-pane>

          <el-tab-pane :label="t('filePipelineObservability.tabErrors')" name="errors">
            <FilePipelineErrorsTable
              :rows="errorRows"
              :loading="tableBlocking"
              :refresh-busy="loading"
              :query-action-busy="queryActionBusy"
              :error="errorLoadError"
              :on-retry="loadErrors"
              :has-active-filters="!!kwApplied.trim()"
              :total="total"
              v-model:page="page"
              v-model:page-size="pageSize"
              v-model:keyword="kwDraft"
              @search="onSearch"
              @reset="onReset"
              @refresh="refreshTab"
              @change="onPageChange"
            />
          </el-tab-pane>
        </el-tabs>
      </div>
    </div>
  </PageContainer>
</template>

<script setup lang="ts">
  import { ref, computed, watch, onActivated } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useRoute, useRouter } from 'vue-router'
  import { useRouteOwnership } from '@/composables/useRouteOwnership'
  import { fetchAllPageItems } from '@/api/adapters'
  import {
    queryFileDispatchPage,
    queryFileErrorPage,
    queryFilePipelinePage,
    queryFilePipelineStepPage,
  } from '@/api/filePipelineQuery'

  const { t, te } = useI18n({ useScope: 'global' })
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import PageContainer from '@/components/common/PageContainer.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import DatetimeText from '@/components/common/DatetimeText.vue'
  import ErrorDetailsText from '@/components/common/ErrorDetailsText.vue'
  import SelectedPipelinePanel from './components/SelectedPipelinePanel.vue'
  import FilePipelineDispatchesTable from './components/FilePipelineDispatchesTable.vue'
  import FilePipelineErrorsTable from './components/FilePipelineErrorsTable.vue'
  import type {
    ConsoleFileDispatchRecordResponse,
    ConsoleFileErrorRecordResponse,
    ConsoleFilePipelineResponse,
    ConsoleFilePipelineStepResponse,
  } from '@/types/console-api'
  import { getPipelineProgressSnapshot } from '@/api/pipelineProgress'
  import { useLivePipelineProgress } from '@/composables/useLivePipelineProgress'
  import { processedCountFromSummary } from '@/utils/pipelineStepSummary'
  import { fmtNumber } from '@/utils/number'
  import StageProgressDetails from '@/components/common/StageProgressDetails.vue'
  import { isProgressHeartbeatStale, useProgressClock } from '@/composables/useProgressClock'
  import OpsListToolbar from '@/components/table/OpsListToolbar.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import { pipelineStageCodes } from './pipelineStageModel'
  import { resolveExecutionStepIcon, resolveWorkerTypeIcon } from '@/constants/semanticIcons'

  const tenant = useTenantStore()
  const route = useRoute()
  const router = useRouter()
  type PipelineTab = 'pipelines' | 'steps' | 'dispatches' | 'errors'
  const validPipelineTabs = new Set<PipelineTab>(['pipelines', 'steps', 'dispatches', 'errors'])
  function resolvePipelineTab(raw: unknown): PipelineTab {
    return typeof raw === 'string' && validPipelineTabs.has(raw as PipelineTab)
      ? (raw as PipelineTab)
      : 'pipelines'
  }
  const activeTab = ref<PipelineTab>(resolvePipelineTab(route.query.tab))
  const { isOwnedRouteActive, isOwnedActive } = useRouteOwnership(route, '/files/pipeline-obs')
  watch([() => route.query.tab, isOwnedActive], ([raw, ownedActive]) => {
    if (!ownedActive) return
    const next = resolvePipelineTab(raw)
    if (next !== activeTab.value) {
      activeTab.value = next
      onTabChange()
    }
  })
  watch(activeTab, (tab) => {
    if (!isOwnedRouteActive()) return
    if (route.query.tab !== tab) {
      void router.replace({ query: { ...route.query, tab } })
    }
  })
  const loading = ref(false)
  const loadError = ref<unknown>(null)
  const {
    filterBusy: queryActionBusy,
    tableBlocking,
    runSearch,
    runReset,
    runRefresh,
  } = useListFilterFeedback(loading)
  const page = ref(1)
  const pageSize = ref(15)
  const initialPipelineInstanceValue = route.query.pipelineInstanceId ?? ''
  const initialPipelineInstanceText = String(initialPipelineInstanceValue)
  const initialPipelineInstanceId = initialPipelineInstanceText.trim()
  const initialTraceId = typeof route.query.traceId === 'string' ? route.query.traceId.trim() : ''
  const initialKeyword = initialPipelineInstanceId || initialTraceId
  const kwDraft = ref(initialKeyword)
  const kwApplied = ref(initialKeyword)

  // 深链打开时从正式进度响应读取文件摘要，错误与真实空摘要分开展示。
  const currentFile = ref<{
    pipelineId: number
    fileId: number | null
    fileName: string | null
  } | null>(null)
  const fileSummaryUnavailable = ref(false)
  let fileSummaryRequestId = 0
  let fileSummaryPushRevision = 0

  async function loadCurrentFile(pipelineInstanceId: string) {
    const requestId = ++fileSummaryRequestId
    const requestedTenant = tenant.tenantId
    const revision = fileSummaryPushRevision
    currentFile.value = null
    fileSummaryUnavailable.value = false
    const pid = Number(pipelineInstanceId)
    if (!Number.isFinite(pid) || pid <= 0) {
      currentFile.value = null
      return
    }
    try {
      const response = await getPipelineProgressSnapshot(String(pid), requestedTenant)
      const snapshot = response.pipelines.find((p) => p.pipelineInstanceId === pid)
      if (!snapshot || response.tenantId !== requestedTenant)
        throw new Error('Pipeline snapshot scope mismatch')
      if (
        requestId === fileSummaryRequestId &&
        requestedTenant === tenant.tenantId &&
        revision === fileSummaryPushRevision &&
        (!selectedPipeline.value || selectedPipeline.value.id === pid)
      )
        currentFile.value = {
          pipelineId: pid,
          fileId: snapshot.fileId ?? null,
          fileName: snapshot.fileName ?? null,
        }
    } catch {
      if (
        requestId === fileSummaryRequestId &&
        requestedTenant === tenant.tenantId &&
        revision === fileSummaryPushRevision &&
        (!selectedPipeline.value || selectedPipeline.value.id === pid)
      )
        fileSummaryUnavailable.value = true
    }
  }

  const allPipelines = ref<ConsoleFilePipelineResponse[]>([])
  const allSteps = ref<ConsoleFilePipelineStepResponse[]>([])
  const stepLoadError = ref<unknown>(null)
  const selectedPipelineSteps = ref<ConsoleFilePipelineStepResponse[]>([])
  const selectedStepsLoading = ref(false)
  const selectedStepLoadError = ref<unknown>(null)
  let selectedStepsRequestId = 0
  const allDispatches = ref<ConsoleFileDispatchRecordResponse[]>([])
  const allErrors = ref<ConsoleFileErrorRecordResponse[]>([])
  const dispatchLoadError = ref<unknown>(null)
  const errorLoadError = ref<unknown>(null)
  const serverTotal = ref(0)
  const selectedPipeline = ref<ConsoleFilePipelineResponse | null>(null)
  const selectedStageCode = ref<string | null>(null)
  const selectedSteps = computed(() => selectedPipelineSteps.value)
  const selectedPipelineProgress = computed(() =>
    progress.progress.value?.pipelines.find(
      (p) => p.pipelineInstanceId === selectedPipeline.value?.id,
    ),
  )
  const selectedPipelineDisplay = computed(() =>
    selectedPipeline.value
      ? {
          ...selectedPipeline.value,
          runStatus: selectedPipelineProgress.value?.runStatus ?? selectedPipeline.value.runStatus,
          currentStage:
            selectedPipelineProgress.value?.currentStage ?? selectedPipeline.value.currentStage,
        }
      : null,
  )
  const selectedStages = computed(() => {
    const snapshot = selectedPipelineProgress.value
    const steps = snapshot?.steps ?? selectedSteps.value
    const code = snapshot?.systemPipelineCode ?? ''
    const catalog = snapshot?.stageGraphAvailable ? { [code]: snapshot.stageCodes } : {}
    return pipelineStageCodes(code, steps, catalog).map((code, index) => {
      const step = steps.find((item) => item.stageCode?.toUpperCase() === code)
      const terminal =
        snapshot && ['SUCCESS', 'FAILED', 'CANCELLED', 'TERMINATED'].includes(snapshot.runStatus)
      const status = String(step?.stepStatus ?? (terminal ? 'NOT_EXECUTED' : ''))
      const normalized = status.toUpperCase()
      const tone: 'success' | 'danger' | 'active' | 'pending' = [
        'SUCCESS',
        'COMPLETED',
        'SUCCEEDED',
      ].includes(normalized)
        ? 'success'
        : ['FAILED', 'ERROR'].includes(normalized)
          ? 'danger'
          : ['RUNNING', 'PROCESSING'].includes(normalized)
            ? 'active'
            : 'pending'
      return {
        code,
        index: index + 1,
        label: stageLabel(code),
        status: status
          ? te(`workflowProgress.states.${status}`)
            ? t(`workflowProgress.states.${status}`)
            : status
          : t('filePipelineObservability.stageNoRecord'),
        error: step?.errorCode || '',
        tone,
      }
    })
  })

  async function loadSelectedSteps(pipelineInstanceId: number) {
    const requestId = ++selectedStepsRequestId
    const requestedTenant = tenant.tenantId
    selectedStepsLoading.value = true
    selectedStepLoadError.value = null
    try {
      const steps = await fetchAllPageItems<ConsoleFilePipelineStepResponse>(
        '/api/console/queries/file-pipeline-steps',
        { tenantId: tenant.tenantId, pipelineInstanceId },
      )
      if (
        requestId === selectedStepsRequestId &&
        requestedTenant === tenant.tenantId &&
        selectedPipeline.value?.id === pipelineInstanceId
      )
        selectedPipelineSteps.value = steps
    } catch (error) {
      if (requestId === selectedStepsRequestId && requestedTenant === tenant.tenantId)
        selectedStepLoadError.value = error
    } finally {
      if (requestId === selectedStepsRequestId && requestedTenant === tenant.tenantId)
        selectedStepsLoading.value = false
    }
  }

  function reloadSelectedSteps() {
    const pipelineInstanceId = selectedPipeline.value?.id
    if (pipelineInstanceId) void loadSelectedSteps(pipelineInstanceId)
  }

  function selectPipeline(row: ConsoleFilePipelineResponse) {
    selectedPipeline.value = row
    selectedStageCode.value = null
    selectedPipelineSteps.value = []
    void loadSelectedSteps(row.id)
  }

  /** 阶段编码转为用户可读名称；未登记的编码原样显示，空值显示破折号 */
  function stageLabel(code?: string | null): string {
    if (!code) return '—'
    return te(`filePipelineObservability.stage${code}`)
      ? t(`filePipelineObservability.stage${code}`)
      : code
  }

  function focusStage(code: string) {
    const nextStage = selectedStageCode.value === code ? null : code
    selectedStageCode.value = nextStage
    activeTab.value = 'steps'
    page.value = 1
    void loadSteps()
  }

  /** 从已选流水线快速进入该次运行对应的投递回执或行级错误台账 */
  function openPipelineDetailTab(tab: 'dispatches' | 'errors') {
    const pipeline = selectedPipeline.value
    const keyword = pipeline?.fileId ? String(pipeline.fileId) : pipeline ? String(pipeline.id) : ''
    selectedStageCode.value = null
    kwDraft.value = keyword
    kwApplied.value = keyword
    page.value = 1
    activeTab.value = tab
    void runActive()
  }

  // 默认展示行级进度；未知总量不推断预计完成时间。
  const showProgressColumns = ref(false)
  // stepId → 最新进度采样(BE pipeline-progress 端点上报)
  const progressIds = computed(() =>
    activeTab.value === 'pipelines'
      ? allPipelines.value.map((p) => p.id)
      : activeTab.value === 'steps' && showProgressColumns.value
        ? allSteps.value.map((s) => s.pipelineInstanceId).filter((id): id is number => id != null)
        : [],
  )
  const progress = useLivePipelineProgress(() => tenant.tenantId, progressIds)
  const {
    byStepId: progressByStepId,
    unavailable: progressUnavailable,
    lastSucceededAt: progressLastSucceededAt,
  } = progress
  watch([progress.progress, () => selectedPipeline.value?.id], ([data, selected]) => {
    if (!route.query.pipelineInstanceId) return
    if (selected && currentFile.value?.pipelineId !== selected) currentFile.value = null
    const id = selected ?? Number(route.query.pipelineInstanceId)
    const current = data?.pipelines.find((p) => p.pipelineInstanceId === id)
    if (current) {
      fileSummaryPushRevision++
      currentFile.value = {
        pipelineId: id,
        fileId: current.fileId ?? null,
        fileName: current.fileName ?? null,
      }
      fileSummaryUnavailable.value = false
    }
  })
  const progressNow = useProgressClock(
    () => activeTab.value === 'steps' && showProgressColumns.value,
    () => progress.progress.value?.generatedAt,
  )

  function formatRowsCompact(n: number): string {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
    if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
    return String(n)
  }

  function formatProcessed(row: ConsoleFilePipelineStepResponse): string {
    const prog = progressByStepId.value.get(row.id)
    if (prog?.rowsProcessed != null) return fmtNumber(prog.rowsProcessed)
    if (currentStep(row).stepStatus !== 'SUCCESS') return '—'
    const fromSummary = processedCountFromSummary(row.stageCode, row.outputSummary)
    if (fromSummary != null) return fmtNumber(fromSummary)
    return '—'
  }

  function formatTotalEta(row: ConsoleFilePipelineStepResponse): string {
    if (
      row.pipelineInstanceId != null &&
      progress.failedPipelineIds.value.has(row.pipelineInstanceId)
    )
      return '—'
    const prog = progressByStepId.value.get(row.id)
    if (!prog || prog.totalRowsHint == null) return '—'
    const totalStr = formatRowsCompact(prog.totalRowsHint)

    if (isProgressHeartbeatStale(prog.lastHeartbeatAt, progressNow.value)) return totalStr
    const minutes = progress.estimateMinutes(prog)
    return minutes == null ? totalStr : `${totalStr} · ${t('common.etaPattern', { minutes })}`
  }

  const live = { status: progress.status, lastRefreshedAt: progress.lastSucceededAt }
  function currentStep(row: ConsoleFilePipelineStepResponse) {
    const sample = progressByStepId.value.get(row.id)
    return sample?.pipelineInstanceId === row.pipelineInstanceId
      ? {
          ...row,
          stepStatus: sample.stepStatus ?? row.stepStatus,
          runSeq: sample.runSeq ?? row.runSeq,
          errorCode: sample.errorCode ?? '',
          errorMessage: sample.errorCode === row.errorCode ? row.errorMessage : '',
        }
      : row
  }
  const total = computed(() => serverTotal.value)
  const pipelineRows = computed(() =>
    allPipelines.value.map((row) => {
      const current = progress.progress.value?.pipelines.find(
        (p) => p.pipelineInstanceId === row.id,
      )
      return {
        ...row,
        runStatus: current?.runStatus ?? row.runStatus,
        currentStage: current?.currentStage ?? row.currentStage,
      }
    }),
  )
  const stepRows = computed(() => allSteps.value.map(currentStep))
  const dispatchRows = computed(() => allDispatches.value)
  const errorRows = computed(() => allErrors.value)

  function onSearch() {
    return runSearch(async () => {
      kwApplied.value = kwDraft.value.trim()
      page.value = 1
      await runActive()
      throwIfActiveLoadFailed()
    }).catch(() => {
      // 错误已由当前页签展示。
    })
  }

  function onReset() {
    return runReset(async () => {
      kwDraft.value = ''
      kwApplied.value = ''
      page.value = 1
      await runActive()
      throwIfActiveLoadFailed()
    }).catch(() => {
      // 错误已由当前页签展示。
    })
  }

  function throwIfActiveLoadFailed() {
    const error =
      activeTab.value === 'pipelines'
        ? loadError.value
        : activeTab.value === 'steps'
          ? stepLoadError.value
          : activeTab.value === 'dispatches'
            ? dispatchLoadError.value
            : errorLoadError.value
    if (error) throw error
  }

  function refreshTab() {
    return runRefresh(reloadTab).catch(() => {
      // 错误已由当前页签展示。
    })
  }

  function onPageChange() {
    void runActive()
  }

  function exactDeepPipelineId() {
    const text = String(route.query.pipelineInstanceId ?? '').trim()
    const id = Number(text)
    return kwApplied.value === text && Number.isSafeInteger(id) && id > 0 ? id : undefined
  }
  let pipelinesRequestId = 0
  async function loadPipelines() {
    const requestId = ++pipelinesRequestId
    const requestedTenant = tenant.tenantId
    const valid = () => requestId === pipelinesRequestId && requestedTenant === tenant.tenantId
    loading.value = true
    loadError.value = null
    try {
      const result = await queryFilePipelinePage({
        tenantId: tenant.tenantId,
        pageNo: page.value,
        pageSize: pageSize.value,
        keyword: kwApplied.value || undefined,
        pipelineInstanceId: exactDeepPipelineId(),
      })
      if (!valid()) return
      allPipelines.value = result.items ?? []
      serverTotal.value = result.total ?? 0
      const requestedId = Number(route.query.pipelineInstanceId)
      const previousId = selectedPipeline.value?.id
      selectedPipeline.value =
        allPipelines.value.find((item) => item.id === requestedId) ??
        allPipelines.value.find((item) => item.id === previousId) ??
        allPipelines.value[0] ??
        null
    } catch (error) {
      if (valid()) loadError.value = error
    } finally {
      if (valid()) loading.value = false
    }
    if (valid() && selectedPipeline.value) {
      selectedPipelineSteps.value = []
      void loadSelectedSteps(selectedPipeline.value.id)
    }
  }

  let stepsRequestId = 0

  async function loadSteps() {
    const requestId = ++stepsRequestId
    const requestedTenant = tenant.tenantId
    loading.value = true
    stepLoadError.value = null
    try {
      const result = await queryFilePipelineStepPage({
        tenantId: tenant.tenantId,
        pageNo: page.value,
        pageSize: pageSize.value,
        keyword: kwApplied.value || undefined,
        pipelineInstanceId: selectedStageCode.value
          ? selectedPipeline.value?.id
          : exactDeepPipelineId(),
        stageCode: selectedStageCode.value || undefined,
      })
      if (requestId !== stepsRequestId || requestedTenant !== tenant.tenantId) return
      allSteps.value = result.items ?? []
      serverTotal.value = result.total ?? 0
    } catch (error) {
      if (requestId === stepsRequestId && requestedTenant === tenant.tenantId)
        stepLoadError.value = error
    } finally {
      if (requestId === stepsRequestId && requestedTenant === tenant.tenantId) loading.value = false
    }
  }

  type DispatchDeliveryFilter = 'all' | 'sentPending' | 'acked' | 'failed'
  function resolveDispatchDeliveryFilterFromRoute(): DispatchDeliveryFilter {
    const dispatchStatus = String(route.query.dispatchStatus ?? '').toUpperCase()
    const receiptStatus = String(route.query.receiptStatus ?? '').toUpperCase()
    if (dispatchStatus === 'SENT' && receiptStatus === 'PENDING') return 'sentPending'
    if (dispatchStatus === 'ACKED' || receiptStatus === 'SUCCESS') return 'acked'
    if (dispatchStatus === 'FAILED' || receiptStatus === 'FAILED') return 'failed'
    return 'all'
  }
  function dispatchFilterQueryParams(filter: DispatchDeliveryFilter): {
    dispatchStatus?: string
    receiptStatus?: string
  } {
    if (filter === 'sentPending') return { dispatchStatus: 'SENT', receiptStatus: 'PENDING' }
    if (filter === 'acked') return { dispatchStatus: 'ACKED' }
    if (filter === 'failed') return { dispatchStatus: 'FAILED' }
    return {}
  }
  const dispatchDeliveryFilter = ref<DispatchDeliveryFilter>(
    resolveDispatchDeliveryFilterFromRoute(),
  )
  function onDispatchDeliveryFilterChange(next: DispatchDeliveryFilter) {
    if (dispatchDeliveryFilter.value === next) return
    dispatchDeliveryFilter.value = next
    page.value = 1
    const nextQuery = { ...route.query }
    delete nextQuery.dispatchStatus
    delete nextQuery.receiptStatus
    const filterParams = dispatchFilterQueryParams(next)
    if (filterParams.dispatchStatus) nextQuery.dispatchStatus = filterParams.dispatchStatus
    if (filterParams.receiptStatus) nextQuery.receiptStatus = filterParams.receiptStatus
    if (route.path === '/files/pipeline-obs') {
      void router.replace({ query: nextQuery })
    }
    if (activeTab.value === 'dispatches') {
      void loadDispatches()
    }
  }
  watch(
    () => [route.query.dispatchStatus, route.query.receiptStatus],
    () => {
      const next = resolveDispatchDeliveryFilterFromRoute()
      if (next !== dispatchDeliveryFilter.value) {
        dispatchDeliveryFilter.value = next
        if (activeTab.value === 'dispatches') {
          page.value = 1
          void loadDispatches()
        }
      }
    },
  )

  let dispatchesRequestId = 0
  async function loadDispatches() {
    const requestId = ++dispatchesRequestId
    const requestedTenant = tenant.tenantId
    const valid = () =>
      requestId === dispatchesRequestId &&
      requestedTenant === tenant.tenantId &&
      activeTab.value === 'dispatches'
    loading.value = true
    dispatchLoadError.value = null
    try {
      const filterParams = dispatchFilterQueryParams(dispatchDeliveryFilter.value)
      const result = await queryFileDispatchPage({
        tenantId: tenant.tenantId,
        pageNo: page.value,
        pageSize: pageSize.value,
        keyword: kwApplied.value || undefined,
        ...filterParams,
      })
      if (!valid()) return
      allDispatches.value = result.items ?? []
      serverTotal.value = result.total ?? 0
    } catch (error) {
      if (valid()) dispatchLoadError.value = error
    } finally {
      if (valid()) loading.value = false
    }
  }

  let errorsRequestId = 0
  async function loadErrors() {
    const requestId = ++errorsRequestId
    const requestedTenant = tenant.tenantId
    const valid = () =>
      requestId === errorsRequestId &&
      requestedTenant === tenant.tenantId &&
      activeTab.value === 'errors'
    loading.value = true
    errorLoadError.value = null
    try {
      const result = await queryFileErrorPage({
        tenantId: tenant.tenantId,
        pageNo: page.value,
        pageSize: pageSize.value,
        keyword: kwApplied.value || undefined,
      })
      if (!valid()) return
      allErrors.value = result.items ?? []
      serverTotal.value = result.total ?? 0
    } catch (error) {
      if (valid()) errorLoadError.value = error
    } finally {
      if (valid()) loading.value = false
    }
  }

  async function reloadTab() {
    page.value = 1
    const pipelineInstanceValue = route.query.pipelineInstanceId ?? ''
    const pipelineInstanceText = String(pipelineInstanceValue)
    const pipelineInstanceId = pipelineInstanceText.trim()
    await Promise.all([
      runActive(),
      fileSummaryUnavailable.value ? loadCurrentFile(pipelineInstanceId) : Promise.resolve(),
    ])
    throwIfActiveLoadFailed()
  }

  function onTabChange() {
    if (activeTab.value !== 'steps') selectedStageCode.value = null
    page.value = 1
    const deepFilter = exactDeepPipelineId() ? String(route.query.pipelineInstanceId).trim() : ''
    kwDraft.value = deepFilter
    kwApplied.value = deepFilter
    void runActive()
  }

  async function runActive() {
    if (activeTab.value === 'pipelines') await loadPipelines()
    else if (activeTab.value === 'steps') await loadSteps()
    else if (activeTab.value === 'dispatches') await loadDispatches()
    else await loadErrors()
  }

  let lastLoadedTenantId = ''
  let lastRouteQuery = {
    pipelineInstanceId: initialPipelineInstanceId,
    traceId: initialTraceId,
  }

  useTenantReload(() => {
    const tenantChanged = Boolean(lastLoadedTenantId) && lastLoadedTenantId !== tenant.tenantId
    lastLoadedTenantId = tenant.tenantId
    stepsRequestId++
    pipelinesRequestId++
    selectedStepsRequestId++
    dispatchesRequestId++
    errorsRequestId++
    fileSummaryRequestId++
    fileSummaryUnavailable.value = false
    progress.reset()
    page.value = 1
    selectedPipeline.value = null
    selectedStageCode.value = null
    allPipelines.value = []
    allSteps.value = []
    selectedPipelineSteps.value = []
    selectedStepLoadError.value = null
    stepLoadError.value = null
    dispatchLoadError.value = null
    errorLoadError.value = null
    allDispatches.value = []
    allErrors.value = []
    currentFile.value = null
    if (tenantChanged) {
      kwDraft.value = ''
      kwApplied.value = ''
      lastRouteQuery = { pipelineInstanceId: '', traceId: '' }
    }
    const pipelineInstanceValue = route.query.pipelineInstanceId ?? ''
    const pipelineInstanceText = String(pipelineInstanceValue)
    const pipelineInstanceId = tenantChanged ? '' : pipelineInstanceText.trim()
    if (pipelineInstanceId) void loadCurrentFile(pipelineInstanceId)
    return runActive()
  })

  function syncRouteFilter() {
    if (!isOwnedRouteActive()) return
    const nextPid =
      typeof route.query.pipelineInstanceId === 'string'
        ? route.query.pipelineInstanceId.trim()
        : ''
    const nextTrace = typeof route.query.traceId === 'string' ? route.query.traceId.trim() : ''
    if (nextPid === lastRouteQuery.pipelineInstanceId && nextTrace === lastRouteQuery.traceId) {
      return
    }
    lastRouteQuery = { pipelineInstanceId: nextPid, traceId: nextTrace }
    const nextKw = nextPid || nextTrace
    if (nextPid) {
      activeTab.value = 'pipelines'
      selectedStageCode.value = null
    }
    kwDraft.value = nextKw
    kwApplied.value = nextKw
    page.value = 1
    if (tenant.tenantSwitching || Boolean(tenant.tenantSwitchError)) {
      currentFile.value = null
      fileSummaryUnavailable.value = false
      return
    }
    if (nextPid) {
      const pipelineInstanceId = Number(nextPid)
      selectedPipeline.value =
        allPipelines.value.find((item) => item.id === pipelineInstanceId) ?? selectedPipeline.value
      if (selectedPipeline.value) {
        selectedPipelineSteps.value = []
        void loadSelectedSteps(selectedPipeline.value.id)
      }
      void loadCurrentFile(nextPid)
    } else {
      currentFile.value = null
      fileSummaryUnavailable.value = false
    }
    void runActive()
  }
  onActivated(syncRouteFilter)
  watch(
    () => [isOwnedActive.value, route.query.pipelineInstanceId, route.query.traceId],
    syncRouteFilter,
  )
</script>

<style scoped src="./FilePipelineObservability.css"></style>
