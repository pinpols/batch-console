<template>
  <div
    ref="groupRef"
    class="status-segment"
    :role="roleMode === 'tablist' ? 'tablist' : 'radiogroup'"
    :aria-label="ariaLabel"
  >
    <button
      v-for="(item, idx) in items"
      :key="item.value"
      type="button"
      class="status-segment__item"
      :class="[`is-${item.tone ?? 'neutral'}`, { 'is-active': modelValue === item.value }]"
      :role="roleMode === 'tablist' ? 'tab' : 'radio'"
      :aria-selected="roleMode === 'tablist' ? modelValue === item.value : undefined"
      :aria-checked="roleMode === 'tablist' ? undefined : modelValue === item.value"
      :data-tab="roleMode === 'tablist' ? item.value : undefined"
      :tabindex="isFocusable(idx) ? 0 : -1"
      @click="emit('update:modelValue', item.value)"
      @keydown="onKeydown($event, idx)"
    >
      <span
        v-if="item.tone && item.tone !== 'neutral'"
        class="status-segment__dot"
        aria-hidden="true"
      />
      <span class="status-segment__label">{{ item.label }}</span>
      <span v-if="item.count !== undefined && item.count !== null" class="status-segment__count">
        {{ item.count }}
      </span>
    </button>
  </div>
</template>

<script setup lang="ts">
  import { nextTick, ref } from 'vue'

  export interface StatusSegmentItem {
    value: string
    label: string
    count?: number | null
    tone?: StatusSegmentTone
  }

  export type StatusSegmentTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'muted'

  const props = withDefaults(
    defineProps<{
      modelValue: string
      items: readonly StatusSegmentItem[]
      ariaLabel?: string
      roleMode?: 'radiogroup' | 'tablist'
    }>(),
    {
      roleMode: 'radiogroup',
    },
  )

  const emit = defineEmits<{
    (event: 'update:modelValue', value: string): void
  }>()

  const groupRef = ref<HTMLElement | null>(null)

  function isFocusable(index: number): boolean {
    const activeIndex = props.items.findIndex((item) => item.value === props.modelValue)
    return activeIndex >= 0 ? index === activeIndex : index === 0
  }

  function onKeydown(event: KeyboardEvent, index: number) {
    const total = props.items.length
    if (!total) return
    let nextIndex = -1
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (index + 1) % total
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (index - 1 + total) % total
    } else if (event.key === 'Home') {
      nextIndex = 0
    } else if (event.key === 'End') {
      nextIndex = total - 1
    }
    if (nextIndex < 0) return
    event.preventDefault()
    const target = props.items[nextIndex]
    if (!target) return
    emit('update:modelValue', target.value)
    void nextTick(() => {
      const buttons = groupRef.value?.querySelectorAll<HTMLButtonElement>(
        '[role="radio"], [role="tab"]',
      )
      buttons?.[nextIndex]?.focus()
    })
  }
</script>

<style scoped>
  .status-segment {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px;
    box-sizing: border-box;
    min-width: 0;
    max-width: 100%;
    min-height: var(--control-height-md);
    padding: 3px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-input);
    background: color-mix(in srgb, var(--color-bg-canvas) 68%, var(--color-bg-card) 32%);
  }

  .workspace-card__bar .status-segment {
    border-color: transparent;
    background: transparent;
    padding: 0;
  }

  .status-segment__item {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: clamp(4px, 0.45vw, 6px);
    min-height: calc(var(--control-height-md, 30px) - 6px);
    padding: 0 clamp(7px, 0.75vw, 10px);
    border: 1px solid transparent;
    border-radius: calc(var(--radius-input) - 2px);
    background: transparent;
    color: var(--color-text-secondary);
    font: inherit;
    font-size: var(--table-action-font-size, 12.5px);
    line-height: 1.2;
    white-space: nowrap;
    cursor: pointer;
    transition:
      border-color var(--motion-duration-sm) var(--motion-ease-standard),
      background-color var(--motion-duration-sm) var(--motion-ease-standard),
      color var(--motion-duration-sm) var(--motion-ease-standard),
      transform var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .status-segment__item:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .status-segment__item:active {
    transform: scale(0.96);
  }

  @media (prefers-reduced-motion: reduce) {
    .status-segment__item,
    .status-segment__item:active {
      transition: none;
      transform: none;
    }
  }

  .status-segment__item:hover {
    background: color-mix(in srgb, var(--color-bg-elevated) 82%, transparent);
    color: var(--color-text-primary);
  }

  .status-segment__item.is-active {
    border-color: color-mix(
      in srgb,
      var(--status-segment-color, var(--color-text-secondary)) 42%,
      var(--color-border) 58%
    );
    background: color-mix(
      in srgb,
      var(--status-segment-color, var(--color-bg-card)) 12%,
      var(--color-bg-card)
    );
    color: var(--status-segment-text, var(--color-text-primary));
    box-shadow: var(--shadow-card);
    font-weight: 600;
  }

  .status-segment__item.is-info {
    --status-segment-color: var(--color-primary);
    --status-segment-text: var(--color-primary-text);
  }

  .status-segment__item.is-success {
    --status-segment-color: var(--color-success);
    --status-segment-text: var(--color-success-text);
  }

  .status-segment__item.is-warning {
    --status-segment-color: var(--color-warning);
    --status-segment-text: var(--color-warning-text);
  }

  .status-segment__item.is-danger {
    --status-segment-color: var(--color-danger);
    --status-segment-text: var(--color-danger-text);
  }

  .status-segment__item.is-muted {
    --status-segment-color: var(--color-text-tertiary);
    --status-segment-text: var(--color-text-secondary);
  }

  .status-segment__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--status-segment-color);
    flex: 0 0 auto;
  }

  .status-segment__count {
    color: var(--color-text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    font-variant-numeric: tabular-nums;
  }

  .status-segment__item.is-active .status-segment__count {
    color: inherit;
  }

  @media (max-width: 720px) {
    .status-segment {
      width: 100%;
      overflow-x: auto;
    }

    .status-segment__item {
      flex: 0 0 auto;
    }
  }
</style>
