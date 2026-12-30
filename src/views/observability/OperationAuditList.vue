<template>
  <component :is="embedded ? 'div' : PageContainer" :class="{ 'embedded-tab-pane': embedded }">
    <PageHeader v-if="!embedded">
      <template #actions>
        <RouterLink to="/observability/usage">
          <el-button :icon="ChartNoAxesCombined">{{
            t('page.observabilityUsage.title')
          }}</el-button>
        </RouterLink>
        <RouterLink to="/observability/audits">
          <el-button :icon="FileClock">
            {{ t('page.observabilityAudits.title') }}
          </el-button>
        </RouterLink>
      </template>
    </PageHeader>

    <SectionCard>
      <ProTable
        :data="rows"
        :loading="tableBlocking"
        :total="total"
        auto-fill-height
        v-model:page="page"
        v-model:page-size="pageSize"
        @change="load"
        :error="loadError"
        :on-retry="load"
        :has-active-filters="
          !!(
            filters.action.trim() ||
            filters.aggregateType ||
            filters.aggregateId.trim() ||
            filters.operatorId.trim() ||
            filters.result ||
            filters.traceId.trim() ||
            filters.startTime ||
            filters.endTime
          )
        "
        @reset="reset"
      >
        <template #query>
          <ListPageQueryBar
            :filter-busy="queryActionBusy"
            :refresh-busy="loading"
            :disabled="loading"
            @search="search"
            @reset="reset"
            @refresh="() => runRefresh(load)"
          >
            <template #prepend>
              <SavedFiltersMenu :handle="savedFilters" />
            </template>
            <el-form-item class="op-audit-action-item" :label="t('operationAuditList.actionLabel')">
              <el-input
                v-model="filters.action"
                clearable
                :placeholder="t('operationAuditList.actionPlaceholder')"
              />
            </el-form-item>
            <el-form-item
              class="op-audit-compact-item"
              :label="t('operationAuditList.aggregateTypeLabel')"
            >
              <el-select
                v-model="filters.aggregateType"
                clearable
                filterable
                :placeholder="t('operationAuditList.aggregateTypePlaceholder')"
              >
                <el-option
                  v-for="opt in aggregateTypeOptions"
                  :key="opt"
                  :label="formatAggregateType(opt)"
                  :value="opt"
                />
              </el-select>
            </el-form-item>
            <el-form-item class="op-audit-result-item" :label="t('operationAuditList.resultLabel')">
              <el-select
                v-model="filters.result"
                clearable
                :placeholder="t('operationAuditList.resultPlaceholder')"
              >
                <el-option :label="t('enum.operationResult.SUCCESS')" value="SUCCESS" />
                <el-option :label="t('enum.operationResult.FAILED')" value="FAILED" />
              </el-select>
            </el-form-item>
            <el-form-item
              class="op-audit-compact-item"
              :label="t('operationAuditList.operatorLabel')"
            >
              <el-input
                v-model="filters.operatorId"
                clearable
                :placeholder="t('operationAuditList.operatorPlaceholder')"
              />
            </el-form-item>
            <el-form-item class="op-audit-trace-item" :label="t('operationAuditList.traceLabel')">
              <el-input
                v-model="filters.traceId"
                clearable
                :placeholder="t('operationAuditList.tracePlaceholder')"
              />
            </el-form-item>
            <el-form-item
              class="op-audit-time-item"
              :label="t('operationAuditList.timeRangeLabel')"
            >
              <DateRangePresetPicker
                v-model="timeRange"
                type="datetimerange"
                default-preset="7d"
                hide-preset-select
              />
            </el-form-item>
          </ListPageQueryBar>
        </template>

        <DatetimeColumn prop="createdAt" :label="t('operationAuditList.colTime')" :width="172" />
        <el-table-column
          prop="action"
          :label="t('operationAuditList.colAction')"
          :width="COL_WIDTH.STATUS_LG"
        >
          <template #default="{ row }">
            <el-tooltip
              v-if="row.action"
              :content="String(row.action)"
              placement="top"
              :show-after="200"
            >
              <el-tag
                :type="actionTagType(row as OperationAuditResponse)"
                size="small"
                effect="plain"
                class="op-audit-action-tag"
              >
                {{ formatAuditAction(row.action) }}
              </el-tag>
            </el-tooltip>
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="aggregateId"
          :label="t('operationAuditList.colAggregateId')"
          min-width="120"
        >
          <template #default="{ row }">
            <span class="cell-inline-pair">
              <CopyableText
                v-if="row.aggregateId && row.aggregateId !== '-'"
                :text="String(row.aggregateId)"
              />
              <span v-else-if="row.aggregateType" class="cell-inline-pair__sub">{{
                formatAggregateType(row.aggregateType)
              }}</span>
              <span v-else class="cell-empty">—</span>
              <span
                v-if="row.aggregateId && row.aggregateId !== '-' && row.aggregateType"
                class="cell-inline-pair__sub"
                :title="String(row.aggregateType)"
                >· {{ formatAggregateType(row.aggregateType) }}</span
              >
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="operatorId" :label="t('operationAuditList.colOperator')" width="132">
          <template #default="{ row }">
            <span v-if="row.operatorId" class="cell-inline-pair">
              <CopyableText :text="String(row.operatorId)" :copyable="false" />
              <span
                v-if="row.operatorRole"
                class="cell-inline-pair__sub"
                :title="String(row.operatorRole)"
                >· {{ formatOperatorRole(row.operatorRole) }}</span
              >
            </span>
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="result"
          :label="t('operationAuditList.colResult')"
          width="74"
          align="center"
        >
          <template #default="{ row }">
            <el-tag :type="row.result === 'SUCCESS' ? 'success' : 'danger'" size="small">
              {{
                te(`enum.operationResult.${row.result}`)
                  ? t(`enum.operationResult.${row.result}`)
                  : row.result
              }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column
          v-if="!isCompact"
          prop="traceId"
          :label="t('operationAuditList.colTrace')"
          width="132"
        >
          <template #default="{ row }">
            <span v-if="row.traceId" class="trace-value">
              <RouterLink
                class="trace-link"
                :to="{ path: '/observability/trace', query: { traceId: row.traceId } }"
              >
                {{ row.traceId }}
              </RouterLink>
              <CopyableText :text="row.traceId" icon-only />
            </span>
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column prop="params" :label="t('operationAuditList.colParams')" min-width="120">
          <template #default="{ row }">
            <JsonPreviewPopover v-if="row.params" :data="row.params" />
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="errorMessage"
          :label="t('operationAuditList.colError')"
          min-width="100"
        >
          <template #default="{ row }">
            <span v-if="row.errorCode || row.errorMessage" class="error-cell">
              <CopyableText
                :text="`${row.errorCode ? `[${row.errorCode}] ` : ''}${row.errorMessage || ''}`"
                :copyable="false"
              />
            </span>
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>
      </ProTable>
    </SectionCard>
  </component>
</template>

<script setup lang="ts">
  defineProps<{ embedded?: boolean }>()
  import { computed, onActivated, reactive, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { RouterLink, useRoute, useRouter } from 'vue-router'
  import { ChartNoAxesCombined, FileClock } from '@lucide/vue'
  import { getActivePinia } from 'pinia'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantStore } from '@/stores/tenant'
  import { useRouteOwnership } from '@/composables/useRouteOwnership'
  import { useSavedFilters } from '@/composables/useSavedFilters'
  import SavedFiltersMenu from '@/components/table/SavedFiltersMenu.vue'
  import { useResponsive } from '@/composables/useResponsive'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { usePagedList } from '@/composables/usePagedList'
  import { queryOperationAudits, type OperationAuditResponse } from '@/api/operationAudits'
  import PageContainer from '@/components/common/PageContainer.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import DateRangePresetPicker from '@/components/common/DateRangePresetPicker.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import DatetimeColumn from '@/components/common/DatetimeColumn.vue'
  import JsonPreviewPopover from '@/components/common/JsonPreviewPopover.vue'
  import { authorityRoleLabelKeyMap, type AuthorityRole } from '@/constants/role'
  import { COL_WIDTH } from '@/constants/tableColumns'
  import { usageMetricLabel } from './usageMetricCatalog'
  import { readQueryText } from '@/utils/queryValue'

  const { t, te } = useI18n({ useScope: 'global' })

  const AGGREGATE_DOMAIN_KEY_MAP: Record<string, string> = {
    alert: 'usageSummary.metricDomains.alert',
    approval: 'usageSummary.metricDomains.approval',
    job_instance: 'usageSummary.metricDomains.instance',
    job_partition: 'usageSummary.metricDomains.partition',
    outbox: 'usageSummary.metricDomains.outbox',
    auth: 'usageSummary.metricDomains.auth',
    api_key: 'usageSummary.metricDomains.apiKey',
    alert_routing: 'usageSummary.metricDomains.alertRouting',
    tenant: 'usageSummary.metricDomains.tenant',
    scheduler: 'usageSummary.metricDomains.scheduler',
    user: 'usageSummary.metricDomains.user',
    workflow_run: 'usageSummary.metricDomains.workflowRun',
    worker: 'nav.workersManagement',
    config_release: 'page.configReleases.title',
    NOTIFICATION_DELIVERY: 'notificationManagement.tabDeliveryLogs',
  }

  function formatAuditAction(raw?: string | null): string {
    const code = String(raw ?? '').trim()
    if (!code) return '—'
    const normalized = `operation.${code.toLowerCase()}`
    const translated = usageMetricLabel(normalized, t)
    return translated !== normalized ? translated : code
  }

  function actionTagType(row: OperationAuditResponse): 'danger' | 'warning' | 'primary' | 'info' {
    if (row.result === 'FAILED') return 'danger'
    const lower = String(row.action ?? '').toLowerCase()
    if (/(delete|suspend|terminate|pause|reject|revoke|disable)/.test(lower)) return 'warning'
    if (/(create|approve|activate|enable|resume|submit|retry|clone)/.test(lower)) return 'primary'
    return 'info'
  }

  function formatAggregateType(raw?: string | null): string {
    const code = String(raw ?? '').trim()
    if (!code) return '—'
    const key = AGGREGATE_DOMAIN_KEY_MAP[code] ?? AGGREGATE_DOMAIN_KEY_MAP[code.toLowerCase()]
    return key && te(key) ? t(key) : code
  }

  function formatOperatorRole(raw?: string | null): string {
    const role = String(raw ?? '').trim() as AuthorityRole
    const key = authorityRoleLabelKeyMap[role]
    return key && te(key) ? t(key) : String(raw ?? '')
  }

  const tenant = useTenantStore()
  const auth = getActivePinia() ? useAuthStore() : null
  const { isCompact } = useResponsive()
  interface OperationAuditQuery {
    action: string
    aggregateType: string
    aggregateId: string
    operatorId: string
    result: string
    traceId: string
    startTime: string
    endTime: string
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
  } = usePagedList<OperationAuditResponse, OperationAuditQuery>({
    initialQuery: {
      action: '',
      aggregateType: '',
      aggregateId: '',
      operatorId: '',
      result: '',
      traceId: '',
      startTime: '',
      endTime: '',
    },
    initialPageSize: 15,
  })
  const {
    filterBusy: queryActionBusy,
    tableBlocking,
    runSearch,
    runReset,
    runRefresh,
  } = useListFilterFeedback(loading)

  const timeRange = ref<[string, string] | null>(null)

  // 聚合类型与后端操作审计写入保持一致。
  const aggregateTypeOptions = [
    'alert',
    'approval',
    'job_instance',
    'job_partition',
    'worker',
    'outbox',
    'auth',
    'api_key',
    'alert_routing',
    'config_release',
    'tenant',
    'NOTIFICATION_DELIVERY',
  ]

  const route = useRoute()
  const router = useRouter()
  const { isOwnedRouteActive, isOwnedActive } = useRouteOwnership(route, '/observability/audit')
  const filters = reactive({
    action: '',
    aggregateType: readQueryText(route.query.aggregateType),
    aggregateId: readQueryText(route.query.aggregateId),
    operatorId: '',
    result: '',
    traceId: readQueryText(route.query.traceId),
    startTime: '',
    endTime: '',
  })

  async function load() {
    // 与原有筛选直接生效行为保持一致：每次请求前冻结当前筛选
    setQuery({ ...filters })
    return loadPaged(
      (ctx) =>
        queryOperationAudits({
          tenantId: ctx.tenantId,
          action: ctx.query.action.trim() || undefined,
          aggregateType: ctx.query.aggregateType || undefined,
          aggregateId: ctx.query.aggregateId.trim() || undefined,
          operatorId: ctx.query.operatorId.trim() || undefined,
          result: (ctx.query.result as 'SUCCESS' | 'FAILED' | '') || undefined,
          traceId: ctx.query.traceId.trim() || undefined,
          startTime: ctx.query.startTime || undefined,
          endTime: ctx.query.endTime || undefined,
          pageNo: ctx.pageNo,
          pageSize: ctx.pageSize,
        }),
      (resp) => {
        rows.value = resp.items ?? []
        total.value = resp.total ?? 0
      },
    )
  }

  function search() {
    return runSearch(() => {
      resetPage()
      return load()
    })
  }

  const savedFilters = useSavedFilters({
    pageKey: 'operation-audits',
    userId: () => auth?.userInfo?.userId,
    tenantId: () => tenant.tenantId,
    getCurrent: () => ({
      action: filters.action,
      aggregateType: filters.aggregateType,
      aggregateId: filters.aggregateId,
      operatorId: filters.operatorId,
      result: filters.result,
      traceId: filters.traceId,
      timeRange: timeRange.value,
    }),
    apply: (snap) => {
      filters.action = snap.action ?? ''
      filters.aggregateType = snap.aggregateType ?? ''
      filters.aggregateId = snap.aggregateId ?? ''
      filters.operatorId = snap.operatorId ?? ''
      filters.result = snap.result ?? ''
      filters.traceId = snap.traceId ?? ''
      timeRange.value = Array.isArray(snap.timeRange) ? snap.timeRange : null
      filters.startTime = timeRange.value?.[0] ?? ''
      filters.endTime = timeRange.value?.[1] ?? ''
      void search()
    },
  })

  function reset() {
    return runReset(() => {
      filters.action = ''
      filters.aggregateType = ''
      filters.aggregateId = ''
      filters.operatorId = ''
      filters.result = ''
      filters.traceId = ''
      filters.startTime = ''
      filters.endTime = ''
      timeRange.value = null
      lastRouteQuery.traceId = ''
      lastRouteQuery.aggregateType = ''
      lastRouteQuery.aggregateId = ''
      if (isOwnedRouteActive() && typeof router?.replace === 'function') {
        const hasContextQuery =
          route.query.aggregateId !== undefined ||
          route.query.aggregateType !== undefined ||
          route.query.traceId !== undefined
        if (hasContextQuery) {
          const nextQuery = { ...route.query }
          delete nextQuery.aggregateId
          delete nextQuery.aggregateType
          delete nextQuery.traceId
          void router.replace({ query: nextQuery })
        }
      }
      resetPage()
      return load()
    })
  }

  watch(timeRange, (value) => {
    filters.startTime = value?.[0] ?? ''
    filters.endTime = value?.[1] ?? ''
  })

  const lastRouteQuery = {
    traceId: readQueryText(route.query.traceId),
    aggregateType: readQueryText(route.query.aggregateType),
    aggregateId: readQueryText(route.query.aggregateId),
  }

  function syncContextFromRoute() {
    if (!isOwnedRouteActive()) return
    if (tenant.tenantSwitching || tenant.tenantSwitchError) return
    const nextTrace = readQueryText(route.query.traceId)
    const nextAggregateType = readQueryText(route.query.aggregateType)
    const nextAggregateId = readQueryText(route.query.aggregateId)
    let changed = false
    if (nextTrace !== lastRouteQuery.traceId) {
      lastRouteQuery.traceId = nextTrace
      if (filters.traceId !== nextTrace) {
        filters.traceId = nextTrace
        changed = true
      }
    }
    if (nextAggregateType !== lastRouteQuery.aggregateType) {
      lastRouteQuery.aggregateType = nextAggregateType
      if (filters.aggregateType !== nextAggregateType) {
        filters.aggregateType = nextAggregateType
        changed = true
      }
    }
    if (nextAggregateId !== lastRouteQuery.aggregateId) {
      lastRouteQuery.aggregateId = nextAggregateId
      if (filters.aggregateId !== nextAggregateId) {
        filters.aggregateId = nextAggregateId
        changed = true
      }
    }
    if (!changed) return
    resetPage()
    void load()
  }

  onActivated(syncContextFromRoute)
  watch(
    [
      isOwnedActive,
      () => route.query.traceId,
      () => route.query.aggregateType,
      () => route.query.aggregateId,
    ],
    syncContextFromRoute,
  )

  let loadedTenantId = ''
  function reloadForTenant() {
    const currentTenantId = tenant.tenantId
    if (loadedTenantId && currentTenantId && loadedTenantId !== currentTenantId) {
      // 切换租户时同步清除原租户对象筛选条件，保留首次挂载时的深链参数
      const nextAggregateId = readQueryText(route.query.aggregateId)
      const nextTraceId = readQueryText(route.query.traceId)
      filters.aggregateId = nextAggregateId
      filters.traceId = nextTraceId
      lastRouteQuery.aggregateId = nextAggregateId
      lastRouteQuery.traceId = nextTraceId
      resetPage()
    }
    loadedTenantId = currentTenantId
    return load()
  }

  useTenantReload(reloadForTenant)
</script>

<style scoped>
  .trace-value {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }

  .trace-value > .trace-link {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .operator-cell {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    max-width: 100%;
    min-width: 0;
  }
  .operator-cell > :deep(.copyable-text) {
    flex: 0 1 auto;
    min-width: 0;
  }
  .operator-role {
    flex-shrink: 0;
    color: var(--color-text-tertiary);
    font-size: 12px;
    white-space: nowrap;
  }
  .trace-link {
    color: var(--color-primary-text);
    text-decoration: none;
    transition: color var(--motion-duration-fast) var(--motion-ease-standard);
  }
  .trace-link:hover {
    text-decoration: underline;
  }
  .params-cell {
    font-family: var(--font-mono);
    font-size: 12px;
    color: var(--color-text-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    display: inline-block;
    max-width: 100%;
  }
  .error-cell {
    color: var(--color-danger-text);
    font-size: 12px;
  }
  .muted {
    color: var(--color-text-tertiary);
  }
  .op-audit-action-tag {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  /* 紧凑流体宽度：1920 宽屏 6 个筛选条件与按钮单行对齐，窄屏自动优雅换行 */
  .op-audit-action-item {
    --query-field-width: clamp(140px, 10.5cqi, 176px);
  }
  .op-audit-compact-item {
    --query-field-width: clamp(108px, 8cqi, 128px);
  }
  .op-audit-trace-item {
    --query-field-width: clamp(148px, 11cqi, 184px);
  }
  .op-audit-result-item {
    --query-field-width: clamp(88px, 6.5cqi, 104px);
  }
  .op-audit-time-item {
    --query-dr-datetime-range-only-w: clamp(248px, 18cqi, 286px);
  }
</style>
