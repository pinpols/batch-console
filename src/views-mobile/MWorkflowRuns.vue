<template>
  <MPullRefresh :on-refresh="onPullRefresh">
    <div class="m-page">
      <div class="m-page__header">
        <div class="m-page__title-group">
          <h1 class="m-page__title">{{ t('mobile.workflowRuns.title') }}</h1>
          <span v-if="(!error || rows.length) && (total || rows.length) > 0" class="m-page__count">
            {{ total || rows.length }}
          </span>
        </div>
        <button
          type="button"
          class="m-page__title-action"
          :class="{ 'm-page__title-action--active': searchOpen }"
          :aria-label="t('mobile.common.search')"
          @click="toggleSearch"
        >
          <el-icon><Search /></el-icon>
        </button>
      </div>

      <transition name="m-reveal">
        <MSearchBar
          v-if="searchOpen"
          ref="searchBarRef"
          v-model="keyword"
          :placeholder="t('mobile.workflowRuns.searchPlaceholder')"
          @search="() => void reset()"
          @clear="() => void reset()"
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
        :class="['m-card', chipToCardTone(statusChipClass(row.runStatus))]"
        role="button"
        tabindex="0"
        @click="openRun(row.id)"
        @keydown.enter.prevent="openRun(row.id)"
        @keydown.space.prevent="openRun(row.id)"
      >
        <div class="m-card__row">
          <div class="m-card__title">
            {{ row.currentNodeCode || `#${row.id}` }}
          </div>
          <span :class="['m-chip', statusChipClass(row.runStatus)]">
            {{ resolveStatusLabel(row.runStatus) }}
          </span>
        </div>
        <div class="m-card__sub m-mono">#{{ row.id }} · DEF #{{ row.workflowDefinitionId }}</div>
        <div class="m-card__meta">
          <div>
            <span class="m-card__meta-key">{{ t('mobile.jobs.bizDate') }}</span>
            {{ row.bizDate || '—' }}
          </div>
          <div>
            <span class="m-card__meta-key">{{ t('mobile.jobs.startedAt') }}</span>
            {{ fmt(row.startedAt) }}
          </div>
          <div v-if="row.finishedAt" class="m-card__meta-wide m-card__meta-inline">
            <span class="m-card__meta-key">{{ t('mobile.jobs.finishedAt') }}</span>
            <span>{{ fmt(row.finishedAt) }}</span>
          </div>
        </div>
        <div
          v-if="canWriteSystem && (row.runStatus === 'RUNNING' || row.runStatus === 'PAUSED')"
          class="m-card__actions"
          @click.stop
        >
          <button
            v-if="row.runStatus === 'RUNNING'"
            type="button"
            class="m-btn"
            :disabled="actingId === row.id"
            @click="onPause(row)"
          >
            {{ t('mobile.workflowRuns.pause') }}
          </button>
          <button
            v-if="row.runStatus === 'PAUSED'"
            type="button"
            class="m-btn m-btn--primary"
            :disabled="actingId === row.id"
            @click="onResume(row)"
          >
            {{ t('mobile.workflowRuns.resume') }}
          </button>
          <button
            type="button"
            class="m-btn m-btn--plain-danger"
            :disabled="actingId === row.id"
            @click="onTerminate(row)"
          >
            {{ t('mobile.workflowRuns.terminate') }}
          </button>
        </div>
      </div>

      <div v-if="error" class="m-empty" role="alert">
        <div>{{ t('mobile.common.loadFail') }}</div>
        <button class="m-btn" type="button" @click="loadMore">{{ t('common.retry') }}</button>
      </div>

      <div v-if="rows.length > 0 && !error" ref="sentinel" class="m-load-more m-sentinel">
        <span v-if="loading">{{ t('common.loading') }}</span>
        <span v-else-if="!hasMore">{{ t('mobile.files.allLoaded') }}</span>
        <button v-else class="m-btn" type="button" @click="loadMore">
          {{ t('mobile.files.loadMore') }}
        </button>
      </div>
    </div>
  </MPullRefresh>
</template>

