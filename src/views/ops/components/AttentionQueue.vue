<template>
  <div class="ops-board" :class="{ 'is-quiet': items.length === 0 }">
    <section
      class="ops-board__section ops-board__section--attention"
      :aria-label="t('opsToday.attentionTitle')"
    >
      <header class="ops-board__head">
        <div class="ops-board__head-main">
          <h2>{{ t('opsToday.attentionTitle') }}</h2>
          <span v-if="items.length" class="ops-board__pill" :class="`is-${highestTone}`">
            {{ t('opsToday.attentionCount', { count: items.length }) }}
          </span>
          <span v-if="items.length" class="ops-board__hint">{{ t('opsToday.attentionHint') }}</span>
        </div>
      </header>

      <div v-if="items.length === 0" class="attention__clear" role="status">
        <CircleCheck :size="20" class="attention__ok-icon" aria-hidden="true" />
        <div class="attention__clear-copy">
          <strong>{{ t('opsToday.attentionClearTitle') }}</strong>
          <span>{{ t('opsToday.attentionClear') }}</span>
        </div>
      </div>

      <ul
        v-else
        class="attention__list"
        :class="{ 'is-single': items.length === 1 }"
        :style="{ '--attention-cols': String(attentionCols) }"
      >
        <li v-for="item in items" :key="item.key">
          <button
            type="button"
            class="attention__item"
            :class="`is-${item.tone}`"
            @click="emit('open', item.action)"
          >
            <span class="attention__top">
              <span class="attention__title-wrap">
                <span class="attention__icon" aria-hidden="true">
                  <component :is="iconFor(item.key)" :size="17" />
                </span>
                <span class="attention__title">{{ metricLabel(item.key) }}</span>
              </span>
              <span class="attention__severity" :class="`is-${item.tone}`">
                {{
                  item.tone === 'danger'
                    ? t('opsToday.severityDanger')
                    : t('opsToday.severityWarning')
                }}
              </span>
            </span>

            <span class="attention__bottom">
              <strong class="attention__count">{{ formatCount(item.count) }}</strong>
              <span class="attention__action">
                {{ t(`opsToday.attentionAction.${item.key}`) }}
                <ArrowRight :size="13" class="attention__arrow" aria-hidden="true" />
              </span>
            </span>
          </button>
        </li>
      </ul>
    </section>

    <section
      v-if="baselineItems.length"
      class="ops-board__section ops-board__section--baseline"
      :aria-label="t('opsToday.baselineTitle')"
    >
      <header class="ops-board__head">
        <div class="ops-board__head-main">
          <h3>{{ t('opsToday.baselineTitle') }}</h3>
          <span class="ops-board__pill is-neutral">
            {{ t('opsToday.attentionCount', { count: baselineItems.length }) }}
          </span>
          <span class="ops-board__hint">{{ t('opsToday.baselineHint') }}</span>
        </div>
      </header>

      <ul class="baseline__list" :style="{ '--baseline-cols': String(baselineCols) }">
        <li v-for="item in baselineItems" :key="item.key">
          <button
            type="button"
            class="baseline__item"
            :class="{ 'is-active': item.count > 0 }"
            @click="emit('open', item.action)"
          >
            <span class="baseline__top">
              <span class="baseline__name">
                <span class="baseline__dot" :class="`is-${item.tone}`" aria-hidden="true" />
                <span>{{ metricLabel(item.key) }}</span>
              </span>
              <ArrowUpRight :size="14" class="baseline__arrow" aria-hidden="true" />
            </span>

            <span class="baseline__bottom">
              <strong class="baseline__count" :class="{ 'is-zero': item.count === 0 }">
                {{ formatCount(item.count) }}
              </strong>
              <span class="baseline__state" :class="`is-${item.tone}`">
                {{ baselineStatusLabel(item) }}
              </span>
            </span>
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
  import { computed, type Component } from 'vue'
  import { useI18n } from 'vue-i18n'
  import {
    ArrowRight,
    ArrowUpRight,
    Bell,
    CircleCheck,
    CircleX,
    ClipboardCheck,
    Clock,
    RotateCw,
    Send,
    ServerOff,
    TriangleAlert,
  } from '@lucide/vue'
  import {
    buildAttentionItems,
    buildBaselineMetrics,
    type AttentionAction,
    type AttentionBoardSummary,
    type AttentionKey,
    type BaselineMetricItem,
    type BaselineMetricKey,
  } from '../attention'

  const props = defineProps<{ summary: AttentionBoardSummary }>()
  const emit = defineEmits<{ open: [action: AttentionAction] }>()
  const { t } = useI18n()

  const ICONS: Record<AttentionKey, Component> = {
    pendingApprovals: ClipboardCheck,
    openAlerts: Bell,
    criticalAlerts: TriangleAlert,
    failedJobs: CircleX,
    slaBreaches: Clock,
    drainingWorkers: ServerOff,
    offlineWorkers: ServerOff,
    outboxRetryBacklog: RotateCw,
    outboxDeliveryFailures: Send,
  }

  function iconFor(key: AttentionKey): Component {
    return ICONS[key]
  }

  const items = computed(() => buildAttentionItems(props.summary))
  const baselineItems = computed(() => buildBaselineMetrics(props.summary))
  const highestTone = computed<'danger' | 'warning'>(() =>
    items.value.some((item) => item.tone === 'danger') ? 'danger' : 'warning',
  )
  // 根据实际条目数均衡分配列数：2/4 项双列对称，3/5+ 项三列铺满；基线区 1-5 项单行全宽、6+ 项多行均衡，避免右侧大块空洞
  const attentionCols = computed(() => {
    const count = items.value.length
    if (count <= 1) return 1
    if (count === 2 || count === 4) return 2
    return 3
  })
  const baselineCols = computed(() => {
    const count = baselineItems.value.length
    if (count <= 5) return Math.max(count, 1)
    if (count === 6) return 6
    if (count <= 8) return 4
    return 5
  })

  function metricLabel(key: BaselineMetricKey): string {
    if (key === 'openAlerts' && props.summary.criticalAlerts > 0) {
      return t('opsToday.metricTitle.openAlertsOther')
    }
    return t(`opsToday.metricTitle.${key}`)
  }

  function baselineStatusLabel(item: BaselineMetricItem): string {
    if (item.key === 'runningJobs') {
      return item.count > 0 ? t('opsToday.baselineRunning') : t('opsToday.baselineIdle')
    }
    if (item.key === 'onlineWorkers') {
      return item.count > 0 ? t('opsToday.baselineOnline') : t('opsToday.baselineIdle')
    }
    return t('opsToday.baselineNormal')
  }

  function formatCount(value: number): string {
    return value.toLocaleString()
  }
