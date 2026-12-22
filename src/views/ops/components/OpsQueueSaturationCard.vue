<template>
  <section class="queue-sat-card" :aria-label="t('opsDistExtra.queueSaturationTitle')">
    <div class="queue-sat-card__head">
      <div class="queue-sat-card__head-left">
        <div class="queue-sat-card__title-row">
          <div class="queue-sat-card__title">
            <span class="queue-sat-card__dot" />
            {{ t('opsDistExtra.queueSaturationTitle') }}
          </div>
          <span
            v-if="sortedQueues.length > 0"
            class="queue-sat-card__count"
            :class="{ 'is-warn': bottleneckCount > 0 }"
          >
            {{ queueCountLabel }}
          </span>
        </div>
        <p class="queue-sat-card__sub">{{ t('opsDistExtra.queueSaturationSubtitle') }}</p>
      </div>
      <div class="queue-sat-card__actions">
        <div v-if="canScrollRail" class="queue-sat-rail-nav">
          <button
            type="button"
            class="queue-sat-rail-btn"
            :disabled="!canScrollLeft"
            :aria-label="t('opsDistExtra.queuePrev')"
            @click="scrollRail(-1)"
          >
            <ChevronLeft :size="14" />
          </button>
          <button
            type="button"
            class="queue-sat-rail-btn"
            :disabled="!canScrollRight"
            :aria-label="t('opsDistExtra.queueNext')"
            @click="scrollRail(1)"
          >
            <ChevronRight :size="14" />
          </button>
        </div>
        <el-button size="small" link type="primary" @click="openSnapshot">
          {{ t('opsDistExtra.queueOpenSnapshot') }}
        </el-button>
      </div>
    </div>

    <div v-if="loading && queues.length === 0" class="queue-sat-card__state">
      {{ t('common.loading') }}
    </div>
    <div
      v-else-if="failed && queues.length === 0"
      class="queue-sat-card__state queue-sat-card__state--warn"
    >
      <span>{{ t('opsDistExtra.queueFailed') }}</span>
      <el-button size="small" @click="emit('retry')">{{ t('common.retry') }}</el-button>
    </div>
    <div v-else-if="queues.length === 0" class="queue-sat-card__state">
      {{ t('opsDistExtra.queueEmpty') }}
    </div>
    <div
      v-else
      ref="railRef"
      class="queue-sat-grid"
      :class="{
        'queue-sat-grid--rail': sortedQueues.length > 4,
        'queue-sat-grid--single': sortedQueues.length === 1,
      }"
      @scroll.passive="syncRailState"
    >
      <div v-for="q in sortedQueues" :key="q.queueCode" class="queue-sat-row">
        <div class="queue-sat-row__head">
          <span class="queue-sat-row__code">{{ q.queueCode }}</span>
          <span
            class="queue-sat-row__reason"
            :class="`queue-sat-row__reason--${reasonTone(q.bottleneckReason)}`"
          >
            {{ reasonLabel(q.bottleneckReason) }}
          </span>
        </div>

        <div class="queue-sat-row__bars">
          <div class="queue-sat-meter">
            <div class="queue-sat-meter__meta">
              <span>{{ t('opsDistExtra.queueJobsLabel') }}</span>
              <b>{{ q.activeJobs }} / {{ q.effectiveMaxRunningJobs || '∞' }}</b>
            </div>
            <div class="queue-sat-meter__track" aria-hidden="true">
              <span
                class="queue-sat-meter__fill"
                :class="`is-${ratioTone(jobRatioPct(q))}`"
                :style="{ width: `${jobRatioPct(q)}%` }"
              />
            </div>
          </div>

          <div class="queue-sat-meter">
            <div class="queue-sat-meter__meta">
              <span>{{ t('opsDistExtra.queuePartitionSat') }}</span>
              <b>{{ partitionSatPct(q) }}%</b>
            </div>
            <div class="queue-sat-meter__track" aria-hidden="true">
              <span
                class="queue-sat-meter__fill"
                :class="`is-${ratioTone(partitionSatPct(q))}`"
                :style="{ width: `${Math.min(100, partitionSatPct(q))}%` }"
              />
            </div>
          </div>
        </div>

        <div class="queue-sat-row__foot">
          <span>{{ t('opsDistExtra.queueWaiting', { n: q.waitingPartitions }) }}</span>
          <span v-if="q.oldestWaitingSeconds > 0">
            {{ t('opsDistExtra.queueOldestWait', { sec: q.oldestWaitingSeconds }) }}
          </span>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
  import { ROUTE_PATHS } from '@/constants/routes'
  import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ChevronLeft, ChevronRight } from '@lucide/vue'
  import type { ConsoleSchedulerSnapshotResponse } from '@/types/console-api'

  type QueueItem = NonNullable<ConsoleSchedulerSnapshotResponse['queues']>[number]

  const props = defineProps<{
    snapshot: ConsoleSchedulerSnapshotResponse | null
    loading: boolean
    failed: boolean
  }>()

  const emit = defineEmits<{ retry: [] }>()

  const { t, te } = useI18n({ useScope: 'global' })
  const router = useRouter()

  const railRef = ref<HTMLElement | null>(null)
  const canScrollRail = ref(false)
  const canScrollLeft = ref(false)
  const canScrollRight = ref(false)
  let railObserver: ResizeObserver | null = null

  const queues = computed<QueueItem[]>(() => props.snapshot?.queues ?? [])
  const bottleneckCount = computed(
    () => queues.value.filter((q) => q.bottleneckReason && q.bottleneckReason !== 'NONE').length,
  )
  const queueCountLabel = computed(() =>
    bottleneckCount.value > 0
      ? t('opsDistExtra.queueBottleneckSummary', {
          abnormal: bottleneckCount.value,
          total: queues.value.length,
        })
      : t('opsDistExtra.queueTotalCount', { total: queues.value.length }),
  )

  // 全部队列按瓶颈严重度 → 分片饱和度 → 等待积压 → 活跃作业数降序排列，不截断丢弃
  const sortedQueues = computed(() =>
    [...queues.value].sort((a, b) => {
      const aAbnormal = a.bottleneckReason && a.bottleneckReason !== 'NONE' ? 1 : 0
      const bAbnormal = b.bottleneckReason && b.bottleneckReason !== 'NONE' ? 1 : 0
      return (
        bAbnormal - aAbnormal ||
        (b.partitionSaturationPermille ?? 0) - (a.partitionSaturationPermille ?? 0) ||
        (b.waitingPartitions ?? 0) - (a.waitingPartitions ?? 0) ||
        (b.activeJobs ?? 0) - (a.activeJobs ?? 0)
      )
    }),
  )

  function syncRailState() {
    const el = railRef.value
    if (!el) {
      canScrollRail.value = false
      canScrollLeft.value = false
      canScrollRight.value = false
      return
    }
    const maxScroll = el.scrollWidth - el.clientWidth
    canScrollRail.value = maxScroll > 4
    canScrollLeft.value = el.scrollLeft > 2
    canScrollRight.value = maxScroll - el.scrollLeft > 2
  }

  function scrollRail(direction: -1 | 1) {
    const el = railRef.value
    if (!el) return
    const step = Math.max(240, Math.round(el.clientWidth * 0.78))
    el.scrollBy({ left: direction * step, behavior: 'smooth' })
  }

  onMounted(() => {
    if (typeof ResizeObserver !== 'undefined') {
      railObserver = new ResizeObserver(() => syncRailState())
      if (railRef.value) railObserver.observe(railRef.value)
    }
    void nextTick(syncRailState)
  })

  watch(
    () => [railRef.value, sortedQueues.value.length],
    ([el]) => {
      railObserver?.disconnect()
      if (el instanceof HTMLElement) railObserver?.observe(el)
      void nextTick(syncRailState)
    },
  )

  onBeforeUnmount(() => {
    railObserver?.disconnect()
    railObserver = null
  })

  function jobRatioPct(q: QueueItem) {
    const cap = Number(q.effectiveMaxRunningJobs ?? 0)
    if (cap <= 0) return 0
    const activeJobs = Number(q.activeJobs ?? 0)
    const percent = Math.round((activeJobs / cap) * 100)
    return Math.min(100, percent)
  }

  function partitionSatPct(q: QueueItem) {
    return Math.round((Number(q.partitionSaturationPermille ?? 0) / 10) * 10) / 10
  }

  function ratioTone(pct: number): 'success' | 'warning' | 'danger' {
    if (pct >= 90) return 'danger'
    if (pct >= 70) return 'warning'
    return 'success'
  }

  function reasonTone(reason?: string): 'healthy' | 'warning' | 'danger' {
    if (!reason || reason === 'NONE') return 'healthy'
    if (reason === 'NO_ONLINE_WORKER') return 'danger'
    return 'warning'
  }

  function reasonLabel(reason?: string) {
    const code = reason || 'NONE'
    const key = `opsDistExtra.bottleneck.${code}`
    return te(key) ? t(key) : code
  }

  function openSnapshot() {
    void router.push(ROUTE_PATHS.schedulerSnapshot)
  }
