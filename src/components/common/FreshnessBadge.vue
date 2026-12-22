<template>
  <el-tooltip
    v-if="timestamp"
    :content="exactTimeText"
    placement="bottom"
    :show-after="200"
    :trigger-keys="[]"
  >
    <button
      v-if="toggleable"
      type="button"
      class="freshness-badge is-interactive"
      :class="{ 'is-live': autoRefresh }"
      :aria-label="`${relativeLabel} (${exactTimeText})`"
      @click="emit('toggle-auto-refresh')"
    >
      <span class="freshness-badge__dot" :class="{ 'is-live': autoRefresh }" aria-hidden="true" />
      <span class="freshness-badge__text">{{ relativeLabel }}</span>
    </button>
    <span v-else class="freshness-badge" tabindex="0">
      <span v-if="autoRefresh" class="freshness-badge__dot is-live" aria-hidden="true" />
      <span class="freshness-badge__text">{{ relativeLabel }}</span>
    </span>
  </el-tooltip>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { fmtDatetime } from '@/utils/datetime'

  const props = withDefaults(
    defineProps<{
      timestamp?: string | number | Date | null
      /** 是否正在自动轮询刷新 */
      autoRefresh?: boolean
      /** 是否允许点击切换暂停/继续自动刷新 */
      toggleable?: boolean
    }>(),
    {
      timestamp: null,
      autoRefresh: false,
      toggleable: false,
    },
  )

  const emit = defineEmits<{ 'toggle-auto-refresh': [] }>()

  const { t } = useI18n({ useScope: 'global' })
  const now = ref(Date.now())
  let ticker: ReturnType<typeof setInterval> | null = null

  onMounted(() => {
    ticker = setInterval(() => {
      now.value = Date.now()
    }, 15_000)
  })

  onBeforeUnmount(() => {
    if (ticker !== null) clearInterval(ticker)
  })

  const exactTimeText = computed(() => {
    const formatted = fmtDatetime(props.timestamp)
    if (!props.toggleable) return formatted
    const state = props.autoRefresh ? t('common.autoRefreshOn') : t('common.autoRefreshPaused')
    return `${formatted} · ${state}`
  })

  const relativeLabel = computed(() => {
    if (!props.timestamp) return '—'
    const ts =
      props.timestamp instanceof Date
        ? props.timestamp.getTime()
        : typeof props.timestamp === 'number'
          ? props.timestamp
          : Date.parse(String(props.timestamp))
    if (Number.isNaN(ts)) return fmtDatetime(props.timestamp)
    const diffSec = Math.max(0, Math.floor((now.value - ts) / 1000))
    if (diffSec < 20) return t('common.justUpdated')
    if (diffSec < 60) return t('common.updatedSecondsAgo', { n: diffSec })
    const diffMin = Math.floor(diffSec / 60)
    if (diffMin < 60) return t('common.updatedMinutesAgo', { n: diffMin })
    const diffHour = Math.floor(diffMin / 60)
    if (diffHour < 24) return t('common.updatedHoursAgo', { n: diffHour })
    return fmtDatetime(props.timestamp)
  })
</script>

<style scoped>
  .freshness-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 2px 8px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--color-border-light);
    background: var(--surface-recessed);
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    line-height: 1.4;
  }

  .freshness-badge.is-interactive {
    cursor: pointer;
    transition:
      border-color 0.15s ease,
      color 0.15s ease;
  }

  .freshness-badge.is-interactive:hover {
    border-color: var(--color-border-strong);
    color: var(--color-text-secondary);
  }

  .freshness-badge__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--color-text-placeholder);
    flex-shrink: 0;
  }

  .freshness-badge__dot.is-live {
    background: var(--color-success);
    animation: freshness-pulse 2s ease-in-out infinite;
  }

  @keyframes freshness-pulse {
    0%,
    100% {
      opacity: 1;
    }
    50% {
      opacity: 0.45;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .freshness-badge__dot.is-live {
      animation: none;
    }
  }
</style>