</script>

<style scoped>
  .ops-board {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    gap: clamp(8px, 1.6dvh, 18px);
  }

  .ops-board__section {
    flex: 0 0 auto;
    display: flex;
    flex-direction: column;
    background: var(--color-bg-card);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
  }

  .ops-board__section--baseline {
    flex: 1 0 auto;
  }

  .ops-board__head {
    flex: 0 0 auto;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-xs) var(--space-md);
    padding: clamp(8px, 1.4dvh, 15px) clamp(14px, 1.4vw, 22px);
    border-bottom: 1px solid var(--color-border-light);
  }

  .ops-board__head-main {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px var(--space-sm);
  }

  .ops-board__head-main h2,
  .ops-board__head-main h3 {
    margin: 0;
    font-size: var(--ui-font-base);
    font-weight: 650;
    color: var(--color-text-primary);
  }

  .ops-board__pill {
    display: inline-flex;
    align-items: center;
    height: 20px;
    padding: 0 8px;
    border-radius: var(--radius-pill);
    font-size: var(--font-size-xs);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .ops-board__pill.is-danger {
    background: color-mix(in srgb, var(--color-danger) 14%, transparent);
    color: var(--color-danger-text);
  }

  .ops-board__pill.is-warning {
    background: color-mix(in srgb, var(--color-warning) 16%, transparent);
    color: var(--color-warning-text);
  }

  .ops-board__pill.is-neutral {
    background: color-mix(in srgb, var(--color-text-primary) 7%, transparent);
    color: var(--color-text-secondary);
  }

  .ops-board__hint {
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
  }

  .attention__clear {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: clamp(14px, 1.8dvh, 20px) clamp(14px, 1.4vw, 22px);
    padding: clamp(16px, 2.2dvh, 24px) clamp(18px, 1.6vw, 24px);
    border-radius: var(--radius-control);
    border: 1px solid color-mix(in srgb, var(--color-success) 24%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-success) 7%, var(--color-bg-subtle));
  }

  .attention__ok-icon {
    color: var(--color-success);
    flex-shrink: 0;
  }

  .attention__clear-copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .attention__clear-copy strong {
    font-size: var(--ui-font-base);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .attention__clear-copy span {
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
  }

  .attention__list {
    display: grid;
    grid-template-columns: repeat(var(--attention-cols, 3), minmax(0, 1fr));
    grid-auto-rows: minmax(clamp(76px, 12.2dvh, 110px), auto);
    gap: clamp(10px, 1.25vw, 16px);
    align-items: stretch;
    margin: 0;
    padding: clamp(8px, 1.5dvh, 18px) clamp(14px, 1.4vw, 22px) clamp(8px, 1.7dvh, 20px);
    list-style: none;
  }

  .attention__list.is-single {
    grid-template-columns: minmax(0, 1fr);
    grid-auto-rows: auto;
  }

  .attention__item {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: clamp(8px, 1.3dvh, 16px);
    width: 100%;
    height: 100%;
    padding: clamp(10px, 1.4dvh, 16px) clamp(14px, 1.4vw, 18px);
    border: 1px solid var(--color-border-light);
    border-left: 3px solid var(--attention-tone, transparent);
    border-radius: var(--radius-content);
    background-color: color-mix(
      in srgb,
      var(--attention-tone, transparent) 3.5%,
      var(--color-bg-subtle)
    );
    color: var(--color-text-primary);
    font-family: inherit;
    text-align: left;
    cursor: pointer;
    transition:
      border-color var(--motion-duration-sm) var(--motion-ease-standard),
      background-color var(--motion-duration-sm) var(--motion-ease-standard),
      box-shadow var(--motion-duration-sm) var(--motion-ease-standard),
      transform var(--motion-duration-fast) var(--motion-ease-emphasized);
  }

  .attention__item:active {
    transform: scale(0.988);
  }

  .attention__list.is-single .attention__item {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    min-height: 72px;
    padding: 15px 20px;
  }

  .attention__list.is-single .attention__top {
    width: auto;
    justify-content: flex-start;
    gap: 12px;
    min-width: 0;
  }

  .attention__list.is-single .attention__bottom {
    width: auto;
    flex-shrink: 0;
    align-items: center;
    gap: 18px;
    margin-top: 0;
  }

  .attention__list.is-single .attention__count {
    font-size: clamp(26px, 3dvh, 32px);
  }

  .attention__item:hover {
    border-color: color-mix(
      in srgb,
      var(--attention-tone, var(--color-primary)) 36%,
      var(--color-border)
    );
    border-left-color: var(--attention-tone, var(--color-primary));
    background-color: color-mix(
      in srgb,
      var(--attention-tone, var(--color-primary)) 6.5%,
      var(--color-bg-subtle)
    );
    box-shadow: var(--shadow-surface-hover);
  }

  .attention__item:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }

  .attention__item.is-danger {
    --attention-tone: var(--color-danger);
    border-left-color: var(--color-danger);
  }

  .attention__item.is-warning {
    --attention-tone: var(--color-warning);
    border-left-color: var(--color-warning);
  }

  .attention__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    width: 100%;
  }

  .attention__title-wrap {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .attention__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: clamp(30px, 3.4dvh, 36px);
    height: clamp(30px, 3.4dvh, 36px);
    border-radius: 9px;
    flex-shrink: 0;
    color: var(--attention-tone, var(--color-text-secondary));
    background: color-mix(in srgb, var(--attention-tone, var(--color-primary)) 14%, transparent);
  }

  .attention__title {
    font-size: clamp(13.5px, 1.55dvh, 15.5px);
    font-weight: 600;
    color: var(--color-text-primary);
    line-height: 1.3;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .attention__severity {
    flex-shrink: 0;
    padding: 2px 9px;
    border-radius: var(--radius-pill);
    font-size: var(--font-size-xs);
    font-weight: 600;
    line-height: 1.45;
  }

  .attention__severity.is-danger {
    background: color-mix(in srgb, var(--color-danger) 14%, transparent);
    color: var(--color-danger-text);
  }

  .attention__severity.is-warning {
    background: color-mix(in srgb, var(--color-warning) 16%, transparent);
    color: var(--color-warning-text);
  }

  .attention__bottom {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    width: 100%;
    margin-top: auto;
  }

  .attention__count {
    font-family: var(--font-mono);
    font-size: clamp(28px, 3.8dvh, 40px);
    font-weight: 700;
    line-height: 1.05;
    letter-spacing: -0.025em;
    font-variant-numeric: tabular-nums;
    color: var(--attention-tone, var(--color-text-primary));
  }

  .attention__action {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 10px;
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-primary) 8%, transparent);
    color: var(--color-primary-text);
    font-size: clamp(12px, 1.35dvh, 13px);
    font-weight: 600;
    white-space: nowrap;
    transition:
      background-color var(--motion-duration-sm) var(--motion-ease-standard),
      color var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .attention__item:hover .attention__action {
    background: color-mix(in srgb, var(--color-primary) 14%, transparent);
  }

  .attention__arrow {
    transition: transform 0.15s ease;
  }

  .attention__item:hover .attention__arrow {
    transform: translateX(2px);
  }

  .baseline__list {
    display: grid;
    grid-template-columns: repeat(var(--baseline-cols, 5), minmax(0, 1fr));
    grid-auto-rows: minmax(clamp(72px, 9.8dvh, 88px), auto);
    gap: clamp(10px, 1.1vw, 14px);
    align-items: stretch;
    margin: 0;
    padding: clamp(10px, 1.5dvh, 18px) clamp(14px, 1.4vw, 22px) clamp(12px, 1.7dvh, 20px);
    list-style: none;
  }

  .baseline__item {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: clamp(6px, 1.1dvh, 12px);
    width: 100%;
    height: 100%;
    padding: clamp(8px, 1.15dvh, 13px) 15px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-subtle);
    color: var(--color-text-primary);
    font-family: inherit;
    text-align: left;
    cursor: pointer;
    transition:
      border-color var(--motion-duration-sm) var(--motion-ease-standard),
      background-color var(--motion-duration-sm) var(--motion-ease-standard),
      transform var(--motion-duration-fast) var(--motion-ease-emphasized);
  }

  .baseline__item:active {
    transform: scale(0.988);
  }

  @media (prefers-reduced-motion: reduce) {
    .attention__item,
    .baseline__item {
      transition: none;
    }

    .attention__item:active,
    .baseline__item:active {
      transform: none;
    }
  }

  .baseline__item.is-active {
    border-color: color-mix(in srgb, var(--color-primary) 26%, var(--color-border-light));
    background-color: color-mix(in srgb, var(--color-primary) 6%, var(--color-bg-subtle));
  }

  .baseline__item:hover {
    border-color: color-mix(in srgb, var(--color-primary) 38%, var(--color-border));
    background-color: color-mix(in srgb, var(--color-primary) 9%, var(--color-bg-subtle));
  }

  .baseline__item:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }

  .baseline__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
  }

  .baseline__name {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
    font-size: clamp(12.5px, 1.4dvh, 13.5px);
    font-weight: 500;
    color: var(--color-text-secondary);
  }

  .baseline__dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .baseline__dot.is-info {
    background: var(--color-primary);
  }

  .baseline__dot.is-success {
    background: var(--color-success);
  }

  .baseline__dot.is-idle {
    background: var(--color-text-tertiary);
    opacity: 0.45;
  }

  .baseline__arrow {
    flex-shrink: 0;
    color: var(--color-text-tertiary);
    opacity: 0.7;
    transition:
      transform 0.14s ease,
      color 0.14s ease,
      opacity 0.14s ease;
  }

  .baseline__item:hover .baseline__arrow {
    color: var(--color-primary-text);
    opacity: 1;
    transform: translate(1px, -1px);
  }

  .baseline__bottom {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
    margin-top: auto;
  }

  .baseline__count {
    font-family: var(--font-mono);
    font-size: clamp(22px, 2.8dvh, 30px);
    font-weight: 700;
    line-height: 1.1;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-primary);
  }

  .baseline__count.is-zero {
    color: var(--color-text-tertiary);
    font-weight: 600;
  }

  .baseline__state {
    font-size: clamp(11.5px, 1.3dvh, 12.5px);
    font-weight: 500;
    color: var(--color-text-tertiary);
    white-space: nowrap;
  }

  .baseline__state.is-info {
    color: var(--color-primary-text);
  }

  .baseline__state.is-success {
    color: var(--color-success-text);
  }

  @container ops-card (max-width: 1100px) {
    .baseline__list {
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 196px), 1fr));
      grid-auto-rows: minmax(96px, auto);
    }
  }

  @container ops-card (max-width: 1040px) {
    .attention__list {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      grid-auto-rows: minmax(110px, auto);
    }

    .attention__list.is-single {
      grid-template-columns: minmax(0, 1fr);
      grid-auto-rows: auto;
    }
  }

  @container ops-card (max-width: 640px) {
    .attention__list {
      grid-template-columns: 1fr;
    }

    .attention__list.is-single .attention__item {
      flex-direction: column;
      align-items: stretch;
      gap: 14px;
      padding: 15px 16px;
    }

    .attention__list.is-single .attention__top,
    .attention__list.is-single .attention__bottom {
      width: 100%;
      justify-content: space-between;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .attention__item,
    .attention__arrow,
    .baseline__item,
    .baseline__arrow {
      transition: none;
      transform: none;
    }
  }
</style>
