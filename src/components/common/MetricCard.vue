<template>
  <el-card
    class="metric-card"
    :class="[
      toneClass,
      {
        'metric-card--clickable': clickable,
        'metric-card--active': active,
        'metric-card--muted': isZero,
      },
    ]"
    shadow="never"
    :role="clickable ? 'button' : undefined"
    :aria-pressed="clickable ? active : undefined"
    :tabindex="clickable ? 0 : undefined"
    @click="clickable && emit('click')"
    @keydown.enter.prevent="clickable && emit('click')"
    @keydown.space.prevent="clickable && emit('click')"
  >
    <div class="metric-card__label">{{ label }}</div>
    <div class="metric-card__value" :class="{ 'metric-card__value--long': isLong }">
      <CopyableText v-if="copyValue" :text="copyValue" @click.stop>{{ value }}</CopyableText>
      <template v-else>{{ value }}</template>
    </div>
    <div v-if="description" class="metric-card__description">{{ description }}</div>
  </el-card>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import CopyableText from '@/components/common/CopyableText.vue'

  export type MetricTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'

  const props = withDefaults(
    defineProps<{
      label: string
      value: string | number
      description?: string
      tone?: MetricTone
      /** 点击联动:true 时卡片变可点击,激活态可控 */
      clickable?: boolean
      /** 当前是否为「激活」筛选项,边框 + 左侧色条加重 */
      active?: boolean
      /** 传入完整值(如 traceId / instanceNo）后值区可点复制;value 常是截断展示态 */
      copyValue?: string
    }>(),
    { tone: 'neutral', clickable: false, active: false },
  )

  const emit = defineEmits<{ click: [] }>()

  const isLong = computed(() => typeof props.value === 'string' && props.value.length >= 14)

  const isZero = computed(() => {
    const v = props.value
    if (typeof v === 'number') return v === 0
    return v === '0' || v === '' || v == null
  })

  const toneClass = computed(() => {
    const tone = isZero.value ? 'neutral' : props.tone
    return `metric-card--${tone}`
  })
</script>

<style scoped>
  /* 统一流体密度：随视口高度与缩放同比例收缩，不再固定 112px 大空盒 */
  .metric-card {
    box-sizing: border-box;
    min-width: 0;
    max-width: 100%;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-content);
    overflow: hidden;
    position: relative;
    min-height: var(--metric-card-min-h, 66px);
    background: var(--color-bg-card);
    box-shadow: var(--shadow-card);
    --metric-tone: var(--color-text-primary);
    --metric-text: var(--color-text-primary);
  }

  .metric-card :deep(> .el-card__body) {
    box-sizing: border-box;
    min-width: 0;
    padding: var(--metric-card-py, 10px) var(--metric-card-px, 14px);
  }

  .metric-card:not(.metric-card--neutral) :deep(> .el-card__body) {
    padding-inline-start: calc(var(--metric-card-px, 14px) + 3px);
  }

  .metric-card::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: 3px;
    background: var(--metric-tone);
    opacity: 0;
    transition: opacity var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .metric-card--neutral {
    --metric-tone: var(--color-text-secondary);
    --metric-text: var(--color-text-primary);
  }
  .metric-card--muted {
    background: color-mix(in srgb, var(--color-bg-card) 86%, var(--color-bg-subtle));
    border-color: var(--color-border-light);
    box-shadow: none;
  }
  .metric-card--muted .metric-card__value {
    color: var(--color-text-tertiary);
    font-weight: 500;
  }
  .metric-card--muted .metric-card__description {
    opacity: 0.78;
  }
  .metric-card--info {
    --metric-tone: var(--color-primary);
    --metric-text: var(--color-primary-text);
  }
  .metric-card--success {
    --metric-tone: var(--color-success);
    --metric-text: var(--color-success-text);
  }
  .metric-card--warning {
    --metric-tone: var(--color-warning);
    --metric-text: var(--color-warning-text);
  }
  .metric-card--danger {
    --metric-tone: var(--color-danger);
    --metric-text: var(--color-danger-text);
  }

  .metric-card:not(.metric-card--neutral)::before {
    opacity: 1;
  }

  .metric-card:not(.metric-card--neutral) .metric-card__value {
    color: var(--metric-text);
  }

  .metric-card__label {
    min-width: 0;
    margin-bottom: clamp(3px, 0.45dvh, 6px);
    color: var(--color-text-secondary);
    font-size: var(--metric-card-label-size, 12.5px);
    font-weight: 400;
    line-height: 1.25;
    overflow-wrap: anywhere;
  }

  .metric-card__value {
    min-width: 0;
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    font-size: var(--metric-card-value-size, 24px);
    font-weight: 600;
    line-height: var(--line-height-tight);
    letter-spacing: 0;
    overflow-wrap: anywhere;
  }

  /* 复制态:值文本保持大号等宽,复制图标收敛到常规尺寸并弱化 */
  .metric-card__value :deep(.copyable-text) {
    max-width: 100%;
  }
  .metric-card__value :deep(.copyable-text__icon) {
    font-size: var(--font-size-sm);
    color: var(--color-text-secondary);
  }

  .metric-card__value--long {
    font-size: var(--font-size-xl);
    line-height: 1.2;
    font-family: var(--font-mono);
    word-break: break-word;
  }

  .metric-card__description {
    min-width: 0;
    margin-top: 8px;
    color: var(--color-text-tertiary);
    font-size: var(--font-size-sm);
    line-height: 1.35;
    overflow-wrap: anywhere;
  }

  .metric-card--clickable {
    cursor: pointer;
    transition:
      border-color var(--motion-duration-sm) var(--motion-ease-standard),
      box-shadow var(--motion-duration-sm) var(--motion-ease-standard),
      background-color var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .metric-card--clickable:hover {
    border-color: color-mix(in srgb, var(--metric-tone) 56%, var(--color-border));
    background: color-mix(in srgb, var(--metric-tone) 4%, var(--color-bg-card));
    box-shadow: var(--shadow-surface-hover);
  }

  .metric-card--clickable:active {
    background: color-mix(in srgb, var(--metric-tone) 8%, var(--color-bg-card));
  }

  .metric-card--clickable::before {
    opacity: 0.35;
  }

  .metric-card--clickable:hover::before {
    opacity: 1;
  }

  .metric-card--clickable.metric-card--active {
    border-color: var(--metric-tone);
    background: color-mix(in srgb, var(--metric-tone) 7%, var(--color-bg-card));
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--metric-tone) 24%, transparent);
  }

  .metric-card--clickable.metric-card--active::before {
    opacity: 1;
    width: 4px;
  }

  .metric-card--clickable:focus-visible {
    outline: 2px solid var(--metric-tone);
    outline-offset: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    .metric-card::before,
    .metric-card--clickable {
      transition: none;
    }
  }
</style>
