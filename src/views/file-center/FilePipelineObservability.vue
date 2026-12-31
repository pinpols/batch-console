<template>
  <PageContainer>
    <PageHeader :description="t('filePipelineObservability.ledgerDescription')" />

    <el-alert
      v-if="legacyTabNotice"
      class="ledger-notice"
      type="info"
      show-icon
      closable
      :title="t('filePipelineObservability.legacyTabConvergedTitle')"
      @close="legacyTabNotice = null"
    >
      <template #default>
        <div class="ledger-notice__body">
          <span>{{ t('filePipelineObservability.legacyTabConvergedHint') }}</span>
          <router-link class="cell-link" :to="jobInstancesTargetLocation">
            {{
              resolvedJobInstanceId
                ? t('filePipelineObservability.openJobInstanceDetails', {
                    id: resolvedJobInstanceId,
                  })
                : t('filePipelineObservability.openJobInstancesList')
            }}
            →
          </router-link>
        </div>
      </template>
    </el-alert>

    <el-alert
      v-if="hasInvalidFileId"
      class="ledger-notice"
      type="warning"
      show-icon
      :closable="false"
      :title="t('filePipelineObservability.invalidFileIdHint')"
    />

    <el-alert
      v-if="fileSummaryUnavailable"
      class="ledger-notice"
      type="warning"
      show-icon
      :closable="false"
      :title="t('filePipelineObservability.fileSummaryUnavailable')"
    />

    <div v-if="hasContextBar" class="current-file-bar">
      <div class="current-file-bar__items">
        <span v-if="contextFileId || currentFile?.fileName" class="current-file-bar__group">
          <span class="current-file-bar__label">{{
            t('filePipelineObservability.currentFile')
          }}</span>
          <span v-if="currentFile?.fileName" class="current-file-bar__name">
            {{ currentFile.fileName }}
          </span>
          <router-link
            v-if="contextFileId"
            class="cell-link mono"
            :to="{ path: '/files/list', query: { fileId: String(contextFileId) } }"
          >
            #{{ contextFileId }}
          </router-link>
        </span>

        <span v-if="contextPipelineId" class="current-file-bar__group">
          <span class="current-file-bar__label">{{
            t('filePipelineObservability.colPipeline')
          }}</span>
          <span class="mono">P#{{ contextPipelineId }}</span>
          <code v-if="resolvedPipeline?.jobCode" class="current-file-bar__code">
            {{ resolvedPipeline.jobCode }}
          </code>
          <StatusTag
            v-if="resolvedPipeline?.runStatus"
            :value="String(resolvedPipeline.runStatus)"
            category="workflow"
          />
        </span>

        <span v-if="resolvedJobInstanceId" class="current-file-bar__group">
          <router-link
            class="cell-link mono"
            :to="`/monitor/job-instances/${resolvedJobInstanceId}`"
          >
            {{
              t('filePipelineObservability.openJobInstanceDetails', { id: resolvedJobInstanceId })
            }}
          </router-link>
        </span>

        <span v-if="contextBizDate" class="current-file-bar__group">
          <span class="current-file-bar__label">{{
            t('filePipelineObservability.contextBizDate')
          }}</span>
          <router-link
            class="cell-link mono"
            :to="{ path: '/monitor/job-instances', query: { bizDate: contextBizDate } }"
          >
            {{ contextBizDate }}
          </router-link>
        </span>

        <span v-if="contextTraceId" class="current-file-bar__group">
          <router-link
            class="cell-link"
            :to="{ path: '/observability/trace', query: { traceId: contextTraceId } }"
          >
            {{ t('filePipelineObservability.relatedTrace') }}: {{ contextTraceId }}
          </router-link>
        </span>
      </div>

      <div class="current-file-bar__actions">
        <el-button
          v-if="contextFileId && String(contextFileId) !== fileIdApplied"
          link
          type="primary"
          @click="applyContextFileLookup"
        >
          {{ t('filePipelineObservability.filterByContextFile', { id: contextFileId }) }}
        </el-button>
      </div>
    </div>

    <div class="workspace-card">
      <div class="workspace-card__body">
        <div class="hub-tabs-shell">
          <div class="hub-tabs-shell__actions">
            <el-button @click="openJobInstancesTarget">
              {{
                resolvedJobInstanceId
                  ? t('filePipelineObservability.openJobInstanceDetails', {
                      id: resolvedJobInstanceId,
                    })
                  : t('filePipelineObservability.openJobInstancesList')
              }}
            </el-button>
          </div>
          <el-tabs v-model="activeTab" class="pill-tabs" @tab-change="onTabChange">
            <el-tab-pane :label="t('filePipelineObservability.tabDispatches')" name="dispatches">
              <FilePipelineDispatchesTable
                :rows="dispatchRows"
                :loading="tableBlocking"
                :refresh-busy="loading"
                :query-action-busy="queryActionBusy"
                :error="dispatchLoadError"
                :on-retry="loadDispatches"
                :has-active-filters="hasDispatchFilters"
                :total="total"
                :delivery-filter="dispatchDeliveryFilter"
                v-model:page="page"
                v-model:page-size="pageSize"
                v-model:file-id="fileIdDraft"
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
                :has-active-filters="hasErrorFilters"
                :total="total"
                v-model:page="page"
                v-model:page-size="pageSize"
                v-model:file-id="fileIdDraft"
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
    </div>
  </PageContainer>
