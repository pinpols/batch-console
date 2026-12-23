<script setup lang="ts">
  /**
   * 运行态 Vue Flow 连线：与设计器 DesignerEdge 共用平滑折线、多线分槽、胶囊弧边内缩与线型着色。
   * - 执行态流光脉冲：目标节点运行中（model.animated）时，叠加流光虚线与沿路径行进的光点；
   * - 关键路径透视：开启关键路径模式后，关键链路加粗琥珀高亮并带流动引导，非关键边柔和降暗。
   */
  import { computed } from 'vue'
  import { BaseEdge, getSmoothStepPath, Position, type EdgeProps } from '@vue-flow/core'
  import type { ExecutionFlowEdgeModel } from './executionFlowLayout'

  export interface ExecutionFlowEdgeData {
    model: ExecutionFlowEdgeModel
    criticalState?: 'critical' | 'dimmed' | 'normal'
  }

  const props = defineProps<EdgeProps<ExecutionFlowEdgeData>>()

  const pathInfo = computed(() => {
    const gap = 3
    const srcTuck = 2
    const srcDelta = props.data?.model.srcSlotDelta ?? 0
    const tgtDelta = props.data?.model.tgtSlotDelta ?? 0
    const srcPillInset = props.data?.model.srcPillArcInset ?? 0
    const tgtPillInset = props.data?.model.tgtPillArcInset ?? 0
    const srcHorizontal =
      props.sourcePosition === Position.Left || props.sourcePosition === Position.Right
    const tgtHorizontal =
      props.targetPosition === Position.Left || props.targetPosition === Position.Right

    const rawSx = srcHorizontal ? props.sourceX : props.sourceX + srcDelta
    const sx =
      props.sourcePosition === Position.Right
        ? rawSx - srcPillInset - srcTuck
        : props.sourcePosition === Position.Left
          ? rawSx + srcPillInset + srcTuck
          : rawSx
    const rawSy = srcHorizontal ? props.sourceY + srcDelta : props.sourceY
    const sy =
      props.sourcePosition === Position.Bottom
        ? rawSy - srcTuck
        : props.sourcePosition === Position.Top
          ? rawSy + srcTuck
          : rawSy

    const rawTx = tgtHorizontal ? props.targetX : props.targetX + tgtDelta
    const rawTy = tgtHorizontal ? props.targetY + tgtDelta : props.targetY
    const tx =
      props.targetPosition === Position.Left
        ? rawTx - gap + tgtPillInset
        : props.targetPosition === Position.Right
          ? rawTx + gap - tgtPillInset
          : rawTx
    const ty =
      props.targetPosition === Position.Top
        ? rawTy - gap
        : props.targetPosition === Position.Bottom
          ? rawTy + gap
          : rawTy

    return getSmoothStepPath({
      sourceX: sx,
      sourceY: sy,
      sourcePosition: props.sourcePosition,
      targetX: tx,
      targetY: ty,
      targetPosition: props.targetPosition,
      borderRadius: 12,
      offset: 20 + Math.abs(srcDelta) * 0.4,
    })
  })

  const criticalState = computed(() => props.data?.criticalState ?? 'normal')
  const isCritical = computed(() => criticalState.value === 'critical')
  const isDimmed = computed(() => criticalState.value === 'dimmed')
  const isRunningPulse = computed(() => Boolean(props.data?.model.animated) && !isDimmed.value)

  const edgeStyle = computed(() => {
    const model = props.data?.model
    if (isCritical.value) {
      return {
        stroke: 'var(--color-warning)',
        strokeWidth: 2.6,
        strokeDasharray: undefined,
        opacity: 1,
        transition: 'opacity 0.2s ease, stroke 0.2s ease, stroke-width 0.2s ease',
      }
    }
    return {
      stroke: model?.stroke ?? 'var(--color-text-secondary)',
      strokeWidth: model?.strokeWidth ?? 1.6,
      strokeDasharray: model?.strokeDasharray || undefined,
      opacity: isDimmed.value ? 0.2 : (model?.opacity ?? 0.9),
      transition: 'opacity 0.2s ease, stroke 0.2s ease, stroke-width 0.2s ease',
    }
  })
</script>

<template>
  <g class="exec-edge-group" :class="{ 'is-critical': isCritical, 'is-dimmed': isDimmed }">
    <!-- 关键路径底层光晕 -->
    <path
      v-if="isCritical"
      :d="pathInfo[0]"
      class="exec-edge__critical-glow"
      fill="none"
      pointer-events="none"
    />

    <BaseEdge
      :id="props.id"
      :path="pathInfo[0]"
      :marker-end="props.markerEnd"
      :style="edgeStyle"
      :interaction-width="14"
    />

    <!-- 执行态流光脉冲：虚线流光 + 沿平滑折线行进的能量光点 -->
    <template v-if="isRunningPulse">
      <path :d="pathInfo[0]" class="exec-edge__pulse-dash" fill="none" pointer-events="none" />
      <circle r="3.2" class="exec-edge__pulse-orb" pointer-events="none">
        <animateMotion dur="1.7s" repeatCount="indefinite" :path="pathInfo[0]" />
      </circle>
    </template>

    <!-- 关键路径流动引导（非运行态时也给出清晰的流向感） -->
    <path
      v-else-if="isCritical"
      :d="pathInfo[0]"
      class="exec-edge__critical-flow"
      fill="none"
      pointer-events="none"
    />
  </g>
</template>

<style scoped>
  .exec-edge__pulse-dash {
    stroke: var(--color-primary);
    stroke-width: 2.4;
    stroke-linecap: round;
    stroke-dasharray: 10 18;
    opacity: 0.85;
    animation: exec-edge-flow 1.1s linear infinite;
  }

  .exec-edge__pulse-orb {
    fill: var(--color-primary);
    filter: drop-shadow(0 0 4px var(--color-primary));
  }

  .exec-edge__critical-glow {
    stroke: var(--color-warning);
    stroke-width: 7;
    stroke-linecap: round;
    stroke-linejoin: round;
    opacity: 0.18;
  }

  .exec-edge__critical-flow {
    stroke: var(--color-bg-card);
    stroke-width: 1.5;
    stroke-linecap: round;
    stroke-dasharray: 6 18;
    opacity: 0.85;
    animation: exec-edge-flow 1.4s linear infinite;
  }

  @keyframes exec-edge-flow {
    from {
      stroke-dashoffset: 28;
    }
    to {
      stroke-dashoffset: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .exec-edge__pulse-dash,
    .exec-edge__critical-flow {
      animation: none;
    }

    .exec-edge__pulse-orb {
      display: none;
    }
  }
</style>
