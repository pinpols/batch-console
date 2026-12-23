<script setup lang="ts">
  import { computed, inject } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Handle, Position, type NodeProps } from '@vue-flow/core'
  import { Plus, Trash2 } from '@lucide/vue'
  import { WORKFLOW_NODE_ICONS } from '@/constants/workflowDagVisual'
  import { useDesignerStore } from '../../store/useDesignerStore'
  import type { DesignerNode } from '../../types'
  import { FLOW_QUICK_ACTIONS_KEY } from '../flowLayout'
  import { usePlusAppendDrag } from './usePlusAppendDrag'

  const props = defineProps<NodeProps<DesignerNode>>()

  const { t } = useI18n()
  const store = useDesignerStore()
  const quickActions = inject(FLOW_QUICK_ACTIONS_KEY, null)

  const liveNode = computed(() => store.nodes.find((n) => n.id === props.id) ?? props.data)
  const displayName = computed(() => {
    const n = liveNode.value
    if (n?.nodeName && n.nodeName !== n.nodeCode) return n.nodeName
    return t('workflowDesignerSpike.nodeStart')
  })
  const hasError = computed(() => store.errorNodeIds.has(props.id))
  const isSelected = computed(() => props.selected || store.selectedIds.has(props.id))
  const isVertical = computed(() => quickActions?.getLayoutDirection() === 'TB')

  const { onPlusPointerDown, onPlusClick } = usePlusAppendDrag({
    editable: () => store.editable,
    append: (ev) => quickActions?.openNodeAppend(props.id, ev),
  })
</script>

<template>
  <div
    class="designer-node wf-pill wf-pill--start"
    :class="{ 'wf-pill--error': hasError, 'wf-pill--selected': isSelected }"
    :data-cell-id="props.id"
    role="img"
    :aria-label="t('workflowDesignerSpike.nodeStart')"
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

    <span class="wf-pill__icon" aria-hidden="true">
      <component :is="WORKFLOW_NODE_ICONS.START" :size="12" fill="currentColor" />
    </span>
    <span class="wf-pill__text" :title="displayName">
      {{ displayName }}
    </span>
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
  .wf-pill {
    position: relative;
    width: 128px;
    height: 46px;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 14px 6px 8px;
    border-radius: 999px;
    background: var(--color-bg-card);
    border: 1.5px solid color-mix(in srgb, var(--wf-node-start) 55%, var(--color-border));
    box-shadow: var(--shadow-sm);
    color: var(--color-text-primary);
    user-select: none;
    transition:
      border-color 0.16s ease,
      box-shadow 0.18s ease;
  }
  .wf-pill:hover {
    border-color: var(--wf-node-start);
    box-shadow:
      0 4px 12px color-mix(in srgb, var(--wf-node-start) 18%, transparent),
      var(--shadow-sm);
  }
  .wf-pill--selected {
    border-color: var(--color-primary) !important;
    box-shadow: 0 0 0 3px var(--color-primary-light-8) !important;
  }
  .wf-pill--error {
    border-color: var(--wf-node-error) !important;
    box-shadow: 0 0 0 3px var(--wf-node-error-light);
  }
  .wf-pill__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    flex-shrink: 0;
    background: color-mix(in srgb, var(--wf-node-start) 16%, transparent);
    color: var(--wf-node-start);
  }
  .wf-pill__text {
    min-width: 0;
    font-size: 13px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
