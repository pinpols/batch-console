<script setup lang="ts">
  /**
   * 运行态 Vue Flow 连线：与设计器 DesignerEdge 共用平滑折线、多线分槽、胶囊弧边内缩与线型着色，
   * 不在线上堆叠文字标签，类型由左下角图例表达，悬停通过 title 查看语义。
   */
  import { computed } from 'vue'
  import { BaseEdge, getSmoothStepPath, Position, type EdgeProps } from '@vue-flow/core'
  import type { ExecutionFlowEdgeModel } from './executionFlowLayout'

  export interface ExecutionFlowEdgeData {
    model: ExecutionFlowEdgeModel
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

  const edgeStyle = computed(() => {
    const model = props.data?.model
    return {
      stroke: model?.stroke ?? 'var(--color-text-secondary)',
      strokeWidth: model?.strokeWidth ?? 1.6,
      strokeDasharray: model?.strokeDasharray || undefined,
      opacity: model?.opacity ?? 0.9,
    }
  })
</script>

<template>
  <BaseEdge
    :id="props.id"
    :path="pathInfo[0]"
    :marker-end="props.markerEnd"
    :style="edgeStyle"
    :interaction-width="14"
  />
</template>
