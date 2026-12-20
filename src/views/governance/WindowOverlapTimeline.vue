<template>
  <section
    v-if="summary.tracks.length > 0"
    class="window-overlap"
    :aria-label="t('queueConfig.windowOverlapTitle')"
  >
    <div class="window-overlap__header">
      <div class="window-overlap__title-group">
        <span class="window-overlap__title">{{ t('queueConfig.windowOverlapTitle') }}</span>
        <el-tag size="small" type="info" effect="plain">
          {{ t('queueConfig.windowOverlapEnabledCount', { n: summary.tracks.length }) }}
        </el-tag>
        <el-tag v-if="summary.overlapRanges.length > 0" size="small" type="warning" effect="plain">
          {{ t('queueConfig.windowOverlapConflictCount', { n: summary.overlapRanges.length }) }}
        </el-tag>
        <el-tag v-else size="small" type="success" effect="plain">
          {{ t('queueConfig.windowOverlapNoConflict') }}
        </el-tag>
        <el-tag v-if="summary.gapRanges.length > 0" size="small" effect="plain">
          {{ t('queueConfig.windowOverlapGapCount', { n: summary.gapRanges.length }) }}
        </el-tag>
      </div>
      <span v-if="summary.hasMultipleTimezones" class="window-overlap__tz-note">
        {{ t('queueConfig.windowOverlapMultiTzNote') }}
      </span>
    </div>

    <!-- 叠加总轨：一眼看出 24h 覆盖、重叠（琥珀色）与空档（浅底） -->
    <div class="window-overlap__row window-overlap__row--summary">
      <div class="window-overlap__label">
        <span class="window-overlap__code">{{ t('queueConfig.windowOverlapCombinedLabel') }}</span>
      </div>
      <div class="window-overlap__track-col">
        <div
          class="window-overlap__track window-overlap__track--combined"
          role="img"
          :aria-label="combinedAriaLabel"
        >
          <template v-for="track in summary.tracks" :key="`c-${track.id}`">
            <span
              v-for="(seg, idx) in track.segments"
              :key="`c-${track.id}-${idx}`"
              class="window-overlap__seg window-overlap__seg--covered"
              :style="segmentStyle(seg.start, seg.end)"
            />
          </template>
          <span
            v-for="(overlap, idx) in summary.overlapRanges"
            :key="`ov-${idx}`"
            class="window-overlap__seg window-overlap__seg--overlap"
            :style="segmentStyle(overlap.start, overlap.end)"
            :title="
              t('queueConfig.windowOverlapRangeTip', {
                range: overlap.label,
                codes: overlap.windowCodes.join(', '),
              })
            "
          />
        </div>
        <div class="window-overlap__axis" aria-hidden="true">
          <span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span>
        </div>
      </div>
    </div>

    <!-- 分窗口轨道：点击可直接定位编辑 -->
    <div class="window-overlap__list">
      <button
        v-for="track in summary.tracks"
        :key="track.id"
        type="button"
        class="window-overlap__row window-overlap__row--item"
        :disabled="!canEdit"
        @click="onSelectTrack(track.id)"
      >
        <div class="window-overlap__label">
          <span class="window-overlap__code" :title="track.windowCode">{{ track.windowCode }}</span>
          <span class="window-overlap__meta">
            {{ track.startTime.slice(0, 5) }}–{{ track.endTime.slice(0, 5) }}
            <template v-if="summary.hasMultipleTimezones && track.timezone">
              · {{ track.timezone }}
            </template>
          </span>
        </div>
        <div class="window-overlap__track-col">
          <div class="window-overlap__track">
            <span
              v-for="(seg, idx) in track.segments"
              :key="idx"
              class="window-overlap__seg window-overlap__seg--single"
              :style="segmentStyle(seg.start, seg.end)"
            />
          </div>
        </div>
      </button>
    </div>

    <div v-if="summary.overlapRanges.length > 0" class="window-overlap__details">
      <span class="window-overlap__details-title">{{ t('queueConfig.windowOverlapDetails') }}</span>
      <el-tag
        v-for="(overlap, idx) in summary.overlapRanges"
        :key="idx"
        size="small"
        type="warning"
        effect="plain"
      >
        {{ overlap.label }} ({{ overlap.windowCodes.join(' / ') }})
      </el-tag>
    </div>
  </section>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import type { GovernanceBatchWindowRow } from '@/api/governance'
  import { summarizeWindowOverlaps } from './windowPreview'

  const props = defineProps<{
    windows: GovernanceBatchWindowRow[]
    canEdit?: boolean
  }>()

  const emit = defineEmits<{
    select: [row: GovernanceBatchWindowRow]
  }>()

  const { t } = useI18n({ useScope: 'global' })

  const summary = computed(() => summarizeWindowOverlaps(props.windows))

  const combinedAriaLabel = computed(() =>
    t('queueConfig.windowOverlapAria', {
      enabled: summary.value.tracks.length,
      overlaps: summary.value.overlapRanges.length,
      gaps: summary.value.gapRanges.length,
    }),
  )

  function segmentStyle(start: number, end: number) {
    return {
      left: `${start * 100}%`,
      width: `${Math.max(0.5, (end - start) * 100)}%`,
    }
  }

  function onSelectTrack(id: number) {
    if (!props.canEdit) return
    const target = props.windows.find((w) => w.id === id)
    if (target) emit('select', target)
  }
