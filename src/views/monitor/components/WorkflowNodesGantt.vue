<template>
  <div v-if="bars.length > 0" class="wf-gantt">
    <!-- 列头与刻度：与节点表格表头视觉完全一致 -->
    <div class="wf-gantt__scale">
      <span class="wf-gantt__scale-label">{{ t('monitor.nodeColCode') }}</span>
      <div v-if="useTimeAxis" class="wf-gantt__axis">
        <span>{{ axisStartLabel }}</span>
        <span>{{ t('monitor.ganttAxisWindow', { duration: fmtDuration(spanMs) }) }}</span>
        <span>{{ axisEndLabel }}</span>
      </div>
      <div v-else class="wf-gantt__axis">
        <span>{{ t('monitor.ganttShareAxis') }}</span>
        <span>100%</span>
      </div>
      <span class="wf-gantt__scale-dur">{{ t('monitor.ganttColDurationShare') }}</span>
    </div>

    <!-- 节点耗时条列表（内部滚动，与表格表体一致） -->
    <div class="wf-gantt__rows">
      <button
        v-for="bar in bars"
        :key="bar.nodeCode"
        type="button"
        class="wf-gantt__row"
        :class="{ 'is-selected': selectedNodeCode === bar.nodeCode }"
        :title="bar.tooltip"
        @click="emit('select-node', bar.nodeCode)"
      >
        <span class="wf-gantt__name">
          <span class="wf-gantt__title-row">
            <span class="wf-gantt__dot" :class="`tone-${bar.tone}`" aria-hidden="true" />
            <span class="wf-gantt__title">{{ bar.displayName }}</span>
          </span>
          <span v-if="bar.displayName !== bar.nodeCode" class="wf-gantt__code">
            {{ bar.nodeCode }}
          </span>
        </span>
        <span class="wf-gantt__track">
          <span
            class="wf-gantt__bar"
            :class="`tone-${bar.tone}`"
            :style="{ left: `${bar.left}%`, width: `${bar.width}%` }"
          />
        </span>
        <span class="wf-gantt__dur">
          <strong>{{ bar.durationText }}</strong>
          <span v-if="bar.shareText" class="wf-gantt__share">{{ bar.shareText }}</span>
        </span>
      </button>
    </div>

    <!-- 底部汇总条：与节点列表底部分页条对齐同一基线 -->
    <div class="wf-gantt__summary">
      <div class="wf-gantt__summary-facts">
        <span>
          {{ t('monitor.ganttSummaryNodes', { count: bars.length }) }}
        </span>
        <span class="wf-gantt__sep" aria-hidden="true">·</span>
        <span>
          {{ t('monitor.ganttSummaryTotal', { duration: fmtDuration(summaryTotalMs) }) }}
        </span>
        <template v-if="slowestBar">
          <span class="wf-gantt__sep" aria-hidden="true">·</span>
          <span>
            {{
              t('monitor.ganttSummarySlowest', {
                node: slowestBar.displayName,
                duration: slowestBar.durationText,
              })
            }}
          </span>
        </template>
      </div>
      <span class="wf-gantt__summary-tip">{{ t('monitor.ganttClickToLocate') }}</span>
    </div>
  </div>
  <div v-else class="wf-gantt__empty">
    <EmptyState :description="t('monitor.detailWorkflowTimelineEmpty')" :image-size="56" />
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { fmtDatetime, fmtDuration } from '@/utils/datetime'
  import EmptyState from '@/components/common/EmptyState.vue'
  import type { ConsoleWorkflowNodeRunResponse } from '@/types/console-api'

  const props = defineProps<{
    nodes: readonly ConsoleWorkflowNodeRunResponse[]
    nodeNames?: Readonly<Record<string, string>>
    selectedNodeCode?: string | null
  }>()

  const emit = defineEmits<{
    'select-node': [nodeCode: string]
  }>()

  const { t } = useI18n({ useScope: 'global' })

  interface GanttBar {
    nodeCode: string
    displayName: string
    tone: 'success' | 'danger' | 'running' | 'warning' | 'idle'
    left: number
    width: number
    durationMs: number
    durationText: string
    shareText: string
    tooltip: string
  }

  function resolveTone(status: string | null | undefined): GanttBar['tone'] {
    const s = (status ?? '').toUpperCase()
    if (['SUCCESS', 'COMPLETED', 'SUCCEEDED'].includes(s)) return 'success'
    if (['FAILED', 'PARTIAL_FAILED', 'ERROR', 'CANCELLED', 'TERMINATED'].includes(s))
      return 'danger'
    if (['RUNNING', 'EXECUTING', 'CLAIMED', 'DISPATCHED'].includes(s)) return 'running'
    if (['WAITING', 'PENDING', 'READY', 'PAUSED'].includes(s)) return 'warning'
    return 'idle'
  }

  function fmtShortClock(ms: number): string {
    const full = fmtDatetime(new Date(ms).toISOString())
    const parts = full.split(' ')
    return parts.length > 1 ? parts[1] : full
  }

  const timeline = computed(() => {
    const parsed = props.nodes
      .map((n) => {
        const dur = typeof n.durationMs === 'number' && n.durationMs >= 0 ? n.durationMs : null
        const startRaw = n.startedAt ? Date.parse(n.startedAt) : NaN
        const finishRaw = n.finishedAt ? Date.parse(n.finishedAt) : NaN
        // 若缺少 startedAt 但存在 finishedAt 与 durationMs，则反推真实起始时刻
        const start = Number.isFinite(startRaw)
          ? startRaw
          : Number.isFinite(finishRaw) && dur != null
            ? finishRaw - dur
            : NaN
        const finish = Number.isFinite(finishRaw)
          ? finishRaw
          : Number.isFinite(start) && dur != null
            ? start + dur
            : Number.isFinite(start)
              ? Date.now()
              : NaN
        const effectiveDur =
          dur != null
            ? dur
            : Number.isFinite(start) && Number.isFinite(finish) && finish >= start
              ? finish - start
              : null
        return { node: n, start, finish, effectiveDur }
      })
      .filter((item) => item.effectiveDur != null || Number.isFinite(item.start))

    if (!parsed.length) {
      return {
        useTimeAxis: false,
        spanMs: 0,
        summaryTotalMs: 0,
        axisStartLabel: '',
        axisEndLabel: '',
        bars: [] as GanttBar[],
      }
    }

    // 仅当全部节点都具备有效起止时间时使用绝对时间轴，否则统一按节点耗时占比展示，避免丢失节点
    const allHaveTimestamps = parsed.every(
      (i) => Number.isFinite(i.start) && Number.isFinite(i.finish),
    )
    const sumDur = parsed.reduce((acc, i) => acc + Math.max(i.effectiveDur ?? 0, 0), 0)

    if (allHaveTimestamps) {
      const minStart = Math.min(...parsed.map((i) => i.start))
      const maxEnd = Math.max(...parsed.map((i) => i.finish))
      const spanMs = Math.max(maxEnd - minStart, 1)
      const bars: GanttBar[] = [...parsed]
        .sort((a, b) => a.start - b.start)
        .map(({ node, start, finish, effectiveDur }) => {
          const durVal = Math.max(effectiveDur ?? finish - start, 0)
          const left = ((start - minStart) / spanMs) * 100
          const rawWidth = (durVal / spanMs) * 100
          const width = Math.min(100 - left, Math.max(rawWidth, 2))
          const displayName = props.nodeNames?.[node.nodeCode] || node.nodeCode
          const share = sumDur > 0 ? Math.round((durVal / sumDur) * 100) : 0
          return {
            nodeCode: node.nodeCode,
            displayName,
            tone: resolveTone(node.nodeStatus),
            left,
            width,
            durationMs: durVal,
            durationText: fmtDuration(durVal),
            shareText: sumDur > 0 ? `${share}%` : '',
            tooltip: `${displayName} · ${fmtShortClock(start)} ~ ${fmtShortClock(finish)} (${fmtDuration(durVal)})`,
          }
        })
      return {
        useTimeAxis: true,
        spanMs,
        summaryTotalMs: spanMs,
        axisStartLabel: fmtShortClock(minStart),
        axisEndLabel: fmtShortClock(maxEnd),
        bars,
      }
    }

    // 降级为按耗时占比横向条（完整保留所有节点，无一遗漏）
    const maxDur = Math.max(...parsed.map((i) => i.effectiveDur ?? 0), 1)
    const bars: GanttBar[] = [...parsed]
      .sort((a, b) => (b.effectiveDur ?? 0) - (a.effectiveDur ?? 0))
      .map(({ node, effectiveDur }) => {
        const durVal = Math.max(effectiveDur ?? 0, 0)
        const width = Math.max((durVal / maxDur) * 100, 3)
        const displayName = props.nodeNames?.[node.nodeCode] || node.nodeCode
        const share = sumDur > 0 ? Math.round((durVal / sumDur) * 100) : 0
        return {
          nodeCode: node.nodeCode,
          displayName,
          tone: resolveTone(node.nodeStatus),
          left: 0,
          width,
          durationMs: durVal,
          durationText: fmtDuration(durVal),
          shareText: sumDur > 0 ? `${share}%` : '',
          tooltip: `${displayName} · ${fmtDuration(durVal)}`,
        }
      })

    return {
      useTimeAxis: false,
      spanMs: sumDur,
      summaryTotalMs: sumDur,
      axisStartLabel: '',
      axisEndLabel: '',
      bars,
    }
  })

  const useTimeAxis = computed(() => timeline.value.useTimeAxis)
  const spanMs = computed(() => timeline.value.spanMs)
  const summaryTotalMs = computed(() => timeline.value.summaryTotalMs)
  const axisStartLabel = computed(() => timeline.value.axisStartLabel)
  const axisEndLabel = computed(() => timeline.value.axisEndLabel)
  const bars = computed(() => timeline.value.bars)
  const slowestBar = computed(() => {
    if (!bars.value.length) return null
    return bars.value.reduce((best, item) => (item.durationMs > best.durationMs ? item : best))
  })
