<template>
  <component :is="embedded ? 'div' : PageContainer" :class="{ 'embedded-tab-pane': embedded }">
    <PageHeader
      v-if="!embedded"
      :title="t('monitor.partitionTitle')"
      :description="t('monitor.partitionDescription', { id: instanceId })"
    >
      <template #actions>
        <el-button
          type="primary"
          :icon="Refresh"
          :loading="loading || refresh.loading.value"
          @click="refresh.run(refreshLoad)"
        >
          {{ t('monitor.partitionRefresh') }}
        </el-button>
      </template>
    </PageHeader>

    <SectionCard :class="{ 'workspace-card': !embedded }">
      <div :class="{ 'workspace-card__body': !embedded }">
        <el-alert
          v-if="loadError"
          :title="userErrorMessage(loadError)"
          type="error"
          :closable="false"
        />
        <ListPageQueryBar
          :filter-busy="filterBusy"
          :refresh-busy="loading"
          @search="applyFilter"
          @reset="resetFilter"
          @refresh="() => runRefresh(load)"
        >
          <el-form-item :label="t('monitor.partitionStatusLabel')">
            <MetaSelect
              class="query-w-200"
              v-model="filterDraft.partitionStatus"
              clearable
              filterable
              enum-key="partitionStatus"
              :placeholder="t('monitor.partitionStatusPlaceholder')"
              :options="partitionStatusOptions"
            />
          </el-form-item>
        </ListPageQueryBar>
        <el-table
          v-loading="loading"
          :data="rows"
          stripe
          border
          size="small"
          :empty-text="t('common.noData')"
          :class="['console-table', { 'detail-table': embedded }]"
        >
          <template #empty>
            <EmptyState
              :variant="filterApplied.partitionStatus ? 'filter-empty' : 'empty'"
              :description="t('common.noData')"
              :image-size="72"
            >
              <template v-if="filterApplied.partitionStatus" #action>
                <el-button plain @click="resetFilter">{{ t('common.reset') }}</el-button>
              </template>
            </EmptyState>
          </template>
          <el-table-column :label="t('monitor.partColNo')" width="78">
            <template #default="{ row }">
              <div class="cell-stack">
                <span class="mono">#{{ row.partitionNo }}</span>
                <span v-if="row.jobInstanceId" class="cell-sub mono">#{{ row.jobInstanceId }}</span>
              </div>
            </template>
          </el-table-column>
          <el-table-column :label="t('monitor.partColKeyPair')" min-width="148">
            <template #default="{ row }">
              <div class="cell-stack">
                <CopyableText
                  v-if="row.partitionKey"
                  :text="String(row.partitionKey)"
                  :copyable="false"
                />
                <span v-else class="cell-empty">—</span>
                <span v-if="row.businessKey" class="cell-sub" :title="String(row.businessKey)">
                  {{ row.businessKey }}
                </span>
              </div>
            </template>
          </el-table-column>
          <el-table-column prop="partitionStatus" :label="t('monitor.partColStatus')" width="120">
            <template #default="{ row }">
              <div class="cell-stack">
                <StatusTag :value="String(row.partitionStatus ?? '')" category="partition" />
                <span v-if="row.retryCount" class="cell-sub"
                  >{{ t('monitor.partColRetry') }} {{ row.retryCount }}</span
                >
              </div>
            </template>
          </el-table-column>
          <el-table-column :label="t('monitor.partColWorkerPair')" width="132">
            <template #default="{ row }">
              <div class="cell-stack">
                <CopyableText
                  v-if="row.workerCode"
                  :text="String(row.workerCode)"
                  :copy-on-click="false"
                >
                  <router-link
                    class="cell-link"
                    :to="`/workers/management?workerCode=${row.workerCode}`"
                  >
                    {{ row.workerCode }}
                  </router-link>
                </CopyableText>
                <span v-else class="cell-empty">—</span>
                <span v-if="row.workerGroup" class="cell-sub" :title="String(row.workerGroup)">
                  {{ row.workerGroup }}
                </span>
              </div>
            </template>
          </el-table-column>
          <el-table-column :label="t('monitor.partColError')" min-width="148">
            <template #default="{ row }">
              <CopyableText
                v-if="row.errorCode || row.errorMessage"
                :text="`${row.errorCode ? `[${row.errorCode}]` : ''}${row.errorMessage || ''}`"
                :copyable="false"
              >
                <span v-if="row.errorCode" class="mono">[{{ row.errorCode }}]</span>
                <span v-if="row.errorMessage">{{ row.errorMessage }}</span>
              </CopyableText>
              <span v-else class="cell-empty">—</span>
            </template>
          </el-table-column>
          <el-table-column :label="t('monitor.partColTimeRange')" width="168">
            <template #default="{ row }">
              <div v-if="row.startedAt || row.finishedAt" class="cell-range">
                <span><DatetimeText :value="row.startedAt" /></span>
                <span class="cell-range__sub"><DatetimeText :value="row.finishedAt" /></span>
              </div>
              <span v-else class="cell-empty">—</span>
            </template>
          </el-table-column>
          <el-table-column
            :label="t('monitor.partColActions')"
            :width="partitionActionColumnWidth"
            :fixed="isMobile ? false : 'right'"
          >
            <template #default="{ row }">
              <div class="table-actions">
                <RowActions :actions="partitionRowActions(row as ConsoleJobPartitionResponse)" />
              </div>
            </template>
          </el-table-column>
        </el-table>
        <TablePagerBar
          :page="page"
          :page-size="pageSize"
          :total="total"
          @update:page="onPageChange"
          @update:page-size="onPageSizeChange"
        />
      </div>
    </SectionCard>
  </component>
