<template>
  <el-tooltip
    :content="fullStatusText"
    :disabled="!tooltipDetail"
    placement="top"
    :show-after="150"
    :trigger-keys="[]"
  >
    <span
      class="live-status-badge"
      :class="`live-status-badge--${status}`"
      role="status"
      :aria-label="fullStatusText"
    >
      <span class="live-status-badge__dot" aria-hidden="true" />
      <span class="live-status-badge__label">{{ displayLabel }}</span>
    </span>
  </el-tooltip>
</template>

<script setup lang="ts">
  import { computed, onUnmounted, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import type { SseConnectionStatus } from '@/composables/useSseAutoReload'
  import { fmtDatetime } from '@/utils/datetime'

  const props = defineProps<{
    status: SseConnectionStatus
    /** 自定义状态展示词（如「调度运行中」「调度已暂停」），未传时按 status 映射默认词条 */
    label?: string
    /** 最近一次数据刷新时间戳（支持 epoch ms / ISO 字符串 / Date），null 表示尚未刷新。 */
    lastRefreshedAt?: string | number | Date | null
  }>()

  const { t } = useI18n({ useScope: 'global' })

  // 每 10s 自走的“当前时间”信号,驱动相对时间文案重算。
  const now = ref(Date.now())
  const ticker = setInterval(() => {
    now.value = Date.now()
  }, 10_000)
  onUnmounted(() => clearInterval(ticker))

  const displayLabel = computed(() => props.label || t(`liveStatus.${props.status}`))

  const resolvedEpoch = computed<number | null>(() => {
    if (props.lastRefreshedAt == null) return null
    if (props.lastRefreshedAt instanceof Date) return props.lastRefreshedAt.getTime()
    if (typeof props.lastRefreshedAt === 'number') return props.lastRefreshedAt
    const parsed = Date.parse(String(props.lastRefreshedAt))
    return Number.isNaN(parsed) ? null : parsed
  })

  const freshnessText = computed(() => {
    const epoch = resolvedEpoch.value
    if (epoch == null) return ''
    const diffSec = Math.max(0, Math.floor((now.value - epoch) / 1000))
    if (diffSec < 5) return t('liveStatus.updatedJustNow')
    if (diffSec < 60) return t('liveStatus.updatedSecondsAgo', { n: diffSec })
    const diffMin = Math.floor(diffSec / 60)
    if (diffMin < 60) return t('liveStatus.updatedMinutesAgo', { n: diffMin })
    const diffHr = Math.floor(diffMin / 60)
    return t('liveStatus.updatedHoursAgo', { n: diffHr })
  })

  const exactTimeText = computed(() => {
    if (props.lastRefreshedAt == null) return ''
    return fmtDatetime(props.lastRefreshedAt)
  })

  const tooltipDetail = computed(() => {
    if (!freshnessText.value) return ''
    return exactTimeText.value && exactTimeText.value !== '—'
      ? `${freshnessText.value} · ${exactTimeText.value}`
      : freshnessText.value
  })

  const fullStatusText = computed(() =>
    tooltipDetail.value ? `${displayLabel.value} · ${tooltipDetail.value}` : displayLabel.value,
  )
</script>

<style scoped>
  /* 全站统一实时/运行态胶囊：状态优先、时效收进悬停提示，高度 26px 退后于 30px 操作按钮以区分只读状态与交互动作 */
  .live-status-badge {
    --live-tone: var(--color-text-tertiary);
    --live-label-color: var(--color-text-secondary);
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: var(--control-height-sm, 26px);
    padding: 0 9px;
    border: 1px solid color-mix(in srgb, var(--live-tone) 24%, var(--color-border-light));
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--live-tone) 7%, var(--color-bg-card));
    font-size: var(--font-size-xs);
    line-height: 1;
    white-space: nowrap;
  }

  .live-status-badge__dot {
    position: relative;
    display: inline-block;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--live-tone);
    flex-shrink: 0;
    transition:
      background-color var(--motion-duration-sm) var(--motion-ease-standard),
      box-shadow var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .live-status-badge__label {
    font-weight: 500;
    color: var(--live-label-color);
  }

  .live-status-badge--live {
    --live-tone: var(--color-success);
    --live-label-color: var(--color-success-text);
  }

  .live-status-badge--live .live-status-badge__dot {
    animation: live-beacon-core 2.6s ease-in-out infinite;
  }

  .live-status-badge--live .live-status-badge__dot::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background: var(--live-tone);
    animation: live-beacon-ring 2.6s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  }

  .live-status-badge--connecting {
    --live-tone: var(--color-primary);
    --live-label-color: var(--color-primary-text);
  }

  .live-status-badge--connecting .live-status-badge__dot {
    animation: live-beacon-core 1.8s ease-in-out infinite;
  }

  .live-status-badge--connecting .live-status-badge__dot::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background: var(--live-tone);
    animation: live-beacon-ring 1.8s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  }

  .live-status-badge--reconnecting {
    --live-tone: var(--color-warning);
    --live-label-color: var(--color-warning-text);
  }

  .live-status-badge--reconnecting .live-status-badge__dot {
    animation: live-beacon-core 1.4s ease-in-out infinite;
  }

  .live-status-badge--reconnecting .live-status-badge__dot::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background: var(--live-tone);
    animation: live-beacon-ring 1.4s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  }

  .live-status-badge--polling {
    --live-tone: var(--color-text-tertiary);
    --live-label-color: var(--color-text-secondary);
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