</script>

<style scoped>
  .window-overlap {
    margin-bottom: 8px;
    padding: 8px 12px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .window-overlap__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: var(--space-xs);
  }

  .window-overlap__title-group {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-xs);
  }

  .window-overlap__title {
    font-size: var(--font-size-sm);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .window-overlap__tz-note {
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
  }

  .window-overlap__row {
    display: grid;
    grid-template-columns: 230px minmax(0, 1fr);
    align-items: center;
    gap: 10px;
    width: 100%;
    text-align: left;
  }

  .window-overlap__row--item {
    padding: 2px 6px;
    margin: 0 -6px;
    border: none;
    border-radius: var(--radius-xs);
    background: transparent;
    cursor: pointer;
    transition: background-color 0.15s ease;
  }

  .window-overlap__row--item:hover:not(:disabled) {
    background: var(--color-bg-subtle);
  }

  .window-overlap__row--item:focus-visible:not(:disabled) {
    background: var(--color-bg-subtle);
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }

  .window-overlap__row--item:disabled {
    cursor: default;
  }

  .window-overlap__label {
    display: flex;
    align-items: baseline;
    gap: 6px;
    min-width: 0;
  }

  .window-overlap__code {
    font-size: var(--font-size-xs);
    font-weight: 500;
    color: var(--color-text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .window-overlap__meta {
    flex-shrink: 0;
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .window-overlap__track-col {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .window-overlap__track {
    position: relative;
    height: 10px;
    border-radius: 999px;
    overflow: hidden;
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
  }

  .window-overlap__track--combined {
    height: 14px;
  }

  .window-overlap__seg {
    position: absolute;
    top: 0;
    bottom: 0;
  }

  .window-overlap__seg--covered {
    background: var(--el-color-primary-light-3);
  }

  .window-overlap__seg--overlap {
    background: var(--color-warning);
  }

  .window-overlap__seg--single {
    background: var(--color-primary);
  }

  .window-overlap__axis {
    display: flex;
    justify-content: space-between;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .window-overlap__list {
    display: flex;
    flex-direction: column;
    gap: 2px;
    max-height: clamp(74px, 12.5dvh, 130px);
    overflow-y: auto;
  }

  .window-overlap__details {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-xs);
    padding-top: var(--space-xs);
    border-top: 1px dashed var(--color-border-light);
  }

  .window-overlap__details-title {
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
  }

  @media (max-width: 720px) {
    .window-overlap__row {
      grid-template-columns: 1fr;
      gap: var(--space-xs);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .window-overlap__row--item {
      transition: none;
    }
  }
</style>
