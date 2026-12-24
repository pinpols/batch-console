<template>
  <div class="tpl-preview" aria-hidden="true">
    <svg
      class="tpl-preview__svg"
      :viewBox="`0 0 ${VIEW_W} ${VIEW_H}`"
      preserveAspectRatio="xMidYMid meet"
    >
      <!-- 边：平滑三次贝塞尔曲线，按边类型区分语义色与虚线 -->
      <g class="tpl-preview__edges">
        <path
          v-for="edge in layout.edges"
          :key="edge.id"
          :d="edge.path"
          class="tpl-preview__edge"
          :class="`is-${edge.kind}`"
          fill="none"
        />
      </g>

      <!-- 节点：按 START / JOB / GATEWAY / END 区分几何形状与语义色 -->
      <g class="tpl-preview__nodes">
        <g
          v-for="node in layout.nodes"
          :key="node.code"
          :transform="`translate(${node.cx}, ${node.cy})`"
          class="tpl-preview__node"
          :class="`is-${node.type}`"
        >
          <template v-if="node.type === 'start'">
            <circle r="5.5" class="tpl-preview__shape" />
            <circle r="2" class="tpl-preview__core" />
          </template>
          <template v-else-if="node.type === 'end'">
            <circle r="5.5" class="tpl-preview__shape" />
            <circle r="2.2" class="tpl-preview__core" />
          </template>
          <template v-else-if="node.type === 'gateway'">
            <polygon points="0,-7 7,0 0,7 -7,0" class="tpl-preview__shape" />
            <text v-if="node.badge" y="-10" text-anchor="middle" class="tpl-preview__badge">
              {{ node.badge }}
            </text>
          </template>
          <template v-else>
            <rect x="-12" y="-6.5" width="24" height="13" rx="3.5" class="tpl-preview__shape" />
            <line x1="-6" y1="0" x2="6" y2="0" class="tpl-preview__bar" />
          </template>
        </g>
      </g>
    </svg>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import type { WorkflowDefinitionJson } from '../types'

  const props = defineProps<{
    definition: WorkflowDefinitionJson
  }>()

  const VIEW_W = 280
  const VIEW_H = 84
  const PAD_X = 24
  const PAD_Y = 18

  type PreviewNodeType = 'start' | 'end' | 'gateway' | 'job'
  type PreviewEdgeKind = 'success' | 'condition' | 'failure' | 'always'

  interface PreviewNode {
    code: string
    type: PreviewNodeType
    cx: number
    cy: number
    badge?: string
  }

  interface PreviewEdge {
    id: string
    path: string
    kind: PreviewEdgeKind
  }

  function normalizeNodeType(raw: string | undefined): PreviewNodeType {
    const upper = String(raw ?? '').toUpperCase()
    if (upper === 'START') return 'start'
    if (upper === 'END') return 'end'
    if (upper === 'GATEWAY') return 'gateway'
    return 'job'
  }

  function normalizeEdgeKind(raw: unknown): PreviewEdgeKind {
    const upper = String(raw ?? '').toUpperCase()
    if (upper === 'CONDITION') return 'condition'
    if (upper === 'FAILURE') return 'failure'
    if (upper === 'ALWAYS') return 'always'
    return 'success'
  }

  function halfWidthOf(type: PreviewNodeType): number {
    if (type === 'job') return 12
    if (type === 'gateway') return 7
    return 5.5
  }

  const layout = computed<{ nodes: PreviewNode[]; edges: PreviewEdge[] }>(() => {
    const rawNodes = props.definition.nodes ?? []
    if (!rawNodes.length) return { nodes: [], edges: [] }

    const xs = rawNodes.map((n, i) => (typeof n.x === 'number' ? n.x : i * 180))
    const ys = rawNodes.map((n) => (typeof n.y === 'number' ? n.y : 120))
    const minX = Math.min(...xs)
    const maxX = Math.max(...xs)
    const minY = Math.min(...ys)
    const maxY = Math.max(...ys)
    const spanX = maxX - minX
    const spanY = maxY - minY
    const usableW = VIEW_W - PAD_X * 2
    const usableH = VIEW_H - PAD_Y * 2

    const mapX = (x: number) => (spanX > 0 ? PAD_X + ((x - minX) / spanX) * usableW : VIEW_W / 2)
    const mapY = (y: number) => (spanY > 0 ? PAD_Y + ((y - minY) / spanY) * usableH : VIEW_H / 2)

    const incomingCount = new Map<string, number>()
    for (const edge of props.definition.edges ?? []) {
      incomingCount.set(edge.targetNodeCode, (incomingCount.get(edge.targetNodeCode) ?? 0) + 1)
    }

    const nodeMap = new Map<string, PreviewNode>()
    const nodes: PreviewNode[] = rawNodes.map((n, i) => {
      const type = normalizeNodeType(n.nodeType)
      const inDeg = incomingCount.get(n.nodeCode) ?? 0
      const threshold = typeof n.joinThreshold === 'number' ? n.joinThreshold : 0
      const badge =
        n.joinMode === 'N_OF' && threshold > 0
          ? `${threshold}/${Math.max(inDeg, threshold)}`
          : undefined
      const item: PreviewNode = {
        code: n.nodeCode,
        type,
        cx: Number(mapX(xs[i]).toFixed(1)),
        cy: Number(mapY(ys[i]).toFixed(1)),
        badge,
      }
      nodeMap.set(n.nodeCode, item)
      return item
    })

    const edges: PreviewEdge[] = []
    for (const [idx, e] of (props.definition.edges ?? []).entries()) {
      const src = nodeMap.get(e.sourceNodeCode)
      const dst = nodeMap.get(e.targetNodeCode)
      if (!src || !dst) continue
      const x1 = src.cx + halfWidthOf(src.type)
      const y1 = src.cy
      const x2 = dst.cx - halfWidthOf(dst.type)
      const y2 = dst.cy
      const ctrl = Math.max(14, Math.abs(x2 - x1) * 0.45)
      const path = `M ${x1} ${y1} C ${x1 + ctrl} ${y1}, ${x2 - ctrl} ${y2}, ${x2} ${y2}`
      edges.push({
        id: `${e.sourceNodeCode}->${e.targetNodeCode}:${idx}`,
        path,
        kind: normalizeEdgeKind(e.edgeType),
      })
    }

    return { nodes, edges }
  })
