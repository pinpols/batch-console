<template>
  <div class="catch-up-tab">
    <ProTable
      :data="rows"
      :loading="tableBlocking"
      :total="total"
      auto-fill-height
      v-model:page="page"
      v-model:page-size="pageSize"
      @change="load"
      @row-click="openDetail"
      :error="loadError"
      :on-retry="load"
      :has-active-filters="hasActiveFilters"
      @reset="onReset"
      class="catch-up-table"
    >
      <template #query>
        <ListPageQueryBar
          :filter-busy="queryActionBusy"
          :refresh-busy="loading"
          :disabled="loading"
          @search="onSearch"
          @reset="onReset"
          @refresh="() => runRefresh(load)"
        >
          <el-form-item :label="t('approvals.keywordLabel')">
            <el-input
              class="query-w-240"
              v-model="kwDraft"
              clearable
              :placeholder="t('approvals.catchUpKeywordPlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('approvals.catchUpColBizDate')">
            <el-date-picker
              class="query-w-160"
              v-model="bizDateDraft"
              type="date"
              value-format="YYYY-MM-DD"
              clearable
              :placeholder="t('approvals.catchUpColBizDate')"
            />
          </el-form-item>
        </ListPageQueryBar>
      </template>
      <template #empty>
        <ListEmptyState
          :filtered="hasCatchUpFilters"
          @reset="onReset"
          :title="t('approvals.catchUpEmptyTitle')"
          :description="t('approvals.catchUpEmptyDescription')"
          :image-size="64"
        >
          <template #action>
            <el-button type="primary" plain :icon="RefreshCw" @click="load">{{
              t('common.refresh')
            }}</el-button>
          </template>
        </ListEmptyState>
      </template>
      <el-table-column prop="requestId" :label="t('approvals.catchUpColRequestId')" min-width="180">
        <template #default="{ row }">
          <!-- dump:单号 mono 蓝 -->
          <CopyableText v-if="row.requestId" class="cu-no" :text="row.requestId" @click.stop />
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
      <el-table-column
        prop="workflowCode"
        :label="t('approvals.catchUpColWorkflowCode')"
        min-width="140"
      >
        <template #default="{ row }">
          <CopyableText
            v-if="row.workflowCode"
            class="cu-mono"
            :text="row.workflowCode"
            :copy-on-click="!canOpenPath('/monitor/workflow-runs')"
            @click.stop
          >
            <router-link
              v-if="canOpenPath('/monitor/workflow-runs')"
              class="cell-link cu-mono"
              :to="{
                path: '/monitor/workflow-runs',
                query: { workflowCode: row.workflowCode, fromPath: '/approvals' },
              }"
              @click.stop
            >
              {{ row.workflowCode }}
            </router-link>
            <template v-else>{{ row.workflowCode }}</template>
          </CopyableText>
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
      <el-table-column
        prop="bizDate"
        :label="t('approvals.catchUpColBizDate')"
        :width="COL_WIDTH.DATE"
      >
        <template #default="{ row }">
          <router-link
            v-if="row.bizDate && canOpenPath('/scheduler/batch-days')"
            class="cell-link cu-mono"
            :to="{
              path: `/scheduler/batch-days/${row.bizDate}`,
              query: { fromPath: '/approvals' },
            }"
            @click.stop
          >
            {{ row.bizDate }}
          </router-link>
          <span v-else class="cu-mono">{{ row.bizDate }}</span>
        </template>
      </el-table-column>
      <el-table-column
        prop="requestStatus"
        :label="t('approvals.catchUpRequestStatus')"
        width="120"
      >
        <template #default="{ row }">
          <StatusTag :value="String(row.requestStatus ?? '')" category="triggerRequest" />
        </template>
      </el-table-column>
      <DatetimeColumn
        prop="createdAt"
        :label="t('approvals.catchUpColCreatedAt')"
        :width="COL_WIDTH.DATETIME"
      />
      <el-table-column
        :label="t('approvals.colActions')"
        :width="COL_WIDTH.ACTION_1"
        fixed="right"
        align="center"
      >
        <template #default="{ row }">
          <el-button
            size="small"
            plain
            type="primary"
            :icon="Eye"
            @click.stop="openDetail(row as ConsolePendingCatchUpResponse)"
          >
            {{ t('approvals.actionDetail') }}
          </el-button>
        </template>
      </el-table-column>
    </ProTable>

    <DetailDrawer
      v-model:visible="detailVisible"
      :title="t('approvals.catchUpDetailTitle')"
      size="min(40rem, 92vw)"
    >
      <div v-if="detailRow" class="catch-up-detail">
        <div class="catch-up-detail__hero">
          <div>
            <div class="catch-up-detail__label">{{ t('approvals.catchUpColRequestId') }}</div>
            <CopyableText class="cu-no" :text="detailRow.requestId" />
          </div>
          <span>{{ requestStatusText(detailRow.requestStatus) }}</span>
        </div>
        <el-descriptions :column="1" border>
          <el-descriptions-item :label="t('approvals.catchUpColWorkflowCode')">
            {{ detailRow.workflowCode }}
          </el-descriptions-item>
          <el-descriptions-item :label="t('approvals.catchUpColBizDate')">
            {{ detailRow.bizDate }}
          </el-descriptions-item>
          <el-descriptions-item :label="t('approvals.colApprovalNo')">
            {{ detailRow.approvalNo || '—' }}
          </el-descriptions-item>
          <el-descriptions-item :label="t('approvals.catchUpRequestStatus')">
            {{ requestStatusText(detailRow.requestStatus) }}
          </el-descriptions-item>
          <el-descriptions-item :label="t('approvals.catchUpApprovalStatus')">
            <StatusTag
              v-if="detailRow.approvalStatus"
              :value="detailRow.approvalStatus"
              category="approval"
            />
            <span v-else class="cell-empty">—</span>
          </el-descriptions-item>
          <el-descriptions-item :label="t('approvals.catchUpColTrace')">
            <CopyableText :text="detailRow.traceId || '—'" />
          </el-descriptions-item>
          <el-descriptions-item :label="t('approvals.catchUpColCreatedAt')">
            {{ fmtDatetime(detailRow.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item :label="t('approvals.catchUpColUpdatedAt')">
            {{ fmtDatetime(detailRow.updatedAt) }}
          </el-descriptions-item>
        </el-descriptions>
      </div>
    </DetailDrawer>
  </div>
</template>

<script setup lang="ts">
  import { COL_WIDTH } from '@/constants/tableColumns'
  import { Eye, RefreshCw } from '@lucide/vue'
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'

  const { t, te } = useI18n({ useScope: 'global' })
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { usePagedList } from '@/composables/usePagedList'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { queryCatchUpApprovalsPage } from '@/api/approvals'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import type { ConsolePendingCatchUpResponse } from '@/types/console-api'
  import StatusTag from '@/components/common/StatusTag.vue'
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import ListEmptyState from '@/components/common/ListEmptyState.vue'
  import DatetimeColumn from '@/components/common/DatetimeColumn.vue'
  import { fmtDatetime } from '@/utils/datetime'
  import { useRouteAccess } from '@/composables/useRouteAccess'

  const { canOpenPath } = useRouteAccess()

  const tenant = useTenantStore()
  const detailVisible = ref(false)
  const detailRow = ref<ConsolePendingCatchUpResponse | null>(null)
  const kwDraft = ref('')
  const bizDateDraft = ref<string | null>(null)
  // applied:实际生效的筛选(传后端),与 draft 解耦,翻页时不受未点搜索的 draft 影响
  const kwApplied = ref('')
  const bizDateApplied = ref('')
  interface CatchUpQuery {
    keyword: string
    bizDate: string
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
  } = usePagedList<ConsolePendingCatchUpResponse, CatchUpQuery>({
    initialQuery: { keyword: '', bizDate: '' },
    initialPageSize: 15,
  })
  const {
    filterBusy: queryActionBusy,
    tableBlocking,
    runSearch,
    runReset,
    runRefresh,
  } = useListFilterFeedback(loading)
  const hasActiveFilters = computed(() => !!(kwApplied.value || bizDateApplied.value))
  function commitFilters() {
    setQuery({ keyword: kwApplied.value, bizDate: bizDateApplied.value })
  }

  function requestStatusText(status: string | null | undefined) {
    if (!status) return '—'
    const key = `enum.triggerRequestStatus.${status}`
    return te(key) ? t(key) : status
  }

  // 服务端分页 + 服务端筛选(bizDate 精确 / keyword 跨 requestId·workflowCode·traceId 模糊)。
  // catch-up 列表后端恒为 ACCEPTED 状态,故无 status 维度。
  async function load() {
    return loadPaged(
      (ctx) =>
        queryCatchUpApprovalsPage(ctx.tenantId, ctx.pageNo, ctx.pageSize, {
          keyword: ctx.query.keyword || undefined,
          bizDate: ctx.query.bizDate || undefined,
        }),
      (resp) => {
        rows.value = (resp.items ?? []) as ConsolePendingCatchUpResponse[]
        total.value = Number(resp.total ?? rows.value.length)
      },
      {
        // 补跑列表沿用失败清空且由页面错误态呈现的行为，不向被动刷新/租户回调抛出
        clearOnError: true,
        rethrow: false,
      },
    )
  }

  function onSearch() {
    return runSearch(async () => {
      kwApplied.value = kwDraft.value.trim()
      bizDateApplied.value = (bizDateDraft.value ?? '').trim()
      commitFilters()
      resetPage()
      await load()
    })
  }

  // 关键字或业务日筛选生效时，空表是筛选造成的
  const hasCatchUpFilters = computed(() => Boolean(kwApplied.value || bizDateApplied.value))

  function onReset() {
    return runReset(async () => {
      kwDraft.value = ''
      bizDateDraft.value = null
      kwApplied.value = ''
      bizDateApplied.value = ''
      commitFilters()
      resetPage()
      await load()
    })
  }

  function openDetail(row: ConsolePendingCatchUpResponse) {
    detailRow.value = row
    detailVisible.value = true
  }

  watch(
    () => tenant.tenantId,
    () => {
      rows.value = []
      total.value = 0
      resetPage()
      loading.value = false
      loadError.value = null
      detailRow.value = null
      detailVisible.value = false
    },
    { flush: 'sync' },
  )

  useTenantReload(load)
</script>

<style scoped>
  /* dump proto-approvals:单号 mono 蓝、目标 mono */
  .cu-no {
    font-family: var(--font-mono);
    font-size: 12px;
    color: var(--color-primary);
  }

  .cu-mono {
    font-family: var(--font-mono);
    font-size: 12px;
  }

  .catch-up-table :deep(.el-table__row) {
    cursor: pointer;
  }

  .catch-up-detail {
    display: flex;
    flex-direction: column;
    gap: var(--space-md);
  }

  .catch-up-detail__hero {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-md);
    padding: var(--space-md);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-subtle);
  }

  .catch-up-detail__label {
    color: var(--color-text-tertiary);
    font-size: var(--font-size-sm);
  }
</style>
