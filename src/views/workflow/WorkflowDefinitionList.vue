<template>
  <PageContainer>
    <BulkActionBar :count="bulkSelection.count.value" @clear="bulkSelection.clear()">
      <el-button
        type="primary"
        :icon="Play"
        :disabled="!canTriggerWorkflows"
        @click="bulkTriggerVisible = true"
      >
        {{ t('workflowDefinitionList.bulk.open') }}
      </el-button>
    </BulkActionBar>
    <WorkflowBulkTriggerDialog
      v-model="bulkTriggerVisible"
      :tenant-id="tenant.tenantId"
      :can-trigger="canTriggerWorkflows"
      :targets="bulkSelection.selected.value"
      :available-workflows="rows"
    />

    <SectionCard class="workspace-card">
      <div class="workspace-card__bar">
        <div class="workspace-card__bar-left">
          <StatusSegment
            :model-value="enabledSegmentValue"
            :items="enabledSegmentItems"
            :aria-label="t('workflowDefinitionList.enabledLabel')"
            @update:model-value="onEnabledSegmentChange"
          />
          <OpsListToolbar
            :status="live.status.value"
            :last-refreshed-at="live.lastRefreshedAt.value"
          />
          <SavedFiltersMenu :handle="savedFilters" />
        </div>
        <div class="workspace-card__bar-right">
          <el-button v-if="canTriggerWorkflows" :icon="Play" @click="bulkTriggerVisible = true">
            {{ t('workflowDefinitionList.bulk.open') }}
          </el-button>
          <el-button v-if="canMutateConfig" :icon="Pencil" @click="goDesignerNew">
            {{ t('workflowDefinitionList.headerDesigner') }}
          </el-button>
          <el-button v-if="canMutateConfig" type="primary" :icon="Plus" @click="goCreate">
            {{ t('workflowDefinitionList.headerCreate') }}
          </el-button>
        </div>
      </div>

      <div class="workspace-card__body">
        <el-alert
          v-if="truncatedScan"
          class="workflow-scan-alert"
          :title="t('workflowDefinitionList.searchNarrowHint')"
          type="warning"
          :closable="false"
          show-icon
        />
        <ProTable
          auto-fill-height
          ref="bulkTable"
          class="workflow-definition-table"
          :data="displayedRows"
          :loading="tableBlocking"
          :total="displayedTotal"
          v-model:page="page"
          v-model:page-size="pageSize"
          @change="load"
          :error="loadError"
          :on-retry="load"
          :has-active-filters="hasActiveFilters"
          @reset="reset"
          table-layout="fixed"
          row-key="id"
          column-config-id="workflow-definitions"
          :column-defs="columnDefs"
          @selection-change="bulkSelection.onSelectionChange"
        >
          <template v-if="!hasActiveFilters" #empty>
            <EmptyState
              :description="t('workflowDefinitionList.emptyDescription')"
              :image-size="80"
            >
              <template #action>
                <el-button v-if="canMutateConfig" type="primary" :icon="Plus" @click="goCreate">
                  {{ t('workflowDefinitionList.headerCreate') }}
                </el-button>
              </template>
            </EmptyState>
          </template>
          <template #query>
            <ListPageQueryBar
              :model="filters"
              :filter-busy="filterBusy"
              :refresh-busy="loading"
              @search="onSearch"
              @reset="reset"
              @refresh="() => runRefresh(load)"
            >
              <el-form-item :label="t('workflowDefinitionList.codeLabel')">
                <el-input
                  class="query-w-220"
                  v-model="filters.workflowCode"
                  clearable
                  :placeholder="t('workflowDefinitionList.codePlaceholder')"
                />
              </el-form-item>
              <el-form-item :label="t('workflowDefinitionList.nameLabel')">
                <el-input
                  class="query-w-200"
                  v-model="filters.workflowName"
                  clearable
                  :placeholder="t('workflowDefinitionList.namePlaceholder')"
                />
              </el-form-item>
            </ListPageQueryBar>
          </template>

          <template #default="{ isColVisible }">
            <el-table-column
              v-if="canTriggerWorkflows"
              type="selection"
              width="48"
              :selectable="
                (row: ConsoleWorkflowDefinitionResponse) =>
                  row.enabled === true && row.tenantId === tenant.tenantId
              "
            />
            <el-table-column
              prop="workflowName"
              :label="t('workflowDefinitionList.colName')"
              min-width="220"
            >
              <template #default="{ row }">
                <div class="cell-inline-pair">
                  <CopyableText
                    v-if="row.workflowName || row.workflowCode"
                    :text="String(row.workflowName || row.workflowCode)"
                    :copy-on-click="false"
                  >
                    <router-link
                      v-if="row.id != null"
                      class="cell-link"
                      :to="`/workflow/viewer/${row.id}`"
                    >
                      {{ row.workflowName || row.workflowCode }}
                    </router-link>
                    <template v-else>{{ row.workflowName || row.workflowCode }}</template>
                  </CopyableText>
                  <span v-else class="cell-empty">—</span>
                  <span v-if="row.workflowCode" class="cell-inline-pair__sub mono"
                    >· {{ row.workflowCode
                    }}<template v-if="row.version != null"> · v{{ row.version }}</template></span
                  >
                </div>
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('workflowType')"
              prop="workflowType"
              :label="t('workflowDefinitionList.colType')"
              width="108"
            >
              <template #default="{ row }">
                {{ resolveEnumLabel('workflowType', row.workflowType) }}
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('version')"
              prop="version"
              :label="t('workflowDefinitionList.colVersion')"
              width="58"
              align="right"
            />
            <el-table-column
              v-if="isColVisible('description')"
              prop="description"
              :label="t('workflowDefinitionList.colDescription')"
              min-width="130"
            >
              <template #default="{ row }">
                <CopyableText
                  v-if="row.description"
                  :text="decodeBasicEntities(row.description)"
                  :copyable="false"
                />
                <span v-else class="cell-empty">—</span>
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('enabled')"
              prop="enabled"
              :label="t('workflowDefinitionList.colEnabled')"
              width="96"
            >
              <template #default="{ row }">
                <StatusTag :value="String(row.enabled)" category="yn" />
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('schedule')"
              :label="t('workflowDefinitionList.colSchedule')"
              width="120"
            >
              <template #default="{ row }">
                <StatusTag
                  v-if="isScheduled(row as ConsoleWorkflowDefinitionResponse)"
                  :value="String(row.scheduleEnabled !== false)"
                  category="yn"
                />
                <span v-else class="muted">—</span>
              </template>
            </el-table-column>
            <DatetimeColumn
              v-if="isColVisible('updatedAt')"
              prop="updatedAt"
              :label="t('workflowDefinitionList.colUpdatedAt')"
            />
            <el-table-column
              :label="t('workflowDefinitionList.colActions')"
              :width="workflowActionColumnWidth"
              fixed="right"
            >
              <template #default="{ row }">
                <RowActions :actions="rowActions(row as ConsoleWorkflowDefinitionResponse)" />
              </template>
            </el-table-column>
          </template>
        </ProTable>
      </div>
    </SectionCard>

    <WorkflowDefinitionDetailDrawer
      v-model:visible="detailVisible"
      v-model:active-tab="activeDetailTab"
      :detail-row="detailRow"
      :can-mutate-config="canMutateConfig"
      :runs-rows="detailRunsRows"
      :runs-loading="detailRunsLoading"
      :mermaid-text="detailMermaidText"
      :mermaid-loading="detailMermaidLoading"
      :mermaid-error="detailMermaidError"
      @open-schedule="openSchedule"
      @open-designer="openInDesigner"
      @open-version-diff="openVersionDiff"
      @open-job="goToJobDefinitionByCode"
      @open-run="goWorkflowRun"
      @open-full-dag="openFullDag"
    />

    <WorkflowTriggerDialog
      v-model="triggerVisible"
      v-model:biz-date="triggerBizDate"
      :busy="triggerBusy"
      @submit="submitTrigger"
    />

    <FormDialog
      v-model:visible="activeRunLimitVisible"
      :title="
        t('workflowDefinitionList.activeRunLimitTitle', {
          code: activeRunLimitTarget?.workflowCode ?? '',
        })
      "
      size="sm"
      :saving="activeRunLimitBusy"
      :submit-disabled="!canMutateConfig"
      :submit-text="t('common.confirm')"
      @submit="submitActiveRunLimit"
    >
      <el-form label-position="top">
        <el-form-item :label="t('workflowDefinitionList.activeRunLimitLabel')">
          <el-input-number
            v-model="activeRunLimitValue"
            :min="1"
            :max="64"
            :step="1"
            :precision="0"
            controls-position="right"
          />
        </el-form-item>
      </el-form>
      <el-alert
        type="info"
        :title="t('workflowDefinitionList.activeRunLimitHint')"
        show-icon
        :closable="false"
      />
    </FormDialog>

    <el-dialog
      v-model="validateVisible"
      :title="t('workflowDefinitionList.validateTitle')"
      width="var(--dialog-w-lg)"
    >
      <div v-if="validateResult" class="validate-result">
        <el-alert
          :type="validateResult.valid ? 'success' : 'error'"
          :title="
            validateResult.valid
              ? t('workflowDefinitionList.validatePass')
              : t('workflowDefinitionList.validateFailed', {
                  errors: validateErrorCount,
                  warnings: validateWarningCount,
                })
          "
          show-icon
          :closable="false"
        />
        <el-table
          v-if="validateResult.findings.length"
          :data="validateResult.findings"
          stripe
          border
          size="small"
          class="validate-result__table console-table"
        >
          <el-table-column :label="t('workflowDefinitionList.validateColLevel')" width="100">
            <template #default="{ row }">
              <el-tag
                size="small"
                :type="row.level === 'ERROR' ? 'danger' : 'warning'"
                effect="plain"
              >
                {{ resolveEnumLabel('severity', row.level) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column
            prop="code"
            :label="t('workflowDefinitionList.validateColCode')"
            width="170"
          >
            <template #default="{ row }">
              <CopyableText v-if="row.code" :text="String(row.code)" />
              <span v-else class="cell-empty">—</span>
            </template>
          </el-table-column>
          <el-table-column :label="t('workflowDefinitionList.validateColTarget')" width="160">
            <template #default="{ row }">
              <CopyableText v-if="row.nodeCode" :text="String(row.nodeCode)">
                {{ t('workflowDefinitionList.validateTargetNode') }}: {{ row.nodeCode }}
              </CopyableText>
              <CopyableText v-else-if="row.edgeId" :text="String(row.edgeId)">
                {{ t('workflowDefinitionList.validateTargetEdge') }}: {{ row.edgeId }}
              </CopyableText>
              <span v-else class="muted">—</span>
            </template>
          </el-table-column>
          <el-table-column
            prop="message"
            :label="t('workflowDefinitionList.validateColMessage')"
            min-width="260"
          >
            <template #default="{ row }">
              <CopyableText v-if="row.message" :text="String(row.message)" :copyable="false" />
              <span v-else class="cell-empty">—</span>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </el-dialog>
    <WorkflowScheduleDialog
      v-model="scheduleVisible"
      :workflow-id="scheduleTargetId"
      :tenant-id="scheduleTargetTenantId"
      :can-edit="canMutateConfig"
      @saved="onScheduleSaved"
    />
  </PageContainer>
</template>

<script setup lang="ts">
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import FormDialog from '@/components/common/FormDialog.vue'
  import { isScheduled } from '@/utils/workflowScheduleValidation'
  import WorkflowTriggerDialog from './WorkflowTriggerDialog.vue'
  import { computed, reactive, ref, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useDrawerAutoClose } from '@/composables/useDrawerAutoClose'
  import { useResponsive } from '@/composables/useResponsive'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { Pencil, Play, Plus } from '@lucide/vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import { estimateRowActionsColumnWidthForLabels } from '@/components/common/rowActions'

  const { t, te } = useI18n({ useScope: 'global' })

  // 列设置：彻底去除内部“定义关联”分类噪音；类型（均为 DAG）与版本（名称已带 vN）默认隐藏
  const columnDefs = computed(() => [
    { key: 'workflowType', label: t('workflowDefinitionList.colType'), defaultHidden: true },
    { key: 'version', label: t('workflowDefinitionList.colVersion'), defaultHidden: true },
    {
      key: 'description',
      label: t('workflowDefinitionList.colDescription'),
      defaultHidden: true,
      showAbove: 'xl' as const,
    },
    { key: 'enabled', label: t('workflowDefinitionList.colEnabled') },
    { key: 'schedule', label: t('workflowDefinitionList.colSchedule') },
    { key: 'updatedAt', label: t('workflowDefinitionList.colUpdatedAt'), defaultHidden: true },
  ])

  import { useEnumLabel } from '@/composables/useEnumLabel'

  const { resolveEnumLabel } = useEnumLabel()
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import { usePermission } from '@/composables/usePermission'
  import { workflowApi, type DagValidationResult } from '@/api/workflow'
  import { instanceApi } from '@/api/instance'
  import { fmtDatetime } from '@/utils/datetime'
  import { decodeBasicEntities } from '@/utils/text'
  import { useSseAutoReload } from '@/composables/useSseAutoReload'
  import OpsListToolbar from '@/components/table/OpsListToolbar.vue'
  import StatusSegment, { type StatusSegmentItem } from '@/components/table/StatusSegment.vue'
  import { getActivePinia } from 'pinia'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantStore } from '@/stores/tenant'
  import { useSavedFilters } from '@/composables/useSavedFilters'
  import SavedFiltersMenu from '@/components/table/SavedFiltersMenu.vue'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useJobCodeOptions } from '@/composables/useJobCodeOptions'
  import { useBulkSelection } from '@/composables/useBulkSelection'
  import BulkActionBar from '@/components/table/BulkActionBar.vue'
  import WorkflowBulkTriggerDialog from '@/components/workflow/WorkflowBulkTriggerDialog.vue'
  import PageContainer from '@/components/common/PageContainer.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import WorkflowScheduleDialog from '@/components/workflow/WorkflowScheduleDialog.vue'
  import WorkflowDefinitionDetailDrawer, {
    type WorkflowDetailTab,
  } from './components/WorkflowDefinitionDetailDrawer.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { usePagedList } from '@/composables/usePagedList'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import { userErrorMessage } from '@/utils/userErrorMessage'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import type {
    ConsoleWorkflowDefinitionResponse,
    ConsoleWorkflowRunResponse,
    WorkflowDefinitionDetailResponse,
  } from '@/types/console-api'
  import { trimmedText } from '@/utils/trimmedText'

  const route = useRoute()
  const router = useRouter()
  const { isMobile } = useResponsive()
  const tenant = useTenantStore()
  const auth = getActivePinia() ? useAuthStore() : null
  // VIEWER 角色 toggle/archive 都属于破坏性,行内按钮需要灰显 + tooltip,而不是点了才弹 403
  const { canMutateConfig, canAccess } = usePermission()
  const canTriggerWorkflows = computed(() => canAccess('OPERATOR'))
  const bulkSelection = useBulkSelection<ConsoleWorkflowDefinitionResponse>()
  const bulkTable = ref<InstanceType<typeof ProTable> | null>(null)
  watch(bulkTable, (table) => bulkSelection.bindTable(table))
  const bulkTriggerVisible = ref(false)

  interface WorkflowDefinitionQuery {
    workflowCode: string
    relatedJobCode: string
    workflowName: string
    enabled: boolean | undefined
    workflowType: string
    singleJobWorkflow: boolean | undefined
    version: number | undefined
  }
  const initialRelatedJobCode =
    typeof route.query.relatedJobCode === 'string'
      ? route.query.relatedJobCode
      : typeof route.query.jobCode === 'string'
        ? route.query.jobCode
        : ''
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
  } = usePagedList<ConsoleWorkflowDefinitionResponse, WorkflowDefinitionQuery>({
    initialQuery: {
      workflowCode: typeof route.query.workflowCode === 'string' ? route.query.workflowCode : '',
      relatedJobCode: initialRelatedJobCode,
      workflowName: '',
      enabled: undefined,
      workflowType: '',
      singleJobWorkflow: undefined,
      version: undefined,
    },
  })
  const { filterBusy, tableBlocking, runSearch, runReset, runRefresh } =
    useListFilterFeedback(loading)
  const actingIds = ref<Set<number>>(new Set())
  function removeActingId(id: number) {
    actingIds.value = new Set([...actingIds.value].filter((actingId) => actingId !== id))
  }

  const triggerVisible = ref(false)
  const triggerBusy = ref(false)
  const triggerTarget = ref<ConsoleWorkflowDefinitionResponse | null>(null)
  const triggerBizDate = ref('')

  const activeRunLimitVisible = ref(false)
  const activeRunLimitBusy = ref(false)
  const activeRunLimitTarget = ref<ConsoleWorkflowDefinitionResponse | null>(null)
  const activeRunLimitValue = ref(1)

  const detailVisible = ref(false)
  const detailRow = ref<WorkflowDefinitionDetailResponse | null>(null)
  const scheduleVisible = ref(false)
  const scheduleTargetId = ref<number | null>(null)
  const scheduleTargetTenantId = ref('')
  function openSchedule(row: ConsoleWorkflowDefinitionResponse | WorkflowDefinitionDetailResponse) {
    scheduleTargetId.value = row.id
    scheduleTargetTenantId.value = row.tenantId ?? tenant.tenantId
    scheduleVisible.value = true
  }
  async function onScheduleSaved() {
    await load()
    if (detailVisible.value && detailRow.value && detailRow.value.id === scheduleTargetId.value) {
      detailRow.value = await workflowApi.detailById(
        detailRow.value.id,
        detailRow.value.tenantId ?? tenant.tenantId,
      )
    }
  }
  function openVersionDiff(row: { id: number; version?: number | null }) {
    const cur = row.version ?? 1
    if (cur < 2) return
    void router.push({ path: `/workflow/designer/${row.id}/diff/${cur - 1}/${cur}` })
  }
  const goToJobDefinitionByCode = (jobCode: string) =>
    void router.push({ path: '/jobs/definitions', query: { jobCode } })
  const activeDetailTab = ref<WorkflowDetailTab>('overview')
  const detailMermaidText = ref('')
  const detailMermaidLoading = ref(false)
  const detailMermaidError = ref('')
  const detailMermaidLoadedForId = ref<number | null>(null)

  async function loadDetailMermaid() {
    const def = detailRow.value
    if (!def?.id || detailMermaidLoadedForId.value === def.id) return
    detailMermaidLoading.value = true
    detailMermaidError.value = ''
    try {
      const mer = await workflowApi.mermaid(def.id, def.tenantId ?? tenant.tenantId)
      detailMermaidText.value = mer.mermaid ?? ''
      detailMermaidLoadedForId.value = def.id
    } catch (err: unknown) {
      detailMermaidText.value = ''
      detailMermaidError.value = userErrorMessage(err)
    } finally {
      detailMermaidLoading.value = false
    }
  }

  function openFullDag() {
    const def = detailRow.value
    if (!def?.id) return
    detailVisible.value = false
    void router.push(`/workflow/viewer/${def.id}`)
  }
  const detailRunsRows = ref<ConsoleWorkflowRunResponse[]>([])
  const detailRunsLoading = ref(false)
  const detailRunsLoadedForId = ref<number | null>(null)

  async function loadDetailRuns() {
    const def = detailRow.value
    if (!def?.id || detailRunsLoadedForId.value === def.id) return
    detailRunsLoading.value = true
    try {
      const page = await instanceApi.workflowRuns({
        tenantId: def.tenantId ?? tenant.tenantId,
        workflowDefinitionId: def.id,
        page: 1,
        pageSize: 15,
      })
      detailRunsRows.value = page.records ?? []
      detailRunsLoadedForId.value = def.id
    } catch {
      detailRunsRows.value = []
    } finally {
      detailRunsLoading.value = false
    }
  }

  function goWorkflowRun(row: ConsoleWorkflowRunResponse) {
    void router.push(`/monitor/workflow-runs/${row.id}`)
  }
  const validateVisible = ref(false)
  useDrawerAutoClose([detailVisible, validateVisible])
  const validateResult = ref<DagValidationResult | null>(null)
  const validateErrorCount = computed(
    () =>
      validateResult.value?.findings?.filter((f: { level: string }) => f.level === 'ERROR')
        .length ?? 0,
  )
  const validateWarningCount = computed(
    () =>
      validateResult.value?.findings?.filter((f: { level: string }) => f.level === 'WARNING')
        .length ?? 0,
  )
  const filters = reactive({
    tenantId: tenant.tenantId,
    workflowCode: typeof route.query.workflowCode === 'string' ? route.query.workflowCode : '',
    relatedJobCode: initialRelatedJobCode,
    workflowName: '',
    enabled: undefined as boolean | undefined,
    workflowType: '',
    singleJobWorkflow: undefined as boolean | undefined,
    version: undefined as number | undefined,
  })
  const savedFilters = useSavedFilters({
    pageKey: 'workflow-definitions',
    userId: () => auth?.userInfo?.userId,
    tenantId: () => tenant.tenantId,
    getCurrent: () => ({
      workflowCode: filters.workflowCode,
      relatedJobCode: filters.relatedJobCode,
      workflowName: filters.workflowName,
      enabled: filters.enabled,
      workflowType: filters.workflowType,
      singleJobWorkflow: filters.singleJobWorkflow,
      version: filters.version,
    }),
    apply: (snap) => {
      filters.workflowCode = snap.workflowCode ?? ''
      filters.relatedJobCode = snap.relatedJobCode ?? ''
      filters.workflowName = snap.workflowName ?? ''
      filters.enabled = snap.enabled
      filters.workflowType = snap.workflowType ?? ''
      filters.singleJobWorkflow = snap.singleJobWorkflow
      filters.version = snap.version
      void onSearch()
    },
  })
  const pendingOpenScheduleCode = ref(
    route.query.openSchedule === '1' && typeof route.query.workflowCode === 'string'
      ? route.query.workflowCode.trim()
      : '',
  )
  const hasActiveFilters = computed(
    () =>
      !!(
        filters.workflowCode.trim() ||
        filters.relatedJobCode.trim() ||
        filters.workflowName.trim() ||
        filters.enabled !== undefined ||
        trimmedText(filters.workflowType) ||
        filters.singleJobWorkflow !== undefined ||
        filters.version != null
      ),
  )

  // workflowType 走后端 enum；候选不依赖列表全量加载。
  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  const workflowTypeOptions = computed(() => {
    const fromEnum = pickMetaEnumGroup(metaEnums.value, 'workflowType')
    if (fromEnum.length > 0) return fromEnum
    return []
  })
  /**
   * 方案 B（纯工作流持有调度）：彻底隐藏未开定时的内部托管单作业壳（由后端 BE-WF-1227-02 迁移后全量收口）；
   * 迁移前对存量已开定时的单作业保持平滑兼容展示（按统一工作流呈现，不泄露托管壳概念），避免丢失调度入口。
   */
  const hasExplicitWorkflowCodeQuery = computed(() =>
    Boolean(filters.workflowCode.trim() || filters.relatedJobCode.trim()),
  )
  function isHiddenInternalShell(row: ConsoleWorkflowDefinitionResponse): boolean {
    if (hasExplicitWorkflowCodeQuery.value) return false
    return Boolean(row.singleJobDefinitionId) && !isScheduled(row)
  }
  const displayedRows = computed(() => rows.value)
  const displayedTotal = computed(() => total.value)

  /** 新建走配置包 Excel 导入向导(workflow_definition/node/edge 3 个 sheet 在同包内) */
  function goCreate() {
    if (!canMutateConfig.value) return
    void router.push({ path: '/config/tenant-package' })
  }

  /** 新建走 DAG 设计器,保留 Excel 导入路径不动 */
  function goDesignerNew() {
    if (!canMutateConfig.value) return
    void router.push({ path: '/workflow/designer' })
  }

  function openInDesigner(row: { id: number }) {
    void router.push({ path: `/workflow/designer/${row.id}` })
  }

  /**
   * 方案 B 统一行操作（零“默认单作业 / 组合工作流”差异）：
   * - 直显：「运行」（主操作）+ 「设计器」（存量未迁移托管定时行先直达「调度设置」，零内部概念泄漏）
   * - 更多：详情、调度设置、版本对比（v2+）、校验、活跃运行上限、暂停/恢复定时、停用/启用
   */
  const workflowActionColumnWidth = computed(() =>
    estimateRowActionsColumnWidthForLabels(
      [
        t('workflowDefinitionList.actionTrigger'),
        t('workflowDefinitionList.actionOpenInDesigner'),
        t('workflowDefinitionList.actionSchedule'),
        t('workflowDefinitionList.actionDetail'),
        t('workflowDesignerPolish.diffViewerTitle'),
        t('workflowDefinitionList.actionValidate'),
        t('workflowDefinitionList.actionActiveRunLimit'),
        t('workflowDefinitionList.actionDisable'),
        t('workflowDefinitionList.actionEnable'),
        t('workflowDefinitionList.actionResumeSchedule'),
        t('workflowDefinitionList.actionPauseSchedule'),
      ],
      {
        minWidth: 258,
        moreLabel: t('rowActions.more'),
      },
    ),
  )

  function rowActions(row: ConsoleWorkflowDefinitionResponse): RowAction[] {
    const isLegacyManaged = Boolean(row.singleJobDefinitionId)
    return [
      {
        key: 'trigger',
        label: t('workflowDefinitionList.actionTrigger'),
        primary: true,
        disabled: !row.enabled || !canTriggerWorkflows.value,
        loading: triggerBusy.value && triggerTarget.value?.id === row.id,
        onClick: () => openTrigger(row),
      },
      ...(!isLegacyManaged
        ? [
            {
              key: 'designer',
              label: t('workflowDefinitionList.actionOpenInDesigner'),
              onClick: () => openInDesigner(row),
            } as RowAction,
          ]
        : [
            {
              key: 'schedule',
              label: t('workflowDefinitionList.actionSchedule'),
              disabled: !canMutateConfig.value,
              onClick: () => openSchedule(row),
            } as RowAction,
          ]),
      {
        key: 'detail',
        label: t('workflowDefinitionList.actionDetail'),
        onClick: () => openDetail(row),
      },
      {
        key: 'validate',
        label: t('workflowDefinitionList.actionValidate'),
        loading: actingIds.value.has(row.id),
        onClick: () => validateRow(row),
      },
      ...(!isLegacyManaged
        ? [
            {
              key: 'schedule',
              label: t('workflowDefinitionList.actionSchedule'),
              disabled: !canMutateConfig.value,
              onClick: () => openSchedule(row),
            } as RowAction,
          ]
        : []),
      ...(!isLegacyManaged && row.version >= 2
        ? [
            {
              key: 'version-diff',
              label: t('workflowDesignerPolish.diffViewerTitle'),
              onClick: () => openVersionDiff(row),
            } as RowAction,
          ]
        : []),
      {
        key: 'active-run-limit',
        label: t('workflowDefinitionList.actionActiveRunLimit'),
        disabled: !canMutateConfig.value,
        loading: actingIds.value.has(row.id),
        onClick: () => openActiveRunLimit(row),
      },
      ...(isScheduled(row)
        ? [
            {
              key: 'schedule-toggle',
              label:
                row.scheduleEnabled === false
                  ? t('workflowDefinitionList.actionResumeSchedule')
                  : t('workflowDefinitionList.actionPauseSchedule'),
              disabled: !canMutateConfig.value,
              loading: actingIds.value.has(row.id),
              onClick: () => toggleScheduleRow(row),
            } as RowAction,
          ]
        : []),
      {
        key: 'toggle',
        label: row.enabled
          ? t('workflowDefinitionList.actionDisable')
          : t('workflowDefinitionList.actionEnable'),
        danger: row.enabled,
        divided: true,
        loading: actingIds.value.has(row.id),
        disabled: !canMutateConfig.value,
        onClick: () => toggleRow(row),
      },
    ]
  }

  function openActiveRunLimit(row: ConsoleWorkflowDefinitionResponse) {
    if (!canMutateConfig.value) return
    activeRunLimitTarget.value = row
    activeRunLimitValue.value = row.maxActiveRunsPerBizDate ?? 1
    activeRunLimitVisible.value = true
  }

  async function submitActiveRunLimit() {
    const target = activeRunLimitTarget.value
    if (!target || activeRunLimitBusy.value || !canMutateConfig.value) return
    const nextLimit = Math.trunc(Number(activeRunLimitValue.value))
    if (!Number.isInteger(nextLimit) || nextLimit < 1 || nextLimit > 64) return
    activeRunLimitBusy.value = true
    try {
      const updated = await workflowApi.updateActiveRunLimit(target.id, {
        tenantId: target.tenantId ?? tenant.tenantId,
        maxActiveRunsPerBizDate: nextLimit,
      })
      activeRunLimitVisible.value = false
      if (detailRow.value?.id === target.id) {
        detailRow.value = updated
      }
      ElMessage.success(
        t('workflowDefinitionList.activeRunLimitSaved', {
          limit: updated.maxActiveRunsPerBizDate ?? nextLimit,
        }),
      )
      await load()
    } catch (err: unknown) {
      ElMessage.error(userErrorMessage(err))
    } finally {
      activeRunLimitBusy.value = false
    }
  }

  async function toggleScheduleRow(row: ConsoleWorkflowDefinitionResponse) {
    if (!canMutateConfig.value || !isScheduled(row)) return
    actingIds.value = new Set([...actingIds.value, row.id])
    try {
      const enabled = row.scheduleEnabled === false
      await workflowApi.toggleSchedule(row.id, row.tenantId ?? tenant.tenantId, enabled)
      ElMessage.success(
        t(
          enabled
            ? 'workflowDefinitionList.scheduleResumed'
            : 'workflowDefinitionList.schedulePaused',
        ),
      )
      await load()
    } catch (err: unknown) {
      ElMessage.error(userErrorMessage(err))
    } finally {
      removeActingId(row.id)
    }
  }

  function openTrigger(row: ConsoleWorkflowDefinitionResponse) {
    if (!row.enabled) return
    triggerTarget.value = row
    const today = new Date()
    const year = today.getFullYear()
    const monthText = String(today.getMonth() + 1).padStart(2, '0')
    const dayText = String(today.getDate()).padStart(2, '0')
    triggerBizDate.value = [year, monthText, dayText].join('-')
    triggerVisible.value = true
  }

  async function submitTrigger() {
    const target = triggerTarget.value
    if (!target || !triggerBizDate.value || triggerBusy.value) return
    triggerBusy.value = true
    try {
      const runId = await workflowApi.trigger(target.id, {
        tenantId: target.tenantId ?? tenant.tenantId,
        bizDate: triggerBizDate.value,
        triggerType: 'MANUAL',
      })
      triggerVisible.value = false
      ElMessage.success(t('workflowDefinitionList.triggerAccepted'))
      const numericRunId = Number(runId)
      if (Number.isSafeInteger(numericRunId) && numericRunId > 0) {
        await router.push(`/monitor/workflow-runs/${numericRunId}`)
      } else {
        await load()
      }
    } catch (err: unknown) {
      ElMessage.error(userErrorMessage(err))
    } finally {
      triggerBusy.value = false
    }
  }

  async function load(): Promise<boolean> {
    setQuery({
      workflowCode: filters.workflowCode.trim(),
      relatedJobCode: filters.relatedJobCode.trim(),
      workflowName: filters.workflowName.trim(),
      enabled: filters.enabled,
      workflowType: trimmedText(filters.workflowType),
      singleJobWorkflow: filters.singleJobWorkflow,
      version: filters.version,
    })
    return loadPaged(
      async (ctx) => {
        const baseParams = {
          tenantId: ctx.tenantId,
          workflowCode: ctx.query.workflowCode || undefined,
          relatedJobCode: ctx.query.relatedJobCode || undefined,
          workflowName: ctx.query.workflowName || undefined,
          enabled: ctx.query.enabled,
          workflowType: ctx.query.workflowType || undefined,
          singleJobWorkflow: ctx.query.singleJobWorkflow,
          version: ctx.query.version,
        }
        const firstPage = await workflowApi.listDefinitions({
          ...baseParams,
          page: ctx.pageNo,
          pageSize: ctx.pageSize,
        })
        if (hasExplicitWorkflowCodeQuery.value) {
          truncatedScan.value = false
          return firstPage
        }
        const hasHiddenOnPage = firstPage.records.some(isHiddenInternalShell)
        if (!hasHiddenOnPage && firstPage.total <= firstPage.records.length) {
          truncatedScan.value = false
          return firstPage
        }
        // 单页已覆盖全量时直接本地剔除内部托管壳，零额外请求
        if (firstPage.total <= firstPage.records.length && ctx.pageNo === 1) {
          truncatedScan.value = false
          const visible = firstPage.records.filter((row) => !isHiddenInternalShell(row))
          return {
            records: visible,
            total: visible.length,
            page: 1,
            pageSize: ctx.pageSize,
          }
        }
        // 多页且存在未定时内部托管单作业壳时，经由 workflowApi.listDefinitions 拉齐匹配页（上限 20 页防大租户性能雪崩）；
        // 服务端分页过滤归口 BE-IA-1228-02 / BE-WF-1227-02；若存在截断则始终提示缩小筛选，不静默少计。
        const batchSize = 100
        const maxPages = Math.min(20, Math.ceil(firstPage.total / batchSize) || 1)
        const allItems: ConsoleWorkflowDefinitionResponse[] = []
        for (let p = 1; p <= maxPages; p++) {
          const batch = await workflowApi.listDefinitions({
            ...baseParams,
            page: p,
            pageSize: batchSize,
          })
          allItems.push(...batch.records)
          if (allItems.length >= batch.total || batch.records.length < batchSize) break
        }
        const visible = allItems.filter((row) => !isHiddenInternalShell(row))
        const truncated = allItems.length < firstPage.total
        truncatedScan.value = truncated
        if (truncated) {
          ElMessage.warning(t('workflowDefinitionList.searchNarrowHint'))
        }
        const start = Math.max(0, (ctx.pageNo - 1) * ctx.pageSize)
        return {
          records: visible.slice(start, start + ctx.pageSize),
          total: visible.length,
          page: ctx.pageNo,
          pageSize: ctx.pageSize,
        }
      },
      (result) => {
        rows.value = result.records
        total.value = result.total
        if (pendingOpenScheduleCode.value) {
          const targetCode = pendingOpenScheduleCode.value
          pendingOpenScheduleCode.value = ''
          const matched = result.records.find((r) => r.workflowCode === targetCode)
          if (matched) openSchedule(matched)
        }
        live.markRefreshed()
      },
    )
  }

  const truncatedScan = ref(false)
  const enabledSegmentValue = computed(() =>
    filters.enabled === true ? 'ENABLED' : filters.enabled === false ? 'DISABLED' : 'ALL',
  )
  const enabledSegmentItems = computed<StatusSegmentItem[]>(() => [
    { value: 'ALL', label: t('common.all'), tone: 'neutral' },
    { value: 'ENABLED', label: t('workflowDefinitionList.optEnabled'), tone: 'success' },
    { value: 'DISABLED', label: t('workflowDefinitionList.optDisabled'), tone: 'muted' },
  ])
  function onEnabledSegmentChange(next: string) {
    filters.enabled = next === 'ENABLED' ? true : next === 'DISABLED' ? false : undefined
    void onSearch()
  }

  function onSearch() {
    return runSearch(async () => {
      resetPage()
      await load()
    })
  }

  function reset() {
    return runReset(async () => {
      filters.workflowCode = ''
      filters.relatedJobCode = ''
      filters.workflowName = ''
      filters.enabled = undefined
      filters.workflowType = ''
      filters.singleJobWorkflow = undefined
      filters.version = undefined
      pendingOpenScheduleCode.value = ''
      if (
        route.query.workflowCode ||
        route.query.relatedJobCode ||
        route.query.jobCode ||
        route.query.openSchedule
      ) {
        const nextQuery = { ...route.query }
        delete nextQuery.workflowCode
        delete nextQuery.relatedJobCode
        delete nextQuery.jobCode
        delete nextQuery.openSchedule
        await router.replace({ query: nextQuery })
      }
      resetPage()
      await load()
    })
  }

  async function openDetail(
    row: ConsoleWorkflowDefinitionResponse,
    initialTab: 'overview' | 'runs' | 'dag' = 'overview',
  ) {
    // 用 row.tenantId 而非 tenant.tenantId,避免租户切换 race 时跨租户 404
    // (BE 防跨租户泄漏,row 来自 ta 但 store 已切 tb → 用 tb 查 ta 的 id → 404)
    detailRow.value = await workflowApi.detailById(row.id, row.tenantId ?? tenant.tenantId)
    // 切到新的定义时重置 runs 缓存,避免显示上一次的 runs
    detailRunsRows.value = []
    detailRunsLoadedForId.value = null
    detailMermaidText.value = ''
    detailMermaidError.value = ''
    detailMermaidLoadedForId.value = null
    activeDetailTab.value = initialTab
    detailVisible.value = true
    if (initialTab === 'dag') void loadDetailMermaid()
  }

  watch(activeDetailTab, (tab) => {
    if (tab === 'runs') void loadDetailRuns()
    if (tab === 'dag') void loadDetailMermaid()
  })

  async function toggleRow(row: ConsoleWorkflowDefinitionResponse) {
    try {
      const action = row.enabled
        ? t('workflowDefinitionList.actionDisable')
        : t('workflowDefinitionList.actionEnable')
      await confirmDanger({
        reversible: true,
        verb: t('workflowDefinitionList.toggleConfirmTitle'),
        target: '',
        consequence: t('workflowDefinitionList.toggleConfirmText', {
          action,
          code: row.workflowCode,
        }),
        confirmButtonText: t('common.confirm'),
        cancelButtonText: t('common.cancel'),
      })
    } catch {
      return
    }
    actingIds.value = new Set([...actingIds.value, row.id])
    try {
      await workflowApi.toggle(row.id, row.tenantId ?? tenant.tenantId, !row.enabled)
      const action = row.enabled
        ? t('workflowDefinitionList.actionDisable')
        : t('workflowDefinitionList.actionEnable')
      ElMessage.success(
        t('workflowDefinitionList.toggleSuccess', { action, code: row.workflowCode }),
      )
      await load()
    } finally {
      removeActingId(row.id)
    }
  }

  async function validateRow(row: ConsoleWorkflowDefinitionResponse) {
    actingIds.value = new Set([...actingIds.value, row.id])
    try {
      const result = await workflowApi.validate(row.id, row.tenantId ?? tenant.tenantId)
      validateResult.value = result ?? null
      validateVisible.value = true
    } finally {
      removeActingId(row.id)
    }
  }

  const live = useSseAutoReload({
    domain: 'workflow-definitions',
    reload: load,
    scope: () => tenant.tenantId,
  })

  watch(
    () => tenant.tenantId,
    () => {
      // 切换租户时清除原租户对象级筛选条件（工作流编码/名称/关联作业编码/版本），保留通用启用状态筛选
      filters.tenantId = tenant.tenantId
      filters.workflowCode = ''
      filters.workflowName = ''
      filters.relatedJobCode = ''
      filters.version = undefined
      pendingOpenScheduleCode.value = ''
      rows.value = []
      total.value = 0
      bulkSelection.clear()
      resetPage()
    },
    { flush: 'sync' },
  )

  useTenantReload(() => {
    void load()
  })
</script>

<style scoped src="./WorkflowDefinitionList.css"></style>
