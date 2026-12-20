<template>
  <section class="bizday-ops-card" :aria-label="t('bizDayOps.ariaLabel')">
    <div class="bizday-ops-card__grid">
      <button
        v-for="item in cards"
        :key="item.key"
        type="button"
        class="bizday-ops-tile"
        :class="`bizday-ops-tile--${item.tone}`"
        @click="item.route && emit('navigate', item.route)"
      >
        <span class="bizday-ops-tile__label">{{ t(item.labelKey) }}</span>
        <strong class="bizday-ops-tile__val">{{ item.display }}</strong>
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import {
    buildBusinessDayOpsOverview,
    type BusinessDayOpsInput,
  } from '../composables/businessDayOpsOverview'

  const props = defineProps<{
    input: Partial<BusinessDayOpsInput>
  }>()

  const emit = defineEmits<{
    navigate: [path: string]
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const overview = computed(() => buildBusinessDayOpsOverview(props.input))

  function fmtCount(val: number | null): string {
    return val === null ? '—' : String(val)
  }

  const cards = computed(() => {
    const v = overview.value
    return [
      {
        key: 'planned',
        labelKey: 'bizDayOps.planned',
        display: fmtCount(v.plannedTotal),
        tone: 'neutral',
        route: '/monitor/job-instances',
      },
      {
        key: 'notStarted',
        labelKey: 'bizDayOps.notStarted',
        display: fmtCount(v.notStarted),
        tone: (v.notStarted ?? 0) > 0 ? 'info' : 'neutral',
        route: '/monitor/job-instances?statuses=CREATED,READY',
      },
      {
        key: 'waitingFiles',
        labelKey: 'bizDayOps.waitingFiles',
        display: fmtCount(v.waitingFiles),
        tone: (v.waitingFiles ?? 0) > 0 ? 'warning' : 'neutral',
        route: '/monitor/job-instances?statuses=WAITING',
      },
      {
        key: 'slaAlert',
        labelKey: 'bizDayOps.slaAlert',
        display: fmtCount(v.slaAlertCount),
        tone: (v.slaAlertCount ?? 0) > 0 ? 'danger' : 'neutral',
        route: '/observability/alerts',
      },
      {
        key: 'pendingEffective',
        labelKey: 'bizDayOps.pendingEffective',
        display: fmtCount(v.succeededPendingEffective),
        tone: (v.succeededPendingEffective ?? 0) > 0 ? 'warning' : 'neutral',
        route: '/monitor/job-instances?statuses=SUCCESS',
      },
      {
        key: 'pendingReceipt',
        labelKey: 'bizDayOps.pendingReceipt',
        display: fmtCount(v.sentPendingReceipt),
        tone: (v.sentPendingReceipt ?? 0) > 0 ? 'danger' : 'neutral',
        route: '/files/pipeline-obs?tab=dispatches&dispatchStatus=SENT&receiptStatus=PENDING',
      },
      {
        key: 'readiness',
        labelKey: 'bizDayOps.readiness',
        display: v.settlementReadinessPct === null ? '—' : `${v.settlementReadinessPct}%`,
        tone: v.readinessTone === 'muted' ? 'neutral' : v.readinessTone,
        route: '/scheduler/batch-days',
      },
    ]
  })
</script>

<style scoped>
  .bizday-ops-card {
    padding: 5px;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
  }

  .bizday-ops-card__grid {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 5px;
  }

  .bizday-ops-tile {
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 5px 9px;
    border-radius: var(--radius-input);
    border: 1px solid transparent;
    background: var(--color-bg-subtle);
    cursor: pointer;
    text-align: left;
    min-width: 0;
    transition: border-color 0.15s ease;
  }

  .bizday-ops-tile:hover {
    border-color: var(--color-primary);
  }

  .bizday-ops-tile:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  .bizday-ops-tile--warning {
    border-color: color-mix(in srgb, var(--color-warning) 45%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-warning) 6%, var(--color-bg-card));
  }

  .bizday-ops-tile--danger {
    border-color: color-mix(in srgb, var(--color-danger) 45%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-danger) 6%, var(--color-bg-card));
  }

  .bizday-ops-tile--success {
    border-color: color-mix(in srgb, var(--color-success) 45%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-success) 6%, var(--color-bg-card));
  }

  .bizday-ops-tile__label {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    line-height: 1.25;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
  }

  .bizday-ops-tile__val {
    font-size: 15px;
    font-weight: 700;
    color: var(--color-text-primary);
    font-variant-numeric: tabular-nums;
    line-height: 1.2;
  }

  @media (max-width: 1100px) {
    .bizday-ops-card__grid {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }

  @media (max-width: 720px) {
    .bizday-ops-card__grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
