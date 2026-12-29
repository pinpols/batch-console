<template>
  <MPullRefresh :on-refresh="load">
    <div class="m-page">
      <h1 class="sr-only">{{ t('mobile.executionLog.title') }}</h1>

      <div class="m-filter-row">
        <el-input
          v-model="traceDraft"
          :placeholder="t('mobile.executionLog.placeholderTrace')"
          :aria-label="t('mobile.executionLog.placeholderTrace')"
          autocomplete="off"
          enterkeyhint="search"
          clearable
          size="small"
          class="u-w-full m-trace-search"
          @change="onTraceChange"
          @keydown.enter="onTraceEnterDown"
          @keyup.enter="onTraceEnterUp"
          @compositionstart="traceComposing = true"
          @compositionend="onTraceCompositionEnd"
          @blur="onTraceBlur"
        >
          <template #prefix>
            <Search :size="15" aria-hidden="true" />
          </template>
        </el-input>
      </div>

      <MSkeleton v-if="loading && rows.length === 0" :count="3" />
      <MEmptyState
        v-else-if="!loadError && rows.length === 0"
        :tone="traceDraft.trim() ? 'search' : 'empty'"
        :title="t('mobile.executionLog.empty')"
        :primary-action-label="traceDraft.trim() ? t('mobile.files.clearFilter') : undefined"
        @primary="clearTraceSearch"
      />

      <template v-for="group in logDisplayGroups" :key="group.key">
        <div v-if="group.type === 'wallet'" class="m-wallet-stack">
          <div
            v-for="(row, idx) in group.rows"
            :key="row.id"
            :class="[
              'm-card',
              'm-wallet-card',
              isWalletExpanded(row.id) && 'm-wallet-card--expanded',
              chipToCardTone(resultChipClass(row.operationResult)),
            ]"
            :style="{ zIndex: isWalletExpanded(row.id) ? group.rows.length + 2 : idx + 1 }"
            @click="toggleWallet(row.id)"
          >
            <div class="m-card__row m-wallet-card__tab">
              <button
                type="button"
                class="m-card__title m-card__title-btn"
                :aria-expanded="isWalletExpanded(row.id)"
                @click.stop="toggleWallet(row.id)"
              >
                {{ resolveEnumLabel('operationType', row.operationType) }}
              </button>
              <div class="m-wallet-card__tab-right">
                <span
                  v-if="!isWalletExpanded(row.id) && row.createdAt"
                  class="m-wallet-card__tab-meta"
                  @click.stop
                >
                  <MRelativeTime :value="row.createdAt" />
                </span>
                <span :class="['m-chip', resultChipClass(row.operationResult)]">
                  {{ resolveEnumLabel('operationResult', row.operationResult) }}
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
              @click.stop
            >
              <div class="m-wallet-card__collapse-inner">
                <div class="m-wallet-card__body">
                  <div v-if="row.traceId" class="m-card__sub">
                    <button
                      type="button"
                      class="m-copy-text m-mono"
                      :aria-label="`${t('common.copy')} ${t('common.trace')} ${row.traceId}`"
                      @click.stop="copy(row.traceId, 'traceId')"
                    >
                      {{ row.traceId }}
                    </button>
                  </div>
                  <div class="m-card__meta">
                    <div class="m-card__meta-wide m-card__meta-inline">
                      <span class="m-card__meta-key">{{ t('mobile.executionLog.operator') }}</span>
                      <span class="m-log-value"
                        >{{ row.operatorId }} ({{
                          resolveEnumLabel('operatorType', row.operatorType)
                        }})</span
                      >
                    </div>
                    <div class="m-card__meta-wide m-card__meta-inline">
                      <span class="m-card__meta-key">{{ t('mobile.executionLog.time') }}</span>
                      <span class="m-log-value"><MRelativeTime :value="row.createdAt" /></span>
                    </div>
                    <div
                      v-if="resolveLogTargetPath(row)"
                      class="m-card__meta-wide m-card__meta-inline"
                    >
                      <span class="m-card__meta-key">{{ t('mobile.executionLog.openTarget') }}</span>
                      <button
                        type="button"
                        class="m-copy-text"
                        @click.stop="openLogTarget(row)"
                      >
                        {{ resolveLogTargetLabel(row) }}
                      </button>
                    </div>
                    <div v-if="row.detailSummary" class="m-card__meta-wide m-log-summary-block">
                      <div class="m-log-head">
                        <button
                          type="button"
                          class="m-log-toggle"
                          :aria-expanded="isSummaryOpen(row)"
                          @click="toggleSummary(row)"
                        >
                          <ChevronRight
                            :size="14"
                            class="m-log-toggle__arrow"
                            :class="{ 'm-log-toggle__arrow--open': isSummaryOpen(row) }"
                            aria-hidden="true"
                          />
                          <span class="m-card__meta-key">{{
                            t('mobile.executionLog.summaryColon')
                          }}</span>
                          <span v-if="!isSummaryOpen(row)" class="m-log-toggle__preview">
                            {{ summaryPreview(row.detailSummary) }}
                          </span>
                        </button>
                        <button
                          class="m-log-copy"
                          type="button"
                          :aria-label="t('common.copy')"
                          :title="t('common.copy')"
                          @click.stop="copyDecodedDetailSummary(row.detailSummary)"
                        >
                          <Copy :size="13.5" aria-hidden="true" />
                        </button>
                      </div>
                      <div v-if="isSummaryOpen(row)" class="m-log-json-box">
                        <div class="m-log-json">
                          <JsonNode
                            :value="safeParseJson(decodeHtmlEntities(row.detailSummary))"
                            :depth="0"
                            :initially-open="true"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div v-else :class="['m-card', chipToCardTone(resultChipClass(group.row.operationResult))]">
          <div class="m-card__row">
            <div class="m-card__title">
              {{ resolveEnumLabel('operationType', group.row.operationType) }}
            </div>
            <span :class="['m-chip', resultChipClass(group.row.operationResult)]">
              {{ resolveEnumLabel('operationResult', group.row.operationResult) }}
            </span>
          </div>
          <div v-if="group.row.traceId" class="m-card__sub">
            <button
              type="button"
              class="m-copy-text m-mono"
              :aria-label="`${t('common.copy')} ${t('common.trace')} ${group.row.traceId}`"
              @click.stop="copy(group.row.traceId, 'traceId')"
            >
              {{ group.row.traceId }}
            </button>
          </div>
          <div class="m-card__meta">
            <div class="m-card__meta-wide m-card__meta-inline">
              <span class="m-card__meta-key">{{ t('mobile.executionLog.operator') }}</span>
              <span class="m-log-value"
                >{{ group.row.operatorId }} ({{
                  resolveEnumLabel('operatorType', group.row.operatorType)
                }})</span
              >
            </div>
            <div class="m-card__meta-wide m-card__meta-inline">
              <span class="m-card__meta-key">{{ t('mobile.executionLog.time') }}</span>
              <span class="m-log-value"><MRelativeTime :value="group.row.createdAt" /></span>
            </div>
            <div
              v-if="resolveLogTargetPath(group.row)"
              class="m-card__meta-wide m-card__meta-inline"
            >
              <span class="m-card__meta-key">{{ t('mobile.executionLog.openTarget') }}</span>
              <button
                type="button"
                class="m-copy-text"
                @click.stop="openLogTarget(group.row)"
              >
                {{ resolveLogTargetLabel(group.row) }}
              </button>
            </div>
            <div v-if="group.row.detailSummary" class="m-card__meta-wide m-log-summary-block">
              <div class="m-log-head">
                <button
                  type="button"
                  class="m-log-toggle"
                  :aria-expanded="isSummaryOpen(group.row)"
                  @click="toggleSummary(group.row)"
                >
                  <ChevronRight
                    :size="14"
                    class="m-log-toggle__arrow"
                    :class="{ 'm-log-toggle__arrow--open': isSummaryOpen(group.row) }"
                    aria-hidden="true"
                  />
                  <span class="m-card__meta-key">{{ t('mobile.executionLog.summaryColon') }}</span>
                  <span v-if="!isSummaryOpen(group.row)" class="m-log-toggle__preview">
                    {{ summaryPreview(group.row.detailSummary) }}
                  </span>
                </button>
                <button
                  class="m-log-copy"
                  type="button"
                  :aria-label="t('common.copy')"
                  :title="t('common.copy')"
                  @click.stop="copyDecodedDetailSummary(group.row.detailSummary)"
                >
                  <Copy :size="13.5" aria-hidden="true" />
                </button>
              </div>
              <div v-if="isSummaryOpen(group.row)" class="m-log-json-box">
                <div class="m-log-json">
                  <JsonNode
                    :value="safeParseJson(decodeHtmlEntities(group.row.detailSummary))"
                    :depth="0"
                    :initially-open="true"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>
      <MEmptyState
        v-if="loadError && rows.length === 0"
        class="m-load-error"
        tone="error"
        :title="t('mobile.common.loadFail')"
        :primary-action-label="t('common.retry')"
        @primary="retryLoad"
      />
      <div v-else-if="loadError" class="m-load-error m-load-error--inline" role="alert">
        <div>{{ t('mobile.common.loadFail') }}</div>
        <button class="m-btn" type="button" @click="retryLoad">{{ t('common.retry') }}</button>
      </div>
      <div v-if="rows.length > 0 && !loadError" class="m-load-more">
        <button
          v-if="hasMore"
          type="button"
          class="m-btn m-load-more__icon-btn"
          :disabled="loading"
          :aria-label="loading ? t('mobile.common.loadingMore') : t('mobile.common.loadMore')"
          :title="loading ? t('mobile.common.loadingMore') : t('mobile.common.loadMore')"
          @click="loadMore"
        >
          <Loader2 v-if="loading" :size="18" class="m-spin" aria-hidden="true" />
          <ChevronsDown v-else :size="18" aria-hidden="true" />
        </button>
        <span v-else>{{ t('mobile.common.noMore') }}</span>
      </div>
    </div>
  </MPullRefresh>
