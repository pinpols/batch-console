<template>
  <SectionCard
    class="diag-harness-panel"
    role="region"
    :aria-label="t('aiDiag.harness.panelAria')"
    data-testid="job-instance-diagnosis-panel"
  >
    <template #header>
      <div class="diag-harness__header">
        <div class="diag-harness__title-group">
          <span class="diag-harness__title">{{ t('aiDiag.harness.title') }}</span>
          <span class="diag-harness__badge diag-harness__badge--mode">
            {{ isAiRanked ? t('aiDiag.harness.modelBadge') : t('aiDiag.harness.noModelBadge') }}
          </span>
          <span v-if="scenarioLabel" class="diag-harness__badge diag-harness__badge--scenario">
            {{ scenarioLabel }}
          </span>
          <span v-if="hasDegradedState" class="diag-harness__badge diag-harness__badge--degraded">
            {{ t('aiDiag.harness.degradedBadge') }}
          </span>
        </div>

        <div class="diag-harness__actions">
          <el-button
            v-if="loading"
            size="small"
            data-testid="diag-harness-cancel-btn"
            @click="cancelDiagnosis"
          >
            {{ t('aiDiag.harness.cancelBtn') }}
          </el-button>
          <el-button
            size="small"
            :loading="loading"
            :disabled="!canLoad"
            data-testid="diag-harness-refresh-btn"
            @click="loadDiagnosis"
          >
            {{ t('aiDiag.harness.refreshBtn') }}
          </el-button>
        </div>
      </div>
    </template>

    <div v-if="loading && !result" class="diag-harness__loading" data-testid="diag-harness-loading">
      <el-skeleton :rows="3" animated />
      <p class="diag-harness__hint">{{ t('aiDiag.harness.loadingHint') }}</p>
    </div>

    <div
      v-else-if="errorKind"
      class="diag-harness__notice diag-harness__notice--warning"
      role="status"
      data-testid="diag-harness-error"
    >
      {{ errorNoticeText }}
    </div>

    <div
      v-else-if="result && !result.available"
      class="diag-harness__notice diag-harness__notice--info"
      role="status"
      data-testid="diag-harness-unavailable"
    >
      <div class="diag-harness__notice-title">{{ t('aiDiag.harness.unavailableTitle') }}</div>
      <div class="diag-harness__notice-desc">{{ t('aiDiag.harness.unavailableHint') }}</div>
    </div>

    <div v-else-if="result" class="diag-harness__body" data-testid="diag-harness-body">
      <div
        v-if="showTopDegradedNotice"
        class="diag-harness__notice diag-harness__notice--warning"
        role="status"
        data-testid="diag-harness-degraded"
      >
        {{ topDegradedNoticeText }}
      </div>

      <div class="diag-harness__overview-bar">
        <div class="diag-harness__summary" data-testid="diag-harness-summary">
          <span class="diag-harness__summary-item diag-harness__summary-item--success">
            {{ t('aiDiag.harness.summaryFactsConfirmed', { count: summaryStats.confirmedFacts }) }}
          </span>
          <span
            v-if="summaryStats.unavailableFacts > 0"
            class="diag-harness__summary-item diag-harness__summary-item--muted"
          >
            {{
              t('aiDiag.harness.summaryFactsUnavailable', {
                count: summaryStats.unavailableFacts,
              })
            }}
          </span>
          <span class="diag-harness__summary-item diag-harness__summary-item--info">
            {{ t('aiDiag.harness.summaryFindings', { count: result.findings.length }) }}
          </span>
          <span
            class="diag-harness__summary-item"
            :class="
              summaryStats.mandatoryChecks > 0
                ? 'diag-harness__summary-item--danger'
                : 'diag-harness__summary-item--muted'
            "
          >
            {{
              t('aiDiag.harness.summaryMandatoryChecks', { count: summaryStats.mandatoryChecks })
            }}
          </span>
        </div>

        <div v-if="hasMetadata" class="diag-harness__meta" data-testid="diag-harness-meta">
          <span v-if="result.snapshotRef" class="diag-harness__meta-item">
            {{ t('aiDiag.harness.metaSnapshot') }}:
            <strong class="diag-harness__mono">{{ result.snapshotRef }}</strong>
          </span>
          <span v-if="result.collectedAt" class="diag-harness__meta-item">
            {{ t('aiDiag.harness.metaCollectedAt') }}:
            <strong class="diag-harness__mono">{{ formatTimestamp(result.collectedAt) }}</strong>
          </span>
          <span v-if="result.validUntil" class="diag-harness__meta-item">
            {{ t('aiDiag.harness.metaValidUntil') }}:
            <strong class="diag-harness__mono">{{ formatTimestamp(result.validUntil) }}</strong>
          </span>
          <span v-if="result.schemaVersion" class="diag-harness__meta-item">
            {{ t('aiDiag.harness.metaSchema') }}:
            <strong class="diag-harness__mono">{{ result.schemaVersion }}</strong>
          </span>
        </div>
      </div>

      <div class="diag-harness__primary-grid">
        <section class="diag-harness__section" data-testid="diag-harness-findings">
          <h4 class="diag-harness__section-title">{{ t('aiDiag.harness.findingsTitle') }}</h4>
          <div v-if="result.findings.length === 0" class="diag-harness__empty">
            {{ t('aiDiag.harness.findingsEmpty') }}
          </div>
          <ul v-else class="diag-harness__list">
            <li
              v-for="finding in result.findings"
              :key="finding.id"
              class="diag-harness__list-item"
            >
              <div class="diag-harness__item-head">
                <div class="diag-harness__label-stack">
                  <span class="diag-harness__label">
                    {{ findingLabel(finding.code) || finding.code }}
                  </span>
                  <span v-if="findingLabel(finding.code)" class="diag-harness__code-sub">
                    {{ finding.code }}
                  </span>
                </div>
                <span
                  class="diag-harness__pill"
                  :class="
                    finding.confirmed
                      ? 'diag-harness__pill--success'
                      : 'diag-harness__pill--warning'
                  "
                >
                  {{
                    finding.confirmed
                      ? t('aiDiag.harness.findingConfirmed')
                      : t('aiDiag.harness.findingUnconfirmed')
                  }}
                </span>
              </div>
              <div v-if="finding.evidenceRefs.length" class="diag-harness__refs">
                <span class="diag-harness__refs-label">
                  {{ t('aiDiag.harness.findingEvidenceLabel') }}:
                </span>
                <span
                  v-for="(refItem, idx) in finding.evidenceRefs"
                  :key="`${finding.id}-ev-${idx}`"
                  class="diag-harness__ref-chip"
                  :title="refTooltip(refItem)"
                >
                  {{ formatRefChip(refItem) }}
                </span>
              </div>
            </li>
          </ul>
        </section>

        <section class="diag-harness__section" data-testid="diag-harness-checks">
          <div class="diag-harness__section-header">
            <div class="diag-harness__section-title-group">
              <h4 class="diag-harness__section-title">{{ t('aiDiag.harness.checksTitle') }}</h4>
              <span
                class="diag-harness__badge"
                :class="
                  isAiRanked ? 'diag-harness__badge--ai-verified' : 'diag-harness__badge--template'
                "
                data-testid="diag-harness-ranking-source"
              >
                {{ rankingSourceLabel }}
              </span>
            </div>
            <div v-if="canRequestRanking" class="diag-harness__section-actions">
              <el-button
                v-if="rankingLoading"
                size="small"
                data-testid="diag-harness-rank-cancel-btn"
                @click="cancelRanking"
              >
                {{ t('aiDiag.harness.rankingCancelBtn') }}
              </el-button>
              <el-button
                size="small"
                :loading="rankingLoading"
                :disabled="loading || rankingLoading"
                data-testid="diag-harness-rank-btn"
                @click="requestAiRanking"
              >
                {{ t('aiDiag.harness.rankingBtn') }}
              </el-button>
            </div>
          </div>
          <p
            v-if="rankingLoading"
            class="diag-harness__hint"
            role="status"
            data-testid="diag-harness-ranking-loading"
          >
            {{ t('aiDiag.harness.rankingLoadingHint') }}
          </p>
          <div
            v-if="rankingNoticeText"
            class="diag-harness__notice diag-harness__notice--warning"
            role="status"
            data-testid="diag-harness-ranking-notice"
          >
            {{ rankingNoticeText }}
          </div>
          <div v-if="sortedChecks.length === 0" class="diag-harness__empty">
            {{ t('aiDiag.harness.checksEmpty') }}
          </div>
          <ul v-else class="diag-harness__list">
            <li
              v-for="check in sortedChecks"
              :key="check.id"
              class="diag-harness__list-item"
              :class="{ 'diag-harness__list-item--mandatory': check.mandatory }"
              :data-mandatory="check.mandatory ? 'true' : 'false'"
            >
              <div class="diag-harness__item-head">
                <div class="diag-harness__label-stack">
                  <span class="diag-harness__label">
                    {{ checkLabel(check.code) || check.code }}
                  </span>
                  <span v-if="checkLabel(check.code)" class="diag-harness__code-sub">
                    {{ check.code }}
                  </span>
                </div>
                <div class="diag-harness__item-head-actions">
                  <el-button
                    v-if="isSafeInternalRoute(check.targetRoute)"
                    size="small"
                    link
                    type="primary"
                    :data-testid="`diag-harness-check-link-${check.id}`"
                    @click="navigateToCheckRoute(check.targetRoute)"
                  >
                    {{ t('aiDiag.harness.checkOpenRoute') }}
                  </el-button>
                  <span
                    class="diag-harness__pill"
                    :class="
                      check.mandatory ? 'diag-harness__pill--danger' : 'diag-harness__pill--neutral'
                    "
                  >
                    {{
                      check.mandatory
                        ? t('aiDiag.harness.checkMandatory')
                        : t('aiDiag.harness.checkOptional')
                    }}
                  </span>
                </div>
              </div>
              <div v-if="check.requiredRefs.length" class="diag-harness__refs">
                <span class="diag-harness__refs-label">
                  {{ t('aiDiag.harness.checkRequiredRefsLabel') }}:
                </span>
                <span
                  v-for="(refItem, idx) in check.requiredRefs"
                  :key="`${check.id}-req-${idx}`"
                  class="diag-harness__ref-chip"
                  :title="refTooltip(refItem)"
                >
                  {{ formatRefChip(refItem) }}
                </span>
              </div>
            </li>
          </ul>
        </section>
      </div>

      <section class="diag-harness__section" data-testid="diag-harness-facts">
        <h4 class="diag-harness__section-title">{{ t('aiDiag.harness.factsTitle') }}</h4>
        <div v-if="result.facts.length === 0" class="diag-harness__empty">
          {{ t('aiDiag.harness.factsEmpty') }}
        </div>
        <ul v-else class="diag-harness__fact-grid">
          <li
            v-for="fact in result.facts"
            :key="fact.id"
            class="diag-harness__fact-card"
            :class="`diag-harness__fact-card--${factTone(fact.availability)}`"
            :data-availability="fact.availability"
          >
            <div class="diag-harness__fact-head">
              <div class="diag-harness__label-stack diag-harness__label-stack--compact">
                <span class="diag-harness__label" :title="factLabel(fact.code) || fact.code">
                  {{ factLabel(fact.code) || fact.code }}
                </span>
                <span
                  v-if="factLabel(fact.code)"
                  class="diag-harness__code-sub diag-harness__code-sub--truncate"
                  :title="`${fact.id} · ${fact.code}`"
                >
                  {{ fact.id }} · {{ fact.code }}
                </span>
              </div>
              <span
                class="diag-harness__pill"
                :class="`diag-harness__pill--${factTone(fact.availability)}`"
              >
                {{ availabilityLabel(fact.availability) }}
              </span>
            </div>
            <div
              class="diag-harness__fact-value"
              :class="{ 'diag-harness__fact-value--muted': fact.availability !== 'KNOWN' }"
            >
              {{ formatFactValue(fact) }}
            </div>
            <div v-if="fact.source || fact.observedAt" class="diag-harness__fact-sub">
              <span v-if="fact.source">
                {{ t('aiDiag.harness.factSource', { source: formatSource(fact.source) }) }}
              </span>
              <span v-if="fact.observedAt" class="diag-harness__mono">
                {{ t('aiDiag.harness.factObservedAt', { time: formatTimestamp(fact.observedAt) }) }}
              </span>
            </div>
          </li>
        </ul>
      </section>

      <section
        v-if="result.matchedKnowledgeRefs.length"
        class="diag-harness__section"
        data-testid="diag-harness-knowledge"
      >
        <h4 class="diag-harness__section-title">{{ t('aiDiag.harness.knowledgeTitle') }}</h4>
        <div class="diag-harness__kb-list">
          <div
            v-for="(refItem, idx) in result.matchedKnowledgeRefs"
            :key="`kb-${idx}`"
            class="diag-harness__kb-card"
          >
            <span class="diag-harness__kb-title">
              {{ knowledgeLabel(refItem) || refItem }}
            </span>
            <span v-if="knowledgeLabel(refItem)" class="diag-harness__code-sub">
              {{ refItem }}
            </span>
          </div>
        </div>
      </section>

      <DiagnosisFeedbackBar
        v-if="result.available && result.snapshotRef && feedbackScenario"
        :scenario="feedbackScenario"
        :target-type="effectiveTargetType"
        :snapshot-ref="result.snapshotRef"
        :tenant-id="effectiveTenantId"
        :model-invoked="result.modelInvoked"
        :degraded="result.degraded"
      />

      <p class="diag-harness__readonly-foot">{{ t('aiDiag.harness.readOnlyNotice') }}</p>
    </div>
  </SectionCard>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, ref, watch } from 'vue'
  import { getActivePinia } from 'pinia'
  import { useI18n } from 'vue-i18n'
  import { useRouter } from 'vue-router'
  import SectionCard from '@/components/common/SectionCard.vue'
  import DiagnosisFeedbackBar from './DiagnosisFeedbackBar.vue'
  import { useTenantStore } from '@/stores/tenant'
  import {
    resolveDiagnosisCheckLabel,
    resolveDiagnosisFactLabel,
    resolveDiagnosisFindingLabel,
    resolveDiagnosisKnowledgeLabel,
    resolveDiagnosisSourceLabel,
  } from '@/utils/aiDiagnosisLabels'
  import {
    getConfigReleaseDiagnosisHarness,
    getDailyHandoverDiagnosisHarness,
    getDeadLetterDiagnosisHarness,
    getFileRecordDiagnosisHarness,
    getJobInstanceDiagnosisHarness,
    getWorkflowRunDiagnosisHarness,
    requestConfigReleaseDiagnosisRanking,
    requestDailyHandoverDiagnosisRanking,
    requestDeadLetterDiagnosisRanking,
    requestFileRecordDiagnosisRanking,
    requestJobInstanceDiagnosisRanking,
    requestWorkflowRunDiagnosisRanking,
    type DiagnosisFactAvailability,
    type DiagnosisHarnessCheck,
    type DiagnosisHarnessFact,
    type DiagnosisHarnessResponse,
    type DiagnosisHarnessScenario,
    type DiagnosisHarnessTargetType,
  } from '@/api/aiDiagnosisHarness'

  const props = defineProps<{
    instanceId: number | string
    tenantId?: string
    instanceStatus?: string | null
    scenario?: DiagnosisHarnessScenario
    targetType?: DiagnosisHarnessTargetType
    compareReleaseId?: number | string | null
    bizDate?: string | null
    versionKey?: number | string | null
  }>()

  const { t, locale } = useI18n({ useScope: 'global' })
  const router = useRouter()
  const tenantStore = getActivePinia() ? useTenantStore() : null

  type RequestErrorKind = 'timeout' | 'cancelled' | 'failed'
  type DiagnosisCheckItem = DiagnosisHarnessCheck & { targetRoute?: string | null }

  const RANKING_DEGRADATION_REASON_KEYS = new Map<string, string>([
    ['MODEL_RANKING_DISABLED', 'aiDiag.harness.rankingReasonDisabled'],
    ['RANKING_CONCURRENCY_LIMITED', 'aiDiag.harness.rankingReasonConcurrencyLimited'],
    ['RANKING_CIRCUIT_OPEN', 'aiDiag.harness.rankingReasonCircuitOpen'],
    ['MODEL_RANKING_UNAVAILABLE', 'aiDiag.harness.rankingReasonUnavailable'],
  ])

  const TOP_DEGRADATION_REASON_KEYS = new Map<string, string>([
    ...RANKING_DEGRADATION_REASON_KEYS.entries(),
    ['DIAGNOSIS_TIMEOUT', 'aiDiag.harness.degradedReasonTimeout'],
    ['PARTIAL_FACT_COLLECTION', 'aiDiag.harness.degradedReasonPartial'],
    ['SNAPSHOT_PARTIAL', 'aiDiag.harness.degradedReasonPartial'],
  ])

  /**
   * 本控制台已登记的只读运维/作业路由前缀白名单（与 src/router/index.ts 精确对齐）。
   * 仅允许导航至站内只读查看/排查视图，禁止跳往外部地址、协议相对地址或写操作向导。
   */
  const SAFE_INTERNAL_ROUTE_PREFIXES: readonly string[] = [
    '/ops/summary',
    '/ops/diagnostic',
    '/ops/custom-task-types',
    '/ops/worker-fingerprints',
    '/ops/capacity-profile',
    '/ops/asset-freshness',
    '/ops/shard-catalog',
    '/ops/tenant-placements',
    '/monitor/job-instances',
    '/monitor/job-steps',
    '/monitor/workflow-runs',
    '/monitor/instances',
    '/runs',
    '/observability/alerts',
    '/observability/trace',
    '/observability/lineage',
    '/observability/audit',
    '/observability/audits',
    '/observability/operation-audits',
    '/observability/usage',
    '/observability/outbox',
    '/observability/queries',
    '/observability/job-monitoring-policies',
    '/alerts',
    '/logs',
    '/jobs/definitions',
    '/workflow/definitions',
    '/workflow/viewer',
    '/files',
    '/workers',
    '/scheduler/snapshot',
    '/scheduler/batch-days',
    '/reports',
    '/system/status',
    '/m/ops/summary',
    '/m/alerts',
    '/m/jobs',
    '/m/workflow-runs',
    '/m/workflow',
    '/m/files',
    '/m/workers',
    '/m/outbox',
    '/m/logs',
    '/m/system/status',
  ]

  const DISALLOWED_INTERNAL_ROUTES = new Set<string>(['/jobs/definitions/new'])

  function hasWhitespaceOrControl(value: string): boolean {
    if (/\s/.test(value)) return true
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i)
      if (code <= 0x1f || code === 0x7f) return true
    }
    return false
  }

  function hasUnsafePathSegment(pathname: string): boolean {
    if (pathname.includes('..') || /%2e/i.test(pathname) || pathname.includes('\\')) {
      return true
    }
    const segments = pathname.split('/')
    return segments.some((seg) => seg === '.' || seg === '..')
  }

  function matchesAllowedRoutePrefix(pathname: string): boolean {
    if (DISALLOWED_INTERNAL_ROUTES.has(pathname)) return false
    return SAFE_INTERNAL_ROUTE_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
  }

  function isSafeInternalRoute(route: unknown): route is string {
    if (typeof route !== 'string' || route.length === 0) return false
    if (hasWhitespaceOrControl(route)) return false
    if (!route.startsWith('/') || route.startsWith('//')) return false
    const pathname = route.split(/[?#]/, 1)[0] ?? ''
    if (!pathname || hasUnsafePathSegment(pathname)) return false
    return matchesAllowedRoutePrefix(pathname)
  }

  function navigateToCheckRoute(route?: string | null) {
    if (!isSafeInternalRoute(route) || !router) return
    void router.push(route)
  }

  function createUnavailableResult(): DiagnosisHarnessResponse {
    return {
      available: false,
      schemaVersion: null,
      scenario: null,
      snapshotRef: null,
      collectedAt: null,
      validUntil: null,
      facts: [],
      findings: [],
      orderedChecks: [],
      matchedKnowledgeRefs: [],
      degraded: false,
      degradationReason: null,
      modelInvoked: false,
    }
  }

  const loading = ref(false)
  const result = ref<DiagnosisHarnessResponse | null>(null)
  const errorKind = ref<RequestErrorKind | null>(null)
  const rankingLoading = ref(false)
  const rankingErrorKind = ref<RequestErrorKind | null>(null)
  const rankingDegradedReason = ref<string | null>(null)

  const normalizedInstanceId = computed(() => {
    const raw = String(props.instanceId ?? '').trim()
    if (!raw || raw === '0' || raw === 'NaN') return ''
    return raw
  })

  const effectiveTenantId = computed(() => {
    if (props.tenantId !== undefined) return props.tenantId.trim()
    return tenantStore?.tenantId.trim() ?? ''
  })

  const canLoad = computed(() => Boolean(normalizedInstanceId.value && effectiveTenantId.value))

  const normalizedInstanceStatus = computed(() => (props.instanceStatus ?? '').trim().toUpperCase())

  const effectiveTargetType = computed<DiagnosisHarnessTargetType>(
    () => props.targetType ?? 'JOB_INSTANCE',
  )

  const resolvedScenario = computed<DiagnosisHarnessScenario | undefined>(() => {
    if (effectiveTargetType.value === 'WORKFLOW_RUN') return 'WORKFLOW_RUN'
    if (effectiveTargetType.value === 'DEAD_LETTER') return 'DEAD_LETTER'
    if (effectiveTargetType.value === 'FILE_RECORD') return 'FILE_PIPELINE'
    if (effectiveTargetType.value === 'CONFIG_RELEASE') return 'CONFIG_RELEASE_DIFF'
    if (effectiveTargetType.value === 'DAILY_REPORT') return 'DAILY_HANDOVER'
    if (props.scenario) return props.scenario
    const status = normalizedInstanceStatus.value
    if (['FAILED', 'PARTIAL_FAILED', 'FAILED_DRY_RUN', 'ERROR'].includes(status))
      return 'JOB_FAILED'
    if (['RUNNING', 'WAITING', 'QUEUED', 'PENDING', 'CLAIMED', 'DISPATCHED'].includes(status)) {
      return 'JOB_STUCK'
    }
    return undefined
  })

  const feedbackScenario = computed<DiagnosisHarnessScenario | null>(() => {
    const raw = result.value?.scenario ?? resolvedScenario.value
    if (
      raw === 'JOB_FAILED' ||
      raw === 'JOB_STUCK' ||
      raw === 'WORKFLOW_RUN' ||
      raw === 'DEAD_LETTER' ||
      raw === 'FILE_PIPELINE' ||
      raw === 'CONFIG_RELEASE_DIFF' ||
      raw === 'DAILY_HANDOVER'
    ) {
      return raw
    }
    return null
  })

  const scenarioLabel = computed(() => {
    if (result.value && !result.value.available) return ''
    const raw = result.value?.scenario ?? resolvedScenario.value
    if (raw === 'JOB_FAILED') return t('aiDiag.harness.scenarioJobFailed')
    if (raw === 'JOB_STUCK') return t('aiDiag.harness.scenarioJobStuck')
    if (raw === 'WORKFLOW_RUN') return t('aiDiag.harness.scenarioWorkflowRun')
    if (raw === 'DEAD_LETTER') return t('aiDiag.harness.scenarioDeadLetter')
    if (raw === 'FILE_PIPELINE') return t('aiDiag.harness.scenarioFilePipeline')
    if (raw === 'CONFIG_RELEASE_DIFF') return t('aiDiag.harness.scenarioConfigReleaseDiff')
    if (raw === 'DAILY_HANDOVER') return t('aiDiag.harness.scenarioDailyHandover')
    return ''
  })

  const hasMetadata = computed(() =>
    Boolean(
      result.value?.snapshotRef ||
      result.value?.collectedAt ||
      result.value?.validUntil ||
      result.value?.schemaVersion,
    ),
  )

  const sortedChecks = computed<DiagnosisCheckItem[]>(() => {
    if (!result.value?.available) return []
    const list = (result.value.orderedChecks ?? []) as DiagnosisCheckItem[]
    const mandatory = list.filter((item) => item.mandatory)
    const optional = list.filter((item) => !item.mandatory)
    return [...mandatory, ...optional]
  })

  const isAiRanked = computed(() =>
    Boolean(result.value?.available && result.value.modelInvoked && !result.value.degraded),
  )

  const canRequestRanking = computed(() =>
    Boolean(result.value?.available && result.value.orderedChecks.length > 1),
  )

  const rankingSourceLabel = computed(() =>
    isAiRanked.value
      ? t('aiDiag.harness.rankingSourceAiVerified')
      : t('aiDiag.harness.rankingSourceTemplate'),
  )

  function resolveTopDegradationText(reason: string | null | undefined): string {
    const normalized = (reason ?? '').trim()
    const mappedKey = normalized ? TOP_DEGRADATION_REASON_KEYS.get(normalized) : undefined
    if (mappedKey) return t(mappedKey)
    return t('aiDiag.harness.degradedNoticeDefault')
  }

  function resolveRankingDegradationText(reason: string): string {
    const normalized = reason.trim()
    const mappedKey = normalized ? RANKING_DEGRADATION_REASON_KEYS.get(normalized) : undefined
    if (mappedKey) return t(mappedKey)
    return t('aiDiag.harness.rankingDegradedDefault')
  }

  const topDegradedNoticeText = computed(() =>
    resolveTopDegradationText(result.value?.degradationReason),
  )

  const rankingNoticeText = computed(() => {
    if (rankingErrorKind.value === 'cancelled') return t('aiDiag.harness.rankingErrorCancelled')
    if (rankingErrorKind.value === 'timeout') return t('aiDiag.harness.rankingErrorTimeout')
    if (rankingErrorKind.value === 'failed') return t('aiDiag.harness.rankingErrorFailed')
    if (rankingDegradedReason.value !== null) {
      return resolveRankingDegradationText(rankingDegradedReason.value)
    }
    return ''
  })

  const showTopDegradedNotice = computed(() =>
    Boolean(
      result.value?.available && result.value.degraded && rankingDegradedReason.value === null,
    ),
  )

  const hasDegradedState = computed(() => {
    if (result.value && !result.value.available) return false
    return Boolean(result.value?.degraded || errorKind.value || rankingNoticeText.value)
  })

  const errorNoticeText = computed(() => {
    if (errorKind.value === 'timeout') return t('aiDiag.harness.errorTimeout')
    if (errorKind.value === 'cancelled') return t('aiDiag.harness.errorCancelled')
    return t('aiDiag.harness.errorFailed')
  })

  let requestSeq = 0
  let rankingSeq = 0
  let contextVersion = 0
  let activeController: AbortController | null = null
  let rankingController: AbortController | null = null

  function abortInFlight() {
    if (activeController) {
      activeController.abort()
      activeController = null
    }
  }

  function abortRankingInFlight() {
    if (rankingController) {
      rankingController.abort()
      rankingController = null
    }
  }

  function resetRankingState() {
    rankingSeq += 1
    abortRankingInFlight()
    rankingLoading.value = false
    rankingErrorKind.value = null
    rankingDegradedReason.value = null
  }

  function isAbortError(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false
    const rec = err as { name?: unknown; code?: unknown }
    return (
      rec.name === 'CanceledError' ||
      rec.name === 'AbortError' ||
      rec.code === 'ERR_CANCELED' ||
      rec.code === 'ABORT_ERR'
    )
  }

  function isTimeoutError(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false
    const rec = err as { code?: unknown; message?: unknown }
    if (rec.code === 'ECONNABORTED' || rec.code === 'ETIMEDOUT') return true
    return typeof rec.message === 'string' && rec.message.toLowerCase().includes('timeout')
  }

  function classifyRequestError(err: unknown): RequestErrorKind {
    if (isAbortError(err)) return 'cancelled'
    if (isTimeoutError(err)) return 'timeout'
    return 'failed'
  }

  function cancelDiagnosis() {
    requestSeq += 1
    abortInFlight()
    loading.value = false
    errorKind.value = 'cancelled'
  }

  function cancelRanking() {
    rankingSeq += 1
    abortRankingInFlight()
    rankingLoading.value = false
    rankingErrorKind.value = 'cancelled'
  }

  function applyRankingResponse(response: DiagnosisHarnessResponse) {
    if (!response.available) {
      resetRankingState()
      result.value = createUnavailableResult()
      return
    }
    if (response.degraded) {
      rankingDegradedReason.value = response.degradationReason ?? ''
    }
    const hasContent = response.facts.length > 0 || response.orderedChecks.length > 0
    if (hasContent) {
      result.value = response
      return
    }
    if (result.value) {
      result.value = {
        ...result.value,
        degraded: response.degraded,
        degradationReason: response.degradationReason,
        modelInvoked: response.modelInvoked,
      }
    }
  }

  function fetchDiagnosisByTarget(
    targetId: string,
    tenantId: string,
    signal: AbortSignal,
  ): Promise<DiagnosisHarnessResponse> {
    if (effectiveTargetType.value === 'WORKFLOW_RUN') {
      return getWorkflowRunDiagnosisHarness(targetId, { tenantId }, signal)
    }
    if (effectiveTargetType.value === 'DEAD_LETTER') {
      return getDeadLetterDiagnosisHarness(targetId, { tenantId }, signal)
    }
    if (effectiveTargetType.value === 'FILE_RECORD') {
      return getFileRecordDiagnosisHarness(targetId, { tenantId }, signal)
    }
    if (effectiveTargetType.value === 'CONFIG_RELEASE') {
      return getConfigReleaseDiagnosisHarness(
        targetId,
        { tenantId, compareReleaseId: props.compareReleaseId },
        signal,
      )
    }
    if (effectiveTargetType.value === 'DAILY_REPORT') {
      return getDailyHandoverDiagnosisHarness(
        { tenantId, bizDate: props.bizDate || targetId },
        signal,
      )
    }
    return getJobInstanceDiagnosisHarness(targetId, { scenario: resolvedScenario.value }, signal)
  }

  function rankDiagnosisByTarget(
    targetId: string,
    tenantId: string,
    signal: AbortSignal,
  ): Promise<DiagnosisHarnessResponse> {
    if (effectiveTargetType.value === 'WORKFLOW_RUN') {
      return requestWorkflowRunDiagnosisRanking(targetId, { tenantId }, signal)
    }
    if (effectiveTargetType.value === 'DEAD_LETTER') {
      return requestDeadLetterDiagnosisRanking(targetId, { tenantId }, signal)
    }
    if (effectiveTargetType.value === 'FILE_RECORD') {
      return requestFileRecordDiagnosisRanking(targetId, { tenantId }, signal)
    }
    if (effectiveTargetType.value === 'CONFIG_RELEASE') {
      return requestConfigReleaseDiagnosisRanking(
        targetId,
        { tenantId, compareReleaseId: props.compareReleaseId },
        signal,
      )
    }
    if (effectiveTargetType.value === 'DAILY_REPORT') {
      return requestDailyHandoverDiagnosisRanking(
        { tenantId, bizDate: props.bizDate || targetId },
        signal,
      )
    }
    return requestJobInstanceDiagnosisRanking(
      targetId,
      { scenario: resolvedScenario.value },
      signal,
    )
  }

  async function loadDiagnosis() {
    if (!canLoad.value) return
    abortInFlight()
    resetRankingState()
    const seq = ++requestSeq
    const capturedContextVersion = contextVersion
    const capturedTenantId = effectiveTenantId.value
    const capturedInstanceId = normalizedInstanceId.value
    const controller = new AbortController()
    activeController = controller

    const isCurrent = () =>
      seq === requestSeq &&
      capturedContextVersion === contextVersion &&
      capturedTenantId === effectiveTenantId.value &&
      capturedInstanceId === normalizedInstanceId.value

    loading.value = true
    errorKind.value = null
    try {
      const response = await fetchDiagnosisByTarget(
        capturedInstanceId,
        capturedTenantId,
        controller.signal,
      )
      if (!isCurrent()) return
      if (!response.available) {
        resetRankingState()
        result.value = createUnavailableResult()
        return
      }
      result.value = response
    } catch (err) {
      if (!isCurrent()) return
      errorKind.value = classifyRequestError(err)
    } finally {
      if (activeController === controller) {
        activeController = null
      }
      if (isCurrent()) {
        loading.value = false
      }
    }
  }

  async function requestAiRanking() {
    if (!canLoad.value || !canRequestRanking.value || loading.value) return
    abortRankingInFlight()
    const seq = ++rankingSeq
    const capturedContextVersion = contextVersion
    const capturedTenantId = effectiveTenantId.value
    const capturedInstanceId = normalizedInstanceId.value
    const controller = new AbortController()
    rankingController = controller

    const isCurrentRanking = () =>
      seq === rankingSeq &&
      capturedContextVersion === contextVersion &&
      capturedTenantId === effectiveTenantId.value &&
      capturedInstanceId === normalizedInstanceId.value

    rankingLoading.value = true
    rankingErrorKind.value = null
    rankingDegradedReason.value = null
    try {
      const response = await rankDiagnosisByTarget(
        capturedInstanceId,
        capturedTenantId,
        controller.signal,
      )
      if (!isCurrentRanking()) return
      applyRankingResponse(response)
    } catch (err) {
      if (!isCurrentRanking()) return
      rankingErrorKind.value = classifyRequestError(err)
    } finally {
      if (rankingController === controller) {
        rankingController = null
      }
      if (isCurrentRanking()) {
        rankingLoading.value = false
      }
    }
  }

  watch(
    [
      normalizedInstanceId,
      effectiveTenantId,
      normalizedInstanceStatus,
      resolvedScenario,
      () => props.compareReleaseId,
      () => props.bizDate,
      () => props.versionKey,
    ],
    () => {
      contextVersion += 1
      requestSeq += 1
      abortInFlight()
      resetRankingState()
      result.value = null
      errorKind.value = null
      loading.value = false
      if (canLoad.value) {
        void loadDiagnosis()
      }
    },
    { immediate: true, flush: 'sync' },
  )

  onBeforeUnmount(() => {
    contextVersion += 1
    requestSeq += 1
    rankingSeq += 1
    abortInFlight()
    abortRankingInFlight()
  })

  const summaryStats = computed(() => {
    const facts = result.value?.available ? (result.value.facts ?? []) : []
    const confirmedFacts = facts.filter((item) => item.availability === 'KNOWN').length
    const unavailableFacts = facts.length - confirmedFacts
    const mandatoryChecks = sortedChecks.value.filter((item) => item.mandatory).length
    return {
      confirmedFacts,
      unavailableFacts,
      mandatoryChecks,
    }
  })

  const factById = computed(() => {
    const map = new Map<string, DiagnosisHarnessFact>()
    for (const fact of result.value?.facts ?? []) {
      map.set(fact.id, fact)
    }
    return map
  })

  const findingCodeById = computed(() => {
    const map = new Map<string, string>()
    for (const finding of result.value?.findings ?? []) {
      map.set(finding.id, finding.code)
    }
    return map
  })

  function factLabel(code: string): string {
    return resolveDiagnosisFactLabel(code, String(locale.value))
  }

  function findingLabel(code: string): string {
    return resolveDiagnosisFindingLabel(code, String(locale.value))
  }

  function checkLabel(code: string): string {
    return resolveDiagnosisCheckLabel(code, String(locale.value))
  }

  function knowledgeLabel(ref: string): string {
    return resolveDiagnosisKnowledgeLabel(ref, String(locale.value))
  }

  function formatSource(source: string): string {
    return resolveDiagnosisSourceLabel(source, String(locale.value))
  }

  function formatRefChip(refId: string): string {
    const fact = factById.value.get(refId)
    if (fact) {
      const label = factLabel(fact.code) || fact.code
      if (fact.availability === 'KNOWN' && fact.value !== null && fact.value !== '') {
        return `${refId} · ${label}: ${fact.value}`
      }
      return `${refId} · ${label}`
    }
    const findingCode = findingCodeById.value.get(refId)
    if (findingCode) {
      const label = findingLabel(findingCode) || findingCode
      return `${refId} · ${label}`
    }
    return refId
  }

  function refTooltip(refId: string): string {
    const fact = factById.value.get(refId)
    if (fact) {
      return `${fact.id} (${fact.code}) = ${formatFactValue(fact)}`
    }
    const findingCode = findingCodeById.value.get(refId)
    if (findingCode) {
      return `${refId} (${findingCode})`
    }
    return refId
  }

  function factTone(
    availability: DiagnosisFactAvailability,
  ): 'success' | 'muted' | 'warning' | 'danger' {
    if (availability === 'KNOWN') return 'success'
    if (availability === 'NOT_COLLECTED' || availability === 'UNAUTHORIZED') return 'muted'
    if (availability === 'EXPIRED' || availability === 'STALE' || availability === 'CONFLICT') {
      return 'danger'
    }
    return 'warning'
  }

  function availabilityLabel(availability: DiagnosisFactAvailability): string {
    if (availability === 'KNOWN') return t('aiDiag.harness.availabilityKnown')
    if (availability === 'NOT_COLLECTED') return t('aiDiag.harness.availabilityNotCollected')
    if (availability === 'UNAUTHORIZED') return t('aiDiag.harness.availabilityUnauthorized')
    if (availability === 'TIMED_OUT') return t('aiDiag.harness.availabilityTimedOut')
    if (availability === 'CONFLICT') return t('aiDiag.harness.availabilityConflict')
    if (availability === 'MISSING') return t('aiDiag.harness.availabilityMissing')
    if (availability === 'UNKNOWN') return t('aiDiag.harness.availabilityUnknown')
    return t('aiDiag.harness.availabilityExpired')
  }

  function formatFactValue(fact: DiagnosisHarnessFact): string {
    if (fact.availability === 'NOT_COLLECTED') return t('aiDiag.harness.factValueNotCollected')
    if (fact.availability === 'UNAUTHORIZED') return t('aiDiag.harness.factValueUnauthorized')
    if (fact.availability === 'TIMED_OUT') return t('aiDiag.harness.factValueTimedOut')
    if (fact.availability === 'CONFLICT') return t('aiDiag.harness.factValueConflict')
    if (fact.availability === 'MISSING') return t('aiDiag.harness.factValueMissing')
    if (fact.availability === 'UNKNOWN') return t('aiDiag.harness.factValueUnknown')
    if (fact.availability === 'EXPIRED' || fact.availability === 'STALE') {
      return t('aiDiag.harness.factValueExpired')
    }
    if (fact.value === null || fact.value === '') return '—'
    return fact.value
  }

  function formatTimestamp(iso: string): string {
    const normalized = iso.replace('T', ' ').replace(/\.\d+/, '').replace(/Z$/, '')
    return normalized.length >= 19 ? normalized.slice(0, 19) : normalized
  }

  defineExpose({
    isSafeInternalRoute,
    navigateToCheckRoute,
  })
</script>

<style scoped src="./jobInstanceDiagnosisPanel.css"></style>
