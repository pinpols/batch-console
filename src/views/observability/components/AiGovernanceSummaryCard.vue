<template>
  <div class="ai-gov-strip" data-testid="ai-governance-summary-card">
    <div v-if="loadError" class="ai-gov-strip__notice" role="status" data-testid="ai-gov-error">
      {{ t('aiDiag.governance.loadFailed') }}
    </div>

    <div v-else-if="summary" class="ai-gov-strip__grid" v-loading="loading">
      <!-- 卡片 1：月度估算费用（内嵌紧凑月份切换 + 口径说明，不再另起通栏标题行） -->
      <div
        class="ai-gov-kpi"
        :class="summary.cost.estimatedCostUsd > 0 ? 'ai-gov-kpi--warning' : 'ai-gov-kpi--muted'"
      >
        <div class="ai-gov-kpi__head">
          <span class="ai-gov-kpi__label-wrap">
            <span class="ai-gov-kpi__label">{{ t('aiDiag.governance.metricEstimatedCost') }}</span>
            <el-tooltip
              :content="t('aiDiag.governance.costDisclaimer')"
              placement="bottom-start"
              :show-after="150"
              :trigger-keys="[]"
            >
              <button
                type="button"
                class="ai-gov-kpi__info"
                :aria-label="t('aiDiag.governance.costDisclaimer')"
              >
                <Info :size="13" aria-hidden="true" />
                <span class="sr-only">{{ t('aiDiag.governance.costDisclaimer') }}</span>
              </button>
            </el-tooltip>
          </span>
          <el-date-picker
            v-model="selectedMonth"
            type="month"
            size="small"
            value-format="YYYY-MM"
            :clearable="false"
            :placeholder="t('aiDiag.governance.monthPlaceholder')"
            class="ai-gov-kpi__month"
            @change="loadSummary"
          />
        </div>
        <strong class="ai-gov-kpi__value">
          {{ formatAiUsd(summary.cost.estimatedCostUsd) }}
        </strong>
        <span class="ai-gov-kpi__sub">
          {{ t('aiDiag.governance.metricBudget') }}:
          {{ formatAiUsd(summary.cost.monthlyBudgetUsd) }} ·
          {{ t('aiDiag.governance.metricReserved') }}:
          {{ formatAiUsd(summary.cost.reservedCostUsd) }}
        </span>
      </div>

      <!-- 卡片 2：累计请求 / Token -->
      <div
        class="ai-gov-kpi"
        :class="summary.cost.requestCount > 0 ? 'ai-gov-kpi--info' : 'ai-gov-kpi--muted'"
      >
        <div class="ai-gov-kpi__head">
          <span class="ai-gov-kpi__label">{{ t('aiDiag.governance.metricRequests') }}</span>
        </div>
        <strong class="ai-gov-kpi__value">{{ summary.cost.requestCount.toLocaleString() }}</strong>
        <span class="ai-gov-kpi__sub">
          {{
            t('aiDiag.governance.metricTokens', {
              prompt: summary.cost.promptTokens.toLocaleString(),
              completion: summary.cost.completionTokens.toLocaleString(),
            })
          }}
        </span>
      </div>

      <!-- 卡片 3：诊断反馈有效率（场景分布直接并入副文与悬浮提示，去掉中部孤立长条） -->
      <div class="ai-gov-kpi" :class="feedbackCardTone">
        <div class="ai-gov-kpi__head">
          <span class="ai-gov-kpi__label">{{ t('aiDiag.governance.metricFeedbackQuality') }}</span>
          <el-tooltip
            v-if="summary.feedback.byScenario.length"
            :content="scenarioTooltipText"
            placement="bottom-end"
            :show-after="150"
            :trigger-keys="[]"
          >
            <span class="ai-gov-kpi__badge">
              {{ primaryScenarioSummary }}
            </span>
          </el-tooltip>
        </div>
        <strong class="ai-gov-kpi__value" :class="helpfulRateTone">
          {{ formattedHelpfulRate }}
        </strong>
        <span class="ai-gov-kpi__sub">
          <template v-if="summary.feedback.totalFeedback > 0">
            {{
              t('aiDiag.governance.metricFeedbackTotal', {
                total: summary.feedback.totalFeedback,
                helpful: summary.feedback.helpfulCount,
                degraded: summary.feedback.degradedCount,
              })
            }}
          </template>
          <template v-else>{{ t('aiDiag.governance.metricFeedbackEmpty') }}</template>
        </span>
      </div>

      <!-- 卡片 4：AI 审计决策分布 -->
      <div
        class="ai-gov-kpi"
        :class="summary.audit.totalEvents > 0 ? 'ai-gov-kpi--info' : 'ai-gov-kpi--muted'"
      >
        <div class="ai-gov-kpi__head">
          <span class="ai-gov-kpi__label">{{ t('aiDiag.governance.metricAuditDecisions') }}</span>
        </div>
        <strong class="ai-gov-kpi__value">{{ summary.audit.totalEvents.toLocaleString() }}</strong>
        <span class="ai-gov-kpi__sub ai-gov-kpi__audit-breakdown">
          <span class="ai-gov-kpi__stat is-success">
            {{ t('aiDiag.governance.auditApproved', { count: summary.audit.approvedCount }) }}
          </span>
          <span class="ai-gov-kpi__dot" aria-hidden="true">·</span>
          <span class="ai-gov-kpi__stat is-warning">
            {{ t('aiDiag.governance.auditRejected', { count: summary.audit.rejectedCount }) }}
          </span>
          <span class="ai-gov-kpi__dot" aria-hidden="true">·</span>
          <span class="ai-gov-kpi__stat is-danger">
            {{ t('aiDiag.governance.auditFailed', { count: summary.audit.failedCount }) }}
          </span>
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Info } from '@lucide/vue'
  import {
    getDiagnosisGovernanceSummary,
    type DiagnosisGovernanceSummaryResponse,
  } from '@/api/aiDiagnosisHarness'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantStore } from '@/stores/tenant'
  import { formatAiUsd } from '@/utils/formatAiUsd'

  const { t } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()

  function currentUtcMonth(): string {
    const now = new Date()
    const y = now.getUTCFullYear()
    const m = String(now.getUTCMonth() + 1).padStart(2, '0')
    return `${y}-${m}`
  }

  const selectedMonth = ref(currentUtcMonth())
  const loading = ref(false)
  const loadError = ref(false)
  const summary = ref<DiagnosisGovernanceSummaryResponse | null>(null)
  let seq = 0
  let controller: AbortController | null = null

  const formattedHelpfulRate = computed(() => {
    const rate = summary.value?.feedback.helpfulRate
    if (rate == null) return '—'
    return `${Math.round(rate * 100)}%`
  })

  const helpfulRateTone = computed(() => {
    const rate = summary.value?.feedback.helpfulRate
    if (rate == null) return ''
    if (rate >= 0.8) return 'is-success'
    if (rate >= 0.5) return 'is-warning'
    return 'is-danger'
  })

  const feedbackCardTone = computed(() => {
    const rate = summary.value?.feedback.helpfulRate
    if (rate == null) return 'ai-gov-kpi--muted'
    if (rate >= 0.8) return 'ai-gov-kpi--success'
    if (rate >= 0.5) return 'ai-gov-kpi--warning'
    return 'ai-gov-kpi--danger'
  })

  function scenarioDisplayName(code: string): string {
    const map: Record<string, string> = {
      JOB_FAILED: t('aiDiag.harness.scenarioJobFailed'),
      JOB_STUCK: t('aiDiag.harness.scenarioJobStuck'),
      WORKFLOW_RUN: t('aiDiag.harness.scenarioWorkflowRun'),
      DEAD_LETTER: t('aiDiag.harness.scenarioDeadLetter'),
      FILE_PIPELINE: t('aiDiag.harness.scenarioFilePipeline'),
      CONFIG_RELEASE_DIFF: t('aiDiag.harness.scenarioConfigReleaseDiff'),
      DAILY_HANDOVER: t('aiDiag.harness.scenarioDailyHandover'),
    }
    return map[code] || code
  }

  const primaryScenarioSummary = computed(() => {
    const list = summary.value?.feedback.byScenario ?? []
    if (!list.length) return ''
    const first = list[0]
    const head = `${scenarioDisplayName(first.scenario)} ${first.helpfulCount}/${first.totalFeedback}`
    return list.length > 1 ? `${head} +${list.length - 1}` : head
  })

  const scenarioTooltipText = computed(() => {
    const list = summary.value?.feedback.byScenario ?? []
    if (!list.length) return ''
    const details = list
      .map(
        (item) =>
          `${scenarioDisplayName(item.scenario)} ${item.helpfulCount}/${item.totalFeedback}`,
      )
      .join(' · ')
    return `${t('aiDiag.governance.scenarioBreakdownTitle')}：${details}`
  })

  async function loadSummary() {
    const tenantId = tenant.tenantId
    const revision = tenant.revision
    if (!tenantId) {
      summary.value = null
      return
    }
    if (controller) controller.abort()
    controller = new AbortController()
    const currentSeq = ++seq
    loading.value = true
    loadError.value = false
    try {
      const res = await getDiagnosisGovernanceSummary(
        { tenantId, month: selectedMonth.value },
        controller.signal,
      )
      if (currentSeq !== seq || tenant.tenantId !== tenantId || tenant.revision !== revision) return
      summary.value = res
    } catch {
      if (currentSeq !== seq || tenant.tenantId !== tenantId || tenant.revision !== revision) return
      loadError.value = true
    } finally {
      if (currentSeq === seq) {
        loading.value = false
      }
    }
  }

  useTenantReload(() => {
    summary.value = null
    loadError.value = false
    void loadSummary()
  })

  onBeforeUnmount(() => {
    if (controller) controller.abort()
  })

  defineExpose({ reload: loadSummary })
