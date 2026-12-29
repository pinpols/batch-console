<template>
  <div class="m-catchup-panel">
    <!-- 4 档状态筛选胶囊，与普通审批 / 告警 / 作业保持一致 -->
    <div class="m-tabs" role="group" :aria-label="t('common.status')">
      <button
        v-for="opt in filterOptions"
        :key="opt.value"
        type="button"
        class="m-tab"
        :class="{ 'm-tab--active': statusFilter === opt.value }"
        :aria-pressed="statusFilter === opt.value"
        @click="statusFilter = opt.value"
      >
        <span class="m-tab__label">{{ opt.label }}</span>
        <span v-if="counts[opt.value] > 0" class="m-tab__badge" :class="badgeToneFor(opt.value)">
          {{ counts[opt.value] > 99 ? '99+' : counts[opt.value] }}
        </span>
      </button>
    </div>

    <MSkeleton v-if="loading && visibleRows.length === 0" :count="3" />
    <MEmptyState
      v-else-if="!loadError && visibleRows.length === 0"
      :tone="keyword.trim() || statusFilter !== 'all' ? 'search' : 'empty'"
      :title="
        keyword.trim() || statusFilter !== 'all'
          ? t('mobile.common.emptyForSearch')
          : t('mobile.catchup.empty')
      "
      :primary-action-label="statusFilter !== 'all' ? t('mobile.files.clearFilter') : undefined"
      @primary="statusFilter = 'all'"
    />
    <MEmptyState
      v-if="loadError && !rows.length"
      class="m-load-error"
      tone="error"
      :title="t('mobile.common.loadFail')"
      :primary-action-label="t('common.retry')"
      @primary="load"
    />
    <div v-else-if="loadError" class="m-load-error" role="alert">
      <span>{{ t('mobile.catchup.stale') }}</span>
      <button class="m-btn" type="button" @click="load">{{ t('common.retry') }}</button>
    </div>

    <div
      v-for="row in visibleRows"
      :key="row.id"
      :class="['m-card', chipToCardTone(statusChipClass(row.approvalStatus))]"
    >
      <div class="m-card__row">
        <div class="m-card__title m-catchup-title">
          <span>{{ row.workflowCode }}</span>
          <span class="m-catchup-title__date">{{ row.bizDate }}</span>
        </div>
        <span :class="['m-chip', statusChipClass(row.approvalStatus)]">
          {{
            row.approvalStatus
              ? resolveEnumLabel('approvalStatus', row.approvalStatus)
              : resolveEnumLabel('triggerRequestStatus', row.requestStatus)
          }}
        </span>
      </div>
      <div class="m-card__sub">{{ t('mobile.catchup.requestId') }}: {{ row.requestId }}</div>
      <div class="m-card__meta">
        <div class="m-card__meta-wide m-card__meta-inline">
          <span class="m-card__meta-key">{{ t('mobile.tenants.created') }}</span>
          <MRelativeTime :value="row.createdAt" />
        </div>
        <div v-if="row.traceId" class="m-card__meta-wide m-card__meta-inline">
          <span class="m-card__meta-key">{{ t('common.trace') }}</span>
          <button
            type="button"
            class="m-copy-text m-mono"
            :aria-label="`${t('common.copy')} ${t('common.trace')} ${row.traceId}`"
            @click.stop="copy(row.traceId, 'traceId')"
          >
            {{ row.traceId }}
          </button>
        </div>
      </div>
      <div v-if="canOperate && isActionable(row)" class="m-card__actions">
        <button
          class="m-btn m-btn--plain-danger"
          :disabled="writesFrozen || loading || loadError || busyKey !== null"
          @click="decide(row, 'reject')"
        >
          <CircleX :size="16" aria-hidden="true" />
          {{ t('mobile.catchup.reject') }}
        </button>
        <button
          class="m-btn m-btn--primary"
          :disabled="writesFrozen || loading || loadError || busyKey !== null"
          @click="decide(row, 'approve')"
        >
          <CircleCheck :size="16" aria-hidden="true" />
          {{ t('mobile.catchup.approve') }}
        </button>
      </div>
      <div
        v-else-if="isPendingRequest(row.requestStatus) && !row.approvalNo"
        class="m-card__notice"
      >
        {{ t('mobile.catchup.legacyNoApprovalNo') }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { chipToCardTone } from '../mobileCardTone'
  import { CircleCheck, CircleX } from '@lucide/vue'
  import { computed, ref, watch } from 'vue'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { usePermission } from '@/composables/usePermission'
  import { useCopy } from '@/composables/useCopy'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { useTenantStore } from '@/stores/tenant'
  import { useAuthStore } from '@/stores/auth'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import MSkeleton from '@/layout-mobile/MSkeleton.vue'
  import MEmptyState from '@/layout-mobile/MEmptyState.vue'
  import MRelativeTime from '@/layout-mobile/MRelativeTime.vue'
  import { confirmActionSheet } from '@/layout-mobile/MActionSheet'
  import { fetchAllPageItems } from '@/api/adapters'
  import { approveOne, rejectOne } from '@/api/approvals'
  import type { ConsolePendingCatchUpResponse } from '@/types/console-api'

  const props = withDefaults(defineProps<{ keyword?: string }>(), { keyword: '' })
  const { t, te } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()
  const auth = useAuthStore()
  const { copy } = useCopy()
  const { writesFrozen, ensureWriteAvailable } = useWriteAvailability()
  const listScope = useTenantRequestScope()
  const actionScope = useTenantRequestScope()
  const busyKey = ref<string | null>(null)
  const { canAccess } = usePermission()
  const canOperate = computed(() => canAccess('OPERATOR'))

  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  import { useEnumLabel } from '@/composables/useEnumLabel'
  const { resolveEnumLabel } = useEnumLabel({ emptyText: '—', metaEnums })
  const loading = ref(false)
  const loadError = ref(false)
  const rows = ref<ConsolePendingCatchUpResponse[]>([])
  watch(
    () => tenant.tenantId,
    (tenantId) => {
      rows.value = []
      loadError.value = false
      busyKey.value = null
      if (!tenantId) loading.value = false
    },
    { flush: 'sync' },
  )

  type CatchUpFilter = 'pending' | 'approved' | 'rejected' | 'all'
  const statusFilter = ref<CatchUpFilter>('pending')

  const filterOptions = computed<Array<{ value: CatchUpFilter; label: string }>>(() => [
    { value: 'pending', label: t('mobile.approvals.filterPending') },
    { value: 'approved', label: t('mobile.approvals.filterApproved') },
    { value: 'rejected', label: t('mobile.approvals.filterRejected') },
    { value: 'all', label: t('mobile.approvals.filterAll') },
  ])

  function badgeToneFor(key: CatchUpFilter) {
    if (key === 'pending') return 'm-tab__badge--warning'
    if (key === 'approved') return 'm-tab__badge--success'
    if (key === 'rejected') return 'm-tab__badge--danger'
    return ''
  }

  function isPendingRow(r: ConsolePendingCatchUpResponse) {
    if (r.approvalStatus) {
      return r.approvalStatus === 'PENDING' || r.approvalStatus === 'PENDING_APPROVAL'
    }
    return isPendingRequest(r.requestStatus)
  }

  function isApprovedRow(r: ConsolePendingCatchUpResponse) {
    return r.approvalStatus === 'APPROVED' || r.approvalStatus === 'EXECUTED'
  }

  function isRejectedRow(r: ConsolePendingCatchUpResponse) {
    return r.approvalStatus === 'REJECTED'
  }

  const keywordMatchedRows = computed(() => {
    const kw = props.keyword.trim().toLowerCase()
    if (!kw) return rows.value
    const match = (value?: string | null) => value?.toLowerCase().includes(kw) ?? false
    return rows.value.filter(
      (r) =>
        match(r.workflowCode) ||
        match(r.requestId) ||
        match(r.approvalNo) ||
        match(r.traceId) ||
        match(r.bizDate),
    )
  })

  const counts = computed<Record<CatchUpFilter, number>>(() => ({
    pending: keywordMatchedRows.value.filter(isPendingRow).length,
    approved: keywordMatchedRows.value.filter(isApprovedRow).length,
    rejected: keywordMatchedRows.value.filter(isRejectedRow).length,
    all: keywordMatchedRows.value.length,
  }))

  const visibleRows = computed(() => {
    if (statusFilter.value === 'pending') return keywordMatchedRows.value.filter(isPendingRow)
    if (statusFilter.value === 'approved') return keywordMatchedRows.value.filter(isApprovedRow)
    if (statusFilter.value === 'rejected') return keywordMatchedRows.value.filter(isRejectedRow)
    return keywordMatchedRows.value
  })

  function isPendingRequest(s?: string) {
    return s === 'ACCEPTED' || s === 'PENDING' || s === 'PENDING_APPROVAL'
  }

  function statusChipClass(s?: string | null) {
    switch (s) {
      case 'APPROVED':
      case 'EXECUTED':
        return 'm-chip--success'
      case 'REJECTED':
        return 'm-chip--danger'
      case 'PENDING':
      case 'PENDING_APPROVAL':
        return 'm-chip--warning'
      default:
        return 'm-chip--info'
    }
  }

  async function load() {
    const scope = listScope.begin()
    if (!scope.tenantId) {
      rows.value = []
      loading.value = false
      return
    }
    loading.value = true
    loadError.value = false
    try {
      const result = await fetchAllPageItems<ConsolePendingCatchUpResponse>(
        '/api/console/queries/catch-up-approvals',
        { tenantId: scope.tenantId },
      )
      if (listScope.isCurrent(scope)) rows.value = result
    } catch {
      if (listScope.isCurrent(scope)) loadError.value = true
    } finally {
      if (listScope.isCurrent(scope)) loading.value = false
    }
  }

  /**
   * approval_command JOIN 出来的 approvalNo 存在 + approvalStatus 为 PENDING 时，
   * 走统一审批接口 POST /api/console/approvals/{approvalNo}/(approve|reject)。
   * 历史遗留 ACCEPTED 但没走 approval_command 的 trigger_request 行 approvalNo=null,
   * 此时按钮隐藏,提示"旧路径无 approvalNo"。
   */
  function isActionable(row: ConsolePendingCatchUpResponse): boolean {
    if (!row.approvalNo) return false
    const status = row.approvalStatus ?? ''
    return !status || status === 'PENDING'
  }

  async function decide(row: ConsolePendingCatchUpResponse, decision: 'approve' | 'reject') {
    if (
      !row.approvalNo ||
      busyKey.value ||
      loading.value ||
      loadError.value ||
      !canOperate.value ||
      !ensureWriteAvailable()
    )
      return
    const scope = actionScope.begin()
    const operatorId = auth.userInfo?.username
    const actor = operatorId ?? auth.userInfo?.userId
    const isCurrent = () =>
      actionScope.isCurrent(scope) &&
      canOperate.value &&
      !writesFrozen.value &&
      actor === (auth.userInfo?.username ?? auth.userInfo?.userId)
    const approvalNo = row.approvalNo
    if (
      !isCurrent() ||
      !rows.value.some((item) => item.approvalNo === approvalNo && isActionable(item))
    )
      return
    const actionLabel =
      decision === 'approve' ? t('mobile.catchup.approve') : t('mobile.catchup.reject')
    try {
      await confirmActionSheet(`${actionLabel} ${approvalNo}?`, actionLabel, {
        type: 'warning',
        confirmButtonText: actionLabel,
        cancelButtonText: t('common.cancel'),
      })
    } catch {
      return
    }
    if (
      !isCurrent() ||
      !rows.value.some((item) => item.approvalNo === approvalNo && isActionable(item))
    )
      return
    busyKey.value = approvalNo
    try {
      const request = { tenantId: scope.tenantId, operatorId }
      if (decision === 'approve') await approveOne(approvalNo, request)
      else await rejectOne(approvalNo, request)
      if (!isCurrent()) return
      ElMessage.success(
        t(
          decision === 'approve' ? 'mobile.catchup.approveSuccess' : 'mobile.catchup.rejectSuccess',
        ),
      )
      await load()
    } catch {
      if (isCurrent())
        ElMessage.error(
          t(decision === 'approve' ? 'mobile.catchup.approveFail' : 'mobile.catchup.rejectFail'),
        )
    } finally {
      if (actionScope.isCurrent(scope)) busyKey.value = null
    }
  }

  useTenantReload(load)
  // 下拉刷新由宿主页 MApprovals 统一处理，这里只暴露刷新入口
  defineExpose({ load })
</script>

<style scoped>
  .m-catchup-panel {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .m-catchup-panel > .m-card + .m-card {
    margin-top: 0;
  }

  .m-catchup-title {
    display: flex;
    flex-wrap: wrap;
    gap: 0 6px;
  }

  .m-catchup-title__date {
    white-space: nowrap;
  }
</style>
