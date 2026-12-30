<template>
  <PageContainer>
    <section class="workspace-card">
      <div class="workspace-card__body">
        <ProTable
          :data="rows"
          :loading="tableBlocking"
          :error="loadError"
          :on-retry="load"
          :total="total"
          auto-fill-height
          column-config-id="workflow-runs"
          :column-defs="columnDefs"
          v-model:page="page"
          v-model:page-size="pageSize"
          @change="load"
        >
          <template #query>
            <ListPageQueryBar
              :filter-busy="filterBusy"
              :refresh-busy="loading"
              @search="search"
              @reset="resetQueryBar"
              @refresh="() => runRefresh(load)"
            >
              <template #prepend>
                <OpsListToolbar
                  :status="live.status.value"
                  :last-refreshed-at="live.lastRefreshedAt.value"
                />
                <el-button link size="small" @click="autoRefresh = !autoRefresh">
                  {{
                    autoRefresh ? t('jobInstanceList.livePause') : t('jobInstanceList.liveResume')
                  }}
                </el-button>
                <SavedFiltersMenu
                  :sets="savedFilters.sets.value"
                  :on-save="savedFilters.save"
                  :on-apply="savedFilters.applySet"
                  :on-remove="savedFilters.remove"
                  :on-rename="savedFilters.rename"
                  :on-export="savedFilters.exportSets"
                  :on-import="savedFilters.importSets"
                />
                <ExportCenterLink report="workflow-runs" />
              </template>
              <el-form-item :label="t('monitor.runListWorkflowLabel')">
                <el-select
                  class="query-w-200"
                  v-model="filterDraft.workflowCode"
                  clearable
                  filterable
                  allow-create
                  default-first-option
                  :placeholder="t('monitor.runListWorkflowPlaceholder')"
                >
                  <el-option
                    v-for="option in workflowCodeOptions"
                    :key="option.code"
                    :label="
                      option.managed
                        ? `${option.code} (${t('monitor.runManagedSingleJobBadge')})`
                        : option.code
                    "
                    :value="option.code"
                  />
                </el-select>
              </el-form-item>
              <el-form-item :label="t('monitor.runListStatusLabel')">
                <MetaSelect
                  class="query-w-200"
                  v-model="filterDraft.runStatus"
                  clearable
                  filterable
                  enum-key="workflowRunStatus"
                  :placeholder="t('monitor.runListStatusPlaceholder')"
                  :options="runStatusOptions"
                />
              </el-form-item>
              <el-form-item :label="t('monitor.runListTraceIdLabel')">
                <TraceIdInput
                  class="query-w-240"
                  v-model="filterDraft.traceId"
                  :go-to="false"
                  :placeholder="t('monitor.runListTraceIdPlaceholder')"
                />
              </el-form-item>
            </ListPageQueryBar>
          </template>

          <template #empty>
            <ListEmptyState
              :filtered="hasRunFilters"
              @reset="resetQueryBar"
              :title="t('monitor.runListEmptyTitle')"
              :description="t('monitor.runListEmptyDescription')"
              :action-text="t('monitor.runListEmptyGoDefinitions')"
              action-to="/workflow/definitions"
            />
          </template>

          <template #default="{ isColVisible }">
            <el-table-column prop="id" :label="t('monitor.runColRunId')" :width="COL_WIDTH.ID">
              <template #default="{ row }">
                <router-link class="cell-link" :to="`/monitor/workflow-runs/${row.id}`">
                  {{ row.id }}
                </router-link>
              </template>
            </el-table-column>
            <el-table-column
              prop="workflowDefinitionId"
              :label="t('monitor.runColWorkflow')"
              min-width="240"
            >
              <template #default="{ row }">
                <div
                  class="wf-cell"
                  :title="
                    definitionById.get(row.workflowDefinitionId)
                      ? `${definitionById.get(row.workflowDefinitionId)?.workflowName} (${definitionById.get(row.workflowDefinitionId)?.workflowCode} · #${row.workflowDefinitionId})`
                      : `#${row.workflowDefinitionId}`
                  "
                >
                  <span class="wf-cell__name">{{
                    definitionById.get(row.workflowDefinitionId)?.workflowName ??
                    `#${row.workflowDefinitionId}`
                  }}</span>
                  <el-tooltip
                    v-if="isManagedRunRow(row as ConsoleWorkflowRunResponse)"
                    :content="t('monitor.runManagedSingleJobHint')"
                    placement="top"
                    :trigger-keys="[]"
                  >
                    <el-tag size="small" type="info" effect="plain" class="wf-cell__managed">
                      {{ t('monitor.runManagedSingleJobBadge') }}
                    </el-tag>
                  </el-tooltip>
                  <el-tag
                    v-else-if="definitionById.get(row.workflowDefinitionId)"
                    size="small"
                    effect="plain"
                    class="wf-cell__managed"
                  >
                    {{ t('monitor.runUserWorkflowBadge') }}
                  </el-tag>
                  <router-link
                    v-if="managedJobIdOf(row as ConsoleWorkflowRunResponse)"
                    class="cell-link wf-cell__code"
                    :to="`/jobs/definitions/${managedJobIdOf(row as ConsoleWorkflowRunResponse)}`"
                    @click.stop
                  >
                    {{
                      t('monitor.openManagedJobDefinition', {
                        id: managedJobIdOf(row as ConsoleWorkflowRunResponse),
                      })
                    }}
                  </router-link>
                  <span
                    v-else-if="definitionById.get(row.workflowDefinitionId)"
                    class="wf-cell__code"
                    >{{ definitionById.get(row.workflowDefinitionId)?.workflowCode }} · #{{
                      row.workflowDefinitionId
                    }}</span
                  >
                </div>
              </template>
            </el-table-column>
            <el-table-column
              prop="runStatus"
              :label="t('monitor.runColStatus')"
              width="120"
              align="center"
            >
              <template #default="{ row }">
                <StatusTag :value="String(row.runStatus ?? '')" category="workflow" />
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('currentNodeCode')"
              prop="currentNodeCode"
              :label="t('monitor.runColCurrentNode')"
              width="124"
            >
              <template #default="{ row }">
                <WorkflowCurrentNodeCell :code="row.currentNodeCode" />
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('bizDate')"
              prop="bizDate"
              :label="t('monitor.runColBizDate')"
              :width="COL_WIDTH.DATE"
              align="center"
            />
            <el-table-column
              v-if="isColVisible('traceId')"
              prop="traceId"
              :label="t('monitor.runColTrace')"
              min-width="136"
            >
              <template #default="{ row }">
                <span v-if="row.traceId" class="trace-cell">
                  <router-link
                    class="cell-link trace-cell__link"
                    :to="`/observability/trace?traceId=${row.traceId}`"
                  >
                    {{ row.traceId }}
                  </router-link>
                  <CopyableText :text="String(row.traceId)" icon-only />
                </span>
                <span v-else class="cell-empty">—</span>
              </template>
            </el-table-column>
            <DatetimeColumn
              v-if="isColVisible('startedAt')"
              prop="startedAt"
              :label="t('monitor.runColStarted')"
              :width="COL_WIDTH.DATETIME"
            />
            <DatetimeColumn
              v-if="isColVisible('finishedAt')"
              prop="finishedAt"
              :label="t('monitor.runColFinished')"
            />
            <el-table-column
              v-if="isColVisible('duration')"
              :label="t('monitor.runColDuration')"
              width="72"
              align="right"
            >
              <template #default="{ row }">{{
                runDuration(row as ConsoleWorkflowRunResponse)
              }}</template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('relatedJobInstanceId')"
              prop="relatedJobInstanceId"
              :label="t('monitor.runColRelated')"
              width="128"
              align="center"
            >
              <template #default="{ row }">
                <router-link
                  v-if="row.relatedJobInstanceId"
                  class="cell-link mono"
                  :to="{
                    path: `/monitor/job-instances/${row.relatedJobInstanceId}`,
                    query: { fromWorkflowRunId: String(row.id) },
                  }"
                >
                  #{{ row.relatedJobInstanceId }}
                </router-link>
                <el-tag
                  v-else-if="isPreInstanceManagedRun(row as ConsoleWorkflowRunResponse)"
                  size="small"
                  type="warning"
                  effect="plain"
                >
                  {{ t('monitor.runNoJobInstanceYet') }}
                </el-tag>
                <span v-else class="muted">—</span>
              </template>
            </el-table-column>
            <el-table-column
              :label="t('monitor.runColActions')"
              width="104"
              align="center"
              fixed="right"
            >
              <template #default="{ row }">
                <div class="table-actions">
                  <el-button
                    size="small"
                    plain
                    type="primary"
                    :icon="Eye"
                    @click="goDetail(row as ConsoleWorkflowRunResponse)"
                  >
                    {{ t('monitor.runActionDetail') }}
                  </el-button>
                </div>
              </template>
            </el-table-column>
          </template>
        </ProTable>
      </div>
    </section>
  </PageContainer>
