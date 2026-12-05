<template>
  <MPullRefresh :on-refresh="onPullRefresh">
    <div class="m-page">
      <h1 class="sr-only">{{ t('mobile.workflowRuns.title') }}</h1>

      <transition name="m-reveal">
        <MSearchBar
          v-if="searchOpen"
          ref="searchBarRef"
          v-model="keyword"
          :placeholder="t('mobile.workflowRuns.searchPlaceholder')"
          @search="onSearchChange"
          @clear="onSearchChange"
        />
      </transition>

      <div class="m-tabs" role="tablist" :aria-label="t('mobile.workflowRuns.statusFilter')">
        <button
          v-for="tab in statusTabs"
          :key="tab.value"
          type="button"
          role="tab"
          class="m-tab"
          :class="{ 'm-tab--active': statusFilter === tab.value }"
          :aria-selected="statusFilter === tab.value"
          @click="selectStatus(tab.value)"
        >
          <span class="m-tab__label">{{ t(tab.labelKey) }}</span>
          <span v-if="tab.badge > 0" class="m-tab__badge" :class="badgeToneFor(tab.value)">
            {{ tab.badge > 99 ? '99+' : tab.badge }}
          </span>
        </button>
      </div>

      <MSkeleton v-if="loading && rows.length === 0" :count="4" />
      <div v-else-if="!loading && !error && rows.length === 0" class="m-empty">
        {{
          t(keyword || statusFilter ? 'mobile.common.emptyForSearch' : 'mobile.workflowRuns.empty')
        }}
      </div>

      <div
        v-for="row in rows"
        :key="row.id"
        :class="['m-card', 'm-card--clickable', chipToCardTone(statusChipClass(row.runStatus))]"
        role="button"
        tabindex="0"
        @click="openRun(row.id)"
        @keydown.enter.prevent="openRun(row.id)"
        @keydown.space.prevent="openRun(row.id)"
      >
        <div class="m-card__row">
          <div class="m-card__title">{{ workflowTitle(row) }}</div>
          <span :class="['m-chip', statusChipClass(row.runStatus)]">
            {{ resolveEnumLabel('workflowRunStatus', row.runStatus) }}
          </span>
        </div>
        <div class="m-card__sub m-wf-sub">
          <span
            v-if="workflowCodeOf(row) && workflowCodeOf(row) !== workflowTitle(row)"
            class="m-mono m-wf-sub__code"
            >{{ workflowCodeOf(row) }}</span
          >
          <span class="m-mono m-wf-sub__id">#{{ row.id }}</span>
        </div>
        <div class="m-run-meta">
          <div class="m-run-meta__group">
            <div class="m-run-meta__item">
              <span class="m-card__meta-key">{{ t('mobile.jobs.bizDate') }}</span>
              <span class="m-run-meta__value">{{ row.bizDate || '—' }}</span>
            </div>
            <div class="m-run-meta__item">
              <span class="m-card__meta-key">{{ t('mobile.workflowRuns.duration') }}</span>
              <span class="m-run-meta__value">{{ runDuration(row) }}</span>
            </div>
            <div class="m-run-meta__item">
              <span class="m-card__meta-key">{{ t('mobile.workflowRuns.currentNode') }}</span>
              <span class="m-run-meta__value">{{ row.currentNodeCode || '—' }}</span>
            </div>
          </div>
          <div class="m-run-meta__group m-run-meta__times">
            <div class="m-run-meta__item">
              <span class="m-card__meta-key">{{ t('mobile.jobs.startedAt') }}</span>
              <span class="m-run-meta__value">{{ fmt(row.startedAt) }}</span>
            </div>
            <div class="m-run-meta__item">
              <span class="m-card__meta-key">{{ t('mobile.jobs.finishedAt') }}</span>
              <span class="m-run-meta__value">{{ fmt(row.finishedAt) }}</span>
            </div>
          </div>
        </div>
        <div
          v-if="canWriteSystem && (row.runStatus === 'RUNNING' || row.runStatus === 'PAUSED')"
          class="m-card__actions"
          @click.stop
        >
          <button
            type="button"
            class="m-btn m-btn--plain-danger"
            :disabled="actingId === row.id"
            @click="onTerminate(row)"
          >
            <OctagonX :size="15" aria-hidden="true" />
            {{ t('mobile.workflowRuns.terminate') }}
          </button>
          <button
            v-if="row.runStatus === 'RUNNING'"
            type="button"
            class="m-btn"
            :disabled="actingId === row.id"
            @click="onPause(row)"
          >
            <Pause :size="15" aria-hidden="true" />
            {{ t('mobile.workflowRuns.pause') }}
          </button>
          <button
            v-if="row.runStatus === 'PAUSED'"
            type="button"
            class="m-btn m-btn--primary"
            :disabled="actingId === row.id"
            @click="onResume(row)"
          >
            <Play :size="15" aria-hidden="true" />
            {{ t('mobile.workflowRuns.resume') }}
          </button>
        </div>
      </div>

      <div v-if="error" class="m-empty" role="alert">
        <div>{{ t('mobile.common.loadFail') }}</div>
        <button class="m-btn" type="button" @click="loadMore">{{ t('common.retry') }}</button>
      </div>

      <div v-if="rows.length > 0 && !error" class="m-load-more">
        <button v-if="hasMore" type="button" class="m-btn" :disabled="loading" @click="loadMore">
          {{ loading ? t('mobile.common.loadingMore') : t('mobile.common.loadMore') }}
        </button>
        <span v-else>{{ t('mobile.files.allLoaded') }}</span>
      </div>
    </div>
  </MPullRefresh>
