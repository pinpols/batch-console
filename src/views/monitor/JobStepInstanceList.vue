<template>
  <PageContainer>
    <section class="workspace-card">
      <div class="workspace-card__body">
        <ProTable
          auto-fill-height
          :data="rows"
          :loading="loading"
          :total="total"
          v-model:page="page"
          v-model:page-size="pageSize"
          @change="slicePage"
          :error="loadError"
          :on-retry="load"
          :has-active-filters="!!(filterInstanceId.trim() || filterStepStatus)"
          @reset="onQueryReset"
        >
          <template #query>
            <ListPageQueryBar
              :filter-busy="queryActionBusy"
              :refresh-busy="loading"
              @search="onQuerySearch"
              @reset="onQueryReset"
              @refresh="onQueryRefresh"
            >
              <el-form-item :label="t('monitor.stepInstanceIdLabel')">
                <el-input
                  class="query-w-160"
                  v-model="filterInstanceId"
                  clearable
                  :placeholder="t('monitor.stepInstanceIdPlaceholder')"
                />
              </el-form-item>
              <el-form-item :label="t('monitor.stepStatusLabel')">
                <MetaSelect
                  class="query-w-200"
                  v-model="filterStepStatus"
                  clearable
                  filterable
                  enum-key="partitionStatus"
                  :placeholder="t('monitor.stepStatusPlaceholder')"
                  :options="stepStatusOptions"
                />
              </el-form-item>
            </ListPageQueryBar>
            <el-alert
              v-if="validationError"
              :title="validationError"
              type="warning"
              :closable="false"
              show-icon
            />
          </template>
          <el-table-column prop="jobInstanceId" :label="t('monitor.stepColInstanceId')" width="124">
            <template #default="{ row }">
              <CopyableText :text="String(row.jobInstanceId)" :copyable="false">
                <router-link class="cell-link" :to="`/monitor/job-instances/${row.jobInstanceId}`">
                  {{ row.jobInstanceId }}
                </router-link>
              </CopyableText>
            </template>
          </el-table-column>
          <el-table-column :label="t('monitor.stepColStep')" min-width="148">
            <template #default="{ row }">
              <span class="cell-inline-pair">
                <CopyableText
                  v-if="row.stepCode"
                  class="cell-inline-pair__main"
                  :text="String(row.stepCode)"
                />
                <span v-else class="cell-inline-pair__main">{{ row.stepCode }}</span>
                <span v-if="row.stepType" class="cell-inline-pair__sub">· {{ row.stepType }}</span>
              </span>
            </template>
          </el-table-column>
          <el-table-column prop="stepStatus" :label="t('monitor.stepColStatus')" width="120">
            <template #default="{ row }">
              <StatusTag :value="String(row.stepStatus ?? '')" category="partition" />
            </template>
          </el-table-column>
          <el-table-column
            prop="retryCount"
            :label="t('monitor.stepColRetry')"
            width="64"
            align="right"
          />
          <el-table-column
            :label="`${t('monitor.stepColStarted')} / ${t('monitor.stepColFinished')}`"
            width="244"
          >
            <template #default="{ row }">
              <span class="cell-inline-pair">
                <span class="cell-inline-pair__main"><DatetimeText :value="row.startedAt" /></span>
                <span v-if="row.finishedAt" class="cell-inline-pair__sub"
                  >~ <DatetimeText :value="row.finishedAt"
                /></span>
              </span>
            </template>
          </el-table-column>
          <el-table-column :label="t('monitor.stepColError')" min-width="280" show-overflow-tooltip>
            <template #default="{ row }">
              <ErrorDetailsText :code="row.errorCode" :message="row.errorMessage" />
            </template>
          </el-table-column>
        </ProTable>
      </div>
    </section>
  </PageContainer>
</template>

