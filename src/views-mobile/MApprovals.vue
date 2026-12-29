<template>
  <MPullRefresh :on-refresh="refreshCurrent">
    <div class="m-page">
      <div class="m-page__header">
        <h1 class="sr-only">{{ t('mobile.approvals.title') }}</h1>
        <!-- 普通审批 / 补跑审批：融合进标题行，搜索按钮已收进顶栏液态玻璃胶囊 -->
        <div class="m-header-tabs" role="group" :aria-label="t('mobile.approvals.sectionLabel')">
          <button
            v-for="opt in sectionOptions"
            :key="opt.value"
            type="button"
            :data-section="opt.value"
            :aria-pressed="section === opt.value"
            class="m-header-tab"
            :class="{ 'm-header-tab--active': section === opt.value }"
            @click="section = opt.value as ApprovalSection"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <transition name="m-reveal">
        <MSearchBar
          v-if="searchOpen"
          ref="searchBarRef"
          v-model="keyword"
          :placeholder="
            section === 'catch-up'
              ? t('mobile.catchup.searchPlaceholder')
              : t('mobile.approvals.searchPlaceholder')
          "
        />
      </transition>

      <MCatchUpPanel v-if="section === 'catch-up'" ref="catchUpPanelRef" :keyword="keyword" />

      <template v-else>
        <!-- 4 状态筛选胶囊，与告警/作业/Worker 顺序一致 -->
        <div class="m-tabs" role="group" :aria-label="t('common.status')">
          <button
            v-for="opt in filterOptions"
            :key="opt.value"
            type="button"
            :aria-pressed="filter === opt.value"
            class="m-tab"
            :class="{ 'm-tab--active': filter === opt.value }"
            @click="filter = opt.value as ApprovalFilter"
          >
            <span class="m-tab__label">{{ opt.label }}</span>
            <span
              v-if="counts[opt.value] > 0"
              class="m-tab__badge"
              :class="badgeToneFor(opt.value)"
            >
              {{ counts[opt.value] > 99 ? '99+' : counts[opt.value] }}
            </span>
          </button>
        </div>

        <div
          v-if="canMutateConfig && !writesFrozen && batchEligibleRows.length > 1"
          class="m-batch-bar"
        >
          <span class="m-batch-bar__info">
            {{ t('mobile.approvals.batchPendingCount', { n: batchEligibleRows.length }) }}
          </span>
          <button
            type="button"
            class="m-btn m-btn--primary m-batch-bar__btn"
            :disabled="Boolean(busyApproval) || batchApproving"
            @click="batchApproveVisible"
          >
            <CircleCheck :size="15" aria-hidden="true" />
            {{ t('mobile.approvals.batchApprove') }}
          </button>
        </div>

        <MSkeleton v-if="loading && filtered.length === 0" :count="3" />
        <MEmptyState
          v-else-if="!loadError && filtered.length === 0"
          :tone="keyword || filter !== 'all' ? 'search' : 'empty'"
          :title="
            keyword
              ? t('mobile.common.emptyForSearch')
              : t(
                  filter === 'pending'
                    ? 'mobile.approvals.noPending'
                    : 'mobile.approvals.noMatched',
                )
          "
          :primary-action-label="
            keyword || filter !== 'all'
              ? t('mobile.emptyState.clearFilters')
              : t('mobile.emptyState.refresh')
          "
          :loading="loading"
          @primary="keyword || filter !== 'all' ? clearApprovalFilters() : load()"
        />
        <MEmptyState
          v-if="loadError && rows.length === 0"
          class="m-load-error"
          tone="error"
          :title="t('mobile.common.loadFail')"
          :primary-action-label="t('common.retry')"
          @primary="load()"
        />
        <div v-else-if="loadError" class="m-empty m-load-error" role="alert">
          <span>{{ t('mobile.common.loadFail') }}</span>
          <button class="m-btn" type="button" @click="load()">{{ t('common.retry') }}</button>
        </div>
        <div v-if="countsError" class="m-count-error" role="status">
          {{ t('mobile.approvals.countsUnavailable') }}
          <button class="m-btn" type="button" @click="load()">{{ t('common.retry') }}</button>
        </div>

        <template v-for="group in approvalDisplayGroups" :key="group.key">
          <div v-if="group.type === 'wallet'" class="m-wallet-stack">
            <div
              v-for="(row, idx) in group.rows"
              :key="row.approvalNo"
              :class="[
                'm-card',
                'm-wallet-card',
                isWalletExpanded(row.approvalNo) && 'm-wallet-card--expanded',
                chipToCardTone(statusChipClass(row.approvalStatus)),
              ]"
              :style="{
                zIndex: isWalletExpanded(row.approvalNo) ? group.rows.length + 2 : idx + 1,
              }"
              @click="toggleWallet(row.approvalNo)"
            >
              <div class="m-card__row m-wallet-card__tab">
                <button
                  type="button"
                  class="m-card__title m-card__title-btn"
                  :aria-expanded="isWalletExpanded(row.approvalNo)"
                  @click.stop="toggleWallet(row.approvalNo)"
                >
                  {{ approvalTitle(row) }}
                </button>
                <div class="m-wallet-card__tab-right">
                  <span
                    v-if="!isWalletExpanded(row.approvalNo) && row.approvalNo"
                    class="m-wallet-card__tab-meta"
                  >
                    {{ row.approvalNo }}
                  </span>
                  <span :class="['m-chip', statusChipClass(row.approvalStatus)]">
                    {{ resolveEnumLabel('approvalStatus', row.approvalStatus) }}
                  </span>
                </div>
              </div>
              <div
                :class="[
                  'm-wallet-card__collapse',
                  isWalletExpanded(row.approvalNo) && 'm-wallet-card__collapse--open',
                ]"
                :aria-hidden="!isWalletExpanded(row.approvalNo)"
                :inert="!isWalletExpanded(row.approvalNo)"
                @click.stop
              >
                <div class="m-wallet-card__collapse-inner">
                  <div class="m-wallet-card__body">
                    <div class="m-card__sub">
                      {{ t('mobile.approvals.approvalNo') }}:
                      <button
                        type="button"
                        class="m-copy-text"
                        :aria-label="`${t('common.copy')} ${t('mobile.approvals.approvalNo')} ${row.approvalNo}`"
                        @click.stop="copy(row.approvalNo, 'approvalNo')"
                      >
                        {{ row.approvalNo }}
                      </button>
                    </div>
                    <div class="m-card__meta">
                      <div class="m-card__meta-wide m-card__meta-inline">
                        <span class="m-card__meta-key">{{ t('mobile.approvals.target') }}</span>
                        <span class="m-approval-card__value">
                          {{ resolveEnumLabel('approvalTargetType', row.targetType) }}/<wbr />{{
                            row.targetId || '—'
                          }}
                        </span>
                      </div>
                      <div class="m-card__meta-wide m-card__meta-inline">
                        <span class="m-card__meta-key">{{ t('mobile.approvals.submitter') }}</span>
                        <span class="m-approval-card__value">{{ row.requesterId || '—' }}</span>
                      </div>
                      <div class="m-card__meta-wide m-card__meta-inline">
                        <span class="m-card__meta-key">{{ t('mobile.tenants.created') }}</span>
                        <span class="m-approval-card__value">
                          <MRelativeTime :value="row.createdAt" />
                        </span>
                      </div>
                      <div v-if="row.rejectionReason" class="m-card__meta-wide m-card__meta-inline">
                        <span class="m-card__meta-key">{{
                          t('mobile.approvals.rejectionReason')
                        }}</span>
                        <span class="m-approval-card__value">{{ row.rejectionReason }}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div
            v-else
            :class="['m-card', chipToCardTone(statusChipClass(group.row.approvalStatus))]"
          >
            <div class="m-card__row">
              <div class="m-card__title">
                {{ approvalTitle(group.row) }}
              </div>
              <span :class="['m-chip', statusChipClass(group.row.approvalStatus)]">
                {{ resolveEnumLabel('approvalStatus', group.row.approvalStatus) }}
              </span>
            </div>
            <div class="m-card__sub">
              {{ t('mobile.approvals.approvalNo') }}:
              <button
                type="button"
                class="m-copy-text"
                :aria-label="`${t('common.copy')} ${t('mobile.approvals.approvalNo')} ${group.row.approvalNo}`"
                @click.stop="copy(group.row.approvalNo, 'approvalNo')"
              >
                {{ group.row.approvalNo }}
              </button>
            </div>
            <div class="m-card__meta">
              <div class="m-card__meta-wide m-card__meta-inline">
                <span class="m-card__meta-key">{{ t('mobile.approvals.target') }}</span>
                <span class="m-approval-card__value">
                  {{ resolveEnumLabel('approvalTargetType', group.row.targetType) }}/<wbr />{{
                    group.row.targetId || '—'
                  }}
                </span>
              </div>
              <div class="m-card__meta-wide m-card__meta-inline">
                <span class="m-card__meta-key">{{ t('mobile.approvals.submitter') }}</span>
                <span class="m-approval-card__value">{{ group.row.requesterId || '—' }}</span>
              </div>
              <div class="m-card__meta-wide m-card__meta-inline">
                <span class="m-card__meta-key">{{ t('mobile.tenants.created') }}</span>
                <span class="m-approval-card__value">
                  <MRelativeTime :value="group.row.createdAt" />
                </span>
              </div>
              <div v-if="group.row.rejectionReason" class="m-card__meta-wide m-card__meta-inline">
                <span class="m-card__meta-key">{{ t('mobile.approvals.rejectionReason') }}</span>
                <span class="m-approval-card__value">{{ group.row.rejectionReason }}</span>
              </div>
            </div>
            <div v-if="isPending(group.row)" class="m-card__actions">
              <div
                v-if="selfApprovalBlocked(group.row)"
                class="m-card__notice m-card__notice--inline"
                role="status"
              >
                <Info :size="13" aria-hidden="true" />
                <span>{{ t('mobile.approvals.selfApprovalForbidden') }}</span>
              </div>
              <button
                class="m-btn m-btn--plain-danger"
                :disabled="
                  !canMutateConfig || writesFrozen || busyApproval !== null || batchApproving
                "
                data-track="approvals.reject"
                @click="decide(group.row, 'reject')"
              >
                <CircleX :size="16" aria-hidden="true" />
                {{ t('mobile.approvals.reject') }}
              </button>
              <button
                class="m-btn m-btn--primary"
                :disabled="
                  !canMutateConfig ||
                  writesFrozen ||
                  busyApproval !== null ||
                  batchApproving ||
                  selfApprovalBlocked(group.row)
                "
                :title="
                  selfApprovalBlocked(group.row)
                    ? t('mobile.approvals.selfApprovalForbidden')
                    : undefined
                "
                data-track="approvals.approve"
                @click="decide(group.row, 'approve')"
              >
                <CircleCheck :size="16" aria-hidden="true" />
                {{ t('mobile.approvals.approve') }}
              </button>
            </div>
          </div>
        </template>
        <div v-if="filtered.length > 0" class="m-load-more">
          <div v-if="loadMoreError" role="alert">{{ t('mobile.common.loadFail') }}</div>
          <button
            v-if="hasMore"
            type="button"
            class="m-btn m-load-more__icon-btn"
            :disabled="loading"
            :aria-label="
              loading
                ? t('mobile.common.loadingMore')
                : loadMoreError
                  ? t('common.retry')
                  : t('mobile.common.loadMore')
            "
            :title="
              loading
                ? t('mobile.common.loadingMore')
                : loadMoreError
                  ? t('common.retry')
                  : t('mobile.common.loadMore')
            "
            @click="loadMore"
          >
            <Loader2 v-if="loading" :size="18" class="m-spin" aria-hidden="true" />
            <RotateCcw v-else-if="loadMoreError" :size="17" aria-hidden="true" />
            <ChevronsDown v-else :size="18" aria-hidden="true" />
          </button>
          <span v-else>{{ t('mobile.common.noMore') }}</span>
        </div>
      </template>
    </div>
  </MPullRefresh>
