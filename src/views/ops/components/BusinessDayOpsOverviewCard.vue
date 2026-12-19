<template>
  <section class="bizday-ops-card" :aria-label="t('bizDayOps.ariaLabel')">
    <header class="bizday-ops-card__head">
      <div class="bizday-ops-card__title-group">
        <span class="bizday-ops-card__title">{{ t('bizDayOps.title') }}</span>
        <span class="bizday-ops-card__sub">{{ t('bizDayOps.subtitle') }}</span>
      </div>
      <el-tag size="small" :type="readinessTagType" effect="light">
        {{ t('bizDayOps.readinessBadge', { pct: overview.settlementReadinessPct }) }}
      </el-tag>
    </header>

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

  const readinessTagType = computed(() => {
    const tone = overview.value.readinessTone
    if (tone === 'muted') return 'info'
    return tone
  })

  const cards = computed(() => {
    const v = overview.value
    return [
      {
        key: 'planned',
        labelKey: 'bizDayOps.planned',
        display: String(v.plannedTotal),
        tone: 'neutral',
        route: '/monitor/job-instances',
      },
      {
        key: 'notStarted',
        labelKey: 'bizDayOps.notStarted',
        display: String(v.notStarted),
        tone: v.notStarted > 0 ? 'info' : 'neutral',
        route: '/monitor/job-instances',
      },
      {
        key: 'waitingFiles',
        labelKey: 'bizDayOps.waitingFiles',
        display: String(v.waitingFiles),
        tone: v.waitingFiles > 0 ? 'warning' : 'neutral',
        route: '/file-center/arrival-groups',
      },
      {
        key: 'slaAlert',
        labelKey: 'bizDayOps.slaAlert',
        display: String(v.slaAlertCount),
        tone: v.slaAlertCount > 0 ? 'danger' : 'neutral',
        route: '/observability/alerts',
      },
      {
        key: 'pendingEffective',
        labelKey: 'bizDayOps.pendingEffective',
        display: String(v.succeededPendingEffective),
        tone: v.succeededPendingEffective > 0 ? 'warning' : 'neutral',
        route: '/monitor/job-instances',
      },
      {
        key: 'pendingReceipt',
        labelKey: 'bizDayOps.pendingReceipt',
        display: String(v.sentPendingReceipt),
        tone: v.sentPendingReceipt > 0 ? 'danger' : 'neutral',
        route: '/file-center/pipeline-observability',
      },
      {
        key: 'readiness',
        labelKey: 'bizDayOps.readiness',
        display: `${v.settlementReadinessPct}%`,
        tone: v.readinessTone === 'muted' ? 'neutral' : v.readinessTone,
        route: '/scheduler/batch-days',
      },
    ]
  })
</script>

<style scoped>
  .bizday-ops-card {
    padding: 12px 14px;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
  }

  .bizday-ops-card__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    margin-bottom: 10px;
  }

  .bizday-ops-card__title-group {
    display: flex;
    align-items: baseline;
    gap: 8px;
    flex-wrap: wrap;
  }

  .bizday-ops-card__title {
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .bizday-ops-card__sub {
    font-size: 12px;
    color: var(--color-text-tertiary);
  }

  .bizday-ops-card__grid {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 8px;
  }

  .bizday-ops-tile {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    padding: 8px 10px;
    border-radius: var(--radius-input);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
    cursor: pointer;
    text-align: left;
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
    font-size: 11px;
    color: var(--color-text-tertiary);
    line-height: 1.3;
  }

  .bizday-ops-tile__val {
    font-size: 18px;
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
