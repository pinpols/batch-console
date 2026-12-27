<template>
  <PageContainer>
    <JobBundleRecoveryPanel
      v-if="canManageSystem && (recoveryCommands.length || recoveryStorageBlocked)"
      :recovery-commands="recoveryCommands"
      :recovery-storage-blocked="recoveryStorageBlocked"
      :recovery-loading-key="recoveryLoadingKey"
      :recovery-current="recoveryCurrent"
      :recovery-kind-label="recoveryKindLabel"
      :can-stop-recovery="canStopRecovery"
      @check="checkRecovery"
      @acknowledge="acknowledgeRecovery"
      @stop="stopTrackingRecovery"
    />

    <SectionCard class="workspace-card">
      <div class="workspace-card__bar">
        <div class="workspace-card__bar-left">
          <StatusSegment
            :model-value="enabledSegmentValue"
            :items="enabledSegmentItems"
            :aria-label="t('jobDefinitionList.enabledLabel')"
            @update:model-value="onEnabledSegmentChange"
          />
        </div>
        <div class="workspace-card__bar-right job-header-actions">
          <el-tooltip
            :content="
              canWriteSystem ? t('jobDefinitionList.headerBundleTip') : t('common.permissionDenied')
            "
            placement="top"
            :trigger-keys="[]"
          >
            <span>
              <el-button :icon="Upload" :disabled="!canWriteSystem" @click="openBundleImport">
                {{ t('jobDefinitionList.headerBundle') }}
              </el-button>
            </span>
          </el-tooltip>
          <el-tooltip
            :content="
              canMutateConfig
                ? t('jobDefinitionList.headerQuickCreateTip')
                : t('common.permissionDenied')
            "
            placement="top"
            :trigger-keys="[]"
          >
            <span>
              <el-button :icon="Plus" :disabled="!canMutateConfig" @click="openCreate">
                {{ t('jobDefinitionList.headerQuickCreate') }}
              </el-button>
            </span>
          </el-tooltip>
          <!-- 两种新增面向不同任务：向导可一并创建关联对象，快速表单只建作业本身 -->
          <el-tooltip
            :content="
              canWriteSystem ? t('jobDefinitionList.headerNewTip') : t('common.permissionDenied')
            "
            placement="top"
            :trigger-keys="[]"
          >
            <span>
              <el-button
                type="primary"
                :icon="Plus"
                :disabled="!canWriteSystem"
                @click="router.push('/jobs/definitions/new')"
              >
                {{ t('jobDefinitionList.headerNew') }}
              </el-button>
            </span>
          </el-tooltip>
        </div>
      </div>

      <div class="workspace-card__body">
        <ProTable
          class="job-definition-table"
          :data="filtered"
          :loading="tableBlocking"
          :error="jobLoadError"
          :on-retry="
            () => {
              void refetch()
            }
          "
          :total="total"
          auto-fill-height
          column-config-id="job-definitions"
          :column-defs="columnDefs"
          v-model:page="page"
          v-model:page-size="pageSize"
          @change="() => {}"
          table-layout="fixed"
        >
          <template #query>
            <ListPageQueryBar
              :cols="4"
              :model="filters"
              :filter-busy="queryActionBusy"
              :refresh-busy="isFetching"
              :disabled="isPending"
              :show-refresh="false"
              @search="onSearch"
              @reset="reset"
              @refresh="onRefreshDefinitions"
            >
              <el-form-item :label="t('jobDefinitionList.jobCodeLabel')">
                <el-input
                  class="query-w-180"
                  v-model="filters.jobCode"
                  clearable
                  :placeholder="t('jobDefinitionList.jobCodePlaceholder')"
                />
              </el-form-item>
              <el-form-item :label="t('jobDefinitionList.jobNameLabel')">
                <el-input
                  class="query-w-180"
                  v-model="filters.jobName"
                  clearable
                  :placeholder="t('jobDefinitionList.jobNamePlaceholder')"
                />
              </el-form-item>
              <el-form-item :label="t('jobDefinitionList.workerGroupLabel')">
                <el-select
                  class="query-w-150"
                  v-model="filters.workerGroup"
                  clearable
                  filterable
                  :placeholder="t('jobDefinitionList.workerGroupPlaceholder')"
                >
                  <el-option
                    v-for="option in workerGroupOptions"
                    :key="option"
                    :label="option"
                    :value="option"
                  />
                </el-select>
              </el-form-item>
              <el-form-item :label="t('jobDefinitionList.queueLabel')">
                <MetaSelect
                  class="query-w-140"
                  v-model="filters.queueCode"
                  clearable
                  filterable
                  :placeholder="t('jobDefinitionList.queuePlaceholder')"
                  :options="queueOptions"
                />
              </el-form-item>
            </ListPageQueryBar>
          </template>

          <template #empty>
            <ListEmptyState
              :filtered="hasDefinitionFilters"
              @reset="reset"
              :title="t('jobDefinitionList.emptyTitle')"
              :description="t('jobDefinitionList.emptyDescription')"
              :image-size="80"
            >
              <!-- 配置包导入页只对可写配置的角色开放，只读用户不显示该引导，避免点击后被路由权限送回首页 -->
              <template v-if="canMutateConfig" #action>
                <el-button
                  type="primary"
                  :icon="Upload"
                  @click="$router.push('/config/tenant-package')"
                >
                  {{ t('jobDefinitionList.emptyGoImport') }}
                </el-button>
              </template>
            </ListEmptyState>
          </template>

          <template #default="{ isColVisible }">
            <!-- 列序照设计 proto-jobs_view:JOB CODE(250) 名称 类型 WORKER GROUP QUEUE 启用 操作 -->
            <el-table-column
              prop="jobCode"
              :label="t('jobDefinitionList.colJobCode')"
              min-width="160"
            >
              <template #default="{ row }">
                <span class="long-link-cell">
                  <router-link
                    class="cell-link"
                    :to="definitionDetailLocation(row as ConsoleJobDefinitionResponse)"
                  >
                    {{ row.jobCode }}
                  </router-link>
                  <CopyableText :text="row.jobCode" icon-only />
                </span>
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('jobName')"
              prop="jobName"
              :label="t('jobDefinitionList.colJobName')"
              min-width="160"
            >
              <template #default="{ row }">
                <CopyableText v-if="row.jobName" :text="row.jobName" />
                <span v-else class="cell-empty">—</span>
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('jobType')"
              prop="jobType"
              :label="t('jobDefinitionList.colJobType')"
              width="148"
            >
              <template #default="{ row }">
                <!-- 类型是分类而非状态：统一中性色胶囊 + 5 类语义图标 -->
                <span class="jd-type-pill">
                  <component
                    :is="resolveWorkerTypeIcon(row.jobType)"
                    :size="12"
                    class="jd-type-pill__icon"
                    aria-hidden="true"
                  />
                  <span>{{ row.jobType || 'GENERAL' }}</span>
                </span>
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('tenantId')"
              prop="tenantId"
              :label="t('jobDefinitionList.colTenant')"
              width="116"
            >
              <template #default="{ row }">
                <CopyableText v-if="row.tenantId" :text="row.tenantId" />
                <span v-else class="cell-empty">—</span>
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('workerGroup')"
              prop="workerGroup"
              :label="t('jobDefinitionList.colWorkerGroup')"
              width="108"
            >
              <template #default="{ row }">
                <CopyableText v-if="row.workerGroup" :text="row.workerGroup" />
                <span v-else class="cell-empty">—</span>
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('queueCode')"
              prop="queueCode"
              :label="t('jobDefinitionList.colQueue')"
              min-width="120"
            >
              <template #default="{ row }">
                <CopyableText v-if="row.queueCode" :text="row.queueCode" />
                <span v-else class="cell-empty">—</span>
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('scheduleType')"
              prop="scheduleType"
              :label="t('jobDefinitionList.colScheduleType')"
              width="108"
            >
              <template #default="{ row }">
                {{ resolveScheduleType(row.scheduleType) }}
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('executionMode')"
              prop="executionMode"
              :label="t('jobDefinitionList.colExecutionMode')"
              width="120"
            >
              <template #default="{ row }">
                <StatusTag :value="row.executionMode || 'FULL'" category="executionMode" />
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('enabled')"
              prop="enabled"
              :label="t('jobDefinitionList.colEnabled')"
              :width="COL_WIDTH.SWITCH"
            >
              <template #default="{ row }">
                <el-switch
                  :model-value="row.enabled"
                  size="small"
                  :disabled="!canMutateConfig"
                  :loading="actingJobCode === row.jobCode"
                  @change="() => toggleRow(row as ConsoleJobDefinitionResponse)"
                />
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('scheduleExpr')"
              prop="scheduleExpr"
              :label="t('jobDefinitionList.colScheduleExpr')"
              min-width="180"
            >
              <template #default="{ row }">
                <CopyableText v-if="row.scheduleExpr" :text="row.scheduleExpr" />
                <span v-else class="cell-empty">—</span>
              </template>
            </el-table-column>
            <el-table-column
              :label="t('jobDefinitionList.colActions')"
              :width="jobActionColumnWidth"
              fixed="right"
            >
              <template #default="{ row }">
                <RowActions :actions="rowActions(row as ConsoleJobDefinitionResponse)" nowrap />
              </template>
            </el-table-column>
          </template>
        </ProTable>
      </div>
    </SectionCard>

    <!--
      560px 右侧抽屉两态(编辑/新建):查看统一到详情页 /jobs/definitions/:id。
      业务逻辑/校验/API/权限平移自原 el-drawer。
    -->
    <JobDefinitionDrawer
      :visible="jdVisible"
      :mode="jdMode"
      :head-label="t('jobDefinitionList.jdDrawerKindLabel')"
      :title="jdTitle"
      :pill="jdPill"
      :saving="jdMode === 'create' ? createSaving : editSaving"
      :save-label="
        jdMode === 'create'
          ? t('jobDefinitionList.drawerCreateSubmit')
          : t('jobDefinitionList.drawerSave')
      "
      @close="onJdClose"
      @cancel="onJdCancel"
      @save="onJdSave"
    >
      <!--
        编辑态。Day 2 (A.1):编辑表单扩为完整作业配置,对齐 BE JobDefinitionUpdateRequest。
        表单内容抽在 <JobConfigBasicForm> 组件,与新建向导共用。
      -->
      <el-form
        v-if="jdMode === 'edit'"
        ref="editFormRef"
        :model="editForm"
        :rules="editFormRules"
        label-position="top"
        @submit.prevent
      >
        <el-alert
          class="jd-owner-hint"
          :title="t('jobDefinitionList.workflowOwnsScheduleHint')"
          type="info"
          :closable="false"
          show-icon
        >
          <template #default>
            <el-button
              link
              type="primary"
              @click="openOwnerWorkflow(jdTitle, editingJobDefaultWorkflowId)"
            >
              {{ t('jobDefinitionList.openWorkflowDefinitions') }}
            </el-button>
          </template>
        </el-alert>
        <JobConfigBasicForm
          :model="editForm"
          :tenant-id="editingTenantId"
          :execution-mode-options="executionModeOptions"
          :queue-options="queueOptions"
          :worker-group-options="workerGroupOptionsMeta"
          :can-configure-routing="canManageSystem"
          :sections="['basic', 'resource', 'retry', 'params']"
          collapsible-advanced
        />
      </el-form>

      <!-- 新建态 -->
      <el-form
        v-else
        ref="createFormRef"
        :model="createForm"
        :rules="createFormRules"
        label-position="top"
        @submit.prevent
      >
        <el-alert
          class="jd-owner-hint"
          :title="t('jobDefinitionList.workflowOwnsScheduleHint')"
          type="info"
          :closable="false"
          show-icon
        >
          <template #default>
            <el-button link type="primary" @click="openOwnerWorkflow(createForm.jobCode)">
              {{ t('jobDefinitionList.openWorkflowDefinitions') }}
            </el-button>
          </template>
        </el-alert>
        <FormSection :title="t('jobConfigBasic.groupBasic')" :columns="2">
          <el-form-item
            class="form-block__full"
            :label="t('jobDefinitionList.fieldJobCode')"
            prop="jobCode"
          >
            <el-input
              v-model="createForm.jobCode"
              maxlength="128"
              show-word-limit
              :placeholder="t('jobDefinitionList.createJobCodePlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('jobDefinitionList.fieldJobName')" prop="jobName">
            <el-input
              v-model="createForm.jobName"
              maxlength="256"
              :placeholder="t('jobDefinitionList.createJobNamePlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('jobDefinitionList.fieldJobType')" prop="jobType">
            <MetaSelect
              v-model="createForm.jobType"
              class="query-w-full"
              enum-key="jobType"
              :placeholder="t('jobDefinitionList.createJobTypePlaceholder')"
            />
          </el-form-item>
        </FormSection>
        <FormSection :title="t('jobConfigBasic.groupResource')" :columns="2">
          <el-form-item
            v-if="canManageSystem"
            :label="t('jobDefinitionList.queueLabel')"
            prop="queueCode"
          >
            <div class="queue-field">
              <MetaSelect
                v-model="createForm.queueCode"
                class="query-w-full"
                clearable
                filterable
                :placeholder="
                  queueOptions.length
                    ? t('jobDefinitionList.queuePlaceholder')
                    : t('jobDefinitionList.queueEmptyPlaceholder')
                "
                :options="queueOptions"
              />
              <el-button
                v-if="!queueOptions.length"
                link
                type="primary"
                @click="router.push('/governance/queues')"
              >
                {{ t('jobDefinitionList.queueGoCreate') }}
              </el-button>
            </div>
          </el-form-item>
          <el-form-item
            v-if="canManageSystem"
            :label="t('jobDefinitionList.workerGroupLabel')"
            prop="workerGroup"
          >
            <el-select
              v-model="createForm.workerGroup"
              class="query-w-full"
              filterable
              allow-create
              clearable
              default-first-option
              :placeholder="t('jobDefinitionList.workerGroupPlaceholder')"
            >
              <el-option
                v-for="option in workerGroupOptions"
                :key="option"
                :label="option"
                :value="option"
              />
            </el-select>
          </el-form-item>
          <el-form-item :label="t('jobDefinitionList.fieldExecutionMode')" prop="executionMode">
            <MetaSelect
              v-model="createForm.executionMode"
              class="query-w-full"
              enum-key="executionMode"
              :options="executionModeOptions"
            />
          </el-form-item>
          <el-form-item
            v-if="createForm.executionMode === 'INCREMENTAL'"
            :label="t('jobDefinitionList.fieldWatermark')"
            prop="watermarkField"
          >
            <el-input
              v-model="createForm.watermarkField"
              :placeholder="t('jobDefinitionList.fieldWatermarkPlaceholder')"
              maxlength="64"
              show-word-limit
            />
          </el-form-item>
          <el-form-item
            :class="{ 'form-block__full': createForm.executionMode === 'INCREMENTAL' }"
            :label="t('jobDefinitionList.enabledLabel')"
            prop="enabled"
          >
            <el-switch v-model="createForm.enabled" />
          </el-form-item>
        </FormSection>
      </el-form>
    </JobDefinitionDrawer>

    <FormDialog
      v-model:visible="bundleImportVisible"
      :title="t('jobDefinitionList.bundleImportTitle')"
      size="md"
      :saving="bundleImportSaving"
      :submit-disabled="!canWriteSystem"
      :submit-text="
        bundleImportDryRun
          ? t('jobDefinitionList.bundleImportValidate')
          : t('jobDefinitionList.bundleImportConfirm')
      "
      @submit="submitBundleImport"
    >
      <el-form label-position="top">
        <el-form-item :label="t('jobDefinitionList.bundleImportTargetLabel')">
          <el-select
            v-model="bundleImportTargets"
            multiple
            filterable
            allow-create
            default-first-option
            :placeholder="t('jobDefinitionList.bundleImportTargetPlaceholder')"
          />
        </el-form-item>
        <el-form-item :label="t('jobDefinitionList.bundleImportModeLabel')">
          <div class="bundle-import-mode-row">
            <el-radio-group v-model="bundleImportMode" class="bundle-import-mode">
              <el-radio value="UPSERT">{{
                t('jobDefinitionList.bundleImportModeUpsert')
              }}</el-radio>
              <el-radio value="SKIP_EXISTING">{{
                t('jobDefinitionList.bundleImportModeSkip')
              }}</el-radio>
            </el-radio-group>
            <el-checkbox v-model="bundleImportDryRun" class="bundle-import-dry-run">{{
              t('jobDefinitionList.bundleImportDryRun')
            }}</el-checkbox>
          </div>
        </el-form-item>
        <el-form-item :label="t('jobDefinitionList.bundleImportJsonLabel')">
          <JsonTextareaInput
            v-model="bundleImportJson"
            :rows="14"
            expect="object"
            :initialize-default="false"
            :placeholder="t('jobDefinitionList.bundleImportJsonPlaceholder')"
          />
        </el-form-item>
      </el-form>
    </FormDialog>
  </PageContainer>