</template>

<script setup lang="ts">
  import { ref, watch } from 'vue'
  import { ChevronRight, ChevronsDown, Copy, Loader2, Search } from '@lucide/vue'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useRoute, useRouter } from 'vue-router'
  import { chipToCardTone } from './mobileCardTone'
  import { useWalletStack } from './composables/useWalletStack'
  import { useI18n } from 'vue-i18n'
  import { useTenantStore } from '@/stores/tenant'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import MPullRefresh from '@/layout-mobile/MPullRefresh.vue'
  import MSkeleton from '@/layout-mobile/MSkeleton.vue'
  import MEmptyState from '@/layout-mobile/MEmptyState.vue'
  import MRelativeTime from '@/layout-mobile/MRelativeTime.vue'
  import { queryAuditsPage } from '@/api/observabilityQueries'
  import type { ConsoleAuditLogResponse } from '@/types/console-api'
  import JsonNode from '@/components/common/JsonNode.vue'
  import { safeParseJson } from '@/utils/safeJson'
  import { decodeHtmlEntities } from '@/utils/structuredSummary'
  import { useCopy } from '@/composables/useCopy'
  import { readQueryText } from '@/utils/queryValue'

  const { t, te } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()
  const tenant = useTenantStore()
  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  const { copy } = useCopy()

  import { useEnumLabel } from '@/composables/useEnumLabel'
  const { resolveEnumLabel } = useEnumLabel({ emptyText: '—', metaEnums })

  const loading = ref(false)
  const loadError = ref(false)
  const failedMore = ref(false)
  const rows = ref<ConsoleAuditLogResponse[]>([])
  const page = ref(1)
  const pageSize = 30
  const total = ref(0)
  const hasMore = ref(false)
  let requestSequence = 0
  const traceDraft = ref<string>(readQueryText(route.query.traceId))
  const traceComposing = ref(false)
  // 文本变更后的 Enter 会先触发 change，再触发 keyup；只跳过同一次按键的重复提交。
  let traceEnterPhase: 'idle' | 'normal' | 'composing' = 'idle'
  let traceChangedOnEnter = false
  let pendingTraceChange: string | null = null
  let traceBlurredDuringComposition = false

  function copyDecodedDetailSummary(summary: string) {
    const decodedSummary = decodeHtmlEntities(summary)
    return copy(decodedSummary, 'detailSummary')
  }

  function clearTraceSearch() {
    traceDraft.value = ''
    onTraceChange('')
  }

  /** 从审计摘要中识别关联的作业实例或工作流运行 ID，提供双向跳转入口（IA-05）。 */
  function resolveLogTarget(row: ConsoleAuditLogResponse): { path: string; label: string } | null {
    if (!row.detailSummary) return null
    const parsed = safeParseJson(decodeHtmlEntities(row.detailSummary))
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    const obj = parsed as Record<string, unknown>
    const jobInstanceId = Number(obj.jobInstanceId ?? obj.instanceId)
    if (Number.isSafeInteger(jobInstanceId) && jobInstanceId > 0) {
      return {
        path: `/m/jobs/${jobInstanceId}`,
        label: `${t('mobile.jobs.title')} #${jobInstanceId}`,
      }
    }
    const workflowRunId = Number(obj.workflowRunId)
    if (Number.isSafeInteger(workflowRunId) && workflowRunId > 0) {
      return {
        path: `/m/workflow/run/${workflowRunId}`,
        label: `${t('mobile.workflowRuns.title')} #${workflowRunId}`,
      }
    }
    return null
  }

  function resolveLogTargetPath(row: ConsoleAuditLogResponse): string | null {
    return resolveLogTarget(row)?.path ?? null
  }

  function resolveLogTargetLabel(row: ConsoleAuditLogResponse): string {
    return resolveLogTarget(row)?.label ?? ''
  }

  function openLogTarget(row: ConsoleAuditLogResponse) {
    const path = resolveLogTargetPath(row)
    if (path) void router.push(path)
  }

  function isErrorResult(result?: string) {
    return result === 'FAILED' || result === 'FAILURE' || result === 'ERROR'
  }

  const summaryToggled = ref<Record<number, boolean>>({})

  function isSummaryOpen(row: ConsoleAuditLogResponse) {
    if (row.id in summaryToggled.value) return summaryToggled.value[row.id]
    return isErrorResult(row.operationResult)
  }

  function toggleSummary(row: ConsoleAuditLogResponse) {
    summaryToggled.value = {
      ...summaryToggled.value,
      [row.id]: !isSummaryOpen(row),
    }
  }

  function summaryPreview(raw: string) {
    const parsed = safeParseJson(decodeHtmlEntities(raw))
    if (parsed !== null && typeof parsed === 'object') {
      if (Array.isArray(parsed)) {
        return `[${parsed.length}]`
      }
      const entries = Object.entries(parsed as Record<string, unknown>)
      const parts = entries.slice(0, 2).map(([k, v]) => {
        const val =
          v === null || typeof v === 'undefined'
            ? 'null'
            : typeof v === 'object'
              ? Array.isArray(v)
                ? `[${v.length}]`
                : '{…}'
              : String(v)
        const shortVal = val.length > 20 ? `${val.slice(0, 20)}…` : val
        return `${k}: ${shortVal}`
      })
      const suffix = entries.length > 2 ? ', …' : ''
      return `{${entries.length}} ${parts.join(', ')}${suffix}`
    }
    const text = String(parsed ?? '')
    return text.length > 36 ? `${text.slice(0, 36)}…` : text
  }

  function resultChipClass(r?: string) {
    if (r === 'SUCCESS' || r === 'SUCCEEDED' || r === 'OK') return 'm-chip--success'
    if (isErrorResult(r)) return 'm-chip--danger'
    return 'm-chip--info'
  }

  const {
    groups: logDisplayGroups,
    isExpanded: isWalletExpanded,
    toggle: toggleWallet,
    collapseAll: collapseAllWallets,
  } = useWalletStack<ConsoleAuditLogResponse, number>({
    rows,
    getId: (row) => row.id,
    isQuiet: (row) => resultChipClass(row.operationResult) === 'm-chip--success',
  })

  async function load(reset = true) {
    const sequence = ++requestSequence
    const tenantId = tenant.tenantId
    if (!tenantId) return
    loading.value = true
    loadError.value = false
    const requestedPage = reset ? 1 : page.value + 1
    if (reset) {
      rows.value = []
      summaryToggled.value = {}
      collapseAllWallets()
      total.value = 0
      hasMore.value = false
    }
    try {
      const trace = traceDraft.value.trim()
      const result = await queryAuditsPage(
        tenantId,
        requestedPage,
        pageSize,
        trace ? { traceId: trace } : undefined,
      )
      if (sequence !== requestSequence) return
      const next = result.items ?? []
      rows.value = reset ? next : [...rows.value, ...next]
      page.value = requestedPage
      total.value = result.total ?? rows.value.length
      hasMore.value = rows.value.length < total.value
    } catch {
      if (sequence !== requestSequence) return
      failedMore.value = !reset
      loadError.value = true
    } finally {
      if (sequence === requestSequence) loading.value = false
    }
  }

  async function loadMore() {
    if (loading.value || !hasMore.value) return
    await load(false)
  }

  function retryLoad() {
    void load(!failedMore.value)
  }

  function onTraceChange(value: string) {
    if (traceComposing.value || traceEnterPhase === 'composing') {
      pendingTraceChange = value
      traceDraft.value = value
      return
    }
    if (traceEnterPhase === 'normal') traceChangedOnEnter = true
    submitTrace()
  }

  function onTraceEnterDown(event: Event | KeyboardEvent) {
    if (!(event instanceof KeyboardEvent)) return
    if (event.repeat) return
    traceEnterPhase = event.isComposing || traceComposing.value ? 'composing' : 'normal'
    traceChangedOnEnter = false
  }

  function resetTraceEnter() {
    traceEnterPhase = 'idle'
    traceChangedOnEnter = false
  }

  function onTraceCompositionEnd(event: CompositionEvent) {
    traceComposing.value = false
    if (pendingTraceChange !== null && event.target instanceof HTMLInputElement) {
      pendingTraceChange = event.target.value
    }
    if (traceBlurredDuringComposition && pendingTraceChange !== null) {
      traceDraft.value = pendingTraceChange
      submitTrace()
    }
    traceBlurredDuringComposition = false
  }

  function onTraceBlur() {
    resetTraceEnter()
    if (pendingTraceChange === null) return
    if (traceComposing.value) {
      traceBlurredDuringComposition = true
      return
    }
    traceDraft.value = pendingTraceChange
    submitTrace()
  }

  function onTraceEnterUp(event: KeyboardEvent) {
    const shouldSubmit =
      !event.isComposing &&
      !traceComposing.value &&
      traceEnterPhase !== 'composing' &&
      !traceChangedOnEnter
    resetTraceEnter()
    if (shouldSubmit) submitTrace()
  }

  function submitTrace() {
    pendingTraceChange = null
    traceBlurredDuringComposition = false
    const trace = traceDraft.value.trim()
    if (traceDraft.value !== trace) traceDraft.value = trace
    void router.replace({
      path: '/m/logs',
      query: trace ? { traceId: trace } : {},
    })
    void load(true)
  }
  watch(
    () => tenant.tenantId,
    () => {
      requestSequence += 1
      rows.value = []
      total.value = 0
      page.value = 1
      hasMore.value = false
      loading.value = false
      loadError.value = false
      failedMore.value = false
      pendingTraceChange = null
      traceBlurredDuringComposition = false
      traceEnterPhase = traceComposing.value ? 'composing' : 'idle'
      traceChangedOnEnter = false
    },
    { flush: 'sync' },
  )
  useTenantReload(() => load(true))
  watch(
    () => route.query.traceId,
    (v) => {
      const next = readQueryText(v)
      if (next !== traceDraft.value) {
        traceDraft.value = next
        void load(true)
      }
    },
  )
