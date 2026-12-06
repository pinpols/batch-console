<script setup lang="ts">
  /**
   * GATEWAY 节点：现代圆角分叉卡片（左侧琥珀徽章 + 右侧水平策略与名称），支持四向连线。
   */
  import { computed, inject } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Handle, Position, type NodeProps } from '@vue-flow/core'
  import { GitFork, Plus, Trash2 } from '@lucide/vue'
  import { useDesignerStore } from '../../store/useDesignerStore'
  import type { DesignerNode } from '../../types'
  import { FLOW_QUICK_ACTIONS_KEY } from '../flowLayout'

  const props = defineProps<NodeProps<DesignerNode>>()

  const { t } = useI18n()
  const store = useDesignerStore()
  const quickActions = inject(FLOW_QUICK_ACTIONS_KEY, null)

  const liveNode = computed(() => store.nodes.find((n) => n.id === props.id) ?? props.data)
  const semanticLabel = computed(() => {
    const nodeId = props.id
    const incoming = store.edges.filter((edge) => edge.target === nodeId).length
    const outgoing = store.edges.filter((edge) => edge.source === nodeId).length
    const attrs = (liveNode.value?.attrs ?? {}) as Record<string, unknown>
    const rawMode = String(attrs.joinMode ?? 'ALL')
    const mode = rawMode.toUpperCase()
    if (incoming >= 2) {
      if (mode === 'N_OF') {
        const threshold = Number(attrs.joinThreshold) || incoming
        return `N_OF ${threshold}/${incoming}`
      }
      return `${mode === 'ANY' ? 'ANY' : 'ALL'} ${incoming}`
    }
    if (outgoing >= 2) return `FORK ${outgoing}`
    return 'GATEWAY'
  })
  const customName = computed(() => {
    const n = liveNode.value
    return n?.nodeName && n.nodeName !== n.nodeCode ? n.nodeName : ''
  })
  const hasError = computed(() => store.errorNodeIds.has(props.id))
  const isSelected = computed(() => props.selected || store.selectedIds.has(props.id))
  const isVertical = computed(() => quickActions?.getLayoutDirection() === 'TB')

  let downX = 0
  let downY = 0
  function onPlusPointerDown(ev: PointerEvent) {
    downX = ev.clientX
    downY = ev.clientY
  }
  function onPlusClick(ev: MouseEvent) {
    if (!store.editable) return
    if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 5) return
    quickActions?.openNodeAppend(props.id, ev)
  }
</script>

<template>
  <div
    class="designer-gateway wf-gateway"
    :class="{ 'wf-gateway--error': hasError, 'wf-gateway--selected': isSelected }"
    :data-cell-id="props.id"
    role="img"
    :aria-label="t('workflowDesignerMvp.nodeGateway')"
  >
    <Handle id="top" type="source" :position="Position.Top" class="wf-handle" />
    <Handle
      id="right"
      type="source"
      :position="Position.Right"
      :class="['wf-handle', { 'wf-handle--plus': !isVertical }]"
      :title="!isVertical ? t('workflowDesignerMvp.quickAdd.appendAria') : undefined"
      @pointerdown="onPlusPointerDown"
      @click.stop="!isVertical && onPlusClick($event)"
    >
      <Plus
        v-if="!isVertical"
        :size="11"
        :stroke-width="2.6"
        class="wf-handle__plus"
        aria-hidden="true"
      />
    </Handle>
    <Handle
      id="bottom"
      type="source"
      :position="Position.Bottom"
      :class="['wf-handle', { 'wf-handle--plus': isVertical }]"
      :title="isVertical ? t('workflowDesignerMvp.quickAdd.appendAria') : undefined"
      @pointerdown="onPlusPointerDown"
      @click.stop="isVertical && onPlusClick($event)"
    >
      <Plus
        v-if="isVertical"
        :size="11"
        :stroke-width="2.6"
        class="wf-handle__plus"
        aria-hidden="true"
      />
    </Handle>
    <Handle id="left" type="source" :position="Position.Left" class="wf-handle" />

    <span class="wf-gateway__badge" aria-hidden="true">
      <GitFork :size="15" />
    </span>
    <div class="wf-gateway__body">
      <span class="designer-gateway__strategy wf-gateway__strategy">{{ semanticLabel }}</span>
      <span v-if="customName" class="wf-gateway__label" :title="customName">
        {{ customName }}
      </span>
    </div>
    <button
      v-if="isSelected && store.editable"
      type="button"
      class="wf-node-delete nodrag nopan"
      :title="t('workflowDesignerMvp.deleteNodeAction')"
      :aria-label="t('workflowDesignerMvp.deleteNodeAction')"
      @click.stop="quickActions?.deleteNode(props.id, $event)"
    >
      <Trash2 :size="12" aria-hidden="true" />
    </button>
  </div>
</template>

<style scoped>
  .wf-gateway {
    position: relative;
    width: 188px;
    height: 64px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 12px;
    border-radius: 12px;
    background: var(--color-bg-card);
    border: 1.5px solid color-mix(in srgb, var(--wf-node-gateway) 60%, var(--color-border));
    box-shadow: var(--shadow-sm);
    color: var(--color-text-primary);
    user-select: none;
    transition:
      border-color 0.16s ease,
      box-shadow 0.18s ease;
  }
  .wf-gateway:hover {
    border-color: var(--wf-node-gateway);
    box-shadow:
      0 6px 16px color-mix(in srgb, var(--wf-node-gateway) 16%, transparent),
      var(--shadow-sm);
  }
  .wf-gateway--selected {
    border-color: var(--color-primary) !important;
    box-shadow:
      0 0 0 3px var(--color-primary-light-8),
      var(--shadow-card) !important;
  }
  .wf-gateway--error {
    border-color: var(--wf-node-error) !important;
    background: color-mix(in srgb, var(--wf-node-error) 6%, var(--color-bg-card)) !important;
  }
  .wf-gateway__badge {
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
  .wf-gateway__body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .wf-gateway__strategy {
    display: inline-block;
    font-size: 11.5px;
    font-weight: 700;
    letter-spacing: 0.02em;
    color: var(--wf-node-gateway);
  }
  .wf-gateway__label {
    font-size: 12.5px;
    font-weight: 500;
    color: var(--color-text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
</style>
