<template>
  <span
    class="live-status-badge"
    :class="`live-status-badge--${status}`"
    role="status"
    :aria-label="`${statusLabel}${freshnessText ? '，' + freshnessText : ''}`"
  >
    <span class="live-status-badge__dot" aria-hidden="true" />
    <span class="live-status-badge__label">{{ statusLabel }}</span>
    <span v-if="freshnessText" class="live-status-badge__sep" aria-hidden="true">·</span>
    <span v-if="freshnessText" class="live-status-badge__fresh">{{ freshnessText }}</span>
  </span>
</template>

<script setup lang="ts">
  import { computed, onUnmounted, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import type { SseConnectionStatus } from '@/composables/useSseAutoReload'

  const props = defineProps<{
    status: SseConnectionStatus
    /** 最近一次数据刷新时间戳(epoch ms),null 表示尚未刷新。 */
    lastRefreshedAt?: number | null
  }>()

  const { t } = useI18n({ useScope: 'global' })

  // 每 10s 自走的“当前时间”信号,驱动相对时间文案重算。
  const now = ref(Date.now())
  const ticker = setInterval(() => {
    now.value = Date.now()
  }, 10_000)
  onUnmounted(() => clearInterval(ticker))

  const statusLabel = computed(() => t(`liveStatus.${props.status}`))

  const freshnessText = computed(() => {
    if (props.lastRefreshedAt == null) return ''
    const diffSec = Math.max(0, Math.floor((now.value - props.lastRefreshedAt) / 1000))
    if (diffSec < 5) return t('liveStatus.updatedJustNow')
    if (diffSec < 60) return t('liveStatus.updatedSecondsAgo', { n: diffSec })
    const diffMin = Math.floor(diffSec / 60)
    if (diffMin < 60) return t('liveStatus.updatedMinutesAgo', { n: diffMin })
    const diffHr = Math.floor(diffMin / 60)
    return t('liveStatus.updatedHoursAgo', { n: diffHr })
  })
</script>

<style scoped>
  .live-status-badge {
    display: inline-flex;
    align-items: center;
    gap: var(--space-xs, 4px);
    font-size: var(--font-size-sm, 13px);
    color: var(--color-text-secondary);
    white-space: nowrap;
  }

  .live-status-badge__dot {
    position: relative;
    display: inline-block;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--color-text-placeholder);
    flex-shrink: 0;
    transition:
      background-color var(--motion-duration-sm) var(--motion-ease-standard),
      box-shadow var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .live-status-badge__label {
    font-weight: 500;
    color: var(--color-text-primary);
  }

  .live-status-badge__sep {
    color: var(--color-text-placeholder);
  }

  .live-status-badge--live .live-status-badge__dot {
    background: var(--color-success);
    animation: live-beacon-core 2.6s ease-in-out infinite;
  }

  .live-status-badge--live .live-status-badge__dot::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background: var(--color-success);
    animation: live-beacon-ring 2.6s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  }

  .live-status-badge--connecting .live-status-badge__dot {
    background: var(--color-primary);
    animation: live-beacon-core 1.8s ease-in-out infinite;
  }

  .live-status-badge--connecting .live-status-badge__dot::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background: var(--color-primary);
    animation: live-beacon-ring 1.8s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  }

  .live-status-badge--reconnecting .live-status-badge__dot {
    background: var(--color-warning);
    animation: live-beacon-core 1.4s ease-in-out infinite;
  }

  .live-status-badge--reconnecting .live-status-badge__dot::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background: var(--color-warning);
    animation: live-beacon-ring 1.4s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  }

  .live-status-badge--polling .live-status-badge__dot {
    background: var(--color-text-tertiary);
  }

  @media (prefers-reduced-motion: reduce) {
    .live-status-badge__dot,
    .live-status-badge__dot::before {
      animation: none !important;
    }

    .live-status-badge__dot::before {
      display: none;
    }
  }
</style>
