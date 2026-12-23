<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Handle, Position, type NodeProps } from '@vue-flow/core'
  import { Check, Clock, Loader2, MinusCircle, X } from '@lucide/vue'
  import { WORKFLOW_NODE_ICONS } from '@/constants/workflowDagVisual'
  import type { ExecutionFlowNodeModel } from './executionFlowLayout'

  export interface ExecutionFlowNodeData {
    model: ExecutionFlowNodeModel
    statusLabel: string
    showStatus?: boolean
    selected: boolean
    /** 关键路径透视态：critical 高亮、dimmed 降暗、normal 默认 */
    criticalState?: 'critical' | 'dimmed' | 'normal'
    /** 关键路径模式下展示的单节点耗时标签 */
    criticalDurationLabel?: string
    onSelect: (code: string) => void
  }

  const props = defineProps<NodeProps<ExecutionFlowNodeData>>()
  const { t } = useI18n()

  const model = computed(() => props.data.model)
  const rawNode = computed(() => model.value.node)
  const showStatus = computed(() => props.data.showStatus !== false)
  const statusClass = computed(() => (showStatus.value ? model.value.statusClass : null))
  const isSelected = computed(() => Boolean(props.data.selected || props.selected))
  const criticalState = computed(() => props.data.criticalState ?? 'normal')
  const criticalDurationLabel = computed(() => props.data.criticalDurationLabel ?? '')

  const displayName = computed(() => {
    const n = rawNode.value
    if (n.nodeName && n.nodeName !== n.nodeCode) return n.nodeName
    if (model.value.normalizedType === 'START') return t('workflowDesignerSpike.nodeStart')
    if (model.value.normalizedType === 'END') return t('workflowDesignerSpike.nodeEnd')
    return n.nodeName || n.nodeCode
  })

  const runtimeSubtext = computed(() => {
    const n = rawNode.value
    const parts: string[] = []
    if (n.expectedPartitions != null && n.expectedPartitions > 0) {
      parts.push(
        t('workflowProgress.partitionInline', {
          done: n.completedPartitions ?? 0,
          total: n.expectedPartitions,
        }),
      )
    }
    if (n.activeSteps.length > 0) {
      parts.push(t('workflowProgress.stepInline', { steps: n.activeSteps.join(', ') }))
    }
    if (parts.length > 0) return parts.join(' · ')
    if (n.errorCode) return n.errorCode
    if (n.skipReasonCode) return n.skipReasonCode
    return n.relatedJobCode || ''
  })

  const ariaLabel = computed(() => {
    const base = t('workflowProgress.selectNode', { node: displayName.value })
    if (!showStatus.value || !props.data.statusLabel) return base
    return `${base}（${props.data.statusLabel}）`
  })

  function onActivate() {
    props.data.onSelect(model.value.code)
  }
</script>