</template>

<script setup lang="ts">
  import { COL_WIDTH } from '@/constants/tableColumns'
  import { resolveWorkerTypeIcon } from '@/constants/semanticIcons'
  import { ROUTE_PATHS } from '@/constants/routes'
  import { triggerInputTemplate } from './jobTriggerInputTemplate'
  import FormSection from '@/components/common/FormSection.vue'
  import { ref, reactive, computed, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { parseJsonSafe } from '@/utils/safeJson'
  import { ChevronDown, Plus, Upload } from '@lucide/vue'
  type ExecutionMode = 'FULL' | 'INCREMENTAL' | 'CDC'
  const { t, te } = useI18n({ useScope: 'global' })

  function resolveScheduleType(value?: string | null): string {
    if (!value) return ''
    const key = `enum.scheduleType.${value}`
    return te(key) ? t(key) : value
  }

  // 列设置:jobCode(主链)/操作列始终显示;默认可见列按 redesign 作业定义表格稿对齐。
  const columnDefs = computed(() => [
    { key: 'jobName', label: t('jobDefinitionList.colJobName') },
    { key: 'jobType', label: t('jobDefinitionList.colJobType') },
    { key: 'tenantId', label: t('jobDefinitionList.colTenant'), defaultHidden: true },
    {
      key: 'workerGroup',
      label: t('jobDefinitionList.colWorkerGroup'),
      hideBelow: 'compact' as const,
    },
    { key: 'queueCode', label: t('jobDefinitionList.colQueue') },
    { key: 'scheduleType', label: t('jobDefinitionList.colScheduleType'), defaultHidden: true },
    {
      key: 'executionMode',
      label: t('jobDefinitionList.colExecutionMode'),
      defaultHidden: true,
      showAbove: 'xxl' as const,
    },
    { key: 'enabled', label: t('jobDefinitionList.colEnabled') },
    { key: 'scheduleExpr', label: t('jobDefinitionList.colScheduleExpr'), defaultHidden: true },
  ])
  import { jobApi } from '@/api/job'
  import JobBundleRecoveryPanel from './components/JobBundleRecoveryPanel.vue'
  import { useJobDefinitionBundleTransfer } from './useJobDefinitionBundleTransfer'
  import { fmtDatetime } from '@/utils/datetime'
  import { getMetaEnums, getMetaQueues, type MetaOption } from '@/api/meta'
  import { usePermission } from '@/composables/usePermission'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useJobDefinitionsPaged } from '@/composables/queries/useJobDefinitionsPaged'
  import { workflowApi } from '@/api/workflow'
  import { todayBusinessDate } from '@/utils/datetime'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import { useEnumLabel } from '@/composables/useEnumLabel'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { showCreateSuccess } from '@/composables/useCreateSuccess'
  import PageContainer from '@/components/common/PageContainer.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import JsonTextareaInput from '@/components/common/JsonTextareaInput.vue'
  import JobConfigBasicForm from './components/JobConfigBasicForm.vue'
  import JobDefinitionDrawer from './components/JobDefinitionDrawer.vue'
  import FormDialog from '@/components/common/FormDialog.vue'
  import CronExprInput from '@/components/common/CronExprInput.vue'
  import { useJobDefinitionEditDrawer } from './useJobDefinitionEditDrawer'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import ListEmptyState from '@/components/common/ListEmptyState.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import StatusSegment, { type StatusSegmentItem } from '@/components/table/StatusSegment.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import { estimateRowActionsColumnWidth } from '@/components/common/rowActions'
  import HelpLabel from '@/components/common/HelpLabel.vue'
  import type { ConsoleJobDefinitionResponse } from '@/types/console-api'
  import { trimmedText } from '@/utils/trimmedText'

  const route = useRoute()
  const router = useRouter()

  const tenant = useTenantStore()
  const { canMutateConfig, canManageSystem, canWriteSystem } = usePermission()
  const page = ref(1)
  const pageSize = ref(15)
  const actingJobCode = ref('')
  const queueOptions = ref<MetaOption[]>([])
  const scheduleTypeOptions = ref<MetaOption[]>([])
  const filters = reactive({
    jobCode: typeof route.query.jobCode === 'string' ? route.query.jobCode : '',
    jobName: '',
    enabled: undefined as boolean | undefined,
    workerGroup: '',
    queueCode: '',
    scheduleType: '',
  })
  // Worker 组、队列、调度类型收在“更多筛选”里，有值时按钮显示数量
  watch(
    () => route.query.jobCode,
    (jobCode) => {
      if (typeof jobCode !== 'string' || jobCode === filters.jobCode) return
      filters.jobCode = jobCode
      page.value = 1
    },
  )

  const serverJobCode = computed(() => filters.jobCode.trim() || undefined)
  const serverJobName = computed(() => filters.jobName.trim() || undefined)
  const serverWorkerGroup = computed(() => trimmedText(filters.workerGroup) || undefined)
  const serverQueueCode = computed(() => trimmedText(filters.queueCode) || undefined)
  const serverScheduleType = computed(() => {
    const raw = trimmedText(filters.scheduleType).toUpperCase()
    if (raw === 'CRON' || raw === 'FIXED_RATE' || raw === 'MANUAL') return raw
    return undefined
  })
  const serverEnabled = computed<boolean | undefined>(() => filters.enabled ?? undefined)
  const {
    data,
    isPending,
    isFetching,
    error: jobLoadError,
    refetch,
  } = useJobDefinitionsPaged({
    page,
    pageSize,
    jobCode: serverJobCode,
    jobName: serverJobName,
    workerGroup: serverWorkerGroup,
    queueCode: serverQueueCode,
    scheduleType: serverScheduleType,
    enabled: serverEnabled,
  })

  const remoteBlocking = computed(() => isPending.value || isFetching.value)
  const {
    filterBusy: queryActionBusy,
    tableBlocking,
    runSearch,
    runReset,
    runRefresh,
  } = useListFilterFeedback(remoteBlocking)

  const pageRows = computed(() => data.value?.records ?? [])

  const workerGroupOptions = computed(() => {
    const workerGroups = pageRows.value.map((row) => row.workerGroup)
    const availableWorkerGroups = workerGroups.filter((value): value is string => !!value)
    const uniqueWorkerGroups = new Set(availableWorkerGroups)
    return Array.from(uniqueWorkerGroups)
  })
  // JobConfigBasicForm 的 :worker-group-options 期望 MetaOption[] ({value,label})
  const workerGroupOptionsMeta = computed(() =>
    workerGroupOptions.value.map((v) => ({ value: v, label: v })),
  )

  /** 全量跨页过滤与真实总数已由 useJobDefinitionsPaged 统一完成，此处直接透传当前页切片。 */
  const filtered = computed(() => pageRows.value)

  const total = computed(() => data.value?.total ?? 0)

  const enabledSegmentValue = computed(() =>
    filters.enabled === true ? 'ENABLED' : filters.enabled === false ? 'DISABLED' : 'ALL',
  )
  const enabledSegmentItems = computed<StatusSegmentItem[]>(() => [
    { value: 'ALL', label: t('common.all'), tone: 'neutral' },
    { value: 'ENABLED', label: t('jobDefinitionList.optEnabled'), tone: 'success' },
    { value: 'DISABLED', label: t('jobDefinitionList.optDisabled'), tone: 'muted' },
  ])
  function onEnabledSegmentChange(next: string) {
    filters.enabled = next === 'ENABLED' ? true : next === 'DISABLED' ? false : undefined
    void onSearch()
  }

  function onSearch() {
    return runSearch(() => {
      page.value = 1
    })
  }

  // 任一筛选生效时，空表是筛选造成的，不引导去导入配置包
  const hasDefinitionFilters = computed(() =>
    Boolean(
      filters.jobCode ||
      filters.jobName ||
      filters.enabled !== undefined ||
      filters.workerGroup ||
      filters.queueCode ||
      filters.scheduleType,
    ),
  )

  function reset() {
    return runReset(() => {
      filters.jobCode = ''
      filters.jobName = ''
      filters.enabled = undefined
      filters.workerGroup = ''
      filters.queueCode = ''
      filters.scheduleType = ''
      page.value = 1
    })
  }

  function onRefreshDefinitions() {
    return runRefresh(async () => {
      await refetch()
    })
  }

  function openOwnerWorkflow(jobCode?: string | null, workflowDefinitionId?: number | null) {
    jdVisible.value = false
    if (workflowDefinitionId) {
      void router.push(`/workflow/viewer/${workflowDefinitionId}`)
      return
    }
    const code = jobCode?.trim()
    void router.push(
      code
        ? { path: '/workflow/definitions', query: { relatedJobCode: code } }
        : '/workflow/definitions',
    )
  }

  function goInstances(
    jobCode: string,
    extra?: { traceId?: string | null; bizDate?: string | null },
  ) {
    // 从定义跳到该 job 的实例列表:使用 exactJobCode 精确匹配，避免 JOB_1 混入 JOB_10
    // 跳转前关闭抽屉,避免跳到目标页 drawer 还罩着(同路由 query-only 跳转不会触发组件卸载)
    jdVisible.value = false
    const query: Record<string, string> = { exactJobCode: jobCode, range: 'all' }
    if (extra?.traceId) query.traceId = extra.traceId
    else if (extra?.bizDate) query.bizDate = extra.bizDate
    void router.push({
      path: ROUTE_PATHS.jobInstances,
      query,
    })
  }

  const jobActionColumnWidth = computed(() => {
    const labels = [
      t('jobDefinitionList.actionTrigger'),
      t('jobDefinitionList.actionEdit'),
      t('jobDefinitionList.actionInstances'),
      t('jobDefinitionList.actionClone'),
      t('jobDefinitionList.actionExportBundle'),
      t('jobDefinitionList.actionDisable'),
      t('jobDefinitionList.actionEnable'),
    ]
    const estimated = estimateRowActionsColumnWidth(
      labels.map((label, index) => ({ key: `job-action-${index}`, label })),
      { moreLabel: t('rowActions.more') },
    )
    return Math.max(224, estimated)
  })

  // ── 行操作工厂(给 <RowActions> 用)─────────────────────────
  function rowActions(row: ConsoleJobDefinitionResponse): RowAction[] {
    const acting = actingJobCode.value === row.jobCode
    // VIEWER 无写权限:trigger / edit / clone / toggle 全部灰显
    // 只保留只读类操作(查看实例 / 导出 bundle)
    const noWrite = !canMutateConfig.value
    return [
      {
        key: 'trigger',
        label: t('jobDefinitionList.actionTrigger'),
        primary: true,
        loading: acting,
        disabled: noWrite,
        onClick: () => triggerRow(row),
      },
      {
        key: 'edit',
        label: t('jobDefinitionList.actionEdit'),
        disabled: noWrite,
        onClick: () => openEdit(row),
      },
      {
        key: 'view',
        label: t('jobDefinitionList.actionInstances'),
        onClick: () => {
          void router.push(definitionDetailLocation(row))
        },
      },
      {
        key: 'clone',
        label: t('jobDefinitionList.actionClone'),
        disabled: noWrite,
        onClick: () => cloneRow(row),
      },
      {
        key: 'export-bundle',
        disabled: !canManageSystem.value,
        label: t('jobDefinitionList.actionExportBundle'),
        loading: exportingJobCode.value === row.jobCode,
        onClick: () => exportBundle(row),
      },
      {
        key: 'toggle',
        label: row.enabled
          ? t('jobDefinitionList.actionDisable')
          : t('jobDefinitionList.actionEnable'),
        danger: row.enabled,
        divided: true,
        disabled: acting || noWrite,
        onClick: () => toggleRow(row),
      },
    ]
  }

  function definitionDetailLocation(row: ConsoleJobDefinitionResponse) {
    return {
      path: `/jobs/definitions/${row.id}`,
      query: { tenantId: row.tenantId || tenant.tenantId },
    }
  }

  const {
    exportingJobCode,
    bundleImportVisible,
    bundleImportJson,
    bundleImportTargets,
    bundleImportMode,
    bundleImportDryRun,
    bundleImportSaving,
    recoveryCommands,
    recoveryStorageBlocked,
    recoveryLoadingKey,
    recoveryCurrent,
    recoveryKindLabel,
    checkRecovery,
    canStopRecovery,
    stopTrackingRecovery,
    acknowledgeRecovery,
    openBundleImport,
    submitBundleImport,
    exportBundle,
  } = useJobDefinitionBundleTransfer({
    canManageSystem,
    canWriteSystem,
    getFilterTenantId: () => tenant.tenantId,
    refetch,
    t,
  })

  async function loadMeta() {
    const [enums, queues] = await Promise.all([getMetaEnums(), getMetaQueues(tenant.tenantId)])
    scheduleTypeOptions.value = enums.scheduleType ?? []
    queueOptions.value = queues
  }

  async function toggleRow(row: ConsoleJobDefinitionResponse) {
    try {
      const action = row.enabled
        ? t('jobDefinitionList.actionDisable')
        : t('jobDefinitionList.actionEnable')
      await ElMessageBox.confirm(
        t('jobDefinitionList.toggleConfirmText', { action, code: row.jobCode }),
        t('jobDefinitionList.toggleConfirmTitle'),
        {
          type: 'warning',
          confirmButtonText: t('common.confirm'),
          cancelButtonText: t('common.cancel'),
        },
      )
    } catch {
      return
    }
    actingJobCode.value = row.jobCode
    try {
      await jobApi.toggleEnabled(row.jobCode, row.tenantId || tenant.tenantId, !row.enabled)
      const action = row.enabled
        ? t('jobDefinitionList.actionDisable')
        : t('jobDefinitionList.actionEnable')
      ElMessage.success(t('jobDefinitionList.toggleSuccess', { action, code: row.jobCode }))
      await refetch()
    } finally {
      actingJobCode.value = ''
    }
  }

  async function triggerRow(row: ConsoleJobDefinitionResponse) {
    let payloadText = ''
    try {
      const promptKeys: Record<string, string> = {
        IMPORT: 'jobDefinitionList.triggerPromptImport',
        EXPORT: 'jobDefinitionList.triggerPromptExport',
        DISPATCH: 'jobDefinitionList.triggerPromptDispatch',
      }
      const promptKey = row.jobType ? promptKeys[row.jobType] : undefined
      const promptMsg = t(promptKey ?? 'jobDefinitionList.triggerPrompt')
      // inputValidator 在用户点"确认"时实时拦截 JSON 语法错,
      // 而不是关掉对话框、ElMessage 再 toast,避免用户白填一大坨参数。
      const { value } = await ElMessageBox.prompt(
        promptMsg,
        t('jobDefinitionList.triggerTitle', { code: row.jobCode }),
        {
          inputType: 'textarea',
          customClass: 'job-trigger-prompt',
          inputValue: triggerInputTemplate(row.jobType),
          confirmButtonText: t('jobDefinitionList.triggerConfirm'),
          cancelButtonText: t('common.cancel'),
          inputValidator: (v: string) => {
            const text = v?.trim() || '{}'
            try {
              parseJsonSafe(text)
              return true
            } catch {
              return t('jobDefinitionList.triggerInvalidJson')
            }
          },
        },
      )
      payloadText = value?.trim() || '{}'
    } catch (error) {
      if (error === 'cancel' || error === 'close') return
      ElMessage.error(t('jobDefinitionList.triggerInvalidJson'))
      return
    }
    actingJobCode.value = row.jobCode
    try {
      const workflowDefinitionId = row.defaultWorkflowDefinitionId ?? 0
      const requestTenantId = tenant.tenantId
      const triggerPayload = parseJsonSafe(payloadText) as Record<string, unknown>
      const idempotencyKey =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `job-trigger-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
      const requestReceipt = await jobApi.trigger(
        workflowDefinitionId,
        requestTenantId,
        triggerPayload,
        idempotencyKey,
      )
      // 尽量通过幂等键取回本次触发的 traceId 与业务日，精确定位本次运行而不落到模糊 jobCode 列表
      const triggerStatus =
        workflowDefinitionId > 0
          ? await workflowApi
              .triggerStatus(workflowDefinitionId, requestTenantId, idempotencyKey)
              .catch(() => null)
          : null
      const traceId = triggerStatus?.traceId?.trim() || ''
      const bizDate = triggerStatus?.bizDate?.trim() || todayBusinessDate()
      const receiptSuffix =
        typeof requestReceipt === 'string' && requestReceipt.trim()
          ? ` (${requestReceipt.trim()})`
          : ''
      showCreateSuccess({
        title: t('jobDefinitionList.triggerSuccessTitle'),
        message: `${t('jobDefinitionList.triggerSuccessMessage', { code: row.jobCode })}${receiptSuffix}`,
        primary: {
          label: t('jobDefinitionList.triggerSuccessPrimary'),
          onClick: () => goInstances(row.jobCode, traceId ? { traceId } : { bizDate }),
        },
        secondary: { label: t('jobDefinitionList.triggerSuccessSecondary') },
      })
    } catch {
      // 错误 toast 由 API interceptor 统一展示；这里负责吞掉已处理异常，避免全局 unhandled rejection。
    } finally {
      actingJobCode.value = ''
    }
  }

  async function cloneRow(row: ConsoleJobDefinitionResponse) {
    try {
      await ElMessageBox.confirm(
        t('jobDefinitionList.cloneConfirmText', { code: row.jobCode }),
        t('jobDefinitionList.cloneConfirmTitle'),
        {
          type: 'info',
          confirmButtonText: t('common.confirm'),
          cancelButtonText: t('common.cancel'),
        },
      )
      // 后端 clone @NotBlank 要求 newJobCode;默认在原 code 加 `-copy-<ts>` 后缀
      // 后续 BE 出"重名校验失败回 409"再补 retry 流程。
      const timestamp = Date.now()
      const timestampText = timestamp.toString(36)
      const timestampSuffix = timestampText.slice(-6)
      const newJobCode = `${row.jobCode}-copy-${timestampSuffix}`
      await jobApi.clone(row.id, row.tenantId || tenant.tenantId, newJobCode)
      ElMessage.success(t('jobDefinitionList.cloneSuccess', { code: row.jobCode }))
      await refetch()
    } catch {
      /* cancel */
    }
  }

  function goDefinitionRuns(row: Pick<ConsoleJobDefinitionResponse, 'id' | 'tenantId'>) {
    void router.push({
      path: `/jobs/definitions/${row.id}`,
      query: { tenantId: row.tenantId || tenant.tenantId, tab: 'runs' },
    })
  }

  const { data: metaEnumsData } = useConsoleMetaEnumsQuery()
  const executionModeOptions = computed(() =>
    pickMetaEnumGroup(metaEnumsData.value, 'executionMode'),
  )

  /** 把 enum 值翻译为可读 label,优先 i18n key,缺则回退 BE label,再缺则原值。 */
  const { resolveEnumLabel } = useEnumLabel({ emptyText: '—', metaEnums: metaEnumsData })

  const {
    jdVisible,
    jdMode,
    editFormRef,
    editSaving,
    editingTenantId,
    editForm,
    createFormRef,
    createSaving,
    createForm,
    jdTitle,
    jdPill,
    editFormRules,
    createFormRules,
    onJdClose,
    onJdCancel,
    onJdSave,
    openCreate,
    openEdit,
  } = useJobDefinitionEditDrawer({
    route,
    router,
    getTenantId: () => tenant.tenantId,
    filters,
    page,
    canMutateConfig,
    canManageSystem,
    refetch,
    t,
  })

  const editingJobDefaultWorkflowId = computed(() => {
    if (jdMode.value !== 'edit') return null
    const code = jdTitle.value
    if (!code) return null
    return pageRows.value.find((r) => r.jobCode === code)?.defaultWorkflowDefinitionId ?? null
  })

  {
    const q = route.query
    if (q.jobCode) filters.jobCode = String(q.jobCode)
    if (q.action === 'create') {
      openCreate()
      void router.replace({ query: { ...route.query, action: undefined } })
    }
  }

  useTenantReload(() => {
    page.value = 1
    void loadMeta()
  })
</script>

<style scoped src="./JobDefinitionList.css"></style>
