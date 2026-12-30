<template>
  <PageContainer>
    <BulkActionBar
      v-if="canManageSystem"
      :count="bulk.count.value"
      :running="bulk.running.value"
      @clear="bulk.clear"
    >
      <template #default="{ running }">
        <el-button
          size="small"
          type="warning"
          plain
          :icon="RotateCcw"
          :loading="running"
          :disabled="!canWriteSystem || writesFrozen"
          @click="onBulkRetry"
        >
          {{ t('jobInstanceList.bulkRetry') }}
        </el-button>
        <el-button
          size="small"
          type="danger"
          plain
          :loading="running"
          :disabled="!canWriteSystem || writesFrozen"
          @click="onBulkCancel"
        >
          {{ t('jobInstanceList.bulkCancel') }}
        </el-button>
      </template>
    </BulkActionBar>

    <div class="workspace-card">
      <div class="workspace-card__body">
        <div class="hub-tabs-shell hub-tabs-shell--wide-actions">
          <div class="hub-tabs-shell__actions">
            <OpsListToolbar
              :status="live.status.value"
              :last-refreshed-at="live.lastRefreshedAt.value"
            />
            <span v-if="statusCounts.RUNNING" class="jr-live__running">
              <span class="jr-live__minidot" />
              {{ t('jobInstanceList.liveRunning', { n: statusCounts.RUNNING }) }}
            </span>
            <el-button link size="small" @click="livePaused = !livePaused">
              {{ livePaused ? t('jobInstanceList.liveResume') : t('jobInstanceList.livePause') }}
            </el-button>
            <SavedFiltersMenu
              class="jr-presets__menu"
              :sets="savedFilters.sets.value"
              :on-save="savedFilters.save"
              :on-apply="savedFilters.applySet"
              :on-remove="savedFilters.remove"
              :on-rename="savedFilters.rename"
              :on-export="savedFilters.exportSets"
              :on-import="savedFilters.importSets"
            />
            <ExportCenterLink
              report="job-instances"
              :start-date="dateRange?.[0]"
              :end-date="dateRange?.[1]"
            />
          </div>
          <el-tabs v-model="statusSegmentValue" class="pill-tabs pill-tabs--nav-only">
            <el-tab-pane
              v-for="item in statusSegmentItems"
              :key="item.value || 'ALL'"
              :name="item.value || 'ALL'"
            >
              <template #label>
                <span class="pill-tab-label">
                  <span>{{ item.label }}</span>
                  <span
                    v-if="item.count !== null && item.count !== undefined"
                    class="pill-tab-count"
                    >{{ item.count }}</span
                  >
                </span>
              </template>
            </el-tab-pane>
          </el-tabs>
        </div>

        <div class="workspace-card__panel">
          <ProTable
            ref="proTableRef"
            :data="rows"
            :loading="tableBlocking"
            :error="loadError"
            :on-retry="loadData"
            :total="total"
            auto-fill-height
            column-config-id="job-instances"
            :column-defs="columnDefs"
            v-model:page="pageNo"
            v-model:page-size="pageSize"
            @change="loadData"
            @selection-change="bulk.onSelectionChange"
          >
            <template #query>
              <ListPageQueryBar
                :filter-busy="filterBusy"
                :refresh-busy="loading"
                :disabled="loading"
                @search="searchInstances"
                @reset="resetQuery"
                @refresh="() => runRefresh(loadData)"
              >
                <el-form-item :label="t('jobInstanceList.bizDateLabel')">
                  <DateRangePresetPicker
                    :model-value="dateRange"
                    type="daterange"
                    default-preset="7d"
                    @update:model-value="onDateChange"
                  />
                </el-form-item>
                <el-form-item :label="t('jobInstanceList.jobCodeLabel')">
                  <el-select
                    class="query-w-160"
                    v-model="query.jobCode"
                    clearable
                    filterable
                    allow-create
                    default-first-option
                    :placeholder="t('jobInstanceList.jobCodePlaceholder')"
                    @change="onJobCodeChange"
                  >
                    <el-option
                      v-for="code in jobCodeOptions"
                      :key="code"
                      :label="code"
                      :value="code"
                    />
                  </el-select>
                </el-form-item>
                <el-form-item :label="t('jobInstanceList.traceIdLabel')">
                  <TraceIdInput
                    class="query-w-160"
                    v-model="traceDraft"
                    :go-to="false"
                    :placeholder="t('jobInstanceList.traceIdPlaceholder')"
                    @keydown.enter.prevent
                    @keyup.enter="searchInstances"
                  />
                </el-form-item>
                <el-form-item :label="t('jobInstanceList.slaBreachedLabel')">
                  <el-switch
                    size="small"
                    v-model="query.slaBreached"
                    @change="reloadFromFirstPage"
                  />
                </el-form-item>
              </ListPageQueryBar>

              <!-- 深链精确作业编码、业务日与多状态回显(OpsSummary 失败任务卡 FAILED,PARTIAL_FAILED) -->
              <ActiveFilterBar
                :items="[
                  ...(query.exactJobCode
                    ? [
                        {
                          key: 'exactJobCode',
                          label: t('jobInstanceList.exactJobCodeHint', {
                            code: query.exactJobCode,
                          }),
                          type: 'info' as const,
                        },
                      ]
                    : []),
                  ...(query.bizDate
                    ? [
                        {
                          key: 'bizDate',
                          label: t('jobInstanceList.bizDateHint', {
                            date: query.bizDate,
                          }),
                          type: 'info' as const,
                        },
                      ]
                    : []),
                  ...(query.instanceStatuses
                    ? [
                        {
                          key: 'instanceStatuses',
                          label: multiStatusLabel,
                          type: 'danger' as const,
                        },
                      ]
                    : []),
                ]"
                @remove="
                  (key) =>
                    key === 'exactJobCode'
                      ? clearExactJobCode()
                      : key === 'bizDate'
                        ? clearBizDate()
                        : onStatusChange()
                "
              />
            </template>

            <template #empty>
              <ListEmptyState
                :filtered="hasNarrowingFilters"
                :title="t('jobInstanceList.emptyTitle')"
                :description="t('jobInstanceList.emptyDescription')"
                @reset="resetQuery"
                :action-text="t('jobInstanceList.emptyGoDefinitions')"
                action-to="/jobs/definitions"
                :action-icon="List"
              />
            </template>

            <template #default="{ isColVisible }">
              <el-table-column
                v-if="canManageSystem"
                type="selection"
                :width="COL_WIDTH.SELECTION"
                :selectable="isBulkSelectable"
              />
              <!-- 列序照设计 #instances:JOB CODE 首列,状态第三,TRACE 短码,操作=文字链 -->
              <el-table-column
                v-if="isColVisible('jobCode')"
                prop="jobCode"
                :label="t('jobInstanceList.colJobCode')"
                min-width="128"
              >
                <template #default="{ row }">
                  <CopyableText
                    v-if="row.jobCode"
                    :text="String(row.jobCode)"
                    :copy-on-click="false"
                  >
                    <router-link class="cell-link" :to="`/jobs/definitions?jobCode=${row.jobCode}`">
                      {{ row.jobCode }}
                    </router-link>
                  </CopyableText>
                  <span v-else class="cell-empty">—</span>
                </template>
              </el-table-column>
              <el-table-column
                v-if="isColVisible('bizDate')"
                prop="bizDate"
                :label="t('jobInstanceList.colBizDate')"
                :width="COL_WIDTH.DATE"
              />
              <el-table-column :label="t('jobInstanceList.colStatus')" :width="COL_WIDTH.STATUS_LG">
                <template #default="{ row }">
                  <StatusTag :value="row.instanceStatus" category="instance" />
                  <el-tag
                    v-if="row.dryRun"
                    size="small"
                    type="info"
                    effect="plain"
                    class="dry-run-badge"
                  >
                    {{ t('jobInstanceList.dryRunBadge') }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column
                v-if="isColVisible('triggerType')"
                prop="triggerType"
                :label="t('jobInstanceList.colTrigger')"
                width="100"
              >
                <template #default="{ row }">
                  {{ resolveTriggerType(jobInstanceTriggerSource(row)) }}
                </template>
              </el-table-column>
              <DatetimeColumn
                v-if="isColVisible('startedAt')"
                prop="startedAt"
                :label="t('jobInstanceList.colStartedAt')"
                :width="COL_WIDTH.DATETIME"
              />
              <el-table-column
                v-if="isColVisible('duration')"
                :label="t('jobInstanceList.colDuration')"
                width="72"
              >
                <template #default="{ row }">
                  <span class="jr-mono">{{
                    formatJobInstanceDuration(row.startedAt, row.finishedAt)
                  }}</span>
                </template>
              </el-table-column>
              <el-table-column
                v-if="isColVisible('traceId')"
                prop="traceId"
                :label="t('jobInstanceList.colTrace')"
                min-width="96"
              >
                <template #default="{ row }">
                  <CopyableText
                    v-if="row.traceId"
                    :text="String(row.traceId)"
                    :copy-on-click="false"
                  >
                    <router-link
                      class="jr-trace-link"
                      :to="`/observability/trace?traceId=${row.traceId}`"
                      :title="row.traceId"
                    >
                      {{ row.traceId.slice(0, 6) }}
                    </router-link>
                  </CopyableText>
                  <span v-else class="muted">&#8212;</span>
                </template>
              </el-table-column>
              <el-table-column
                v-if="isColVisible('rerunRetry')"
                :label="t('jobInstanceList.colRerunRetry')"
                width="90"
              >
                <template #default="{ row }">
                  <el-tag v-if="row.rerunFlag" size="small" type="warning" effect="plain">
                    {{ t('jobInstanceList.tagRerun') }}
                  </el-tag>
                  <el-tag v-if="row.retryFlag" size="small" type="info" effect="plain">
                    {{ t('jobInstanceList.tagRetry') }}
                  </el-tag>
                  <span v-if="!row.rerunFlag && !row.retryFlag" class="muted">&#8212;</span>
                </template>
              </el-table-column>
              <DatetimeColumn
                v-if="isColVisible('finishedAt')"
                prop="finishedAt"
                :label="t('jobInstanceList.colFinishedAt')"
                width="164"
              />
              <DatetimeColumn
                v-if="isColVisible('slaAlertedAt')"
                prop="slaAlertedAt"
                :label="t('jobInstanceList.colSlaAlerted')"
                width="164"
              />
              <el-table-column
                v-if="isColVisible('instanceNo')"
                prop="instanceNo"
                :label="t('jobInstanceList.colInstanceNo')"
                width="216"
              >
                <template #default="{ row }">
                  <router-link class="cell-link" :to="`/monitor/job-instances/${row.id}`">
                    {{ row.instanceNo }}
                  </router-link>
                </template>
              </el-table-column>
              <el-table-column
                v-if="isColVisible('queueGroup')"
                :label="t('jobInstanceList.colQueueGroup')"
                width="208"
              >
                <template #default="{ row }">
                  <div class="job-instance-queue-group">
                    <CopyableText
                      v-if="row.queueCode"
                      class="job-instance-queue-group__queue"
                      :text="String(row.queueCode)"
                      expandable
                    />
                    <span
                      v-if="row.queueCode && row.workerGroup"
                      class="job-instance-queue-group__sep"
                      aria-hidden="true"
                      >·</span
                    >
                    <CopyableText
                      v-if="row.workerGroup"
                      class="job-instance-queue-group__group"
                      :text="String(row.workerGroup)"
                      expandable
                    />
                    <span v-if="!row.queueCode && !row.workerGroup" class="muted">&#8212;</span>
                  </div>
                </template>
              </el-table-column>
              <el-table-column :label="t('jobInstanceList.colActions')" width="104" fixed="right">
                <template #default="{ row }">
                  <div class="table-actions">
                    <el-button
                      size="small"
                      plain
                      type="primary"
                      :icon="Eye"
                      @click.stop="router.push(`/monitor/job-instances/${row.id}`)"
                    >
                      {{ t('jobInstanceList.actionDetail') }}
                    </el-button>
                  </div>
                </template>
              </el-table-column>
            </template>
          </ProTable>
        </div>
      </div>
    </div>

    <JobInstanceBulkResultDialog
      v-model="bulkResultVisible"
      :ok-count="bulkResultOk"
      :failure-count="bulkResultFailureCount"
      :rows="bulkResultRows"
    />
  </PageContainer>
</template>

<script setup lang="ts">
  import { COL_WIDTH } from '@/constants/tableColumns'
  import { ROUTE_PATHS } from '@/constants/routes'
  import { jobInstanceTriggerSource } from '@/utils/jobInstanceTrigger'
  import { ref, reactive, computed, onMounted, onActivated, watch } from 'vue'
  import { useRouter, useRoute } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { usePermission } from '@/composables/usePermission'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import JobInstanceBulkResultDialog, {
    type JobInstanceBulkResultRow,
  } from './components/JobInstanceBulkResultDialog.vue'

  const { t, te } = useI18n({ useScope: 'global' })
  const { writesFrozen, ensureWriteAvailable } = useWriteAvailability()
  const { canManageSystem, canWriteSystem } = usePermission()

  function resolveTriggerType(value?: string | null): string {
    if (!value) return '—'
    const key = `enum.triggerType.${value}`
    return te(key) ? t(key) : value
  }

  // 列设置:状态/操作列不在表里(始终显示);工程字段(实例号/队列/Trace/SLA 时间)默认隐藏
  // 列口径照设计 #instances:JOB CODE 首/业务日期/状态/触发/开始时间/耗时/TRACE/操作;
  // 重跑重试/完成时间/SLA/实例号/队列 收进列设置(默认隐藏,功能不丢)。
  const columnDefs = computed(() => [
    { key: 'jobCode', label: t('jobInstanceList.colJobCode') },
    { key: 'bizDate', label: t('jobInstanceList.colBizDate') },
    { key: 'triggerType', label: t('jobInstanceList.colTrigger'), hideBelow: 'compact' as const },
    { key: 'startedAt', label: t('jobInstanceList.colStartedAt') },
    { key: 'duration', label: t('jobInstanceList.colDuration') },
    {
      key: 'traceId',
      label: t('jobInstanceList.colTrace'),
      defaultHidden: true,
      showAbove: 'xl' as const,
    },
    { key: 'rerunRetry', label: t('jobInstanceList.colRerunRetry'), defaultHidden: true },
    { key: 'finishedAt', label: t('jobInstanceList.colFinishedAt'), defaultHidden: true },
    { key: 'slaAlertedAt', label: t('jobInstanceList.colSlaAlerted'), defaultHidden: true },
    {
      key: 'instanceNo',
      label: t('jobInstanceList.colInstanceNo'),
      defaultHidden: true,
      showAbove: 'xxl' as const,
    },
    {
      key: 'queueGroup',
      label: t('jobInstanceList.colQueueGroup'),
      defaultHidden: true,
      showAbove: 'xl' as const,
    },
  ])
  import { instanceApi } from '@/api/instance'
  import { jobApi } from '@/api/job'
  import { useSseAutoReload } from '@/composables/useSseAutoReload'
  import { STORAGE_KEYS } from '@/constants/storageKeys'
  import { useLocalBooleanPreference } from '@/composables/useLocalPreference'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useRouteOwnership } from '@/composables/useRouteOwnership'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import PageContainer from '@/components/common/PageContainer.vue'
  import ExportCenterLink from '@/components/common/ExportCenterLink.vue'
  import TraceIdInput from '@/components/common/TraceIdInput.vue'
  import ListEmptyState from '@/components/common/ListEmptyState.vue'
  import { Eye, List, RotateCcw } from '@lucide/vue'
  import SavedFiltersMenu from '@/components/table/SavedFiltersMenu.vue'
  import { useSavedFilters } from '@/composables/useSavedFilters'
  import { userErrorMessage } from '@/utils/userErrorMessage'
  import { useAuthStore } from '@/stores/auth'
  import ProTable from '@/components/table/ProTable.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import ActiveFilterBar from '@/components/common/ActiveFilterBar.vue'
  import DateRangePresetPicker from '@/components/common/DateRangePresetPicker.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import type { StatusSegmentItem } from '@/components/table/StatusSegment.vue'
  import OpsListToolbar from '@/components/table/OpsListToolbar.vue'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import { fmtDuration, recentBusinessDateRange } from '@/utils/datetime'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { usePagedList } from '@/composables/usePagedList'
  import type { ConsoleJobInstanceResponse } from '@/types/console-api'
  import BulkActionBar from '@/components/table/BulkActionBar.vue'
  import { useBulkSelection } from '@/composables/useBulkSelection'
  import { canSelectJobInstanceForBulk, TERMINAL_INSTANCE_STATUSES } from './jobInstanceBulk'

  const router = useRouter()
  const route = useRoute()
  const { isOwnedRouteActive, isOwnedActive } = useRouteOwnership(route, ROUTE_PATHS.jobInstances)
  const tenant = useTenantStore()
  const countScope = useTenantRequestScope()
  const codeScope = useTenantRequestScope()
  const bulkScope = useTenantRequestScope()
  interface JobInstanceQuery {
    jobCode: string
    exactJobCode: string
    instanceStatus: string
    instanceStatuses: string
    bizDate: string
    startDate: string
    endDate: string
    traceId: string
    slaBreached: boolean
  }
  const {
    loading,
    error: loadError,
    rows,
    total,
    pageNo,
    pageSize,
    setQuery,
    resetPage,
    load: loadPaged,
  } = usePagedList<ConsoleJobInstanceResponse, JobInstanceQuery>({
    initialQuery: {
      jobCode: '',
      exactJobCode: '',
      instanceStatus: '',
      instanceStatuses: '',
      bizDate: '',
      startDate: '',
      endDate: '',
      traceId: '',
      slaBreached: false,
    },
  })
  const { filterBusy, tableBlocking, runSearch, runReset, runRefresh } =
    useListFilterFeedback(loading)
  const jobCodeOptions = ref<string[]>([])

  // ── 批量操作:多选 + 批量重试(FAILED)/ 批量取消(非终态)──────────────
  const proTableRef = ref<{ clearSelection?: () => void } | null>(null)
  const bulk = useBulkSelection<ConsoleJobInstanceResponse>()
  const bulkResultVisible = ref(false)
  const bulkResultOk = ref(0)
  const bulkResultRows = ref<JobInstanceBulkResultRow[]>([])
  const bulkResultFailureCount = computed(() => {
    const failedRows = bulkResultRows.value.filter((row) => !row.succeeded)
    return failedRows.length
  })
  onMounted(() => bulk.bindTable(proTableRef.value))
  const isBulkSelectable = canSelectJobInstanceForBulk

  async function runInstanceBulk(
    items: ConsoleJobInstanceResponse[],
    action: (item: ConsoleJobInstanceResponse) => Promise<unknown>,
    actionLabel: string,
    isCurrent: () => boolean,
  ) {
    const result = await bulk.runBulk(items, action, { actionLabel, clearOnDone: false, isCurrent })
    if (!isCurrent()) return result
    const failedEntries: Array<[ConsoleJobInstanceResponse, unknown]> = result.failed.map(
      ({ item, error }) => [item, error],
    )
    const failedItems = new Map(failedEntries)
    bulkResultOk.value = result.ok
    bulkResultRows.value = items.map((item) => {
      const error = failedItems.get(item)
      return {
        instanceNo: item.instanceNo,
        jobCode: item.jobCode,
        bizDate: item.bizDate,
        succeeded: error === undefined,
        message: error === undefined ? t('jobInstanceList.bulkResultNoError') : errorMessage(error),
      }
    })
    bulkResultVisible.value = items.length > 0
    if (result.fail === 0) bulk.clear()
    return result
  }

  function errorMessage(error: unknown): string {
    const message = userErrorMessage(error)
    return message.slice(0, 400)
  }

  async function onBulkRetry() {
    if (!canWriteSystem.value || !ensureWriteAvailable()) return
    if (bulk.running.value) return
    const scope = bulkScope.begin()
    const sourceTenantId = scope.tenantId
    const operator = auth.userInfo?.username
    const isCurrent = () =>
      bulkScope.isCurrent(scope) && canWriteSystem.value && auth.userInfo?.username === operator
    if (!isCurrent()) return
    const eligible = bulk.selected.value.filter((r) => r.instanceStatus === 'FAILED')
    if (!eligible.length) {
      ElMessage.warning(t('jobInstanceList.bulkRetryNone'))
      return
    }
    const label = t('jobInstanceList.bulkRetry')
    const confirmed = await ElMessageBox.confirm(
      t('bulk.confirmBody', { label, n: eligible.length }),
      label,
      { type: 'warning', confirmButtonText: t('common.ok'), cancelButtonText: t('common.cancel') },
    ).catch(() => false)
    if (confirmed === false) return
    if (!isCurrent()) return
    await runInstanceBulk(
      eligible,
      (r) => {
        if (!isCurrent()) {
          const message = t('common.cancel')
          return Promise.reject(new Error(message))
        }
        return instanceApi.retry(r.instanceNo, sourceTenantId, r.jobCode, r.bizDate)
      },
      label,
      isCurrent,
    )
    if (isCurrent()) void loadData(true)
  }

  async function onBulkCancel() {
    if (!canWriteSystem.value || !ensureWriteAvailable()) return
    if (bulk.running.value) return
    const scope = bulkScope.begin()
    const sourceTenantId = scope.tenantId
    const operator = auth.userInfo?.username
    const isCurrent = () =>
      bulkScope.isCurrent(scope) && canWriteSystem.value && auth.userInfo?.username === operator
    if (!isCurrent()) return
    const eligible = bulk.selected.value.filter(
      (r) => !TERMINAL_INSTANCE_STATUSES.includes(r.instanceStatus),
    )
    if (!eligible.length) {
      ElMessage.warning(t('jobInstanceList.bulkCancelNone'))
      return
    }
    const label = t('jobInstanceList.bulkCancel')
    try {
      await confirmDanger({
        verb: label,
        target: t('bulk.selectedCount', { n: eligible.length }),
        confirmButtonText: t('common.ok'),
        cancelButtonText: t('common.cancel'),
      })
    } catch {
      return
    }
    if (!isCurrent()) return
    await runInstanceBulk(
      eligible,
      (r) => {
        if (!isCurrent()) {
          const message = t('common.cancel')
          return Promise.reject(new Error(message))
        }
        return instanceApi.cancel(r.id, sourceTenantId)
      },
      label,
      isCurrent,
    )
    if (isCurrent()) void loadData(true)
  }

  // 默认按作业开始时间查看近七天，业务日期在运行行中单独展示。
  const defaultRange = ref(recentBusinessDateRange())
  const traceDraft = ref(String(route.query.traceId ?? ''))

  const query = reactive({
    tenantId: tenant.tenantId,
    jobCode: '',
    exactJobCode: '',
    instanceStatus: '',
    /** CSV 多状态(优先于 instanceStatus 单值);OpsSummary 失败任务卡片用 */
    instanceStatuses: '',
    /** 精确业务日期（与按开始时间筛选的 startDate/endDate 独立） */
    bizDate: '',
    startDate: defaultRange.value[0],
    endDate: defaultRange.value[1],
    traceId: traceDraft.value,
    /** SLA 违约过滤(服务端 deadline_at<now AND active);OpsSummary「SLA 违规」卡片用 */
    slaBreached: false,
  })
  const dateRange = computed<[string, string] | null>(() =>
    query.startDate && query.endDate ? [query.startDate, query.endDate] : null,
  )

  const auth = useAuthStore()
  const savedFilters = useSavedFilters({
    pageKey: 'job-instances',
    userId: () => auth.userInfo?.userId,
    tenantId: () => tenant.tenantId,
    getCurrent: () => ({
      jobCode: query.jobCode,
      exactJobCode: query.exactJobCode,
      instanceStatus: query.instanceStatus,
      instanceStatuses: query.instanceStatuses,
      bizDate: query.bizDate,
      startDate: query.startDate,
      endDate: query.endDate,
      traceId: query.traceId,
      slaBreached: query.slaBreached,
    }),
    apply: (f) => {
      query.jobCode = String(f.jobCode ?? '')
      query.exactJobCode = f.exactJobCode === query.jobCode ? query.jobCode : ''
      query.instanceStatus = String(f.instanceStatus ?? '')
      query.instanceStatuses = String(f.instanceStatuses ?? '')
      query.bizDate = String(f.bizDate ?? '')
      query.startDate = String(f.startDate ?? '')
      query.endDate = String(f.endDate ?? '')
      query.traceId = String(f.traceId ?? '')
      traceDraft.value = query.traceId
      query.slaBreached = !!f.slaBreached
      void reloadFromFirstPage()
    },
  })

  const { data: metaEnums } = useConsoleMetaEnumsQuery()

  const statusOptions = computed(() => pickMetaEnumGroup(metaEnums.value, 'instanceStatus'))

  // ── 设计 #instances 母版:状态 tab + 真实计数 ────────────────────────────
  // 计数 = 同筛选(除状态外)下各状态 total(pageSize=1 轻查询);仅筛选签名变化时刷,
  // 不随 10s 实时轮询放大 QPS。
  const TAB_DEFS = [
    { key: '', tone: 'neutral', labelKey: 'jobInstanceList.tabAll' },
    { key: 'RUNNING', tone: 'info', labelKey: 'jobInstanceList.tabRunning' },
    { key: 'SUCCESS', tone: 'success', labelKey: 'jobInstanceList.tabSuccess' },
    { key: 'FAILED', tone: 'danger', labelKey: 'jobInstanceList.tabFailed' },
    {
      key: 'CANCELLED',
      tone: 'muted',
      labelKey: 'jobInstanceList.tabCancelled',
    },
  ] as const

  const statusCounts = reactive<Record<string, number | null>>({
    '': null,
    RUNNING: null,
    SUCCESS: null,
    FAILED: null,
    CANCELLED: null,
  })

  let lastCountSig = ''
  async function loadStatusCounts(force = false) {
    const sig = JSON.stringify([
      tenant.tenantId,
      query.jobCode,
      query.exactJobCode,
      query.bizDate,
      query.startDate,
      query.endDate,
      query.traceId,
      query.slaBreached,
    ])
    if (sig === lastCountSig && !force) return // 操作后与实时刷新强制重算，避免计数停在旧值
    lastCountSig = sig
    const scope = countScope.begin()
    const filters = { ...query, tenantId: scope.tenantId }
    let failed = false
    await Promise.all(
      TAB_DEFS.map(async (tab) => {
        try {
          const pr = await instanceApi.list({
            tenantId: filters.tenantId,
            jobCode: filters.exactJobCode ? undefined : filters.jobCode,
            exactJobCode: filters.exactJobCode,
            instanceStatus: tab.key,
            bizDate: filters.bizDate || undefined,
            startDate: filters.startDate,
            endDate: filters.endDate,
            traceId: filters.traceId,
            slaBreached: filters.slaBreached,
            page: 1,
            pageSize: 1,
          })
          if (countScope.isCurrent(scope)) statusCounts[tab.key] = pr.total ?? 0
        } catch {
          if (countScope.isCurrent(scope)) {
            statusCounts[tab.key] = null
            failed = true
          }
        }
      }),
    )
    if (failed && countScope.isCurrent(scope)) lastCountSig = ''
  }

  const narrowingKeys = [
    'instanceStatus',
    'instanceStatuses',
    'jobCode',
    'bizDate',
    'traceId',
  ] as const
  const hasCustomDateRange = computed(
    () =>
      Boolean(query.startDate || query.endDate) &&
      (query.startDate !== defaultRange.value[0] || query.endDate !== defaultRange.value[1]),
  )
  const hasNarrowingFilters = computed(
    () => narrowingKeys.some((k) => query[k]) || query.slaBreached || hasCustomDateRange.value,
  )

  const statusTabs = computed(() =>
    TAB_DEFS.map((tab) => ({
      key: tab.key,
      tone: tab.tone,
      label: t(tab.labelKey),
      count: statusCounts[tab.key],
      active: tab.key
        ? query.instanceStatus === tab.key ||
          (tab.key === 'FAILED' && query.instanceStatuses.includes('FAILED'))
        : !query.instanceStatus && !query.instanceStatuses,
    })),
  )

  // el-tabs 的 name 传空串会被 Element Plus 视为未命名而回落下标，统一用 'ALL' 映射空状态
  const statusSegmentValue = computed({
    get: () =>
      query.instanceStatuses.includes('FAILED') ? 'FAILED' : query.instanceStatus || 'ALL',
    set: (value: string) => pickStatusTab(value === 'ALL' ? '' : value),
  })

  const statusSegmentItems = computed<StatusSegmentItem[]>(() =>
    statusTabs.value.map((tab) => ({
      value: tab.key,
      label: tab.label,
      count: tab.count,
      tone: tab.tone,
    })),
  )

  function pickStatusTab(key: string) {
    query.instanceStatuses = ''
    query.instanceStatus = key
    void reloadFromFirstPage()
  }

  async function loadJobCodes() {
    const scope = codeScope.begin()
    // 仅用于下拉"常用 jobCode"提示，取前 500 条即可；超过 500 的租户让用户手输或搜索
    // （旧实现走 fetchAllPageItems，大租户会拉回万级数据，浪费带宽）
    try {
      const paged = await jobApi.listDefinitionsPaged({
        tenantId: scope.tenantId,
        pageNo: 1,
        pageSize: 500,
      })
      if (!codeScope.isCurrent(scope)) return
      const jobCodes = paged.records.map((definition) => definition.jobCode)
      const nonEmptyJobCodes = jobCodes.filter(Boolean)
      const uniqueJobCodes = new Set(nonEmptyJobCodes)
      jobCodeOptions.value = [...uniqueJobCodes].sort((left, right) => left.localeCompare(right))
    } catch {
      if (codeScope.isCurrent(scope)) jobCodeOptions.value = []
    }
  }

  function onDateChange(val: [string, string] | null) {
    query.startDate = val?.[0] ?? ''
    query.endDate = val?.[1] ?? ''
    void reloadFromFirstPage()
  }

  function resetQuery() {
    return runReset(async () => {
      defaultRange.value = recentBusinessDateRange()
      query.tenantId = tenant.tenantId
      query.jobCode = ''
      query.exactJobCode = ''
      query.instanceStatus = ''
      query.instanceStatuses = ''
      query.bizDate = ''
      query.startDate = defaultRange.value[0]
      query.endDate = defaultRange.value[1]
      query.traceId = ''
      traceDraft.value = ''
      query.slaBreached = false
      await reloadFromFirstPage()
    })
  }

  function searchInstances() {
    return runSearch(async () => {
      query.traceId = traceDraft.value.trim()
      // traceId 是全局唯一键,搜它时清掉默认的今日日期锚定——否则别的业务日的 trace 会被
      // 日期范围挡掉(从详情页拷 traceId 来搜却"搜不到")。
      if (query.traceId) {
        query.startDate = ''
        query.endDate = ''
      }
      await reloadFromFirstPage()
    })
  }

  function reloadFromFirstPage() {
    resetPage()
    syncFiltersToUrl()
    return loadData()
  }

  function onJobCodeChange() {
    return runSearch(reloadFromFirstPage)
  }

  function clearExactJobCode() {
    query.exactJobCode = ''
    void onJobCodeChange()
  }

  function clearBizDate() {
    query.bizDate = ''
    void reloadFromFirstPage()
  }

  async function loadData(refreshCounts = false): Promise<boolean> {
    setQuery({
      jobCode: query.jobCode,
      exactJobCode: query.exactJobCode,
      instanceStatus: query.instanceStatus,
      instanceStatuses: query.instanceStatuses,
      bizDate: query.bizDate,
      startDate: query.startDate,
      endDate: query.endDate,
      traceId: query.traceId,
      slaBreached: query.slaBreached,
    })
    return loadPaged(
      (ctx) =>
        instanceApi.list({
          tenantId: ctx.tenantId,
          jobCode: ctx.query.exactJobCode ? '' : ctx.query.jobCode,
          exactJobCode: ctx.query.exactJobCode,
          instanceStatus: ctx.query.instanceStatus,
          instanceStatuses: ctx.query.instanceStatuses,
          bizDate: ctx.query.bizDate || undefined,
          startDate: ctx.query.startDate,
          endDate: ctx.query.endDate,
          traceId: ctx.query.traceId,
          slaBreached: ctx.query.slaBreached,
          page: ctx.pageNo,
          pageSize: ctx.pageSize,
        }),
      (result) => {
        rows.value = result.records
        total.value = result.total
        void loadStatusCounts(refreshCounts)
        live.markRefreshed()
      },
    )
  }

  function syncFiltersToUrl() {
    if (route.path && route.path !== ROUTE_PATHS.jobInstances) return
    const params: Record<string, string> = {}
    if (query.exactJobCode) params.exactJobCode = query.exactJobCode
    else if (query.jobCode) params.jobCode = query.jobCode
    if (query.instanceStatus) params.status = query.instanceStatus
    // deeplink 的多状态过滤也写回 URL(刷新/分享不丢失),与单值 status 互斥
    if (query.instanceStatuses) params.statuses = query.instanceStatuses
    if (query.bizDate) params.bizDate = query.bizDate
    if (query.startDate) params.startDate = query.startDate
    if (query.endDate) params.endDate = query.endDate
    if (!query.startDate && !query.endDate) params.range = 'all'
    if (query.traceId) params.traceId = query.traceId
    if (query.slaBreached) params.slaBreached = '1'
    if (typeof route.query.fromTrace === 'string' && route.query.fromTrace.trim()) {
      params.fromTrace = route.query.fromTrace.trim()
    }
    void router.replace({ query: params })
  }

  function syncQueryFromRoute() {
    if (!isOwnedRouteActive() || tenant.tenantSwitching || tenant.tenantSwitchError) return
    const nextExactJobCode =
      typeof route.query.exactJobCode === 'string' ? route.query.exactJobCode.trim() : ''
    const nextJobCode = typeof route.query.jobCode === 'string' ? route.query.jobCode.trim() : ''
    const nextTrace = typeof route.query.traceId === 'string' ? route.query.traceId.trim() : ''
    const nextBizDate = typeof route.query.bizDate === 'string' ? route.query.bizDate.trim() : ''
    const nextStatuses = typeof route.query.statuses === 'string' ? route.query.statuses.trim() : ''
    const nextStatus = typeof route.query.status === 'string' ? route.query.status.trim() : ''
    const nextRange = typeof route.query.range === 'string' ? route.query.range.trim() : ''

    let changed = false
    if (nextExactJobCode && nextExactJobCode !== query.exactJobCode) {
      query.exactJobCode = nextExactJobCode
      query.jobCode = nextExactJobCode
      changed = true
    } else if (
      !nextExactJobCode &&
      nextJobCode &&
      (nextJobCode !== query.jobCode || Boolean(query.exactJobCode))
    ) {
      query.exactJobCode = ''
      query.jobCode = nextJobCode
      changed = true
    }
    if (nextTrace && nextTrace !== query.traceId) {
      traceDraft.value = nextTrace
      query.traceId = nextTrace
      query.startDate = ''
      query.endDate = ''
      changed = true
    }
    if (nextBizDate && nextBizDate !== query.bizDate) {
      query.bizDate = nextBizDate
      query.startDate = ''
      query.endDate = ''
      changed = true
    }
    if (nextStatuses && nextStatuses !== query.instanceStatuses) {
      query.instanceStatuses = nextStatuses
      query.instanceStatus = ''
      changed = true
    } else if (nextStatus && nextStatus !== query.instanceStatus) {
      query.instanceStatus = nextStatus
      query.instanceStatuses = ''
      changed = true
    }
    if (nextRange === 'all' && (query.startDate || query.endDate)) {
      query.startDate = ''
      query.endDate = ''
      changed = true
    }
    if (!changed) return
    resetPage()
    void loadData()
  }
  onActivated(syncQueryFromRoute)
  watch(
    [
      isOwnedActive,
      () => route.query.exactJobCode,
      () => route.query.jobCode,
      () => route.query.traceId,
      () => route.query.bizDate,
      () => route.query.status,
      () => route.query.statuses,
      () => route.query.range,
    ],
    syncQueryFromRoute,
  )

  function onStatusChange() {
    // 用户手动选单值状态时,清掉 deeplink(失败任务卡片)带来的 instanceStatuses CSV——
    // CSV 优先级高于单值,不清会出现"选成功却仍列失败"(搜索条件不生效)。
    query.instanceStatuses = ''
    void reloadFromFirstPage()
  }

  // 多状态深链回显:把 CSV 各码映射到枚举 label(映射不到则原样显示码)
  const multiStatusLabel = computed(() => {
    const statusCodes = query.instanceStatuses.split(',')
    const statusLabels = statusCodes.map(
      (code) => statusOptions.value.find((option) => option.value === code)?.label ?? code,
    )
    return statusLabels.join(' / ')
  })

  function viewDetail(row: ConsoleJobInstanceResponse) {
    router.push(`/monitor/job-instances/${row.id}`)
  }

  function viewPartitions(row: ConsoleJobInstanceResponse) {
    router.push({ path: `/monitor/job-instances/${row.id}`, query: { tab: 'partitions' } })
  }

  function toEpochMs(v: unknown): number | null {
    if (v == null) return null
    if (typeof v === 'number' && Number.isFinite(v)) return v
    if (typeof v !== 'string') return null
    const s = v.trim()
    if (!s) return null
    const t = Date.parse(s)
    return Number.isFinite(t) ? t : null
  }

  function calcDurationMs(startedAt: unknown, finishedAt: unknown): number | null {
    const start = toEpochMs(startedAt)
    if (start == null) return null
    const parsedFinishedAt = toEpochMs(finishedAt)
    const end = parsedFinishedAt ?? Date.now()
    const d = end - start
    return d >= 0 ? d : null
  }

  function formatJobInstanceDuration(startedAt: unknown, finishedAt: unknown): string {
    const durationMs = calcDurationMs(startedAt, finishedAt)
    return formatDurationMs(durationMs)
  }

  function formatDurationMs(ms: number | null): string {
    if (ms == null) return '-'
    return fmtDuration(ms)
  }

  // 设计实时条右侧「暂停」:暂停期间自动刷新直接跳过(手动搜索/刷新不受影响)，并持久化个人偏好
  const autoRefresh = useLocalBooleanPreference(STORAGE_KEYS.jobInstanceAutoRefresh, true)
  const livePaused = computed({
    get: () => !autoRefresh.value,
    set: (paused: boolean) => {
      autoRefresh.value = !paused
    },
  })
  const live = useSseAutoReload({
    domain: 'job-instances',
    enabled: autoRefresh,
    reload: async () => {
      if (livePaused.value) return
      await loadData(true)
    },
    scope: () => tenant.tenantId,
  })

  {
    const q = route.query
    if (q.status) query.instanceStatus = String(q.status)
    // statuses CSV(优先于 status 单值,例如 OpsSummary "失败任务"卡片传 "FAILED,PARTIAL_FAILED")
    if (q.statuses) query.instanceStatuses = String(q.statuses)
    if (q.exactJobCode) {
      query.jobCode = String(q.exactJobCode)
      query.exactJobCode = query.jobCode
    } else if (q.jobCode) query.jobCode = String(q.jobCode)
    if (q.bizDate) query.bizDate = String(q.bizDate).trim()
    const hasExplicitStartEnd = Boolean(q.startDate || q.endDate)
    if (q.startDate) query.startDate = String(q.startDate)
    if (q.endDate) query.endDate = String(q.endDate)
    // SLA 违约深链(OpsSummary「SLA 违规」卡片传 slaBreached=1)
    if (q.slaBreached === '1') query.slaBreached = true
    // range=all 或带精确 bizDate / traceId 直达时清掉默认近七天开始时间窗口，避免漏掉历史业务日或跨日补跑
    if (q.range === 'all' || (!hasExplicitStartEnd && (query.bizDate || query.traceId))) {
      query.startDate = ''
      query.endDate = ''
    }
  }

  watch(
    () => query.jobCode,
    (jobCode) => {
      if (query.exactJobCode && jobCode !== query.exactJobCode) query.exactJobCode = ''
    },
    { flush: 'sync' },
  )

  watch(
    () => tenant.tenantId,
    () => {
      // 切换租户时清除原租户的对象级过滤条件（作业编码/链路 ID），保留通用任务筛选（状态/业务日/时间范围）
      query.jobCode = ''
      query.exactJobCode = ''
      query.traceId = ''
      traceDraft.value = ''
      query.tenantId = tenant.tenantId
      resetPage()
      rows.value = []
      total.value = 0
      jobCodeOptions.value = []
      loading.value = false
      loadError.value = null
      lastCountSig = ''
      for (const key of Object.keys(statusCounts)) statusCounts[key] = null
      bulk.clear()
      bulkResultVisible.value = false
      bulkResultRows.value = []
      bulkResultOk.value = 0
    },
    { flush: 'sync' },
  )

  useTenantReload(async () => {
    query.tenantId = tenant.tenantId
    resetPage()
    await Promise.all([loadJobCodes(), loadData()])
  })
</script>

<style scoped src="./JobInstanceList.css" />
