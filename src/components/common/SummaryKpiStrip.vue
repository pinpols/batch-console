<template>
  <div class="summary-kpi-strip" :style="{ '--kpi-cols': String(Math.max(1, items.length)) }">
    <div v-for="item in items" :key="item.key" class="summary-kpi-strip__cell">
      <MetricCard
        :label="item.label"
        :value="item.value"
        :tone="resolveMetricTone(item.tone)"
        clickable
        :active="Boolean(item.active)"
        @click="emit('select', item.key)"
      />
      <span class="summary-kpi-strip__arrow" aria-hidden="true">›</span>
    </div>
  </div>
</template>

<script setup lang="ts">
  import MetricCard, { type MetricTone } from '@/components/common/MetricCard.vue'

  export type SummaryKpiTone = 'default' | 'primary' | 'info' | 'success' | 'warning' | 'danger'

  function resolveMetricTone(tone?: SummaryKpiTone): MetricTone {
    if (!tone || tone === 'default') return 'neutral'
    if (tone === 'primary') return 'info'
    return tone
  }

  export interface SummaryKpiItem {
    key: string
    label: string
    value: number | string
    tone?: SummaryKpiTone
    active?: boolean
  }

  defineProps<{
    items: SummaryKpiItem[]
  }>()

  const emit = defineEmits<{
    select: [key: string]
  }>()
</script>

<style scoped>
  .summary-kpi-strip {
    display: grid;
    grid-template-columns: repeat(var(--kpi-cols, 4), minmax(0, 1fr));
    gap: clamp(8px, 0.85vw, 12px);
    width: 100%;
    min-width: 0;
    margin-bottom: 0;
  }

  .summary-kpi-strip__cell {
    position: relative;
    min-width: 0;
  }

  /* 卡片标签行右端轻量「›」提示可点联动筛选，统一锚定至 MetricCard 内边距 Token */
  .summary-kpi-strip__arrow {
    position: absolute;
    top: var(--metric-card-py, 10px);
    right: var(--metric-card-px, 14px);
    font-size: var(--font-size-xs);
    line-height: 1;
    color: var(--color-text-tertiary);
    pointer-events: none;
    transition:
      transform 0.18s cubic-bezier(0.22, 1, 0.36, 1),
      color 0.18s ease;
  }

  .summary-kpi-strip__cell:hover .summary-kpi-strip__arrow {
    transform: translateX(3px);
    color: var(--color-primary);
  }

  @media (max-width: 768px) {
    .summary-kpi-strip {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 480px) {
    .summary-kpi-strip {
      grid-template-columns: 1fr;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .summary-kpi-strip__arrow {
      transition: none;
    }
  }
</style>
