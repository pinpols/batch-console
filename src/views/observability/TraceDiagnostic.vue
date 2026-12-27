<template>
  <PageContainer>
    <div class="workspace-card">
      <div class="workspace-card__body">
        <!-- 已发起查询时，顶部固定紧凑查询条 -->
        <div v-if="hasSearched" class="trace-search-header">
          <div class="trace-search button-row--gap">
            <el-input
              v-model="traceIdInput"
              :placeholder="t('traceDiagnostic.placeholder')"
              :maxlength="128"
              clearable
              class="trace-search__input"
              @keyup.enter="search"
            >
              <template #prefix>
                <el-icon><Search /></el-icon>
              </template>
            </el-input>
            <div class="trace-search__actions">
              <el-button
                type="primary"
                :icon="Search"
                :loading="loading"
                :disabled="!traceIdInput.trim()"
                @click="search"
              >
                {{ t('traceDiagnostic.search') }}
              </el-button>
              <el-button v-if="hasResult !== null" :icon="Refresh" @click="reset">
                {{ t('traceDiagnostic.reset') }}
              </el-button>
            </div>
          </div>
        </div>

        <!-- 未查询前：统一聚焦式诊断入口卡片，避免上下割裂与空白大屏 -->
        <section
          v-if="!hasSearched"
          class="trace-landing"
          :aria-label="t('traceDiagnostic.heroTitle')"
        >
          <div class="trace-landing__inner">
            <div class="trace-landing__badge" aria-hidden="true">
              <DataLine :size="22" :stroke-width="2" />
            </div>
            <h2 class="trace-landing__title">{{ t('traceDiagnostic.heroTitle') }}</h2>
            <p class="trace-landing__desc">{{ t('traceDiagnostic.hint') }}</p>

            <div class="trace-hero-search">
              <el-input
                v-model="traceIdInput"
                size="large"
                :placeholder="t('traceDiagnostic.placeholder')"
                :maxlength="128"
                clearable
                class="trace-hero-search__input"
                @keyup.enter="search"
              >
                <template #prefix>
                  <el-icon><Search /></el-icon>
                </template>
              </el-input>
              <el-button
                type="primary"
                size="large"
                :icon="Search"
                :loading="loading"
                :disabled="!traceIdInput.trim()"
                class="trace-hero-search__btn"
                @click="search"
              >
                {{ t('traceDiagnostic.search') }}
              </el-button>
            </div>

            <div
              v-if="canOpenPath(ROUTE_PATHS.jobInstances) || canOpenPath('/observability/alerts')"
              class="trace-landing__shortcuts"
            >
              <button
                v-if="canOpenPath(ROUTE_PATHS.jobInstances)"
                type="button"
                class="trace-shortcut-card"
                @click="
                  router.push({
                    path: ROUTE_PATHS.jobInstances,
                    query: {
                      statuses: 'FAILED,PARTIAL_FAILED',
                      range: 'all',
                      fromPath: '/observability/trace',
                    },
                  })
                "
              >
                <span class="trace-shortcut-card__icon is-danger" aria-hidden="true">
                  <CircleX :size="17" />
                </span>
                <span class="trace-shortcut-card__body">
                  <strong>{{ t('traceDiagnostic.quickFailedJobs') }}</strong>
                  <span>{{ t('traceDiagnostic.quickFailedJobsDesc') }}</span>
                </span>
                <ArrowRight :size="15" class="trace-shortcut-card__arrow" aria-hidden="true" />
              </button>

              <button
                v-if="canOpenPath('/observability/alerts')"
                type="button"
                class="trace-shortcut-card"
                @click="
                  router.push({
                    path: '/observability/alerts',
                    query: { status: 'OPEN', fromPath: '/observability/trace' },
                  })
                "
              >
                <span class="trace-shortcut-card__icon is-warning" aria-hidden="true">
                  <Bell :size="17" />
                </span>
                <span class="trace-shortcut-card__body">
                  <strong>{{ t('traceDiagnostic.quickOpenAlerts') }}</strong>
                  <span>{{ t('traceDiagnostic.quickOpenAlertsDesc') }}</span>
                </span>
                <ArrowRight :size="15" class="trace-shortcut-card__arrow" aria-hidden="true" />
              </button>
            </div>

            <div class="trace-landing__domains">
              <span class="trace-landing__domains-label">
                {{ t('traceDiagnostic.coverageDomainsLabel') }}
              </span>
              <div class="trace-landing__domain-pills">
                <span v-for="label in landingDomainLabels" :key="label" class="trace-domain-pill">
                  {{ label }}
                </span>
              </div>
            </div>
          </div>
        </section>

        <!-- 查询中 -->
        <div v-else-if="loading" class="trace-loading">
          <el-icon class="is-loading"><Loading /></el-icon>
          <span>{{ t('traceDiagnostic.searching') }}</span>
        </div>

        <!-- 0 命中 -->
        <div v-else-if="hasResult === false" class="trace-no-hit">
          <el-result icon="warning" :title="t('traceDiagnostic.noHitTitle')">
            <template #sub-title>
              <p>{{ t('traceDiagnostic.noHitSubtitle', { trace: lastSearchedTrace }) }}</p>
              <p v-if="!timeline.available">{{ t('traceDiagnostic.timelineUnavailable') }}</p>
              <p class="trace-no-hit__alt">{{ t('traceDiagnostic.noHitAlt') }}</p>
            </template>
            <template v-if="canOpenGrafana || canOpenTempo" #extra>
              <el-button v-if="canOpenGrafana" type="primary" @click="openExternal('grafana')">
                {{ t('traceDiagnostic.openGrafana') }}
              </el-button>
              <el-button v-if="canOpenTempo" @click="openExternal('tempo')">{{
                t('traceDiagnostic.openTempo')
              }}</el-button>
            </template>
          </el-result>
        </div>

        <!-- 命中：轻量状态摘要条 + 左右分栏（时间线 | 命中领域明细） -->
        <div v-else class="trace-result">
          <div class="trace-summary-strip">
            <div class="trace-summary-strip__meta">
              <span class="trace-summary-strip__dot" :class="{ 'is-anomaly': hasTraceAnomaly }" />
              <span>{{ t('traceDiagnostic.summaryHits', { n: totalHits }) }}</span>
              <span aria-hidden="true">·</span>
              <span>{{ t('traceDiagnostic.summaryDomains', { n: hitDomains.length }) }}</span>
              <template v-if="timeline.events.length">
                <span aria-hidden="true">·</span>
                <span>{{ t('traceDiagnostic.summaryEvents', { n: timeline.events.length }) }}</span>
              </template>
            </div>
            <div
              v-if="hasTraceAnomaly || canOpenGrafana || canOpenTempo"
              class="trace-summary-strip__actions"
            >
              <AiTroubleshootButton
                v-if="hasTraceAnomaly"
                size="small"
                page-type="trace"
                :label="t('aiPanel.entityTrace', { id: lastSearchedTrace })"
                :prompt="t('aiPanel.promptTrace', { traceId: lastSearchedTrace })"
                :target-route="`/observability/trace?traceId=${encodeURIComponent(lastSearchedTrace)}`"
              />
              <el-button v-if="canOpenGrafana" size="small" plain @click="openExternal('grafana')">
                {{ t('traceDiagnostic.openGrafana') }}
                <el-icon class="trace-btn-trailing"><ArrowUpRight /></el-icon>
              </el-button>
              <el-button v-if="canOpenTempo" size="small" plain @click="openExternal('tempo')">
                {{ t('traceDiagnostic.openTempo') }}
                <el-icon class="trace-btn-trailing"><ArrowUpRight /></el-icon>
              </el-button>
            </div>
          </div>

          <el-alert
            v-if="truncatedDomainLabels"
            class="trace-result__warning"
            type="warning"
            :closable="false"
            show-icon
            :title="t('traceDiagnostic.truncatedWarning', { domains: truncatedDomainLabels })"
          />

          <div
            class="trace-result-grid"
            :class="{ 'trace-result-grid--single': !hitDomains.length && !emptyDomains.length }"
          >
            <section class="trace-timeline" :aria-label="t('traceDiagnostic.timelineTitle')">
              <div class="trace-timeline__header">
                <div class="trace-timeline__title-row">
                  <h2>
                    <HelpLabel :tip="t('traceDiagnostic.timelineHint')">
                      {{ t('traceDiagnostic.timelineTitle') }}
                    </HelpLabel>
                  </h2>
                  <span v-if="timeline.events.length" class="trace-timeline__count">
                    {{ t('traceDiagnostic.hitCount', { n: timeline.events.length }) }}
                  </span>
                </div>
              </div>

              <p v-if="!timeline.available" class="trace-timeline__empty">
                {{ t('traceDiagnostic.timelineUnavailable') }}
              </p>
              <p v-else-if="!timeline.events.length" class="trace-timeline__empty">
                {{ t('traceDiagnostic.timelineEmpty') }}
              </p>
              <el-timeline v-else class="trace-timeline__list">
                <el-timeline-item
                  v-for="(event, index) in visibleTimeline"
                  :key="index"
                  :type="timelineDotType(event.status)"
                  :timestamp="
                    event.occurredAt
                      ? fmtDatetime(event.occurredAt)
                      : t('traceDiagnostic.timelineFieldUnavailable')
                  "
                  placement="top"
                >
                  <div class="trace-event-card">
                    <div class="trace-event-card__head">
                      <el-tooltip
                        v-if="timelineTargetRoute(event)"
                        :content="
                          t('traceDiagnostic.timelineJumpTooltip', {
                            domain: timelineSourceLabel(event.source),
                          })
                        "
                        placement="top"
                        :trigger-keys="[]"
                      >
                        <button
                          type="button"
                          class="trace-source-chip"
                          @click="jumpFromTimeline(event)"
                        >
                          <span class="trace-source-chip__label">{{
                            timelineSourceLabel(event.source)
                          }}</span>
                          <el-icon class="trace-source-chip__arrow"><ArrowUpRight /></el-icon>
                        </button>
                      </el-tooltip>
                      <strong v-else class="trace-source-static">{{
                        event.source || t('traceDiagnostic.timelineFieldUnavailable')
                      }}</strong>

                      <span class="trace-event-card__type">
                        {{ event.eventType || t('traceDiagnostic.timelineFieldUnavailable') }}
                      </span>

                      <span v-if="event.referenceId" class="trace-event-card__ref">
                        #{{ event.referenceId }}
                      </span>

                      <span
                        v-if="event.status"
                        class="trace-status-pill"
                        :class="`trace-status-pill--${resolveTimelineStatusTone(event.status)}`"
                      >
                        <span class="trace-status-pill__dot" aria-hidden="true" />
                        {{ event.status }}
                      </span>

                      <button
                        v-if="timelineDomain(event.source)"
                        type="button"
                        class="trace-event-card__locate"
                        @click="openTimelineDomain(timelineDomain(event.source)!)"
                      >
                        <span>{{ t('traceDiagnostic.timelineLocateDetail') }}</span>
                        <el-icon><ArrowDown /></el-icon>
                      </button>
                    </div>

                    <div v-if="event.message" class="trace-event-card__msg" :title="event.message">
                      {{ formatTimelineMessage(event.message) }}
                    </div>
                  </div>
                </el-timeline-item>
              </el-timeline>
              <el-button
                v-if="!showAllTimeline && timeline.events.length > visibleTimeline.length"
                link
                type="primary"
                @click="showAllTimeline = true"
              >
                {{
                  t('traceDiagnostic.timelineLimited', {
                    count: timeline.events.length - visibleTimeline.length,
                  })
                }}
              </el-button>
            </section>

            <div v-if="hitDomains.length || emptyDomains.length" class="trace-details-col">
              <el-collapse
                v-if="hitDomains.length"
                v-model="expanded"
                class="trace-domains"
                @change="onCollapseChange"
              >
                <el-collapse-item
                  v-for="d in hitDomains"
                  :key="d.domain"
                  :name="d.domain"
                  :class="{ 'trace-domain--focused': focusedDomain === d.domain }"
                >
                  <template #title>
                    <div :ref="(el) => setDomainEl(d.domain, el)" class="trace-domain__title">
                      <span class="trace-domain__name">{{ d.label }}</span>
                      <el-tag type="success" size="small" effect="plain" round>
                        {{ t('traceDiagnostic.hitCount', { n: d.rows.length }) }}
                      </el-tag>
                      <span v-if="d.error" class="trace-domain__err">
                        <el-icon><WarningFilled /></el-icon>
                        {{ t('traceDiagnostic.domainErr') }}
                      </span>
                      <button
                        v-if="domainTargetRoute(d.domain)"
                        type="button"
                        class="trace-domain__jump"
                        @click.stop="jumpToDomain(d.domain)"
                      >
                        <span>{{ t('traceDiagnostic.domainOpenPage') }}</span>
                        <el-icon class="trace-domain__jump-icon"><ArrowUpRight /></el-icon>
                      </button>
                    </div>
                  </template>
                  <div class="trace-domain__body">
                    <div class="trace-table-wrap">
                      <el-table
                        :ref="(el: unknown) => setTableRef(d.domain, el)"
                        :data="d.rows"
                        stripe
                        size="small"
                        table-layout="fixed"
                        class="console-table detail-table trace-domain__table"
                      >
                        <el-table-column
                          v-for="col in d.columns"
                          :key="col.prop"
                          :prop="col.prop"
                          :label="col.label"
                          :width="col.width"
                          :show-overflow-tooltip="
                            !col.inspect &&
                            !col.status &&
                            ![
                              'id',
                              'bizDate',
                              'retryCount',
                              'sourceId',
                              'workflowDefinitionId',
                              'jobInstanceId',
                            ].includes(col.prop)
                          "
                        >
                          <template #default="{ row }">
                            <span
                              v-if="col.status && hasCellValue(row[col.prop])"
                              class="trace-status-pill"
                              :class="`trace-status-pill--${resolveTimelineStatusTone(String(row[col.prop]))}`"
                            >
                              <span class="trace-status-pill__dot" aria-hidden="true" />
                              {{ formatCell(row[col.prop], col.prop) }}
                            </span>
                            <CopyableText
                              v-else-if="col.inspect && hasCellValue(row[col.prop])"
                              :text="formatCell(row[col.prop], col.prop)"
                              :copyable="false"
                            >
                              <router-link
                                v-if="col.linkTo"
                                :to="col.linkTo(row)"
                                class="cell-link"
                              >
                                {{ formatCell(row[col.prop], col.prop) }}
                              </router-link>
                              <span v-else>{{ formatCell(row[col.prop], col.prop) }}</span>
                            </CopyableText>
                            <router-link
                              v-else-if="col.linkTo && hasCellValue(row[col.prop])"
                              :to="col.linkTo(row)"
                              class="cell-link"
                            >
                              {{ formatCell(row[col.prop], col.prop) }}
                            </router-link>
                            <span v-else>{{ formatCell(row[col.prop], col.prop) }}</span>
                          </template>
                        </el-table-column>
                      </el-table>
                    </div>
                  </div>
                </el-collapse-item>
              </el-collapse>

              <!-- 未命中领域收敛为静默单行脚注，不以虚线框/灰胶囊喧宾夺主 -->
              <p v-if="emptyDomains.length" class="trace-unmatched">
                <span class="trace-unmatched__label">
                  {{ t('traceDiagnostic.unmatchedDomainsTitle', { n: emptyDomains.length }) }}：
                </span>
                <span class="trace-unmatched__list">
                  {{ emptyDomains.map((d) => d.label).join(' · ') }}
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </PageContainer>
</template>

