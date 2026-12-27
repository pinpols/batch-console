<template>
  <button
    v-if="hasValue"
    type="button"
    class="m-rel-time"
    :class="{ 'm-rel-time--full': showFull }"
    :title="fullText"
    :aria-label="t('mobile.relativeTime.toggleAriaLabel', { full: fullText })"
    :aria-pressed="showFull"
    @click.stop="showFull = !showFull"
  >
    {{ displayText }}
  </button>
  <span v-else class="m-rel-time m-rel-time--empty">{{ fallback }}</span>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { fmtDatetime, fmtRelative } from '@/utils/datetime'
  import { useMinuteClock } from './composables/useMinuteClock'

  const props = withDefaults(
    defineProps<{
      value?: string | number | Date | null
      fallback?: string
    }>(),
    {
      value: null,
      fallback: '—',
    },
  )

  const { t } = useI18n({ useScope: 'global' })
  const showFull = ref(false)
  const nowTick = useMinuteClock()

  const hasValue = computed(
    () => props.value !== null && props.value !== undefined && props.value !== '',
  )
  const relativeText = computed(() => {
    // 显式读取共享分钟时钟，停留页面或切回前台时自动刷新相对时间
    void nowTick.value
    return hasValue.value ? fmtRelative(props.value) : props.fallback
  })
  const fullText = computed(() => (hasValue.value ? fmtDatetime(props.value) : props.fallback))
  const displayText = computed(() => (showFull.value ? fullText.value : relativeText.value))
</script>

<style scoped>
  .m-rel-time {
    display: inline-flex;
    align-items: center;
    min-height: 32px;
    padding: 4px 6px;
    margin: -4px -6px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: inherit;
    font: inherit;
    font-variant-numeric: tabular-nums;
    line-height: inherit;
    cursor: pointer;
    white-space: nowrap;
    transition:
      background 0.14s ease,
      color 0.14s ease;
  }

  .m-rel-time:active {
    background: var(--ios-fill-quaternary);
  }

  .m-rel-time:focus-visible {
    outline: 2px solid color-mix(in srgb, var(--ios-blue) 55%, transparent);
    outline-offset: 2px;
  }

  .m-rel-time--full {
    color: var(--ios-label-primary);
  }

  .m-rel-time--empty {
    cursor: default;
  }
</style>