</template>

<script setup lang="ts">
  import { COL_WIDTH } from '@/constants/tableColumns'
  import { Eye } from '@lucide/vue'
  import { ref, reactive, computed, watch, onActivated } from 'vue'
  import { useRouter, useRoute } from 'vue-router'
  import { useI18n } from 'vue-i18n'

  const { t } = useI18n({ useScope: 'global' })
  import { instanceApi } from '@/api/instance'
  import { queryWorkflowDefinitions } from '@/api/workflowQueries'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { useSseAutoReload } from '@/composables/useSseAutoReload'
  import { STORAGE_KEYS } from '@/constants/storageKeys'
  import { useLocalBooleanPreference } from '@/composables/useLocalPreference'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import { useTenantStore } from '@/stores/tenant'
  import { fmtDuration } from '@/utils/datetime'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import PageContainer from '@/components/common/PageContainer.vue'
  import ExportCenterLink from '@/components/common/ExportCenterLink.vue'
  import TraceIdInput from '@/components/common/TraceIdInput.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import ListEmptyState from '@/components/common/ListEmptyState.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import SavedFiltersMenu from '@/components/table/SavedFiltersMenu.vue'
  import { useSavedFilters } from '@/composables/useSavedFilters'
  import { useAuthStore } from '@/stores/auth'
  import ProTable from '@/components/table/ProTable.vue'
  import OpsListToolbar from '@/components/table/OpsListToolbar.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import WorkflowCurrentNodeCell from '@/components/workflow/WorkflowCurrentNodeCell.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { usePagedList } from '@/composables/usePagedList'
  import type { ConsoleWorkflowRunResponse } from '@/types/console-api'
  import { trimmedText } from '@/utils/trimmedText'
  import {
    isManagedSingleJobDefinition,
    isPreInstanceManagedWorkflowRun,
  } from './jobInstanceProvenance'

  const router = useRouter()
  const route = useRoute()
  const tenant = useTenantStore()
  const codesScope = useTenantRequestScope()
  const columnDefs = computed(() => [
    { key: 'currentNodeCode', label: t('monitor.runColCurrentNode') },
    { key: 'bizDate', label: t('monitor.runColBizDate'), hideBelow: 'compact' as const },
    {
      key: 'traceId',
      label: t('monitor.runColTrace'),
      defaultHidden: true,
      showAbove: 'xxl' as const,
    },
    { key: 'startedAt', label: t('monitor.runColStarted') },
    {
      key: 'finishedAt',
      label: t('monitor.runColFinished'),
      defaultHidden: true,
      showAbove: 'xl' as const,
    },
    { key: 'duration', label: t('monitor.runColDuration') },
    { key: 'relatedJobInstanceId', label: t('monitor.runColRelated') },
  ])
  function positiveQueryNumber(value: unknown, fallback: number) {
    const parsed = Number(value)
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback
  }
  interface WorkflowRunQuery {
    workflowCode: string
    runStatus: string
    traceId: string
  }
  const {
    loading,
    error: loadError,
    rows,
    total,
    pageNo: page,
    pageSize,
    setQuery,
    resetPage,
    load: loadPaged,
  } = usePagedList<ConsoleWorkflowRunResponse, WorkflowRunQuery>({
    initialQuery: { workflowCode: '', runStatus: '', traceId: '' },
    initialPageSize: positiveQueryNumber(route.query.pageSize, 15),
  })
  page.value = positiveQueryNumber(route.query.page, 1)
  const { filterBusy, tableBlocking, runSearch, runReset, runRefresh } =
    useListFilterFeedback(loading)
  const filterDraft = reactive({
    workflowCode: trimmedText(route.query.workflowCode),
    runStatus: trimmedText(route.query.status),
    traceId: trimmedText(route.query.traceId),
  })
  const appliedFilters = ref({ ...filterDraft })
  interface WorkflowCodeOptionItem {
    code: string
    managed: boolean
  }
  const workflowCodeOptions = ref<WorkflowCodeOptionItem[]>([])

  const auth = useAuthStore()
  const savedFilters = useSavedFilters({
    pageKey: 'workflow-runs',
    userId: () => auth.userInfo?.userId,
    tenantId: () => tenant.tenantId,
    getCurrent: () => ({ ...appliedFilters.value }),
    apply: (f) => {
      Object.assign(filterDraft, {
        workflowCode: trimmedText(f.workflowCode),
        runStatus: trimmedText(f.runStatus),
        traceId: trimmedText(f.traceId),
      })
      void applyFilters()
    },
  })

  const { data: metaEnums } = useConsoleMetaEnumsQuery()

  const runStatusOptions = computed(() => pickMetaEnumGroup(metaEnums.value, 'workflowRunStatus'))

  /** 缓存定义列表，避免每次 load 都重新拉取 */
  const cachedDefs = ref<Awaited<ReturnType<typeof queryWorkflowDefinitions>>>([])

  let definitionsTenant: string | null = null
  let definitionsRequest: Promise<void> | null = null
  let definitionsRequestTenant: string | null = null
  function loadWorkflowCodes(): Promise<void> {
    const tenantId = tenant.tenantId
    if (!tenantId || definitionsTenant === tenantId) return Promise.resolve()
    if (definitionsRequestTenant === tenantId && definitionsRequest) return definitionsRequest
    const scope = codesScope.begin()
    const request = (async () => {
      try {
        // 工作流运行列表含受管单作业顶层运行；显式保留系统托管壳定义以补全名称与受管归属标识。
        const definitions = await queryWorkflowDefinitions(tenantId, { excludeSystemShell: false })
        if (!codesScope.isCurrent(scope)) return
        cachedDefs.value = definitions
        const byCode = new Map<string, boolean>()
        for (const definition of definitions) {
          if (!definition.workflowCode) continue
          const prev = byCode.get(definition.workflowCode) ?? false
          byCode.set(definition.workflowCode, prev || isManagedSingleJobDefinition(definition))
        }
        workflowCodeOptions.value = Array.from(byCode.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([code, managed]) => ({ code, managed }))
        definitionsTenant = tenantId
      } catch (error) {
        if (codesScope.isCurrent(scope)) {
          cachedDefs.value = []
          workflowCodeOptions.value = []
        }
        throw error
      } finally {
        if (codesScope.isCurrent(scope)) {
          definitionsRequest = null
          definitionsRequestTenant = null
        }
      }
    })()
    definitionsRequest = request
    definitionsRequestTenant = tenantId
    return request
  }

  /** 运行响应只有定义 ID；用已缓存的定义补出名称和编码，缺失时回落显示 ID */
  const definitionById = computed(
    () => new Map(cachedDefs.value.map((definition) => [definition.id, definition])),
  )

  function isManagedRunRow(row: ConsoleWorkflowRunResponse): boolean {
    const def = definitionById.value.get(row.workflowDefinitionId)
    return isManagedSingleJobDefinition(def)
  }

  function managedJobIdOf(row: ConsoleWorkflowRunResponse): number | null {
    const def = definitionById.value.get(row.workflowDefinitionId)
    return def?.singleJobDefinitionId ?? null
  }

  function isPreInstanceManagedRun(row: ConsoleWorkflowRunResponse): boolean {
    const def = definitionById.value.get(row.workflowDefinitionId)
    return isPreInstanceManagedWorkflowRun(row, def)
  }

  function runDuration(row: ConsoleWorkflowRunResponse) {
    if (!row.startedAt) return '—'
    if (!row.finishedAt) return t('monitor.runDurationRunning')
    return fmtDuration(Date.parse(row.finishedAt) - Date.parse(row.startedAt))
  }

  async function load(): Promise<boolean> {
    setQuery({ ...appliedFilters.value })
    return loadPaged(
      (ctx) => {
        // 名称列只依赖缓存，失败不影响运行列表和服务端编码筛选。
        void loadWorkflowCodes().catch(() => undefined)
        const { workflowCode, runStatus, traceId } = ctx.query
        return instanceApi.workflowRuns({
          tenantId: ctx.tenantId,
          workflowCode: workflowCode || undefined,
          runStatus: runStatus || undefined,
          traceId: traceId || undefined,
          page: ctx.pageNo,
          pageSize: ctx.pageSize,
        })
      },
      (pr) => {
        rows.value = pr.records
        total.value = pr.total
        live.markRefreshed()
      },
    )
  }

  function applyFilters() {
    appliedFilters.value = {
      workflowCode: trimmedText(filterDraft.workflowCode),
      runStatus: trimmedText(filterDraft.runStatus),
      traceId: trimmedText(filterDraft.traceId),
    }
    resetPage()
    return load()
  }

  function search() {
    return runSearch(applyFilters)
  }

  // 工作流 / 状态 / 链路任一筛选生效时，空表是筛选造成的
  const hasRunFilters = computed(() => Object.values(appliedFilters.value).some(Boolean))

  function resetQueryBar() {
    return runReset(() => {
      Object.assign(filterDraft, { workflowCode: '', runStatus: '', traceId: '' })
      return applyFilters()
    })
  }

  function goDetail(row: ConsoleWorkflowRunResponse) {
    router.push(`/monitor/workflow-runs/${row.id}`)
  }

  const autoRefresh = useLocalBooleanPreference(STORAGE_KEYS.workflowRunAutoRefresh, true)
  const live = useSseAutoReload({
    domain: 'workflow-runs',
    enabled: autoRefresh,
    reload: load,
    scope: () => tenant.tenantId,
  })

  watch(
    () => tenant.tenantId,
    () => {
      // 切租户清除原租户对象级条件（工作流编码 / 链路 ID），保留通用状态筛选
      appliedFilters.value = { ...appliedFilters.value, workflowCode: '', traceId: '' }
      Object.assign(filterDraft, appliedFilters.value)
      resetPage()
      rows.value = []
      total.value = 0
      cachedDefs.value = []
      workflowCodeOptions.value = []
      loading.value = false
      loadError.value = null
      definitionsTenant = null
      definitionsRequest = null
      definitionsRequestTenant = null
    },
    { flush: 'sync' },
  )
  useTenantReload(async () => {
    await Promise.all([loadWorkflowCodes(), load()])
  })

  // URL state:筛选 + 分页 round-trip,详情页 back 返回不丢上下文
  function syncFiltersToUrl() {
    if (route.path && route.path !== '/monitor/workflow-runs') return
    const params: Record<string, string> = {}
    const { workflowCode, runStatus, traceId } = appliedFilters.value
    if (workflowCode) params.workflowCode = workflowCode
    if (runStatus) params.status = runStatus
    if (traceId) params.traceId = traceId
    if (page.value > 1) params.page = String(page.value)
    if (pageSize.value !== 15) params.pageSize = String(pageSize.value)
    if (typeof route.query.fromTrace === 'string' && route.query.fromTrace.trim()) {
      params.fromTrace = route.query.fromTrace.trim()
    }
    void router.replace({ query: params })
  }
  watch([appliedFilters, page, pageSize], syncFiltersToUrl)

  function syncTraceFromRoute() {
    if (route.path && route.path !== '/monitor/workflow-runs') return
    const nextTrace = trimmedText(route.query.traceId)
    if (!nextTrace || nextTrace === appliedFilters.value.traceId) return
    filterDraft.traceId = nextTrace
    appliedFilters.value = { ...filterDraft }
    resetPage()
    void load()
  }
  onActivated(syncTraceFromRoute)
  watch(() => [route.path, route.query.traceId], syncTraceFromRoute)
</script>

<style scoped>
  .wf-cell {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
    white-space: nowrap;
  }

  .wf-cell__name {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .wf-cell__managed {
    flex: 0 0 auto;
  }

  .wf-cell__code {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    color: var(--color-text-tertiary);
    font-family: var(--font-mono);
    font-size: 11.5px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .trace-cell {
    display: flex;
    align-items: center;
    min-width: 0;
  }

  .trace-cell__link {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
