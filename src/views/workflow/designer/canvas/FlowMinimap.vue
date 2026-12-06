<script setup lang="ts">
  /**
   * 基于 Vue Flow 响应式视口的纯 SVG 矢量缩略图：
   * - 与主画布共用 getSmoothStepPath 圆角折线算法，节点与折线 1:1 清晰还原
   * - 实时追踪 Vue Flow viewport 视口蓝框，支持点击与按住拖动 60fps 定位主画布
   */
  import { computed, ref } from 'vue'
  import { getSmoothStepPath, Position, useVueFlow } from '@vue-flow/core'
  import { useDesignerStore } from '../store/useDesignerStore'
  import { edgeTypeOf } from './edgePresentation'
  import { smartEdgeHandles, type FlowHandleSide } from './flowLayout'
  import { designerNodeSize } from './nodePlacement'

  const props = withDefaults(defineProps<{ layoutDirection?: 'LR' | 'TB' }>(), {
    layoutDirection: 'LR',
  })
  const emit = defineEmits<{ (e: 'fit'): void }>()

  const store = useDesignerStore()
  const { viewport, dimensions, setCenter, zoomIn, zoomOut } = useVueFlow('batch-workflow-designer')
  const svgRef = ref<SVGSVGElement | null>(null)
  const dragging = ref(false)

  const VIEW_W = 204
  const VIEW_H = 128
  const PAD = 48

  const nodeRects = computed(() =>
    store.nodes.map((n) => {
      const { width, height } = designerNodeSize(n.nodeType)
      return {
        id: n.id,
        type: n.nodeType,
        x: n.x,
        y: n.y,
        w: width,
        h: height,
        selected: store.selectedIds.has(n.id),
        hasError: store.errorNodeIds.has(n.id),
      }
    }),
  )

  const nodeMap = computed(() => new Map(nodeRects.value.map((n) => [n.id, n])))

  const viewportBox = computed(() => {
    const vp = viewport.value
    const dim = dimensions.value
    if (!dim.width || !dim.height || !vp.zoom) return null
    return {
      x: -vp.x / vp.zoom,
      y: -vp.y / vp.zoom,
      w: dim.width / vp.zoom,
      h: dim.height / vp.zoom,
    }
  })

  const bounds = computed(() => {
    const rects = nodeRects.value
    if (rects.length === 0) {
      return { minX: 0, minY: 0, width: 800, height: 500 }
    }
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const r of rects) {
      minX = Math.min(minX, r.x)
      minY = Math.min(minY, r.y)
      maxX = Math.max(maxX, r.x + r.w)
      maxY = Math.max(maxY, r.y + r.h)
    }
    const vp = viewportBox.value
    if (vp) {
      minX = Math.min(minX, vp.x)
      minY = Math.min(minY, vp.y)
      maxX = Math.max(maxX, vp.x + vp.w)
      maxY = Math.max(maxY, vp.y + vp.h)
    }
    const rawW = Math.max(maxX - minX, 360)
    const rawH = Math.max(maxY - minY, 220)
    return {
      minX: minX - PAD,
      minY: minY - PAD,
      width: rawW + PAD * 2,
      height: rawH + PAD * 2,
    }
  })

  function handlePoint(rect: { x: number; y: number; w: number; h: number }, side: FlowHandleSide) {
    if (side === 'top') return { x: rect.x + rect.w / 2, y: rect.y, pos: Position.Top }
    if (side === 'bottom')
      return { x: rect.x + rect.w / 2, y: rect.y + rect.h, pos: Position.Bottom }
    if (side === 'left') return { x: rect.x, y: rect.y + rect.h / 2, pos: Position.Left }
    return { x: rect.x + rect.w, y: rect.y + rect.h / 2, pos: Position.Right }
  }

  const edgePaths = computed(() => {
    const map = nodeMap.value
    return store.edges
      .map((edge) => {
        const src = map.get(edge.source)
        const tgt = map.get(edge.target)
        if (!src || !tgt) return null
        const { sourceHandle, targetHandle } = smartEdgeHandles(
          { x: src.x, y: src.y, nodeType: src.type },
          { x: tgt.x, y: tgt.y, nodeType: tgt.type },
          props.layoutDirection,
        )
        const start = handlePoint(src, sourceHandle)
        const end = handlePoint(tgt, targetHandle)
        const [d] = getSmoothStepPath({
          sourceX: start.x,
          sourceY: start.y,
          sourcePosition: start.pos,
          targetX: end.x,
          targetY: end.y,
          targetPosition: end.pos,
          borderRadius: 12,
          offset: 22,
        })
        return {
          id: edge.id,
          d,
          type: edgeTypeOf(edge),
          selected: store.selectedIds.has(edge.id),
        }
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
  })

  function centerAtPointer(ev: PointerEvent) {
    const svg = svgRef.value
    if (!svg) return
    const rect = svg.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const b = bounds.value
    const scale = Math.min(rect.width / b.width, rect.height / b.height)
    const offsetX = (rect.width - b.width * scale) / 2
    const offsetY = (rect.height - b.height * scale) / 2
    const localX = b.minX + (ev.clientX - rect.left - offsetX) / scale
    const localY = b.minY + (ev.clientY - rect.top - offsetY) / scale
    void setCenter(localX, localY, { zoom: viewport.value.zoom })
  }

  function onPointerDown(ev: PointerEvent) {
    if (ev.button !== 0) return
    dragging.value = true
    ;(ev.currentTarget as Element | null)?.setPointerCapture?.(ev.pointerId)
    centerAtPointer(ev)
  }

  function onPointerMove(ev: PointerEvent) {
    if (!dragging.value) return
    centerAtPointer(ev)
  }

  function onPointerUp(ev: PointerEvent) {
    if (!dragging.value) return
    dragging.value = false
    ;(ev.currentTarget as Element | null)?.releasePointerCapture?.(ev.pointerId)
  }

  /** 缩略图区域内滚轮直接缩放主画布 */
  function onWheel(ev: WheelEvent) {
    if (ev.deltaY < 0) void zoomIn({ duration: 80 })
    else void zoomOut({ duration: 80 })
  }
</script>

<template>
  <svg
    ref="svgRef"
    class="flow-minimap"
    :class="{ 'is-dragging': dragging }"
    :width="VIEW_W"
    :height="VIEW_H"
    :viewBox="`${bounds.minX} ${bounds.minY} ${bounds.width} ${bounds.height}`"
    preserveAspectRatio="xMidYMid meet"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
    @wheel.prevent="onWheel"
    @dblclick="emit('fit')"
  >
    <g class="flow-minimap__edges">
      <path
        v-for="edge in edgePaths"
        :key="edge.id"
        :d="edge.d"
        :class="[
          'flow-minimap__edge',
          `flow-minimap__edge--${edge.type.toLowerCase()}`,
          { 'is-selected': edge.selected },
        ]"
        vector-effect="non-scaling-stroke"
      />
    </g>

    <g class="flow-minimap__nodes">
      <rect
        v-for="node in nodeRects"
        :key="node.id"
        :x="node.x"
        :y="node.y"
        :width="node.w"
        :height="node.h"
        :rx="node.type === 'START' || node.type === 'END' ? node.h / 2 : 14"
        :class="[
          'flow-minimap__node',
          `flow-minimap__node--${node.type.toLowerCase()}`,
          { 'is-selected': node.selected, 'is-error': node.hasError },
        ]"
        vector-effect="non-scaling-stroke"
      />
    </g>

    <rect
      v-if="viewportBox"
      class="flow-minimap__viewport"
      :x="viewportBox.x"
      :y="viewportBox.y"
      :width="viewportBox.w"
      :height="viewportBox.h"
      rx="10"
      vector-effect="non-scaling-stroke"
    />
  </svg>
