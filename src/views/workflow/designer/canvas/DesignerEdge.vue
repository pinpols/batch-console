<script setup lang="ts">
  /**
   * Vue Flow 自定义平滑贝塞尔连线：
   * - 按 SUCCESS / FAILURE / CONDITION / ALWAYS 语义着色与虚实线区分
   * - 内置 18px 宽点击热区，选中或悬停时中点浮现 + 插入节点 / 删除连线胶囊
   */
  import { computed, inject } from 'vue'
  import { useI18n } from 'vue-i18n'
  import {
    BaseEdge,
    EdgeLabelRenderer,
    getSmoothStepPath,
    Position,
    type EdgeProps,
  } from '@vue-flow/core'
  import { Ban, Plus, Trash2 } from '@lucide/vue'
  import type { DesignerEdge } from '../types'
  import { useDesignerStore } from '../store/useDesignerStore'
  import { edgeCanvasAttrs, isEdgeEnabled } from './edgePresentation'
  import { FLOW_QUICK_ACTIONS_KEY, smartEdgeHandles, type FlowHandleSide } from './flowLayout'
  import { designerNodeSize } from './nodePlacement'

  const props = defineProps<EdgeProps<DesignerEdge>>()

  const { t } = useI18n()
  const store = useDesignerStore()
  const quickActions = inject(FLOW_QUICK_ACTIONS_KEY, null)

  const liveEdge = computed<DesignerEdge | undefined>(
    () => store.edges.find((e) => e.id === props.id) ?? props.data,
  )
  const hasError = computed(() => store.errorEdgeIds.has(props.id))
  const isSelected = computed(() => props.selected || store.selectedIds.has(props.id))

  function positionToSide(pos: Position): FlowHandleSide {
    if (pos === Position.Top) return 'top'
    if (pos === Position.Bottom) return 'bottom'
    if (pos === Position.Left) return 'left'
    return 'right'
  }

  /**
   * 多线同边出发 / 汇聚时按对端坐标排序并均匀散开起止点，避免多条线叠合成一条粗线或箭头重影。
   */
  function computeSlotOffset(kind: 'source' | 'target'): { delta: number; index: number } {
    const current = liveEdge.value
    if (!current) return { delta: 0, index: 0 }
    const nodeMap = new Map(store.nodes.map((n) => [n.id, n]))
    const hostId = kind === 'source' ? current.source : current.target
    const hostNode = nodeMap.get(hostId)
    if (!hostNode) return { delta: 0, index: 0 }
    const side = positionToSide(kind === 'source' ? props.sourcePosition : props.targetPosition)
    const isVerticalEdge = side === 'left' || side === 'right'
    const hostSize = designerNodeSize(hostNode.nodeType)
    const availableSpan = Math.max((isVerticalEdge ? hostSize.height : hostSize.width) - 24, 14)

    const layoutDirection =
      props.data?.attrs?.__layoutDirection === 'TB' ? ('TB' as const) : ('LR' as const)
    const siblings = store.edges
      .filter((e) => {
        if ((kind === 'source' ? e.source : e.target) !== hostId) return false
        const s = nodeMap.get(e.source)
        const t = nodeMap.get(e.target)
        if (!s || !t) return false
        const handles = smartEdgeHandles(s, t, layoutDirection)
        const edgeSide = kind === 'source' ? handles.sourceHandle : handles.targetHandle
        return edgeSide === side
      })
      .map((e) => {
        const peerId = kind === 'source' ? e.target : e.source
        const peer = nodeMap.get(peerId)
        const peerSize = peer ? designerNodeSize(peer.nodeType) : { width: 0, height: 0 }
        const sortKey = peer
          ? isVerticalEdge
            ? peer.y + peerSize.height / 2
            : peer.x + peerSize.width / 2
          : 0
        return { id: e.id, sortKey }
      })
      .sort((a, b) => a.sortKey - b.sortKey || a.id.localeCompare(b.id))

    if (siblings.length <= 1) return { delta: 0, index: 0 }
    const idx = siblings.findIndex((item) => item.id === current.id)
    if (idx < 0) return { delta: 0, index: 0 }
    const step = Math.min(14, availableSpan / (siblings.length - 1))
    const centered = (idx - (siblings.length - 1) / 2) * step
    return { delta: Math.round(centered), index: idx }
  }

  /** 胶囊节点（START/END，圆角半径 r = height/2）在偏移 delta 时圆弧内缩量，保证连线紧贴弧边不断开 */
  function pillArcInset(
    nodeId: string | undefined,
    delta: number,
    isVerticalEdge: boolean,
  ): number {
    if (!nodeId || !isVerticalEdge || delta === 0) return 0
    const node = store.nodes.find((n) => n.id === nodeId)
    if (!node || (node.nodeType !== 'START' && node.nodeType !== 'END')) return 0
    const r = designerNodeSize(node.nodeType).height / 2
    const clamped = Math.min(Math.abs(delta), r - 2)
    return r - Math.sqrt(Math.max(0, r * r - clamped * clamped)) + 1.5
  }

  /** 终点略向外退 3px + 多线均匀分槽 + 胶囊弧边贴合，确保每条出发/汇聚线紧贴节点且不重叠 */
  const pathInfo = computed(() => {
    const gap = 3
    const srcSlot = computeSlotOffset('source')
    const tgtSlot = computeSlotOffset('target')
    const srcHorizontal =
      props.sourcePosition === Position.Left || props.sourcePosition === Position.Right
    const tgtHorizontal =
      props.targetPosition === Position.Left || props.targetPosition === Position.Right

    const srcPillInset = pillArcInset(liveEdge.value?.source, srcSlot.delta, srcHorizontal)
    const tgtPillInset = pillArcInset(liveEdge.value?.target, tgtSlot.delta, tgtHorizontal)

    const srcTuck = 2
    const rawSx = srcHorizontal ? props.sourceX : props.sourceX + srcSlot.delta
    const sx =
      props.sourcePosition === Position.Right
        ? rawSx - srcPillInset - srcTuck
        : props.sourcePosition === Position.Left
          ? rawSx + srcPillInset + srcTuck
          : rawSx
    const rawSy = srcHorizontal ? props.sourceY + srcSlot.delta : props.sourceY
    const sy =
      props.sourcePosition === Position.Bottom
        ? rawSy - srcTuck
        : props.sourcePosition === Position.Top
          ? rawSy + srcTuck
          : rawSy
    const rawTx = tgtHorizontal ? props.targetX : props.targetX + tgtSlot.delta
    const rawTy = tgtHorizontal ? props.targetY + tgtSlot.delta : props.targetY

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
      offset: 20 + Math.abs(srcSlot.delta) * 0.4,
    })
  })

  const presentation = computed(() => {
    const edge = liveEdge.value
    if (!edge) {
      return {
        stroke: 'var(--color-text-placeholder, #8c959f)',
        strokeWidth: 1.8,
        strokeDasharray: '',
        opacity: 0.9,
      }
    }
    return edgeCanvasAttrs(edge, hasError.value, isSelected.value).line
  })

  const edgeDisabled = computed(() => (liveEdge.value ? !isEdgeEnabled(liveEdge.value) : false))

  const edgeStyle = computed(() => ({
    stroke: presentation.value.stroke,
    strokeWidth: presentation.value.strokeWidth,
    strokeDasharray: presentation.value.strokeDasharray || undefined,
    opacity: presentation.value.opacity,
  }))
