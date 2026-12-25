<template>
  <div class="approval-tab">
    <ProTable
      ref="proTableRef"
      :data="rows"
      :loading="tableBlocking"
      :total="total"
      auto-fill-height
      v-model:page="page"
      v-model:page-size="pageSize"
      @selection-change="onSel"
      @row-click="openDetail"
      :error="loadError"
      :on-retry="load"
      :has-active-filters="hasActiveFilters"
      @reset="reset"
      row-key="approvalNo"
      class="approval-table"
    >
      <template #query>
        <ListPageQueryBar
          :filter-busy="queryActionBusy"
          :refresh-busy="loading"
          :disabled="loading"
          @search="onSearch"
          @reset="reset"
          @refresh="() => runRefresh(load)"
        >
          <el-form-item class="approval-status-field" :label="t('approvals.statusLabel')">
            <div class="approval-status-filter">
              <StatusSegment
                :model-value="approvalStatusSegmentValue"
                :items="approvalStatusSegmentItems"
                :aria-label="t('approvals.statusLabel')"
                @update:model-value="onApprovalStatusSegmentChange"
              />
              <MetaSelect
                v-model="advancedApprovalStatus"
                class="approval-status-filter__advanced"
                clearable
                filterable
                :fit-input-width="false"
                :popper-style="{ minWidth: 'min(240px, calc(100vw - 24px))' }"
                :placeholder="t('approvals.moreStatuses')"
                :options="approvalAdvancedStatusOptions"
              />
            </div>
          </el-form-item>
          <el-form-item :label="t('approvals.typeLabel')">
            <MetaSelect
              class="query-w-180"
              v-model="filters.type"
              clearable
              filterable
              allow-create
              default-first-option
              enum-key="approvalType"
              :placeholder="t('approvals.typePlaceholder')"
              :options="approvalTypeOptions"
            />
          </el-form-item>
          <el-form-item :label="t('approvals.keywordLabel')">
            <el-input
              class="query-w-240"
              v-model="filters.keyword"
              clearable
              :placeholder="t('approvals.keywordPlaceholder')"
            />
          </el-form-item>
        </ListPageQueryBar>
        <!-- 深链申请人回显(自助服务「我的申请」传 ?requester=me) -->
        <ActiveFilterBar
          v-if="filters.requesterId"
          :items="[
            {
              key: 'requester',
              label: `${t('approvals.colRequester')}: ${filters.requesterId}`,
              type: 'info',
            },
          ]"
          @remove="clearRequesterFilter"
        />
      </template>

      <template #toolbar>
        <BulkActionBar :count="selection.length" :running="batchRunning" @clear="clearSelection">
          <template #default="{ running }">
            <el-button
              size="small"
              type="primary"
              plain
              :icon="CircleCheck"
              :loading="running"
              :disabled="!canMutateConfig || writesFrozen"
              @click="runBatchApprove"
            >
              {{ t('approvals.batchApprove') }}
            </el-button>
            <el-button
              size="small"
              type="danger"
              plain
              :icon="CircleX"
              :loading="running"
              :disabled="!canMutateConfig || writesFrozen"
              @click="runBatchReject"
            >
              {{ t('approvals.batchReject') }}
            </el-button>
          </template>
        </BulkActionBar>
      </template>

      <template #empty>
        <ListEmptyState
          :filtered="hasActiveFilters"
          @reset="reset"
          :title="t('approvals.emptyTitle')"
          :description="t('approvals.emptyDescription')"
          :image-size="64"
        >
          <template #action>
            <el-button type="primary" plain :icon="RefreshCw" @click="load">{{
              t('common.refresh')
            }}</el-button>
          </template>
        </ListEmptyState>
      </template>

      <el-table-column
        type="selection"
        :width="COL_WIDTH.SELECTION"
        :selectable="isPending"
        :reserve-selection="true"
      />
      <el-table-column prop="approvalNo" :label="t('approvals.colApprovalNo')" min-width="124">
        <template #default="{ row }">
          <!-- dump:审批单号 mono + accent 蓝 -->
          <CopyableText class="ap-no" :text="row.approvalNo" @click.stop />
        </template>
      </el-table-column>
      <el-table-column prop="approvalType" :label="t('approvals.colType')" width="104">
        <template #default="{ row }">
          <span class="cell-inline-pair">
            <span class="cell-inline-pair__main">{{ resolveType(row.approvalType) }}</span>
            <!-- 自助补救等类型下再区分具体动作（重跑 / 补偿），单行紧排与手机端“类型 · 动作”一致 -->
            <span
              v-if="row.actionType && row.actionType !== row.approvalType"
              class="cell-inline-pair__sub"
            >
              · {{ resolveAction(row.actionType) }}
            </span>
          </span>
        </template>
      </el-table-column>
      <el-table-column :label="t('approvals.colTarget')" min-width="128">
        <template #default="{ row }">
          <div class="target-cell">
            <span class="target-cell__type">{{ resolveTargetType(row.targetType) || '—' }}</span>
            <router-link
              v-if="targetLink(row)"
              class="cell-link ap-mono"
              :to="targetLink(row) || ''"
              @click.stop
            >
              {{ row.targetId }}
            </router-link>
            <span v-else class="ap-mono">{{ row.targetId || '—' }}</span>
          </div>
        </template>
      </el-table-column>
      <el-table-column prop="requesterId" :label="t('approvals.colRequester')" width="86">
        <template #default="{ row }">
          <CopyableText v-if="row.requesterId" :text="String(row.requesterId)" @click.stop />
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
      <!-- dump 列序:目标/申请人之后是「申请时间」,相对格式(今天 13:52 / 昨天 18:03) -->
      <el-table-column prop="createdAt" :label="requestedAtLabel" width="98">
        <template #default="{ row }">
          <span class="ap-mono ap-time" :title="String(row.createdAt ?? '')">
            {{ relativeDayTime(row.createdAt) }}
          </span>
        </template>
      </el-table-column>
      <el-table-column prop="approvalStatus" :label="t('approvals.colStatus')" width="116">
        <template #default="{ row }">
          <StatusTag :value="String(row.approvalStatus ?? '')" category="approval" />
        </template>
      </el-table-column>
      <el-table-column
        :label="t('approvals.colActions')"
        :width="approvalActionColumnWidth"
        fixed="right"
        align="center"
      >
        <template #default="{ row }">
          <RowActions :actions="approvalRowActions(row as ConsoleApprovalCommandResponse)" />
        </template>
      </el-table-column>
    </ProTable>

    <DetailDrawer
      v-model:visible="detailVisible"
      :title="t('approvals.detailTitle')"
      size="min(44rem, 92vw)"
      :raw="detailPayload"
    >
      <div v-if="detailRow" class="approval-detail">
        <div class="approval-detail__hero">
          <div>
            <div class="approval-detail__eyebrow">{{ resolveType(detailRow.approvalType) }}</div>
            <CopyableText class="ap-no" :text="detailRow.approvalNo" />
          </div>
          <StatusTag :value="String(detailRow.approvalStatus ?? '')" category="approval" />
        </div>
        <section class="approval-detail__section">
          <h3>{{ t('approvals.detailSummary') }}</h3>
          <el-descriptions :column="1" border>
            <el-descriptions-item :label="t('approvals.colTarget')">
              {{ resolveTargetType(detailRow.targetType) || '—' }} /
              <router-link
                v-if="targetLink(detailRow)"
                :to="targetLink(detailRow) || ''"
                class="cell-link"
                >{{ detailRow.targetId }}</router-link
              >
              <span v-else>{{ detailRow.targetId || '—' }}</span>
            </el-descriptions-item>
            <el-descriptions-item :label="t('approvals.colAction')">{{
              resolveAction(detailRow.actionType) || '—'
            }}</el-descriptions-item>
            <el-descriptions-item :label="t('approvals.colRequester')">{{
              detailRow.requesterId || '—'
            }}</el-descriptions-item>
            <el-descriptions-item :label="t('approvals.colApprover')">{{
              detailRow.approverId || '—'
            }}</el-descriptions-item>
            <el-descriptions-item :label="t('approvals.colReason')">{{
              approvalReason(detailRow)
            }}</el-descriptions-item>
          </el-descriptions>
        </section>
        <section class="approval-detail__section">
          <h3>{{ t('approvals.detailTimeline') }}</h3>
          <el-timeline>
            <el-timeline-item
              v-if="detailRow.createdAt"
              :timestamp="fmtDatetime(detailRow.createdAt)"
              >{{ t('approvals.colRequestedAt') }}</el-timeline-item
            >
            <el-timeline-item
              v-if="detailRow.approvedAt"
              :timestamp="fmtDatetime(detailRow.approvedAt)"
              >{{ t('approvals.colApprovedAt') }}</el-timeline-item
            >
            <el-timeline-item
              v-if="detailRow.executedAt"
              :timestamp="fmtDatetime(detailRow.executedAt)"
              >{{ t('approvals.colExecutedAt') }}</el-timeline-item
            >
          </el-timeline>
        </section>
        <el-collapse>
          <el-collapse-item :title="t('approvals.detailTechnical')" name="technical">
            <el-descriptions :column="1" border>
              <el-descriptions-item :label="t('approvals.colUpdatedAt')">{{
                fmtDatetime(detailRow.updatedAt)
              }}</el-descriptions-item>
              <el-descriptions-item :label="t('approvals.colTraceId')"
                ><CopyableText :text="detailRow.sourceTraceId || '—'"
              /></el-descriptions-item>
              <el-descriptions-item :label="t('approvals.colIdempotencyKey')"
                ><CopyableText :text="detailRow.sourceIdempotencyKey || '—'"
              /></el-descriptions-item>
            </el-descriptions>
          </el-collapse-item>
        </el-collapse>
        <div class="approval-detail__payload-title">{{ t('approvals.payloadTitle') }}</div>
      </div>
    </DetailDrawer>
  </div>