</template>

<script setup lang="ts">
  import { computed, onUnmounted, ref, watch } from 'vue'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import {
    completeListTaskPhase,
    currentTaskPath,
    startTaskPhaseForCurrentPath,
  } from '@/utils/taskPerformance'
  import { usePermission } from '@/composables/usePermission'
  import { chipToCardTone } from './mobileCardTone'
  import { useWalletStack } from './composables/useWalletStack'
  import { useI18n } from 'vue-i18n'
  import { useRoute, useRouter } from 'vue-router'
  import { ChevronsDown, CircleCheck, CircleX, Info, Loader2, RotateCcw } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import { confirmActionSheet } from '@/layout-mobile/MActionSheet'
  import { useTenantStore } from '@/stores/tenant'
  import { useAuthStore } from '@/stores/auth'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { useCopy } from '@/composables/useCopy'
  import MPullRefresh from '@/layout-mobile/MPullRefresh.vue'
  import MSkeleton from '@/layout-mobile/MSkeleton.vue'
  import MSearchBar from '@/layout-mobile/MSearchBar.vue'
  import MEmptyState from '@/layout-mobile/MEmptyState.vue'
  import MRelativeTime from '@/layout-mobile/MRelativeTime.vue'
  import { useRegisterMobileTopSearch } from '@/layout-mobile/useMobileTopSearch'
  import { useMobileSearchToggle } from './composables/useMobileSearchToggle'
  import MCatchUpPanel from './components/MCatchUpPanel.vue'
  import { queryApprovalsPage, approveOne, rejectOne, batchApprove } from '@/api/approvals'
  import type { ConsoleApprovalCommandResponse } from '@/types/console-api'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { isSelfApprovalBlocked } from '@/utils/approvalPermission'

  const { t, te } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()
  const auth = useAuthStore()
  const { canMutateConfig } = usePermission()
  const listScope = useTenantRequestScope()
  const actionScope = useTenantRequestScope()
  const { copy } = useCopy()
  const { writesFrozen, ensureWriteAvailable } = useWriteAvailability()

  function clearApprovalFilters() {
    keyword.value = ''
    if (filter.value !== 'all') {
      filter.value = 'all'
      return
    }
    void load()
  }

  type ApprovalSection = 'general' | 'catch-up'
  const route = useRoute()
  const router = useRouter()
  const sectionOptions = computed(() => [
    { value: 'general', label: t('mobile.approvals.sectionGeneral') },
    { value: 'catch-up', label: t('mobile.approvals.sectionCatchUp') },
  ])
  const section = computed<ApprovalSection>({
    get: () => (route.query.tab === 'catch-up' ? 'catch-up' : 'general'),
    set: (value) => {
      const { tab: _tab, ...rest } = route.query
      void router.replace({ query: value === 'catch-up' ? { ...rest, tab: value } : rest })
    },
  })
  const catchUpPanelRef = ref<{ load: () => Promise<void> } | null>(null)
  async function refreshCurrent() {
    if (section.value === 'catch-up') await catchUpPanelRef.value?.load()
    else await load()
  }

  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  import { useEnumLabel } from '@/composables/useEnumLabel'
  const { resolveEnumLabel } = useEnumLabel({ emptyText: '—', metaEnums })
  const loading = ref(false)
  const loadError = ref(false)
  const loadMoreError = ref(false)
  const countsError = ref(false)
  const busyApproval = ref<string | null>(null)
  const rows = ref<ConsoleApprovalCommandResponse[]>([])
  const page = ref(1)
  const pageSize = 30
  const total = ref(0)
  const hasMore = ref(false)
  const statusTotals = ref<Record<string, number>>({})

  type ApprovalFilter = 'pending' | 'approved' | 'rejected' | 'all'
  const filter = ref<ApprovalFilter>('pending')
  const keyword = ref('')
  let searchTimer: ReturnType<typeof setTimeout> | null = null
  const searchOpen = ref(false)
  const searchBarRef = ref<{ focus: () => void } | null>(null)
  const { toggleSearch } = useMobileSearchToggle({
    searchOpen,
    searchBarRef,
    keyword,
  })
  useRegisterMobileTopSearch({
    active: searchOpen,
    label: t('mobile.common.search'),
    toggle: toggleSearch,
  })

  const filterOptions = computed(() => [
    { value: 'pending', label: t('mobile.approvals.filterPending') },
    { value: 'approved', label: t('mobile.approvals.filterApproved') },
    { value: 'rejected', label: t('mobile.approvals.filterRejected') },
    { value: 'all', label: t('mobile.approvals.filterAll') },
  ])

  // 各 tab 的 count
  const counts = computed<Record<string, number>>(() => ({
    pending: statusTotals.value.PENDING ?? 0,
    approved: (statusTotals.value.APPROVED ?? 0) + (statusTotals.value.EXECUTED ?? 0),
    rejected: statusTotals.value.REJECTED ?? 0,
    all: statusTotals.value.ALL ?? 0,
  }))

  function badgeToneFor(filterKey: string) {
    if (filterKey === 'pending') return 'm-tab__badge--warning'
    if (filterKey === 'approved') return 'm-tab__badge--success'
    if (filterKey === 'rejected') return 'm-tab__badge--danger'
    return '' // all → 默认灰
  }

  const filtered = computed(() => rows.value)

  const {
    groups: approvalDisplayGroups,
    isExpanded: isWalletExpanded,
    toggle: toggleWallet,
    collapseAll: collapseAllWallets,
  } = useWalletStack<ConsoleApprovalCommandResponse, string>({
    rows: filtered,
    getId: (row) => row.approvalNo,
    isQuiet: (row) => row.approvalStatus === 'APPROVED' || row.approvalStatus === 'EXECUTED',
  })

  watch(filter, () => collapseAllWallets())

  function approvalTitle(row: ConsoleApprovalCommandResponse) {
    const typeLabel = resolveEnumLabel('approvalType', row.approvalType)
    if (!row.actionType || row.actionType === row.approvalType) return typeLabel
    const actionLabel = resolveEnumLabel('approvalActionType', row.actionType)
    if (!actionLabel || actionLabel === typeLabel) return typeLabel
    return `${typeLabel} · ${actionLabel}`
  }

  function isPending(row: ConsoleApprovalCommandResponse) {
    return row.approvalStatus === 'PENDING'
  }

  function statusChipClass(status?: string | null) {
    switch (status) {
      case 'PENDING':
        return 'm-chip--warning'
      case 'APPROVED':
      case 'EXECUTED':
        return 'm-chip--success'
      case 'REJECTED':
        return 'm-chip--danger'
      default:
        return 'm-chip--info'
    }
  }

  function generalApprovalFilters(value: string) {
    return {
      excludeApprovalTypes: 'CATCH_UP',
      ...(value ? { keyword: value } : {}),
    }
  }

  function selfApprovalBlocked(row: ConsoleApprovalCommandResponse) {
    return isSelfApprovalBlocked(row.approvalType, row.requesterId, auth.userInfo)
  }

  type QueryContext = { tenantId: string; filter: ApprovalFilter; keyword: string }

  async function refreshCounts(context: QueryContext) {
    const base = generalApprovalFilters(context.keyword)
    const [all, pending, approved, executed, rejected] = await Promise.all([
      queryApprovalsPage(context.tenantId, 1, 1, base),
      queryApprovalsPage(context.tenantId, 1, 1, { ...base, approvalStatus: 'PENDING' }),
      queryApprovalsPage(context.tenantId, 1, 1, { ...base, approvalStatus: 'APPROVED' }),
      queryApprovalsPage(context.tenantId, 1, 1, { ...base, approvalStatus: 'EXECUTED' }),
      queryApprovalsPage(context.tenantId, 1, 1, { ...base, approvalStatus: 'REJECTED' }),
    ])
    return {
      ALL: all.total ?? 0,
      PENDING: pending.total ?? 0,
      APPROVED: approved.total ?? 0,
      EXECUTED: executed.total ?? 0,
      REJECTED: rejected.total ?? 0,
    }
  }

  async function queryCurrentPage(requestedPage: number, context: QueryContext) {
    const base = generalApprovalFilters(context.keyword)
    if (context.filter === 'approved') {
      const [approved, executed] = await Promise.all([
        queryApprovalsPage(context.tenantId, requestedPage, pageSize, {
          ...base,
          approvalStatus: 'APPROVED',
        }),
        queryApprovalsPage(context.tenantId, requestedPage, pageSize, {
          ...base,
          approvalStatus: 'EXECUTED',
        }),
      ])
      return {
        items: [...(approved.items ?? []), ...(executed.items ?? [])].sort((a, b) => {
          const rightCreatedAt = String(b.createdAt ?? '')
          const leftCreatedAt = String(a.createdAt ?? '')
          return rightCreatedAt.localeCompare(leftCreatedAt)
        }),
        total: (approved.total ?? 0) + (executed.total ?? 0),
      }
    }
    const status =
      context.filter === 'pending'
        ? 'PENDING'
        : context.filter === 'rejected'
          ? 'REJECTED'
          : undefined
    return queryApprovalsPage(context.tenantId, requestedPage, pageSize, {
      ...base,
      ...(status ? { approvalStatus: status } : {}),
    })
  }

  async function load(reset = true, preserveView = false) {
    const scope = listScope.begin()
    const taskPath = currentTaskPath()
    if (!scope.tenantId) {
      rows.value = []
      loading.value = false
      completeListTaskPhase('failure', taskPath)
      return
    }
    const context = {
      tenantId: scope.tenantId,
      filter: filter.value,
      keyword: keyword.value.trim(),
    }
    const requestedPage = reset ? 1 : page.value + 1
    if (reset) {
      if (!preserveView) {
        rows.value = []
        statusTotals.value = {}
        total.value = 0
        hasMore.value = false
      }
      countsError.value = false
    }
    loading.value = true
    loadError.value = false
    loadMoreError.value = false
    try {
      const result = await queryCurrentPage(requestedPage, context)
      if (!listScope.isCurrent(scope)) return
      page.value = requestedPage
      const next = result.items ?? []
      rows.value = reset ? next : [...rows.value, ...next]
      total.value = result.total ?? rows.value.length
      hasMore.value = rows.value.length < total.value
      if (reset) {
        completeListTaskPhase('success', taskPath)
        try {
          const resultCounts = await refreshCounts(context)
          if (listScope.isCurrent(scope)) statusTotals.value = resultCounts
        } catch {
          if (listScope.isCurrent(scope)) countsError.value = true
        }
      }
    } catch {
      if (!listScope.isCurrent(scope)) return
      if (reset) {
        completeListTaskPhase('failure', taskPath)
        rows.value = []
        loadError.value = true
      } else {
        loadMoreError.value = true
      }
    } finally {
      if (listScope.isCurrent(scope)) loading.value = false
    }
  }

  async function loadMore() {
    if (loading.value || !hasMore.value) return
    await load(false)
  }

  const batchApproving = ref(false)
  // 单笔与批量共享独占锁令牌：仅持有令牌的请求能释放自己的锁，防止筛选切换或并发操作导致按钮永久锁死
  const activeActionToken = ref<symbol | null>(null)
  const batchEligibleRows = computed(() =>
    filtered.value.filter((item) => isPending(item) && !selfApprovalBlocked(item)),
  )

  function releaseActionLock(token: symbol) {
    if (activeActionToken.value !== token) return
    activeActionToken.value = null
    batchApproving.value = false
    busyApproval.value = null
  }

  async function batchApproveVisible() {
    if (
      !canMutateConfig.value ||
      !ensureWriteAvailable() ||
      activeActionToken.value !== null ||
      batchApproving.value ||
      busyApproval.value
    ) {
      return
    }
    const targets = [...batchEligibleRows.value]
    if (targets.length === 0) return
    const targetSignatures = targets.map((item) => ({
      approvalNo: item.approvalNo,
      requesterId: item.requesterId ?? '',
    }))
    const actor = auth.userInfo?.username ?? auth.userInfo?.userId
    const scope = actionScope.begin()
    const lockToken = Symbol('batch-approve')
    activeActionToken.value = lockToken
    batchApproving.value = true
    try {
      await confirmActionSheet(
        t('mobile.approvals.confirmBatchApprove', { n: targets.length }),
        t('mobile.approvals.batchApprove'),
        {
          type: 'warning',
          confirmButtonText: t('mobile.approvals.approve'),
          cancelButtonText: t('common.cancel'),
        },
      )
      // 确认后重验租户、账号、权限、写冻结及全部目标审批单，任一变化即取消，绝不静默替换提交对象
      const currentActor = auth.userInfo?.username ?? auth.userInfo?.userId
      const currentEligibleByNo = new Map(
        batchEligibleRows.value.map((item) => [item.approvalNo, item]),
      )
      const allTargetsUnchanged = targetSignatures.every((sig) => {
        const latest = currentEligibleByNo.get(sig.approvalNo)
        return latest != null && (latest.requesterId ?? '') === sig.requesterId
      })
      if (
        !actionScope.isCurrent(scope) ||
        !canMutateConfig.value ||
        writesFrozen.value ||
        actor !== currentActor ||
        !allTargetsUnchanged
      ) {
        ElMessage.warning(t('mobile.approvals.batchTargetsChanged'))
        return
      }
      const results = await batchApprove({
        tenantId: scope.tenantId,
        approvalNos: targetSignatures.map((item) => item.approvalNo),
      })
      if (!actionScope.isCurrent(scope)) return
      const succeeded = results.filter((r) => r.success).length
      const failed = results.length - succeeded
      if (failed === 0) {
        ElMessage.success(t('mobile.approvals.batchApproveSuccess', { n: succeeded }))
      } else {
        ElMessage.warning(
          t('mobile.approvals.batchApprovePartial', { ok: succeeded, fail: failed }),
        )
      }
      await load()
    } catch {
      /* 取消或接口失败由统一拦截器提示 */
    } finally {
      releaseActionLock(lockToken)
    }
  }

  async function decide(row: ConsoleApprovalCommandResponse, decision: 'approve' | 'reject') {
    if (
      !canMutateConfig.value ||
      !ensureWriteAvailable() ||
      activeActionToken.value !== null ||
      batchApproving.value ||
      busyApproval.value
    ) {
      return
    }
    if (decision === 'approve' && selfApprovalBlocked(row)) return
    const scope = actionScope.begin()
    const actor = auth.userInfo?.username ?? auth.userInfo?.userId
    const isCurrent = () =>
      actionScope.isCurrent(scope) &&
      canMutateConfig.value &&
      !writesFrozen.value &&
      actor === (auth.userInfo?.username ?? auth.userInfo?.userId)
    const targetIsCurrent = () =>
      isCurrent() &&
      rows.value.some((item) => item.approvalNo === row.approvalNo && isPending(item))
    if (!targetIsCurrent()) return
    const lockToken = Symbol('single-decide')
    activeActionToken.value = lockToken
    busyApproval.value = row.approvalNo
    try {
      const actionLabel =
        decision === 'approve' ? t('mobile.approvals.approve') : t('mobile.approvals.reject')
      await confirmActionSheet(`${actionLabel} ${row.approvalNo}?`, actionLabel, {
        type: 'warning',
        confirmButtonText: actionLabel,
        cancelButtonText: t('common.cancel'),
      })
      if (!targetIsCurrent()) return
      if (decision === 'approve') await approveOne(row.approvalNo, { tenantId: scope.tenantId })
      else await rejectOne(row.approvalNo, { tenantId: scope.tenantId })
      if (!isCurrent()) return
      ElMessage.success(
        t(
          decision === 'approve'
            ? 'mobile.approvals.approvedToast'
            : 'mobile.approvals.rejectedToast',
        ),
      )
      await load()
    } catch {
      /* 取消或接口失败由现有交互处理。 */
    } finally {
      releaseActionLock(lockToken)
    }
  }

  watch(
    () => tenant.tenantId,
    (tenantId) => {
      if (searchTimer) clearTimeout(searchTimer)
      rows.value = []
      statusTotals.value = {}
      hasMore.value = false
      loadError.value = false
      loadMoreError.value = false
      countsError.value = false
      busyApproval.value = null
      if (!tenantId) loading.value = false
    },
    { flush: 'sync' },
  )
  useTenantReload(() => load(true))
  watch(
    filter,
    () => {
      actionScope.begin()
      busyApproval.value = null
      if (searchTimer) clearTimeout(searchTimer)
      // 同租户切换状态筛选时保留当前徽章与列表直至新数据返回，彻底消除顶部徽章与骨架屏闪烁
      void load(true, true)
    },
    { flush: 'sync' },
  )
  watch(
    keyword,
    () => {
      if (section.value !== 'general') return
      startTaskPhaseForCurrentPath('search-result')
      if (searchTimer) clearTimeout(searchTimer)
      actionScope.begin()
      busyApproval.value = null
      listScope.begin()
      rows.value = []
      statusTotals.value = {}
      hasMore.value = false
      loadError.value = false
      loadMoreError.value = false
      countsError.value = false
      loading.value = true
      searchTimer = setTimeout(() => void load(true), 300)
    },
    { flush: 'sync' },
  )
  onUnmounted(() => {
    if (searchTimer) clearTimeout(searchTimer)
  })
</script>

<style scoped>
  .m-approval-card__value {
    min-width: 0;
    text-align: end;
  }

  .m-load-error,
  .m-count-error {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 12px;
    color: var(--ios-label-secondary);
  }

  .m-load-error {
    flex-direction: column;
  }

  .m-count-error .m-btn {
    flex: none;
  }
</style>