</script>

<template>
  <BaseEdge
    :id="props.id"
    :path="pathInfo[0]"
    :marker-end="props.markerEnd"
    :style="edgeStyle"
    :interaction-width="18"
  />
  <EdgeLabelRenderer>
    <div
      v-if="edgeDisabled || (isSelected && store.editable)"
      class="wf-edge-overlay nodrag nopan"
      :style="{
        transform: `translate(-50%, -50%) translate(${pathInfo[1]}px, ${pathInfo[2]}px)`,
      }"
    >
      <button
        v-if="edgeDisabled"
        type="button"
        class="wf-edge-disabled-badge"
        :data-edge-id="props.id"
        :title="t('common.disabled')"
        :aria-label="t('common.disabled')"
        @click.stop="store.setSelection([props.id])"
      >
        <Ban :size="12" aria-hidden="true" />
      </button>
      <span v-if="isSelected && store.editable" class="wf-edge-actions">
        <button
          type="button"
          class="wf-edge-btn"
          :title="t('workflowDesignerMvp.quickAdd.insertAria')"
          :aria-label="t('workflowDesignerMvp.quickAdd.insertAria')"
          @click="quickActions?.openEdgeInsert(props.id, $event)"
        >
          <Plus :size="12" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="wf-edge-btn wf-edge-btn--danger"
          :title="t('workflowDesignerMvp.quickAdd.deleteEdgeAria')"
          :aria-label="t('workflowDesignerMvp.quickAdd.deleteEdgeAria')"
          @click="quickActions?.deleteEdge(props.id, $event)"
        >
          <Trash2 :size="12" aria-hidden="true" />
        </button>
      </span>
    </div>
  </EdgeLabelRenderer>
</template>

<style scoped>
  .wf-edge-overlay {
    position: absolute;
    pointer-events: all;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    z-index: 4;
  }
  .wf-edge-disabled-badge {
    width: 22px;
    height: 22px;
    padding: 0;
    border-radius: 50%;
    border: 1.5px solid var(--color-border-strong);
    background: var(--color-bg-card);
    color: var(--color-text-tertiary);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    box-shadow: var(--shadow-sm);
    transition:
      border-color 0.14s ease,
      color 0.14s ease;
  }
  .wf-edge-disabled-badge:hover {
    border-color: var(--color-warning);
    color: var(--color-warning);
  }
  .wf-edge-disabled-badge:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }
  .wf-edge-actions {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 2px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-bg-card) 96%, transparent);
    box-shadow: var(--shadow-pop);
  }
  .wf-edge-btn {
    width: 22px;
    height: 22px;
    padding: 0;
    border: none;
    border-radius: 999px;
    background: transparent;
    color: var(--color-text-secondary);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition:
      background-color 0.14s ease,
      color 0.14s ease;
  }
  .wf-edge-btn:hover {
    background: var(--color-primary-soft);
    color: var(--color-primary);
  }
  .wf-edge-btn--danger:hover {
    background: var(--color-danger-soft);
    color: var(--color-danger);
  }
</style>