</template>

<script setup lang="ts">
  import { computed, ref, watch, reactive } from 'vue'
  import { useRoute } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import { RefreshCw as Refresh } from '@lucide/vue'
  import { useRefreshAction } from '@/composables/useRefreshAction'
  import { userErrorMessage } from '@/utils/userErrorMessage'

  const refresh = useRefreshAction()

  const { t } = useI18n({ useScope: 'global' })
  import { instanceApi } from '@/api/instance'
  import { queryPartitionsPaged, type ConsoleJobPartitionResponse } from '@/api/queries/partitions'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { usePagedList } from '@/composables/usePagedList'
  import { usePermission } from '@/composables/usePermission'
  import { useAuthStore } from '@/stores/auth'
  import PageContainer from '@/components/common/PageContainer.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import DatetimeText from '@/components/common/DatetimeText.vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import { estimateRowActionsColumnWidthForLabels } from '@/components/common/rowActions'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useResponsive } from '@/composables/useResponsive'

  const props = defineProps<{
    embedded?: boolean
    jobInstanceId?: number
  }>()

  const route = useRoute()
  const tenant = useTenantStore()
  const auth = useAuthStore()
  const { canWriteSystem } = usePermission()
  const { isMobile } = useResponsive()
  const actionScope = useTenantRequestScope()
  interface PartitionQuery {
    instanceId: number
    partitionStatus: string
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
    changePageSize,
    load: loadPaged,
    invalidate: invalidatePaged,
  } = usePagedList<ConsoleJobPartitionResponse, PartitionQuery>({
    initialQuery: { instanceId: 0, partitionStatus: '' },
  })
  const { filterBusy, runSearch, runReset, runRefresh } = useListFilterFeedback(loading)

  const instanceId = computed(() =>
    typeof props.jobInstanceId === 'number' && props.jobInstanceId > 0
      ? props.jobInstanceId
      : Number(route.params.id),
  )

  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  const partitionStatusOptions = computed(() =>
    pickMetaEnumGroup(metaEnums.value, 'partitionStatus'),
  )

  const filterDraft = reactive({ partitionStatus: '' })
  const filterApplied = reactive({ partitionStatus: '' })

  async function load(): Promise<boolean> {
    const requestedInstance = instanceId.value
    if (!Number.isSafeInteger(requestedInstance) || requestedInstance <= 0) return false
    setQuery({ instanceId: requestedInstance, partitionStatus: filterApplied.partitionStatus })
    return loadPaged(
      (ctx) =>
        queryPartitionsPaged({
          tenantId: ctx.tenantId,
          jobInstanceId: ctx.query.instanceId,
          partitionStatus: ctx.query.partitionStatus,
          page: ctx.pageNo,
          pageSize: ctx.pageSize,
        }),
      (pr) => {
        rows.value = pr.records
        total.value = pr.total
      },
    )
  }

  async function loadForNavigation() {
    try {
      await load()
    } catch {
      // 被动加载失败已由页面错误态呈现，主动查询仍传播失败以避免成功提示。
    }
  }

  async function refreshLoad(): Promise<void> {
    await load()
  }

  function applyFilter() {
    return runSearch(async () => {
      filterApplied.partitionStatus = filterDraft.partitionStatus
      resetPage()
      await load()
    })
  }

  function resetFilter() {
    return runReset(async () => {
      filterDraft.partitionStatus = ''
      filterApplied.partitionStatus = ''
      resetPage()
      await load()
    })
  }

  function onPageChange(p: number) {
    page.value = p
    void loadForNavigation()
  }

  function onPageSizeChange(size: number) {
    changePageSize(size)
    void loadForNavigation()
  }

  /** 不能把离开实例前的确认应用到新页面或新租户。 */
  function capturePartitionAction(row: ConsoleJobPartitionResponse) {
    const scope = actionScope.begin()
    const requestedInstance = instanceId.value
    const operator = auth.userInfo?.username ?? auth.userInfo?.userId
    const isCurrent = () =>
      actionScope.isCurrent(scope) &&
      requestedInstance === instanceId.value &&
      operator === (auth.userInfo?.username ?? auth.userInfo?.userId) &&
      canWriteSystem.value &&
      (!row.tenantId || row.tenantId === scope.tenantId) &&
      rows.value.some((current) => current.id === row.id)
    return { tenantId: scope.tenantId, isCurrent }
  }

  watch(
    [instanceId, () => tenant.tenantId],
    () => {
      invalidatePaged()
      actionScope.begin()
      rows.value = []
      total.value = 0
      resetPage()
      loading.value = false
      loadError.value = null
    },
    { flush: 'sync' },
  )

  async function cancelPartition(row: ConsoleJobPartitionResponse) {
    const context = capturePartitionAction(row)
    if (!context.isCurrent()) return
    try {
      await confirmDanger({
        verb: t('monitor.partActionCancel'),
        target: `${t('monitor.partitionTitle')} #${row.id}`,
        confirmButtonText: t('common.confirm'),
        cancelButtonText: t('common.cancel'),
      })
      if (!context.isCurrent()) return
      await instanceApi.cancelPartition(row.id, context.tenantId)
      if (!context.isCurrent()) return
      ElMessage.success(t('monitor.partCanceled'))
      await load()
    } catch {
      /* cancel */
    }
  }

  async function retryPartition(row: ConsoleJobPartitionResponse) {
    const context = capturePartitionAction(row)
    if (!context.isCurrent()) return
    try {
      await ElMessageBox.confirm(
        t('monitor.partRetryConfirmText', { id: row.id }),
        t('monitor.partRetryConfirmTitle'),
        {
          type: 'warning',
          confirmButtonText: t('common.confirm'),
          cancelButtonText: t('common.cancel'),
        },
      )
      if (!context.isCurrent()) return
      await instanceApi.retryPartition(row.id, context.tenantId)
      if (!context.isCurrent()) return
      ElMessage.success(t('monitor.partRetrySuccess'))
      await load()
    } catch {
      /* cancel */
    }
  }

  const partitionActionColumnWidth = computed(() =>
    estimateRowActionsColumnWidthForLabels(
      [t('monitor.partActionRetry'), t('monitor.partActionCancel')],
      {
        minWidth: 176,
        moreLabel: t('rowActions.more'),
      },
    ),
  )

  function partitionRowActions(row: ConsoleJobPartitionResponse): RowAction[] {
    return [
      {
        key: 'retry',
        label: t('monitor.partActionRetry'),
        disabled: !canWriteSystem.value,
        primary: true,
        onClick: () => retryPartition(row),
      },
      {
        key: 'cancel',
        label: t('monitor.partActionCancel'),
        disabled: !canWriteSystem.value,
        danger: true,
        divided: true,
        onClick: () => cancelPartition(row),
      },
    ]
  }

  useTenantReload(load)

  watch(
    instanceId,
    () => {
      void loadForNavigation()
    },
    { flush: 'sync' },
  )
</script>