</script>

<style scoped>
  .m-filter-row {
    position: sticky;
    top: calc(44px + env(safe-area-inset-top, 0px));
    z-index: 9;
  }

  /* 与全站 MSearchBar 对齐 iOS 26 Liquid Glass 全圆角悬浮胶囊，保留 IME / Enter / Clear 原生交互 */
  .m-trace-search :deep(.el-input__wrapper) {
    min-height: 40px;
    padding: 0 14px;
    border-radius: var(--m-radius-pill, 999px);
    background: var(--m-liquid-bg);
    backdrop-filter: var(--m-liquid-blur);
    -webkit-backdrop-filter: var(--m-liquid-blur);
    border: 1px solid var(--m-liquid-border);
    box-shadow: var(--m-liquid-pill-shadow) !important;
    transition:
      border-color 0.18s ease,
      box-shadow 0.18s ease,
      background 0.18s ease;
  }

  .m-trace-search :deep(.el-input__wrapper.is-focus) {
    background: var(--m-liquid-bg-strong);
    border-color: color-mix(in srgb, var(--ios-blue) 62%, var(--m-liquid-border));
    box-shadow:
      var(--m-liquid-pill-shadow),
      0 0 0 3px color-mix(in srgb, var(--ios-blue) 18%, transparent) !important;
  }

  .m-trace-search :deep(.el-input__inner) {
    font-size: 16px;
    color: var(--ios-label-primary);
  }

  .m-log-value {
    text-align: end;
  }

  .m-log-summary-block {
    gap: 6px;
  }

  .m-log-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-height: 28px;
  }

  .m-log-toggle {
    flex: 1;
    min-width: 0;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: 28px;
    padding: 2px 6px 2px 0;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: var(--ios-label-secondary);
    font-family: inherit;
    font-size: 12px;
    text-align: left;
    cursor: pointer;
    transition: background-color 0.14s ease;
  }

  .m-log-toggle:active {
    background: color-mix(in srgb, var(--ios-blue) 10%, transparent);
  }

  .m-log-toggle__arrow {
    flex-shrink: 0;
    color: var(--ios-label-tertiary);
    transition: transform 0.16s ease;
  }

  .m-log-toggle__arrow--open {
    transform: rotate(90deg);
    color: var(--ios-blue);
  }

  .m-log-toggle__preview {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-mono);
    font-size: 11.5px;
    color: var(--ios-label-tertiary);
  }

  .m-log-copy {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 28px;
    height: 28px;
    border: 0;
    border-radius: 8px;
    background: color-mix(in srgb, var(--ios-blue) 10%, transparent);
    color: var(--ios-blue);
    cursor: pointer;
    transition:
      background-color 0.14s ease,
      transform 0.12s ease;
  }

  .m-log-copy:active {
    transform: scale(0.92);
    background: color-mix(in srgb, var(--ios-blue) 18%, transparent);
  }

  .m-log-json-box {
    padding: 8px 10px;
    border-radius: 9px;
    background: color-mix(in srgb, var(--ios-bg-elevated) 72%, var(--ios-bg-grouped));
    border: 1px solid var(--m-border-subtle);
  }

  .m-log-json {
    margin: 0;
    font-family: var(--font-mono);
    font-size: 11.5px;
    line-height: 1.55;
    overflow-wrap: anywhere;
  }

  .m-card__sub .m-copy-text {
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .m-trace-search :deep(.el-input__prefix-inner) {
    color: var(--ios-label-tertiary);
    margin-right: 4px;
  }

  .m-load-error--inline {
    padding: 12px;
  }
</style>