</template>

<script setup lang="ts">
  import { computed, onActivated, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useRoute, useRouter } from 'vue-router'
  import { useRouteOwnership } from '@/composables/useRouteOwnership'
  import {
    queryFileDispatchPage,
    queryFileErrorPage,
    queryFilePipelinePage,
  } from '@/api/filePipelineQuery'
  import { getPipelineProgressSnapshot } from '@/api/pipelineProgress'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import PageContainer from '@/components/common/PageContainer.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import FilePipelineDispatchesTable from './components/FilePipelineDispatchesTable.vue'
  import FilePipelineErrorsTable from './components/FilePipelineErrorsTable.vue'
  import type {
    ConsoleFileDispatchRecordResponse,
    ConsoleFileErrorRecordResponse,
    ConsoleFilePipelineResponse,
  } from '@/types/console-api'

  const { t } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()
  const route = useRoute()
  const router = useRouter()

  type LedgerTab = 'dispatches' | 'errors'
  type LegacyTab = 'pipelines' | 'steps'
  type DispatchDeliveryFilter = 'all' | 'sentPending' | 'acked' | 'failed'

  function readQueryString(raw: unknown): string {
    const first = Array.isArray(raw) ? raw[0] : raw
    return typeof first === 'string' ? first.trim() : ''
  }

  function parsePositiveInt(raw: string): number | undefined {
    if (!raw) return undefined
    const parsed = Number(raw)
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined
  }

  function resolveLedgerTab(raw: unknown): LedgerTab {
    return readQueryString(raw) === 'errors' ? 'errors' : 'dispatches'
  }

  function detectLegacyTab(raw: unknown): LegacyTab | null {
    const val = readQueryString(raw)
    if (val === 'pipelines' || val === 'steps') return val
    return null
  }

  function resolveDispatchDeliveryFilterFromRoute(): DispatchDeliveryFilter {
    const dispatchStatus = readQueryString(route.query.dispatchStatus).toUpperCase()
    const receiptStatus = readQueryString(route.query.receiptStatus).toUpperCase()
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

  const activeTab = ref<LedgerTab>(resolveLedgerTab(route.query.tab))
  const legacyTabNotice = ref<LegacyTab | null>(detectLegacyTab(route.query.tab))
  const { isOwnedRouteActive, isOwnedActive } = useRouteOwnership(route, '/files/pipeline-obs')

  const loading = ref(false)
  const {
    filterBusy: queryActionBusy,
    tableBlocking,
    runSearch,
    runReset,
    runRefresh,
  } = useListFilterFeedback(loading)

  const page = ref(1)
  const pageSize = ref(15)

  const initialFileId = readQueryString(route.query.fileId)
  const initialPipelineInstanceId = readQueryString(route.query.pipelineInstanceId)
  const initialJobInstanceId = readQueryString(route.query.jobInstanceId)
  const initialBizDate = readQueryString(route.query.bizDate)
  const initialTraceId = readQueryString(route.query.traceId)

  const fileIdDraft = ref(initialFileId)
  const fileIdApplied = ref(initialFileId)
  const kwDraft = ref(initialFileId ? '' : initialPipelineInstanceId)
  const kwApplied = ref(initialFileId ? '' : initialPipelineInstanceId)

  const contextPipelineId = ref(initialPipelineInstanceId)
  const contextJobInstanceId = ref(initialJobInstanceId)
  const contextBizDate = ref(initialBizDate)
  const contextTraceId = ref(initialTraceId)

  const dispatchDeliveryFilter = ref<DispatchDeliveryFilter>(
    resolveDispatchDeliveryFilterFromRoute(),
  )

  const currentFile = ref<{
    pipelineId: number | null
    fileId: number | null
    fileName: string | null
  } | null>(null)
  const resolvedPipeline = ref<ConsoleFilePipelineResponse | null>(null)
  const fileSummaryUnavailable = ref(false)
  let contextRequestId = 0

  const allDispatches = ref<ConsoleFileDispatchRecordResponse[]>([])
  const allErrors = ref<ConsoleFileErrorRecordResponse[]>([])
  const dispatchLoadError = ref<unknown>(null)
  const errorLoadError = ref<unknown>(null)
  const serverTotal = ref(0)

  const total = computed(() => serverTotal.value)
  const dispatchRows = computed(() => allDispatches.value)
  const errorRows = computed(() => allErrors.value)

  const appliedFileIdNumber = computed(() => parsePositiveInt(fileIdApplied.value))
  const hasInvalidFileId = computed(
    () => Boolean(fileIdApplied.value.trim()) && appliedFileIdNumber.value == null,
  )
  const hasDispatchFilters = computed(
    () =>
      Boolean(fileIdApplied.value.trim()) ||
      Boolean(kwApplied.value.trim()) ||
      dispatchDeliveryFilter.value !== 'all',
  )
  const hasErrorFilters = computed(
    () => Boolean(fileIdApplied.value.trim()) || Boolean(kwApplied.value.trim()),
  )

  const contextFileId = computed<number | null>(
    () =>
      appliedFileIdNumber.value ??
      currentFile.value?.fileId ??
      resolvedPipeline.value?.fileId ??
      null,
  )

  const resolvedJobInstanceId = computed<number | null>(() => {
    const queryJobId = parsePositiveInt(contextJobInstanceId.value)
    if (queryJobId != null) return queryJobId
    const pipelineJobId = resolvedPipeline.value?.relatedJobInstanceId
    return typeof pipelineJobId === 'number' && pipelineJobId > 0 ? pipelineJobId : null
  })

  const hasContextBar = computed(() =>
    Boolean(
      contextFileId.value ||
      currentFile.value?.fileName ||
      contextPipelineId.value ||
      resolvedJobInstanceId.value ||
      contextBizDate.value ||
      contextTraceId.value,
    ),
  )

  const jobInstancesTargetLocation = computed(() => {
    if (resolvedJobInstanceId.value) {
      return `/monitor/job-instances/${resolvedJobInstanceId.value}`
    }
    const query: Record<string, string> = {}
    if (contextBizDate.value) query.bizDate = contextBizDate.value
    if (contextTraceId.value) query.traceId = contextTraceId.value
    return { path: '/monitor/job-instances', query }
  })

  function openJobInstancesTarget() {
    void router.push(jobInstancesTargetLocation.value)
  }

  function syncUrlQuery() {
    if (!isOwnedRouteActive()) return
    const nextQuery: Record<string, string> = { tab: activeTab.value }
    if (fileIdApplied.value.trim()) nextQuery.fileId = fileIdApplied.value.trim()
    if (contextPipelineId.value) nextQuery.pipelineInstanceId = contextPipelineId.value
    if (contextJobInstanceId.value) nextQuery.jobInstanceId = contextJobInstanceId.value
    if (contextBizDate.value) nextQuery.bizDate = contextBizDate.value
    if (contextTraceId.value) nextQuery.traceId = contextTraceId.value
    const fromTrace = readQueryString(route.query.fromTrace)
    if (fromTrace) nextQuery.fromTrace = fromTrace
    if (activeTab.value === 'dispatches') {
      const filterParams = dispatchFilterQueryParams(dispatchDeliveryFilter.value)
      if (filterParams.dispatchStatus) nextQuery.dispatchStatus = filterParams.dispatchStatus
      if (filterParams.receiptStatus) nextQuery.receiptStatus = filterParams.receiptStatus
    }
    const same =
      Object.keys(nextQuery).length === Object.keys(route.query).length &&
      Object.entries(nextQuery).every(([k, v]) => readQueryString(route.query[k]) === v)
    if (!same) {
      void router.replace({ query: nextQuery })
    }
  }

  async function resolveContextualLinks() {
    const requestId = ++contextRequestId
    const requestedTenant = tenant.tenantId
    const valid = () => requestId === contextRequestId && requestedTenant === tenant.tenantId
    currentFile.value = null
    resolvedPipeline.value = null
    fileSummaryUnavailable.value = false

    const pid = parsePositiveInt(contextPipelineId.value)
    const fid = appliedFileIdNumber.value
    const jid = parsePositiveInt(contextJobInstanceId.value)
    const tid = contextTraceId.value

    if (!requestedTenant) return

    if (pid != null) {
      try {
        const [snapshotResult, pipelineResult] = await Promise.allSettled([
          getPipelineProgressSnapshot(String(pid), requestedTenant),
          queryFilePipelinePage({
            tenantId: requestedTenant,
            pageNo: 1,
            pageSize: 5,
            pipelineInstanceId: pid,
          }),
        ])
        if (!valid()) return
        let snapshotMatched = false
        if (snapshotResult.status === 'fulfilled') {
          const response = snapshotResult.value
          const snapshot = response.pipelines.find((p) => p.pipelineInstanceId === pid)
          if (snapshot && response.tenantId === requestedTenant) {
            currentFile.value = {
              pipelineId: pid,
              fileId: snapshot.fileId ?? null,
              fileName: snapshot.fileName ?? null,
            }
            snapshotMatched = true
          }
        }
        if (pipelineResult.status === 'fulfilled') {
          const matched = pipelineResult.value.items?.find((item) => item.id === pid) ?? null
          resolvedPipeline.value = matched
          if (!snapshotMatched && matched?.fileId != null) {
            currentFile.value = {
              pipelineId: pid,
              fileId: matched.fileId,
              fileName: null,
            }
            snapshotMatched = true
          }
        }
        if (!snapshotMatched && snapshotResult.status === 'rejected') {
          fileSummaryUnavailable.value = true
        }
      } catch {
        if (valid()) fileSummaryUnavailable.value = true
      }
      return
    }

    const lookupKeyword = jid != null ? String(jid) : tid
    if (fid == null && !lookupKeyword) return

    try {
      const pageResult = await queryFilePipelinePage({
        tenantId: requestedTenant,
        pageNo: 1,
        pageSize: 10,
        ...(fid != null ? { fileId: fid } : { keyword: lookupKeyword }),
      })
      if (!valid()) return
      const items = pageResult.items ?? []
      const matched =
        (fid != null ? items.find((item) => item.fileId === fid) : undefined) ??
        (jid != null ? items.find((item) => item.relatedJobInstanceId === jid) : undefined) ??
        (tid ? items.find((item) => item.traceId === tid) : undefined) ??
        null
      if (!matched) return
      resolvedPipeline.value = matched
      if (matched.fileId != null) {
        currentFile.value = {
          pipelineId: matched.id,
          fileId: matched.fileId,
          fileName: null,
        }
      }
    } catch {
      // 反查关联流水线为辅助导航，失败不阻断台账查询。
    }
  }

  let dispatchesRequestId = 0
  async function loadDispatches() {
    const requestId = ++dispatchesRequestId
    const requestedTenant = tenant.tenantId
    const valid = () =>
      requestId === dispatchesRequestId &&
      requestedTenant === tenant.tenantId &&
      activeTab.value === 'dispatches'
    dispatchLoadError.value = null
    if (hasInvalidFileId.value) {
      allDispatches.value = []
      serverTotal.value = 0
      loading.value = false
      return
    }
    loading.value = true
    try {
      const filterParams = dispatchFilterQueryParams(dispatchDeliveryFilter.value)
      const result = await queryFileDispatchPage({
        tenantId: tenant.tenantId,
        pageNo: page.value,
        pageSize: pageSize.value,
        ...(appliedFileIdNumber.value != null ? { fileId: appliedFileIdNumber.value } : {}),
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
    errorLoadError.value = null
    if (hasInvalidFileId.value) {
      allErrors.value = []
      serverTotal.value = 0
      loading.value = false
      return
    }
    loading.value = true
    try {
      const result = await queryFileErrorPage({
        tenantId: tenant.tenantId,
        pageNo: page.value,
        pageSize: pageSize.value,
        ...(appliedFileIdNumber.value != null ? { fileId: appliedFileIdNumber.value } : {}),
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

  async function runActive() {
    if (activeTab.value === 'dispatches') await loadDispatches()
    else await loadErrors()
  }

  function throwIfActiveLoadFailed() {
    const error = activeTab.value === 'dispatches' ? dispatchLoadError.value : errorLoadError.value
    if (error) throw error
  }

  function rememberCurrentRouteQuery() {
    lastRouteQuery = {
      fileId: fileIdApplied.value.trim(),
      pipelineInstanceId: contextPipelineId.value,
      jobInstanceId: contextJobInstanceId.value,
      bizDate: contextBizDate.value,
      traceId: contextTraceId.value,
    }
  }

  function onSearch() {
    return runSearch(async () => {
      fileIdApplied.value = fileIdDraft.value.trim()
      kwApplied.value = kwDraft.value.trim()
      page.value = 1
      rememberCurrentRouteQuery()
      syncUrlQuery()
      await Promise.all([runActive(), resolveContextualLinks()])
      throwIfActiveLoadFailed()
    }).catch(() => {
      // 错误已由当前页签展示。
    })
  }

  function onReset() {
    return runReset(async () => {
      fileIdDraft.value = ''
      fileIdApplied.value = ''
      kwDraft.value = ''
      kwApplied.value = ''
      contextPipelineId.value = ''
      contextJobInstanceId.value = ''
      contextBizDate.value = ''
      contextTraceId.value = ''
      dispatchDeliveryFilter.value = 'all'
      currentFile.value = null
      resolvedPipeline.value = null
      fileSummaryUnavailable.value = false
      page.value = 1
      rememberCurrentRouteQuery()
      syncUrlQuery()
      await runActive()
      throwIfActiveLoadFailed()
    }).catch(() => {
      // 错误已由当前页签展示。
    })
  }

  function applyContextFileLookup() {
    if (!contextFileId.value) return
    const fidText = String(contextFileId.value)
    fileIdDraft.value = fidText
    fileIdApplied.value = fidText
    kwDraft.value = ''
    kwApplied.value = ''
    page.value = 1
    rememberCurrentRouteQuery()
    syncUrlQuery()
    void runActive()
  }

  async function reloadTab() {
    page.value = 1
    await Promise.all([
      runActive(),
      fileSummaryUnavailable.value ? resolveContextualLinks() : Promise.resolve(),
    ])
    throwIfActiveLoadFailed()
  }

  function refreshTab() {
    return runRefresh(reloadTab).catch(() => {
      // 错误已由当前页签展示。
    })
  }

  function onPageChange() {
    void runActive()
  }

  function onTabChange() {
    page.value = 1
    syncUrlQuery()
    void runActive()
  }

  function onDispatchDeliveryFilterChange(next: DispatchDeliveryFilter) {
    if (dispatchDeliveryFilter.value === next) return
    dispatchDeliveryFilter.value = next
    page.value = 1
    syncUrlQuery()
    if (activeTab.value === 'dispatches') {
      void loadDispatches()
    }
  }

  watch([() => route.query.tab, isOwnedActive], ([raw, ownedActive]) => {
    if (!ownedActive) return
    const legacy = detectLegacyTab(raw)
    if (legacy) legacyTabNotice.value = legacy
    const next = resolveLedgerTab(raw)
    if (next !== activeTab.value) {
      activeTab.value = next
      onTabChange()
    } else if (legacy) {
      syncUrlQuery()
    }
  })

  watch(activeTab, () => {
    syncUrlQuery()
  })

  watch(
    () => [isOwnedActive.value, route.query.dispatchStatus, route.query.receiptStatus],
    ([ownedActive]) => {
      if (!ownedActive) return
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

  let lastLoadedTenantId = ''
  let lastRouteQuery = {
    fileId: initialFileId,
    pipelineInstanceId: initialPipelineInstanceId,
    jobInstanceId: initialJobInstanceId,
    bizDate: initialBizDate,
    traceId: initialTraceId,
  }

  useTenantReload(() => {
    const tenantChanged = Boolean(lastLoadedTenantId) && lastLoadedTenantId !== tenant.tenantId
    lastLoadedTenantId = tenant.tenantId
    dispatchesRequestId++
    errorsRequestId++
    contextRequestId++
    fileSummaryUnavailable.value = false
    page.value = 1
    dispatchLoadError.value = null
    errorLoadError.value = null
    allDispatches.value = []
    allErrors.value = []
    currentFile.value = null
    resolvedPipeline.value = null
    if (tenantChanged) {
      fileIdDraft.value = ''
      fileIdApplied.value = ''
      kwDraft.value = ''
      kwApplied.value = ''
      contextPipelineId.value = ''
      contextJobInstanceId.value = ''
      contextTraceId.value = ''
      lastRouteQuery = {
        fileId: '',
        pipelineInstanceId: '',
        jobInstanceId: '',
        bizDate: contextBizDate.value,
        traceId: '',
      }
      syncUrlQuery()
    }
    if (legacyTabNotice.value) syncUrlQuery()
    return Promise.all([runActive(), resolveContextualLinks()]).then(() => undefined)
  })

  function syncRouteFilter() {
    if (!isOwnedRouteActive()) return
    const nextFileId = readQueryString(route.query.fileId)
    const nextPid = readQueryString(route.query.pipelineInstanceId)
    const nextJobId = readQueryString(route.query.jobInstanceId)
    const nextBizDate = readQueryString(route.query.bizDate)
    const nextTrace = readQueryString(route.query.traceId)
    if (
      nextFileId === lastRouteQuery.fileId &&
      nextPid === lastRouteQuery.pipelineInstanceId &&
      nextJobId === lastRouteQuery.jobInstanceId &&
      nextBizDate === lastRouteQuery.bizDate &&
      nextTrace === lastRouteQuery.traceId
    ) {
      return
    }
    lastRouteQuery = {
      fileId: nextFileId,
      pipelineInstanceId: nextPid,
      jobInstanceId: nextJobId,
      bizDate: nextBizDate,
      traceId: nextTrace,
    }
    fileIdDraft.value = nextFileId
    fileIdApplied.value = nextFileId
    contextPipelineId.value = nextPid
    contextJobInstanceId.value = nextJobId
    contextBizDate.value = nextBizDate
    contextTraceId.value = nextTrace
    const nextKw = nextFileId ? '' : nextPid
    kwDraft.value = nextKw
    kwApplied.value = nextKw
    page.value = 1
    if (tenant.tenantSwitching || Boolean(tenant.tenantSwitchError)) {
      currentFile.value = null
      resolvedPipeline.value = null
      fileSummaryUnavailable.value = false
      return
    }
    void Promise.all([runActive(), resolveContextualLinks()])
  }

  onActivated(syncRouteFilter)
  watch(
    () => [
      isOwnedActive.value,
      route.query.fileId,
      route.query.pipelineInstanceId,
      route.query.jobInstanceId,
      route.query.bizDate,
      route.query.traceId,
    ],
    syncRouteFilter,
  )
</script>

<style scoped src="./FilePipelineObservability.css"></style>