<template>
  <!-- 保持与设计器一致的节点形状/配色/图标，同时挂 .node + 状态类兼容既有 E2E 选择器 -->
  <div
    class="exec-node node"
    :class="[
      `exec-node--${model.normalizedType.toLowerCase()}`,
      statusClass ? [statusClass, `is-${statusClass}`] : 'is-neutral',
      {
        'is-selected': isSelected,
        'is-critical': criticalState === 'critical',
        'is-dimmed': criticalState === 'dimmed',
      },
    ]"
    :data-node-code="model.code"
    role="button"
    tabindex="0"
    :aria-label="ariaLabel"
    :aria-pressed="isSelected"
    @click.stop="onActivate"
    @keydown.enter.prevent="onActivate"
    @keydown.space.prevent="onActivate"
  >
    <Handle id="top" type="source" :position="Position.Top" class="exec-handle" />
    <Handle id="right" type="source" :position="Position.Right" class="exec-handle" />
    <Handle id="bottom" type="source" :position="Position.Bottom" class="exec-handle" />
    <Handle id="left" type="source" :position="Position.Left" class="exec-handle" />

    <span v-if="criticalState === 'critical' && criticalDurationLabel" class="exec-node__crit-tag">
      {{ criticalDurationLabel }}
    </span>

    <!-- START / END：设计器胶囊形态 -->
    <template v-if="model.normalizedType === 'START' || model.normalizedType === 'END'">
      <span
        class="exec-pill__icon"
        :class="model.normalizedType === 'START' ? 'is-start' : 'is-end'"
        aria-hidden="true"
      >
        <component
          :is="WORKFLOW_NODE_ICONS[model.normalizedType]"
          :size="model.normalizedType === 'START' ? 12 : 13"
          :fill="model.normalizedType === 'START' ? 'currentColor' : 'none'"
        />
      </span>
      <span class="exec-pill__body">
        <span class="exec-pill__title" :title="displayName">{{ displayName }}</span>
        <span
          v-if="showStatus"
          class="exec-status-badge"
          :class="statusClass ? `is-${statusClass}` : 'is-neutral'"
        >
          <Check v-if="statusClass === 'success'" :size="10" aria-hidden="true" />
          <Loader2
            v-else-if="statusClass === 'running'"
            :size="10"
            class="is-spin"
            aria-hidden="true"
          />
          <X v-else-if="statusClass === 'failed'" :size="10" aria-hidden="true" />
          <Clock v-else-if="statusClass === 'waiting'" :size="10" aria-hidden="true" />
          <MinusCircle v-else :size="10" aria-hidden="true" />
          <span>{{ props.data.statusLabel }}</span>
        </span>
      </span>
    </template>

    <!-- GATEWAY：设计器琥珀分叉卡片 -->
    <template v-else-if="model.normalizedType === 'GATEWAY'">
      <span class="exec-gateway__icon" aria-hidden="true">
        <component :is="WORKFLOW_NODE_ICONS.GATEWAY" :size="15" />
      </span>
      <div class="exec-card__content">
        <div class="exec-card__top">
          <span class="exec-gateway__strategy">{{ model.gatewayLabel }}</span>
          <span
            v-if="showStatus"
            class="exec-status-badge"
            :class="statusClass ? `is-${statusClass}` : 'is-neutral'"
          >
            <Check v-if="statusClass === 'success'" :size="10" aria-hidden="true" />
            <Loader2
              v-else-if="statusClass === 'running'"
              :size="10"
              class="is-spin"
              aria-hidden="true"
            />
            <X v-else-if="statusClass === 'failed'" :size="10" aria-hidden="true" />
            <Clock v-else-if="statusClass === 'waiting'" :size="10" aria-hidden="true" />
            <MinusCircle v-else :size="10" aria-hidden="true" />
            <span>{{ props.data.statusLabel }}</span>
          </span>
        </div>
        <span class="exec-card__title" :title="displayName">{{ displayName }}</span>
      </div>
    </template>

    <!-- JOB：设计器圆角任务卡片 + 运行状态徽章与分区/步骤副行 -->
    <template v-else>
      <span class="exec-card__icon" aria-hidden="true">
        <component :is="WORKFLOW_NODE_ICONS.JOB" :size="16" />
      </span>
      <div class="exec-card__content">
        <div class="exec-card__top">
          <span class="exec-card__title" :title="displayName">{{ displayName }}</span>
          <span
            v-if="showStatus"
            class="exec-status-badge"
            :class="statusClass ? `is-${statusClass}` : 'is-neutral'"
          >
            <Check v-if="statusClass === 'success'" :size="10" aria-hidden="true" />
            <Loader2
              v-else-if="statusClass === 'running'"
              :size="10"
              class="is-spin"
              aria-hidden="true"
            />
            <X v-else-if="statusClass === 'failed'" :size="10" aria-hidden="true" />
            <Clock v-else-if="statusClass === 'waiting'" :size="10" aria-hidden="true" />
            <MinusCircle v-else :size="10" aria-hidden="true" />
            <span>{{ props.data.statusLabel }}</span>
          </span>
        </div>
        <div v-if="runtimeSubtext" class="exec-card__sub" :title="runtimeSubtext">
          <span class="exec-card__meta" :class="{ 'is-error': Boolean(rawNode.errorCode) }">
            {{ runtimeSubtext }}
          </span>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
  .exec-node {
    position: relative;
    display: flex;
    align-items: center;
    background: var(--color-bg-card);
    border: 1.5px solid var(--color-border);
    box-shadow: var(--shadow-sm);
    color: var(--color-text-primary);
    user-select: none;
    cursor: pointer;
    transition:
      border-color 0.16s ease,
      box-shadow 0.18s ease,
      background-color 0.16s ease;
  }

  .exec-node:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }

  /* 胶囊节点（START / END） */
  .exec-node--start,
  .exec-node--end {
    width: 152px;
    height: 46px;
    gap: 8px;
    padding: 5px 12px 5px 8px;
    border-radius: 999px;
  }

  .exec-node--start {
    border-color: color-mix(in srgb, var(--wf-node-start) 55%, var(--color-border));
  }

  .exec-node--end {
    border-color: color-mix(in srgb, var(--wf-node-end) 48%, var(--color-border));
  }

  /* 网关节点（GATEWAY） */
  .exec-node--gateway {
    width: 196px;
    height: 66px;
    gap: 10px;
    padding: 8px 12px;
    border-radius: 12px;
    border-color: color-mix(in srgb, var(--wf-node-gateway) 58%, var(--color-border));
  }

  /* 作业节点（JOB） */
  .exec-node--job {
    width: 224px;
    height: 74px;
    gap: 10px;
    padding: 10px 12px;
    border-radius: 12px;
  }

  /* 运行态克制语义着色：保持设计器卡片层次，用边框与极浅顶色洗表达执行状态 */
  .exec-node.is-success {
    border-color: color-mix(in srgb, var(--color-success) 68%, var(--color-border));
    background: linear-gradient(
      180deg,
      color-mix(in srgb, var(--color-success) 7%, var(--color-bg-card)) 0%,
      var(--color-bg-card) 60%
    );
  }

  .exec-node.is-running {
    border-color: var(--color-primary);
    background: linear-gradient(
      180deg,
      color-mix(in srgb, var(--color-primary) 9%, var(--color-bg-card)) 0%,
      var(--color-bg-card) 60%
    );
    animation: live-node-halo 2.4s ease-in-out infinite;
  }

  .exec-node.is-failed {
    border-color: var(--color-danger);
    background: color-mix(in srgb, var(--color-danger) 7%, var(--color-bg-card));
  }

  .exec-node.is-waiting {
    border-color: color-mix(in srgb, var(--color-warning) 72%, var(--color-border));
    background: linear-gradient(
      180deg,
      color-mix(in srgb, var(--color-warning) 7%, var(--color-bg-card)) 0%,
      var(--color-bg-card) 60%
    );
  }

  .exec-node.is-cancelled {
    border-style: dashed;
    border-color: var(--color-border-strong);
    opacity: 0.84;
  }

  .exec-node:hover {
    border-color: color-mix(in srgb, var(--color-primary) 65%, var(--color-border));
    box-shadow: var(--shadow-card);
  }

  .exec-node.is-selected {
    border-style: solid;
    border-color: var(--color-primary) !important;
    box-shadow:
      0 0 0 3px var(--color-primary-light-8),
      var(--shadow-card) !important;
  }

  /* 关键路径透视：瓶颈链暖色光环高亮，其余节点柔和降暗 */
  .exec-node.is-critical {
    border-color: var(--color-warning);
    box-shadow:
      0 0 0 3px color-mix(in srgb, var(--color-warning) 22%, transparent),
      var(--shadow-card);
  }

  .exec-node.is-dimmed {
    opacity: 0.34;
    filter: saturate(0.45);
    transition:
      opacity 0.2s ease,
      filter 0.2s ease,
      border-color 0.16s ease,
      box-shadow 0.18s ease;
  }

  .exec-node.is-dimmed:hover {
    opacity: 0.72;
  }

  .exec-node__crit-tag {
    position: absolute;
    top: -10px;
    right: 10px;
    z-index: 2;
    padding: 1px 6px;
    border: 1px solid color-mix(in srgb, var(--color-warning) 45%, transparent);
    border-radius: var(--radius-pill);
    background: var(--color-bg-card);
    color: var(--color-warning-text);
    font-family: var(--font-mono);
    font-size: 10.5px;
    font-weight: 600;
    line-height: 1.3;
    font-variant-numeric: tabular-nums;
    box-shadow: var(--shadow-sm);
    pointer-events: none;
  }

  /* 隐藏 Vue Flow 连接桩（只读运行图不需要拖拽连接） */
  .exec-handle {
    width: 6px;
    height: 6px;
    opacity: 0;
    pointer-events: none;
  }

  .exec-pill__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .exec-pill__icon.is-start {
    background: color-mix(in srgb, var(--wf-node-start) 16%, transparent);
    color: var(--wf-node-start);
  }

  .exec-pill__icon.is-end {
    background: color-mix(in srgb, var(--wf-node-end) 16%, transparent);
    color: var(--wf-node-end);
  }

  .exec-pill__body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
  }

  .exec-pill__title {
    max-width: 100%;
    font-size: 12.5px;
    font-weight: 600;
    line-height: 1.2;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .exec-gateway__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border-radius: 8px;
    flex-shrink: 0;
    background: color-mix(in srgb, var(--wf-node-gateway) 16%, transparent);
    color: var(--wf-node-gateway);
  }

  .exec-gateway__strategy {
    font-size: var(--font-size-xs);
    font-weight: 700;
    letter-spacing: 0.02em;
    color: var(--wf-node-gateway);
    white-space: nowrap;
  }

  .exec-card__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    border-radius: 9px;
    flex-shrink: 0;
    background: color-mix(in srgb, var(--wf-node-job) 14%, transparent);
    color: var(--wf-node-job);
  }

  .exec-card__content {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .exec-card__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    min-width: 0;
  }

  .exec-card__title {
    flex: 1;
    min-width: 0;
    font-size: 13px;
    font-weight: 600;
    line-height: 1.25;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .exec-status-badge {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    flex-shrink: 0;
    max-width: 96px;
    padding: 1px 6px;
    border-radius: var(--radius-pill);
    font-size: 10.5px;
    font-weight: 600;
    line-height: 1.35;
    white-space: nowrap;
  }

  .exec-status-badge span {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .exec-status-badge.is-success {
    background: color-mix(in srgb, var(--color-success) 16%, transparent);
    color: var(--color-success);
  }

  .exec-status-badge.is-running {
    position: relative;
    overflow: hidden;
    background: color-mix(in srgb, var(--color-primary) 16%, transparent);
    border: 1px solid color-mix(in srgb, var(--color-primary) 26%, transparent);
    color: var(--color-primary-text);
  }

  .exec-status-badge.is-running::after {
    content: '';
    position: absolute;
    inset: 0;
    width: 60%;
    pointer-events: none;
    background: linear-gradient(
      90deg,
      transparent 0%,
      color-mix(in srgb, var(--color-primary) 16%, rgba(255, 255, 255, 0.36)) 50%,
      transparent 100%
    );
    animation: live-pill-sheen 2.8s cubic-bezier(0.4, 0, 0.2, 1) infinite;
  }

  .exec-status-badge.is-failed {
    background: color-mix(in srgb, var(--color-danger) 16%, transparent);
    color: var(--color-danger);
  }

  .exec-status-badge.is-waiting {
    background: color-mix(in srgb, var(--color-warning) 18%, transparent);
    color: var(--color-warning);
  }

  .exec-status-badge.is-cancelled,
  .exec-status-badge.is-neutral {
    background: color-mix(in srgb, var(--color-text-primary) 8%, transparent);
    color: var(--color-text-secondary);
  }

  .exec-card__sub {
    display: flex;
    align-items: center;
    min-width: 0;
  }

  .exec-card__meta {
    display: inline-block;
    max-width: 100%;
    padding: 1px 6px;
    border-radius: 4px;
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    line-height: 1.4;
    font-variant-numeric: tabular-nums;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .exec-card__meta.is-error {
    background: color-mix(in srgb, var(--color-danger) 14%, transparent);
    color: var(--color-danger);
  }

  .is-spin {
    animation: exec-node-spin 1.1s linear infinite;
  }

  @keyframes exec-node-spin {
    from {
      transform: rotate(0deg);
    }
    to {
      transform: rotate(360deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .is-spin,
    .exec-node.is-running,
    .exec-status-badge.is-running::after {
      animation: none;
    }

    .exec-status-badge.is-running::after {
      display: none;
    }
  }
</style>