</script>

<style scoped>
  .tpl-preview {
    position: relative;
    height: 84px;
    border-bottom: 1px solid var(--color-border-light);
    background-color: var(--surface-recessed);
    background-image: radial-gradient(
      circle,
      color-mix(in srgb, var(--color-text-tertiary) 24%, transparent) 1px,
      transparent 1px
    );
    background-size: 12px 12px;
    overflow: hidden;
  }

  .tpl-preview__svg {
    display: block;
    width: 100%;
    height: 100%;
  }

  .tpl-preview__edge {
    stroke-width: 1.5;
    stroke-linecap: round;
  }

  .tpl-preview__edge.is-success {
    stroke: color-mix(in srgb, var(--color-text-tertiary) 68%, transparent);
  }

  .tpl-preview__edge.is-condition {
    stroke: var(--color-warning);
    stroke-dasharray: 3.5 2.5;
  }

  .tpl-preview__edge.is-failure {
    stroke: var(--color-danger);
    stroke-dasharray: 3.5 2.5;
  }

  .tpl-preview__edge.is-always {
    stroke: var(--color-info);
    stroke-dasharray: 2 2;
  }

  .tpl-preview__node.is-start .tpl-preview__shape {
    fill: color-mix(in srgb, var(--color-success) 18%, var(--color-bg-card));
    stroke: var(--color-success);
    stroke-width: 1.5;
  }

  .tpl-preview__node.is-start .tpl-preview__core {
    fill: var(--color-success);
  }

  .tpl-preview__node.is-end .tpl-preview__shape {
    fill: var(--color-bg-card);
    stroke: var(--color-text-tertiary);
    stroke-width: 1.5;
  }

  .tpl-preview__node.is-end .tpl-preview__core {
    fill: var(--color-text-secondary);
  }

  .tpl-preview__node.is-gateway .tpl-preview__shape {
    fill: color-mix(in srgb, var(--color-warning) 18%, var(--color-bg-card));
    stroke: var(--color-warning);
    stroke-width: 1.5;
  }

  .tpl-preview__node.is-job .tpl-preview__shape {
    fill: color-mix(in srgb, var(--color-primary) 16%, var(--color-bg-card));
    stroke: var(--color-primary);
    stroke-width: 1.4;
  }

  .tpl-preview__bar {
    stroke: color-mix(in srgb, var(--color-primary-text) 65%, transparent);
    stroke-width: 1.6;
    stroke-linecap: round;
  }

  .tpl-preview__badge {
    fill: var(--color-warning-text);
    font-family: var(--font-mono);
    /* font-size-micro-ok: 模板库缩略图 SVG 微缩徽章 */
    font-size: 8.5px;
    font-weight: 700;
  }
</style>
