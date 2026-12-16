<template>
  <SectionCard class="ai-gov-card" data-testid="ai-governance-summary-card">
    <template #header>
      <div class="ai-gov-card__header">
        <div class="ai-gov-card__title-wrap">
          <span class="ai-gov-card__title">{{ t('aiDiag.governance.title') }}</span>
        </div>
        <div class="ai-gov-card__controls">
          <el-date-picker
            v-model="selectedMonth"
            type="month"
            size="small"
            value-format="YYYY-MM"
            :clearable="false"
            :placeholder="t('aiDiag.governance.monthPlaceholder')"
            class="ai-gov-card__month"
            @change="loadSummary"
          />
          <el-button size="small" :loading="loading" @click="loadSummary">
            {{ t('common.refresh') }}
          </el-button>
        </div>
      </div>
    </template>

    <div v-if="loadError" class="ai-gov-card__notice" role="status" data-testid="ai-gov-error">
      {{ t('aiDiag.governance.loadFailed') }}
    </div>

    <div v-else-if="summary" class="ai-gov-card__body" v-loading="loading">
      <div class="ai-gov-card__grid">
        <div class="ai-gov-card__kpi">
          <span class="ai-gov-card__kpi-label">{{
            t('aiDiag.governance.metricEstimatedCost')
          }}</span>
          <strong class="ai-gov-card__kpi-value">
            {{ formatAiUsd(summary.cost.estimatedCostUsd) }}
          </strong>
          <span class="ai-gov-card__kpi-sub">
            {{ t('aiDiag.governance.metricBudget') }}:
            {{ formatAiUsd(summary.cost.monthlyBudgetUsd) }} ·
            {{ t('aiDiag.governance.metricReserved') }}:
            {{ formatAiUsd(summary.cost.reservedCostUsd) }}
          </span>
        </div>

        <div class="ai-gov-card__kpi">
          <span class="ai-gov-card__kpi-label">{{ t('aiDiag.governance.metricRequests') }}</span>
          <strong class="ai-gov-card__kpi-value">{{ summary.cost.requestCount }}</strong>
          <span class="ai-gov-card__kpi-sub">
            {{
              t('aiDiag.governance.metricTokens', {
                prompt: summary.cost.promptTokens,
                completion: summary.cost.completionTokens,
              })
            }}
          </span>
        </div>

        <div class="ai-gov-card__kpi">
          <span class="ai-gov-card__kpi-label">{{
            t('aiDiag.governance.metricFeedbackQuality')
          }}</span>
          <strong class="ai-gov-card__kpi-value">{{ formattedHelpfulRate }}</strong>
          <span class="ai-gov-card__kpi-sub">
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

        <div class="ai-gov-card__kpi">
          <span class="ai-gov-card__kpi-label">{{
            t('aiDiag.governance.metricAuditDecisions')
          }}</span>
          <strong class="ai-gov-card__kpi-value">{{ summary.audit.totalEvents }}</strong>
          <span class="ai-gov-card__kpi-sub">
            {{ t('aiDiag.governance.auditApproved', { count: summary.audit.approvedCount }) }} ·
            {{ t('aiDiag.governance.auditRejected', { count: summary.audit.rejectedCount }) }} ·
            {{ t('aiDiag.governance.auditFailed', { count: summary.audit.failedCount }) }}
          </span>
        </div>
      </div>

      <div v-if="summary.feedback.byScenario.length" class="ai-gov-card__scenarios">
        <span class="ai-gov-card__scenarios-label">
          {{ t('aiDiag.governance.scenarioBreakdownTitle') }}:
        </span>
        <span
          v-for="item in summary.feedback.byScenario"
          :key="item.scenario"
          class="ai-gov-card__scenario-pill"
        >
          {{ scenarioDisplayName(item.scenario) }} · {{ item.helpfulCount }}/{{
            item.totalFeedback
          }}
        </span>
      </div>

      <p class="ai-gov-card__disclaimer">{{ t('aiDiag.governance.costDisclaimer') }}</p>
    </div>
  </SectionCard>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import SectionCard from '@/components/common/SectionCard.vue'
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
</script>

<style scoped>
  .ai-gov-card {
    margin-bottom: 12px;
  }

  .ai-gov-card__header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .ai-gov-card__title {
    font-size: 14px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .ai-gov-card__controls {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .ai-gov-card__month {
    width: 136px;
  }

  .ai-gov-card__body {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .ai-gov-card__grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
  }

  .ai-gov-card__kpi {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 10px 12px;
    border-radius: var(--radius-md);
    border: 1px solid var(--color-border-light);
    background: var(--surface-recessed);
  }

  .ai-gov-card__kpi-label {
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .ai-gov-card__kpi-value {
    font-size: 18px;
    font-weight: 650;
    color: var(--color-text-primary);
    font-variant-numeric: tabular-nums;
  }

  .ai-gov-card__kpi-sub {
    font-size: 11.5px;
    color: var(--color-text-tertiary);
    line-height: 1.4;
  }

  .ai-gov-card__scenarios {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .ai-gov-card__scenarios-label {
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .ai-gov-card__scenario-pill {
    padding: 2px 9px;
    border-radius: 999px;
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    color: var(--color-text-primary);
    font-size: 12px;
  }

  .ai-gov-card__disclaimer {
    margin: 0;
    font-size: 11.5px;
    color: var(--color-text-tertiary);
    line-height: 1.45;
  }

  .ai-gov-card__notice {
    font-size: 12.5px;
    color: var(--color-text-secondary);
  }

  @media (max-width: 1100px) {
    .ai-gov-card__grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 640px) {
    .ai-gov-card__grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
