<template>
  <MPullRefresh :on-refresh="load">
    <div class="m-page">
      <h1 class="sr-only">{{ t('mobile.jobs.title') }}</h1>

      <!-- 统一三层悬浮顺序：1. 搜索框 → 2. 主状态 Tab → 3. 小状态快筛 -->
      <transition name="m-reveal">
        <MSearchBar
          v-if="searchOpen"
          ref="searchBarRef"
          :model-value="searchKeyword"
          :placeholder="t('mobile.jobs.placeholderJobCode')"
          @update:model-value="onJobCodeInput"
        />
      </transition>

      <!-- 4 状态筛选胶囊，与告警/审批/Worker 顺序一致 -->
      <div class="m-tabs" role="tablist">
        <button
          v-for="opt in statusTabs"
          :key="opt.value"
          type="button"
          role="tab"
          :aria-selected="(query.instanceStatus || '') === opt.value"
          class="m-tab"
          :class="{ 'm-tab--active': (query.instanceStatus || '') === opt.value }"
          @click="onStatusTab(opt.value)"
        >
          <span class="m-tab__label">{{ opt.label }}</span>
          <span v-if="opt.badge > 0" class="m-tab__badge" :class="badgeToneFor(opt.value)">
            {{ opt.badge > 99 ? '99+' : opt.badge }}
          </span>
        </button>
      </div>

      <transition name="m-reveal">
        <div
          v-if="searchOpen"
          class="m-quick-filters m-quick-filters--sticky"
          role="group"
          :aria-label="t('mobile.common.search')"
        >
          <button
            v-for="preset in timePresets"
            :key="preset.value || 'all'"
            type="button"
            class="m-quick-filter"
            :class="{ 'm-quick-filter--active': timePreset === preset.value }"
            :aria-pressed="timePreset === preset.value"
            @click="selectTimePreset(preset.value)"
          >
            {{ preset.label }}
          </button>
          <span class="m-quick-filter__sep" aria-hidden="true" />
          <button
            type="button"
            class="m-quick-filter m-quick-filter--danger"
            :class="{ 'm-quick-filter--active': query.slaBreached }"
            :aria-pressed="query.slaBreached"
            @click="toggleSlaQuick"
          >
            {{ t('mobile.jobs.slaQuickToggle') }}
          </button>
        </div>
      </transition>

      <!-- SLA 违约筛选指示条:服务端按 deadline_at<now AND active status 过滤 -->
      <div v-if="slaBreachedOnly" class="m-filter-chip">
        <span class="m-filter-chip__label">
          {{
            loading || loadError
              ? t('mobile.jobs.slaFilterActive')
              : t('mobile.jobs.slaFilterChip', { total })
          }}
        </span>
        <button type="button" class="m-filter-chip__clear" @click="clearSlaFilter">
          {{ t('mobile.common.clear') }}
        </button>
      </div>

      <MSkeleton v-if="loading && rows.length === 0" :count="4" />
      <MEmptyState
        v-else-if="!loadError && rows.length === 0"
        :tone="hasActiveJobFilter ? 'search' : 'empty'"
        :title="slaBreachedOnly ? t('mobile.jobs.slaEmpty') : t('mobile.jobs.empty')"
        :description="t('mobile.jobs.emptyDesc')"
        :primary-action-label="
          hasActiveJobFilter ? t('mobile.emptyState.clearFilters') : t('mobile.emptyState.refresh')
        "
        :loading="loading"
        @primary="hasActiveJobFilter ? clearJobFilters() : load(true)"
      />
      <div v-if="loadError" class="m-empty m-load-error" role="alert">
        <div>{{ t('mobile.common.loadFail') }}</div>
        <button class="m-btn m-btn--primary" type="button" @click="() => load()">
          {{ t('common.retry') }}
        </button>
      </div>

      <template v-for="group in jobDisplayGroups" :key="group.key">
        <div
          v-if="group.type === 'wallet'"
          class="m-wallet-stack"
          :aria-label="t('mobile.jobs.filterCompleted')"
        >
          <div
            v-for="(row, idx) in group.rows"
            :key="row.id"
            :class="[
              'm-card',
              'm-wallet-card',
              isWalletExpanded(row.id) && 'm-card--clickable m-wallet-card--expanded',
              chipToCardTone(statusChipClass(row.instanceStatus)),
            ]"
            :style="{ zIndex: isWalletExpanded(row.id) ? group.rows.length + 2 : idx + 1 }"
            @click="onWalletCardClick(row)"
          >
            <div class="m-card__row m-wallet-card__tab">
              <button
                type="button"
                class="m-card__title m-job-card__detail"
                :aria-label="`${t('common.detail')} ${row.jobCode}`"
                @click.stop="isWalletExpanded(row.id) ? openDetail(row) : toggleWallet(row.id)"
              >
                {{ row.jobCode }}
              </button>
              <div class="m-wallet-card__tab-right">
                <span
                  v-if="!isWalletExpanded(row.id) && row.bizDate"
                  class="m-wallet-card__tab-meta"
                >
                  {{ row.bizDate }}
                </span>
                <span :class="['m-chip', statusChipClass(row.instanceStatus)]">
                  {{ resolveEnumLabel('instanceStatus', row.instanceStatus) }}
                </span>
              </div>
            </div>
            <div
              :class="[
                'm-wallet-card__collapse',
                isWalletExpanded(row.id) && 'm-wallet-card__collapse--open',
              ]"
              :aria-hidden="!isWalletExpanded(row.id)"
              :inert="!isWalletExpanded(row.id)"
            >
              <div class="m-wallet-card__collapse-inner">
                <div class="m-wallet-card__body">
                  <div class="m-card__sub m-job-card__instance">
                    <span class="m-job-card__instance-label">{{
                      t('mobile.jobs.instanceNo')
                    }}</span>
                    <button
                      type="button"
                      class="m-copy-text"
                      :aria-label="`${t('common.copy')} ${t('mobile.jobs.instanceNo')} ${row.instanceNo}`"
                      @click.stop="copy(row.instanceNo, 'instanceNo')"
                    >
                      {{ row.instanceNo }}
                    </button>
                  </div>
                  <div class="m-run-meta">
                    <div class="m-run-meta__group">
                      <div class="m-run-meta__item">
                        <span class="m-card__meta-key">{{ t('mobile.jobs.bizDate') }}</span>
                        <span class="m-run-meta__value">{{ row.bizDate }}</span>
                      </div>
                      <div class="m-run-meta__item">
                        <span class="m-card__meta-key">{{ t('mobile.jobs.trigger') }}</span>
                        <span class="m-run-meta__value">{{
                          resolveEnumLabel('triggerType', jobInstanceTriggerSource(row))
                        }}</span>
                      </div>
                      <div class="m-run-meta__item">
                        <span class="m-card__meta-key">{{ t('mobile.jobs.priority') }}</span>
                        <span class="m-run-meta__value">{{ row.priority }}</span>
                      </div>
                    </div>
                    <div class="m-run-meta__group m-run-meta__times">
                      <div class="m-run-meta__item">
                        <span class="m-card__meta-key">{{ t('mobile.jobs.startedAt') }}</span>
                        <span class="m-run-meta__value">
                          <MRelativeTime :value="row.startedAt" />
                        </span>
                      </div>
                      <div v-if="row.finishedAt" class="m-run-meta__item">
                        <span class="m-card__meta-key">{{ t('mobile.jobs.finishedAt') }}</span>
                        <span class="m-run-meta__value">
                          <MRelativeTime :value="row.finishedAt" />
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div
          v-else
          :class="[
            'm-card',
            'm-card--clickable',
            chipToCardTone(statusChipClass(group.row.instanceStatus)),
          ]"
          @click="openDetail(group.row)"
        >
          <div class="m-card__row">
            <button
              type="button"
              class="m-card__title m-job-card__detail"
              :aria-label="`${t('common.detail')} ${group.row.jobCode}`"
              @click.stop="openDetail(group.row)"
            >
              {{ group.row.jobCode }}
            </button>
            <span :class="['m-chip', statusChipClass(group.row.instanceStatus)]">
              {{ resolveEnumLabel('instanceStatus', group.row.instanceStatus) }}
            </span>
          </div>
          <div class="m-card__sub m-job-card__instance">
            <span v-if="group.row.bizDate" class="m-job-card__bizdate">{{
              group.row.bizDate
            }}</span>
            <span v-if="group.row.bizDate" aria-hidden="true">·</span>
            <button
              type="button"
              class="m-copy-text"
              :aria-label="`${t('common.copy')} ${t('mobile.jobs.instanceNo')} ${group.row.instanceNo}`"
              @click.stop="copy(group.row.instanceNo, 'instanceNo')"
            >
              {{ group.row.instanceNo }}
            </button>
          </div>
          <!-- 运行中：突出进度条与已耗时 -->
          <div v-if="group.row.instanceStatus === 'RUNNING'" class="m-job-progress">
            <div class="m-job-progress__track" aria-hidden="true">
              <div
                class="m-job-progress__fill"
                :class="{
                  'm-job-progress__fill--indeterminate': jobProgressPercent(group.row) === null,
                }"
                :style="
                  jobProgressPercent(group.row) !== null
                    ? { width: `${jobProgressPercent(group.row)}%` }
                    : undefined
                "
              />
            </div>
            <div class="m-job-progress__meta">
              <span v-if="jobProgressPercent(group.row) !== null" class="m-job-progress__pct">
                {{ jobProgressPercent(group.row) }}%
              </span>
              <span v-if="jobPartitionText(group.row)" class="m-job-progress__partitions">
                {{ jobPartitionText(group.row) }}
              </span>
              <span v-if="jobElapsedText(group.row)" class="m-job-progress__elapsed">
                {{ t('mobile.jobs.elapsed', { duration: jobElapsedText(group.row) }) }}
              </span>
            </div>
          </div>
          <!-- 失败态：主次分明（主体分类/错误码醒目置顶，正文摘要最多 2 行不漏字） -->
          <div v-else-if="jobFailureDisplay(group.row)" class="m-job-failure-reason">
            <div v-if="jobFailureDisplay(group.row)?.label" class="m-job-failure-reason__label">
              {{ jobFailureDisplay(group.row)?.label }}
            </div>
            <span v-if="jobFailureDisplay(group.row)?.message" class="m-job-failure-reason__text">
              {{ jobFailureDisplay(group.row)?.message }}
            </span>
          </div>
          <div class="m-job-compact-meta">
            <span>{{ resolveEnumLabel('triggerType', jobInstanceTriggerSource(group.row)) }}</span>
            <span v-if="group.row.startedAt" aria-hidden="true">·</span>
            <MRelativeTime v-if="group.row.startedAt" :value="group.row.startedAt" />
            <template v-if="jobElapsedText(group.row) && group.row.instanceStatus !== 'RUNNING'">
              <span aria-hidden="true">·</span>
              <span>{{ t('mobile.jobs.elapsed', { duration: jobElapsedText(group.row) }) }}</span>
            </template>
          </div>
          <div
            v-if="
              canWriteSystem &&
              (group.row.instanceStatus === 'RUNNING' || group.row.instanceStatus === 'FAILED')
            "
            class="m-card__actions"
            @click.stop
          >
            <button
              v-if="group.row.instanceStatus === 'FAILED'"
              type="button"
              class="m-btn m-btn--primary"
              :disabled="writesFrozen"
              data-track="jobs.retry"
              @click="retry(group.row)"
            >
              <RotateCcw :size="16" aria-hidden="true" />
              {{ t('mobile.jobs.retry') }}
            </button>
            <button
              v-if="group.row.instanceStatus === 'RUNNING'"
              type="button"
              class="m-btn"
              :disabled="writesFrozen"
              data-track="jobs.more"
              @click="openRunningActions(group.row)"
            >
              <MoreHorizontal :size="16" aria-hidden="true" />
              {{ t('mobile.jobs.moreActions') }}
            </button>
          </div>
        </div>
      </template>

      <div v-if="rows.length > 0" class="m-load-more">
        <div v-if="loadMoreError" class="m-load-error" role="alert">
          <span>{{ t('mobile.common.loadFail') }}</span>
          <button class="m-btn" type="button" @click="loadMore">{{ t('common.retry') }}</button>
        </div>
        <button
          v-else-if="hasMore"
          type="button"
          class="m-btn m-load-more__icon-btn"
          :disabled="loadingMore"
          :aria-label="loadingMore ? t('mobile.common.loadingMore') : t('mobile.common.loadMore')"
          :title="loadingMore ? t('mobile.common.loadingMore') : t('mobile.common.loadMore')"
          @click="loadMore"
        >
          <Loader2 v-if="loadingMore" :size="18" class="m-spin" aria-hidden="true" />
          <ChevronsDown v-else :size="18" aria-hidden="true" />
        </button>
        <span v-else class="m-infinite__text">{{ t('mobile.common.noMore') }}</span>
      </div>
    </div>
  </MPullRefresh>
