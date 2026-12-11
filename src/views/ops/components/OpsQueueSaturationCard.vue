<template>
  <section class="queue-sat-card" :aria-label="t('opsDistExtra.queueSaturationTitle')">
    <div class="queue-sat-card__head">
      <div>
        <div class="queue-sat-card__title">
          <span class="queue-sat-card__dot" />
          {{ t('opsDistExtra.queueSaturationTitle') }}
        </div>
        <p class="queue-sat-card__sub">{{ t('opsDistExtra.queueSaturationSubtitle') }}</p>
      </div>
      <el-button size="small" link type="primary" @click="openSnapshot">
        {{ t('opsDistExtra.queueOpenSnapshot') }}
      </el-button>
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
    <div v-else class="queue-sat-grid">
      <div v-for="q in visibleQueues" :key="q.queueCode" class="queue-sat-row">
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
  import { computed } from 'vue'
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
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

  const queues = computed<QueueItem[]>(() => props.snapshot?.queues ?? [])
  const visibleQueues = computed(() =>
    [...queues.value]
      .sort(
        (a, b) =>
          (b.partitionSaturationPermille ?? 0) - (a.partitionSaturationPermille ?? 0) ||
          (b.waitingPartitions ?? 0) - (a.waitingPartitions ?? 0),
      )
      .slice(0, 6),
  )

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
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: clamp(12px, 1.5dvh, 18px);
    padding: clamp(12px, 1.6dvh, 18px) clamp(14px, 1.35vw, 20px);
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
  }

  .queue-sat-card__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  .queue-sat-card__title {
    display: inline-flex;
    align-items: center;
    gap: var(--space-sm);
    font-size: var(--ui-font-base);
    font-weight: 650;
    color: var(--color-text-primary);
  }

  .queue-sat-card__dot {
    width: 9px;
    height: 9px;
    border-radius: var(--radius-content);
    background: var(--color-primary);
  }

  .queue-sat-card__sub {
    margin: 2px 0 0;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .queue-sat-card__state {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    min-height: 76px;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .queue-sat-card__state--warn {
    color: var(--color-warning-text);
  }

  .queue-sat-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
  }

  .queue-sat-row {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px;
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
    border-radius: 999px;
    font-size: 10.5px;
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
    font-size: 11px;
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
    font-size: 11px;
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  @media (max-width: 1100px) {
    .queue-sat-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 720px) {
    .queue-sat-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