</template>

<script setup lang="ts">
  import { computed, nextTick, ref } from 'vue'
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { OctagonX, Pause, Play } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import MPullRefresh from '@/layout-mobile/MPullRefresh.vue'
  import MSearchBar from '@/layout-mobile/MSearchBar.vue'
  import { useRegisterMobileTopSearch } from '@/layout-mobile/useMobileTopSearch'
  import MSkeleton from '@/layout-mobile/MSkeleton.vue'
  import { confirmActionSheet } from '@/layout-mobile/MActionSheet'
  import { chipToCardTone } from './mobileCardTone'
  import { useTenantStore } from '@/stores/tenant'
  import { usePermission } from '@/composables/usePermission'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useInfiniteList } from '@/composables/useInfiniteList'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { useEnumLabel } from '@/composables/useEnumLabel'
  import { instanceApi } from '@/api/instance'
  import { queryWorkflowDefinitions } from '@/api/workflowQueries'
  import { pauseWorkflowRun, resumeWorkflowRun, terminateWorkflowRun } from '@/api/workflowRuns'
  import { fmtDatetime, fmtDuration } from '@/utils/datetime'
  import type { ConsoleWorkflowRunResponse } from '@/types/console-api'

  const { t } = useI18n({ useScope: 'global' })
  const router = useRouter()
  const tenant = useTenantStore()
  const { canWriteSystem } = usePermission()
  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  const { resolveEnumLabel } = useEnumLabel({ emptyText: '—', metaEnums })

  const cachedDefs = ref<Awaited<ReturnType<typeof queryWorkflowDefinitions>>>([])
  const definitionById = computed(
    () => new Map(cachedDefs.value.map((definition) => [definition.id, definition])),
  )

  async function loadDefinitions() {
    if (!tenant.tenantId) return
    try {
      cachedDefs.value = await queryWorkflowDefinitions(tenant.tenantId)
    } catch {
      cachedDefs.value = []
    }
  }

  function workflowTitle(row: ConsoleWorkflowRunResponse) {
    const def = definitionById.value.get(row.workflowDefinitionId)
    return def?.workflowName || def?.workflowCode || `#${row.workflowDefinitionId}`
  }

  function workflowCodeOf(row: ConsoleWorkflowRunResponse) {
    return definitionById.value.get(row.workflowDefinitionId)?.workflowCode || ''
  }

  function runDuration(row: ConsoleWorkflowRunResponse) {
    if (!row.startedAt) return '—'
    if (!row.finishedAt) return t('mobile.workflowRuns.tabRunning')
    const ms = Date.parse(row.finishedAt) - Date.parse(row.startedAt)
    return Number.isFinite(ms) && ms >= 0 ? fmtDuration(ms) : '—'
  }

  const keyword = ref('')
  const searchOpen = ref(false)
  const searchBarRef = ref<InstanceType<typeof MSearchBar> | null>(null)
  const statusFilter = ref('')
  const actingId = ref<number | null>(null)

  function onSearchChange() {
    void refreshStatusTotals()
    void reset()
  }

  function toggleSearch() {
    if (searchOpen.value) {
      const hadKeyword = Boolean(keyword.value.trim())
      keyword.value = ''
      searchOpen.value = false
      if (hadKeyword) onSearchChange()
    } else {
      searchOpen.value = true
      void nextTick(() => searchBarRef.value?.focus?.())
    }
  }
  useRegisterMobileTopSearch({
    active: searchOpen,
    label: t('mobile.common.search'),
    toggle: toggleSearch,
  })

  const statusTotals = ref<Record<string, number>>({})

  const statusTabs = computed(() => [
    { value: '', labelKey: 'mobile.workflowRuns.tabAll', badge: statusTotals.value.ALL ?? 0 },
    {
      value: 'RUNNING',
      labelKey: 'mobile.workflowRuns.tabRunning',
      badge: statusTotals.value.RUNNING ?? 0,
    },
    {
      value: 'FAILED',
      labelKey: 'mobile.workflowRuns.tabFailed',
      badge: statusTotals.value.FAILED ?? 0,
    },
    {
      value: 'PAUSED',
      labelKey: 'mobile.workflowRuns.tabPaused',
      badge: statusTotals.value.PAUSED ?? 0,
    },
  ])

  function badgeToneFor(statusValue: string) {
    if (statusValue === 'RUNNING') return 'm-tab__badge--info'
    if (statusValue === 'FAILED') return 'm-tab__badge--danger'
    if (statusValue === 'PAUSED') return 'm-tab__badge--warning'
    return ''
  }

  async function refreshStatusTotals() {
    if (!tenant.tenantId) return
    const wfCode = keyword.value.trim() || undefined
    const fetchCount = async (runStatus?: string) => {
      const res = await instanceApi.workflowRuns({
        tenantId: tenant.tenantId,
        workflowCode: wfCode,
        runStatus,
        page: 1,
        pageSize: 1,
      })
      return res.total ?? 0
    }
    try {
      const [all, running, failed, paused] = await Promise.all([
        fetchCount(undefined),
        fetchCount('RUNNING'),
        fetchCount('FAILED'),
        fetchCount('PAUSED'),
      ])
      statusTotals.value = { ALL: all, RUNNING: running, FAILED: failed, PAUSED: paused }
    } catch {
      /* 统计失败不阻塞主列表 */
    }
  }

  const list = useInfiniteList<ConsoleWorkflowRunResponse>({
    pageSize: 15,
    fetchPage: async (page, pageSize) => {
      const result = await instanceApi.workflowRuns({
        tenantId: tenant.tenantId,
        workflowCode: keyword.value.trim() || undefined,
        runStatus: statusFilter.value || undefined,
        page,
        pageSize,
      })
      return { rows: result.records, total: result.total }
    },
  })

  const { rows, total, hasMore, loading, error, loadMore, reset } = list

  function selectStatus(val: string) {
    if (statusFilter.value === val) return
    statusFilter.value = val
    void reset()
  }

  async function onPullRefresh() {
    await Promise.all([refreshStatusTotals(), reset()])
  }

  function openRun(id?: number) {
    if (id == null) return
    void router.push(`/m/workflow/run/${id}`)
  }

  function statusChipClass(status?: string) {
    if (status === 'SUCCESS' || status === 'COMPLETED') return 'm-chip--success'
    if (status === 'FAILED' || status === 'TERMINATED' || status === 'CANCELLED') {
      return 'm-chip--danger'
    }
    if (status === 'PAUSED') return 'm-chip--warning'
    if (status === 'RUNNING') return 'm-chip--info'
    return ''
  }

  function fmt(v?: string) {
    return v ? fmtDatetime(v) : '—'
  }

  async function runAction(
    row: ConsoleWorkflowRunResponse,
    confirmMsg: string,
    title: string,
    type: 'warning' | 'error',
    fn: (id: number, tenantId: string) => Promise<unknown>,
    successKey: string,
  ) {
    if (row.id == null) return
    try {
      await confirmActionSheet(confirmMsg, title, { type })
    } catch {
      return
    }
    actingId.value = row.id
    try {
      await fn(row.id, tenant.tenantId)
      ElMessage.success(t(successKey))
      await reset()
    } catch {
      // 拦截器已提示错误
    } finally {
      actingId.value = null
    }
  }

  function onPause(row: ConsoleWorkflowRunResponse) {
    const label = workflowTitle(row)
    return runAction(
      row,
      t('mobile.workflowRuns.confirmPause', { code: label }),
      t('mobile.workflowRuns.pause'),
      'warning',
      pauseWorkflowRun,
      'mobile.workflowRuns.paused',
    )
  }

  function onResume(row: ConsoleWorkflowRunResponse) {
    const label = workflowTitle(row)
    return runAction(
      row,
      t('mobile.workflowRuns.confirmResume', { code: label }),
      t('mobile.workflowRuns.resume'),
      'warning',
      resumeWorkflowRun,
      'mobile.workflowRuns.resumed',
    )
  }

  function onTerminate(row: ConsoleWorkflowRunResponse) {
    const label = workflowTitle(row)
    return runAction(
      row,
      t('mobile.workflowRuns.confirmTerminate', { code: label }),
      t('mobile.workflowRuns.terminate'),
      'error',
      terminateWorkflowRun,
      'mobile.workflowRuns.terminated',
    )
  }

  useTenantReload(() => {
    void loadDefinitions()
    void refreshStatusTotals()
    void reset()
  })
</script>

<style scoped>
  .m-wf-sub {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .m-wf-sub__code {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .m-wf-sub__id {
    flex-shrink: 0;
    color: var(--ios-label-tertiary);
  }
</style>
