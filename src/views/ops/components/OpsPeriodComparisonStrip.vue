<template>
  <div v-if="comparison" class="ops-cmp-strip" :aria-label="compareHint">
    <div v-for="item in items" :key="item.key" class="ops-cmp-card">
      <div class="ops-cmp-card__head">
        <span class="ops-cmp-card__label">{{ item.label }}</span>
        <span class="ops-cmp-card__badge" :class="`ops-cmp-card__badge--${item.tone}`">
          {{ item.deltaText }}
        </span>
      </div>
      <div class="ops-cmp-card__foot">
        <strong class="ops-cmp-card__val">{{ item.valueText }}</strong>
        <span class="ops-cmp-card__prev">{{ compareHint }} · {{ item.prevText }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import type { ConsolePeriodComparisonResponse } from '@/api/dashboard'

  const props = defineProps<{
    comparison: ConsolePeriodComparisonResponse | null
  }>()

  const { t } = useI18n({ useScope: 'global' })

  const compareHint = computed(() => {
    const days = props.comparison?.periodDays ?? 1
    return days === 1
      ? t('opsTrendExtra.compareVsPrevDay')
      : t('opsTrendExtra.compareVsPrevDays', { days })
  })

  function formatMetricDelta(
    delta: number,
    deltaPercent: number | null | undefined,
    lowerIsBetter: boolean,
  ) {
    if (delta === 0) return { text: t('opsPulse.deltaFlat'), tone: 'neutral' as const }
    const sign = delta > 0 ? '+' : ''
    const text = deltaPercent == null ? `${sign}${delta}` : `${sign}${deltaPercent}%`
    if (lowerIsBetter) {
      return { text, tone: delta < 0 ? ('success' as const) : ('danger' as const) }
    }
    return { text, tone: 'info' as const }
  }

  const items = computed(() => {
    const c = props.comparison
    if (!c) return []
    const jobDelta = formatMetricDelta(c.jobTotal.delta, c.jobTotal.deltaPercent, false)
    const failDelta = formatMetricDelta(c.jobFailed.delta, c.jobFailed.deltaPercent, true)
    const alertDelta = formatMetricDelta(c.alertTotal.delta, c.alertTotal.deltaPercent, true)

    const rate = c.slaAttainmentRate
    let rateDeltaText = '—'
    let rateTone: 'success' | 'danger' | 'neutral' = 'neutral'
    if (rate?.deltaPoints != null) {
      if (rate.deltaPoints === 0) {
        rateDeltaText = t('opsPulse.deltaFlat')
      } else {
        const sign = rate.deltaPoints > 0 ? '+' : ''
        rateDeltaText = `${sign}${rate.deltaPoints}pp`
        rateTone = rate.deltaPoints > 0 ? 'success' : 'danger'
      }
    }

    return [
      {
        key: 'jobTotal',
        label: t('opsTrendExtra.compareJobTotal'),
        valueText: c.jobTotal.current.toLocaleString(),
        prevText: c.jobTotal.previous.toLocaleString(),
        deltaText: jobDelta.text,
        tone: jobDelta.tone,
      },
      {
        key: 'jobFailed',
        label: t('opsTrendExtra.compareJobFailed'),
        valueText: c.jobFailed.current.toLocaleString(),
        prevText: c.jobFailed.previous.toLocaleString(),
        deltaText: failDelta.text,
        tone: failDelta.tone,
      },
      {
        key: 'alertTotal',
        label: t('opsTrendExtra.compareAlerts'),
        valueText: c.alertTotal.current.toLocaleString(),
        prevText: c.alertTotal.previous.toLocaleString(),
        deltaText: alertDelta.text,
        tone: alertDelta.tone,
      },
      {
        key: 'slaRate',
        label: t('opsTrendExtra.compareSlaRate'),
        valueText: rate?.currentRate != null ? `${rate.currentRate}%` : '—',
        prevText: rate?.previousRate != null ? `${rate.previousRate}%` : '—',
        deltaText: rateDeltaText,
        tone: rateTone,
      },
    ]
  })
</script>

<style scoped>
  .ops-cmp-strip {
    flex: 0 0 auto;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: clamp(8px, 0.9vw, 12px);
    margin-bottom: 0;
  }

  .ops-cmp-card {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: clamp(6px, 0.8dvh, 9px) clamp(10px, 0.9vw, 12px);
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--surface-recessed);
    min-width: 0;
  }

  .ops-cmp-card__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  .ops-cmp-card__label {
    font-size: 12px;
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  .ops-cmp-card__badge {
    display: inline-flex;
    align-items: center;
    padding: 0 6px;
    height: 18px;
    border-radius: var(--radius-pill);
    font-size: 12px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .ops-cmp-card__badge--info {
    background: color-mix(in srgb, var(--color-primary) 12%, transparent);
    color: var(--color-primary-text);
  }
  .ops-cmp-card__badge--success {
    background: color-mix(in srgb, var(--color-success) 14%, transparent);
    color: var(--color-success-text);
  }
  .ops-cmp-card__badge--danger {
    background: color-mix(in srgb, var(--color-danger) 14%, transparent);
    color: var(--color-danger-text);
  }
  .ops-cmp-card__badge--neutral {
    background: color-mix(in srgb, var(--color-border-strong) 25%, transparent);
    color: var(--color-text-secondary);
  }

  .ops-cmp-card__foot {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
  }

  .ops-cmp-card__val {
    font-size: 17px;
    font-weight: 700;
    color: var(--color-text-primary);
    font-variant-numeric: tabular-nums;
  }

  .ops-cmp-card__prev {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  @media (max-width: 1020px) {
    .ops-cmp-strip {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