</script>

<style scoped>
  .wf-gantt {
    flex: 1 1 0%;
    min-height: 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .wf-gantt__empty {
    flex: 1 1 0%;
    min-height: 160px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }

  .wf-gantt__scale {
    flex-shrink: 0;
    display: grid;
    grid-template-columns: minmax(170px, 240px) minmax(0, 1fr) 116px;
    align-items: center;
    gap: 14px;
    padding: var(--table-header-py, 7px) 14px;
    border-bottom: 1px solid var(--color-border-light);
    background: var(--table-header-bg);
    font-size: var(--table-header-font-size, 12px);
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  .wf-gantt__axis {
    display: flex;
    justify-content: space-between;
    font-family: var(--font-mono);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-tertiary);
  }

  .wf-gantt__scale-dur {
    text-align: right;
  }

  .wf-gantt__rows {
    flex: 1 1 0%;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
  }

  .wf-gantt__row {
    width: 100%;
    display: grid;
    grid-template-columns: minmax(170px, 240px) minmax(0, 1fr) 116px;
    align-items: center;
    gap: 14px;
    padding: 8px 14px;
    border: 0;
    border-bottom: 1px solid var(--color-border-lighter);
    background: transparent;
    color: var(--color-text-primary);
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition: background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .wf-gantt__row:hover {
    background: var(--color-bg-subtle);
  }

  .wf-gantt__row.is-selected {
    background: color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-card));
  }

  .wf-gantt__row:focus-visible {
    outline: 2px solid color-mix(in srgb, var(--color-primary) 55%, transparent);
    outline-offset: -2px;
  }

  .wf-gantt__summary {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
    flex-wrap: wrap;
    min-height: 40px;
    padding: 6px 14px;
    border-top: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
  }

  .wf-gantt__summary-facts {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    font-variant-numeric: tabular-nums;
  }

  .wf-gantt__sep {
    color: var(--color-border-strong);
  }

  .wf-gantt__summary-tip {
    color: var(--color-text-tertiary);
  }

  .wf-gantt__name {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .wf-gantt__title-row {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .wf-gantt__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    flex-shrink: 0;
    background: var(--color-border-strong);
  }

  .wf-gantt__dot.tone-success {
    background: var(--color-success);
  }

  .wf-gantt__dot.tone-danger {
    background: var(--color-danger);
  }

  .wf-gantt__dot.tone-running {
    background: var(--color-primary);
  }

  .wf-gantt__dot.tone-warning {
    background: var(--color-warning);
  }

  .wf-gantt__title {
    font-size: var(--font-size-xs);
    font-weight: 500;
    color: var(--color-text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .wf-gantt__code {
    padding-left: 12px;
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--color-text-tertiary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .wf-gantt__track {
    position: relative;
    height: 10px;
    border-radius: var(--radius-pill);
    background: var(--surface-recessed);
    overflow: hidden;
  }

  .wf-gantt__bar {
    position: absolute;
    top: 0;
    bottom: 0;
    border-radius: var(--radius-pill);
  }

  .wf-gantt__bar.tone-success {
    background: var(--color-success);
  }

  .wf-gantt__bar.tone-danger {
    background: var(--color-danger);
  }

  .wf-gantt__bar.tone-running {
    background: var(--color-primary);
  }

  .wf-gantt__bar.tone-warning {
    background: var(--color-warning);
  }

  .wf-gantt__bar.tone-idle {
    background: var(--color-border-strong);
  }

  .wf-gantt__dur {
    display: inline-flex;
    align-items: baseline;
    justify-content: flex-end;
    gap: 6px;
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .wf-gantt__dur strong {
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .wf-gantt__share {
    font-size: 11px;
    color: var(--color-text-tertiary);
  }

  @media (max-width: 720px) {
    .wf-gantt__scale,
    .wf-gantt__row {
      grid-template-columns: minmax(110px, 140px) minmax(0, 1fr) 84px;
      gap: 8px;
    }
  }
</style>