</template>

<script setup lang="ts">
  import { COL_WIDTH } from '@/constants/tableColumns'
  import { computed, onActivated, ref, watch, reactive, h } from 'vue'
  import { useRoute } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'
  import { CircleCheck, CircleX, RefreshCw } from '@lucide/vue'
  import { safeParseJson } from '@/utils/safeJson'

  const { t, locale } = useI18n({ useScope: 'global' })
  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  const { resolveEnumLabel } = useEnumLabel({ emptyText: '', metaEnums })

  // 与移动端共用解析顺序：i18n 词条 → 后端元数据标签 → 原始值，保留真实提交值不做替换
  function resolveType(value?: string | null): string {
    return resolveEnumLabel('approvalType', value)
  }

  function resolveAction(value?: string | null): string {
    return resolveEnumLabel('approvalActionType', value)
  }

  function resolveTargetType(value?: string | null): string {
    return resolveEnumLabel('approvalTargetType', value)
  }

  /**
   * 按后端实际写入的 targetType 跳到对应对象：
   * JOB_INSTANCE 数字 ID → 作业运行详情；自助重跑写的是作业编码 → 作业运行列表按编码过滤
   * WORKFLOW_RUN → 工作流运行详情；FILE → 文件列表按文件 ID 过滤；其余展示纯文本
   */
  function targetLink(row: { targetType?: string; targetId?: string | null }): string | null {
    if (!row?.targetId) return null
    const id = String(row.targetId)
    const numeric = /^\d+$/.test(id)
    switch (row.targetType) {
      case 'JOB_INSTANCE':
        return numeric
          ? `/monitor/job-instances/${id}`
          : `/monitor/job-instances?jobCode=${encodeURIComponent(id)}`
      case 'WORKFLOW_RUN':
        return numeric ? `/monitor/workflow-runs/${id}` : null
      case 'FILE':
        return `/files/list?fileId=${encodeURIComponent(id)}`
      default:
        return null
    }
  }

  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { usePagedList } from '@/composables/usePagedList'
  import {
    batchApprove,
    batchReject,
    approveOne,
    queryApprovalsPage,
    rejectOne,
  } from '@/api/approvals'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { usePermission } from '@/composables/usePermission'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import { useEnumLabel } from '@/composables/useEnumLabel'
  import { fmtCompact, fmtDatetime } from '@/utils/datetime'
  import { userErrorMessage } from '@/utils/userErrorMessage'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import BulkActionBar from '@/components/table/BulkActionBar.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import StatusSegment, { type StatusSegmentItem } from '@/components/table/StatusSegment.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import ActiveFilterBar from '@/components/common/ActiveFilterBar.vue'
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import { startTaskPhaseForCurrentPath } from '@/utils/taskPerformance'
  import ListEmptyState from '@/components/common/ListEmptyState.vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import { estimateRowActionsColumnWidth } from '@/components/common/rowActions'
  import type { ConsoleApprovalCommandResponse } from '@/types/console-api'
  import { useAuthStore } from '@/stores/auth'
  import { isSelfApprovalBlocked } from '@/utils/approvalPermission'

  const tenant = useTenantStore()
  const { writesFrozen, ensureWriteAvailable } = useWriteAvailability()
  const { canMutateConfig } = usePermission()
  const actionScope = useTenantRequestScope()
  const selection = ref<ConsoleApprovalCommandResponse[]>([])
  const detailVisible = ref(false)
  const detailRow = ref<ConsoleApprovalCommandResponse | null>(null)
  const detailPayload = computed(() => {
    const payload = detailRow.value?.payloadJson
    if (!payload) return {}
    return safeParseJson(payload)
  })
  // 批量执行中:驱动 BulkActionBar 内动作按钮 loading + 禁用清除
  const batchRunning = ref(false)
  const proTableRef = ref<{ clearSelection?: () => void } | null>(null)

  function clearSelection() {
    selection.value = []
    proTableRef.value?.clearSelection?.()
  }

  const emit = defineEmits<{
    (e: 'changed'): void
  }>()

  const route = useRoute()
  const auth = useAuthStore()
  // 深链 /approvals?requester=me(自助「我的申请」):把 me 解析成当前用户标识,
  // 精确过滤 requesterId,使「我的申请」只显示本人提交的审批单(此前该条件被丢弃)。
  function resolveRequesterFromRoute(): string {
    const raw = route.query.requester ? String(route.query.requester) : ''
    if (raw === 'me') return auth.userInfo?.username ?? auth.userInfo?.userId ?? ''
    return raw
  }
  function resolveStatusFromRoute(): string {
    return route.query.status ? String(route.query.status) : ''
  }
  const filters = reactive({
    status: resolveStatusFromRoute(),
    type: '',
    keyword: '',
    requesterId: resolveRequesterFromRoute(),
  })
  interface ApprovalQuery {
    status: string
    type: string
    keyword: string
    requesterId: string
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
  } = usePagedList<ConsoleApprovalCommandResponse, ApprovalQuery>({
    initialQuery: {
      status: filters.status,
      type: filters.type,
      keyword: filters.keyword,
      requesterId: filters.requesterId,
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
  function commitFilters() {
    setQuery({
      status: filters.status,
      type: filters.type,
      keyword: filters.keyword,
      requesterId: filters.requesterId,
    })
  }
  /** 路由/深链筛选变化时关闭详情并只触发一次带错误处理的加载。 */
  function reloadForFilterNavigation(mutate: () => void) {
    clearSelection()
    detailVisible.value = false
    detailRow.value = null
    const pageChanged = page.value !== 1
    mutate()
    commitFilters()
    if (!pageChanged) {
      void loadForNavigation()
    } else {
      resetPage()
    }
  }
  function syncFiltersFromRoute() {
    const nextRequester = resolveRequesterFromRoute()
    const nextStatus = resolveStatusFromRoute()
    if (filters.requesterId === nextRequester && filters.status === nextStatus) return
    reloadForFilterNavigation(() => {
      filters.requesterId = nextRequester
      filters.status = nextStatus
    })
  }
  watch([() => route.query.requester, () => route.query.status], syncFiltersFromRoute)
  onActivated(syncFiltersFromRoute)
  function clearRequesterFilter() {
    reloadForFilterNavigation(() => {
      filters.requesterId = ''
    })
  }
  const hasActiveFilters = computed(
    () => !!(filters.status || filters.type || filters.keyword || filters.requesterId),
  )

  const approvalStatusSelectOptions = computed(() =>
    pickMetaEnumGroup(metaEnums.value, 'approvalStatus'),
  )
  const approvalPrimaryStatuses = new Set(['PENDING', 'APPROVED', 'REJECTED'])
  const approvalStatusSegmentValue = computed(() =>
    !filters.status ? '' : approvalPrimaryStatuses.has(filters.status) ? filters.status : 'CUSTOM',
  )
  const approvalStatusSegmentItems = computed<StatusSegmentItem[]>(() => [
    { value: '', label: t('dateRangePicker.all'), tone: 'neutral' },
    { value: 'PENDING', label: t('enum.approvalStatus.PENDING'), tone: 'warning' },
    { value: 'APPROVED', label: t('enum.approvalStatus.APPROVED'), tone: 'success' },
    { value: 'REJECTED', label: t('enum.approvalStatus.REJECTED'), tone: 'danger' },
  ])
  const advancedApprovalStatus = computed({
    get: () => (approvalPrimaryStatuses.has(filters.status) ? '' : filters.status),
    set: (value: string | number | boolean | null | undefined) => {
      filters.status = typeof value === 'string' ? value : ''
      void onSearch()
    },
  })
  const approvalAdvancedStatusOptions = computed(() =>
    approvalStatusSelectOptions.value.filter(
      (option) => !approvalPrimaryStatuses.has(option.value),
    ),
  )

  function onApprovalStatusSegmentChange(value: string) {
    if (value !== 'CUSTOM') {
      filters.status = value
      void onSearch()
    }
  }

  const approvalTypeOptions = computed(() =>
    pickMetaEnumGroup(metaEnums.value, 'approvalType').filter(
      (option) => option.value !== 'CATCH_UP',
    ),
  )

  // 已执行（EXECUTED）同样是终态，不能再批准 / 拒绝或勾选批量
  const terminal = new Set(['APPROVED', 'EXECUTED', 'REJECTED', 'CLOSED', 'CANCELLED'])
  const requestedAtLabel = computed(() => t('approvals.colRequestedAt'))

  function relativeDayTime(value: unknown): string {
    return fmtCompact(value)
  }

  function isPending(row: ConsoleApprovalCommandResponse) {
    return !terminal.has(row.approvalStatus)
  }

  function selfApprovalBlocked(row: ConsoleApprovalCommandResponse) {
    return isSelfApprovalBlocked(row.approvalType, row.requesterId, auth.userInfo)
  }

  const approvalActionColumnWidth = computed(() => {
    const labels = [
      t('approvals.actionDetail'),
      t('approvals.actionApprove'),
      t('approvals.actionReject'),
    ]
    const estimated = estimateRowActionsColumnWidth(
      labels.map((label, index) => ({ key: `approval-action-${index}`, label })),
      { moreLabel: t('rowActions.more') },
    )
    const currentLocale = (locale as { value?: string } | undefined)?.value ?? 'zh-CN'
    return Math.max(currentLocale === 'en-US' ? 272 : 212, estimated)
  })

  function approvalRowActions(row: ConsoleApprovalCommandResponse): RowAction[] {
    const blocked = selfApprovalBlocked(row)
    return [
      {
        key: 'detail',
        label: t('approvals.actionDetail'),
        primary: true,
        onClick: () => openDetail(row),
      },
      {
        key: 'approve',
        label: t('approvals.actionApprove'),
        disabledReason: blocked ? t('approvals.selfApprovalForbidden') : undefined,
        disabled: batchRunning.value || !canMutateConfig.value || !isPending(row) || blocked,
        onClick: () => approveRow(row),
      },
      {
        key: 'reject',
        label: t('approvals.actionReject'),
        danger: true,
        divided: true,
        disabled: batchRunning.value || !canMutateConfig.value || !isPending(row),
        onClick: () => rejectRow(row),
      },
    ]
  }

  function onSel(s: ConsoleApprovalCommandResponse[]) {
    selection.value = s
  }

  function openDetail(row: ConsoleApprovalCommandResponse, column?: { type?: string }) {
    if (column?.type === 'selection') return
    startTaskPhaseForCurrentPath('detail-actionable')
    detailRow.value = row
    detailVisible.value = true
  }

  function approvalReason(row: ConsoleApprovalCommandResponse): string {
    if (row.approvalReason) return row.approvalReason
    if (row.rejectionReason) return `${t('approvals.rejectPrefix')}${row.rejectionReason}`
    return '—'
  }

  // 服务端分页 + 服务端筛选:status→approvalStatus / type→approvalType / keyword 跨列模糊 /
  // requesterId(?requester=me 入口)全部传后端,不再端上全量聚合 + 当前页局部过滤。
  async function load() {
    // 保留原有行为：翻页/刷新/重试始终使用当前筛选值，而非上次点击搜索的快照
    commitFilters()
    return loadPaged(
      (ctx) =>
        queryApprovalsPage(ctx.tenantId, ctx.pageNo, ctx.pageSize, {
          approvalStatus: (ctx.query.status ?? '').trim() || undefined,
          approvalType: (ctx.query.type ?? '').trim() || undefined,
          excludeApprovalTypes: 'CATCH_UP',
          keyword: (ctx.query.keyword ?? '').trim() || undefined,
          requesterId: (ctx.query.requesterId ?? '').trim() || undefined,
        }),
      (resp) => {
        rows.value = (resp.items ?? []) as ConsoleApprovalCommandResponse[]
        total.value = Number(resp.total ?? rows.value.length)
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

  function onSearch() {
    return runSearch(async () => {
      commitFilters()
      resetPage()
      await load()
    })
  }

  function reset() {
    return runReset(async () => {
      filters.status = ''
      filters.type = ''
      filters.keyword = ''
      commitFilters()
      resetPage()
      await load()
    })
  }

  // 翻页 / 改 pageSize 触发服务端重拉
  watch([page, pageSize], () => {
    void loadForNavigation()
  })

  /** 审批目标与确认时的租户、操作者绑定，切换后必须重新确认；key 按审批单隔离动作版本。 */
  function captureApprovalAction(targets: ConsoleApprovalCommandResponse[], actionKey: string) {
    const scope = actionScope.begin(actionKey)
    const operator = auth.userInfo?.username ?? auth.userInfo?.userId
    const isCurrentContext = () =>
      actionScope.isCurrent(scope) &&
      operator === (auth.userInfo?.username ?? auth.userInfo?.userId)
    const isCurrent = () =>
      isCurrentContext() &&
      canMutateConfig.value &&
      targets.length > 0 &&
      targets.every((target) =>
        rows.value.some((row) => row.approvalNo === target.approvalNo && isPending(row)),
      )
    return { tenantId: scope.tenantId, isCurrent, isCurrentContext }
  }

  watch(
    () => tenant.tenantId,
    () => {
      rows.value = []
      total.value = 0
      clearSelection()
      detailVisible.value = false
      detailRow.value = null
      loading.value = false
      loadError.value = null
      batchRunning.value = false
      batchActionToken = null
      resetPage()
    },
    { flush: 'sync' },
  )

  // 按租户与审批单号互斥（通过与拒绝共用锁），防止首笔未返回前再次点击产生重复提交
  const inFlightApprovalTokens = new Map<string, symbol>()
  let batchActionToken: symbol | null = null
  function approvalLockKey(tenantId: string, approvalNo: string): string {
    return `${tenantId}::${approvalNo}`
  }
  function hasInFlightApprovalForCurrentTenant(): boolean {
    const prefix = `${tenant.tenantId}::`
    return Array.from(inFlightApprovalTokens.keys()).some((key) => key.startsWith(prefix))
  }

  async function approveRow(row: ConsoleApprovalCommandResponse) {
    if (batchRunning.value) return
    const lockKey = approvalLockKey(tenant.tenantId, row.approvalNo)
    // 先查锁再启动新的 action scope，避免重复点击使首次成功后的提示与刷新作用域失效
    if (inFlightApprovalTokens.has(lockKey)) return
    const context = captureApprovalAction([row], lockKey)
    if (!context.isCurrent()) return
    if (inFlightApprovalTokens.has(lockKey)) return
    const lockToken = Symbol(lockKey)
    inFlightApprovalTokens.set(lockKey, lockToken)
    try {
      const { value: reason } = await ElMessageBox.prompt(
        t('approvals.approveDialogPrompt'),
        t('approvals.approveDialogTitle'),
        {
          // 确认按钮直接写动作，拒绝类用危险色，与列表上的“通过 / 拒绝”一致
          confirmButtonText: t('approvals.actionApprove'),
          cancelButtonText: t('common.cancel'),
          inputPlaceholder: t('approvals.approveDialogPlaceholder'),
        },
      )
      if (!context.isCurrent()) return
      // 补偿类审批:从审批单 payloadJson 取出 compensationType 一并提交,
      // 否则 BE 执行补偿时拒为 400「必须指定补偿类型」。非补偿单解析不到则为 undefined,不影响。
      let compensationType: string | undefined
      const parsedPayload = safeParseJson(row.payloadJson || '{}')
      if (parsedPayload && typeof parsedPayload === 'object') {
        compensationType = (parsedPayload as { compensationType?: string }).compensationType
      }
      await approveOne(row.approvalNo, {
        tenantId: context.tenantId,
        reason: reason || undefined,
        compensationType,
      })
      if (!context.isCurrentContext()) return
      ElMessage.success(t('approvals.approvedToast', { no: row.approvalNo }))
      emit('changed')
      await load()
    } catch {
      /* cancel */
    } finally {
      if (inFlightApprovalTokens.get(lockKey) === lockToken) {
        inFlightApprovalTokens.delete(lockKey)
      }
    }
  }

  async function rejectRow(row: ConsoleApprovalCommandResponse) {
    if (batchRunning.value) return
    const lockKey = approvalLockKey(tenant.tenantId, row.approvalNo)
    // 先查锁再启动新的 action scope，避免重复点击使首次成功后的提示与刷新作用域失效
    if (inFlightApprovalTokens.has(lockKey)) return
    const context = captureApprovalAction([row], lockKey)
    if (!context.isCurrent()) return
    if (inFlightApprovalTokens.has(lockKey)) return
    const lockToken = Symbol(lockKey)
    inFlightApprovalTokens.set(lockKey, lockToken)
    try {
      const { value: reason } = await ElMessageBox.prompt(
        t('approvals.rejectDialogPrompt'),
        t('approvals.rejectDialogTitle'),
        {
          confirmButtonText: t('approvals.actionReject'),
          confirmButtonClass: 'el-button--danger',
          cancelButtonText: t('common.cancel'),
          inputPlaceholder: t('approvals.rejectDialogPlaceholder'),
        },
      )
      if (!context.isCurrent()) return
      await rejectOne(row.approvalNo, { tenantId: context.tenantId, reason: reason || undefined })
      if (!context.isCurrentContext()) return
      ElMessage.success(t('approvals.rejectedToast', { no: row.approvalNo }))
      emit('changed')
      await load()
    } catch {
      /* cancel */
    } finally {
      if (inFlightApprovalTokens.get(lockKey) === lockToken) {
        inFlightApprovalTokens.delete(lockKey)
      }
    }
  }

  /**
   * 渲染批量结果:成功/失败计数走 BE 真实返回,失败列表用 ElNotification 持久通知。
   * 不再用 selection.length 谎报全成功。
   */
  function reportBatchResult(
    results: { approvalNo: string; success: boolean; message: string }[] | null | undefined,
    fallbackTotal: number,
    action: 'approve' | 'reject',
  ) {
    const list = Array.isArray(results) ? results : []
    const okList = list.filter((r) => r.success)
    const failList = list.filter((r) => !r.success)
    const okN = okList.length
    const failN = failList.length

    // 防御:BE 没回数组时退化为旧语义(只能信任 length),但仍标记 unknown
    if (list.length === 0) {
      ElMessage.warning(
        action === 'approve'
          ? t('approvals.batchApprovedToastUnknown', { n: fallbackTotal })
          : t('approvals.batchRejectedToastUnknown', { n: fallbackTotal }),
      )
      return
    }

    if (failN === 0) {
      ElMessage.success(
        action === 'approve'
          ? t('approvals.batchApprovedToast', { n: okN })
          : t('approvals.batchRejectedToast', { n: okN }),
      )
      return
    }

    // 部分失败 / 全部失败 → 持久通知 + 失败明细
    const title =
      action === 'approve'
        ? t('approvals.batchApprovePartialTitle')
        : t('approvals.batchRejectPartialTitle')
    const summary =
      action === 'approve'
        ? t('approvals.batchApprovePartialSummary', { ok: okN, fail: failN })
        : t('approvals.batchRejectPartialSummary', { ok: okN, fail: failN })
    const notificationType = okN === 0 ? 'error' : 'warning'
    const summaryLine = h('div', { style: 'margin-bottom:8px' }, summary)
    const visibleFailures = failList.slice(0, 50)
    const failureItems = visibleFailures.map((result) => {
      const approvalNo = result.approvalNo
      const approvalCode = h('code', null, approvalNo)
      const failureMessage = result.message || t('approvals.batchUnknownFailReason')
      const failureChildren = [approvalCode, ' — ', failureMessage]
      return h('li', { style: 'font-size:12px;line-height:1.6' }, failureChildren)
    })
    const failureList = h(
      'ul',
      { style: 'margin:0;padding-left:18px;max-height:200px;overflow:auto' },
      failureItems,
    )
    let moreFailures = null
    if (failList.length > 50) {
      const moreFailureCount = failList.length - 50
      const moreFailuresLabel = t('approvals.batchMoreFailures', { n: moreFailureCount })
      moreFailures = h(
        'div',
        { style: 'font-size:12px;color:var(--el-text-color-secondary);margin-top:4px' },
        moreFailuresLabel,
      )
    }
    const notificationMessage = h('div', null, [summaryLine, failureList, moreFailures])
    ElNotification({
      title,
      type: notificationType,
      duration: 0,
      message: notificationMessage,
    })
  }

  async function runBatchApprove() {
    if (!ensureWriteAvailable() || batchRunning.value || hasInFlightApprovalForCurrentTenant()) {
      return
    }
    const targets = selection.value.filter((row) => !selfApprovalBlocked(row))
    if (targets.length === 0) {
      ElMessage.warning(t('approvals.selfApprovalForbidden'))
      return
    }
    const context = captureApprovalAction(targets, 'batch-approve')
    if (!context.isCurrent()) return
    const nos = targets.map((r) => r.approvalNo)
    const token = Symbol('batch-approve')
    batchActionToken = token
    batchRunning.value = true
    try {
      try {
        await ElMessageBox.confirm(
          t('approvals.batchApproveConfirm', { n: nos.length }),
          t('approvals.batchApproveTitle'),
          {
            type: 'warning',
            confirmButtonText: t('approvals.actionApprove'),
            cancelButtonText: t('common.cancel'),
          },
        )
      } catch {
        return
      }
      if (!context.isCurrent()) return
      try {
        const results = await batchApprove({ tenantId: context.tenantId, approvalNos: nos })
        if (!context.isCurrentContext()) return
        reportBatchResult(results, nos.length, 'approve')
        clearSelection()
        emit('changed')
        await load()
      } catch (err) {
        if (context.isCurrentContext()) ElMessage.error(userErrorMessage(err))
      }
    } finally {
      if (batchActionToken === token) {
        batchActionToken = null
        batchRunning.value = false
      }
    }
  }

  async function runBatchReject() {
    if (!ensureWriteAvailable() || batchRunning.value || hasInFlightApprovalForCurrentTenant()) {
      return
    }
    const targets = [...selection.value]
    if (targets.length === 0) return
    const context = captureApprovalAction(targets, 'batch-reject')
    if (!context.isCurrent()) return
    const nos = targets.map((r) => r.approvalNo)
    const token = Symbol('batch-reject')
    batchActionToken = token
    batchRunning.value = true
    try {
      let reason: string | undefined
      try {
        const r = await ElMessageBox.prompt(
          t('approvals.batchRejectPrompt'),
          t('approvals.batchRejectTitle', { n: nos.length }),
          {
            confirmButtonText: t('approvals.actionReject'),
            confirmButtonClass: 'el-button--danger',
            cancelButtonText: t('common.cancel'),
          },
        )
        reason = r.value || undefined
      } catch {
        return
      }
      if (!context.isCurrent()) return
      try {
        const results = await batchReject({
          tenantId: context.tenantId,
          approvalNos: nos,
          reason,
        })
        if (!context.isCurrentContext()) return
        reportBatchResult(results, nos.length, 'reject')
        clearSelection()
        emit('changed')
        await load()
      } catch (err) {
        if (context.isCurrentContext()) ElMessage.error(userErrorMessage(err))
      }
    } finally {
      if (batchActionToken === token) {
        batchActionToken = null
        batchRunning.value = false
      }
    }
  }

  useTenantReload(load)
</script>

<style scoped>
  .approval-status-field {
    --query-field-width: auto;
  }

  .approval-status-filter {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-xs);
    min-width: 0;
    width: auto;
    max-width: 100%;
  }

  .approval-status-filter :deep(.status-segment) {
    flex: 0 1 auto;
  }

  .approval-status-filter__advanced {
    width: clamp(134px, 11vw, 160px);
    max-width: 100%;
    flex: 0 1 clamp(134px, 11vw, 160px);
  }

  @media (max-width: 720px) {
    .approval-status-filter {
      align-items: stretch;
      flex-direction: column;
    }

    .approval-status-filter__advanced {
      width: 100%;
      flex-basis: auto;
    }

    .approval-status-filter :deep(.status-segment) {
      display: grid;
      flex-basis: auto;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      overflow: visible;
    }

    .approval-status-filter :deep(.status-segment__item) {
      min-width: 0;
      padding-inline: 6px;
      white-space: normal;
    }
  }
</style>

<style scoped>
  /* dump proto-approvals:单号 mono 蓝、目标 mono */
  .ap-no {
    font-family: var(--font-mono);
    font-size: 12px;
    color: var(--color-primary-text);
  }

  .ap-mono {
    font-family: var(--font-mono);
    font-size: 12px;
  }

  .trace {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .trace code {
    font-size: var(--font-size-xs);
  }

  .approval-table :deep(.el-table__row) {
    cursor: pointer;
  }

  .target-cell {
    display: flex;
    min-width: 0;
    align-items: baseline;
    gap: 6px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .target-cell > .cell-link,
  .target-cell > .ap-mono {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .type-cell__action {
    display: inline;
    margin-left: 4px;
  }

  .type-cell__action::before {
    content: '· ';
  }

  .target-cell__type,
  .approval-detail__eyebrow {
    flex-shrink: 0;
    color: var(--color-text-tertiary);
    font-size: var(--table-action-font-size, 12px);
  }

  .approval-detail {
    display: flex;
    flex-direction: column;
    gap: var(--space-md);
  }

  .approval-detail__hero {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-md);
    padding: var(--space-md);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-subtle);
  }

  .approval-detail__section h3 {
    margin: 0 0 var(--space-sm);
    color: var(--color-text-secondary);
    font-size: var(--font-size-sm);
    font-weight: 600;
  }

  .approval-detail__section :deep(.el-descriptions__content) {
    overflow-wrap: anywhere;
  }

  .approval-detail__section :deep(.el-timeline) {
    padding-left: var(--space-sm);
    margin: var(--space-md) 0 0;
  }

  .approval-detail__payload-title {
    color: var(--color-text-secondary);
    font-size: var(--font-size-sm);
    font-weight: 600;
  }
</style>
