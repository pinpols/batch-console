<template>
  <section class="attention" :aria-label="t('opsToday.attentionTitle')">
    <header class="attention__head">
      <h2>{{ t('opsToday.attentionTitle') }}</h2>
      <span v-if="items.length">{{ t('opsToday.attentionHint') }}</span>
    </header>
    <p v-if="items.length === 0" class="attention__clear">
      <span class="attention__ok" aria-hidden="true" />{{ t('opsToday.attentionClear') }}
    </p>
    <ul v-else class="attention__list">
      <li v-for="item in items" :key="item.key">
        <button
          type="button"
          class="attention__item"
          :class="`is-${item.tone}`"
          @click="emit('open', item.action)"
        >
          <span class="attention__icon" aria-hidden="true">
            <component :is="iconFor(item.key)" :size="15" />
          </span>
          <span class="attention__text">
            <template v-for="(part, idx) in splitCountText(item)" :key="idx">
              <strong v-if="part.isCount" class="attention__count">{{ part.text }}</strong>
              <template v-else>{{ part.text }}</template>
            </template>
          </span>
          <span class="attention__action">
            {{ t(`opsToday.attentionAction.${item.key}`) }}
            <ArrowRight :size="14" class="attention__arrow" aria-hidden="true" />
          </span>
        </button>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
  import { computed, type Component } from 'vue'
  import { useI18n } from 'vue-i18n'
  import {
    ArrowRight,
    Bell,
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
    type AttentionAction,
    type AttentionItem,
    type AttentionKey,
    type AttentionSummary,
  } from '../attention'

  const props = defineProps<{ summary: AttentionSummary }>()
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

  function splitCountText(item: AttentionItem): Array<{ text: string; isCount: boolean }> {
    const full = t(`opsToday.attention.${item.key}`, { count: item.count })
    const needle = String(item.count)
    const idx = full.indexOf(needle)
    if (idx < 0) return [{ text: full, isCount: false }]
    return [
      ...(idx > 0 ? [{ text: full.slice(0, idx), isCount: false }] : []),
      { text: needle, isCount: true },
      ...(idx + needle.length < full.length
        ? [{ text: full.slice(idx + needle.length), isCount: false }]
        : []),
    ]
  }

  const items = computed(() => buildAttentionItems(props.summary))
</script>

<style scoped>
  .attention {
    background: var(--color-bg-card);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-content);
  }

  .attention__head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 12px;
    padding: 14px 18px;
    border-bottom: 1px solid var(--color-border-light);
  }

  .attention__head h2 {
    margin: 0;
    font-size: var(--font-size-lg);
    font-weight: 600;
  }

  .attention__head span {
    color: var(--color-text-tertiary);
    font-size: var(--font-size-sm);
  }

  .attention__clear {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0;
    padding: 14px 18px;
    color: var(--color-text-secondary);
  }

  .attention__ok {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--color-success);
    flex-shrink: 0;
  }

  .attention__list {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .attention__list li + li {
    border-top: 1px solid var(--color-border-light);
  }

  .attention__item {
    display: flex;
    align-items: center;
    gap: 16px;
    width: 100%;
    padding: 11px 18px 11px 15px;
    border: 0;
    border-left: 3px solid transparent;
    background: transparent;
    color: var(--color-text-primary);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .attention__item:hover {
    background: var(--table-row-hover-bg);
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

  .attention__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border-radius: 7px;
    flex-shrink: 0;
    color: var(--attention-tone, var(--color-text-secondary));
    background: color-mix(in srgb, var(--attention-tone, var(--color-primary)) 12%, transparent);
  }

  .attention__text {
    flex: 1;
    font-weight: 500;
    color: var(--color-text-primary);
  }

  .attention__count {
    font-family: var(--font-mono);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    color: var(--attention-tone, var(--color-text-primary));
  }

  .attention__action {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--color-primary);
    font-size: var(--font-size-sm);
    font-weight: 600;
    white-space: nowrap;
  }

  .attention__arrow {
    transition: transform 0.15s ease;
  }

  .attention__item:hover .attention__arrow {
    transform: translateX(2px);
  }
</style>