<script setup lang="ts">
  import CopyableText from '@/components/common/CopyableText.vue'
  import ErrorDetailsText from '@/components/common/ErrorDetailsText.vue'
  import { computed, onActivated, ref, watch } from 'vue'
  import { useRoute } from 'vue-router'
  import { useI18n } from 'vue-i18n'

  const { t } = useI18n({ useScope: 'global' })
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { usePagedList } from '@/composables/usePagedList'
  import { queryJobStepInstancePage } from '@/api/jobStepInstances'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useRouteOwnership } from '@/composables/useRouteOwnership'
  import { useTenantStore } from '@/stores/tenant'
  import { readQueryText } from '@/utils/queryValue'
  import PageContainer from '@/components/common/PageContainer.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import DatetimeText from '@/components/common/DatetimeText.vue'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import type { ConsoleJobStepInstanceResponse } from '@/types/console-api'
  import { trimmedText } from '@/utils/trimmedText'

  const route = useRoute()
  const tenant = useTenantStore()
  const { isOwnedRouteActive, isOwnedActive } = useRouteOwnership(route, '/monitor/job-steps')
  const validationError = ref('')
  const filterInstanceId = ref('')
  const filterStepStatus = ref('')
  interface JobStepQuery {
    jobInstanceId: string
    stepStatus: string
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
  } = usePagedList<ConsoleJobStepInstanceResponse, JobStepQuery>({
    initialQuery: { jobInstanceId: '', stepStatus: '' },
    initialPageSize: 15,
  })
  const {
    filterBusy: queryActionBusy,
    runSearch,
    runReset,
    runRefresh,
  } = useListFilterFeedback(loading)
  const { data: metaEnums } = useConsoleMetaEnumsQuery()

  const stepStatusOptions = computed(() => pickMetaEnumGroup(metaEnums.value, 'partitionStatus'))

  function slicePage() {
    void load()
  }

  function onQuerySearch() {
    if (readInstanceId() === null) return load()
    return runSearch(() => {
      resetPage()
      return load()
    })
  }

  function onQueryReset() {
    return runReset(() => {
      filterInstanceId.value = ''
      filterStepStatus.value = ''
      resetPage()
      return load()
    })
  }

  function onQueryRefresh() {
    if (readInstanceId() === null) return load()
    return runRefresh(load)
  }

  // Long 查询参数保留十进制原文，避免转换为 Number 时丢失精度。
  function readInstanceId(): string | undefined | null {
    const text = filterInstanceId.value.trim()
    if (!text) return undefined
    if (!/^\d+$/.test(text)) return null
    const id = BigInt(text)
    return id > 0n && id <= 9223372036854775807n ? text : null
  }

  async function load(): Promise<boolean> {
    const jobInstanceId = readInstanceId()
    if (jobInstanceId === null) {
      loadError.value = null
      validationError.value = t('monitor.stepInvalidInstanceId')
      return false
    }
    validationError.value = ''
    setQuery({
      jobInstanceId: jobInstanceId ?? '',
      stepStatus: trimmedText(filterStepStatus.value),
    })
    return loadPaged(
      (ctx) =>
        queryJobStepInstancePage({
          tenantId: ctx.tenantId,
          pageNo: ctx.pageNo,
          pageSize: ctx.pageSize,
          jobInstanceId: ctx.query.jobInstanceId || undefined,
          stepStatus: ctx.query.stepStatus || undefined,
        }),
      (result) => {
        rows.value = result.items ?? []
        total.value = result.total ?? 0
      },
    )
  }

  function readRouteInstanceId(): string {
    // 深链参数以 jobInstanceId 为准；instanceId 是作业运行列表早期使用的名字，继续兼容
    return readQueryText(route.query.jobInstanceId) || readQueryText(route.query.instanceId)
  }

  let lastRouteInstanceId = readRouteInstanceId()
  if (lastRouteInstanceId) filterInstanceId.value = lastRouteInstanceId

  function syncContextFromRoute() {
    if (!isOwnedRouteActive()) return
    const nextInstanceId = readRouteInstanceId()
    if (nextInstanceId === lastRouteInstanceId) return
    lastRouteInstanceId = nextInstanceId
    filterInstanceId.value = nextInstanceId
    resetPage()
    // 租户切换阶段路由先清理旧对象参数，交由 useTenantReload 在权限就绪后统一加载一次
    if (tenant.tenantSwitching || Boolean(tenant.tenantSwitchError)) return
    void load()
  }

  onActivated(syncContextFromRoute)
  watch(
    () => [isOwnedActive.value, route.query.jobInstanceId, route.query.instanceId],
    syncContextFromRoute,
  )

  let lastLoadedTenantId = ''
  useTenantReload(() => {
    const tenantChanged = Boolean(lastLoadedTenantId) && lastLoadedTenantId !== tenant.tenantId
    lastLoadedTenantId = tenant.tenantId
    if (tenantChanged) {
      filterInstanceId.value = ''
      lastRouteInstanceId = ''
      resetPage()
    }
    return load()
  })
</script>

<style scoped>
  .cell-stack {
    display: flex;
    align-items: baseline;
    gap: 6px;
    min-width: 0;
    white-space: nowrap;
  }

  .cell-sub {
    color: var(--color-text-tertiary);
    font-size: 12px;
    flex-shrink: 0;
  }
</style>