</script>

<style scoped>
  .ai-gov-strip {
    margin-bottom: 0;
  }

  .ai-gov-strip__grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: clamp(8px, 0.8vw, 12px);
  }

  /* 对齐全站 MetricCard 视觉语言：统一边框、圆角、左侧 3px 语义色条、零值降噪，随视口高度流体缩放 */
  .ai-gov-kpi {
    position: relative;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: clamp(2px, 0.3dvh, 4px);
    min-height: 0;
    padding: clamp(7px, 0.8dvh, 10px) clamp(10px, 1vw, 14px);
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border);
    background: var(--color-bg-card);
    box-shadow: var(--shadow-card);
    --kpi-tone: transparent;
  }

  .ai-gov-kpi::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: 3px;
    background: var(--kpi-tone);
  }

  .ai-gov-kpi--muted {
    background: color-mix(in srgb, var(--color-bg-card) 86%, var(--color-bg-subtle));
    border-color: var(--color-border-light);
    box-shadow: none;
  }

  .ai-gov-kpi--muted .ai-gov-kpi__value {
    color: var(--color-text-tertiary);
    font-weight: 500;
  }

  .ai-gov-kpi--info {
    --kpi-tone: var(--color-primary);
  }

  .ai-gov-kpi--success {
    --kpi-tone: var(--color-success);
  }

  .ai-gov-kpi--warning {
    --kpi-tone: var(--color-warning);
  }

  .ai-gov-kpi--danger {
    --kpi-tone: var(--color-danger);
  }

  .ai-gov-kpi__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    min-height: 22px;
  }

  .ai-gov-kpi__label-wrap {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }

  .ai-gov-kpi__label {
    font-size: var(--metric-card-label-size, 12.5px);
    font-weight: 400;
    color: var(--color-text-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .ai-gov-kpi__info {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
    flex-shrink: 0;
    transition:
      color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-gov-kpi__info:hover {
    color: var(--color-primary-text);
    background: var(--color-primary-soft);
  }

  .ai-gov-kpi__info:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  .ai-gov-kpi__month,
  .ai-gov-kpi__head :deep(.el-date-editor.ai-gov-kpi__month) {
    --el-date-editor-width: 102px;
    width: 102px;
    height: 22px;
    flex-shrink: 0;
  }

  .ai-gov-kpi__head :deep(.ai-gov-kpi__month .el-input__wrapper) {
    padding: 0 6px;
    min-height: 22px;
    box-shadow: 0 0 0 1px var(--color-border-light) inset;
    background: var(--surface-recessed);
  }

  .ai-gov-kpi__head :deep(.ai-gov-kpi__month .el-input__inner) {
    font-size: 11.5px;
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
  }

  .ai-gov-kpi__badge {
    display: inline-flex;
    align-items: center;
    max-width: 150px;
    padding: 1px 7px;
    border-radius: 999px;
    border: 1px solid var(--color-border-light);
    background: var(--surface-recessed);
    color: var(--color-text-secondary);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    cursor: default;
  }

  .ai-gov-kpi__value {
    font-family: var(--font-mono);
    font-size: var(--metric-card-value-size, 20px);
    font-weight: 600;
    line-height: 1.2;
    letter-spacing: -0.02em;
    color: var(--color-text-primary);
    font-variant-numeric: tabular-nums;
  }

  .ai-gov-kpi__value.is-success {
    color: var(--color-success-text);
  }

  .ai-gov-kpi__value.is-warning {
    color: var(--color-warning-text);
  }

  .ai-gov-kpi__value.is-danger {
    color: var(--color-danger-text);
  }

  .ai-gov-kpi__sub {
    font-size: 11.5px;
    color: var(--color-text-tertiary);
    line-height: 1.35;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .ai-gov-kpi__audit-breakdown {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
    white-space: normal;
  }

  .ai-gov-kpi__stat.is-success {
    color: var(--color-success-text);
  }

  .ai-gov-kpi__stat.is-warning {
    color: var(--color-warning-text);
  }

  .ai-gov-kpi__stat.is-danger {
    color: var(--color-danger-text);
  }

  .ai-gov-kpi__dot {
    color: var(--color-text-tertiary);
  }

  .ai-gov-strip__notice {
    padding: 8px 12px;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--surface-recessed);
    color: var(--color-text-secondary);
    font-size: 12px;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  @media (max-width: 1100px) {
    .ai-gov-strip__grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 640px) {
    .ai-gov-strip__grid {
      grid-template-columns: 1fr;
    }
  }
</style>