</template>

<script setup lang="ts">
  import { jobInstanceTriggerSource } from '@/utils/jobInstanceTrigger'
  import { computed, reactive, ref, watch } from 'vue'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useRoute, useRouter } from 'vue-router'
  import { chipToCardTone } from './mobileCardTone'
  import { jobInstanceStatusChipClass } from './mobileJobStatus'
  import { useWalletStack } from './composables/useWalletStack'
  import { useI18n } from 'vue-i18n'
  import { ChevronsDown, Loader2, MoreHorizontal, RotateCcw } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import { confirmActionSheet, presentActionMenu } from '@/layout-mobile/MActionSheet'
  import MEmptyState from '@/layout-mobile/MEmptyState.vue'
  import MRelativeTime from '@/layout-mobile/MRelativeTime.vue'
  import { useTenantStore } from '@/stores/tenant'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import MPullRefresh from '@/layout-mobile/MPullRefresh.vue'
  import MSkeleton from '@/layout-mobile/MSkeleton.vue'
  import MSearchBar from '@/layout-mobile/MSearchBar.vue'
  import { useRegisterMobileTopSearch } from '@/layout-mobile/useMobileTopSearch'
  import { useMobileSearchToggle } from './composables/useMobileSearchToggle'
  import { decodeErrorEntities } from './mobileErrorText'
  import {
    isInstanceNoInput,
    isTraceIdInput,
    parseNumericIdInput,
    resolveTimePresetRange,
    type MobileTimePreset,
  } from '@/layout-mobile/mobileSearchUtils'
  import { useCopy } from '@/composables/useCopy'
  import { usePermission } from '@/composables/usePermission'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { instanceApi } from '@/api/instance'
  import { safeParseJson } from '@/utils/safeJson'
  import {
    completeListTaskPhase,
    currentTaskPath,
    startTaskPhaseForCurrentPath,
  } from '@/utils/taskPerformance'
  import type { ConsoleJobInstanceResponse } from '@/types/console-api'

  const route = useRoute()
  const router = useRouter()
  const { t, te } = useI18n({ useScope: 'global' })

  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  import { useEnumLabel } from '@/composables/useEnumLabel'
  const { resolveEnumLabel } = useEnumLabel({ emptyText: '—', metaEnums })

  const tenant = useTenantStore()
  const { copy } = useCopy()
  const { canWriteSystem } = usePermission()
  const { writesFrozen } = useWriteAvailability()
  const loading = ref(false)
  const loadError = ref(false)
  const loadingMore = ref(false)
  const loadMoreError = ref(false)
  const rows = ref<ConsoleJobInstanceResponse[]>([])
  const total = ref(0)
  const statusTotals = ref<Record<string, number>>({})
  let requestSequence = 0

  // 4 状态 tab — '' = 全部（统一置最右，与告警/审批/投递一致）。
  // RUNNING/FAILED/COMPLETED 是 oncall 三大高频档,其它细分状态压在「全部」里。
  const statusTabs = computed<Array<{ value: string; label: string; badge: number }>>(() => [
    {
      value: 'RUNNING',
      label: t('mobile.jobs.filterRunning'),
      badge: statusTotals.value.RUNNING ?? 0,
    },
    {
      value: 'FAILED',
      label: t('mobile.jobs.filterFailed'),
      badge: statusTotals.value.FAILED ?? 0,
    },
    {
      value: 'SUCCESS',
      label: t('mobile.jobs.filterCompleted'),
      badge: statusTotals.value.SUCCESS ?? 0,
    },
    { value: '', label: t('mobile.jobs.filterAll'), badge: statusTotals.value.ALL ?? 0 },
  ])

  function badgeToneFor(statusValue: string) {
    if (statusValue === 'RUNNING') return 'm-tab__badge--info'
    if (statusValue === 'FAILED') return 'm-tab__badge--danger'
    if (statusValue === 'SUCCESS') return 'm-tab__badge--success'
    return ''
  }

  const FAILED_JOB_STATUS_CSV = 'FAILED,PARTIAL_FAILED'
  const FAILED_JOB_STATUS_SET = new Set(['FAILED', 'PARTIAL_FAILED'])

  function readRouteText(v: unknown): string {
    const raw = Array.isArray(v) ? v[0] : v
    return typeof raw === 'string' ? raw.trim() : ''
  }

  function resolveInitialStatusTab(): string {
    const statusesCsv = readRouteText(route.query.statuses).toUpperCase()
    if (statusesCsv) {
      const parts = statusesCsv
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
      if (parts.some((s) => FAILED_JOB_STATUS_SET.has(s))) return 'FAILED'
      if (parts.length === 1) return parts[0]
    }
    const single = readRouteText(route.query.status).toUpperCase()
    if (FAILED_JOB_STATUS_SET.has(single)) return 'FAILED'
    return single
  }

  function buildStatusQueryParam(tabStatus: string): {
    instanceStatus?: string
    instanceStatuses?: string
  } {
    if (tabStatus === 'FAILED') {
      return { instanceStatuses: FAILED_JOB_STATUS_CSV }
    }
    return tabStatus ? { instanceStatus: tabStatus } : {}
  }

  function matchesStatusTab(rowStatus: string | null | undefined, tabStatus: string): boolean {
    if (!tabStatus) return true
    const normalized = String(rowStatus ?? '').toUpperCase()
    if (tabStatus === 'FAILED') return FAILED_JOB_STATUS_SET.has(normalized)
    return normalized === tabStatus
  }

  // SLA 违约筛选:BE 已支持 slaBreached=true 服务端过滤 (deadline_at<now AND active)
  const slaBreachedOnly = computed(() => route.query.slaBreached === '1')
  const initialExactJobCode = readRouteText(route.query.exactJobCode)
  const initialJobCode = initialExactJobCode || readRouteText(route.query.jobCode)
  const initialTraceId = readRouteText(route.query.traceId)
  const initialBizDate = readRouteText(route.query.bizDate)

  const query = reactive({
    tenantId: tenant.tenantId,
    jobCode: initialJobCode,
    exactJobCode: initialExactJobCode,
    traceId: initialTraceId,
    bizDate: initialBizDate,
    instanceStatus: resolveInitialStatusTab(),
    startDate: readRouteText(route.query.startDate),
    endDate: readRouteText(route.query.endDate),
    slaBreached: slaBreachedOnly.value,
    page: 1,
    pageSize: 15,
    /** ADR-031 cursor 模式:首屏 null,loadMore 用上次响应的 nextCursor */
    cursor: null as string | null,
  })

  // 显式深链 traceId 独立保留，避免短链路 ID 被自由搜索启发式误判为 jobCode 或在叠加 exactJobCode/bizDate 时被清空
  const explicitTraceId = ref(initialTraceId)
  const searchKeyword = ref(initialExactJobCode || initialJobCode || initialTraceId)
  const timePreset = ref<MobileTimePreset>('')
  const timePresets = computed<Array<{ value: MobileTimePreset; label: string }>>(() => [
    { value: '', label: t('mobile.jobs.timeAll') },
    { value: 'today', label: t('mobile.jobs.timeToday') },
    { value: 'yesterday', label: t('mobile.jobs.timeYesterday') },
    { value: '7d', label: t('mobile.jobs.time7d') },
  ])

  function selectTimePreset(preset: MobileTimePreset) {
    if (timePreset.value === preset) return
    timePreset.value = preset
    const range = resolveTimePresetRange(preset)
    query.startDate = range.startDate ?? ''
    query.endDate = range.endDate ?? ''
    void load(true)
  }

  function toggleSlaQuick() {
    query.slaBreached = !query.slaBreached
    void load(true)
  }

  function clearSlaFilter() {
    const q = { ...route.query }
    delete q.slaBreached
    router.replace({ path: route.path, query: q })
    query.slaBreached = false
    load()
  }

  function isQuietJobStatus(status?: string) {
    return status === 'SUCCESS' || status === 'COMPLETED' || status === 'SKIPPED'
  }

  const {
    groups: jobDisplayGroups,
    isExpanded: isWalletExpanded,
    toggle: toggleWallet,
    collapseAll: collapseAllWallets,
  } = useWalletStack<ConsoleJobInstanceResponse, number>({
    rows,
    getId: (row) => row.id,
    isQuiet: (row) => isQuietJobStatus(row.instanceStatus),
  })

  function onWalletCardClick(row: ConsoleJobInstanceResponse) {
    if (isWalletExpanded(row.id)) {
      openDetail(row)
    } else {
      toggleWallet(row.id)
    }
  }

  const statusChipClass = jobInstanceStatusChipClass

  // 与告警 / 审批页一致：并行拉取 4 个筛选档的总数，标注在对应筛选胶囊上
  // 失败档与后端概览口径一致，同时统计 FAILED 与 PARTIAL_FAILED
  async function refreshCounts(sequence: number) {
    const base = {
      tenantId: query.tenantId,
      jobCode: query.exactJobCode ? undefined : query.jobCode,
      exactJobCode: query.exactJobCode || undefined,
      traceId: query.traceId,
      bizDate: query.bizDate || undefined,
      startDate: query.startDate,
      endDate: query.endDate,
      slaBreached: query.slaBreached,
      page: 1,
      pageSize: 1,
      cursor: null as string | null,
    }
    try {
      const [all, running, failed, success] = await Promise.all([
        instanceApi.list({ ...base, instanceStatus: '' }),
        instanceApi.list({ ...base, instanceStatus: 'RUNNING' }),
        instanceApi.list({ ...base, instanceStatuses: FAILED_JOB_STATUS_CSV }),
        instanceApi.list({ ...base, instanceStatus: 'SUCCESS' }),
      ])
      if (sequence !== requestSequence) return
      statusTotals.value = {
        ALL: all?.total ?? 0,
        RUNNING: running?.total ?? 0,
        FAILED: failed?.total ?? 0,
        SUCCESS: success?.total ?? 0,
      }
    } catch {
      // 计数查询失败不阻断列表展示
    }
  }

  // load() = 重置 cursor + 替换 rows;loadMore() = 用 nextCursor 追加(ADR-031)
  // cursor 模式相比之前 offset+touch-bottom 拼接的优势:并发写时不漏/不重(token 锁定 id<N 区间)
  const hasMoreRef = ref(false)
  async function load(preserveView = false) {
    const taskPath = currentTaskPath()
    const sequence = ++requestSequence
    loading.value = true
    loadingMore.value = false
    loadError.value = false
    loadMoreError.value = false
    collapseAllWallets()
    if (!preserveView) {
      rows.value = []
      total.value = 0
      hasMoreRef.value = false
    }
    query.tenantId = tenant.tenantId
    query.cursor = null
    const rawKw = searchKeyword.value.trim()
    const hasExplicitTrace = Boolean(explicitTraceId.value)
    const numericId =
      hasExplicitTrace && rawKw === explicitTraceId.value ? null : parseNumericIdInput(rawKw)
    const instanceNoMode =
      hasExplicitTrace && rawKw === explicitTraceId.value ? false : isInstanceNoInput(rawKw)
    const traceMode = !instanceNoMode && (hasExplicitTrace || isTraceIdInput(rawKw))
    if (hasExplicitTrace) {
      query.traceId = explicitTraceId.value
      if (query.exactJobCode) {
        query.jobCode = query.exactJobCode
      } else if (rawKw && rawKw !== explicitTraceId.value && !numericId && !instanceNoMode) {
        query.jobCode = rawKw
      } else {
        query.jobCode = ''
      }
    } else {
      query.jobCode = !numericId && !instanceNoMode && !traceMode ? rawKw : ''
      query.traceId = traceMode ? rawKw : ''
    }
    try {
      if (numericId != null) {
        const detail = await instanceApi.detail(numericId, tenant.tenantId).catch(() => null)
        if (sequence !== requestSequence) return
        const matched = detail ? [detail] : []
        rows.value = matched
        total.value = matched.length
        hasMoreRef.value = false
        statusTotals.value = {
          ALL: matched.length,
          RUNNING: matched.filter((r) => r.instanceStatus === 'RUNNING').length,
          FAILED: matched.filter((r) => matchesStatusTab(r.instanceStatus, 'FAILED')).length,
          SUCCESS: matched.filter((r) => r.instanceStatus === 'SUCCESS').length,
        }
        completeListTaskPhase('success', taskPath)
        return
      }
      if (instanceNoMode) {
        // 直传后端 instanceNo 精确筛选（JobInstanceMapper.xml 已支持），解除首 100 条本地截断限制
        const res = await instanceApi.list({
          ...query,
          page: 1,
          cursor: null,
          instanceNo: rawKw,
          instanceStatus: '',
          pageSize: 50,
        })
        if (sequence !== requestSequence) return
        const allMatched = res.records
        statusTotals.value = {
          ALL: allMatched.length,
          RUNNING: allMatched.filter((r) => r.instanceStatus === 'RUNNING').length,
          FAILED: allMatched.filter((r) => matchesStatusTab(r.instanceStatus, 'FAILED')).length,
          SUCCESS: allMatched.filter((r) => r.instanceStatus === 'SUCCESS').length,
        }
        const filtered = query.instanceStatus
          ? allMatched.filter((r) => matchesStatusTab(r.instanceStatus, query.instanceStatus))
          : allMatched
        rows.value = filtered
        total.value = filtered.length
        query.cursor = null
        hasMoreRef.value = false
        completeListTaskPhase('success', taskPath)
        return
      }
      query.page = 1
      const { instanceStatus: activeStatusTab, ...restQuery } = query
      const res = await instanceApi.list({
        ...restQuery,
        jobCode: restQuery.exactJobCode ? undefined : restQuery.jobCode,
        exactJobCode: restQuery.exactJobCode || undefined,
        bizDate: restQuery.bizDate || undefined,
        ...buildStatusQueryParam(activeStatusTab),
      })
      if (sequence !== requestSequence) return
      rows.value = res.records
      total.value = res.total
      query.cursor = res.nextCursor ?? null
      hasMoreRef.value = res.hasMore ?? rows.value.length < res.total
      completeListTaskPhase('success', taskPath)
      void refreshCounts(sequence)
    } catch {
      if (sequence !== requestSequence) return
      completeListTaskPhase('failure', taskPath)
      rows.value = []
      loadError.value = true
    } finally {
      if (sequence === requestSequence) loading.value = false
    }
  }

  const hasMore = computed(() => hasMoreRef.value)

  async function loadMore() {
    // 兼容游标模式与页码模式：首屏未下发 nextCursor 时按页码续拉，避免第 16 条起无法加载
    const cannotLoadMoreInstances = loadingMore.value || loading.value || !hasMore.value
    if (cannotLoadMoreInstances) {
      return
    }
    const sequence = requestSequence
    loadingMore.value = true
    loadMoreError.value = false
    const nextPage = query.cursor ? query.page : query.page + 1
    try {
      const { instanceStatus: activeStatusTab, ...restQuery } = query
      const res = await instanceApi.list({
        ...restQuery,
        jobCode: restQuery.exactJobCode ? undefined : restQuery.jobCode,
        exactJobCode: restQuery.exactJobCode || undefined,
        bizDate: restQuery.bizDate || undefined,
        ...buildStatusQueryParam(activeStatusTab),
        page: nextPage,
      })
      if (sequence !== requestSequence) return
      // 追加去重(虽然 cursor 保证不重,保留兜底防止 BE 异常)
      const known = new Set(rows.value.map((r) => r.id))
      const fresh = res.records.filter((r) => !known.has(r.id))
      rows.value.push(...fresh)
      query.page = nextPage
      total.value = res.total
      query.cursor = res.nextCursor ?? null
      hasMoreRef.value =
        res.hasMore ??
        (res.nextCursor != null || (fresh.length > 0 && rows.value.length < res.total))
    } catch {
      if (sequence !== requestSequence) return
      loadMoreError.value = true
    } finally {
      if (sequence === requestSequence) loadingMore.value = false
    }
  }

  function openDetail(row: ConsoleJobInstanceResponse) {
    router.push(`/m/jobs/${row.id}`)
  }

  function onStatusTab(status: string) {
    if ((query.instanceStatus || '') === status) return
    query.instanceStatus = status
    // 同租户切换状态档保留旧列表直到新响应返回，避免骨架屏闪屏
    void load(true)
  }

  let kwTimer: ReturnType<typeof setTimeout> | null = null
  function onJobCodeInput(v: string) {
    searchKeyword.value = v
    const trimmed = v.trim()
    if (query.exactJobCode && trimmed !== query.exactJobCode) {
      query.exactJobCode = ''
    }
    if (
      explicitTraceId.value &&
      trimmed !== explicitTraceId.value &&
      trimmed !== query.exactJobCode
    ) {
      explicitTraceId.value = ''
    }
    if (trimmed) startTaskPhaseForCurrentPath('search-result')
    // 250ms 防抖,避免每个字符都请求
    if (kwTimer) clearTimeout(kwTimer)
    kwTimer = setTimeout(() => {
      load()
    }, 250)
  }

  const searchOpen = ref(false)
  const searchBarRef = ref<{ focus: () => void } | null>(null)
  const topSearchActive = computed(
    () =>
      searchOpen.value ||
      Boolean(searchKeyword.value.trim()) ||
      Boolean(timePreset.value) ||
      query.slaBreached,
  )
  const { toggleSearch } = useMobileSearchToggle({
    searchOpen,
    searchBarRef,
  })
  useRegisterMobileTopSearch({
    active: topSearchActive,
    label: t('mobile.common.search'),
    toggle: toggleSearch,
  })

  const actingInstanceKeys = new Set<string>()

  async function runInstanceAction(
    row: ConsoleJobInstanceResponse,
    actionTitle: string,
    mutate: (tenantId: string) => Promise<unknown>,
    successToast: string,
  ) {
    const targetTenant = row.tenantId ?? tenant.tenantId
    const lockKey = `${targetTenant}::${row.id}`
    if (actingInstanceKeys.has(lockKey)) return
    actingInstanceKeys.add(lockKey)
    try {
      await confirmActionSheet(`${actionTitle} ${row.instanceNo}?`, actionTitle, {
        type: 'warning',
        confirmButtonText: t('common.confirm'),
        cancelButtonText: t('common.cancel'),
      })
      if (tenant.tenantId !== targetTenant) return
      await mutate(targetTenant)
      ElMessage.success(successToast)
      await load()
    } catch {
      /* 取消或接口失败已由拦截器处理 */
    } finally {
      actingInstanceKeys.delete(lockKey)
    }
  }

  function retry(row: ConsoleJobInstanceResponse) {
    return runInstanceAction(
      row,
      t('mobile.jobs.retry'),
      (tenantId) => instanceApi.retry(row.instanceNo, tenantId, row.jobCode, row.bizDate),
      t('mobile.jobs.retryToast'),
    )
  }

  const hasActiveJobFilter = computed(
    () =>
      Boolean(searchKeyword.value.trim()) ||
      Boolean(query.exactJobCode) ||
      Boolean(explicitTraceId.value) ||
      Boolean(query.bizDate) ||
      Boolean(query.instanceStatus) ||
      Boolean(timePreset.value) ||
      Boolean(query.startDate) ||
      Boolean(query.endDate) ||
      Boolean(query.slaBreached),
  )

  function clearJobFilters() {
    searchKeyword.value = ''
    query.jobCode = ''
    query.exactJobCode = ''
    explicitTraceId.value = ''
    query.traceId = ''
    query.bizDate = ''
    query.instanceStatus = ''
    timePreset.value = ''
    query.startDate = ''
    query.endDate = ''
    query.page = 1
    query.cursor = null
    if (query.slaBreached) {
      clearSlaFilter()
      return
    }
    void load(true)
  }

  /**
   * 返回权威分区进度统计（优先读取后端 DTO 投影字段 completedPartitions / totalPartitions）。
   * 严禁将 successPartitions + failedPartitions 误拼为总分区数。
   */
  function jobPartitionSummary(
    row: ConsoleJobInstanceResponse,
  ): { completed: number; total: number } | null {
    if (
      typeof row.totalPartitions === 'number' &&
      row.totalPartitions > 0 &&
      typeof row.completedPartitions === 'number' &&
      row.completedPartitions >= 0
    ) {
      return {
        completed: Math.min(row.completedPartitions, row.totalPartitions),
        total: row.totalPartitions,
      }
    }
    const raw = row.resultSummary?.trim()
    if (!raw || !raw.startsWith('{')) return null
    const parsed = safeParseJson(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const obj = parsed as Record<string, unknown>
    const done = obj.completedPartitions
    const totalParts = obj.totalPartitions
    if (typeof done === 'number' && typeof totalParts === 'number' && totalParts > 0) {
      return { completed: Math.max(0, Math.min(done, totalParts)), total: totalParts }
    }
    return null
  }

  function jobPartitionText(row: ConsoleJobInstanceResponse): string {
    const partitions = jobPartitionSummary(row)
    if (!partitions) return ''
    return t('mobile.jobs.partitionsDone', {
      completed: partitions.completed,
      total: partitions.total,
    })
  }

  /**
   * 优先按后端权威分区数计算运行进度百分比，其次兼容 resultSummary.progressPercent；
   * 仅当已完成分区数达到总数时显示 100%，未完成前向下取整并上限 99%，避免 999/1000 误报 100%。
   * 无总分区数时返回 null，卡片展示不确定态进度条 + 真实已耗时。
   */
  function jobProgressPercent(row: ConsoleJobInstanceResponse): number | null {
    const partitions = jobPartitionSummary(row)
    if (partitions) {
      if (partitions.completed >= partitions.total) return 100
      if (partitions.completed <= 0) return 0
      const floored = Math.floor((partitions.completed / partitions.total) * 100)
      return Math.max(0, Math.min(99, floored))
    }
    const raw = row.resultSummary?.trim()
    if (!raw || !raw.startsWith('{')) return null
    const parsed = safeParseJson(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const obj = parsed as Record<string, unknown>
    const progress = obj.progressPercent
    if (typeof progress === 'number' && Number.isFinite(progress)) {
      const rounded = Math.round(progress)
      const capped = Math.min(100, rounded)
      return Math.max(0, capped)
    }
    return null
  }

  function jobElapsedText(row: ConsoleJobInstanceResponse): string {
    if (!row.startedAt) return ''
    const startMs = new Date(row.startedAt).getTime()
    if (!Number.isFinite(startMs)) return ''
    const endMs = row.finishedAt ? new Date(row.finishedAt).getTime() : Date.now()
    if (!Number.isFinite(endMs) || endMs < startMs) return ''
    const totalSeconds = Math.floor((endMs - startMs) / 1000)
    if (totalSeconds < 60) return `${totalSeconds}s`
    const minutes = Math.floor(totalSeconds / 60)
    const seconds = totalSeconds % 60
    if (minutes < 60) return `${minutes}m ${seconds}s`
    const hours = Math.floor(minutes / 60)
    return `${hours}h ${minutes % 60}m`
  }

  /**
   * 失败态摘要基于后端权威契约字段 `failureClass`（ADR-012）与 `resultSummary`
   * （对齐后端 TaskOutcomeSummaryBuilder 输出的 lastErrorMessage / lastErrorCode）提取，
   * 拆分为「主体分类/错误码」+「可读摘要」两层，确保手机端一眼看清主体。
   */
  function jobFailureDisplay(
    row: ConsoleJobInstanceResponse,
  ): { label: string; message: string } | null {
    if (row.instanceStatus !== 'FAILED' && row.instanceStatus !== 'PARTIAL_FAILED') return null
    let label = row.failureClass ? resolveEnumLabel('failureClass', row.failureClass) : ''
    let message = ''
    const rawSummary = row.resultSummary?.trim()
    if (rawSummary) {
      if (rawSummary.startsWith('{')) {
        const parsed = safeParseJson(rawSummary)
        const obj =
          parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null
        const errMsg =
          (typeof obj?.lastErrorMessage === 'string' && obj.lastErrorMessage.trim()) ||
          (typeof obj?.errorMessage === 'string' && obj.errorMessage.trim()) ||
          (typeof obj?.message === 'string' && obj.message.trim()) ||
          (typeof obj?.reason === 'string' && obj.reason.trim()) ||
          ''
        const errCode =
          (typeof obj?.lastErrorCode === 'string' && obj.lastErrorCode.trim()) ||
          (typeof obj?.errorCode === 'string' && obj.errorCode.trim()) ||
          ''
        if (!label && errCode) {
          label = errCode
        }
        if (errMsg) {
          message = decodeErrorEntities(errMsg)
        }
      } else {
        message = decodeErrorEntities(rawSummary)
      }
    }
    if (!label && !message) return null
    return { label, message }
  }

  async function openRunningActions(row: ConsoleJobInstanceResponse) {
    const picked = await presentActionMenu<'terminate'>({
      title: t('mobile.jobs.moreActionsTitle'),
      message: `${row.jobCode} · ${row.instanceNo}`,
      items: [{ id: 'terminate', label: t('mobile.jobs.terminate'), style: 'destructive' }],
    })
    if (picked === 'terminate') await terminate(row)
  }

  function terminate(row: ConsoleJobInstanceResponse) {
    return runInstanceAction(
      row,
      t('mobile.jobs.terminate'),
      (tenantId) => instanceApi.terminate(row.id, tenantId),
      t('mobile.jobs.terminateToast'),
    )
  }

  watch(
    () => tenant.tenantId,
    () => {
      statusTotals.value = {}
    },
    { flush: 'sync' },
  )
  useTenantReload(load)
</script>

<style scoped>
  .m-load-error {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
  }

  .m-job-card__instance {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    margin-top: 2px;
  }

  .m-job-card__instance-label {
    flex-shrink: 0;
    color: var(--ios-label-tertiary);
    font-size: 12px;
  }

  .m-job-card__detail,
  .m-job-card__instance .m-copy-text {
    min-width: 44px;
    min-height: 0;
    padding: 0;
    border: 0;
    background: transparent;
    line-height: inherit;
    text-align: left;
  }

  .m-job-card__detail {
    font-family: inherit;
    cursor: pointer;
  }

  .m-job-card__detail:focus-visible,
  .m-job-card__instance .m-copy-text:focus-visible {
    outline: 2px solid var(--ios-blue);
    outline-offset: 2px;
  }

  .m-job-card__instance .m-copy-text {
    min-width: 44px;
    min-height: 24px;
    color: var(--ios-label-secondary);
    font-family: var(--font-mono);
    font-size: 12px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .m-job-card__bizdate {
    flex-shrink: 0;
    font-variant-numeric: tabular-nums;
    color: var(--ios-label-secondary);
  }

  .m-job-progress {
    margin-top: 8px;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .m-job-progress__track {
    height: 6px;
    border-radius: 999px;
    background: var(--ios-fill-tertiary);
    overflow: hidden;
  }

  .m-job-progress__fill {
    height: 100%;
    border-radius: 999px;
    background: linear-gradient(90deg, var(--ios-blue), var(--m-progress-blue-end));
    transition: width 0.25s ease;
  }

  .m-job-progress__fill--indeterminate {
    width: 38%;
    animation: m-job-progress-slide 1.5s ease-in-out infinite;
  }

  @keyframes m-job-progress-slide {
    0% {
      transform: translateX(-100%);
    }
    100% {
      transform: translateX(300%);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .m-job-progress__fill--indeterminate {
      animation: none;
      width: 60%;
    }
  }

  .m-job-progress__meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: var(--ios-label-secondary);
  }

  .m-job-progress__pct {
    font-weight: 600;
    color: var(--ios-blue);
  }

  .m-job-failure-reason {
    margin-top: 8px;
    padding: 8px 10px;
    border-radius: 10px;
    background: var(--color-danger-soft);
    border: 1px solid color-mix(in srgb, var(--color-danger) 24%, transparent);
    border-left: 3px solid var(--color-danger);
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .m-job-failure-reason__label {
    font-size: 12.5px;
    font-weight: 600;
    line-height: 1.35;
    color: var(--color-danger-text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .m-job-failure-reason__text {
    font-size: 12px;
    line-height: 1.45;
    color: var(--ios-label-primary);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    overflow-wrap: break-word;
  }

  .m-job-compact-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 5px;
    margin-top: 6px;
    font-size: 12px;
    color: var(--ios-label-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .m-filter-chip {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin: 4px 0 8px;
    padding: 8px 12px;
    border-radius: 10px;
    background: var(--color-warning-light);
    color: var(--color-warning);
    font-size: 13px;
    line-height: 1.4;
  }
  .m-filter-chip__label {
    flex: 1;
    min-width: 0;
  }
  .m-filter-chip__clear {
    flex-shrink: 0;
    padding: 4px 10px;
    border: none;
    border-radius: 8px;
    background: rgb(0 0 0 / 6%);
    color: inherit;
    font-size: 12px;
    cursor: pointer;
  }
</style>