<script setup lang="ts">
  import { ROUTE_PATHS } from '@/constants/routes'
  import { ref, computed, onMounted, onActivated, nextTick, watch } from 'vue'
  import type { TableInstance } from 'element-plus'
  import { useRoute, useRouter, type RouteLocationRaw } from 'vue-router'
  import { useRouteAccess } from '@/composables/useRouteAccess'
  import { useI18n } from 'vue-i18n'
  import {
    Search,
    RefreshCw as Refresh,
    Activity as DataLine,
    LoaderCircle as Loading,
    TriangleAlert as WarningFilled,
    ArrowUpRight,
    ArrowDown,
    ArrowRight,
    Bell,
    CircleX,
  } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import PageContainer from '@/components/common/PageContainer.vue'
  import HelpLabel from '@/components/common/HelpLabel.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import AiTroubleshootButton from '@/components/ai/AiTroubleshootButton.vue'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { queryTraceSnapshot } from '@/api/observabilityQueries'
  import { buildTraceTimeline, type TraceTimelineEvent } from './traceTimeline'
  import { buildTraceDomainResults, type DomainResult } from './traceDomainColumns'
  import {
    formatTimelineMessage,
    resolveTimelineStatusTone,
    resolveTraceTargetRoute,
    TRACE_SOURCE_DOMAINS,
    type TraceDomainKey,
  } from './traceNavigation'
  import { fmtDatetime } from '@/utils/datetime'
  import { readQueryText } from '@/utils/queryValue'

  const { t } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()
  const { canOpenPath } = useRouteAccess()
  const tenant = useTenantStore()
  const requestScope = useTenantRequestScope()

  const landingDomainLabels = computed(() => [
    t('traceDiagnostic.domainJobInstance'),
    t('traceDiagnostic.domainWorkflowRun'),
    t('traceDiagnostic.domainFile'),
    t('traceDiagnostic.domainFilePipeline'),
    t('traceDiagnostic.domainExecLog'),
    t('traceDiagnostic.domainAlert'),
    t('traceDiagnostic.domainOperationAudit'),
    t('traceDiagnostic.domainOutbox'),
  ])

  const traceIdInput = ref<string>('')
  const lastSearchedTrace = ref<string>('')
  const loading = ref(false)
  const hasSearched = ref(false)
  const expanded = ref<string[]>([])
  const focusedDomain = ref<string>('')
  const truncatedDomains = ref<string[]>([])
  const timelineRecords = ref<unknown>(undefined)
  const showAllTimeline = ref(false)
  let focusClearTimer: number | null = null

  // el-table 在 el-collapse 折叠态(display:none, width=0)算的列布局是错的,展开后表头/表体错位。
  // 收集每个域表格 ref,展开时 doLayout() 重算列宽修正错位。
  const tableRefs = new Map<string, TableInstance>()
  const domainEls = new Map<string, HTMLElement>()
  function setTableRef(domain: string, el: unknown) {
    if (el) tableRefs.set(domain, el as TableInstance)
    else tableRefs.delete(domain)
  }
  function setDomainEl(domain: string, el: unknown) {
    if (el instanceof HTMLElement) domainEls.set(domain, el)
    else domainEls.delete(domain)
  }
  function relayoutTables(domains: string[]) {
    nextTick(() => {
      domains.forEach((n) => tableRefs.get(n)?.doLayout?.())
      window.requestAnimationFrame(() => {
        domains.forEach((n) => tableRefs.get(n)?.doLayout?.())
      })
      window.setTimeout(() => domains.forEach((n) => tableRefs.get(n)?.doLayout?.()), 160)
    })
  }
  function onCollapseChange(names: string | number | Array<string | number>) {
    const domainNames = Array.isArray(names) ? names : [names]
    const normalizedDomainNames = domainNames.map(String)
    relayoutTables(normalizedDomainNames)
  }

  const results = ref<DomainResult[]>([])

  const hasResult = computed<boolean | null>(() => {
    if (!hasSearched.value) return null
    return totalHits.value > 0 || timeline.value.events.length > 0
  })
  const totalHits = computed(() => results.value.reduce((s, d) => s + d.rows.length, 0))
  const hitDomains = computed(() => results.value.filter((d) => d.rows.length > 0))
  const emptyDomains = computed(() => results.value.filter((d) => d.rows.length === 0))
  const timeline = computed(() => buildTraceTimeline(timelineRecords.value))
  const visibleTimeline = computed(() =>
    showAllTimeline.value ? timeline.value.events : timeline.value.events.slice(0, 30),
  )

  function isConfiguredExternalUrl(raw: string | undefined): boolean {
    if (!raw?.trim()) return false
    try {
      const parsed = new URL(raw)
      return (
        (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
        !parsed.username &&
        !parsed.password
      )
    } catch {
      return false
    }
  }

  /** 外部日志/调用链入口：仅当环境已配置且当前 Trace ID 满足平台格式约束时才展示，避免点开后只弹不可用提示 */
  const canOpenGrafana = computed(() => isConfiguredExternalUrl(import.meta.env.VITE_GRAFANA_URL))
  const canOpenTempo = computed(
    () =>
      isConfiguredExternalUrl(import.meta.env.VITE_TEMPO_URL) &&
      /^[0-9a-f]{32}$/i.test(lastSearchedTrace.value),
  )

  /** 仅当链路中存在告警、死信或失败/警告态事件与记录时才展示「AI 排查」 */
  const hasTraceAnomaly = computed(() => {
    if (
      hitDomains.value.some(
        (d) => d.domain === 'alert' || d.domain === 'deadLetter' || Boolean(d.error),
      )
    ) {
      return true
    }
    if (
      timeline.value.events.some((event) => {
        const tone = resolveTimelineStatusTone(event.status)
        return tone === 'danger' || tone === 'warning'
      })
    ) {
      return true
    }
    return hitDomains.value.some((d) => {
      const statusCols = d.columns.filter((c) => c.status)
      if (!statusCols.length) return false
      return d.rows.some((row) =>
        statusCols.some((col) => {
          const val = row[col.prop]
          if (val == null || val === '') return false
          const tone = resolveTimelineStatusTone(String(val))
          return tone === 'danger' || tone === 'warning'
        }),
      )
    })
  })

  const domainI18nLabels: Record<TraceDomainKey, string> = {
    jobInstance: 'traceDiagnostic.domainJobInstance',
    workflowRun: 'traceDiagnostic.domainWorkflowRun',
    workflowNodeRun: 'traceDiagnostic.domainWorkflowNodeRun',
    file: 'traceDiagnostic.domainFile',
    filePipeline: 'traceDiagnostic.domainFilePipeline',
    audit: 'traceDiagnostic.domainAudit',
    operationAudit: 'traceDiagnostic.domainOperationAudit',
    executionLog: 'traceDiagnostic.domainExecLog',
    outbox: 'traceDiagnostic.domainOutbox',
    alert: 'traceDiagnostic.domainAlert',
    deadLetter: 'traceDiagnostic.domainDeadLetter',
  }

  function timelineDomain(source: string | null): TraceDomainKey | undefined {
    const domain = source ? TRACE_SOURCE_DOMAINS[source] : undefined
    return results.value.some((item) => item.domain === domain && item.rows.length > 0)
      ? domain
      : undefined
  }
  function timelineSourceLabel(source: string | null): string {
    const domain = source ? TRACE_SOURCE_DOMAINS[source] : undefined
    if (domain) return t(domainI18nLabels[domain])
    return source ?? '—'
  }
  function timelineDotType(
    status: string | null,
  ): 'primary' | 'success' | 'warning' | 'danger' | 'info' {
    const tone = resolveTimelineStatusTone(status)
    return tone === 'info' ? 'primary' : tone
  }
  function primaryWorkflowRunId(): number | string | undefined {
    const run = results.value.find((item) => item.domain === 'workflowRun')?.rows[0]
    return run?.id as number | string | undefined
  }
  function timelineTargetRoute(event: TraceTimelineEvent): RouteLocationRaw | null {
    const domain = event.source ? TRACE_SOURCE_DOMAINS[event.source] : undefined
    if (!domain) return null
    return resolveTraceTargetRoute(domain, {
      traceId: lastSearchedTrace.value,
      referenceId: event.referenceId,
      workflowRunId: primaryWorkflowRunId(),
    })
  }
  function domainTargetRoute(domain: TraceDomainKey): RouteLocationRaw | null {
    return resolveTraceTargetRoute(domain, {
      traceId: lastSearchedTrace.value,
      workflowRunId: primaryWorkflowRunId(),
    })
  }
  function jumpFromTimeline(event: TraceTimelineEvent) {
    const target = timelineTargetRoute(event)
    if (target) void router.push(target)
  }
  function jumpToDomain(domain: TraceDomainKey) {
    const target = domainTargetRoute(domain)
    if (target) void router.push(target)
  }
  function openTimelineDomain(domain: string) {
    if (!expanded.value.includes(domain)) expanded.value = [...expanded.value, domain]
    focusedDomain.value = domain
    if (focusClearTimer !== null) window.clearTimeout(focusClearTimer)
    focusClearTimer = window.setTimeout(() => {
      focusedDomain.value = ''
    }, 1800)
    relayoutTables([domain])
    nextTick(() => {
      const targetEl = domainEls.get(domain) ?? tableRefs.get(domain)?.$el
      targetEl?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
    })
  }

  const truncatedDomainI18nKeys: Record<string, string> = {
    jobInstances: 'traceDiagnostic.domainJobInstance',
    workflowRuns: 'traceDiagnostic.domainWorkflowRun',
    workflowNodeRuns: 'traceDiagnostic.domainWorkflowNodeRun',
    files: 'traceDiagnostic.domainFile',
    filePipelines: 'traceDiagnostic.domainFilePipeline',
    auditLogs: 'traceDiagnostic.domainAudit',
    operationAudits: 'traceDiagnostic.domainOperationAudit',
    executionLogs: 'traceDiagnostic.domainExecLog',
    outboxDeliveries: 'traceDiagnostic.domainOutbox',
    alerts: 'traceDiagnostic.domainAlert',
    deadLetters: 'traceDiagnostic.domainDeadLetter',
  }
  const truncatedDomainLabels = computed(() =>
    truncatedDomains.value
      .map((domain) => {
        const key = truncatedDomainI18nKeys[domain]
        return key ? t(key) : domain
      })
      .join(', '),
  )

  function hasCellValue(value: unknown): boolean {
    if (value === null || value === undefined) return false
    const valueText = String(value)
    const trimmedValue = valueText.trim()
    return trimmedValue !== ''
  }

  /** 时间字段（*At）按系统时区格式化，与其他页面一致；其余值原样展示 */
  function formatCell(value: unknown, prop?: string): string {
    if (!hasCellValue(value)) return '—'
    if (prop && /At$/.test(prop) && typeof value === 'string') return fmtDatetime(value)
    return typeof value === 'object' ? JSON.stringify(value) : String(value)
  }

  async function search() {
    const trace = traceIdInput.value.trim()
    if (!trace) return
    const scope = requestScope.begin()
    if (!scope.tenantId) return
    lastSearchedTrace.value = trace
    loading.value = true
    hasSearched.value = true
    expanded.value = []
    truncatedDomains.value = []
    results.value = []
    timelineRecords.value = undefined
    showAllTimeline.value = false

    const t0 = Date.now()
    let snapshot
    try {
      snapshot = await queryTraceSnapshot(scope.tenantId, trace)
    } catch (error) {
      if (!requestScope.isCurrent(scope)) return
      hasSearched.value = false
      throw error
    } finally {
      if (requestScope.isCurrent(scope)) loading.value = false
    }
    if (!requestScope.isCurrent(scope)) return
    timelineRecords.value = snapshot.timeline
    truncatedDomains.value = snapshot.truncatedDomains ?? []
    results.value = buildTraceDomainResults(snapshot, trace, t)

    // 默认仅展开首个命中领域，避免多张明细表同时铺开造成视觉过载；点击时间线定位或领域标题可按需展开
    expanded.value = hitDomains.value.length ? [hitDomains.value[0].domain] : []
    relayoutTables(expanded.value)
    if (isTraceRoute() && readQueryText(route.query.traceId) !== trace) {
      void router.replace({ query: { ...route.query, traceId: trace } })
    }

    void t0
  }

  const TRACE_ROUTE_PATH = '/observability/trace'

  function isTraceRoute(): boolean {
    return !route.path || route.path === TRACE_ROUTE_PATH
  }

  function reset() {
    requestScope.begin()
    loading.value = false
    timelineRecords.value = undefined
    showAllTimeline.value = false
    traceIdInput.value = ''
    lastSearchedTrace.value = ''
    hasSearched.value = false
    results.value = []
    expanded.value = []
    focusedDomain.value = ''
    truncatedDomains.value = []
    if (isTraceRoute() && readQueryText(route.query.traceId)) {
      void router.replace({ query: { ...route.query, traceId: undefined } })
    }
  }

  watch(() => tenant.tenantId, reset, { flush: 'sync' })

  function openExternal(target: 'grafana' | 'tempo') {
    const trace = lastSearchedTrace.value
    if (target === 'tempo' && !/^[0-9a-f]{32}$/i.test(trace)) {
      ElMessage.warning(t('traceDiagnostic.tempoRequiresW3cTraceId'))
      return
    }
    const configuredUrl =
      target === 'grafana' ? import.meta.env.VITE_GRAFANA_URL : import.meta.env.VITE_TEMPO_URL
    const service = t(
      target === 'grafana' ? 'degradation.sourceGrafana' : 'degradation.sourceTempo',
    )
    let base: URL
    try {
      base = new URL(configuredUrl ?? '')
    } catch {
      ElMessage.warning(t('traceDiagnostic.externalPlatformNotConfigured', { service }))
      return
    }
    const hasUnsupportedProtocol = base.protocol !== 'http:' && base.protocol !== 'https:'
    const diagnosticUrlIsUnsafe = hasUnsupportedProtocol || base.username || base.password
    if (diagnosticUrlIsUnsafe) {
      ElMessage.warning(t('traceDiagnostic.externalPlatformNotConfigured', { service }))
      return
    }
    const basePath = base.pathname.replace(/\/+$/, '')
    const url = new URL(
      target === 'grafana'
        ? `${basePath}/explore`
        : `${basePath}/api/traces/${encodeURIComponent(trace)}`,
      base.origin,
    )
    if (target === 'grafana') {
      url.searchParams.set('orgId', '1')
      url.searchParams.set(
        'left',
        JSON.stringify({ datasource: 'Tempo', queries: [{ query: trace }] }),
      )
    }
    window.open(url.toString(), '_blank', 'noopener')
  }

  // URL 带 traceId 直接搜；KeepAlive 缓存复用或同页路由 query 变更时同步回填并查询
  function syncFromRoute() {
    if (!isTraceRoute()) return
    const trace = readQueryText(route.query.traceId)
    if (!trace) return
    if (trace === lastSearchedTrace.value && hasSearched.value) return
    traceIdInput.value = trace
    void search()
  }

  onMounted(syncFromRoute)
  onActivated(syncFromRoute)
  watch(() => [route.path, route.query.traceId], syncFromRoute)
</script>

<style scoped src="./TraceDiagnostic.css"></style>