</template>

<style scoped>
  .flow-minimap {
    display: block;
    width: 204px;
    height: 128px;
    cursor: grab;
    touch-action: none;
    user-select: none;
  }
  .flow-minimap.is-dragging {
    cursor: grabbing;
  }
  .flow-minimap__edge {
    fill: none;
    stroke: var(--color-success);
    stroke-width: 1.4;
    stroke-linecap: round;
    stroke-linejoin: round;
    opacity: 0.82;
  }
  .flow-minimap__edge--failure {
    stroke: var(--color-danger);
    stroke-dasharray: 3 2;
  }
  .flow-minimap__edge--condition {
    stroke: var(--color-warning);
  }
  .flow-minimap__edge--always {
    stroke: var(--color-primary);
  }
  .flow-minimap__edge.is-selected {
    stroke: var(--color-primary);
    stroke-width: 2.2;
    opacity: 1;
  }
  .flow-minimap__node {
    fill: var(--color-bg-card);
    stroke: var(--wf-node-job);
    stroke-width: 1.5;
  }
  .flow-minimap__node--start {
    fill: color-mix(in srgb, var(--wf-node-start) 10%, var(--color-bg-card));
    stroke: var(--wf-node-start);
  }
  .flow-minimap__node--end {
    fill: color-mix(in srgb, var(--wf-node-end) 10%, var(--color-bg-card));
    stroke: var(--wf-node-end);
  }
  .flow-minimap__node--gateway {
    fill: color-mix(in srgb, var(--wf-node-gateway) 12%, var(--color-bg-card));
    stroke: var(--wf-node-gateway);
  }
  .flow-minimap__node.is-selected {
    stroke: var(--color-primary);
    stroke-width: 2.2;
  }
  .flow-minimap__node.is-error {
    fill: color-mix(in srgb, var(--wf-node-error) 10%, var(--color-bg-card));
    stroke: var(--wf-node-error);
  }
  .flow-minimap__viewport {
    fill: color-mix(in srgb, var(--color-primary) 10%, transparent);
    stroke: var(--color-primary);
    stroke-width: 1.5;
    opacity: 0.9;
    pointer-events: none;
  }
</style>