</script>

<style scoped>
  .queue-sat-card {
    flex: 0 0 auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 0;
    padding: clamp(8px, 1dvh, 12px) clamp(10px, 1vw, 16px);
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
  }

  .queue-sat-card__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-width: 0;
  }

  .queue-sat-card__head-left {
    min-width: 0;
  }

  .queue-sat-card__title-row {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .queue-sat-card__title {
    display: inline-flex;
    align-items: center;
    gap: var(--space-sm);
    font-size: var(--ui-font-base);
    font-weight: 650;
    color: var(--color-text-primary);
  }

  .queue-sat-card__count {
    display: inline-flex;
    align-items: center;
    padding: 1px 8px;
    border-radius: var(--radius-pill);
    font-size: var(--font-size-xs);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    background: var(--surface-recessed);
    color: var(--color-text-secondary);
    white-space: nowrap;
  }

  .queue-sat-card__count.is-warn {
    background: color-mix(in srgb, var(--color-warning) 16%, transparent);
    color: var(--color-warning-text);
  }

  .queue-sat-card__actions {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .queue-sat-rail-nav {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .queue-sat-rail-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border-radius: var(--radius-button);
    border: 1px solid var(--color-border);
    background: var(--color-bg-card);
    color: var(--color-text-secondary);
    cursor: pointer;
    transition:
      border-color var(--motion-duration-sm) var(--motion-ease-standard),
      background-color var(--motion-duration-sm) var(--motion-ease-standard),
      color var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .queue-sat-rail-btn:hover:not(:disabled) {
    border-color: var(--color-border-strong);
    background: var(--color-bg-hover);
    color: var(--color-text-primary);
  }

  .queue-sat-rail-btn:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }

  .queue-sat-rail-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .queue-sat-card__dot {
    width: 9px;
    height: 9px;
    border-radius: var(--radius-content);
    background: var(--color-primary);
  }

  .queue-sat-card__sub {
    margin: 1px 0 0;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .queue-sat-card__state {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    min-height: 40px;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .queue-sat-card__state--warn {
    color: var(--color-warning-text);
  }

  /* 1–4 个队列平铺单行（4 个时与上方 4 列图表严格对齐） */
  .queue-sat-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 8px;
  }

  /* 仅 1 个队列时限制单卡最大宽度，避免横向过度拉伸 */
  .queue-sat-grid--single {
    grid-template-columns: minmax(220px, 420px);
  }

  /* 超过 4 个队列时切为单行横向轨道，保持一屏高度恒定且可左右滑动查看全部队列 */
  .queue-sat-grid--rail {
    grid-template-columns: none;
    grid-auto-flow: column;
    grid-auto-columns: calc((100% - 24px) / 4);
    overflow-x: auto;
    scroll-snap-type: x proximity;
    scrollbar-width: none;
    padding-bottom: 2px;
  }

  .queue-sat-grid--rail .queue-sat-row {
    scroll-snap-align: start;
  }

  .queue-sat-row {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 7px 10px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: var(--surface-recessed);
    min-width: 0;
  }

  .queue-sat-row__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .queue-sat-row__code {
    font-family: var(--font-mono);
    font-size: 12px;
    font-weight: 650;
    color: var(--color-text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .queue-sat-row__reason {
    flex-shrink: 0;
    padding: 1px 7px;
    border-radius: var(--radius-pill);
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
  }

  .queue-sat-row__reason--healthy {
    background: color-mix(in srgb, var(--color-success) 13%, transparent);
    color: var(--color-success-text);
  }
  .queue-sat-row__reason--warning {
    background: color-mix(in srgb, var(--color-warning) 16%, transparent);
    color: var(--color-warning-text);
  }
  .queue-sat-row__reason--danger {
    background: color-mix(in srgb, var(--color-danger) 15%, transparent);
    color: var(--color-danger-text);
  }

  .queue-sat-row__bars {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .queue-sat-meter__meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
    margin-bottom: 3px;
  }

  .queue-sat-meter__meta b {
    color: var(--color-text-primary);
    font-weight: 600;
  }

  .queue-sat-meter__track {
    height: 6px;
    border-radius: 999px;
    overflow: hidden;
    background: color-mix(in srgb, var(--color-border-strong) 34%, transparent);
  }

  .queue-sat-meter__fill {
    display: block;
    height: 100%;
    border-radius: 999px;
    transition: width var(--motion-duration-md) var(--motion-ease-standard);
  }

  .queue-sat-meter__fill.is-success {
    background: var(--color-success);
  }
  .queue-sat-meter__fill.is-warning {
    background: var(--color-warning);
  }
  .queue-sat-meter__fill.is-danger {
    background: var(--color-danger);
  }

  .queue-sat-row__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  @container ops-card (max-width: 1040px) {
    .queue-sat-grid--rail {
      grid-auto-columns: calc((100% - 16px) / 3);
    }
  }

  @container ops-card (max-width: 960px) {
    .queue-sat-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .queue-sat-grid--single {
      grid-template-columns: minmax(0, 1fr);
    }

    .queue-sat-grid--rail {
      grid-template-columns: none;
      grid-auto-columns: calc((100% - 8px) / 2);
    }
  }

  @container ops-card (max-width: 680px) {
    .queue-sat-grid {
      grid-template-columns: minmax(0, 1fr);
    }

    .queue-sat-grid--rail {
      grid-template-columns: none;
      grid-auto-columns: minmax(232px, 84%);
    }
  }
</style>
