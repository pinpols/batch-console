<template>
  <component :is="embedded ? 'div' : PageContainer" :class="{ 'embedded-tab-pane': embedded }">
    <PageHeader v-if="!embedded" />

    <div :class="{ 'workspace-card': !embedded, 'policy-body': embedded }">
      <div :class="{ 'workspace-card__body': !embedded, 'policy-body__inner': embedded }">
        <ListPageQueryBar
          :cols="3"
          :filter-busy="loading"
          :refresh-busy="loading"
          :disabled="loading"
          @search="search"
          @reset="resetFilters"
          @refresh="load"
        >
          <el-form-item :label="t('jobMonitoringPolicy.jobCode')">
            <el-input
              v-model="filters.jobCode"
              class="query-w-260"
              clearable
              :placeholder="t('jobMonitoringPolicy.jobCodePlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('jobMonitoringPolicy.jobStatus')">
            <el-select
              v-model="filters.enabled"
              clearable
              :value-on-clear="undefined"
              :placeholder="t('common.all')"
            >
              <el-option :label="t('jobMonitoringPolicy.enabledOnly')" :value="true" />
              <el-option :label="t('jobMonitoringPolicy.disabledOnly')" :value="false" />
            </el-select>
          </el-form-item>
          <el-form-item :label="t('jobMonitoringPolicy.monitoringCategory')">
            <el-select
              v-model="filters.monitoringCategory"
              clearable
              :placeholder="t('jobMonitoringPolicy.allMonitoringCategories')"
            >
              <el-option
                v-for="category in monitoringCategories"
                :key="category.value"
                :label="category.label"
                :value="category.value"
              />
            </el-select>
          </el-form-item>
        </ListPageQueryBar>

        <div class="policy-table-wrap">
          <EmptyState
            v-if="loadError && rows.length === 0"
            variant="error"
            :description="loadError"
          >
            <template #action>
              <el-button type="primary" :icon="Refresh" :loading="loading" @click="load">
                {{ t('common.refresh') }}
              </el-button>
            </template>
          </EmptyState>
          <el-table
            v-else
            v-loading="loading"
            :data="rows"
            row-key="id"
            stripe
            border
            size="small"
            class="console-table"
          >
            <template #empty>
              <ListEmptyState
                v-if="
                  filters.jobCode.trim() || filters.monitoringCategory || filters.enabled !== true
                "
                filtered
                @reset="resetFilters"
              />
              <EmptyState
                v-else
                variant="empty"
                :description="t('common.noData')"
                :image-size="80"
              />
            </template>
            <el-table-column :label="t('jobMonitoringPolicy.jobName')" min-width="206">
              <template #default="{ row }">
                <div class="job-cell" :title="`${row.jobName} (${row.jobCode})`">
                  <span class="job-cell__name">{{ row.jobName }}</span>
                  <code class="job-cell__code">{{ row.jobCode }}</code>
                </div>
              </template>
            </el-table-column>
            <el-table-column
              v-if="!isCompact"
              :label="t('jobMonitoringPolicy.scheduleType')"
              width="86"
              align="center"
            >
              <template #default="{ row }">
                <el-tag
                  size="small"
                  :type="hasStartDeadline(row as ConsoleJobDefinitionResponse) ? 'success' : 'info'"
                  effect="plain"
                >
                  {{ scheduleTypeLabel(row.scheduleType) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column
              :label="t('jobMonitoringPolicy.monitoringCategory')"
              width="108"
              align="center"
            >
              <template #default="{ row }">
                <el-tag
                  size="small"
                  :type="categoryTagType(row as ConsoleJobDefinitionResponse)"
                  effect="plain"
                >
                  {{ monitoringCategoryLabel(row as ConsoleJobDefinitionResponse) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column :label="t('jobMonitoringPolicy.softRuntime')" width="118">
              <template #default="{ row }">
                <PolicyValue
                  :seconds="row.softRuntimeSeconds"
                  :severity="row.softRuntimeSeverity"
                />
              </template>
            </el-table-column>
            <el-table-column :label="t('jobMonitoringPolicy.scheduledDeadlines')" min-width="290">
              <template #default="{ row }">
                <ScheduledPolicySummary :job="row as ConsoleJobDefinitionResponse" />
              </template>
            </el-table-column>
            <el-table-column :label="t('jobMonitoringPolicy.jobStatus')" width="84" align="center">
              <template #default="{ row }">
                <el-tag size="small" :type="row.enabled ? 'success' : 'info'" effect="plain">
                  {{
                    row.enabled
                      ? t('jobMonitoringPolicy.enabled')
                      : t('jobMonitoringPolicy.disabled')
                  }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column
              :label="t('common.actions')"
              width="100"
              align="center"
              :fixed="isMobile ? false : 'right'"
            >
              <template #default="{ row }">
                <el-tooltip :content="t('common.edit')" placement="top" :trigger-keys="[]">
                  <el-button
                    size="small"
                    :icon="Edit"
                    :aria-label="t('jobMonitoringPolicy.editTitle', { jobCode: row.jobCode })"
                    plain
                    type="primary"
                    :disabled="!canMutateConfig || writesFrozen"
                    @click="openEdit(row as ConsoleJobDefinitionResponse)"
                  />
                </el-tooltip>
              </template>
            </el-table-column>
          </el-table>
        </div>

        <TablePagerBar
          v-model:page="pageNo"
          v-model:page-size="pageSize"
          class="policy-pagination"
          :total="total"
          @update:page="load"
          @update:page-size="changePageSize"
        />
      </div>
    </div>

    <FormDrawer
      v-model:visible="drawerOpen"
      class="monitoring-policy-drawer"
      :title="t('jobMonitoringPolicy.editTitle', { jobCode: editingJob?.jobCode ?? '' })"
      destroy-on-close
      :saving="saving"
      :submit-disabled="!canMutateConfig || writesFrozen"
      @submit="save"
    >
      <el-form
        id="job-monitoring-policy-form"
        :model="form"
        label-position="top"
        @submit.prevent="save"
      >
        <div class="job-identity">
          <span>{{ editingJob?.jobName }}</span>
          <code>{{ editingJob?.jobCode }}</code>
          <el-tag effect="plain">{{ scheduleTypeLabel(editingJob?.scheduleType) }}</el-tag>
          <span v-if="isScheduled(editingJob?.scheduleType)">
            {{ editingJob?.timezone || 'UTC' }}
          </span>
        </div>
        <JobMonitoringFields
          :schedule-type="editingJob?.scheduleType ?? 'MANUAL'"
          :depends-on-job-code="editingJob?.dependsOnJobCode"
          :timezone="editingJob?.timezone"
          v-model:soft-runtime-seconds="form.softRuntimeSeconds"
          v-model:soft-runtime-severity="form.softRuntimeSeverity"
          v-model:start-grace-seconds="form.startGraceSeconds"
          v-model:start-grace-severity="form.startGraceSeverity"
          v-model:completion-deadline-local-time="form.completionDeadlineLocalTime"
          v-model:completion-deadline-day-offset="form.completionDeadlineDayOffset"
          v-model:dependency-completion-window-seconds="form.dependencyCompletionWindowSeconds"
          v-model:completion-deadline-severity="form.completionDeadlineSeverity"
        />
      </el-form>
    </FormDrawer>
  </component>
</template>

<script setup lang="ts">
  defineProps<{ embedded?: boolean }>()
  import { useRoute } from 'vue-router'
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import { computed, onActivated, reactive, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { Pencil as Edit, RefreshCw as Refresh } from '@lucide/vue'
  import { jobApi } from '@/api/job'
  import { isVersionConflictError } from '@/utils/versionConflict'
  import type { ConsoleJobDefinitionResponse } from '@/types/console-api'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useRouteOwnership } from '@/composables/useRouteOwnership'
  import { readQueryText } from '@/utils/queryValue'
  import { usePagedList } from '@/composables/usePagedList'
  import { useResponsive } from '@/composables/useResponsive'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { usePermission } from '@/composables/usePermission'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { useTenantStore } from '@/stores/tenant'
  import { useAuthStore } from '@/stores/auth'
  import PageContainer from '@/components/common/PageContainer.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import ListEmptyState from '@/components/common/ListEmptyState.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import JobMonitoringFields from '@/components/job/JobMonitoringFields.vue'
  import ScheduledPolicySummary from './components/ScheduledPolicySummary.vue'
  import PolicyValue from './components/JobMonitoringPolicyValue.vue'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { userErrorMessage } from '@/utils/userErrorMessage'

  type Severity = 'WARN' | 'ERROR' | 'CRITICAL'
  type MonitoringCategory = 'DEPENDENCY' | 'SCHEDULED' | 'RUNTIME_ONLY'
  interface PolicyForm {
    softRuntimeSeconds: number
    softRuntimeSeverity: Severity
    startGraceSeconds: number
    startGraceSeverity: Severity
    completionDeadlineLocalTime: string | null
    completionDeadlineDayOffset: number
    dependencyCompletionWindowSeconds: number
    completionDeadlineSeverity: Severity
  }

  const { t, te } = useI18n({ useScope: 'global' })
  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  const scheduleTypes = computed(() => metaEnums.value?.scheduleType ?? [])
  const tenant = useTenantStore()
  const { isMobile, isCompact } = useResponsive()
  const auth = useAuthStore()
  const { canMutateConfig } = usePermission()
  const { writesFrozen, ensureWriteAvailable } = useWriteAvailability()
  const editScope = useTenantRequestScope()
  interface PolicyQuery {
    jobCode: string
    enabled: boolean | undefined
    monitoringCategory: '' | MonitoringCategory
  }
  const {
    loading,
    error: policyLoadError,
    rows,
    total,
    pageNo,
    pageSize,
    setQuery,
    resetPage,
    changePageSize: changePagedSize,
    load: loadPaged,
  } = usePagedList<ConsoleJobDefinitionResponse, PolicyQuery>({
    initialQuery: {
      jobCode: '',
      enabled: true,
      monitoringCategory: '',
    },
  })
  const loadError = computed(() =>
    policyLoadError.value
      ? userErrorMessage(policyLoadError.value, t('jobMonitoringPolicy.loadFailed'))
      : '',
  )
  const editingJob = ref<ConsoleJobDefinitionResponse | null>(null)
  const saving = ref(false)
  const drawerOpen = ref(false)
  let editContext: ReturnType<typeof editScope.begin> | null = null
  let editOperator: string | number | undefined
  const route = useRoute()
  const { isOwnedRouteActive, isOwnedActive } = useRouteOwnership(route, [
    '/observability/job-monitoring-policies',
    '/observability/alert-policies',
  ])
  const initialJobCode = readQueryText(route.query.jobCode)
  const filters = reactive<{
    jobCode: string
    enabled: boolean | undefined
    monitoringCategory: '' | MonitoringCategory
  }>({
    // 作业详情“去修改监控规则”带 jobCode 进入，放宽启停筛选以支持停用作业也能直接定位
    jobCode: initialJobCode,
    enabled: initialJobCode ? undefined : true,
    monitoringCategory: '',
  })
  let lastRouteJobCode = initialJobCode
  const monitoringCategories = computed(() => [
    {
      value: 'DEPENDENCY' as const,
      label: t('jobMonitoringPolicy.categoryDependency'),
    },
    {
      value: 'SCHEDULED' as const,
      label: t('jobMonitoringPolicy.categoryScheduled'),
    },
    {
      value: 'RUNTIME_ONLY' as const,
      label: t('jobMonitoringPolicy.categoryRuntimeOnly'),
    },
  ])
  const form = reactive<PolicyForm>(emptyPolicy())

  watch(
    () => tenant.tenantId,
    () => {
      rows.value = []
      total.value = 0
      filters.jobCode = ''
      lastRouteJobCode = ''
      resetPage()
      policyLoadError.value = null
      loading.value = false
    },
    { flush: 'sync' },
  )

  function clearEdit() {
    editContext = null
    editOperator = undefined
    editingJob.value = null
    drawerOpen.value = false
    saving.value = false
  }

  watch(
    [
      () => tenant.tenantId,
      () => auth.userInfo?.username ?? auth.userInfo?.userId,
      canMutateConfig,
    ],
    clearEdit,
    { flush: 'sync' },
  )
  watch(
    drawerOpen,
    (open) => {
      if (!open) clearEdit()
    },
    { flush: 'sync' },
  )

  function emptyPolicy(): PolicyForm {
    return {
      softRuntimeSeconds: 0,
      softRuntimeSeverity: 'WARN',
      startGraceSeconds: 0,
      startGraceSeverity: 'WARN',
      completionDeadlineLocalTime: null,
      completionDeadlineDayOffset: 0,
      dependencyCompletionWindowSeconds: 0,
      completionDeadlineSeverity: 'WARN',
    }
  }

  async function load(): Promise<boolean> {
    if (!tenant.tenantId) return false
    setQuery({ ...filters })
    return loadPaged(
      (ctx) =>
        jobApi.listDefinitionsPaged({
          tenantId: ctx.tenantId,
          pageNo: ctx.pageNo,
          pageSize: ctx.pageSize,
          jobCode: ctx.query.jobCode.trim() || undefined,
          monitoringCategory: ctx.query.monitoringCategory || undefined,
          enabled: typeof ctx.query.enabled === 'boolean' ? ctx.query.enabled : undefined,
        }),
      (result) => {
        rows.value = result.records
        total.value = result.total
      },
      { rethrow: false, clearOnError: true },
    )
  }

  function search() {
    resetPage()
    void load()
  }

  function resetFilters() {
    filters.jobCode = ''
    filters.enabled = true
    filters.monitoringCategory = ''
    resetPage()
    void load()
  }

  function changePageSize(size: number) {
    changePagedSize(size)
    void load()
  }

  function openEdit(job: ConsoleJobDefinitionResponse) {
    if (!canMutateConfig.value || !ensureWriteAvailable()) return
    editContext = editScope.begin()
    editOperator = auth.userInfo?.username ?? auth.userInfo?.userId
    editingJob.value = job
    Object.assign(form, {
      softRuntimeSeconds: job.softRuntimeSeconds ?? 0,
      softRuntimeSeverity: job.softRuntimeSeverity ?? 'WARN',
      startGraceSeconds: job.startGraceSeconds ?? 0,
      startGraceSeverity: job.startGraceSeverity ?? 'WARN',
      completionDeadlineLocalTime: job.completionDeadlineLocalTime?.slice(0, 5) ?? null,
      completionDeadlineDayOffset: job.completionDeadlineDayOffset ?? 0,
      dependencyCompletionWindowSeconds: job.dependencyCompletionWindowSeconds ?? 0,
      completionDeadlineSeverity: job.completionDeadlineSeverity ?? 'WARN',
    })
    drawerOpen.value = true
  }

  async function save() {
    const job = editingJob.value
    const scope = editContext
    const operator = editOperator
    if (!job || !scope || saving.value || !canMutateConfig.value || !ensureWriteAvailable()) return
    const isCurrent = () =>
      editContext === scope &&
      editScope.isCurrent(scope) &&
      drawerOpen.value &&
      editingJob.value?.id === job.id &&
      canMutateConfig.value &&
      operator === (auth.userInfo?.username ?? auth.userInfo?.userId)
    if (!isCurrent()) return
    saving.value = true
    try {
      await jobApi.updateDefinition(job.id, {
        tenantId: scope.tenantId,
        ...(typeof job.version === 'number' && Number.isInteger(job.version) && job.version > 0
          ? { expectedVersion: job.version }
          : {}),
        ...form,
        completionDeadlineEnabled: Boolean(form.completionDeadlineLocalTime),
        completionDeadlineLocalTime: form.completionDeadlineLocalTime ?? undefined,
      })
      if (!isCurrent()) return
      drawerOpen.value = false
      ElMessage.success(t('jobMonitoringPolicy.saveSuccess'))
      await load()
    } catch (error) {
      if (!isCurrent()) return
      if (isVersionConflictError(error)) {
        ElMessage.warning(t('jobDefinitionList.versionConflictReloadHint'))
        return
      }
      const fallbackMessage = t('jobMonitoringPolicy.saveFailed')
      const displayMessage = userErrorMessage(error, fallbackMessage)
      ElMessage.error(displayMessage)
    } finally {
      if (editContext === scope) saving.value = false
    }
  }

  function isScheduled(scheduleType?: string | null) {
    return scheduleType === 'CRON' || scheduleType === 'FIXED_RATE'
  }

  function hasStartDeadline(job: ConsoleJobDefinitionResponse) {
    if (
      job.scheduleType === 'CRON' ||
      (job.startGraceSeconds ?? 0) > 0 ||
      (job.dependencyCompletionWindowSeconds ?? 0) > 0 ||
      job.completionDeadlineLocalTime
    )
      return true
    const dependencyJobCode = job.dependsOnJobCode?.trim()
    return Boolean(dependencyJobCode)
  }

  function monitoringCategory(job: ConsoleJobDefinitionResponse): MonitoringCategory {
    const hasEligibilityRule =
      (job.startGraceSeconds ?? 0) > 0 ||
      (job.dependencyCompletionWindowSeconds ?? 0) > 0 ||
      Boolean(job.completionDeadlineLocalTime)
    if (job.dependsOnJobCode?.trim() || (job.scheduleType !== 'CRON' && hasEligibilityRule))
      return 'DEPENDENCY'
    return job.scheduleType === 'CRON' ? 'SCHEDULED' : 'RUNTIME_ONLY'
  }

  function monitoringCategoryLabel(job: ConsoleJobDefinitionResponse) {
    const category = monitoringCategory(job)
    const labelKeys = {
      DEPENDENCY: 'jobMonitoringPolicy.categoryDependency',
      SCHEDULED: 'jobMonitoringPolicy.categoryScheduled',
      RUNTIME_ONLY: 'jobMonitoringPolicy.categoryRuntimeOnly',
    } as const
    return t(labelKeys[category])
  }

  function categoryTagType(job: ConsoleJobDefinitionResponse) {
    const category = monitoringCategory(job)
    return category === 'SCHEDULED' ? 'success' : category === 'DEPENDENCY' ? 'warning' : 'info'
  }

  function scheduleTypeLabel(scheduleType?: string | null) {
    if (!scheduleType) return '—'
    const key = `enum.scheduleType.${scheduleType}`
    if (te(key)) return t(key)
    return (
      scheduleTypes.value.find((option) => option.value === scheduleType)?.label ?? scheduleType
    )
  }

  function syncContextFromRoute() {
    if (!isOwnedRouteActive()) return
    const nextJobCode = readQueryText(route.query.jobCode)
    if (nextJobCode === lastRouteJobCode) return
    lastRouteJobCode = nextJobCode
    filters.jobCode = nextJobCode
    filters.enabled = nextJobCode ? undefined : true
    resetPage()
    // 租户切换阶段路由先剥离旧租户对象参数，避免对原租户多发一次无效请求
    if (tenant.tenantSwitching || Boolean(tenant.tenantSwitchError)) return
    void load()
  }

  onActivated(syncContextFromRoute)
  watch(() => [isOwnedActive.value, route.query.jobCode], syncContextFromRoute)

  useTenantReload(load)
</script>

<style scoped>
  :global(.monitoring-policy-drawer .el-drawer__title) {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  :global(.monitoring-policy-drawer .el-drawer__close-btn) {
    flex-shrink: 0;
  }

  .policy-body,
  .policy-body__inner {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    min-width: 0;
    max-width: 100%;
  }

  .policy-table-wrap {
    margin-top: 0;
  }

  .policy-pagination {
    display: flex;
    justify-content: flex-end;
  }

  .job-identity {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: var(--page-block-gap);
    color: var(--el-text-color-primary);
    font-weight: 600;
  }

  .job-identity code {
    color: var(--el-text-color-secondary);
    font-weight: 400;
  }

  .job-cell {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
    white-space: nowrap;
  }

  .job-cell__name {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--el-text-color-primary);
    font-weight: 500;
  }

  .job-cell__code {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--el-text-color-secondary);
    font-size: 11.5px;
    opacity: 0.85;
  }
</style>