<script setup lang="ts">
  import { nextTick, ref, watch } from 'vue'
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { Search } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import MPullRefresh from '@/layout-mobile/MPullRefresh.vue'
  import MSearchBar from '@/layout-mobile/MSearchBar.vue'
  import MSkeleton from '@/layout-mobile/MSkeleton.vue'
  import { confirmActionSheet } from '@/layout-mobile/MActionSheet'
  import { chipToCardTone } from './mobileCardTone'
  import { useTenantStore } from '@/stores/tenant'
  import { usePermission } from '@/composables/usePermission'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useInfiniteList } from '@/composables/useInfiniteList'
  import { instanceApi } from '@/api/instance'
  import { pauseWorkflowRun, resumeWorkflowRun, terminateWorkflowRun } from '@/api/workflowRuns'
  import { fmtDatetime } from '@/utils/datetime'
  import type { ConsoleWorkflowRunResponse } from '@/types/console-api'

  const { t, te } = useI18n({ useScope: 'global' })
  const router = useRouter()
  const tenant = useTenantStore()
  const { canWriteSystem } = usePermission()

  const keyword = ref('')
  const searchOpen = ref(false)
  const searchBarRef = ref<InstanceType<typeof MSearchBar> | null>(null)
  const statusFilter = ref('')
  const actingId = ref<number | null>(null)
  const sentinel = ref<HTMLElement | null>(null)

  function toggleSearch() {
    if (searchOpen.value) {
      const hadKeyword = Boolean(keyword.value.trim())
      keyword.value = ''
      searchOpen.value = false
      if (hadKeyword) void reset()
    } else {
      searchOpen.value = true
      void nextTick(() => searchBarRef.value?.focus?.())
    }
  }

  const statusTabs = [
    { value: '', labelKey: 'mobile.workflowRuns.tabAll' },
    { value: 'RUNNING', labelKey: 'mobile.workflowRuns.tabRunning' },
    { value: 'FAILED', labelKey: 'mobile.workflowRuns.tabFailed' },
    { value: 'PAUSED', labelKey: 'mobile.workflowRuns.tabPaused' },
  ] as const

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

  const { rows, total, hasMore, loading, error, loadMore, reset, attach } = list

  watch(
    sentinel,
    (el) => {
      attach(el)
    },
    { flush: 'post' },
  )

  function selectStatus(val: string) {
    if (statusFilter.value === val) return
    statusFilter.value = val
    void reset()
  }

  async function onPullRefresh() {
    await reset()
  }

  function openRun(id?: number) {
    if (id == null) return
    void router.push(`/m/workflow/run/${id}`)
  }

  function statusChipClass(status?: string) {
    if (status === 'SUCCESS' || status === 'COMPLETED') return 'm-chip--success'
    if (status === 'FAILED' || status === 'TERMINATED') return 'm-chip--danger'
    if (status === 'PAUSED') return 'm-chip--warning'
    if (status === 'RUNNING') return 'm-chip--info'
    return ''
  }

  function resolveStatusLabel(status?: string) {
    if (!status) return '—'
    const key = `status.workflowRun.${status}`
    return te(key) ? t(key) : status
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
    return runAction(
      row,
      t('mobile.workflowRuns.confirmPause', { code: row.currentNodeCode || `#${row.id}` }),
      t('mobile.workflowRuns.pause'),
      'warning',
      pauseWorkflowRun,
      'mobile.workflowRuns.paused',
    )
  }

  function onResume(row: ConsoleWorkflowRunResponse) {
    return runAction(
      row,
      t('mobile.workflowRuns.confirmResume', { code: row.currentNodeCode || `#${row.id}` }),
      t('mobile.workflowRuns.resume'),
      'warning',
      resumeWorkflowRun,
      'mobile.workflowRuns.resumed',
    )
  }

  function onTerminate(row: ConsoleWorkflowRunResponse) {
    return runAction(
      row,
      t('mobile.workflowRuns.confirmTerminate', { code: row.currentNodeCode || `#${row.id}` }),
      t('mobile.workflowRuns.terminate'),
      'error',
      terminateWorkflowRun,
      'mobile.workflowRuns.terminated',
    )
  }

  useTenantReload(() => {
    void reset()
  })
</script>
